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

/**
 * Horário previsto de saída (minutos desde 00:00) a partir do que já foi batido hoje.
 * Usa a jornada prevista e o intervalo de almoço da escala; null se não há entrada ou jornada prevista.
 * Se a saída já foi registrada, devolve a saída real.
 */
export function predictedExit(punch, schedule, date) {
  const expected = expectedMinutes(schedule, date);
  const inn = punch?.in ? toMin(punch.in) : null;
  if (!expected || inn == null) return null;
  if (punch.out) return toMin(punch.out);
  const lo = punch.lunchOut ? toMin(punch.lunchOut) : null;
  const li = punch.lunchIn ? toMin(punch.lunchIn) : null;
  const gap = Math.max(0, (toMin(schedule.lunchIn) ?? 0) - (toMin(schedule.lunchOut) ?? 0));
  if (lo == null) return inn + expected + gap;
  const before = lo - inn;
  if (li == null) return lo + gap + (expected - before);
  return li + (expected - before);
}
