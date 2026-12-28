import { S, save, remove } from '../store.js';
import { uid } from '../db.js';
import { esc, money, toast, on, formData, opt, signedMoney, cls } from '../ui.js';
import { todayStr, fmtBR, fmtDur, monthOf, WEEKDAYS, WEEKDAYS_SHORT, monthRange, fmtMonthBR, isValidDate, toMin, daysBetween } from '../core/time.js';
import { allEvents, nextOfKind, phaseAt } from '../core/academic.js';
import { scheduleFor, scheduleMinutes } from '../core/day.js';
import { classConflicts, weeklyAvailability, simulateMonth } from '../core/planner.js';
import { rateAt } from '../core/money.js';
import { meetingsOf } from './faculdade.js';

const KINDS = { recesso: 'Recesso / férias', aulas: 'Período de aulas', outro: 'Outra' };

/** Alerta de mudança de período: aulas chegando e nenhuma escala de aulas CONFIRMADA. Nada é alterado automaticamente. */
export function transitionAlert(today = todayStr()) {
  const ev = nextOfKind(allEvents(S.calendars), 'inicio_aulas', today);
  if (!ev) return null;
  const until = daysBetween(today, ev.start);
  if (until > 60) return null;
  const hasAulas = S.schedules.some((s) => s.kind === 'aulas' && s.confirmed && s.effectiveFrom <= ev.start && s.effectiveFrom >= addDaysSafe(ev.start, -30));
  if (hasAulas) return null;
  const draft = S.schedules.find((s) => s.kind === 'aulas' && !s.confirmed);
  return { until, start: ev.start, draft: !!draft, text: `As aulas começam em ${fmtBR(ev.start)} (${until <= 0 ? 'já começaram' : `em ${until} dia(s)`}) e sua escala de trabalho continua a de recesso. ${draft ? 'Há um rascunho de escala para o período de aulas: revise e confirme.' : 'Cadastre a escala do período de aulas.'} Nada muda sem a sua confirmação.` };
}
const addDaysSafe = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);

/** Escala candidata para análise: rascunho/confirmada de aulas, senão a vigente hoje. */
export function scenarioSchedule(id) {
  return S.schedules.find((s) => s.id === id) || S.schedules.find((s) => s.kind === 'aulas') || scheduleFor(S.schedules, todayStr()) || S.schedules[0] || null;
}

export function availabilitySummary(includePretendida = true) {
  const sched = scenarioSchedule();
  const ms = meetingsOf(includePretendida ? ['matriculada', 'pretendida'] : ['matriculada']);
  if (!sched) return null;
  return { schedule: sched, hasClasses: ms.length > 0, avail: weeklyAvailability(sched, ms), conflicts: classConflicts(sched, ms) };
}

export async function render(page, { q, rerender }) {
  const today = todayStr();
  const evs = allEvents(S.calendars);
  const phase = phaseAt(evs, today);
  const nextStart = nextOfKind(evs, 'inicio_aulas', today);
  const tr = transitionAlert(today);
  const cur = scheduleFor(S.schedules, today);
  const edit = S.schedules.find((s) => s.id === q.e && !s.confirmed);
  const base = S.schedules.find((s) => s.id === q.b);
  const form = edit || (base && { ...base, id: undefined, confirmed: false, name: `${base.name} (nova)`, effectiveFrom: '' });
  const sel = scenarioSchedule(q.s);
  const incP = q.p !== '0';
  const ms = meetingsOf(incP ? ['matriculada', 'pretendida'] : ['matriculada']);
  const ym = /^\d{4}-\d{2}$/.test(q.m || '') ? q.m : (nextStart ? monthOf(nextStart.start) : monthOf(today));
  const conflicts = classConflicts(sel, ms);
  const av = weeklyAvailability(sel, ms);
  const rate = rateAt(S.rates, monthRange(ym)[0]) ?? rateAt(S.rates, today) ?? 0;
  const simNow = cur ? simulateMonth(ym, cur, [], rate) : null;
  const simSel = sel ? simulateMonth(ym, sel, ms, rate) : null;
  const simNom = sel ? simulateMonth(ym, sel, ms, rate, { discountConflicts: false }) : null;

  page.innerHTML = `<h1>Trabalho × Aulas</h1>
    <div class="card hl"><div class="row sp"><div><div class="muted small">Período agora</div><b>${phase === 'aulas' ? 'Período de aulas' : phase === 'recesso' ? 'Recesso / férias' : 'Sem calendário com início e fim'}</b></div>
      <div>${nextStart ? `<span class="pill info">aulas começam ${fmtBR(nextStart.start)}</span>` : ''}</div></div>
      <p class="small muted" style="margin:6px 0 0">Escala vigente hoje: ${cur ? `<b>${esc(cur.name)}</b> — ${esc(cur.in)}–${esc(cur.lunchOut)} / ${esc(cur.lunchIn)}–${esc(cur.out)}, ${fmtDur(scheduleMinutes(cur))}/dia` : 'nenhuma'}</p></div>
    ${tr ? `<div class="alert soon"><b>${esc(tr.text)}</b></div>` : ''}

    <h2 style="margin-top:16px">Escalas de trabalho</h2>
    ${S.schedules.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)).map((s) => `<div class="card" style="margin-bottom:8px"><div class="row sp"><b>${esc(s.name)}</b><span class="pill ${s.confirmed ? 'ok' : 'warn'}">${s.confirmed ? 'confirmada' : 'rascunho'}</span></div>
      <div class="small muted">${esc(KINDS[s.kind] || '')} · ${s.days.map((d) => WEEKDAYS_SHORT[d]).join(', ')} · ${esc(s.in)}–${esc(s.lunchOut)} / ${esc(s.lunchIn)}–${esc(s.out)} (${fmtDur(scheduleMinutes(s))}/dia) · vale a partir de ${s.effectiveFrom <= '2000-01-01' ? 'sempre' : fmtBR(s.effectiveFrom)}</div>
      <div class="row"><button class="link" data-s="${esc(s.id)}">analisar</button>${s.confirmed ? `<button class="link" data-base="${esc(s.id)}">usar como base</button>` : `<button class="link" data-edit="${esc(s.id)}">editar</button><button class="primary" data-confirm="${esc(s.id)}">Confirmar e ativar</button>`}<button class="link" data-del="${esc(s.id)}">excluir</button></div></div>`).join('')}

    <details class="fold" ${form ? 'open' : ''}><summary><span>${edit ? 'Editar rascunho' : 'Nova escala (cria rascunho)'}</span></summary><div class="body"><form data-form="sch">
      <p class="small muted">A escala só passa a valer depois que você clicar em “Confirmar e ativar”. Escalas confirmadas não são editadas (preservam o histórico de horas previstas); use “usar como base”.</p>
      <div class="form"><div class="full"><label>Nome</label><input name="name" required maxlength="80" value="${esc(form?.name || '')}"></div>
        <div><label>Tipo</label><select name="kind">${Object.entries(KINDS).map(([k, v]) => opt(k, v, form?.kind || 'aulas')).join('')}</select></div>
        <div><label>Vale a partir de</label><input type="date" name="effectiveFrom" required value="${esc(form?.effectiveFrom || (nextStart?.start ?? ''))}"></div>
        <div class="full"><label>Dias de trabalho</label><div class="row">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label class="chk"><input type="checkbox" name="day${d}" ${(form?.days || [1, 2, 3, 4, 5]).includes(d) ? 'checked' : ''}>${WEEKDAYS_SHORT[d]}</label>`).join('')}</div></div>
        <div><label>Entrada</label><input type="time" name="in" required value="${esc(form?.in || '07:00')}"></div><div><label>Saída p/ almoço</label><input type="time" name="lunchOut" required value="${esc(form?.lunchOut || '12:00')}"></div>
        <div><label>Retorno</label><input type="time" name="lunchIn" required value="${esc(form?.lunchIn || '13:00')}"></div><div><label>Saída final</label><input type="time" name="out" required value="${esc(form?.out || '16:00')}"></div>
        <div class="full row"><button class="primary" type="submit">Salvar rascunho</button>${form ? '<button type="button" data-cancel>Cancelar</button>' : ''}</div></div></form></div></details>

    <h2 style="margin-top:16px">Análise: escala × aulas</h2>
    <div class="card"><div class="form">
      <div><label>Escala analisada</label><select data-sel="s">${S.schedules.map((s) => opt(s.id, `${s.name}${s.confirmed ? '' : ' (rascunho)'}`, sel?.id)).join('')}</select></div>
      <div><label>Mês da simulação</label><input type="month" data-sel="m" value="${ym}"></div>
      <div class="full chk"><input type="checkbox" id="incp" data-sel="p" ${incP ? 'checked' : ''}><label for="incp" style="margin:0;color:inherit">Incluir disciplinas “pretendidas” (além das matriculadas)</label></div></div>
      ${!ms.length ? '<p class="note">Cadastre as disciplinas e horários em Faculdade → Disciplinas para analisar conflitos.</p>' : ''}</div>
    <div class="card" style="margin-top:12px"><h2>Conflitos</h2>${conflicts.length ? `<table><tr><th>Dia</th><th>Disciplina</th><th>Aula</th><th class="r">Conflito</th></tr>${conflicts.map((c) => `<tr><td>${WEEKDAYS[c.weekday]}</td><td>${esc(c.courseName)}</td><td>${esc(c.start)}–${esc(c.end)}</td><td class="r neg">${fmtDur(c.overlapMin)}</td></tr>`).join('')}</table>` : `<p class="empty">${ms.length ? '✓ Nenhum conflito entre o horário de trabalho e as aulas.' : 'Sem aulas cadastradas.'}</p>`}
      <p class="small muted">Só conta como conflito a sobreposição com horas de trabalho; o intervalo de almoço fica livre.</p></div>
    <details class="fold"><summary><span>Disponibilidade semanal</span></summary><div class="body"><div class="scroll"><table><tr><th>Dia</th><th class="r">Trabalho previsto</th><th class="r">Em aula</th><th class="r">Conflito</th><th class="r">Possível</th></tr>
      ${av.perDay.filter((d) => d.planned || d.classMin).map((d) => `<tr><td>${WEEKDAYS[d.weekday]}</td><td class="r">${fmtDur(d.planned)}</td><td class="r">${fmtDur(d.classMin)}</td><td class="r ${d.conflict ? 'neg' : ''}">${fmtDur(d.conflict)}</td><td class="r">${fmtDur(d.possible)}</td></tr>`).join('')}
      <tr class="total"><td>Semana</td><td class="r">${fmtDur(av.planned)}</td><td class="r">${fmtDur(av.classMin)}</td><td class="r">${fmtDur(av.conflict)}</td><td class="r">${fmtDur(av.possible)}</td></tr></table></div></div></details>
    <div class="card" style="margin-top:12px"><h2>Simulação — ${esc(fmtMonthBR(ym))}</h2>
      <div class="grid stats">
        <div class="card stat"><div class="l">Escala vigente hoje (sem aulas)</div><div class="v">${simNow ? money(simNow.cents) : '—'}</div><div class="s">${simNow ? `${fmtDur(simNow.minutes)} em ${simNow.days} dias` : ''}</div></div>
        <div class="card stat"><div class="l">Escala analisada (com aulas)</div><div class="v">${simSel ? money(simSel.cents) : '—'}</div><div class="s">${simSel ? `${fmtDur(simSel.minutes)} em ${simSel.days} dias` : ''}</div></div>
        <div class="card stat"><div class="l">Perdido por conflitos</div><div class="v ${cls(-(simNom.cents - simSel.cents))}">${money(simNom.cents - simSel.cents)}</div><div class="s">${fmtDur(simNom.minutes - simSel.minutes)}</div></div>
        <div class="card stat"><div class="l">Diferença vs. hoje</div><div class="v ${cls(simSel.cents - (simNow?.cents ?? 0))}">${signedMoney(simSel.cents - (simNow?.cents ?? 0))}</div><div class="s">a ${money(rate)}/h</div></div></div>
      <p class="note">Projeção estimada: considera todos os dias da semana do mês, sem feriados, faltas ou deslocamento. Não é ganho realizado.</p></div>`;

  const go = (extra) => { const p = new URLSearchParams({ s: sel?.id || '', m: ym, p: incP ? '1' : '0', ...extra }); location.hash = `#/integracao?${p}`; };
  on(page, 'click', '[data-s]', (el) => go({ s: el.dataset.s }));
  on(page, 'change', '[data-sel]', () => {
    go({ s: page.querySelector('[data-sel=s]').value, m: page.querySelector('[data-sel=m]').value || ym, p: page.querySelector('[data-sel=p]').checked ? '1' : '0' });
  });
  on(page, 'click', '[data-edit]', (el) => { location.hash = `#/integracao?e=${el.dataset.edit}`; });
  on(page, 'click', '[data-base]', (el) => { location.hash = `#/integracao?b=${el.dataset.base}`; });
  on(page, 'click', '[data-cancel]', () => { location.hash = '#/integracao'; });
  on(page, 'click', '[data-confirm]', async (el) => {
    const s = S.schedules.find((x) => x.id === el.dataset.confirm);
    if (!confirm(`Ativar “${s.name}” a partir de ${fmtBR(s.effectiveFrom)}?\nA jornada prevista dos dias a partir dessa data passará a seguir esta escala.`)) return;
    await save('schedules', { ...s, confirmed: true, confirmedAt: new Date().toISOString() });
    toast('Escala confirmada'); rerender();
  });
  on(page, 'click', '[data-del]', async (el) => {
    const s = S.schedules.find((x) => x.id === el.dataset.del);
    if (s.confirmed && S.schedules.filter((x) => x.confirmed).length <= 1) return toast('Mantenha ao menos uma escala confirmada.', true);
    if (!confirm(`Excluir a escala “${s.name}”?${s.confirmed ? ' Dias já registrados voltarão a usar a escala anterior no cálculo da jornada prevista.' : ''}`)) return;
    await remove('schedules', s.id); rerender();
  });
  on(page, 'submit', 'form[data-form=sch]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el);
    const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => f[`day${d}`]);
    const [a, b, c, d] = [f.in, f.lunchOut, f.lunchIn, f.out].map(toMin);
    if (!days.length) return toast('Escolha ao menos um dia.', true);
    if (!(a < b && b < c && c < d)) return toast('Os horários devem estar em ordem: entrada < saída almoço < retorno < saída final.', true);
    if (!isValidDate(f.effectiveFrom)) return toast('Informe a data de início de vigência.', true);
    await save('schedules', { id: edit?.id || uid(), name: f.name.trim(), kind: f.kind, days, in: f.in, lunchOut: f.lunchOut, lunchIn: f.lunchIn, out: f.out, effectiveFrom: f.effectiveFrom, confirmed: false });
    toast('Rascunho salvo — falta confirmar para valer'); location.hash = '#/integracao'; rerender();
  });
}
