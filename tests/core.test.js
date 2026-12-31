import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMin, fmtDur, addDays, weekStart, weekday, monthRange, addMonths, isValidDate, daysBetween } from '../js/core/time.js';
import { rateAt, centsForMinutes, fmtMoney, parseMoney } from '../js/core/money.js';
import { parseBankInput, bankBalance } from '../js/core/period.js';
import { calcDay, workedFromPunch, scheduleFor, expectedMinutes, isWorkday, needsReason } from '../js/core/day.js';
import { weekReport, monthReport, buildDays } from '../js/core/period.js';
import { UFES_2027_1, alertsFor, phaseAt, validateCalendar, nextOfKind } from '../js/core/academic.js';
import { classConflicts, weeklyAvailability, simulateMonth } from '../js/core/planner.js';
import { earnings, hoursForGoal, raise, countDays } from '../js/core/simulator.js';
import { buildXlsx, crc32 } from '../js/core/xlsx.js';

const RATE = 1192;
const rates = [{ from: '2000-01-01', cents: RATE }];
const recesso = { id: 'r', kind: 'recesso', days: [1, 2, 3, 4, 5], in: '07:00', lunchOut: '12:00', lunchIn: '13:00', out: '16:00', effectiveFrom: '2000-01-01', confirmed: true };
const full = { in: '07:00', lunchOut: '12:00', lunchIn: '13:00', out: '16:00' };

// --- tempo ---
test('toMin e fmtDur', () => {
  assert.equal(toMin('07:00'), 420);
  assert.equal(toMin('7:05'), 425);
  assert.equal(toMin('24:00'), null);
  assert.equal(toMin('07:60'), null);
  assert.equal(toMin(''), null);
  assert.equal(fmtDur(480), '8h00');
  assert.equal(fmtDur(-75, true), '-1h15');
  assert.equal(fmtDur(30, true), '+0h30');
});
test('datas: semana começa na segunda, mês, bissexto', () => {
  assert.equal(weekStart('2027-03-08'), '2027-03-08'); // segunda
  assert.equal(weekStart('2027-03-14'), '2027-03-08'); // domingo
  assert.equal(weekday('2027-03-08'), 1);
  assert.deepEqual(monthRange('2028-02'), ['2028-02-01', '2028-02-29']);
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(isValidDate('2027-02-30'), false);
  assert.equal(daysBetween('2026-12-27', '2027-02-22'), 57);
});

// --- dinheiro ---
test('exemplo do enunciado: 8h x R$ 11,92 = R$ 95,36', () => {
  assert.equal(centsForMinutes(480, RATE), 9536);
  assert.equal(fmtMoney(9536), 'R$ 95,36');
});
test('parseMoney', () => {
  assert.equal(parseMoney('11,92'), 1192);
  assert.equal(parseMoney('R$ 1.234,56'), 123456);
  assert.equal(parseMoney('abc'), null);
});
test('vigência do valor da hora', () => {
  const r = [{ from: '2000-01-01', cents: 1192 }, { from: '2027-03-01', cents: 1300 }];
  assert.equal(rateAt(r, '2027-02-28'), 1192);
  assert.equal(rateAt(r, '2027-03-01'), 1300);
  assert.equal(rateAt([], '2027-03-01'), null);
});

// --- dia ---
test('dia 07-12 / 13-16 = 8h e R$ 95,36', () => {
  const d = calcDay({ date: '2027-01-04', punch: full, schedule: recesso, rateCents: RATE });
  assert.equal(d.worked, 480); assert.equal(d.breakMin, 60); assert.equal(d.expected, 480);
  assert.equal(d.diff, 0); assert.equal(d.extra, 0); assert.equal(d.produced, 9536);
});
test('horas excedentes e pendentes', () => {
  const mais = calcDay({ date: '2027-01-04', punch: { ...full, out: '17:30' }, schedule: recesso, rateCents: RATE });
  assert.equal(mais.worked, 570); assert.equal(mais.extra, 90); assert.equal(mais.diff, 90);
  assert.equal(mais.produced, Math.round(570 * RATE / 60)); // 100% = mesma hora, nada inventado
  const menos = calcDay({ date: '2027-01-04', punch: { ...full, out: '15:00' }, schedule: recesso, rateCents: RATE });
  assert.equal(menos.pending, 60); assert.equal(menos.diff, -60);
});
test('adicional de hora extra só se configurado', () => {
  const d = calcDay({ date: '2027-01-04', punch: { ...full, out: '17:00' }, schedule: recesso, rateCents: RATE, overtimePct: 150 });
  assert.equal(d.extra, 60);
  assert.equal(d.produced, Math.round((480 * RATE + 60 * RATE * 1.5) / 60));
});
test('trabalho em dia não escalado (sábado) conta tudo como excedente', () => {
  const d = calcDay({ date: '2027-01-02', punch: { in: '08:00', out: '12:00' }, schedule: recesso, rateCents: RATE });
  assert.equal(d.expected, 0); assert.equal(d.worked, 240); assert.equal(d.extra, 240);
});
test('registros inválidos', () => {
  assert.ok(workedFromPunch({ in: '07:00', lunchIn: '13:00' }).error);
  assert.ok(workedFromPunch({ in: '12:00', lunchOut: '11:00' }).error);
  assert.ok(workedFromPunch({ in: '7h' }).error);
  assert.equal(workedFromPunch({}).worked, 0);
  assert.equal(workedFromPunch(undefined).worked, 0);
});
test('dia em andamento só conta com "agora" informado', () => {
  assert.equal(workedFromPunch({ in: '07:00' }).worked, 0);
  const w = workedFromPunch({ in: '07:00' }, 9 * 60);
  assert.equal(w.worked, 120); assert.equal(w.open, true);
  const apos = workedFromPunch({ in: '07:00', lunchOut: '12:00', lunchIn: '13:00' }, 14 * 60);
  assert.equal(apos.worked, 300 + 60);
  const almoco = workedFromPunch({ in: '07:00', lunchOut: '12:00' }, 12 * 60 + 30);
  assert.equal(almoco.worked, 300); assert.equal(almoco.open, false);
});
test('escala: só confirmada vale, e respeita vigência', () => {
  const aulas = { ...recesso, id: 'a', kind: 'aulas', effectiveFrom: '2027-03-08', confirmed: false, in: '08:00' };
  assert.equal(scheduleFor([recesso, aulas], '2027-03-10').id, 'r'); // rascunho não altera nada
  aulas.confirmed = true;
  assert.equal(scheduleFor([recesso, aulas], '2027-03-10').id, 'a');
  assert.equal(scheduleFor([recesso, aulas], '2027-03-05').id, 'r');
  assert.equal(expectedMinutes(recesso, '2027-01-03'), 0); // domingo
});

// --- semana ---
function ctxWith(punches, extra = {}) {
  return { punches: new Map(Object.entries(punches)), schedules: [recesso], rates, overtimePct: 100, today: '2027-01-31', ...extra };
}
test('semana seg-sex: R$ 476,80', () => {
  const p = {};
  for (const d of ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']) p[d] = full;
  const w = weekReport('2027-01-06', ctxWith(p));
  assert.equal(w.from, '2027-01-04'); assert.equal(w.to, '2027-01-10');
  assert.equal(w.days.length, 7);
  assert.equal(w.daysWorked, 5); assert.equal(w.worked, 2400); assert.equal(w.expectedTotal, 2400);
  assert.equal(w.produced, 47680); assert.equal(fmtMoney(w.produced), 'R$ 476,80');
  assert.equal(w.diff, 0);
});
test('semana: dias futuros não geram horas "pendentes"', () => {
  const w = weekReport('2027-01-04', ctxWith({ '2027-01-04': full }, { today: '2027-01-04' }));
  assert.equal(w.expectedToDate, 480); assert.equal(w.diff, 0); assert.equal(w.expectedTotal, 2400);
});
test('mudança de valor da hora vale só a partir da vigência', () => {
  const r = [{ from: '2000-01-01', cents: 1192 }, { from: '2027-01-05', cents: 1300 }];
  const days = buildDays('2027-01-04', '2027-01-05', ctxWith({ '2027-01-04': full, '2027-01-05': full }, { rates: r }));
  assert.equal(days[0].produced, 9536); assert.equal(days[1].produced, 10400);
});

test('horas previstas só contam a partir do início do uso (trackingStart)', () => {
  const ctx = ctxWith({ '2027-01-05': full }, { today: '2027-01-06', trackingStart: '2027-01-05' });
  const m = monthReport('2027-01', ctx, [], []);
  assert.equal(m.expectedToDate, 960); // 05 e 06/01; 01/01 (sexta) e 04/01 (segunda) não entram
  assert.equal(m.diff, 480 - 960);
  const sem = monthReport('2027-01', ctxWith({}, { today: '2027-01-06', trackingStart: '2027-01-06' }), [], []);
  assert.equal(sem.expectedToDate, 480);
});

// --- mês ---
test('mês: produzido, bruto, líquido, recebido e divergência são separados', () => {
  const p = {};
  for (let d = 4; d <= 8; d++) p[`2027-01-0${d}`] = full; // 1 semana = 47680
  const ctx = ctxWith(p);
  let m = monthReport('2027-01', ctx, [], []);
  assert.equal(m.produced, 47680); assert.equal(m.gross, 47680);
  assert.equal(m.net, null); // sem descontos cadastrados: não inventa líquido
  assert.equal(m.received, 0); assert.equal(m.divergence, null); assert.equal(m.toReceive, 47680);

  const adj = [
    { id: 1, month: '2027-01', kind: 'add', label: 'Auxílio', mode: 'fixed', value: 10000 },
    { id: 2, month: '*', kind: 'discount', label: 'INSS', mode: 'percent', value: 10 },
  ];
  m = monthReport('2027-01', ctx, adj, [{ id: 'p', month: '2027-01', cents: 50000 }]);
  assert.equal(m.gross, 57680);
  assert.equal(m.discountsTotal, 5768);
  assert.equal(m.net, 51912);
  assert.equal(m.received, 50000);
  assert.equal(m.divergence, 50000 - 51912);
  assert.equal(m.toReceive, 1912);
  // ajuste de outro mês não entra
  assert.equal(monthReport('2027-02', ctx, adj, []).additions.length, 0);
});

// --- faculdade ---
test('calendário UFES 2027/1 tem as datas informadas e a fonte', () => {
  const ev = Object.fromEntries(UFES_2027_1.events.map((e) => [e.id, e]));
  assert.deepEqual([ev.matricula.start, ev.matricula.end], ['2027-02-22', '2027-02-26']);
  assert.deepEqual([ev.processamento.start, ev.processamento.end], ['2027-03-01', '2027-03-04']);
  assert.equal(ev.resultado.start, '2027-03-05');
  assert.deepEqual([ev.recesso.start, ev.recesso.end], ['2027-03-01', '2027-03-07']);
  assert.equal(ev.inicio.start, '2027-03-08');
  assert.deepEqual([ev.cancelamento.start, ev.cancelamento.end], ['2027-03-08', '2027-03-11']);
  assert.deepEqual([ev.ajuste.start, ev.ajuste.end], ['2027-03-25', '2027-03-29']);
  assert.equal(ev.fim.start, '2027-07-13');
  assert.match(UFES_2027_1.resolution, /173\/2026/);
  assert.equal(UFES_2027_1.source, 'https://prograd.ufes.br/calendario');
});
test('alertas por proximidade e fase', () => {
  const evs = UFES_2027_1.events;
  const a = alertsFor(evs, '2026-12-27', 90);
  assert.ok(a.find((x) => x.kind === 'matricula' && x.until === 57 && x.level === 'info'));
  assert.ok(!a.find((x) => x.kind === 'recesso')); // recesso não é alerta
  assert.equal(alertsFor(evs, '2027-02-20').find((x) => x.kind === 'matricula').level, 'soon');
  assert.equal(alertsFor(evs, '2027-03-09').find((x) => x.kind === 'cancelamento').level, 'now');
  assert.ok(!alertsFor(evs, '2027-03-12').find((x) => x.kind === 'cancelamento')); // prazo passou
  assert.equal(phaseAt(evs, '2026-12-27'), 'recesso');
  assert.equal(phaseAt(evs, '2027-03-07'), 'recesso');
  assert.equal(phaseAt(evs, '2027-03-08'), 'aulas');
  assert.equal(phaseAt(evs, '2027-07-13'), 'aulas');
  assert.equal(phaseAt(evs, '2027-07-14'), 'recesso');
  assert.equal(phaseAt([], '2027-03-08'), 'desconhecida');
  assert.equal(nextOfKind(evs, 'cancelamento', '2027-03-09').end, '2027-03-11');
});
test('importação de calendário exige fonte e valida datas', () => {
  assert.throws(() => validateCalendar({ semester: '2027/2', year: 2027, events: [{ title: 'x', start: '2027-08-01' }] }), /fonte/);
  assert.throws(() => validateCalendar({ semester: '2027/2', year: 2027, resolution: 'r', source: 's', events: [{ title: 'x', start: '01/08/2027' }] }), /start/);
  const c = validateCalendar({ semester: '2027/2', year: 2027, resolution: 'r', source: 's', events: [{ kind: 'inicio_aulas', title: 'Início', start: '2027-08-09' }] });
  assert.equal(c.events[0].end, '2027-08-09');
});

// --- integração ---
const meetings = [
  { courseName: 'Contabilidade I', weekday: 1, start: '07:30', end: '09:10', room: 'A1' },
  { courseName: 'Direito', weekday: 3, start: '12:30', end: '14:00', room: 'B2' }, // pega parte do almoço
  { courseName: 'Noturna', weekday: 2, start: '19:00', end: '22:00', room: 'C3' },  // fora do trabalho
];
test('conflitos entre trabalho e aulas (almoço livre não conflita)', () => {
  const c = classConflicts(recesso, meetings);
  assert.equal(c.length, 2);
  assert.equal(c.find((x) => x.courseName === 'Contabilidade I').overlapMin, 100);
  assert.equal(c.find((x) => x.courseName === 'Direito').overlapMin, 60); // só 13:00–14:00
  assert.ok(!c.find((x) => x.courseName === 'Noturna'));
});
test('disponibilidade semanal', () => {
  const a = weeklyAvailability(recesso, meetings);
  assert.equal(a.planned, 2400); assert.equal(a.conflict, 160); assert.equal(a.possible, 2240);
  const seg = a.perDay.find((d) => d.weekday === 1);
  assert.equal(seg.possible, 480 - 100);
});
test('sobreposição entre duas aulas não é contada em dobro', () => {
  const m = [{ weekday: 1, start: '08:00', end: '10:00' }, { weekday: 1, start: '09:00', end: '11:00' }];
  assert.equal(weeklyAvailability(recesso, m).conflict, 180);
});
test('simulação mensal: jan/2027 tem 21 dias úteis seg-sex', () => {
  const s = simulateMonth('2027-01', recesso, [], RATE);
  assert.equal(s.days, 21); assert.equal(s.minutes, 21 * 480); assert.equal(s.cents, 21 * 9536);
  assert.ok(simulateMonth('2027-03', recesso, meetings, RATE).cents < simulateMonth('2027-03', recesso, meetings, RATE, { discountConflicts: false }).cents);
});

// --- simulador ---
test('simulador de remuneração', () => {
  assert.equal(earnings(6, 22, RATE).cents, centsForMinutes(6 * 60 * 22, RATE));
  assert.equal(earnings(8, 1, RATE).cents, 9536);
  const g = hoursForGoal(200000, RATE, 22);
  assert.ok(g.minutes * RATE / 60 >= 200000); // atinge a meta
  assert.ok((g.minutes - 1) * RATE / 60 < 200000); // e é o mínimo
  assert.equal(raise(1192, { pct: 10 }), 1311);
  assert.equal(raise(1192, { newCents: 1500 }), 1500);
  assert.equal(countDays('2027-01', [1, 2, 3, 4, 5]), 21);
});

// --- xlsx ---
test('crc32 conhecido e xlsx gera zip válido', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const x = buildXlsx([{ name: 'Teste', rows: [['A', { v: 'B', bold: true }], [1, { v: 95.36, money: true }]] }]);
  assert.equal(x[0], 0x50); assert.equal(x[1], 0x4b);
  assert.ok(x.length > 500);
});

// --- regras do ponto ---
test('sábado e domingo não são dia de expediente; sem escala não bloqueia', () => {
  assert.equal(isWorkday(recesso, '2027-01-04'), true);  // segunda
  assert.equal(isWorkday(recesso, '2027-01-09'), false); // sábado
  assert.equal(isWorkday(recesso, '2027-01-10'), false); // domingo
  assert.equal(isWorkday(null, '2027-01-09'), true);
});
test('registro salvo é fixo: alterar horário salvo exige motivo; preencher vazio não', () => {
  const salvo = { in: '07:00', lunchOut: '12:00', lunchIn: '', out: '' };
  assert.equal(needsReason(null, { in: '07:00' }), false);
  assert.equal(needsReason(salvo, { ...salvo, lunchIn: '13:00' }), false);
  assert.equal(needsReason(salvo, { ...salvo, in: '07:10' }), true);
  assert.equal(needsReason(salvo, { ...salvo, lunchOut: '' }), true); // apagar horário salvo também conta
});

test('ponto aberto já no minuto da entrada (cronômetro aparece na hora)', () => {
  const r = workedFromPunch({ in: '10:05' }, 10 * 60 + 5);
  assert.equal(r.open, true);
  assert.equal(r.worked, 0);
});

test('banco de horas: lê saldo e soma só dias com ponto após a data', () => {
  assert.equal(parseBankInput('+117:10'), 117 * 60 + 10);
  assert.equal(parseBankInput('-3:30'), -210);
  assert.equal(parseBankInput('117,10'), null);
  const days = [
    { date: '2026-12-27', hasPunch: true, diff: 999 },   // no dia do saldo: não entra
    { date: '2026-12-28', hasPunch: true, diff: 30 },
    { date: '2026-12-29', hasPunch: false, diff: -480 }, // sem ponto: não entra
    { date: '2026-12-30', hasPunch: true, diff: -10 },
  ];
  const b = bankBalance({ minutes: 7030, asOf: '2026-12-27' }, days);
  assert.equal(b.delta, 20); assert.equal(b.total, 7050); assert.equal(b.daysCounted, 2);
  assert.equal(bankBalance(null, days), null);
});

test('mês com total informado: 117:10 a R$ 11,92/h = R$ 1.396,63; com ponto registrado o total é ignorado', () => {
  const m = monthReport('2027-01', ctxWith({}), [], [], { '2027-01': 7030 });
  assert.equal(m.manualTotal, true);
  assert.equal(m.worked, 7030);
  assert.equal(m.produced, 139663);
  const com = monthReport('2027-01', ctxWith({ '2027-01-05': full }), [], [], { '2027-01': 7030 });
  assert.equal(com.manualTotal, false);
  assert.equal(com.worked, 480);
});

test('horário previsto de saída: só entrada, após almoço e saída real', async () => {
  const { predictedExit } = await import('../js/core/day.js');
  const sch = { in: '07:00', lunchOut: '12:00', lunchIn: '13:00', out: '16:00', days: [1, 2, 3, 4, 5], confirmed: true, effectiveFrom: '2000-01-01' };
  const seg = '2027-01-05'; // terça
  assert.equal(predictedExit({ in: '07:10' }, sch, seg), toMin('16:10'));
  assert.equal(predictedExit({ in: '07:10', lunchOut: '12:03' }, sch, seg), toMin('16:10'));
  assert.equal(predictedExit({ in: '07:10', lunchOut: '12:03', lunchIn: '13:03' }, sch, seg), toMin('16:10'));
  assert.equal(predictedExit({ in: '07:10', out: '15:50' }, sch, seg), toMin('15:50'));
  assert.equal(predictedExit({}, sch, seg), null);
  assert.equal(predictedExit({ in: '07:00' }, sch, '2027-01-09'), null); // sábado: sem jornada prevista
});

test('projeção do mês: produzido + restante da jornada prevista', async () => {
  const { projectMonth } = await import('../js/core/period.js');
  const m = { produced: 100000, expectedTotal: 10080, expectedToDate: 4800 };
  const d = { expected: 480, worked: 240 };
  assert.equal(projectMonth(m, d, 1192), 100000 + centsForMinutes(5280 + 240, 1192));
});

test('atrasos: só entrada após o horário da escala, em dia de trabalho', async () => {
  const { lateReport } = await import('../js/core/period.js');
  const sch = { in: '07:00', lunchOut: '12:00', lunchIn: '13:00', out: '16:00', days: [1, 2, 3, 4, 5], confirmed: true, effectiveFrom: '2000-01-01' };
  const punches = new Map([['2027-01-05', { in: '07:12' }], ['2027-01-06', { in: '06:55' }], ['2027-01-09', { in: '08:00', overtime: true }]]);
  const r = lateReport('2027-01', { punches, schedules: [sch] });
  assert.deepEqual(r.days.map((d) => [d.date, d.min]), [['2027-01-05', 12]]);
  assert.equal(r.total, 12);
});

// --- registro flexível (marcações) ---
const M = (...a) => a.map(([t, k]) => ({ t, k }));
test('marcações: jornada com várias pausas soma só os períodos trabalhados', async () => {
  const { workedFromPunch } = await import('../js/core/day.js');
  const marks = M(['07:30', 'in'], ['10:00', 'pause'], ['10:15', 'back'], ['12:00', 'lunch'], ['13:00', 'back'], ['15:00', 'pause'], ['15:20', 'back'], ['16:30', 'out']);
  const w = workedFromPunch({ marks });
  assert.equal(w.worked, 150 + 105 + 120 + 70); // 7h25
  assert.equal(w.breakMin, 15 + 60 + 20);
  assert.equal(w.complete, true); assert.equal(w.open, false);
});
test('marcações: dia em andamento conta até agora; em pausa não conta', async () => {
  const { workedFromPunch } = await import('../js/core/day.js');
  const a = workedFromPunch({ marks: M(['07:30', 'in'], ['10:00', 'pause'], ['10:15', 'back']) }, toMin('11:00'));
  assert.equal(a.worked, 150 + 45); assert.equal(a.open, true);
  const b = workedFromPunch({ marks: M(['07:30', 'in'], ['10:00', 'pause']) }, toMin('11:00'));
  assert.equal(b.worked, 150); assert.equal(b.open, false);
});
test('marcações: sequências incompatíveis e minuto duplicado são recusados', async () => {
  const { validateMarks, nextKinds } = await import('../js/core/day.js');
  assert.ok(validateMarks(M(['07:00', 'in'], ['08:00', 'in'])));        // duas entradas seguidas
  assert.ok(validateMarks(M(['07:00', 'in'], ['08:00', 'back'])));      // retorno sem pausa
  assert.ok(validateMarks(M(['07:00', 'pause'])));                      // começa sem entrada
  assert.ok(validateMarks(M(['07:00', 'in'], ['07:00', 'pause'])));     // duplicado no minuto
  assert.ok(validateMarks(M(['08:00', 'in'], ['07:00', 'out'])));       // fora de ordem
  assert.equal(validateMarks(M(['07:00', 'in'], ['12:00', 'out'], ['14:00', 'in'], ['18:00', 'out'])), null); // nova entrada depois de sair
  assert.deepEqual(nextKinds([]), ['in']);
  assert.deepEqual(nextKinds(M(['07:00', 'in'])), ['pause', 'lunch', 'out']);
  assert.deepEqual(nextKinds(M(['07:00', 'in'], ['09:00', 'pause'])), ['back', 'out']);
  assert.deepEqual(nextKinds(M(['07:00', 'in'], ['09:00', 'out'])), ['in']);
});
test('marcações: registro antigo (4 horários) vira marcações e o resultado não muda', async () => {
  const { marksOf, workedFromPunch, summaryFields } = await import('../js/core/day.js');
  const old = { in: '07:00', lunchOut: '12:00', lunchIn: '13:00', out: '16:00' };
  assert.deepEqual(marksOf(old).map((m) => m.k), ['in', 'lunch', 'back', 'out']);
  assert.equal(workedFromPunch({ marks: marksOf(old) }).worked, workedFromPunch(old).worked);
  assert.deepEqual(summaryFields(marksOf(old)), old);
});
test('marcações: horário fora do previsto não é bloqueado e a saída prevista acompanha o real', async () => {
  const { workedFromPunch, predictedExit } = await import('../js/core/day.js');
  const sch = { in: '07:00', lunchOut: '12:00', lunchIn: '13:00', out: '16:00', days: [1, 2, 3, 4, 5], confirmed: true, effectiveFrom: '2000-01-01' };
  const p = { marks: M(['09:00', 'in'], ['10:00', 'pause'], ['10:30', 'back']) };
  assert.equal(workedFromPunch(p, toMin('11:00')).worked, 60 + 30);
  assert.equal(predictedExit(p, sch, '2027-01-05'), toMin('10:30') + (480 - 60) + 60); // falta 7h, mais o almoço ainda não tirado
});

test('gráfico: a maior barra ocupa a altura toda, zero fica sem altura, empilhada soma as séries', async () => {
  const { stackLayout } = await import('../js/core/chart.js');
  const a = stackLayout([[10], [5], [0]], { w: 300, h: 100 });
  assert.equal(a[0].segs[0].h, 100); assert.equal(a[0].segs[0].y, 0);
  assert.equal(a[1].segs[0].h, 50); assert.equal(a[1].segs[0].y, 50);
  assert.equal(a[2].segs[0].h, 0);
  const b = stackLayout([[6, 4], [3, 2]], { w: 300, h: 100 });
  assert.equal(b[0].segs[0].h, 60); assert.equal(b[0].segs[1].h, 40); assert.equal(b[0].segs[1].y, 0);
  assert.equal(b[1].total, 5);
  assert.equal(stackLayout([[0], [0]], { w: 100, h: 50 })[0].segs[0].h, 0); // sem dados: nada de divisão por zero
});
