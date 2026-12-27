// Integração trabalho × faculdade: conflitos, disponibilidade e simulação de produção.
import { toMin, weekday, eachDay, monthRange } from './time.js';
import { segments } from './day.js';
import { centsForMinutes } from './money.js';

const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** meetings: [{courseName, weekday, start:'HH:MM', end:'HH:MM', room}] */
export function classConflicts(schedule, meetings) {
  const out = [];
  if (!schedule) return out;
  const segs = segments(schedule);
  for (const m of meetings) {
    if (!schedule.days.includes(m.weekday)) continue;
    const m0 = toMin(m.start), m1 = toMin(m.end);
    if (m0 == null || m1 == null) continue;
    const min = segs.reduce((t, [a, b]) => t + overlap(a, b, m0, m1), 0);
    if (min > 0) out.push({ weekday: m.weekday, courseName: m.courseName, start: m.start, end: m.end, room: m.room, overlapMin: min });
  }
  return out;
}

/** Minutos de trabalho possíveis num dia da semana (previsto menos sobreposição com aulas). */
export function dayAvailability(schedule, meetings, wd) {
  if (!schedule || !schedule.days.includes(wd)) return { planned: 0, conflict: 0, possible: 0, classMin: 0 };
  const planned = segments(schedule).reduce((t, [a, b]) => t + (b - a), 0);
  const todays = meetings.filter((m) => m.weekday === wd);
  // une os horários de aula para não contar sobreposição dupla entre aulas que se cruzam
  const ranges = todays.map((m) => [toMin(m.start), toMin(m.end)]).filter(([a, b]) => a != null && b != null && b > a).sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push([...r]);
  }
  const conflict = segments(schedule).reduce((t, [a, b]) => t + merged.reduce((u, [c, d]) => u + overlap(a, b, c, d), 0), 0);
  return { planned, conflict, possible: planned - conflict, classMin: merged.reduce((t, [a, b]) => t + (b - a), 0) };
}

/** Disponibilidade semanal de uma escala frente às aulas. */
export function weeklyAvailability(schedule, meetings) {
  const perDay = [1, 2, 3, 4, 5, 6, 0].map((wd) => ({ weekday: wd, ...dayAvailability(schedule, meetings, wd) }));
  const total = perDay.reduce((t, d) => ({ planned: t.planned + d.planned, conflict: t.conflict + d.conflict, possible: t.possible + d.possible, classMin: t.classMin + d.classMin }), { planned: 0, conflict: 0, possible: 0, classMin: 0 });
  return { perDay, ...total };
}

/**
 * Simula a produção financeira de um mês com a escala (descontando conflitos com aulas).
 * Conta cada data do mês conforme o dia da semana. Não conhece feriados/faltas: é uma PROJEÇÃO.
 */
export function simulateMonth(ym, schedule, meetings, hourlyCents, { discountConflicts = true } = {}) {
  const [from, to] = monthRange(ym);
  let minutes = 0, days = 0;
  for (const d of eachDay(from, to)) {
    const a = dayAvailability(schedule, meetings, weekday(d));
    const m = discountConflicts ? a.possible : a.planned;
    if (m > 0) days++;
    minutes += m;
  }
  return { ym, days, minutes, cents: centsForMinutes(minutes, hourlyCents) };
}
