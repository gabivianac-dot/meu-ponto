import { S, ctx } from '../store.js';
import { esc, money, cls, fold, on, signedMoney } from '../ui.js';
import { barChart } from '../charts.js';
import { todayStr, addDays, addMonths, monthOf, weekStart, fmtBRshort, fmtDur } from '../core/time.js';
import { monthReport, weekReport, pctChange } from '../core/period.js';

const mlabel = (ym) => `${ym.slice(5)}/${ym.slice(2, 4)}`;
const kfmt = (c) => (c >= 100000 ? `${(c / 100000).toFixed(1).replace('.', ',')}k` : String(Math.round(c / 100)));
const hfmt = (min) => `${Math.round(min / 60)}h`;

/** Relatórios com gráficos: só dados reais (registros, totais informados e pagamentos). */
export function graficos(box, { q, rerender, exportXlsx }) {
  const today = todayStr(), c = ctx();
  const n = q.n === '12' ? 12 : 6;
  const dataMonths = [...new Set([...S.punches.keys()].map(monthOf).concat(S.payments.map((p) => p.month), Object.keys(S.settings.monthTotals || {})))].sort();
  if (!dataMonths.length) { box.innerHTML = '<div class="card"><p class="empty">Ainda não há registros. Os gráficos aparecem depois do primeiro ponto.</p></div>'; return; }
  const end = [monthOf(today), dataMonths[dataMonths.length - 1]].sort().pop();
  const start = [dataMonths[0], addMonths(end, -(n - 1))].sort().pop();
  const months = []; for (let m = start; m <= end; m = addMonths(m, 1)) months.push(m);
  const reps = months.map((ym) => monthReport(ym, c, S.adjustments, S.payments, S.settings.monthTotals));
  const labels = months.map(mlabel);
  const sum = (f) => reps.reduce((t, m) => t + f(m), 0);
  const produced = sum((m) => m.produced), worked = sum((m) => m.worked), extra = sum((m) => m.extra), disc = sum((m) => m.discountsTotal), received = sum((m) => m.received);
  const hasDisc = reps.some((m) => m.discounts.length);
  const few = months.length <= 8;
  const last = reps[reps.length - 1], prev = reps[reps.length - 2];
  const chg = prev ? pctChange(last.produced, prev.produced) : null;
  const weeks = Array.from({ length: 8 }, (_, i) => weekReport(addDays(weekStart(today), -7 * (7 - i)), c));
  const best = reps.reduce((a, m) => (m.produced > a.produced ? m : a), reps[0]);

  box.innerHTML = `
    <div class="row noprint"><button data-n="6" class="${n === 6 ? 'primary' : ''}">6 meses</button><button data-n="12" class="${n === 12 ? 'primary' : ''}">12 meses</button></div>
    <section class="hero" style="margin-top:12px"><div class="k">Produzido em ${months.length} ${months.length === 1 ? 'mês' : 'meses'}</div><div class="v">${money(produced)}</div><div class="sub">${fmtDur(worked)} trabalhadas · valor das horas registradas, não é pagamento</div></section>
    <div class="grid stats" style="margin-top:12px">
      <div class="card stat"><div class="l">Horas trabalhadas</div><div class="v">${fmtDur(worked)}</div></div>
      <div class="card stat"><div class="l">Horas extras</div><div class="v">${fmtDur(extra)}</div></div>
      <div class="card stat"><div class="l">Descontos</div><div class="v">${hasDisc ? money(disc) : '—'}</div><div class="s">${hasDisc ? 'estimados, cadastrados por você' : 'nenhum cadastrado'}</div></div>
      <div class="card stat"><div class="l">Último mês vs. anterior</div><div class="v ${chg == null ? '' : cls(chg)}">${chg == null ? '—' : `${chg >= 0 ? '+' : ''}${chg.toFixed(1).replace('.', ',')}%`}</div><div class="s">${prev ? `${money(last.produced)} contra ${money(prev.produced)}` : 'precisa de 2 meses'}</div></div>
    </div>
    <div class="card" style="margin-top:12px"><h2>Ganhos por mês</h2>${barChart({ title: 'Valor produzido por mês, em reais', labels, rows: reps.map((m) => [m.produced]), valueLabels: few ? reps.map((m) => kfmt(m.produced)) : [] })}
      <p class="small muted" style="margin:6px 0 0">Valores em R$ (k = mil). Melhor mês: <b>${esc(mlabel(best.ym))}</b> com ${money(best.produced)}.</p></div>
    <div class="card" style="margin-top:12px"><h2>Horas por mês</h2>${barChart({ title: 'Horas trabalhadas por mês, normais e extras', labels, rows: reps.map((m) => [Math.max(0, m.worked - m.extra), m.extra]), valueLabels: few ? reps.map((m) => hfmt(m.worked)) : [] })}
      <p class="small muted" style="margin:6px 0 0"><span class="lg b1"></span> normais <span class="lg b2"></span> extras</p></div>
    <div class="card" style="margin-top:12px"><h2>Ganhos por semana (8 últimas)</h2>${barChart({ title: 'Valor produzido por semana, em reais', labels: weeks.map((w) => fmtBRshort(w.from)), rows: weeks.map((w) => [w.produced]), valueLabels: weeks.map((w) => kfmt(w.produced)) })}
      <p class="small muted" style="margin:6px 0 0">Cada barra começa na segunda-feira indicada.</p></div>
    ${fold('Tabela dos meses', `<div class="scroll"><table><tr><th>Mês</th><th class="r">Horas</th><th class="r">Extras</th><th class="r">Produzido</th><th class="r">Descontos</th><th class="r">Recebido</th></tr>${reps.map((m) => `<tr class="click" data-m="${m.ym}"><td>${esc(mlabel(m.ym))}</td><td class="r">${fmtDur(m.worked)}</td><td class="r">${fmtDur(m.extra)}</td><td class="r">${money(m.produced)}</td><td class="r">${m.discounts.length ? money(m.discountsTotal) : '—'}</td><td class="r">${m.hasPayment ? money(m.received) : '—'}</td></tr>`).join('')}<tr class="total"><td>Total</td><td class="r">${fmtDur(worked)}</td><td class="r">${fmtDur(extra)}</td><td class="r">${money(produced)}</td><td class="r">${hasDisc ? money(disc) : '—'}</td><td class="r">${received ? money(received) : '—'}</td></tr></table></div>`, '', true)}
    <div class="row noprint" style="margin-top:12px"><button data-act="xlsx">Exportar Excel</button><button data-act="pdf">PDF (imprimir)</button></div>`;

  on(box, 'click', '[data-n]', (el) => { location.hash = `#/dinheiro/graficos?n=${el.dataset.n}`; });
  on(box, 'click', '[data-m]', (el) => { location.hash = `#/dinheiro/mes?m=${el.dataset.m}`; });
  on(box, 'click', '[data-act=xlsx]', () => exportXlsx());
  on(box, 'click', '[data-act=pdf]', () => { box.querySelectorAll('details').forEach((d) => { d.open = true; }); window.print(); });
}
