import { S, currentRate } from '../store.js';
import { esc, money, on, signedMoney } from '../ui.js';
import { todayStr, monthOf, fmtDur, fmtMonthBR } from '../core/time.js';
import { parseMoney } from '../core/money.js';
import { earnings, hoursForGoal, raise, countDays } from '../core/simulator.js';
import { scheduleFor } from '../core/day.js';

const num = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };

export async function render(page) {
  const today = todayStr();
  const rate = currentRate(today) ?? 0;
  const sched = scheduleFor(S.schedules, today);
  const days = countDays(monthOf(today), sched?.days || [1, 2, 3, 4, 5]);
  page.innerHTML = `<h1>Simulador</h1>
    <div class="note">Cenários hipotéticos. Nada aqui é gravado como ganho nem altera seus registros. Bruto, sem descontos e sem feriados.</div>
    <div class="card"><h2>Parâmetros</h2><div class="form">
      <div><label>Valor da hora (R$)</label><input id="rate" inputmode="decimal" value="${(rate / 100).toFixed(2).replace('.', ',')}"></div>
      <div><label>Dias de trabalho no mês</label><input id="days" type="number" min="1" max="31" value="${days}"></div></div>
      <p class="small muted">Sugestão: ${days} dias nesta escala em ${esc(fmtMonthBR(monthOf(today)))} (sem descontar feriados).</p></div>

    <div class="card" style="margin-top:12px"><h2>Quanto ganho trabalhando X horas por dia?</h2>
      <div class="form"><div><label>Horas por dia</label><input id="hpd" inputmode="decimal" value="6"></div><div class="full" id="out1"></div></div>
      <table id="tbl"></table></div>

    <div class="card" style="margin-top:12px"><h2>Quantas horas preciso para uma meta mensal?</h2>
      <div class="form"><div class="full"><label>Meta no mês (R$)</label><input id="goal" inputmode="decimal" placeholder="ex.: 2000,00"></div><div class="full" id="out2"></div></div></div>

    <div class="card" style="margin-top:12px"><h2>E se o valor da hora aumentar?</h2>
      <div class="form"><div><label>Aumento (%)</label><input id="pct" inputmode="decimal" placeholder="ex.: 10"></div><div><label>ou novo valor (R$/h)</label><input id="newr" inputmode="decimal"></div>
      <div class="full"><label>Horas por dia para comparar</label><input id="hpd3" inputmode="decimal" value="8"></div><div class="full" id="out3"></div></div></div>`;

  const $ = (id) => page.querySelector(`#${id}`);
  const calc = () => {
    const r = parseMoney($('rate').value) ?? 0, d = num($('days').value);
    const hpd = num($('hpd').value);
    $('out1').innerHTML = hpd > 0 && d > 0 && r > 0 ? (() => { const e = earnings(hpd, d, r); return `<b>${money(e.cents)}</b> em ${d} dias (${fmtDur(e.minutes)} no mês) · ${money(earnings(hpd, 1, r).cents)} por dia`; })() : '<span class="muted">informe horas por dia</span>';
    $('tbl').innerHTML = `<tr><th>Horas/dia</th><th class="r">Por dia</th><th class="r">No mês</th></tr>${[4, 6, 8].map((h) => `<tr><td>${h}h</td><td class="r">${money(earnings(h, 1, r).cents)}</td><td class="r">${money(earnings(h, d, r).cents)}</td></tr>`).join('')}`;
    const goal = parseMoney($('goal').value);
    $('out2').innerHTML = goal > 0 && r > 0 ? (() => { const g = hoursForGoal(goal, r, d); return `Precisa de <b>${fmtDur(g.minutes)}</b> no mês${d > 0 ? ` = <b>${fmtDur(Math.ceil(g.hoursPerDay * 60))}</b> por dia em ${d} dias` : ''}.`; })() : '<span class="muted">informe a meta</span>';
    const h3 = num($('hpd3').value), pct = num($('pct').value), nr = parseMoney($('newr').value);
    const nrate = nr > 0 ? raise(r, { newCents: nr }) : pct > 0 ? raise(r, { pct }) : null;
    $('out3').innerHTML = nrate && r > 0 && h3 > 0 && d > 0 ? (() => { const a = earnings(h3, d, r).cents, b = earnings(h3, d, nrate).cents; return `Novo valor: <b>${money(nrate)}/h</b>.<br>Mês com ${h3}h/dia: ${money(a)} → <b>${money(b)}</b> (${signedMoney(b - a)}).`; })() : '<span class="muted">informe um percentual ou novo valor</span>';
  };
  on(page, 'input', 'input', calc);
  calc();
}
