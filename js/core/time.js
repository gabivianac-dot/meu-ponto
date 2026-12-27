// Utilitários de tempo e datas. Datas são strings 'YYYY-MM-DD' (sem fuso); horas são 'HH:MM'.
// Todo cálculo de data usa UTC para evitar problemas de horário de verão/fuso.

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const pad = (n) => String(n).padStart(2, '0');

/** 'HH:MM' -> minutos desde 00:00; null se inválido/vazio. */
export function toMin(s) {
  if (typeof s !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

/** minutos -> 'HH:MM' */
export function minToHHMM(m) {
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** minutos -> '8h00' (com sinal opcional). */
export function fmtDur(m, signed = false) {
  const neg = m < 0;
  const a = Math.abs(Math.round(m));
  const txt = `${Math.floor(a / 60)}h${pad(a % 60)}`;
  if (neg) return `-${txt}`;
  return signed && a > 0 ? `+${txt}` : txt;
}

export function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseDate(s);
  return fmtDate(d) === s;
}

export const parseDate = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const fmtDate = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => fmtDate(new Date(parseDate(s).getTime() + n * 86400000));
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
/** 0 = domingo ... 6 = sábado */
export const weekday = (s) => parseDate(s).getUTCDay();
/** Semana de segunda a domingo. */
export const weekStart = (s) => addDays(s, -((weekday(s) + 6) % 7));
export const weekEnd = (s) => addDays(weekStart(s), 6);
export const monthOf = (s) => s.slice(0, 7);

export function monthRange(ym) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${ym}-01`, `${ym}-${pad(last)}`];
}
export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}
export function eachDay(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Data local de hoje (do relógio do aparelho). */
export function todayStr(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
export const nowMin = (now = new Date()) => now.getHours() * 60 + now.getMinutes();
export const nowHHMM = (now = new Date()) => `${pad(now.getHours())}:${pad(now.getMinutes())}`;

export const fmtBR = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
export const fmtBRshort = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '');
export const fmtMonthBR = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
