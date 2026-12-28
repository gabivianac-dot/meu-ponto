import { S, currentRate } from '../store.js';
import { esc, money, on, signedMoney, fold } from '../ui.js';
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
  const rateTxt = (rate / 100).toFixed(2).replace('.', ',');

  page.innerHTML = `<h1>Simulador</h1>
    <section class="hero"><div class="k">Se eu trabalhar por dia…</div>
      <div class="v" id="heroV">—</div><div class="sub" id="heroS">informe as horas por dia</div></section>
    <div class="card"><label for="hpd">Horas por dia</label>
      <input id="hpd" inputmode="decimal" value="6">
      <div class="row" style="margin-top:10px">${[4, 6, 8].map((h) => `<button type="button" data-h="${h}">${h}h</button>`).join('')}</div>
      <p class="small muted" style="margin:10px 0 0">Bruto, sem descontos nem feriados. É só uma simulação: nada é gravado como ganho.</p></div>
    ${fold('Quantas horas preciso para uma meta?', `<label for="goal">Meta no mês (R$)</label><input id="goal" inputmode="decimal" placeholder="ex.: 2000,00"><p id="out2" style="margin:10px 0 0"></p>`)}
    ${fold('E se o valor da hora aumentar?', `<div class="form"><div><label for="pct">Aumento (%)</label><input id="pct" inputmode="decimal" placeholder="ex.: 10"></div><div><label for="newr">ou novo valor (R$/h)</label><input id="newr" inputmode="decimal"></div></div><p id="out3" style="margin:10px 0 0"></p>`)}
    ${fold('Comparar 4h, 6h e 8h por dia', '<table id="tbl"></table>')}
    ${fold('Valor da hora e dias no mês', `<div class="form"><div><label for="rate">Valor da hora (R$)</label><input id="rate" inputmode="decimal" value="${rateTxt}"></div><div><label for="days">Dias de trabalho no mês</label><input id="days" type="number" min="1" max="31" value="${days}"></div></div><p class="small muted" style="margin:8px 0 0">Sugestão: ${days} dias em ${esc(fmtMonthBR(monthOf(today)))} nesta escala (sem descontar feriados).</p>`, `${esc(money(rate))}/h · ${days} dias`)}`;

  const $ = (id) => page.querySelector(`#${id}`);
  const calc = () => {
    const r = parseMoney($('rate').value) ?? 0, d = num($('days').value), hpd = num($('hpd').value);
    if (hpd > 0 && d > 0 && r > 0) {
      const e = earnings(hpd, d, r);
      $('heroV').textContent = money(e.cents);
      $('heroS').textContent = `por mês · ${fmtDur(e.minutes)} em ${d} dias · ${money(earnings(hpd, 1, r).cents)} por dia`;
    } else { $('heroV').textContent = '—'; $('heroS').textContent = 'informe as horas por dia'; }
    $('tbl').innerHTML = `<tr><th>Horas/dia</th><th class="r">Por dia</th><th class="r">No mês</th></tr>${[4, 6, 8].map((h) => `<tr><td>${h}h</td><td class="r">${money(earnings(h, 1, r).cents)}</td><td class="r">${money(earnings(h, d, r).cents)}</td></tr>`).join('')}`;
    const goal = parseMoney($('goal').value);
    $('out2').innerHTML = goal > 0 && r > 0 ? (() => { const g = hoursForGoal(goal, r, d); return `Precisa de <b>${fmtDur(g.minutes)}</b> no mês${d > 0 ? ` = <b>${fmtDur(Math.ceil(g.hoursPerDay * 60))}</b> por dia em ${d} dias` : ''}.`; })() : '<span class="muted">informe a meta</span>';
    const pct = num($('pct').value), nr = parseMoney($('newr').value);
    const nrate = nr > 0 ? raise(r, { newCents: nr }) : pct > 0 ? raise(r, { pct }) : null;
    $('out3').innerHTML = nrate && r > 0 && hpd > 0 && d > 0 ? (() => { const a = earnings(hpd, d, r).cents, b = earnings(hpd, d, nrate).cents; return `Novo valor: <b>${money(nrate)}/h</b> · com ${hpd}h/dia o mês vai de ${money(a)} para <b>${money(b)}</b> (${signedMoney(b - a)}).`; })() : '<span class="muted">informe um percentual ou novo valor</span>';
  };
  on(page, 'input', 'input', calc);
  on(page, 'click', '[data-h]', (el) => { $('hpd').value = el.dataset.h; calc(); });
  calc();
}
