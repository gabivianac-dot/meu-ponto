// Agregação por período (semana/mês) e fechamento financeiro.
// Separação rigorosa entre: PRODUZIDO (horas registradas), BRUTO estimado, LÍQUIDO estimado e RECEBIDO.
import { eachDay, weekStart, addDays, monthRange, weekday, toMin } from './time.js';
import { calcDay, scheduleFor } from './day.js';
import { rateAt, centsForMinutes } from './money.js';

/**
 * ctx = { punches: Map<date,punch>|obj, schedules, rates, overtimePct, today, nowMinute }
 * Retorna um calcDay por data do intervalo.
 */
export function buildDays(from, to, ctx) {
  const get = (d) => (ctx.punches instanceof Map ? ctx.punches.get(d) : ctx.punches[d]);
  return eachDay(from, to).map((date) =>
    calcDay({
      date,
      punch: get(date),
      schedule: scheduleFor(ctx.schedules, date),
      rateCents: rateAt(ctx.rates, date) ?? 0,
      overtimePct: ctx.overtimePct ?? 100,
      nowMinute: date === ctx.today ? ctx.nowMinute ?? null : null,
    }),
  );
}

/**
 * Totais de uma lista de dias. "Previstas até hoje" ignora dias futuros e dias anteriores ao início do
 * uso do app (trackingStart = data do primeiro registro), para não cobrar horas de quando não havia controle.
 */
export function summarize(days, today, trackingStart = null) {
  const s = { daysWorked: 0, worked: 0, expectedTotal: 0, expectedToDate: 0, extra: 0, produced: 0, incompleteDays: 0 };
  for (const d of days) {
    if (d.worked > 0) s.daysWorked++;
    s.worked += d.worked;
    s.expectedTotal += d.expected;
    if (d.date <= today && (!trackingStart || d.date >= trackingStart)) s.expectedToDate += d.expected;
    s.extra += d.extra;
    s.produced += d.produced;
    if (d.hasPunch && !d.complete && d.date < today) s.incompleteDays++;
  }
  s.diff = s.worked - s.expectedToDate;
  return s;
}

export function weekReport(anyDateInWeek, ctx) {
  const from = weekStart(anyDateInWeek);
  const to = addDays(from, 6);
  const days = buildDays(from, to, ctx);
  return { from, to, days, ...summarize(days, ctx.today, ctx.trackingStart) };
}

/**
 * Ajustes configuráveis do mês (nada é inventado: só existe o que o usuário cadastrou).
 * adjustment = { id, month:'YYYY-MM'|'*', kind:'add'|'discount', label, mode:'fixed'|'percent', value }
 *   fixed: value em centavos | percent: value em % (ex.: 8 = 8%)
 * Adicionais incidem sobre o produzido; descontos incidem sobre o bruto.
 */
export function monthReport(ym, ctx, adjustments = [], payments = [], totals = {}) {
  const [from, to] = monthRange(ym);
  const days = buildDays(from, to, ctx);
  const sum = summarize(days, ctx.today, ctx.trackingStart);
  // Total informado à mão (mês sem ponto dia a dia). Só vale se o mês não tem horas registradas, para não contar em dobro.
  const manualMinutes = totals?.[ym] > 0 && sum.worked === 0 ? totals[ym] : 0;
  if (manualMinutes) {
    sum.worked = manualMinutes;
    sum.produced = centsForMinutes(manualMinutes, rateAt(ctx.rates, to));
  }
  const mine = adjustments.filter((a) => a.month === ym || a.month === '*');
  const calc = (a, base) => (a.mode === 'percent' ? Math.round((base * a.value) / 100) : a.value);

  const additions = mine.filter((a) => a.kind === 'add').map((a) => ({ ...a, cents: calc(a, sum.produced) }));
  const additionsTotal = additions.reduce((t, a) => t + a.cents, 0);
  const gross = sum.produced + additionsTotal;

  const discounts = mine.filter((a) => a.kind === 'discount').map((a) => ({ ...a, cents: calc(a, gross) }));
  const discountsTotal = discounts.reduce((t, a) => t + a.cents, 0);
  // Líquido só existe quando há descontos cadastrados (dados suficientes).
  const net = discounts.length ? gross - discountsTotal : null;

  const monthPayments = payments.filter((p) => p.month === ym);
  const received = monthPayments.reduce((t, p) => t + p.cents, 0);
  const expectedPay = net ?? gross; // quanto deveria receber, pela estimativa
  const hasPayment = monthPayments.length > 0;

  return {
    ym, from, to, days, ...sum, manualTotal: manualMinutes > 0,
    additions, additionsTotal, gross, discounts, discountsTotal, net,
    expectedPay,
    payments: monthPayments, received, hasPayment,
    toReceive: hasPayment ? Math.max(0, expectedPay - received) : expectedPay,
    // divergência = recebido - estimado (negativo = pagaram menos). Só existe se houve pagamento.
    divergence: hasPayment ? received - expectedPay : null,
  };
}

/** Variação percentual entre dois valores; null se base zero. */
export const pctChange = (cur, prev) => (prev ? ((cur - prev) / prev) * 100 : null);

/** Lê um saldo no formato "117:10", "+117:10" ou "-3:30" e devolve minutos com sinal (ou null se inválido). */
export function parseBankInput(str) {
  const m = /^\s*([+-]?)(\d{1,4}):([0-5]\d)\s*$/.exec(String(str || ''));
  if (!m) return null;
  const min = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === '-' ? -min : min;
}

/**
 * Banco de horas = saldo informado pelo usuário (da empresa) + diferença dos dias com ponto registrado
 * depois da data do saldo. Dias sem ponto (feriado, folga, falta) não entram: o app não presume nada.
 */
export function bankBalance(bank, days) {
  if (!bank || !Number.isFinite(bank.minutes) || !bank.asOf) return null;
  const after = days.filter((d) => d.date > bank.asOf && d.hasPunch && !d.error);
  const delta = after.reduce((s, d) => s + d.diff, 0);
  return { initial: bank.minutes, delta, total: bank.minutes + delta, daysCounted: after.length, asOf: bank.asOf };
}

/**
 * Projeção do mês: o que já foi produzido + o que resta da jornada prevista (hoje e dias futuros), ao valor da hora de hoje.
 * É estimativa se tudo seguir a escala; não é valor garantido nem pagamento.
 */
export function projectMonth(month, day, rateCents) {
  const futureMin = Math.max(0, month.expectedTotal - month.expectedToDate);
  const todayPending = Math.max(0, day.expected - day.worked);
  return month.produced + centsForMinutes(futureMin + todayPending, rateCents);
}

/** Atrasos do mês: minutos de entrada depois do horário da escala, só em dia de trabalho com entrada registrada. */
export function lateReport(ym, ctx) {
  const [from, to] = monthRange(ym);
  const out = [];
  for (const date of eachDay(from, to)) {
    const p = ctx.punches.get(date), s = scheduleFor(ctx.schedules, date);
    if (!p?.in || !s || !s.days.includes(weekday(date))) continue;
    const min = toMin(p.in) - toMin(s.in);
    if (min > 0) out.push({ date, min, in: p.in, planned: s.in });
  }
  return { days: out, total: out.reduce((t, d) => t + d.min, 0) };
}
