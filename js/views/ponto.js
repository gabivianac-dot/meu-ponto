import { S, ctx, savePunch, removePunch } from '../store.js';
import { esc, money, toast, on, formData, cls } from '../ui.js';
import { icon } from '../icons.js';
import { todayStr, nowHHMM, addDays, fmtBR, WEEKDAYS, weekday, fmtDur, isValidDate } from '../core/time.js';
import { calcDay, scheduleFor, workedFromPunch } from '../core/day.js';
import { rateAt } from '../core/money.js';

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
  const nxt = date === today ? nextField(punch) : null;
  const logs = S.punchLog.filter((l) => l.date === date);
  const recent = [...S.punches.keys()].sort().reverse().slice(0, 14);

  page.innerHTML = `
    <h1>Ponto</h1>
    <div class="nav-row">
      <button data-go="${addDays(date, -1)}" aria-label="Dia anterior">‹</button>
      <div class="t">${esc(WEEKDAYS[weekday(date)])}, ${fmtBR(date)}${date === today ? ' <span class="pill ok">hoje</span>' : ''}</div>
      <button data-go="${addDays(date, 1)}" aria-label="Próximo dia">›</button>
    </div>
    ${date === today && nxt ? `<button class="primary big" data-act="quick">${icon('clock', 24)} Registrar agora · ${esc(nxt[1])} (${nowHHMM()})</button>` : ''}
    ${date === today && !nxt ? '<div class="note">Os 4 registros de hoje já foram feitos. Para corrigir, edite abaixo.</div>' : ''}
    <div style="margin:12px 0">${dayCardHtml(r)}</div>
    <form class="card" data-form="punch">
      <h2>${punch ? 'Corrigir registro' : 'Registrar manualmente'}</h2>
      <p class="muted small">Se esqueceu de bater na hora, digite o horário que realmente foi registrado no seu ponto da empresa.</p>
      <div class="punch">
        ${FIELDS.map(([k, label]) => `<div class="p ${nxt && nxt[0] === k ? 'next' : ''}"><label for="f-${k}">${label}</label><input id="f-${k}" type="time" name="${k}" value="${esc(punch?.[k] || '')}"><button type="button" class="link" data-act="now" data-f="${k}">agora</button></div>`).join('')}
      </div>
      <div class="form" style="margin-top:10px">
        <div class="full"><label for="f-note">Observações</label><input id="f-note" name="note" value="${esc(punch?.note || '')}" maxlength="300"></div>
        ${punch ? '<div class="full"><label for="f-reason">Motivo da correção (fica no histórico)</label><input id="f-reason" name="reason" maxlength="200" placeholder="ex.: esqueci de bater na volta do almoço"></div>' : ''}
      </div>
      <div class="row" style="margin-top:12px"><button class="primary" type="submit">Salvar</button>${punch ? '<button type="button" class="danger" data-act="del">Excluir registro do dia</button>' : ''}</div>
    </form>
    <div class="card" style="margin-top:12px">
      <h2>Histórico de alterações deste dia</h2>
      ${logs.length ? logs.map((l) => `<div class="log"><b>${new Date(l.at).toLocaleString('pt-BR')}</b> · ${esc(l.source)}${l.reason ? ` · “${esc(l.reason)}”` : ''}<br><span class="muted">${l.before ? esc(fmt(l.before)) : '(sem registro)'} → ${l.after ? esc(fmt(l.after)) : '(excluído)'}</span></div>`).join('') : '<p class="muted small">Nenhuma alteração registrada.</p>'}
    </div>
    <div class="card" style="margin-top:12px">
      <h2>Últimos dias registrados</h2>
      ${recent.length ? `<div class="scroll"><table><tr><th>Dia</th><th class="r">Horas</th><th class="r">Valor</th></tr>${recent.map((d) => { const x = dayResult(d); return `<tr class="click" data-go="${d}"><td>${esc(WEEKDAYS[weekday(d)].slice(0, 3))} ${fmtBR(d)}</td><td class="r">${fmtDur(x.worked)}</td><td class="r">${money(x.produced)}</td></tr>`; }).join('')}</table></div>` : '<p class="empty">Nenhum registro ainda.</p>'}
    </div>`;

  const go = (d) => { location.hash = `#/ponto?d=${d}`; };
  on(page, 'click', '[data-go]', (el) => go(el.dataset.go));
  on(page, 'click', '[data-act=now]', (el) => { page.querySelector(`[name=${el.dataset.f}]`).value = nowHHMM(); });
  on(page, 'click', '[data-act=quick]', async () => {
    const cur = S.punches.get(date) || {};
    const n = nextField(cur);
    if (!n) return;
    await savePunch(date, { ...cur, [n[0]]: nowHHMM() }, { source: 'botão' });
    toast(`${n[1]} registrada às ${nowHHMM()}`);
    rerender();
  });
  on(page, 'click', '[data-act=del]', async () => {
    if (!confirm(`Excluir o registro de ${fmtBR(date)}? A exclusão fica no histórico.`)) return;
    await removePunch(date);
    toast('Registro excluído'); rerender();
  });
  on(page, 'submit', 'form[data-form=punch]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el);
    const test = workedFromPunch(f);
    if (test.error) return toast(test.error, true);
    await savePunch(date, f, { reason: (f.reason || '').trim(), source: punch ? 'correção' : 'manual' });
    toast('Registro salvo'); rerender();
  });
}

const fmt = (p) => [p.in, p.lunchOut, p.lunchIn, p.out].map((x) => x || '--:--').join(' · ') + (p.note ? ` (${p.note})` : '');
