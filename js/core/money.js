// Dinheiro sempre em CENTAVOS inteiros. Nunca float para armazenar valores.

/** Valor da hora vigente na data. rates: [{from:'YYYY-MM-DD', cents}] */
export function rateAt(rates, date) {
  let best = null;
  for (const r of rates) if (r.from <= date && (!best || r.from >= best.from)) best = r;
  return best ? best.cents : null;
}

/** minutos * (centavos/hora) -> centavos, arredondando uma única vez. */
export function centsForMinutes(minutes, hourlyCents, multiplier = 1) {
  if (!minutes || !hourlyCents) return 0;
  return Math.round((minutes * hourlyCents * multiplier) / 60);
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtMoney = (cents) => brl.format((cents || 0) / 100).replace(/\u00a0/g, ' ');

/** '11,92' | '11.92' | 'R$ 1.234,56' -> centavos; null se inválido. */
export function parseMoney(str) {
  if (typeof str === 'number') return Math.round(str * 100);
  let s = String(str).replace(/[^\d,.-]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
