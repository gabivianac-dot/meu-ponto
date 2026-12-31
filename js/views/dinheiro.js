import { S, ctx, save, remove, setSetting, closePeriod, closingDiff } from '../store.js';
import { uid } from '../db.js';
import { esc, money, signedMoney, cls, toast, on, formData, subTabs, barHtml, download, fold } from '../ui.js';
import { todayStr, addDays, addMonths, weekStart, monthOf, fmtBR, fmtBRshort, fmtMonthBR, fmtDur, WEEKDAYS, WEEKDAYS_SHORT, weekday, isValidDate } from '../core/time.js';
import { weekReport, monthReport, pctChange, parseBankInput, lateReport } from '../core/period.js';
import { parseMoney } from '../core/money.js';
import { buildXlsx } from '../core/xlsx.js';
import { dayResult } from './ponto.js';
import { graficos } from './graficos.js';
import { marksOf, MARK_LABEL } from '../core/day.js';

const TABS = [['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['graficos', 'Gráficos'], ['historico', 'Histórico']];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const heroCard = (label, value, sub) => `<section class="hero"><div class="k">${label}</div><div class="v">${value}</div><div class="sub">${sub}</div></section>`;
const NOTE = 'valor das horas registradas · não é pagamento confirmado';

export async function render(page, { sub, q, rerender }) {
  const cur = TABS.some((t) => t[0] === sub) ? sub : 'dia';
  page.innerHTML = `<h1>Dinheiro</h1>${subTabs('dinheiro', TABS, cur)}<div id="sub"></div>`;
  const box = page.querySelector('#sub');
  await ({ dia, semana, mes, historico, graficos: (b, o) => graficos(b, { ...o, exportXlsx }) }[cur])(box, { q, rerender });
}

// ---------- Dia ----------
function dia(box, { q }) {
  const today = todayStr();
  const date = isValidDate(q.d || '') ? q.d : today;
  const r = dayResult(date), p = S.punches.get(date);
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(date, -i));
  const diff = r.expected === 0 && r.worked === 0 ? 'sem jornada neste dia' : `diferença ${fmtDur(r.diff, true)}`;
  box.innerHTML = `
    <div class="nav-row"><button data-d="${addDays(date, -1)}" aria-label="Dia anterior">‹</button><div class="t">${WEEKDAYS[weekday(date)]}, ${fmtBR(date)}</div><button data-d="${addDays(date, 1)}" aria-label="Próximo dia">›</button></div>
    ${heroCard('Produzido no dia', money(r.produced), `${fmtDur(r.worked)} trabalhadas · prevista ${fmtDur(r.expected)} · ${diff}${r.extra ? ` · extra ${fmtDur(r.extra)}` : ''}`)}
    <div class="card">${marksOf(p).length ? marksOf(p).map((m, i) => `<div class="log"><b>${m.k === 'in' && i > 0 ? 'Nova entrada' : MARK_LABEL[m.k]}</b> · ${esc(m.t)}</div>`).join('') : '<p class="muted small" style="margin:0">Sem registros neste dia.</p>'}
      ${p?.note ? `<p class="small muted" style="margin:10px 0 0">${esc(p.note)}</p>` : ''}
      <p style="margin:12px 0 0"><a class="btn" href="#/ponto?d=${date}" style="text-decoration:none">Ver no Ponto</a></p></div>
    ${fold('Últimos 7 dias', `<table>${last7.map((d) => { const x = dayResult(d); return `<tr class="click" data-d="${d}"><td>${WEEKDAYS_SHORT[weekday(d)]} ${fmtBRshort(d)}</td><td>${fmtDur(x.worked)}</td><td class="r">${money(x.produced)}</td></tr>`; }).join('')}</table>`)}`;
  on(box, 'click', '[data-d]', (el) => { location.hash = `#/dinheiro/dia?d=${el.dataset.d}`; });
}

// ---------- Semana ----------
function semana(box, { q }) {
  const today = todayStr();
  const anchor = isValidDate(q.d || '') ? q.d : today;
  const c = ctx();
  const w = weekReport(anchor, c);
  const prev = [1, 2, 3, 4].map((i) => weekReport(addDays(w.from, -7 * i), c));
  const maxP = Math.max(w.produced, ...prev.map((x) => x.produced), 1);
  const chg = pctChange(w.produced, prev[0].produced);
  box.innerHTML = `
    <div class="nav-row"><button data-d="${addDays(w.from, -7)}" aria-label="Semana anterior">‹</button><div class="t">${fmtBRshort(w.from)} a ${fmtBRshort(w.to)}${w.from === weekStart(today) ? ' <span class="pill ok">atual</span>' : ''}</div><button data-d="${addDays(w.from, 7)}" aria-label="Próxima semana">›</button></div>
    ${heroCard('Produzido na semana', money(w.produced), `${w.daysWorked} dia(s) · ${fmtDur(w.worked)} · diferença <span class="${cls(w.diff)}">${fmtDur(w.diff, true)}</span>${chg == null ? '' : ` · ${chg >= 0 ? '+' : ''}${chg.toFixed(1).replace('.', ',')}% vs. anterior`}`)}
    <div class="card"><table>
      ${w.days.map((d) => `<tr class="click" data-day="${d.date}"><td>${WEEKDAYS_SHORT[weekday(d.date)]} ${fmtBRshort(d.date)}</td><td class="r">${fmtDur(d.worked)}</td><td class="r"><b>${money(d.produced)}</b></td></tr>`).join('')}
      <tr class="total"><td>Total</td><td class="r">${fmtDur(w.worked)}</td><td class="r">${money(w.produced)}</td></tr></table>
      <p class="small muted" style="margin:8px 0 0">Toque em um dia para ver os registros.${w.extra ? ` Horas extras na semana: ${fmtDur(w.extra)}.` : ''}</p></div>
    ${fold('Comparar com semanas anteriores', [w, ...prev].map((x, i) => `<div class="cmp"><span>${i === 0 ? 'Esta' : fmtBRshort(x.from)}</span>${barHtml(x.produced, maxP)}<span class="r">${money(x.produced)}</span></div>`).join(''))}`;
  on(box, 'click', '[data-d]', (el) => { location.hash = `#/dinheiro/semana?d=${el.dataset.d}`; });
  on(box, 'click', '[data-day]', (el) => { location.hash = `#/dinheiro/dia?d=${el.dataset.day}`; });
}

// ---------- Mês ----------
function mes(box, { q, rerender }) {
  const today = todayStr();
  const ym = /^\d{4}-\d{2}$/.test(q.m || '') ? q.m : monthOf(today);
  const c = ctx();
  const m = monthReport(ym, c, S.adjustments, S.payments, S.settings.monthTotals);
  const six = [0, 1, 2, 3, 4, 5].map((i) => monthReport(addMonths(ym, -i), c, S.adjustments, S.payments, S.settings.monthTotals)).reverse();
  const maxP = Math.max(...six.map((x) => x.gross), 1);
  const divNote = (S.settings.divNotes || {})[ym] || '';
  const label = cap(fmtMonthBR(ym));
  const prevM = six[4], chg = pctChange(m.produced, prevM.produced);
  const goal = S.settings.monthGoal || 0, gpct = goal ? Math.min(100, Math.round((m.produced / goal) * 100)) : 0;
  const goalHtml = `<p class="small muted">Quanto você quer produzir neste mês. A barra compara com o <b>produzido</b> (horas registradas). A meta vale para todos os meses.</p>
    ${goal ? `<p style="margin:6px 0"><b>${money(m.produced)}</b> de ${money(goal)} · ${gpct}% · ${m.produced >= goal ? 'meta batida' : `faltam ${money(goal - m.produced)}`}</p>${barHtml(m.produced, goal)}` : ''}
    <form data-form="goal"><div class="form"><div class="full"><label for="gl-v">Meta mensal (R$)</label><input id="gl-v" name="value" inputmode="decimal" placeholder="2000,00" value="${goal ? esc((goal / 100).toFixed(2).replace('.', ',')) : ''}"></div>
    <div class="full row"><button class="primary" type="submit">Salvar meta</button>${goal ? '<button type="button" class="danger" data-act="goalclear">Remover</button>' : ''}</div></div></form>`;
  const late = lateReport(ym, c);
  const lateHtml = late.days.length ? `<p style="margin:0 0 8px"><b>${fmtDur(late.total)}</b> de atraso em ${late.days.length} dia(s). O app só mostra; não desconta nada sozinho.</p><table>${late.days.map((d) => `<tr class="click" data-day="${d.date}"><td>${WEEKDAYS_SHORT[weekday(d.date)]} ${fmtBRshort(d.date)}</td><td>previsto ${esc(d.planned)} · entrou ${esc(d.in)}</td><td class="r">${fmtDur(d.min)}</td></tr>`).join('')}</table>` : '<p class="empty">Nenhum atraso de entrada neste mês.</p>';

  const payForm = `<form data-form="pay"><div class="form">
      <div><label>Referente ao mês</label><input type="month" name="month" value="${ym}" required></div><div><label>Data do recebimento</label><input type="date" name="date" value="${today}"></div>
      <div class="full"><label>Valor recebido (R$)</label><input name="value" inputmode="decimal" required placeholder="0,00"></div>
      <div class="full"><label>Observação</label><input name="note" maxlength="200" placeholder="ex.: adiantamento, salário, vale"></div>
      <div class="full"><button class="primary" type="submit">Registrar pagamento</button></div></div></form>
      ${m.payments.map((p) => `<div class="log">${money(p.cents)} · ${p.date ? fmtBR(p.date) : 'sem data'}${p.note ? ` · ${esc(p.note)}` : ''} <button class="link" data-delpay="${esc(p.id)}">excluir</button></div>`).join('')}`;
  const calc = `<table>
      <tr><td>Produzido (horas registradas)</td><td class="r">${money(m.produced)}</td></tr>
      <tr><td>Adicionais ${m.additions.length ? '' : '<span class="muted small">(nenhum)</span>'}</td><td class="r">${money(m.additionsTotal)}</td></tr>
      <tr><td><b>Bruta estimada</b></td><td class="r"><b>${money(m.gross)}</b></td></tr>
      <tr><td>Descontos ${m.discounts.length ? '' : '<span class="muted small">(nenhum)</span>'}</td><td class="r">${money(m.discountsTotal)}</td></tr>
      <tr><td><b>Líquida estimada</b></td><td class="r"><b>${m.net == null ? '—' : money(m.net)}</b></td></tr></table>
      ${m.net == null ? '<p class="small muted" style="margin:8px 0 0">cadastre os descontos para estimar o líquido.</p>' : ''}
      <p class="small muted" style="margin:8px 0 0">Horas: ${fmtDur(m.worked)} de ${fmtDur(m.expectedTotal)} previstas no mês · horas extras ${fmtDur(m.extra)}.</p>`;
  const adj = `<p class="small muted">Só entra no cálculo o que você cadastrar. Adicionais incidem sobre o produzido; descontos, sobre o bruto.</p>
    <form data-form="adj"><div class="form">
      <div><label>Tipo</label><select name="kind"><option value="add">Adicional</option><option value="discount">Desconto</option></select></div><div><label>Forma</label><select name="mode"><option value="fixed">Valor fixo (R$)</option><option value="percent">Percentual (%)</option></select></div>
      <div><label>Nome</label><input name="label" required maxlength="60" placeholder="ex.: INSS, vale-transporte"></div><div><label>Valor</label><input name="value" inputmode="decimal" required></div>
      <div class="full"><label>Vale para</label><select name="scope"><option value="${ym}">Somente ${esc(label)}</option><option value="*">Todos os meses</option></select></div>
      <div class="full"><button class="primary" type="submit">Adicionar</button></div></div></form>
      ${S.adjustments.filter((a) => a.month === ym || a.month === '*').map((a) => `<div class="log"><span class="pill ${a.kind === 'add' ? 'ok' : 'warn'}">${a.kind === 'add' ? 'adicional' : 'desconto'}</span> ${esc(a.label)} · ${a.mode === 'percent' ? `${a.value}%` : money(a.value)} · ${a.month === '*' ? 'todos os meses' : 'este mês'} <button class="link" data-deladj="${esc(a.id)}">excluir</button></div>`).join('')}`;
  const div = m.hasPayment ? `<p>Estimado ${money(m.expectedPay)} · recebido ${money(m.received)} · <b class="${cls(m.divergence)}">${signedMoney(m.divergence)}</b></p>
      <form data-form="div"><label>Explicação / anotação da divergência</label><input name="note" maxlength="300" value="${esc(divNote)}" placeholder="ex.: empresa não pagou 2 dias; conferir holerite"><button class="primary" type="submit" style="margin-top:8px">Salvar anotação</button></form>` : '';
  const manual = (S.settings.monthTotals || {})[ym];
  const tot = `<p class="small muted">Para um mês antigo em que você só sabe o total de horas (ex.: 117:10). O app multiplica pelo valor da hora vigente no fim do mês. Só vale se o mês não tiver ponto registrado no app.</p>
    <form data-form="tot"><div class="form"><div class="full"><label for="mt-v">Horas trabalhadas no mês (horas:minutos)</label><input id="mt-v" name="val" inputmode="text" placeholder="117:10" value="${manual ? esc(fmtDur(manual).replace('h', ':')) : ''}"></div>
    <div class="full row"><button class="primary" type="submit">Salvar total</button>${manual ? '<button type="button" class="danger" data-act="totclear">Remover</button>' : ''}</div></div></form>`;
  const days = `<table>${m.days.filter((d) => d.hasPunch).map((d) => `<tr class="click" data-day="${d.date}"><td>${WEEKDAYS_SHORT[weekday(d.date)]} ${fmtBRshort(d.date)}</td><td class="r">${fmtDur(d.worked)}</td><td class="r">${money(d.produced)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">Nenhum dia registrado neste mês.</td></tr>'}
      <tr class="total"><td>Total</td><td class="r">${fmtDur(m.worked)}</td><td class="r">${money(m.produced)}</td></tr></table>`;

  box.innerHTML = `
    <div class="nav-row"><button data-m="${addMonths(ym, -1)}" aria-label="Mês anterior">‹</button><div class="t">${esc(label)}</div><button data-m="${addMonths(ym, 1)}" aria-label="Próximo mês">›</button></div>
    ${heroCard(`Produzido em ${esc(label.split(' de ')[0].toLowerCase())}`, money(m.produced), `${m.daysWorked} dia(s) · ${fmtDur(m.worked)} · ${NOTE}${chg == null ? '' : ` · ${chg >= 0 ? '+' : ''}${chg.toFixed(1).replace('.', ',')}% vs. mês anterior`}`)}
    <div class="card"><h2>Pagamento</h2><table>
      <tr><td>Devo receber <span class="muted small">(${m.net == null ? 'bruto' : 'líquido'} estimado)</span></td><td class="r"><b>${money(m.expectedPay)}</b></td></tr>
      <tr><td>Efetivamente recebido</td><td class="r"><b>${m.hasPayment ? money(m.received) : '—'}</b></td></tr>
      <tr><td>${m.hasPayment ? 'Diferença (recebido − estimado)' : 'Ainda a receber'}</td><td class="r"><b class="${m.hasPayment ? cls(m.divergence) : ''}">${m.hasPayment ? signedMoney(m.divergence) : money(m.toReceive)}</b></td></tr></table></div>
    ${fold('Registrar pagamento recebido', payForm, m.payments.length ? `${m.payments.length}` : '')}
    ${fold('Ver cálculo (adicionais, descontos, líquido)', calc)}
    ${fold('Adicionais e descontos', adj, m.additions.length + m.discounts.length ? `${m.additions.length + m.discounts.length}` : '')}
    ${m.hasPayment ? fold('Divergência entre previsão e pagamento', div) : ''}
    ${fold('Meta do mês', goalHtml, goal ? `${gpct}%` : '')}
    ${fold('Atrasos de entrada', lateHtml, late.days.length ? `${late.days.length}` : '')}
    ${fold('Total do mês sem ponto dia a dia', tot, m.manualTotal ? 'informado' : '')}
    ${fold('Dias do mês', days)}
    ${fold('Comparar meses (bruto estimado)', six.map((x) => `<div class="cmp"><span>${esc(x.ym.slice(5))}/${x.ym.slice(2, 4)}</span>${barHtml(x.gross, maxP)}<span class="r">${money(x.gross)}</span></div><p class="small muted" style="margin:0 0 8px">${fmtDur(x.worked)} trabalhadas · extras ${fmtDur(x.extra)} · descontos ${money(x.discountsTotal)}</p>`).join(''))}
    <div class="row noprint" style="margin-top:12px"><button data-act="close">Fechar este mês</button><button data-act="xlsx">Excel</button><button data-act="pdf">PDF</button></div>`;

  on(box, 'click', '[data-m]', (el) => { location.hash = `#/dinheiro/mes?m=${el.dataset.m}`; });
  on(box, 'click', '[data-day]', (el) => { location.hash = `#/dinheiro/dia?d=${el.dataset.day}`; });
  on(box, 'click', '[data-act=close]', async () => { await closePeriod('M', ym); toast('Mês guardado no histórico'); });
  on(box, 'click', '[data-act=xlsx]', () => exportXlsx());
  on(box, 'click', '[data-act=pdf]', () => { box.querySelectorAll('details').forEach((d) => { d.open = true; }); window.print(); });
  on(box, 'click', '[data-delpay]', async (el) => { if (confirm('Excluir este pagamento?')) { await remove('payments', el.dataset.delpay); rerender(); } });
  on(box, 'click', '[data-deladj]', async (el) => { await remove('adjustments', el.dataset.deladj); rerender(); });
  on(box, 'submit', 'form[data-form=pay]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el), cents = parseMoney(f.value);
    if (cents == null || cents <= 0) return toast('Valor inválido.', true);
    await save('payments', { id: uid(), month: f.month, date: f.date, cents, note: f.note.trim() });
    toast('Pagamento registrado'); rerender();
  });
  on(box, 'submit', 'form[data-form=adj]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el);
    const v = f.mode === 'percent' ? Number(String(f.value).replace(',', '.')) : parseMoney(f.value);
    if (v == null || !Number.isFinite(v) || v < 0) return toast('Valor inválido.', true);
    await save('adjustments', { id: uid(), month: f.scope, kind: f.kind, label: f.label.trim(), mode: f.mode, value: v });
    toast('Adicionado'); rerender();
  });
  on(box, 'submit', 'form[data-form=goal]', async (el, ev) => {
    ev.preventDefault();
    const cents = parseMoney(formData(el).value);
    if (cents == null || cents <= 0) return toast('Valor inválido.', true);
    await setSetting('monthGoal', cents); toast('Meta salva'); rerender();
  });
  on(box, 'click', '[data-act=goalclear]', async () => { await setSetting('monthGoal', null); toast('Meta removida'); rerender(); });
  on(box, 'submit', 'form[data-form=tot]', async (el, ev) => {
    ev.preventDefault();
    const mins = parseBankInput(formData(el).val);
    if (!(mins > 0)) return toast('Use o formato horas:minutos, por exemplo 117:10.', true);
    await setSetting('monthTotals', { ...(S.settings.monthTotals || {}), [ym]: mins }); toast('Total salvo'); rerender();
  });
  on(box, 'click', '[data-act=totclear]', async () => { const t = { ...(S.settings.monthTotals || {}) }; delete t[ym]; await setSetting('monthTotals', t); toast('Total removido'); rerender(); });
  on(box, 'submit', 'form[data-form=div]', async (el, ev) => {
    ev.preventDefault();
    await setSetting('divNotes', { ...(S.settings.divNotes || {}), [ym]: formData(el).note.trim() });
    toast('Anotação salva');
  });
}

// ---------- Histórico ----------
function historico(box, { rerender }) {
  const today = todayStr();
  const c = ctx();
  const closings = [...S.closings].sort((a, b) => (b.from || '').localeCompare(a.from || ''));
  const months = [...new Set([...S.punches.keys()].map(monthOf).concat(S.payments.map((p) => p.month), Object.keys(S.settings.monthTotals || {})))].sort().reverse();
  const rates = [...S.rates].sort((a, b) => b.from.localeCompare(a.from));
  box.innerHTML = `
    <div class="card"><h2>Meses</h2>${months.length ? `<div class="scroll"><table><tr><th>Mês</th><th class="r">Horas</th><th class="r">Produzido</th><th class="r">Estimado</th><th class="r">Recebido</th><th class="r">Diferença</th></tr>
      ${months.map((ym) => { const m = monthReport(ym, c, S.adjustments, S.payments, S.settings.monthTotals); return `<tr class="click" data-m="${ym}"><td>${esc(ym)}</td><td class="r">${fmtDur(m.worked)}</td><td class="r">${money(m.produced)}</td><td class="r">${money(m.expectedPay)}</td><td class="r">${m.hasPayment ? money(m.received) : '—'}</td><td class="r ${cls(m.divergence ?? 0)}">${m.divergence == null ? '—' : signedMoney(m.divergence)}</td></tr>`; }).join('')}</table></div>` : '<p class="empty">Nenhum mês com registros.</p>'}
      <div class="row noprint" style="margin-top:10px"><button data-act="xlsx">Exportar tudo (Excel)</button><button data-act="pdf">PDF (imprimir)</button></div></div>
    <details class="fold"><summary><span>Fechamentos guardados</span></summary><div class="body">
      <div class="row noprint"><button data-close="W">Fechar semana atual</button><button data-close="M">Fechar mês atual</button></div>
      <p class="small muted">Semanas e meses encerrados são guardados automaticamente na primeira abertura depois do fim do período.</p>
      ${closings.length ? closings.map((s) => { const d = closingDiff(s); return `<div class="log"><b>${s.kind === 'W' ? `Semana ${fmtBRshort(s.from)}–${fmtBRshort(s.to)}` : `Mês ${esc(s.ym)}`}</b> · ${fmtDur(s.worked)} · ${money(s.produced)} <span class="pill">${s.auto ? 'automático' : 'manual'}</span>${d.changed ? ` <span class="pill warn">alterado após o fechamento: hoje ${fmtDur(d.cur.worked)} · ${money(d.cur.produced)}</span> <button class="link" data-reclose="${esc(s.key)}">refechar</button>` : ''}</div>`; }).join('') : '<p class="empty">Nenhum fechamento ainda.</p>'}</div></details>
    <details class="fold"><summary><span>Valor da hora (com data de vigência)</span></summary><div class="body">
      ${rates.map((r) => `<div class="log">${money(r.cents)}/h · ${r.from <= '2000-01-01' ? 'desde o início' : `a partir de ${fmtBR(r.from)}`}${r.note ? ` · ${esc(r.note)}` : ''} ${rates.length > 1 ? `<button class="link" data-delrate="${esc(r.from)}">excluir</button>` : ''}</div>`).join('')}
      <form data-form="rate" class="form" style="margin-top:10px"><div><label>Novo valor (R$/h)</label><input name="value" inputmode="decimal" required></div><div><label>Vale a partir de</label><input type="date" name="from" value="${today}" required></div>
      <div class="full"><label>Observação</label><input name="note" maxlength="100" placeholder="ex.: reajuste"></div><div class="full"><button class="primary" type="submit">Adicionar vigência</button></div></form>
      <p class="small muted">Dias anteriores à data de vigência continuam valendo com o valor antigo.</p></div></details>`;

  on(box, 'click', '[data-m]', (el) => { location.hash = `#/dinheiro/mes?m=${el.dataset.m}`; });
  on(box, 'click', '[data-act=xlsx]', () => exportXlsx());
  on(box, 'click', '[data-act=pdf]', () => window.print());
  on(box, 'click', '[data-close]', async (el) => { await closePeriod(el.dataset.close, el.dataset.close === 'W' ? weekStart(today) : monthOf(today)); toast('Fechamento guardado'); rerender(); });
  on(box, 'click', '[data-reclose]', async (el) => { const s = S.closings.find((x) => x.key === el.dataset.reclose); await closePeriod(s.kind, s.kind === 'W' ? s.from : s.ym); toast('Fechamento atualizado'); rerender(); });
  on(box, 'click', '[data-delrate]', async (el) => { if (confirm('Excluir esta vigência? Os dias dela passarão a usar o valor anterior.')) { await remove('rates', el.dataset.delrate); rerender(); } });
  on(box, 'submit', 'form[data-form=rate]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el), cents = parseMoney(f.value);
    if (cents == null || cents <= 0) return toast('Valor inválido.', true);
    if (!isValidDate(f.from)) return toast('Data inválida.', true);
    await save('rates', { from: f.from, cents, note: f.note.trim() });
    toast('Valor da hora atualizado a partir de ' + fmtBR(f.from)); rerender();
  });
}

// ---------- Exportação Excel ----------
function exportXlsx() {
  const c = ctx();
  const R = (cents) => ({ v: cents / 100, money: true });
  const B = (t) => ({ v: t, bold: true });
  const dates = [...S.punches.keys()].sort();
  const dias = [[B('Data'), B('Dia'), B('Entrada'), B('Saída almoço'), B('Retorno'), B('Saída'), B('Horas trabalhadas'), B('Previstas'), B('Diferença'), B('R$/hora'), B('Valor produzido'), B('Todos os registros'), B('Observações')]];
  for (const d of dates) { const r = dayResult(d), p = S.punches.get(d); dias.push([fmtBR(d), WEEKDAYS[weekday(d)], p.in, p.lunchOut, p.lunchIn, p.out, fmtDur(r.worked), fmtDur(r.expected), fmtDur(r.diff, true), R(r.rateCents), R(r.produced), marksOf(p).map((m) => `${MARK_LABEL[m.k]} ${m.t}`).join(' · '), p.note || '']); }
  const semanas = [[B('Início'), B('Fim'), B('Dias trabalhados'), B('Horas'), B('Previstas'), B('Extras'), B('Valor produzido')]];
  for (const w of [...new Set(dates.map(weekStart))]) { const x = weekReport(w, c); semanas.push([fmtBR(x.from), fmtBR(x.to), x.daysWorked, fmtDur(x.worked), fmtDur(x.expectedTotal), fmtDur(x.extra), R(x.produced)]); }
  const meses = [[B('Mês'), B('Dias'), B('Horas'), B('Previstas'), B('Extras'), B('Produzido'), B('Adicionais'), B('Bruto estimado'), B('Descontos estimados'), B('Líquido estimado'), B('Recebido'), B('Divergência')]];
  for (const ym of [...new Set(dates.map(monthOf).concat(S.payments.map((p) => p.month), Object.keys(S.settings.monthTotals || {})))].sort()) { const m = monthReport(ym, c, S.adjustments, S.payments, S.settings.monthTotals); meses.push([ym, m.daysWorked, fmtDur(m.worked), fmtDur(m.expectedTotal), fmtDur(m.extra), R(m.produced), R(m.additionsTotal), R(m.gross), R(m.discountsTotal), m.net == null ? 'n/d' : R(m.net), m.hasPayment ? R(m.received) : 'sem pagamento', m.divergence == null ? '' : R(m.divergence)]); }
  const pags = [[B('Mês de referência'), B('Data'), B('Valor'), B('Observação')], ...S.payments.sort((a, b) => a.month.localeCompare(b.month)).map((p) => [p.month, p.date ? fmtBR(p.date) : '', R(p.cents), p.note || ''])];
  const rates = [[B('Vigência'), B('R$/hora'), B('Observação')], ...[...S.rates].sort((a, b) => a.from.localeCompare(b.from)).map((r) => [fmtBR(r.from), R(r.cents), r.note || ''])];
  const bytes = buildXlsx([{ name: 'Dias', rows: dias }, { name: 'Semanas', rows: semanas }, { name: 'Meses', rows: meses }, { name: 'Pagamentos', rows: pags }, { name: 'Valor da hora', rows: rates }]);
  download(`meu-ponto-${todayStr()}.xlsx`, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  toast('Planilha gerada');
}
