import { S, save, remove } from '../store.js';
import { uid } from '../db.js';
import { esc, toast, on, formData, subTabs, opt, fold } from '../ui.js';
import { todayStr, nowMin, toMin, addDays, addMonths, monthOf, monthRange, fmtBR, fmtMonthBR, WEEKDAYS, WEEKDAYS_SHORT, weekday, eachDay, isValidDate, daysBetween } from '../core/time.js';
import { KIND_LABEL, KIND_NOTE, allEvents, alertsFor, validateCalendar } from '../core/academic.js';

export const STATUS = { pretendida: 'Pretendida', matriculada: 'Matriculada', cancelada: 'Cancelada', aprovada: 'Aprovada', reprovada: 'Reprovada' };
const STATUS_CLS = { matriculada: 'ok', pretendida: 'info', cancelada: 'bad', aprovada: 'ok', reprovada: 'bad' };
const TABS = [['calendario', 'Calendário'], ['grade', 'Grade'], ['disciplinas', 'Disciplinas'], ['provas', 'Provas e trabalhos'], ['complementares', 'Complementares'], ['matricula', 'Matrícula'], ['calendarios', 'Semestres / fontes']];

/** Aulas das disciplinas indicadas (status) em formato plano, para grade e conflitos. */
export function meetingsOf(statuses = ['matriculada']) {
  return S.courses.filter((c) => statuses.includes(c.status)).flatMap((c) =>
    (c.meetings || []).map((m) => ({ courseId: c.id, courseName: c.name, weekday: Number(m.weekday), start: m.start, end: m.end, room: m.room || c.room || '', status: c.status })));
}

/** Próximas aulas a partir de agora (disciplinas matriculadas), até n ocorrências nos próximos 14 dias. */
export function nextClasses(n = 3, now = new Date()) {
  const today = todayStr(now), nm = nowMin(now), out = [];
  const ms = meetingsOf(['matriculada']);
  for (let i = 0; i < 14 && out.length < n; i++) {
    const d = addDays(today, i);
    ms.filter((m) => m.weekday === weekday(d) && (i > 0 || toMin(m.start) > nm)).sort((a, b) => toMin(a.start) - toMin(b.start)).forEach((m) => out.push({ ...m, date: d }));
  }
  return out.slice(0, n);
}

export async function render(page, { sub, q, rerender }) {
  const cur = TABS.some((t) => t[0] === sub) ? sub : 'calendario';
  const st = S.settings.student || {};
  page.innerHTML = `<h1>Minha Faculdade</h1>
    <p class="muted small">${esc(st.university || 'UFES')} · ${esc(st.course || '')} · ${esc(st.mode || '')}</p>
    ${subTabs('faculdade', TABS, cur)}<div id="sub"></div>`;
  const box = page.querySelector('#sub');
  const views = { calendario, grade, disciplinas, provas, complementares, matricula, calendarios };
  await views[cur](box, { q, rerender });
}

// ---------- Calendário ----------
function calendario(box, { q }) {
  const today = todayStr();
  const ym = /^\d{4}-\d{2}$/.test(q.m || '') ? q.m : monthOf(today);
  const [from, to] = monthRange(ym);
  const evs = allEvents(S.calendars);
  const alerts = alertsFor(evs, today, 120);
  const lead = (weekday(from) + 6) % 7; // segunda = 0
  const days = eachDay(from, to);
  const cells = [...Array(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const chips = (d) => [
    ...evs.filter((e) => e.start <= d && (e.end || e.start) >= d).map((e) => `<span class="ev ${e.kind === 'recesso' ? 'rc' : ''}" title="${esc(e.title)}">${esc(e.title)}</span>`),
    ...S.assessments.filter((a) => a.date === d && !a.done).map((a) => `<span class="ev as" title="${esc(a.title)}">${a.type === 'prova' ? 'Prova' : 'Entrega'}: ${esc(a.title)}</span>`),
  ].join('');
  const inMonth = evs.filter((e) => e.start <= to && (e.end || e.start) >= from).sort((a, b) => a.start.localeCompare(b.start));
  box.innerHTML = `
    ${alerts.length ? `<div class="card" style="margin-bottom:12px"><h2>Alertas</h2>${alerts.slice(0, 3).map(alertHtml).join('')}${alerts.length > 3 ? fold(`Mais ${alerts.length - 3} alerta(s)`, alerts.slice(3).map(alertHtml).join('')) : ''}</div>` : ''}
    <div class="card">
      <div class="nav-row"><button data-m="${addMonths(ym, -1)}">‹</button><div class="t">${esc(fmtMonthBR(ym))}</div><button data-m="${addMonths(ym, 1)}">›</button></div>
      <div class="cal">${WEEKDAYS_SHORT.slice(1).concat(WEEKDAYS_SHORT[0]).map((w) => `<div class="h">${w}</div>`).join('')}
      ${cells.map((d) => (d ? `<div class="d ${d === today ? 'today' : ''}"><span class="n">${Number(d.slice(8))}</span>${chips(d)}</div>` : '<div class="d out"></div>')).join('')}</div>
    </div>
    ${fold(`Eventos de ${esc(fmtMonthBR(ym))}`, inMonth.length ? inMonth.map((e) => eventRow(e)).join('') : '<p class="empty">Nenhum evento do calendário neste mês.</p>', inMonth.length ? String(inMonth.length) : '')}`;
  on(box, 'click', '[data-m]', (el) => { location.hash = `#/faculdade/calendario?m=${el.dataset.m}`; });
}

export function alertHtml(a) {
  return `<div class="alert ${a.level}"><b>${esc(a.text)}</b>${KIND_NOTE[a.kind] ? `<span class="src">${esc(KIND_NOTE[a.kind])}</span>` : ''}<span class="src">Fonte: ${a.official ? `${esc(a.resolution)} · ${esc(a.semester)}` : 'cadastro manual (não oficial)'}</span></div>`;
}
const eventRow = (e) => `<div class="log"><b>${esc(e.title)}</b> <span class="pill">${esc(KIND_LABEL[e.kind] || '')}</span><br>${fmtBR(e.start)}${e.end && e.end !== e.start ? ` a ${fmtBR(e.end)}` : ''} · <span class="muted">${e.official ? `${esc(e.resolution)} (${esc(e.semester)})` : 'manual — não oficial'}</span>${KIND_NOTE[e.kind] ? `<br><span class="small warn">${esc(KIND_NOTE[e.kind])}</span>` : ''}</div>`;

// ---------- Grade semanal ----------
function grade(box) {
  const ms = meetingsOf(['matriculada', 'pretendida']);
  box.innerHTML = `<div class="grid two">${[1, 2, 3, 4, 5, 6, 0].map((wd) => {
    const list = ms.filter((m) => m.weekday === wd).sort((a, b) => toMin(a.start) - toMin(b.start));
    return `<div class="card"><h2>${WEEKDAYS[wd]}</h2>${list.length ? list.map((m) => `<div class="log"><b>${esc(m.start)}–${esc(m.end)}</b> ${esc(m.courseName)} ${m.status === 'pretendida' ? '<span class="pill info">pretendida</span>' : ''}<br><span class="muted">${m.room ? `Sala ${esc(m.room)}` : 'sala não informada'}</span></div>`).join('') : '<p class="muted small">Sem aulas.</p>'}</div>`;
  }).join('')}</div>${ms.length ? '' : '<p class="empty">Cadastre disciplinas com horários na aba “Disciplinas” para ver a grade.</p>'}`;
}

// ---------- Disciplinas ----------
function disciplinas(box, { q, rerender }) {
  const edit = S.courses.find((c) => c.id === q.e);
  const ms = edit?.meetings || [];
  const sems = [...new Set(S.calendars.map((c) => c.semester))];
  box.innerHTML = `
    <details class="fold" ${edit ? 'open' : ''}><summary><span>${edit ? 'Editar disciplina' : 'Nova disciplina'}</span></summary><div class="body"><form data-form="course">
      <div class="form">
        <div class="full"><label>Nome</label><input name="name" required maxlength="120" value="${esc(edit?.name || '')}"></div>
        <div><label>Código</label><input name="code" maxlength="20" value="${esc(edit?.code || '')}"></div>
        <div><label>Semestre</label><select name="semester">${sems.map((s) => opt(s, s, edit?.semester)).join('')}</select></div>
        <div class="full"><label>Professor(a)</label><input name="professor" maxlength="120" value="${esc(edit?.professor || '')}"></div>
        <div><label>Sala padrão</label><input name="room" maxlength="30" value="${esc(edit?.room || '')}"></div>
        <div><label>Situação</label><select name="status">${Object.entries(STATUS).map(([k, v]) => opt(k, v, edit?.status || 'pretendida')).join('')}</select></div>
      </div>
      <h3>Horários das aulas</h3>
      ${[0, 1, 2, 3, 4].map((i) => `<div class="form" style="grid-template-columns:1.3fr 1fr 1fr 1fr;margin-bottom:6px">
        <div><select name="m${i}d" aria-label="Dia"><option value="">— dia —</option>${[1, 2, 3, 4, 5, 6, 0].map((w) => opt(w, WEEKDAYS[w], ms[i]?.weekday)).join('')}</select></div>
        <div><input type="time" name="m${i}s" aria-label="Início" value="${esc(ms[i]?.start || '')}"></div>
        <div><input type="time" name="m${i}e" aria-label="Fim" value="${esc(ms[i]?.end || '')}"></div>
        <div><input name="m${i}r" aria-label="Sala" placeholder="sala" maxlength="30" value="${esc(ms[i]?.room || '')}"></div></div>`).join('')}
      <div class="row" style="margin-top:10px"><button class="primary" type="submit">Salvar</button>${edit ? '<button type="button" data-cancel>Cancelar edição</button>' : ''}</div>
    </form></div></details>
    <div class="card" style="margin-top:12px"><h2>Disciplinas (${S.courses.length})</h2>
      ${S.courses.length ? S.courses.map((c) => `<div class="log"><b>${esc(c.name)}</b> ${c.code ? `<span class="muted">${esc(c.code)}</span>` : ''} <span class="pill ${STATUS_CLS[c.status]}">${STATUS[c.status]}</span> <span class="pill">${esc(c.semester || '')}</span><br>
        <span class="muted small">${c.professor ? `Prof. ${esc(c.professor)} · ` : ''}${(c.meetings || []).map((m) => `${WEEKDAYS_SHORT[m.weekday]} ${esc(m.start)}–${esc(m.end)}${m.room ? ` (${esc(m.room)})` : ''}`).join(' · ') || 'sem horários'}</span><br>
        <button class="link" data-edit="${esc(c.id)}">editar</button><button class="link" data-del="${esc(c.id)}">excluir</button></div>`).join('') : '<p class="empty">Nenhuma disciplina cadastrada.</p>'}</div>`;
  on(box, 'click', '[data-edit]', (el) => { location.hash = `#/faculdade/disciplinas?e=${el.dataset.edit}`; });
  on(box, 'click', '[data-cancel]', () => { location.hash = '#/faculdade/disciplinas'; });
  on(box, 'click', '[data-del]', async (el) => { if (confirm('Excluir esta disciplina (e as provas ligadas a ela continuam sem disciplina)?')) { await remove('courses', el.dataset.del); rerender(); } });
  on(box, 'submit', 'form[data-form=course]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el), meetings = [];
    for (let i = 0; i < 5; i++) {
      if (!f[`m${i}d`] && !f[`m${i}s`] && !f[`m${i}e`]) continue;
      const a = toMin(f[`m${i}s`]), b = toMin(f[`m${i}e`]);
      if (f[`m${i}d`] === '' || a == null || b == null || b <= a) return toast(`Horário ${i + 1}: informe dia, início e fim (fim depois do início).`, true);
      meetings.push({ weekday: Number(f[`m${i}d`]), start: f[`m${i}s`], end: f[`m${i}e`], room: f[`m${i}r`].trim() });
    }
    await save('courses', { id: edit?.id || uid(), name: f.name.trim(), code: f.code.trim(), semester: f.semester, professor: f.professor.trim(), room: f.room.trim(), status: f.status, meetings });
    toast('Disciplina salva'); location.hash = '#/faculdade/disciplinas'; rerender();
  });
}

// ---------- Provas e trabalhos ----------
function provas(box, { rerender }) {
  const today = todayStr();
  const list = [...S.assessments].sort((a, b) => a.date.localeCompare(b.date));
  const cname = (id) => S.courses.find((c) => c.id === id)?.name || '—';
  box.innerHTML = `
    <details class="fold"><summary><span>Nova prova ou trabalho</span></summary><div class="body"><form data-form="as"><div class="form">
      <div><label>Tipo</label><select name="type"><option value="prova">Prova</option><option value="trabalho">Trabalho</option></select></div>
      <div><label>Disciplina</label><select name="courseId"><option value="">—</option>${S.courses.map((c) => opt(c.id, c.name, '')).join('')}</select></div>
      <div class="full"><label>Título</label><input name="title" required maxlength="120"></div>
      <div><label>Data (prova ou entrega)</label><input type="date" name="date" required></div>
      <div><label>Horário (opcional)</label><input type="time" name="time"></div>
      <div class="full"><label>Observações</label><input name="note" maxlength="200"></div>
      <div class="full"><button class="primary" type="submit">Adicionar</button></div></div></form></div></details>
    <div class="card" style="margin-top:12px"><h2>Agenda</h2>
      ${list.length ? list.map((a) => { const dd = daysBetween(today, a.date); return `<div class="log ${a.done ? 'muted' : ''}"><b>${a.type === 'prova' ? 'Prova' : 'Trabalho'}: ${esc(a.title)}</b> · ${esc(cname(a.courseId))}<br>${a.type === 'prova' ? 'Data' : 'Entrega'}: ${fmtBR(a.date)}${a.time ? ` às ${esc(a.time)}` : ''} ${a.done ? '<span class="pill ok">concluído</span>' : dd < 0 ? '<span class="pill bad">passou</span>' : `<span class="pill ${dd <= 7 ? 'warn' : 'info'}">${dd === 0 ? 'hoje' : `em ${dd} dia(s)`}</span>`}${a.note ? `<br><span class="small muted">${esc(a.note)}</span>` : ''}<br>
        <button class="link" data-done="${esc(a.id)}">${a.done ? 'reabrir' : 'marcar concluído'}</button><button class="link" data-del="${esc(a.id)}">excluir</button></div>`; }).join('') : '<p class="empty">Nada cadastrado.</p>'}</div>`;
  on(box, 'click', '[data-done]', async (el) => { const a = S.assessments.find((x) => x.id === el.dataset.done); await save('assessments', { ...a, done: !a.done }); rerender(); });
  on(box, 'click', '[data-del]', async (el) => { if (confirm('Excluir?')) { await remove('assessments', el.dataset.del); rerender(); } });
  on(box, 'submit', 'form[data-form=as]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el);
    if (!isValidDate(f.date)) return toast('Data inválida.', true);
    await save('assessments', { id: uid(), type: f.type, courseId: f.courseId, title: f.title.trim(), date: f.date, time: f.time, note: f.note.trim(), done: false });
    toast('Adicionado'); rerender();
  });
}

// ---------- Atividades complementares ----------
function complementares(box, { rerender }) {
  const total = S.activities.reduce((t, a) => t + Number(a.hours || 0), 0);
  box.innerHTML = `
    <details class="fold"><summary><span>Nova atividade complementar</span></summary><div class="body"><form data-form="act"><div class="form">
      <div class="full"><label>Atividade</label><input name="title" required maxlength="120"></div>
      <div><label>Categoria</label><input name="category" maxlength="60" placeholder="ex.: extensão, monitoria, curso"></div>
      <div><label>Carga horária (h)</label><input name="hours" type="number" min="0" step="0.5" required></div>
      <div><label>Data</label><input type="date" name="date"></div>
      <div><label>Observações</label><input name="note" maxlength="200"></div>
      <div class="full"><button class="primary" type="submit">Adicionar</button></div></div></form></div></details>
    <div class="card" style="margin-top:12px"><h2>Registradas — total ${total.toLocaleString('pt-BR')} h</h2>
      ${S.activities.length ? S.activities.sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((a) => `<div class="log"><b>${esc(a.title)}</b> · ${Number(a.hours).toLocaleString('pt-BR')} h ${a.category ? `<span class="pill">${esc(a.category)}</span>` : ''}<br><span class="muted small">${a.date ? fmtBR(a.date) : 'sem data'}${a.note ? ` · ${esc(a.note)}` : ''}</span> <button class="link" data-del="${esc(a.id)}">excluir</button></div>`).join('') : '<p class="empty">Nenhuma atividade.</p>'}
      <p class="note">A carga mínima exigida de atividades complementares depende do projeto pedagógico do curso; não está cadastrada aqui para não inventar números.</p></div>`;
  on(box, 'click', '[data-del]', async (el) => { if (confirm('Excluir?')) { await remove('activities', el.dataset.del); rerender(); } });
  on(box, 'submit', 'form[data-form=act]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el);
    await save('activities', { id: uid(), title: f.title.trim(), category: f.category.trim(), hours: Number(f.hours), date: f.date, note: f.note.trim() });
    toast('Adicionada'); rerender();
  });
}

// ---------- Alterações de matrícula ----------
const CHANGE = { inclusao: 'Inclusão de disciplina', cancelamento: 'Cancelamento de disciplina', ajuste: 'Ajuste de matrícula', outro: 'Outro' };
function matricula(box, { rerender }) {
  const evs = allEvents(S.calendars);
  const list = [...S.enrollChanges].sort((a, b) => b.date.localeCompare(a.date));
  box.innerHTML = `
    <div class="note"><b>Atenção:</b> cancelar uma <u>disciplina</u> no prazo de cancelamento é diferente de <u>trancar o curso</u>. Aqui você registra só alterações de disciplinas.</div>
    <details class="fold"><summary><span>Registrar alteração de matrícula</span></summary><div class="body"><form data-form="chg"><div class="form">
      <div><label>Tipo</label><select name="type">${Object.entries(CHANGE).map(([k, v]) => opt(k, v, '')).join('')}</select></div>
      <div><label>Data</label><input type="date" name="date" value="${todayStr()}" required></div>
      <div class="full"><label>Disciplina</label><select name="courseId"><option value="">—</option>${S.courses.map((c) => opt(c.id, `${c.name} (${STATUS[c.status]})`, '')).join('')}</select></div>
      <div class="full"><label>Observações</label><input name="note" maxlength="200"></div>
      <div class="full chk"><input type="checkbox" id="upd" name="upd" checked><label for="upd" style="margin:0;color:inherit">Atualizar a situação da disciplina (inclusão → matriculada; cancelamento → cancelada)</label></div>
      <div class="full"><button class="primary" type="submit">Registrar</button></div></div></form></div></details>
    <div class="card" style="margin-top:12px"><h2>Histórico</h2>${list.length ? list.map((c) => `<div class="log"><b>${esc(CHANGE[c.type])}</b> · ${fmtBR(c.date)}<br><span class="muted">${esc(S.courses.find((x) => x.id === c.courseId)?.name || '—')}${c.note ? ` · ${esc(c.note)}` : ''}</span></div>`).join('') : '<p class="empty">Nenhuma alteração registrada.</p>'}</div>
    <details class="fold"><summary><span>Prazos oficiais</span></summary><div class="body">${evs.filter((e) => ['matricula', 'resultado', 'cancelamento', 'ajuste'].includes(e.kind)).sort((a, b) => a.start.localeCompare(b.start)).map(eventRow).join('') || '<p class="empty">Sem prazos cadastrados.</p>'}</div></details>`;
  on(box, 'submit', 'form[data-form=chg]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el);
    await save('enrollChanges', { id: uid(), type: f.type, date: f.date, courseId: f.courseId, note: f.note.trim() });
    const c = S.courses.find((x) => x.id === f.courseId);
    if (c && f.upd) {
      if (f.type === 'cancelamento') await save('courses', { ...c, status: 'cancelada' });
      if (f.type === 'inclusao') await save('courses', { ...c, status: 'matriculada' });
    }
    toast('Alteração registrada'); rerender();
  });
}

// ---------- Semestres, fontes e importação de calendários ----------
const TEMPLATE = `{
  "semester": "AAAA/N",
  "year": AAAA,
  "resolution": "identificação da resolução oficial",
  "source": "https://prograd.ufes.br/calendario",
  "events": [
    { "kind": "matricula", "title": "Solicitação de matrícula", "start": "AAAA-MM-DD", "end": "AAAA-MM-DD" }
  ]
}
kinds: matricula, processamento, resultado, recesso, inicio_aulas, cancelamento, ajuste, fim_semestre, outro`;

function calendarios(box, { rerender }) {
  box.innerHTML = `
    ${S.calendars.map((c) => `<div class="card" style="margin-bottom:12px"><h2>${esc(c.semester)} <span class="pill ${c.verified ? 'ok' : 'warn'}">${c.verified ? 'conferido com a fonte' : 'a conferir com a fonte'}</span></h2>
      <p class="small">${esc(c.institution || '')}<br>${esc(c.resolution)}<br>Fonte: <a href="${esc(/^https?:\/\//.test(c.source) ? c.source : '#')}" target="_blank" rel="noopener noreferrer">${esc(c.source)}</a><br>Ano: ${esc(c.year)} · ${c.events.length} evento(s)${c.versions?.length ? ` · ${c.versions.length} versão(ões) anterior(es) guardada(s)` : ''}</p>
      ${fold(`Eventos (${c.events.length})`, c.events.map((e) => `<div class="log"><b>${esc(e.title)}</b> <span class="pill">${esc(KIND_LABEL[e.kind] || '')}</span>${e.official === false ? ' <span class="pill warn">manual</span>' : ''}<br>${fmtBR(e.start)}${e.end !== e.start ? ` a ${fmtBR(e.end)}` : ''} ${e.official === false ? `<button class="link" data-evdel="${esc(c.id)}|${esc(e.id)}">remover</button>` : ''}</div>`).join('') || '<p class="muted small">Sem eventos.</p>')}
      <div class="row" style="margin-top:8px"><button data-verify="${esc(c.id)}">${c.verified ? 'Desmarcar “conferido”' : 'Marcar como conferido'}</button><button class="danger" data-caldel="${esc(c.id)}">Excluir semestre</button></div></div>`).join('')}
    <details class="fold"><summary><span>Importar / atualizar calendário (JSON)</span></summary><div class="body">
      <p class="small muted">Se o semestre já existir, o calendário é atualizado e a versão anterior fica guardada. Disciplinas, provas e demais registros nunca são apagados. Datas oficiais exigem resolução e fonte.</p>
      <pre class="note small" style="white-space:pre-wrap">${esc(TEMPLATE)}</pre>
      <form data-form="imp"><label for="json">Cole o JSON</label><textarea id="json" name="json" required spellcheck="false"></textarea><div class="row" style="margin-top:8px"><button class="primary" type="submit">Importar</button><label class="btn" style="margin:0">Ou escolher arquivo<input type="file" accept=".json,application/json" data-file hidden></label></div></form></div></details>
    <details class="fold"><summary><span>Novo semestre</span></summary><div class="body"><form data-form="sem">
      <p class="small muted">Cria o semestre vazio. Depois importe o calendário oficial (JSON) ou inclua os prazos conforme o calendário publicado.</p><div class="form">
      <div><label>Semestre (ex.: 2027/2)</label><input name="semester" required pattern="\\d{4}/\\d" maxlength="6"></div><div><label>Ano</label><input name="year" type="number" min="2000" max="2100" required></div>
      <div class="full"><label>Resolução / identificação da fonte</label><input name="resolution" required maxlength="200"></div>
      <div class="full"><label>Endereço da fonte</label><input name="source" required maxlength="300" value="https://prograd.ufes.br/calendario"></div>
      <div class="full"><button class="primary" type="submit">Criar semestre</button></div></div></form></div></details>
    <details class="fold"><summary><span>Evento manual (não oficial)</span></summary><div class="body"><form data-form="ev">
      <p class="small muted">Para compromissos seus. Aparece marcado como “manual” e nunca como data oficial da UFES.</p><div class="form">
      <div class="full"><label>Semestre</label><select name="cal">${S.calendars.map((c) => opt(c.id, c.semester, '')).join('')}</select></div>
      <div class="full"><label>Título</label><input name="title" required maxlength="120"></div>
      <div><label>Início</label><input type="date" name="start" required></div><div><label>Fim (opcional)</label><input type="date" name="end"></div>
      <div class="full"><button class="primary" type="submit">Adicionar</button></div></div></form></div></details>`;

  on(box, 'click', '[data-verify]', async (el) => { const c = S.calendars.find((x) => x.id === el.dataset.verify); await save('calendars', { ...c, verified: !c.verified }); rerender(); });
  on(box, 'click', '[data-caldel]', async (el) => { if (confirm('Excluir este semestre e seus eventos? (Disciplinas e provas não são afetadas.)')) { await remove('calendars', el.dataset.caldel); rerender(); } });
  on(box, 'click', '[data-evdel]', async (el) => { const [cid, eid] = el.dataset.evdel.split('|'); const c = S.calendars.find((x) => x.id === cid); await save('calendars', { ...c, events: c.events.filter((e) => e.id !== eid) }); rerender(); });
  on(box, 'change', '[data-file]', async (el) => { const t = await el.files[0]?.text(); if (t) box.querySelector('#json').value = t; });
  on(box, 'submit', 'form[data-form=imp]', async (el, ev) => {
    ev.preventDefault();
    try {
      const cal = validateCalendar(JSON.parse(formData(el).json));
      const old = S.calendars.find((c) => c.id === cal.id);
      const versions = old ? [...(old.versions || []), { replacedAt: new Date().toISOString(), resolution: old.resolution, source: old.source, events: old.events }] : [];
      await save('calendars', { ...cal, importedAt: new Date().toISOString(), versions });
      toast(old ? 'Calendário atualizado (versão anterior guardada)' : 'Calendário importado'); rerender();
    } catch (e) { toast(e.message, true); }
  });
  on(box, 'submit', 'form[data-form=sem]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el), id = `cal-${f.semester.replace('/', '-')}`;
    if (S.calendars.some((c) => c.id === id)) return toast('Este semestre já existe. Use a importação para atualizá-lo.', true);
    await save('calendars', { id, semester: f.semester.trim(), year: Number(f.year), institution: S.settings.student?.university || 'UFES', resolution: f.resolution.trim(), source: f.source.trim(), verified: false, events: [], versions: [], importedAt: new Date().toISOString() });
    toast('Semestre criado'); rerender();
  });
  on(box, 'submit', 'form[data-form=ev]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el), c = S.calendars.find((x) => x.id === f.cal);
    if (!c) return toast('Crie ou importe um semestre primeiro.', true);
    if (f.end && f.end < f.start) return toast('O fim não pode ser antes do início.', true);
    await save('calendars', { ...c, events: [...c.events, { id: uid(), kind: 'outro', title: f.title.trim(), start: f.start, end: f.end || f.start, official: false }] });
    toast('Evento adicionado'); rerender();
  });
}
