// Simulador de remuneração (cenários hipotéticos — nunca são gravados como ganhos).
import { centsForMinutes } from './money.js';
import { eachDay, monthRange, weekday } from './time.js';

/** Quanto se produz trabalhando hoursPerDay h/dia em days dias. */
export function earnings(hoursPerDay, days, hourlyCents) {
  const minutes = Math.round(hoursPerDay * 60 * days);
  return { minutes, cents: centsForMinutes(minutes, hourlyCents) };
}

/** Quantas horas são necessárias para atingir uma meta (em centavos). */
export function hoursForGoal(goalCents, hourlyCents, days = null) {
  if (!hourlyCents || goalCents <= 0) return null;
  const minutes = Math.ceil((goalCents * 60) / hourlyCents);
  return { minutes, hoursPerDay: days ? minutes / 60 / days : null };
}

/** Novo valor da hora a partir de aumento percentual ou valor absoluto. */
export function raise(hourlyCents, { pct = null, newCents = null }) {
  if (newCents != null) return newCents;
  return Math.round(hourlyCents * (1 + (pct || 0) / 100));
}

/** Conta datas do mês cujo dia da semana está no conjunto (não considera feriados). */
export function countDays(ym, weekdays) {
  const [a, b] = monthRange(ym);
  return eachDay(a, b).filter((d) => weekdays.includes(weekday(d))).length;
}
