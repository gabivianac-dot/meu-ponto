import { S, ctx, closingCountdown } from '../store.js';
import { esc, money, cls, barHtml } from '../ui.js';
import { icon } from '../icons.js';
import { todayStr, nowHHMM, minToHHMM, MONTHS, addMonths, fmtBR, fmtBRshort, fmtDur, monthOf, WEEKDAYS, WEEKDAYS_SHORT, daysBetween, fmtMonthBR } from '../core/time.js';
import { weekReport, monthReport, buildDays, bankBalance, projectMonth } from '../core/period.js';
import { allEvents, alertsFor, nextOfKind } from '../core/academic.js';
import { scheduleFor, isWorkday, predictedExit, marksOf } from '../core/day.js';
import { dayResult, punchButtonsHtml, bindPunchButtons } from './ponto.js';
import { nextClasses, alertHtml } from './faculdade.js';
import { transitionAlert, availabilitySummary } from './integracao.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export async function render(page, { rerender }) {
  page.classList.add('painel');
  const today = todayStr();
  const c = ctx();
  const day = dayResult(today);
  const week = weekReport(today, c);
  const month = monthReport(monthOf(today), c, S.adjustments, S.payments, S.settings.monthTotals);
  const punch = S.punches.get(today);
  const blocked = !punch && !isWorkday(scheduleFor(S.schedules, today), today); // fim de semana/folga: só como hora extra
  const now = new Date(), hr = now.getHours();
  const greet = hr < 5 ? 'Boa madrugada' : hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite';
  const sch = scheduleFor(S.schedules, today);
  const exitMin = predictedExit(punch, sch, today);
  const pct = day.expected ? Math.min(100, Math.round((day.worked / day.expected) * 100)) : 0;
  const dm = [...new Set([...S.punches.keys()].map(monthOf).concat(Object.keys(S.settings.monthTotals || {})))].sort();
  let totalMin = 0;
  if (dm.length) for (let m = dm[0], end = [monthOf(today), dm[dm.length - 1]].sort().pop(); m <= end; m = addMonths(m, 1)) totalMin += monthReport(m, c, S.adjustments, S.payments, S.settings.monthTotals).worked;
  const proj = sch && day.expected ? projectMonth(month, day, day.rateCents) : null;
  const hms = (sec) => [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map((n) => String(n).padStart(2, '0')).join(':');
  const bank = S.settings.bank ? bankBalance(S.settings.bank, buildDays(S.settings.bank.asOf, today, c)) : null;
  const evs = allEvents(S.calendars);
  const alerts = alertsFor(evs, today, 120);
  const classes = nextClasses(3);
  const provas = S.assessments.filter((a) => !a.done && a.date >= today && daysBetween(today, a.date) <= 21).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const cd = closingCountdown(today);
  const tr = transitionAlert(today);
  const avail = availabilitySummary();
  const evOne = (kind) => nextOfKind(evs, kind, today);
  const mat = evOne('matricula'), ini = evOne('inicio_aulas'), can = evOne('cancelamento'), aj = evOne('ajuste');
  const when = (e) => (e ? `${fmtBR(e.start)}${e.end !== e.start ? ` a ${fmtBR(e.end)}` : ''}${e.start > today ? ` (em ${daysBetween(today, e.start)} dias)` : ' (em andamento)'}` : 'não cadastrado');

  page.innerHTML = `
    <header class="home-head"><div class="hi">${greet}</div><div class="dt">${WEEKDAYS[now.getDay()]}, ${now.getDate()} de ${MONTHS[now.getMonth()]}</div></header>
    <section class="home-hero" aria-label="Meu dinheiro hoje">
      <div class="top"><span class="k">${icon('trend', 16)} Ganho hoje</span><span class="chip ${day.open ? 'on' : ''}">${day.open ? '<i class="dot"></i>Trabalhando' : day.complete ? 'Dia encerrado' : punch ? 'Em pausa' : 'Aguardando entrada'}</span></div>
      <div class="money" data-money data-rate="${day.rateCents}" data-exp="${day.expected}" data-pct="${S.settings.overtimePct || 100}">${money(day.produced)}</div>
      <div class="sub">valor das horas registradas · não é pagamento confirmado</div>
      <div class="jbar" role="progressbar" aria-label="Progresso da jornada" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i data-w="${pct}" data-live-bar data-exp="${day.expected}"></i></div>
      <div class="jrow"><span><span data-live>${hms(day.worked * 60)}</span> de ${fmtDur(day.expected)}</span><b data-pct-txt>${pct}%</b></div>
      <div class="grid3">
        <div><span>Saída prevista</span><b>${exitMin == null ? '—' : minToHHMM(exitMin)}</b></div>
        <div><span>Faltam</span><b data-exit="${exitMin ?? ''}">${exitMin == null ? '—' : day.complete ? 'Concluída' : day.open ? '…' : 'a partir da entrada'}</b></div>
        <div><span>Horas hoje</span><b>${fmtDur(day.worked)}</b></div>
      </div>
    </section>
    <div class="home-tiles">
      <div><span>Semana</span><b>${money(week.produced)}</b></div>
      <div><span>${esc(cap(MONTHS[now.getMonth()]))}</span><b>${money(month.produced)}</b></div>
      <div><span>Previsão do mês</span><b>${proj == null ? '—' : money(proj)}</b><small>se seguir a jornada prevista</small></div>
    </div>
    <section class="home-hours" aria-label="Total de horas"><h2>${icon('clock', 20)} Total de horas</h2><div class="home-tiles four"><div><span>Hoje</span><b>${fmtDur(day.worked)}</b><small>de ${fmtDur(day.expected)} previstas</small></div><div><span>Semana</span><b>${fmtDur(week.worked)}</b><small>de ${fmtDur(week.expectedTotal)} previstas</small></div><div><span>${esc(cap(MONTHS[now.getMonth()]))}</span><b>${fmtDur(month.worked)}</b><small>${fmtDur(month.expectedToDate)} previstas até hoje · extras ${fmtDur(month.extra)}</small></div><div><span>Desde o início</span><b>${fmtDur(totalMin)}</b><small>todos os meses registrados</small></div></div></section>
    ${S.settings.monthGoal ? `<div class="home-goal"><div class="jrow"><span>Meta de ${esc(MONTHS[now.getMonth()])} · ${money(month.produced)} de ${money(S.settings.monthGoal)}</span><b>${Math.min(100, Math.round((month.produced / S.settings.monthGoal) * 100))}%</b></div>${barHtml(month.produced, S.settings.monthGoal)}</div>` : ''}
    ${S.punches.size === 0 ? '<div class="note"><b>Primeira vez aqui?</b> <a href="#/tutorial">Veja o tutorial rápido</a>.</div>' : ''}
    ${tr ? `<div class="alert soon"><b>${esc(tr.text)}</b> <a href="#/integracao">Abrir</a></div>` : ''}
    ${blocked ? `<button class="primary big" data-mark="in" data-ot="1">${icon('clock', 24)} Bater ponto · hora extra (${nowHHMM()})</button><div class="note"><b>Hoje (${esc(WEEKDAYS[new Date().getDay()].toLowerCase())}) não é dia de trabalho.</b> Bater o ponto agora registra a entrada como <b>hora extra</b>.</div>` : punchButtonsHtml(punch)}

    <div class="grid two" style="margin-top:14px">
      <section class="card"><h2>${icon('clock', 20)} Meu ponto</h2><div class="mini"><div><span>Trabalhadas</span><b>${fmtDur(day.worked)}</b></div><div><span>Prevista</span><b>${fmtDur(day.expected)}</b></div><div><span>Diferença</span><b class="${cls(day.diff)}">${day.expected === 0 && day.worked === 0 ? '—' : fmtDur(day.diff, true)}</b></div></div>
        <p class="small muted" style="margin:10px 0 4px">Hoje: ${marksOf(punch).map((m) => m.t).join(' · ') || '--:--'}</p>
        <p style="margin:6px 0 0"><b>No mês:</b> ${fmtDur(month.worked)} em ${month.daysWorked} dia(s) · previstas até hoje ${fmtDur(month.expectedToDate)} <span class="${cls(month.diff)}">(${fmtDur(month.diff, true)})</span></p></section>

      ${bank ? `<section class="card"><h2>${icon('clock', 20)} Banco de horas</h2><div class="stat" style="padding:0"><div class="v ${cls(bank.total)}">${fmtDur(bank.total, true)}</div><div class="s">saldo fechado até ${fmtBR(bank.asOf)}: ${fmtDur(bank.initial, true)} · desde então: ${fmtDur(bank.delta, true)} em ${bank.daysCounted} dia(s) com ponto</div></div></section>` : ''}
      <section class="card"><h2>${icon('wallet', 20)} Meu dinheiro</h2>
        <table><tr><td>Acumulado em ${esc(fmtMonthBR(monthOf(today)).split(' de ')[0])}</td><td class="r"><b>${money(month.produced)}</b></td></tr>
        <tr><td>Devo receber (${month.net == null ? 'bruto' : 'líquido'} estimado)</td><td class="r">${money(month.expectedPay)}</td></tr><tr><td>Efetivamente recebido</td><td class="r">${month.hasPayment ? `<b>${money(month.received)}</b>` : '<span class="muted">nenhum pagamento</span>'}</td></tr></table>
        <p class="small muted" style="margin:8px 0 0">“Produzi” é o valor das horas registradas, não pagamento confirmado.</p></section>

      <section class="card"><h2>${icon('cap', 20)} Minha faculdade</h2>
        <h3 style="margin-top:2px">Próximas aulas</h3>${classes.length ? classes.map((m) => `<div class="log"><b>${WEEKDAYS_SHORT[m.weekday]} ${fmtBRshort(m.date)} · ${esc(m.start)}–${esc(m.end)}</b> ${esc(m.courseName)}${m.room ? ` · sala ${esc(m.room)}` : ''}</div>`).join('') : '<p class="muted small" style="margin:0">Nenhuma aula cadastrada para os próximos dias.</p>'}
        <h3>Provas e trabalhos</h3>${provas.length ? provas.map((a) => `<div class="log"><b>${a.type === 'prova' ? 'Prova' : 'Entrega'}:</b> ${esc(a.title)} · ${fmtBR(a.date)} <span class="pill ${daysBetween(today, a.date) <= 7 ? 'warn' : 'info'}">${daysBetween(today, a.date) === 0 ? 'hoje' : `${daysBetween(today, a.date)} dia(s)`}</span></div>`).join('') : '<p class="muted small" style="margin:0">Nada nos próximos 21 dias.</p>'}</section>

      <section class="card"><h2>${icon('bell', 20)} Próximos eventos</h2>${alerts.length ? alerts.slice(0, 6).map(alertHtml).join('') : '<p class="muted">Sem eventos acadêmicos próximos.</p>'}</section>
    </div>

    <details class="fold"><summary><span>Fechamentos semanal e mensal</span></summary><div class="body">
      <div class="cmp" style="grid-template-columns:72px 1fr 128px"><span>Semanal</span>${barHtml(7 - cd.weekDays, 7)}<span class="r">${cd.weekDays === 0 ? 'fecha hoje' : `em ${cd.weekDays} dia(s)`} · dom ${fmtBRshort(cd.weekEnd)}</span></div>
      <div class="cmp" style="grid-template-columns:72px 1fr 128px"><span>Mensal</span>${barHtml(Number(today.slice(8)), Number(cd.monthEnd.slice(8)))}<span class="r">${cd.monthDays === 0 ? 'fecha hoje' : `em ${cd.monthDays} dia(s)`} · ${fmtBRshort(cd.monthEnd)}</span></div></div></details>

    <section class="card" style="margin-top:12px"><h2>Respostas rápidas</h2><table>
      <tr><td>Quando começam as aulas?</td><td>${esc(when(ini))}</td></tr>
      <tr><td>Quando é a matrícula?</td><td>${esc(when(mat))}</td></tr>
      <tr><td>Até quando posso cancelar disciplina?</td><td>${can ? `até ${fmtBR(can.end)}${can.end >= today ? ` (em ${daysBetween(today, can.end)} dias)` : ' — prazo encerrado'}` : 'não cadastrado'}</td></tr>
      <tr><td>Ajuste de matrícula</td><td>${esc(when(aj))}</td></tr>
      <tr><td>Disponibilidade de trabalho quando as aulas voltarem</td><td>${avail && avail.hasClasses ? `${fmtDur(avail.avail.possible)} de ${fmtDur(avail.avail.planned)} por semana (${avail.conflicts.length} conflito(s)) · <a href="#/integracao">detalhes</a>` : 'cadastre disciplinas e horários para calcular · <a href="#/faculdade/disciplinas">cadastrar</a>'}</td></tr></table></section>`;

  bindPunchButtons(page, rerender);
}
