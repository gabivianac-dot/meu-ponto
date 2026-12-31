import { S, ctx, savePunch, removePunch } from '../store.js';
import { esc, money, toast, on, formData, cls } from '../ui.js';
import { icon } from '../icons.js';
import { todayStr, nowHHMM, addDays, fmtBR, WEEKDAYS, weekday, fmtDur, isValidDate } from '../core/time.js';
import { calcDay, scheduleFor, workedFromPunch, isWorkday } from '../core/day.js';
import { rateAt } from '../core/money.js';
import { celebrate } from '../fx.js';

const FIELDS = [['in', 'Entrada'], ['lunchOut', 'Saída p/ almoço'], ['lunchIn', 'Retorno do almoço'], ['out', 'Saída final']];

/** Resultado do dia, usando "agora" apenas se a data for hoje. */
export function dayResult(date) {
  const c = ctx();
  return calcDay({
    date, punch: S.punches.get(date), schedule: scheduleFor(S.schedules, date),
    rateCents: rateAt(S.rates, date) ?? 0, overtimePct: c.overtimePct, nowMinute: date === c.today ? c.nowMinute : null,
  });
}

export function nextField(punch) {
  if (!punch) return FIELDS[0];
  return FIELDS.find(([k]) => !punch[k]) || null;
}

export function dayCardHtml(r) {
  const diffTxt = r.expected === 0 && r.worked === 0 ? '—' : fmtDur(r.diff, true);
  const status = r.error ? `<span class="pill bad">${esc(r.error)}</span>` : r.open ? '<span class="pill info">em andamento</span>' : r.hasPunch && !r.complete ? '<span class="pill warn">incompleto</span>' : r.hasPunch ? '<span class="pill ok">completo</span>' : '<span class="pill">sem registro</span>';
  return `<div class="grid stats">
    <div class="card stat"><div class="l">Trabalhadas</div><div class="v">${fmtDur(r.worked)}</div><div class="s">intervalo ${fmtDur(r.breakMin)}</div></div>
    <div class="card stat"><div class="l">Jornada prevista</div><div class="v">${fmtDur(r.expected)}</div><div class="s">${r.expected ? '' : 'não é dia de trabalho na escala'}</div></div>
    <div class="card stat"><div class="l">Diferença</div><div class="v ${cls(r.diff)}">${diffTxt}</div><div class="s">${r.extra ? `excedente ${fmtDur(r.extra)}` : r.pending && r.complete ? `pendente ${fmtDur(r.pending)}` : r.pending ? 'ainda faltam horas' : ''}</div></div>
    <div class="card stat"><div class="l">Valor produzido</div><div class="v">${money(r.produced)}</div><div class="s">${money(r.rateCents)}/h · ${status}</div></div>
  </div>`;
}

export async function render(page, { q, rerender }) {
  const today = todayStr();
  const date = isValidDate(q.d || '') ? q.d : today;
  const punch = S.punches.get(date);
  const r = dayResult(date);
  const offDay = !isWorkday(scheduleFor(S.schedules, date), date);
  const overtime = !!(punch?.overtime || q.ot === '1');
  const blocked = offDay && !punch && !overtime; // fim de semana/folga: só como hora extra
  const editing = !!punch && q.edit === '1';
  const nxt = date === today && !blocked ? nextField(punch) : null;
  const logs = S.punchLog.filter((l) => l.date === date);
  const recent = [...S.punches.keys()].sort().reverse().slice(0, 14);
  const base = `#/ponto?d=${date}`;

  page.innerHTML = `
    <h1>Ponto</h1>
    <div class="nav-row">
      <button data-go="${addDays(date, -1)}" aria-label="Dia anterior">‹</button>
      <div class="t">${esc(WEEKDAYS[weekday(date)])}, ${fmtBR(date)}${date === today ? ' <span class="pill ok">hoje</span>' : ''}${overtime ? ' <span class="pill warn">hora extra</span>' : ''}</div>
      <button data-go="${addDays(date, 1)}" aria-label="Próximo dia">›</button>
    </div>
    ${blocked ? `<div class="card"><h2>Sem expediente</h2><p>${esc(WEEKDAYS[weekday(date)])} não é dia de trabalho na sua escala, então o ponto fica fechado.</p><p class="small muted">Só abra se você realmente fez <b>hora extra</b> neste dia. O registro entra como hora extra.</p>${date === today ? `<button class="primary big" data-act="quickot">${icon('clock', 24)} Bater ponto · hora extra (${nowHHMM()})</button>` : ''}<a class="btn" href="${base}&ot=1" style="text-decoration:none">Digitar horário de hora extra</a></div>` : ''}
    ${date === today && nxt ? `<button class="primary big" data-act="quick">${icon('clock', 24)} Bater ponto · ${esc(nxt[1])} (${nowHHMM()})</button>` : ''}
    ${date === today && !blocked && !nxt ? '<div class="note">Os 4 registros de hoje já foram feitos e estão fixados.</div>' : ''}
    <div style="margin:12px 0">${dayCardHtml(r)}</div>
    ${S.settings.testMode && punch ? '<button class="danger" data-act="delpunch" style="margin-bottom:12px">Excluir registro deste dia (modo teste)</button>' : ''}
    ${blocked ? '' : `<form class="card" data-form="punch">
      <h2>${editing ? 'Corrigir registro' : punch ? `${icon('lock', 20)} Registro salvo e fixado` : 'Registrar manualmente'}</h2>
      <p class="muted small">${editing ? 'Informe o motivo. O horário anterior fica guardado no histórico.' : punch ? 'Horários salvos não mudam sozinhos. Para alterar um deles, toque em “Corrigir registro”.' : 'Se esqueceu de bater na hora, digite o horário que realmente foi registrado no ponto da empresa.'}</p>
      <div class="punch">
        ${FIELDS.map(([k, label]) => { const locked = !!punch?.[k] && !editing; return `<div class="p ${nxt && nxt[0] === k ? 'next' : ''}"><label for="f-${k}">${label}</label><input id="f-${k}" type="time" name="${k}" value="${esc(punch?.[k] || '')}" ${locked ? 'readonly' : ''}>${locked ? '' : `<button type="button" class="link" data-act="now" data-f="${k}">agora</button>`}</div>`; }).join('')}
      </div>
      <div class="form" style="margin-top:10px">
        <div class="full"><label for="f-note">Observações</label><input id="f-note" name="note" value="${esc(punch?.note || '')}" maxlength="300"></div>
        ${editing ? '<div class="full"><label for="f-reason">Motivo da correção (fica no histórico)</label><input id="f-reason" name="reason" maxlength="200" placeholder="ex.: esqueci de bater na volta do almoço"></div>' : ''}
      </div>
      <div class="row" style="margin-top:12px">
        <button class="primary" type="submit">${editing ? 'Salvar correção' : 'Salvar'}</button>
        ${punch && !editing ? `<a class="btn" href="${base}&edit=1" style="text-decoration:none">Corrigir registro</a>` : ''}
        ${editing ? `<a class="btn" href="${base}" style="text-decoration:none">Cancelar</a>` : ''}
      </div>
    </form>`}
    <div class="card" style="margin-top:12px">
      <h2>Histórico de alterações deste dia</h2>
      ${logs.length ? logs.map((l) => `<div class="log"><b>${new Date(l.at).toLocaleString('pt-BR')}</b> · ${esc(l.source)}${l.reason ? ` · “${esc(l.reason)}”` : ''}<br><span class="muted">${l.before ? esc(fmt(l.before)) : '(sem registro)'} → ${l.after ? esc(fmt(l.after)) : '(excluído)'}</span></div>`).join('') : '<p class="muted small">Nenhuma alteração registrada.</p>'}
    </div>
    <div class="card" style="margin-top:12px">
      <h2>Últimos dias registrados</h2>
      ${recent.length ? `<div class="scroll"><table><tr><th>Dia</th><th class="r">Horas</th><th class="r">Valor</th></tr>${recent.map((d) => { const x = dayResult(d); return `<tr class="click" data-go="${d}"><td>${esc(WEEKDAYS[weekday(d)].slice(0, 3))} ${fmtBR(d)}${S.punches.get(d)?.overtime ? ' <span class="pill warn">extra</span>' : ''}</td><td class="r">${fmtDur(x.worked)}</td><td class="r">${money(x.produced)}</td></tr>`; }).join('')}</table></div>` : '<p class="empty">Nenhum registro ainda.</p>'}
    </div>`;

  const go = (d) => { location.hash = `#/ponto?d=${d}`; };
  on(page, 'click', '[data-go]', (el) => go(el.dataset.go));
  on(page, 'click', '[data-act=delpunch]', async () => {
    if (!confirm('Excluir o registro deste dia? Só use em teste.')) return;
    try { await removePunch(date); toast('Registro excluído'); location.hash = base; rerender(); } catch (e) { toast(e.message, true); }
  });
  on(page, 'click', '[data-act=quickot]', async () => {
    if (!confirm('Hoje não é dia de trabalho. Registrar a entrada como hora extra?')) return;
    try { await savePunch(date, { in: nowHHMM(), overtime: true }, { source: 'botão' }); } catch (e) { return toast(e.message, true); }
    toast(`Entrada (hora extra) registrada às ${nowHHMM()}`);
    location.hash = base; rerender();
  });
  on(page, 'click', '[data-act=now]', (el) => { page.querySelector(`[name=${el.dataset.f}]`).value = nowHHMM(); });
  on(page, 'click', '[data-act=quick]', async () => {
    const cur = S.punches.get(date) || {};
    const n = nextField(cur);
    if (!n) return;
    try {
      await savePunch(date, { ...cur, [n[0]]: nowHHMM(), overtime }, { source: 'botão' });
    } catch (e) { return toast(e.message, true); }
    const rr = dayResult(date);
    celebrate(n[0], { time: nowHHMM(), complete: n[0] === 'out' && rr.expected > 0 && rr.worked >= rr.expected });
    rerender();
  });
  on(page, 'submit', 'form[data-form=punch]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el);
    const test = workedFromPunch(f);
    if (test.error) return toast(test.error, true);
    const reason = (f.reason || '').trim();
    if (editing && !reason) return toast('Informe o motivo da correção.', true);
    try {
      await savePunch(date, { ...f, overtime }, { reason, source: editing ? 'correção' : punch ? 'complemento' : 'manual' });
    } catch (e) { return toast(e.message, true); }
    toast('Registro salvo'); location.hash = base; rerender();
  });
}

const fmt = (p) => [p.in, p.lunchOut, p.lunchIn, p.out].map((x) => x || '--:--').join(' · ') + (p.note ? ` (${p.note})` : '');
