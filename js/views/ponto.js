import { S, ctx, saveMarks, saveNote, punchNow, removePunch } from '../store.js';
import { esc, money, toast, on, formData, cls } from '../ui.js';
import { icon } from '../icons.js';
import { todayStr, nowHHMM, addDays, fmtBR, WEEKDAYS, weekday, fmtDur, isValidDate } from '../core/time.js';
import { calcDay, scheduleFor, isWorkday, marksOf, nextKinds, MARK_LABEL } from '../core/day.js';
import { rateAt } from '../core/money.js';
import { celebrate } from '../fx.js';
import { notifyPunch } from '../notify.js';


/** Resultado do dia, usando "agora" apenas se a data for hoje. */
export function dayResult(date) {
  const c = ctx();
  return calcDay({
    date, punch: S.punches.get(date), schedule: scheduleFor(S.schedules, date),
    rateCents: rateAt(S.rates, date) ?? 0, overtimePct: c.overtimePct, nowMinute: date === c.today ? c.nowMinute : null,
  });
}

const BTN = { in: 'Iniciar trabalho', pause: 'Registrar pausa', lunch: 'Saída para almoço', back: 'Retornar ao trabalho', out: 'Finalizar trabalho' };
const FX = { in: 'in', pause: 'pause', lunch: 'lunchOut', back: 'lunchIn', out: 'out' };

/** Botões de ponto conforme a situação atual (sem sequência fixa). hoje = registro de hoje (ou undefined). */
export function punchButtonsHtml(punch) {
  const marks = marksOf(punch), kinds = nextKinds(marks), t = nowHHMM();
  const primary = kinds.length === 3 ? (marks.some((m) => m.k === 'lunch') ? 'out' : 'lunch') : kinds[0];
  const label = (k) => (k === 'in' && marks.length ? 'Registrar nova entrada' : BTN[k]);
  const rest = kinds.filter((k) => k !== primary);
  return `<button class="primary big" data-mark="${primary}">${icon('clock', 24)} ${label(primary)} (${t})</button>${rest.length ? `<div class="row" style="margin-top:8px">${rest.map((k) => `<button data-mark="${k}">${label(k)}</button>`).join('')}</div>` : ''}`;
}

/** Liga os botões [data-mark]: captura o horário do aparelho, salva, celebra. Serve ao Painel e ao Ponto. */
export function bindPunchButtons(page, rerender) {
  on(page, 'click', '[data-mark]', async (el) => {
    const kind = el.dataset.mark, isOt = el.dataset.ot === '1';
    if (isOt && !confirm('Hoje não é dia de trabalho. Registrar a entrada como hora extra?')) return;
    let r;
    try { r = await punchNow(kind, { overtime: isOt || undefined }); } catch (e) { return toast(e.message, true); }
    const d = dayResult(r.date);
    notifyPunch(kind, r.time, r.date);
    rerender();
    celebrate(FX[kind], { time: r.time, complete: kind === 'out' && d.expected > 0 && d.worked >= d.expected });
  });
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
  const marks = marksOf(punch);
  const editI = q.em != null && q.em !== '' ? Number(q.em) : -1;
  const logs = S.punchLog.filter((l) => l.date === date);
  const recent = [...S.punches.keys()].sort().reverse().slice(0, 14);
  const base = `#/ponto?d=${date}`;
  const lbl = (m, i) => (m.k === 'in' && i > 0 ? 'Nova entrada' : MARK_LABEL[m.k]);
  const kindOpts = (sel) => Object.entries(MARK_LABEL).map(([k, l]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${l}</option>`).join('');

  const timeline = marks.length ? marks.map((m, i) => (i === editI
    ? `<form class="log mk" data-form="editmark" data-i="${i}"><div class="form"><div><label for="em-k">Tipo</label><select id="em-k" name="k">${kindOpts(m.k)}</select></div><div><label for="em-t">Horário</label><input id="em-t" type="time" name="t" value="${esc(m.t)}" required></div>
        <div class="full row"><button class="primary" type="submit">Salvar</button><a class="btn" href="${base}" style="text-decoration:none">Cancelar</a></div></div></form>`
    : `<div class="log mk"><b>${lbl(m, i)}</b> · ${fmtBR(date)} · ${esc(m.t)} <button class="link" data-edit="${i}">editar</button> <button class="link" data-del="${i}">excluir</button></div>`)).join('') : '<p class="muted small">Nenhum registro neste dia.</p>';

  page.innerHTML = `
    <h1>Ponto</h1>
    <div class="nav-row">
      <button data-go="${addDays(date, -1)}" aria-label="Dia anterior">‹</button>
      <div class="t">${esc(WEEKDAYS[weekday(date)])}, ${fmtBR(date)}${date === today ? ' <span class="pill ok">hoje</span>' : ''}${overtime ? ' <span class="pill warn">hora extra</span>' : ''}</div>
      <button data-go="${addDays(date, 1)}" aria-label="Próximo dia">›</button>
    </div>
    ${blocked ? `<div class="card"><h2>Sem expediente</h2><p>${esc(WEEKDAYS[weekday(date)])} não é dia de trabalho na sua escala, então o ponto fica fechado.</p><p class="small muted">Só abra se você realmente fez <b>hora extra</b> neste dia. O registro entra como hora extra.</p>${date === today ? `<button class="primary big" data-mark="in" data-ot="1">${icon('clock', 24)} Bater ponto · hora extra (${nowHHMM()})</button>` : ''}<a class="btn" href="${base}&ot=1" style="text-decoration:none">Digitar horário de hora extra</a></div>` : ''}
    ${date === today && !blocked ? punchButtonsHtml(punch) : ''}
    <div style="margin:12px 0">${dayCardHtml(r)}</div>
    ${S.settings.testMode && punch ? '<button class="danger" data-act="delpunch" style="margin-bottom:12px">Excluir registro deste dia (modo teste)</button>' : ''}
    ${blocked ? '' : `<div class="card">
      <h2>Registros do dia</h2>
      ${timeline}
      <form data-form="addmark" style="margin-top:12px"><p class="muted small" style="margin:0 0 8px">Esqueceu de bater? Adicione o horário que realmente aconteceu. Os registros ficam em ordem e o app recusa sequências que não fazem sentido (como duas entradas seguidas).</p>
        <div class="form"><div><label for="am-k">Tipo</label><select id="am-k" name="k">${kindOpts(nextKinds(marks)[0])}</select></div><div><label for="am-t">Horário</label><input id="am-t" type="time" name="t" required></div>
        <div class="full"><button type="submit">Adicionar registro</button></div></div></form>
      ${punch ? `<form data-form="note" style="margin-top:12px"><label for="f-note">Observações do dia</label><div class="row"><input id="f-note" name="note" value="${esc(punch.note || '')}" maxlength="300"><button type="submit">Salvar</button></div></form>` : ''}
    </div>`}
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
  bindPunchButtons(page, rerender);
  on(page, 'click', '[data-act=delpunch]', async () => {
    if (!confirm('Excluir o registro deste dia? Só use em teste.')) return;
    try { await removePunch(date); toast('Registro excluído'); location.hash = base; rerender(); } catch (e) { toast(e.message, true); }
  });
  const apply = async (next, okMsg, source) => {
    try { await saveMarks(date, next, { source, reason: source, overtime: overtime || undefined }); } catch (e) { return toast(e.message, true); }
    toast(okMsg); location.hash = base; rerender();
  };
  on(page, 'click', '[data-edit]', (el) => { location.hash = `${base}&em=${el.dataset.edit}`; });
  on(page, 'click', '[data-del]', async (el) => {
    const i = Number(el.dataset.del), m = marks[i];
    if (!confirm(`Excluir o registro ${lbl(m, i).toLowerCase()} das ${m.t}? Ele fica no histórico de alterações.`)) return;
    await apply(marks.filter((_, j) => j !== i), 'Registro excluído', 'exclusão de registro');
  });
  on(page, 'submit', 'form[data-form=editmark]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el), i = Number(el.dataset.i);
    await apply(marks.map((m, j) => (j === i ? { t: f.t, k: f.k } : m)), 'Registro corrigido', 'correção de registro');
  });
  on(page, 'submit', 'form[data-form=addmark]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el);
    await apply([...marks, { t: f.t, k: f.k }], 'Registro adicionado', 'registro manual');
  });
  on(page, 'submit', 'form[data-form=note]', async (el, ev) => {
    ev.preventDefault();
    await saveNote(date, formData(el).note.trim()); toast('Observação salva');
  });
}

const fmt = (p) => {
  const ms = marksOf(p);
  return (ms.length ? ms.map((m) => `${MARK_LABEL[m.k]} ${m.t}`).join(' · ') : '(vazio)') + (p.note ? ` (${p.note})` : '');
};
