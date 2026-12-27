import { S, ctx, save, remove, setSetting, closePeriod, closingDiff } from '../store.js';
import { uid } from '../db.js';
import { esc, money, signedMoney, cls, toast, on, formData, subTabs, stat, barHtml, download } from '../ui.js';
import { todayStr, addDays, addMonths, weekStart, monthOf, fmtBR, fmtBRshort, fmtMonthBR, fmtDur, WEEKDAYS, WEEKDAYS_SHORT, weekday, isValidDate } from '../core/time.js';
import { weekReport, monthReport, pctChange } from '../core/period.js';
import { parseMoney } from '../core/money.js';
import { buildXlsx } from '../core/xlsx.js';
import { dayResult, dayCardHtml } from './ponto.js';

const TABS = [['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['historico', 'Histórico']];
const hhmm = (p) => (p && (p.in || p.out) ? `${p.in || '--'}–${p.lunchOut || '--'} · ${p.lunchIn || '--'}–${p.out || '--'}` : 'sem registro');

export async function render(page, { sub, q, rerender }) {
  const cur = TABS.some((t) => t[0] === sub) ? sub : 'dia';
  page.innerHTML = `<h1>Dinheiro</h1>
    <div class="note"><b>Produzido</b> = horas registradas × valor da hora. Não é pagamento confirmado: o que a empresa efetivamente pagou aparece separado, em “Recebido”.</div>
    ${subTabs('dinheiro', TABS, cur)}<div id="sub"></div>`;
  const box = page.querySelector('#sub');
  await ({ dia, semana, mes, historico }[cur])(box, { q, rerender });
}

// ---------- Dia ----------
function dia(box, { q }) {
  const today = todayStr();
  const date = isValidDate(q.d || '') ? q.d : today;
  const r = dayResult(date), p = S.punches.get(date);
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(date, -i));
  box.innerHTML = `
    <div class="nav-row"><button data-d="${addDays(date, -1)}">‹</button><div class="t">${WEEKDAYS[weekday(date)]}, ${fmtBR(date)}</div><button data-d="${addDays(date, 1)}">›</button></div>
    ${dayCardHtml(r)}
    <div class="card" style="margin-top:12px"><h2>Registros do dia</h2>
      <table><tr><th>Entrada</th><th>Saída almoço</th><th>Retorno</th><th>Saída</th></tr><tr><td>${esc(p?.in || '—')}</td><td>${esc(p?.lunchOut || '—')}</td><td>${esc(p?.lunchIn || '—')}</td><td>${esc(p?.out || '—')}</td></tr></table>
      <p class="small">Horas extras (acima da jornada prevista): <b>${fmtDur(r.extra)}</b>${(S.settings.overtimePct ?? 100) !== 100 ? ` · adicional configurado: ${S.settings.overtimePct}%` : ' · sem adicional configurado (cada hora vale o valor normal)'}</p>
      <p class="small">Observações: ${esc(p?.note || '—')}</p>
      <a class="btn" href="#/ponto?d=${date}" style="display:inline-block;text-decoration:none">Editar no Ponto</a></div>
    <div class="card" style="margin-top:12px"><h2>Últimos 7 dias</h2><table>${last7.map((d) => { const x = dayResult(d); return `<tr class="click" data-d="${d}"><td>${WEEKDAYS_SHORT[weekday(d)]} ${fmtBRshort(d)}</td><td>${fmtDur(x.worked)}</td><td class="r">${money(x.produced)}</td></tr>`; }).join('')}</table></div>`;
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
    <div class="nav-row"><button data-d="${addDays(w.from, -7)}">‹</button><div class="t">Semana ${fmtBRshort(w.from)} a ${fmtBRshort(w.to)}${w.from === weekStart(today) ? ' <span class="pill ok">atual</span>' : ''}</div><button data-d="${addDays(w.from, 7)}">›</button></div>
    <div class="grid stats">
      ${stat('Dias trabalhados', w.daysWorked)}${stat('Horas trabalhadas', fmtDur(w.worked), `previstas até hoje ${fmtDur(w.expectedToDate)}`)}
      ${stat('Diferença de horas', fmtDur(w.diff, true), `semana inteira: ${fmtDur(w.expectedTotal)}`, cls(w.diff))}${stat('Horas extras', fmtDur(w.extra))}</div>
    <div class="card hl" style="margin:12px 0"><div class="l muted small">Valor produzido na semana</div><div class="v" style="font-size:28px;font-weight:700">${money(w.produced)}</div>
      <div class="small muted">${chg == null ? 'sem semana anterior para comparar' : `${chg >= 0 ? '+' : ''}${chg.toFixed(1).replace('.', ',')}% vs. semana anterior`}</div></div>
    <div class="card"><h2>Dias da semana</h2><div class="scroll"><table><tr><th>Dia</th><th>Registro</th><th class="r">Horas</th><th class="r">Valor</th></tr>
      ${w.days.map((d) => `<tr class="click" data-day="${d.date}"><td>${WEEKDAYS[weekday(d.date)].slice(0, 3)} ${fmtBRshort(d.date)}</td><td class="small muted">${esc(hhmm(S.punches.get(d.date)))}</td><td class="r">${fmtDur(d.worked)}</td><td class="r">${money(d.produced)}</td></tr>`).join('')}
      <tr class="total"><td colspan="2">Total da semana</td><td class="r">${fmtDur(w.worked)}</td><td class="r">${money(w.produced)}</td></tr></table></div>
      <p class="small muted">Toque em um dia para ver os registros.</p></div>
    <div class="card" style="margin-top:12px"><h2>Comparativo com semanas anteriores</h2>
      ${[w, ...prev].map((x, i) => `<div class="cmp"><span>${i === 0 ? 'Esta' : fmtBRshort(x.from)}</span>${barHtml(x.produced, maxP)}<span class="r">${money(x.produced)}</span></div>`).join('')}</div>`;
  on(box, 'click', '[data-d]', (el) => { location.hash = `#/dinheiro/semana?d=${el.dataset.d}`; });
  on(box, 'click', '[data-day]', (el) => { location.hash = `#/dinheiro/dia?d=${el.dataset.day}`; });
}

// ---------- Mês ----------
function mes(box, { q, rerender }) {
  const today = todayStr();
  const ym = /^\d{4}-\d{2}$/.test(q.m || '') ? q.m : monthOf(today);
  const c = ctx();
  const m = monthReport(ym, c, S.adjustments, S.payments);
  const six = [0, 1, 2, 3, 4, 5].map((i) => monthReport(addMonths(ym, -i), c, S.adjustments, S.payments)).reverse();
  const maxP = Math.max(...six.map((x) => x.gross), 1);
  const divNote = (S.settings.divNotes || {})[ym] || '';
  box.innerHTML = `
    <div class="nav-row"><button data-m="${addMonths(ym, -1)}">‹</button><div class="t">${esc(fmtMonthBR(ym))}</div><button data-m="${addMonths(ym, 1)}">›</button></div>
    <h3>1 · Produzido (horas registradas)</h3>
    <div class="grid stats">${stat('Dias trabalhados', m.daysWorked)}${stat('Horas trabalhadas', fmtDur(m.worked), `previstas no mês ${fmtDur(m.expectedTotal)} · até hoje ${fmtDur(m.expectedToDate)}`)}${stat('Horas extras', fmtDur(m.extra))}${stat('Valor produzido', money(m.produced), '', '')}</div>
    <h3>2 · Estimativa de remuneração</h3>
    <div class="grid stats">${stat('Adicionais', money(m.additionsTotal), m.additions.length ? `${m.additions.length} configurado(s)` : 'nenhum configurado')}${stat('Bruta estimada', money(m.gross))}${stat('Descontos estimados', money(m.discountsTotal), m.discounts.length ? `${m.discounts.length} configurado(s)` : 'nenhum configurado')}${stat('Líquida estimada', m.net == null ? '—' : money(m.net), m.net == null ? 'cadastre os descontos para estimar' : '')}</div>
    <h3>3 · Efetivamente recebido</h3>
    <div class="grid stats">${stat('Devo receber (estimado)', money(m.expectedPay), m.net == null ? 'bruto' : 'líquido')}${stat('Recebido', money(m.received), m.hasPayment ? `${m.payments.length} pagamento(s)` : 'nada registrado')}${stat('Ainda a receber', money(m.toReceive))}${stat('Divergência', m.divergence == null ? '—' : signedMoney(m.divergence), m.divergence == null ? 'registre o pagamento' : m.divergence < 0 ? 'pagaram a menos que o estimado' : m.divergence > 0 ? 'pagaram a mais que o estimado' : 'confere', cls(m.divergence ?? 0))}</div>
    <div class="row noprint" style="margin:12px 0"><button data-act="close">Fechar este mês (guardar no histórico)</button><button data-act="xlsx">Exportar Excel</button><button data-act="pdf">PDF (imprimir)</button></div>

    <div class="grid two">
    <form class="card" data-form="pay"><h2>Registrar pagamento recebido</h2><div class="form">
      <div><label>Referente ao mês</label><input type="month" name="month" value="${ym}" required></div><div><label>Data do recebimento</label><input type="date" name="date" value="${today}"></div>
      <div class="full"><label>Valor recebido (R$)</label><input name="value" inputmode="decimal" required placeholder="0,00"></div>
      <div class="full"><label>Observação</label><input name="note" maxlength="200" placeholder="ex.: adiantamento, salário, vale"></div>
      <div class="full"><button class="primary" type="submit">Registrar</button></div></div>
      ${m.payments.map((p) => `<div class="log">${money(p.cents)} · ${p.date ? fmtBR(p.date) : 'sem data'}${p.note ? ` · ${esc(p.note)}` : ''} <button class="link" data-delpay="${esc(p.id)}">excluir</button></div>`).join('')}</form>
    <form class="card" data-form="adj"><h2>Adicionais e descontos</h2><p class="small muted">Só entra no cálculo o que você cadastrar aqui. Adicionais incidem sobre o produzido; descontos, sobre o bruto.</p><div class="form">
      <div><label>Tipo</label><select name="kind"><option value="add">Adicional</option><option value="discount">Desconto</option></select></div><div><label>Forma</label><select name="mode"><option value="fixed">Valor fixo (R$)</option><option value="percent">Percentual (%)</option></select></div>
      <div><label>Nome</label><input name="label" required maxlength="60" placeholder="ex.: INSS, vale-transporte"></div><div><label>Valor</label><input name="value" inputmode="decimal" required></div>
      <div class="full"><label>Vale para</label><select name="scope"><option value="${ym}">Somente ${esc(fmtMonthBR(ym))}</option><option value="*">Todos os meses</option></select></div>
      <div class="full"><button class="primary" type="submit">Adicionar</button></div></div>
      ${S.adjustments.filter((a) => a.month === ym || a.month === '*').map((a) => `<div class="log"><span class="pill ${a.kind === 'add' ? 'ok' : 'warn'}">${a.kind === 'add' ? 'adicional' : 'desconto'}</span> ${esc(a.label)} · ${a.mode === 'percent' ? `${a.value}%` : money(a.value)} · ${a.month === '*' ? 'todos os meses' : 'este mês'} <button class="link" data-deladj="${esc(a.id)}">excluir</button></div>`).join('')}</form></div>
    ${m.hasPayment ? `<div class="card" style="margin-top:12px"><h2>Divergência entre previsão e pagamento</h2><p>Estimado ${money(m.expectedPay)} · recebido ${money(m.received)} · <b class="${cls(m.divergence)}">${signedMoney(m.divergence)}</b></p>
      <form data-form="div"><label>Explicação / anotação da divergência</label><input name="note" maxlength="300" value="${esc(divNote)}" placeholder="ex.: empresa não pagou 2 dias; conferir holerite"><button class="primary" type="submit" style="margin-top:8px">Salvar anotação</button></form></div>` : ''}
    <div class="card" style="margin-top:12px"><h2>Comparativo entre meses (bruto estimado)</h2>
      ${six.map((x) => `<div class="cmp"><span>${esc(x.ym.slice(5))}/${x.ym.slice(2, 4)}</span>${barHtml(x.gross, maxP)}<span class="r">${money(x.gross)}</span></div>`).join('')}</div>
    <div class="card" style="margin-top:12px"><h2>Dias do mês</h2><div class="scroll"><table><tr><th>Dia</th><th class="r">Horas</th><th class="r">Extra</th><th class="r">Valor</th></tr>
      ${m.days.filter((d) => d.hasPunch).map((d) => `<tr class="click" data-day="${d.date}"><td>${WEEKDAYS_SHORT[weekday(d.date)]} ${fmtBRshort(d.date)}</td><td class="r">${fmtDur(d.worked)}</td><td class="r">${fmtDur(d.extra)}</td><td class="r">${money(d.produced)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Nenhum dia registrado neste mês.</td></tr>'}
      <tr class="total"><td>Total</td><td class="r">${fmtDur(m.worked)}</td><td class="r">${fmtDur(m.extra)}</td><td class="r">${money(m.produced)}</td></tr></table></div></div>`;

  on(box, 'click', '[data-m]', (el) => { location.hash = `#/dinheiro/mes?m=${el.dataset.m}`; });
  on(box, 'click', '[data-day]', (el) => { location.hash = `#/dinheiro/dia?d=${el.dataset.day}`; });
  on(box, 'click', '[data-act=close]', async () => { await closePeriod('M', ym); toast('Mês guardado no histórico'); });
  on(box, 'click', '[data-act=xlsx]', () => exportXlsx());
  on(box, 'click', '[data-act=pdf]', () => window.print());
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
  const months = [...new Set([...S.punches.keys()].map(monthOf).concat(S.payments.map((p) => p.month)))].sort().reverse();
  const rates = [...S.rates].sort((a, b) => b.from.localeCompare(a.from));
  box.innerHTML = `
    <div class="card"><h2>Meses</h2>${months.length ? `<div class="scroll"><table><tr><th>Mês</th><th class="r">Horas</th><th class="r">Produzido</th><th class="r">Estimado</th><th class="r">Recebido</th><th class="r">Diferença</th></tr>
      ${months.map((ym) => { const m = monthReport(ym, c, S.adjustments, S.payments); return `<tr class="click" data-m="${ym}"><td>${esc(ym)}</td><td class="r">${fmtDur(m.worked)}</td><td class="r">${money(m.produced)}</td><td class="r">${money(m.expectedPay)}</td><td class="r">${m.hasPayment ? money(m.received) : '—'}</td><td class="r ${cls(m.divergence ?? 0)}">${m.divergence == null ? '—' : signedMoney(m.divergence)}</td></tr>`; }).join('')}</table></div>` : '<p class="empty">Nenhum mês com registros.</p>'}
      <div class="row noprint" style="margin-top:10px"><button data-act="xlsx">Exportar tudo (Excel)</button><button data-act="pdf">PDF (imprimir)</button></div></div>
    <div class="card" style="margin-top:12px"><h2>Fechamentos guardados</h2>
      <div class="row noprint"><button data-close="W">Fechar semana atual</button><button data-close="M">Fechar mês atual</button></div>
      <p class="small muted">Semanas e meses encerrados são guardados automaticamente na primeira abertura depois do fim do período.</p>
      ${closings.length ? closings.map((s) => { const d = closingDiff(s); return `<div class="log"><b>${s.kind === 'W' ? `Semana ${fmtBRshort(s.from)}–${fmtBRshort(s.to)}` : `Mês ${esc(s.ym)}`}</b> · ${fmtDur(s.worked)} · ${money(s.produced)} <span class="pill">${s.auto ? 'automático' : 'manual'}</span>${d.changed ? ` <span class="pill warn">alterado após o fechamento: hoje ${fmtDur(d.cur.worked)} · ${money(d.cur.produced)}</span> <button class="link" data-reclose="${esc(s.key)}">refechar</button>` : ''}</div>`; }).join('') : '<p class="empty">Nenhum fechamento ainda.</p>'}</div>
    <div class="card" style="margin-top:12px"><h2>Valor da hora (com data de vigência)</h2>
      ${rates.map((r) => `<div class="log">${money(r.cents)}/h · ${r.from <= '2000-01-01' ? 'desde o início' : `a partir de ${fmtBR(r.from)}`}${r.note ? ` · ${esc(r.note)}` : ''} ${rates.length > 1 ? `<button class="link" data-delrate="${esc(r.from)}">excluir</button>` : ''}</div>`).join('')}
      <form data-form="rate" class="form" style="margin-top:10px"><div><label>Novo valor (R$/h)</label><input name="value" inputmode="decimal" required></div><div><label>Vale a partir de</label><input type="date" name="from" value="${today}" required></div>
      <div class="full"><label>Observação</label><input name="note" maxlength="100" placeholder="ex.: reajuste"></div><div class="full"><button class="primary" type="submit">Adicionar vigência</button></div></form>
      <p class="small muted">Dias anteriores à data de vigência continuam valendo com o valor antigo.</p></div>`;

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
  const dias = [[B('Data'), B('Dia'), B('Entrada'), B('Saída almoço'), B('Retorno'), B('Saída'), B('Horas trabalhadas'), B('Previstas'), B('Diferença'), B('R$/hora'), B('Valor produzido'), B('Observações')]];
  for (const d of dates) { const r = dayResult(d), p = S.punches.get(d); dias.push([fmtBR(d), WEEKDAYS[weekday(d)], p.in, p.lunchOut, p.lunchIn, p.out, fmtDur(r.worked), fmtDur(r.expected), fmtDur(r.diff, true), R(r.rateCents), R(r.produced), p.note || '']); }
  const semanas = [[B('Início'), B('Fim'), B('Dias trabalhados'), B('Horas'), B('Previstas'), B('Extras'), B('Valor produzido')]];
  for (const w of [...new Set(dates.map(weekStart))]) { const x = weekReport(w, c); semanas.push([fmtBR(x.from), fmtBR(x.to), x.daysWorked, fmtDur(x.worked), fmtDur(x.expectedTotal), fmtDur(x.extra), R(x.produced)]); }
  const meses = [[B('Mês'), B('Dias'), B('Horas'), B('Previstas'), B('Extras'), B('Produzido'), B('Adicionais'), B('Bruto estimado'), B('Descontos estimados'), B('Líquido estimado'), B('Recebido'), B('Divergência')]];
  for (const ym of [...new Set(dates.map(monthOf).concat(S.payments.map((p) => p.month)))].sort()) { const m = monthReport(ym, c, S.adjustments, S.payments); meses.push([ym, m.daysWorked, fmtDur(m.worked), fmtDur(m.expectedTotal), fmtDur(m.extra), R(m.produced), R(m.additionsTotal), R(m.gross), R(m.discountsTotal), m.net == null ? 'n/d' : R(m.net), m.hasPayment ? R(m.received) : 'sem pagamento', m.divergence == null ? '' : R(m.divergence)]); }
  const pags = [[B('Mês de referência'), B('Data'), B('Valor'), B('Observação')], ...S.payments.sort((a, b) => a.month.localeCompare(b.month)).map((p) => [p.month, p.date ? fmtBR(p.date) : '', R(p.cents), p.note || ''])];
  const rates = [[B('Vigência'), B('R$/hora'), B('Observação')], ...[...S.rates].sort((a, b) => a.from.localeCompare(b.from)).map((r) => [fmtBR(r.from), R(r.cents), r.note || ''])];
  const bytes = buildXlsx([{ name: 'Dias', rows: dias }, { name: 'Semanas', rows: semanas }, { name: 'Meses', rows: meses }, { name: 'Pagamentos', rows: pags }, { name: 'Valor da hora', rows: rates }]);
  download(`meu-ponto-${todayStr()}.xlsx`, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  toast('Planilha gerada');
}
