// Estado em memória (espelho do banco) + operações de negócio que gravam e recarregam.
import * as db from './db.js';
import { UFES_2027_1 } from './core/academic.js';
import { todayStr, nowMin, nowHHMM, toMin, weekStart, addDays, monthOf, addMonths, monthRange } from './core/time.js';
import { weekReport, monthReport } from './core/period.js';
import { rateAt } from './core/money.js';
import { scheduleFor, isWorkday, needsReason, marksOf, validateMarks, summaryFields, nextKinds } from './core/day.js';

export const S = {
  settings: {}, rates: [], schedules: [], punches: new Map(), punchLog: [], payments: [], adjustments: [],
  closings: [], calendars: [], courses: [], assessments: [], activities: [], enrollChanges: [],
};

const DEFAULT_SETTINGS = {
  student: { name: '', university: 'Universidade Federal do Espírito Santo (UFES)', course: 'Ciências Contábeis', mode: 'Presencial' },
  overtimePct: 100,
};

export async function load() {
  const [settings, rates, schedules, punches, punchLog, payments, adjustments, closings, calendars, courses, assessments, activities, enrollChanges] =
    await Promise.all(Object.keys(db.STORES).map((s) => db.all(s)));
  S.settings = Object.fromEntries(settings.map((x) => [x.key, x.value]));
  S.rates = rates; S.schedules = schedules;
  S.punches = new Map(punches.map((p) => [p.date, p]));
  S.punchLog = punchLog.sort((a, b) => b.at.localeCompare(a.at));
  Object.assign(S, { payments, adjustments, closings, calendars, courses, assessments, activities, enrollChanges });
}

/** Primeira execução: grava os valores iniciais pedidos (R$ 11,92/h, escala 07–16, UFES 2027/1). */
export async function seedIfEmpty() {
  await load();
  if (!S.rates.length) await db.put('rates', { from: '2000-01-01', cents: 1192, note: 'Valor inicial cadastrado' });
  if (!S.schedules.length) {
    await db.put('schedules', {
      id: 'recesso-padrao', name: 'Recesso / férias da faculdade', kind: 'recesso', days: [1, 2, 3, 4, 5],
      in: '07:00', lunchOut: '12:00', lunchIn: '13:00', out: '16:00', effectiveFrom: '2000-01-01', confirmed: true,
    });
  }
  if (!S.calendars.length) await db.put('calendars', { ...UFES_2027_1, importedAt: new Date().toISOString(), versions: [] });
  if (S.settings.student === undefined) await db.put('settings', { key: 'student', value: DEFAULT_SETTINGS.student });
  if (S.settings.overtimePct === undefined) await db.put('settings', { key: 'overtimePct', value: DEFAULT_SETTINGS.overtimePct });
  await load();
  await autoClose();
}

export const ctx = (now = new Date()) => ({
  punches: S.punches, schedules: S.schedules, rates: S.rates, trackingStart: [...S.punches.keys()].sort()[0] ?? todayStr(now),
  overtimePct: S.settings.overtimePct ?? 100, today: todayStr(now), nowMinute: nowMin(now),
});

export const currentRate = (date = todayStr()) => rateAt(S.rates, date);

/**
 * Grava um registro de ponto e o histórico da alteração (antes/depois, motivo, origem).
 * Nada é sobrescrito sem deixar rastro em punchLog.
 */
export async function savePunch(date, fields, { reason = '', source = 'manual' } = {}) {
  const before = S.punches.get(date) || null;
  // Regras do ponto: fora do expediente só como hora extra; horário já salvo só muda com motivo.
  const overtime = !!(fields.overtime ?? before?.overtime);
  if (!before && !overtime && !isWorkday(scheduleFor(S.schedules, date), date)) throw new Error('Dia sem expediente: só registre se for hora extra.');
  const next = {
    date, overtime, in: fields.in || '', lunchOut: fields.lunchOut || '', lunchIn: fields.lunchIn || '', out: fields.out || '',
    note: fields.note ?? before?.note ?? '', updatedAt: new Date().toISOString(),
  };
  if (needsReason(before, next) && !reason.trim()) throw new Error('Informe o motivo da correção.');
  const pick = (p) => p && { in: p.in, lunchOut: p.lunchOut, lunchIn: p.lunchIn, out: p.out, note: p.note };
  const same = before && JSON.stringify(pick(before)) === JSON.stringify(pick(next));
  if (same) return;
  await db.put('punches', next);
  await db.put('punchLog', { id: db.uid(), date, at: next.updatedAt, source, reason, before: pick(before), after: pick(next) });
  await load();
}

/**
 * Registro flexível: grava a lista de marcações do dia (qualquer quantidade, ordem cronológica) e
 * mantém os campos antigos (in/lunchOut/lunchIn/out) como resumo, para a compatibilidade com backup e relatórios.
 * Lista vazia remove o dia. Toda mudança fica em punchLog.
 */
export async function saveMarks(date, marksIn, { source = 'botão', reason = '', overtime } = {}) {
  const before = S.punches.get(date) || null;
  const marks = marksIn.map((m) => ({ t: m.t, k: m.k })).sort((a, b) => toMin(a.t) - toMin(b.t));
  const err = validateMarks(marks);
  if (err) throw new Error(err);
  const ot = !!(overtime ?? before?.overtime);
  if (!before && !ot && !isWorkday(scheduleFor(S.schedules, date), date)) throw new Error('Dia sem expediente: só registre se for hora extra.');
  const pick = (p) => p && { in: p.in, lunchOut: p.lunchOut, lunchIn: p.lunchIn, out: p.out, note: p.note, marks: marksOf(p) };
  const at = new Date().toISOString();
  if (!marks.length) {
    if (!before) return;
    await db.del('punches', date);
    await db.put('punchLog', { id: db.uid(), date, at, source, reason, before: pick(before), after: null });
  } else {
    const next = { ...(before || {}), date, overtime: ot, marks, ...summaryFields(marks), note: before?.note ?? '', updatedAt: at };
    await db.put('punches', next);
    await db.put('punchLog', { id: db.uid(), date, at, source, reason, before: pick(before), after: pick(next) });
  }
  await load();
}

/** Observação do dia (não altera horários). */
export async function saveNote(date, note) {
  const before = S.punches.get(date);
  if (!before) return;
  await db.put('punches', { ...before, note, updatedAt: new Date().toISOString() });
  await load();
}

/** Botão de ponto: captura o horário do aparelho agora e acrescenta a marcação. Devolve { kind, time }. */
export async function punchNow(kind, { overtime } = {}) {
  const date = todayStr(), time = nowHHMM(), before = S.punches.get(date);
  const marks = marksOf(before);
  if (!nextKinds(marks).includes(kind)) throw new Error('Esse registro não cabe agora.');
  await saveMarks(date, [...marks, { t: time, k: kind }], { source: 'botão', overtime });
  return { kind, time, date };
}

/** Só com o "Modo teste" ligado em Ajustes: apaga o registro do dia (o fato fica no histórico de alterações). */
export async function removePunch(date) {
  if (!S.settings.testMode) throw new Error('Exclusão só com o Modo teste ligado (Mais > Ajustes).');
  const before = S.punches.get(date);
  if (!before) return;
  await db.del('punches', date);
  await db.put('punchLog', { id: db.uid(), date, at: new Date().toISOString(), source: 'modo teste', reason: 'registro excluído (modo teste)', before: { in: before.in, lunchOut: before.lunchOut, lunchIn: before.lunchIn, out: before.out, note: before.note }, after: null });
  await load();
}

export const setSetting = async (key, value) => { await db.put('settings', { key, value }); await load(); };
export const save = async (store, value) => { await db.put(store, value); await load(); };
export const remove = async (store, key) => { await db.del(store, key); await load(); };

/** Snapshot de fechamento. Marca "alterado após o fechamento" quando os dados atuais divergem. */
function snapshotOf(kind, key, c) {
  if (kind === 'W') {
    const w = weekReport(key, c);
    return { key: `W:${w.from}`, kind: 'W', from: w.from, to: w.to, daysWorked: w.daysWorked, worked: w.worked, expected: w.expectedTotal, extra: w.extra, produced: w.produced, rateCents: rateAt(S.rates, w.to) };
  }
  const m = monthReport(key, c, S.adjustments, S.payments, S.settings.monthTotals);
  return { key: `M:${key}`, kind: 'M', ym: key, from: m.from, to: m.to, daysWorked: m.daysWorked, worked: m.worked, expected: m.expectedTotal, extra: m.extra, produced: m.produced, gross: m.gross, net: m.net, rateCents: rateAt(S.rates, m.to) };
}

export async function closePeriod(kind, key) {
  const snap = { ...snapshotOf(kind, key, ctx()), closedAt: new Date().toISOString() };
  await db.put('closings', snap);
  await load();
}

/** Fechamento automático: semanas e meses já encerrados que tiveram registros e ainda não foram fechados. */
export async function autoClose(now = new Date()) {
  const c = ctx(now);
  const dates = [...S.punches.keys()].sort();
  if (!dates.length) return;
  const have = new Set(S.closings.map((x) => x.key));
  const thisWeek = weekStart(c.today), thisMonth = monthOf(c.today);
  const weeks = new Set(dates.map(weekStart)), months = new Set(dates.map(monthOf));
  for (const w of weeks) if (w < thisWeek && !have.has(`W:${w}`)) await db.put('closings', { ...snapshotOf('W', w, c), closedAt: new Date().toISOString(), auto: true });
  for (const m of months) if (m < thisMonth && !have.has(`M:${m}`)) await db.put('closings', { ...snapshotOf('M', m, c), closedAt: new Date().toISOString(), auto: true });
  await load();
}

/** Compara o fechamento salvo com o cálculo atual. */
export function closingDiff(snap) {
  const cur = snapshotOf(snap.kind, snap.kind === 'W' ? snap.from : snap.ym, ctx());
  return { cur, changed: cur.worked !== snap.worked || cur.produced !== snap.produced };
}

/** Dias até o próximo fechamento semanal (domingo) e mensal (último dia do mês). */
export function closingCountdown(today = todayStr()) {
  const wEnd = addDays(weekStart(today), 6);
  const [, mEnd] = monthRange(monthOf(today));
  const d = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  return { weekEnd: wEnd, weekDays: d(today, wEnd), monthEnd: mEnd, monthDays: d(today, mEnd), nextMonth: addMonths(monthOf(today), 1) };
}
