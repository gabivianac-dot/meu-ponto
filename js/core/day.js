// Cálculo de um dia a partir dos registros EFETIVOS de ponto.
import { toMin, weekday } from './time.js';

const FIELDS = ['in', 'lunchOut', 'lunchIn', 'out'];

/** Escala vigente na data: apenas escalas CONFIRMADAS, a de maior "effectiveFrom" <= data. */
export function scheduleFor(schedules, date) {
  let best = null;
  for (const s of schedules) {
    if (!s.confirmed || s.effectiveFrom > date) continue;
    if (!best || s.effectiveFrom >= best.effectiveFrom) best = s;
  }
  return best;
}

/** Segmentos de trabalho [início, fim] em minutos para uma escala. */
export function segments(schedule) {
  if (!schedule) return [];
  const a = toMin(schedule.in), b = toMin(schedule.lunchOut), c = toMin(schedule.lunchIn), d = toMin(schedule.out);
  if (a == null || d == null) return [];
  if (b == null || c == null) return [[a, d]];
  return [[a, b], [c, d]];
}

export const scheduleMinutes = (schedule) => segments(schedule).reduce((t, [x, y]) => t + (y - x), 0);

/** Dia de expediente na escala vigente (sem escala cadastrada, não bloqueia). Fora dele, ponto só como hora extra. */
export function isWorkday(schedule, date) {
  return !schedule || schedule.days.includes(weekday(date));
}

/** Corrigir um horário JÁ salvo exige motivo (o registro salvo fica fixo). Preencher campo vazio não exige. */
export function needsReason(before, after) {
  if (!before) return false;
  return FIELDS.some((f) => before[f] && before[f] !== (after[f] || ''));
}

/** Minutos previstos para a data (0 se não for dia de trabalho da escala). */
export function expectedMinutes(schedule, date) {
  if (!schedule || !schedule.days.includes(weekday(date))) return 0;
  return scheduleMinutes(schedule);
}

/**
 * Horas trabalhadas de um registro.
 * Sequências aceitas (campos preenchidos): prefixo de [in, lunchOut, lunchIn, out]
 * ou apenas [in, out] (dia sem intervalo registrado).
 * nowMinute só deve ser passado para HOJE: conta o trecho em aberto até agora.
 */
export function workedFromPunch(p, nowMinute = null) {
  if (p && Array.isArray(p.marks)) return workedFromMarks(p.marks, nowMinute);
  const v = {};
  for (const f of FIELDS) v[f] = p && p[f] ? toMin(p[f]) : null;
  const filled = FIELDS.filter((f) => p && p[f]);
  for (const f of filled) if (v[f] == null) return fail(`Horário inválido em ${f}`);

  const prefix = FIELDS.slice(0, filled.length);
  const isPrefix = filled.every((f, i) => f === prefix[i]);
  const isInOut = filled.length === 2 && filled[0] === 'in' && filled[1] === 'out';
  if (!isPrefix && !isInOut) return fail('Preencha os horários em ordem (entrada, saída almoço, retorno, saída).');

  const seq = filled.map((f) => v[f]);
  for (let i = 1; i < seq.length; i++) if (seq[i] <= seq[i - 1]) return fail('Os horários devem estar em ordem crescente (no mesmo dia).');

  let worked = 0, breakMin = 0, open = false;
  if (v.in != null && v.out != null && v.lunchOut == null) worked = v.out - v.in;
  else {
    if (v.in != null && v.lunchOut != null) worked += v.lunchOut - v.in;
    if (v.lunchIn != null && v.out != null) worked += v.out - v.lunchIn;
    if (v.lunchOut != null && v.lunchIn != null) breakMin = v.lunchIn - v.lunchOut;
    if (nowMinute != null) {
      if (v.in != null && v.lunchOut == null && v.out == null && nowMinute >= v.in) { worked += nowMinute - v.in; open = true; }
      else if (v.lunchIn != null && v.out == null && nowMinute >= v.lunchIn) { worked += nowMinute - v.lunchIn; open = true; }
    }
  }
  const complete = v.out != null;
  return { worked, breakMin, open, complete, error: null };

  function fail(error) { return { worked: 0, breakMin: 0, open: false, complete: false, error }; }
}

/**
 * Resultado de um dia.
 * extra = minutos além da jornada prevista (em dia não escalado, todo o tempo é excedente).
 * produced (centavos) = valor PRODUZIDO pelas horas registradas (não é pagamento).
 * overtimePct: 100 = hora excedente vale igual; só use outro valor se o contrato prever.
 */
export function calcDay({ date, punch, schedule, rateCents, overtimePct = 100, nowMinute = null }) {
  const w = workedFromPunch(punch, nowMinute);
  const expected = expectedMinutes(schedule, date);
  const worked = w.worked;
  const extra = Math.max(0, worked - expected);
  const normal = worked - extra;
  const mult = (overtimePct || 100) / 100;
  const produced = Math.round(((normal * (rateCents || 0)) + (extra * (rateCents || 0) * mult)) / 60);
  return {
    date, hasPunch: !!punch && FIELDS.some((f) => punch[f]),
    worked, breakMin: w.breakMin, expected, diff: worked - expected,
    extra, pending: Math.max(0, expected - worked),
    produced, rateCents: rateCents || 0, open: w.open, complete: w.complete, error: w.error,
  };
}

// ---------- Registro flexível: lista cronológica de marcações ----------
// punch.marks = [{ t:'HH:MM', k }]. k: in (início) | pause | lunch | back (retorno) | out (saída).
// Registros antigos (in/lunchOut/lunchIn/out) continuam válidos: marksOf os lê como marcações.
export const MARK_LABEL = { in: 'Entrada', pause: 'Pausa', lunch: 'Almoço', back: 'Retorno', out: 'Saída' };
const STARTS = new Set(['in', 'back']);

/** Marcações do registro (novas ou derivadas do formato antigo). */
export function marksOf(p) {
  if (!p) return [];
  if (Array.isArray(p.marks)) return p.marks;
  const kinds = [['in', 'in'], ['lunchOut', 'lunch'], ['lunchIn', 'back'], ['out', 'out']];
  const filled = kinds.filter(([f]) => p[f]);
  const ok = filled.every(([f], i) => f === kinds[i][0]) || (filled.length === 2 && filled[0][0] === 'in' && filled[1][0] === 'out');
  return ok ? filled.map(([f, k]) => ({ t: p[f], k })) : [];
}

/** Próximas marcações permitidas: depois de entrada/retorno -> pausa, almoço ou saída; depois de pausa -> retorno ou saída; depois da saída -> nova entrada. */
export function nextKinds(marks) {
  const last = marks[marks.length - 1];
  if (!last || last.k === 'out') return ['in'];
  return STARTS.has(last.k) ? ['pause', 'lunch', 'out'] : ['back', 'out'];
}

/** Erro (texto) se a sequência não faz sentido; null se está ok. */
export function validateMarks(marks) {
  let prev = null;
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i], t = toMin(m.t);
    if (t == null || !MARK_LABEL[m.k]) return 'Horário ou tipo inválido.';
    if (prev && t === prev.t) return `Já existe um registro às ${m.t}.`;
    if (prev && t < prev.t) return 'Os horários devem estar em ordem crescente (no mesmo dia).';
    if (!nextKinds(marks.slice(0, i)).includes(m.k)) return `${MARK_LABEL[m.k]} às ${m.t} não cabe aqui: ${i === 0 ? 'o dia começa com uma entrada' : m.k === 'in' ? 'falta uma saída antes de uma nova entrada' : m.k === 'back' ? 'só há retorno depois de uma pausa' : 'falta um retorno ou uma saída antes'}.`;
    prev = { t };
  }
  return null;
}

/** Campos do formato antigo derivados das marcações (para telas, exportação e relatórios que os leem). */
export function summaryFields(marks) {
  const first = (k) => marks.findIndex((m) => m.k === k);
  const out = [...marks].reverse().find((m) => m.k === 'out');
  const pi = marks.findIndex((m) => m.k === 'pause' || m.k === 'lunch');
  const back = pi >= 0 ? marks.slice(pi + 1).find((m) => m.k === 'back') : null;
  return { in: marks[first('in')]?.t || '', lunchOut: pi >= 0 ? marks[pi].t : '', lunchIn: back?.t || '', out: out?.t || '' };
}

/** Soma só os períodos trabalhados (entrada/retorno até a próxima pausa/saída); pausas não contam. */
export function workedFromMarks(marks, nowMinute = null) {
  const err = validateMarks(marks);
  if (err) return { worked: 0, breakMin: 0, open: false, complete: false, error: err };
  let worked = 0, breakMin = 0, start = null, stop = null, open = false;
  for (const m of marks) {
    const t = toMin(m.t);
    if (STARTS.has(m.k)) { if (stop != null) breakMin += t - stop; start = t; stop = null; } else { worked += t - start; start = null; stop = t; }
  }
  if (start != null && nowMinute != null && nowMinute >= start) { worked += nowMinute - start; open = true; }
  return { worked, breakMin, open, complete: marks.length > 0 && marks[marks.length - 1].k === 'out', error: null };
}

/**
 * Horário previsto de saída (minutos desde 00:00), a partir do que já foi registrado hoje.
 * Usa a jornada prevista e o intervalo de almoço da escala (só se o almoço ainda não foi tirado).
 * Se a jornada já foi encerrada, devolve a última saída real. null sem entrada ou sem jornada prevista.
 */
export function predictedExit(punch, schedule, date) {
  const expected = expectedMinutes(schedule, date);
  const marks = marksOf(punch);
  if (!expected || !marks.length || validateMarks(marks)) return null;
  const last = marks[marks.length - 1];
  if (last.k === 'out') return toMin(last.t);
  const gap = Math.max(0, (toMin(schedule.lunchIn) ?? 0) - (toMin(schedule.lunchOut) ?? 0));
  const done = workedFromMarks(marks).worked; // só trechos já fechados (sem "agora")
  const lunchTaken = marks.some((m) => m.k === 'lunch');
  const remaining = Math.max(0, expected - done);
  const resume = STARTS.has(last.k) ? toMin(last.t) : toMin(last.t) + (last.k === 'lunch' ? gap : 0);
  return resume + remaining + (lunchTaken ? 0 : gap);
}
