import { seedIfEmpty, S } from './store.js';
import { workedFromPunch } from './core/day.js';
import { todayStr, nowMin } from './core/time.js';
import { fmtMoney } from './core/money.js';
import { applyBars, esc } from './ui.js';
import * as painel from './views/painel.js';
import * as ponto from './views/ponto.js';
import * as dinheiro from './views/dinheiro.js';
import * as faculdade from './views/faculdade.js';
import * as integracao from './views/integracao.js';
import * as simulador from './views/simulador.js';
import * as ajustes from './views/ajustes.js';
import * as mais from './views/mais.js';
import * as tutorial from './views/tutorial.js';
import { icon } from './icons.js';

const ROUTES = [
  ['painel', painel], ['ponto', ponto], ['dinheiro', dinheiro], ['faculdade', faculdade], ['mais', mais],
  ['integracao', integracao], ['simulador', simulador], ['ajustes', ajustes], ['tutorial', tutorial],
];
// barra de abas inferior (máx. 5 itens); integracao/simulador/ajustes ficam sob "Mais"
const TABS = [['painel', 'Painel', 'home'], ['ponto', 'Ponto', 'clock'], ['dinheiro', 'Dinheiro', 'wallet'], ['faculdade', 'Faculdade', 'cap'], ['mais', 'Mais', 'more']];
const UNDER_MORE = new Set(['integracao', 'simulador', 'ajustes', 'tutorial']);
const root = document.getElementById('app');
const tabbar = document.getElementById('tabbar');

function parseHash() {
  const [path, qs] = (location.hash.slice(2) || 'painel').split('?');
  const [name, sub] = path.split('/');
  return { name: ROUTES.some((r) => r[0] === name) ? name : 'painel', sub: sub || '', q: Object.fromEntries(new URLSearchParams(qs || '')) };
}

let seq = 0;
export async function render() {
  const mine = ++seq;
  const { name, sub, q } = parseHash();
  const activeTab = UNDER_MORE.has(name) ? 'mais' : name;
  tabbar.innerHTML = TABS.map(([k, label, ic]) => `<a href="#/${k}" class="${k === activeTab ? 'on' : ''}"${k === activeTab ? ' aria-current="page"' : ''}>${icon(ic, 24)}<span>${esc(label)}</span></a>`).join('');
  const view = ROUTES.find((r) => r[0] === name)[1];
  // container novo a cada render: os ouvintes de evento das views não se acumulam
  const page = document.createElement('div');
  try {
    if (UNDER_MORE.has(name)) page.innerHTML = `<a class="back" href="#/mais">${icon('back', 20)}Mais</a>`;
    const body = document.createElement('div');
    await view.render(body, { sub, q, rerender: render, name });
    page.appendChild(body);
    applyBars(page);
    document.getElementById('tmode').hidden = !S.settings.testMode;
  } catch (e) {
    console.error(e);
    page.innerHTML = `<div class="card"><h2>Algo deu errado</h2><p>${esc(e.message)}</p></div>`;
  }
  if (mine !== seq) return; // outra navegação começou enquanto esta carregava
  const y = window.scrollY;
  root.replaceChildren(page);
  window.scrollTo(0, y);
}
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });

async function boot() {
  try {
    await seedIfEmpty();
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
    await render();
  } catch (e) {
    console.error(e);
    root.innerHTML = `<div class="card"><h2>Não foi possível abrir o banco de dados</h2>
      <p><b>${esc(e?.name || 'Erro')}:</b> ${esc(e?.message || String(e))}</p>
      <p class="small muted">O que costuma resolver:</p>
      <ul class="small muted"><li><b>Abra pelo Safari.</b> Links dentro do WhatsApp, Instagram, Pinterest ou Google abrem num navegador interno que bloqueia o armazenamento.</li><li>Saia da navegação privada.</li><li>Verifique se o Modo de Bloqueio (Lockdown) está desligado para este site.</li><li>Libere espaço no iPhone.</li></ul>
      <button class="primary" id="retry">Tentar de novo</button></div>`;
    document.getElementById('retry')?.addEventListener('click', () => location.reload());
  }
}
boot();
// atualiza a tela quando o app volta ao primeiro plano (ex.: celular desbloqueado) para o relógio/"agora" ficarem corretos
// ao voltar para o app (ex.: celular desbloqueado) o Painel recalcula o "agora"
document.addEventListener('visibilitychange', () => { if (!document.hidden && parseHash().name === 'painel') render(); });

// Cronômetro ao vivo: enquanto há uma entrada aberta (sem saída), mostra o tempo trabalhado hoje correndo
function startTicker() {
  const pill = document.getElementById('live');
  const tick = () => {
    const w = workedFromPunch(S.punches?.get(todayStr()), nowMin());
    const on = !!w.open && !w.error;
    pill.classList.toggle('on', on);
    document.querySelectorAll('[data-timer]').forEach((el) => { el.hidden = !on; });
    if (!on) return;
    const sec = new Date().getSeconds();
    const s = w.worked * 60 + sec;
    document.querySelectorAll('[data-money]').forEach((el) => {
      const rate = Number(el.dataset.rate), exp = Number(el.dataset.exp) * 60, k = (Number(el.dataset.pct) || 100) / 100;
      el.textContent = fmtMoney(Math.round((Math.min(s, exp || s) * rate + Math.max(0, s - (exp || s)) * rate * k) / 3600));
    });
    document.querySelectorAll('[data-live-bar]').forEach((el) => {
      const exp = Number(el.dataset.exp) * 60, p = exp ? Math.min(100, (s / exp) * 100) : 0;
      el.style.width = `${p}%`;
      const t = el.closest('.home-hero')?.querySelector('[data-pct-txt]'); if (t) t.textContent = `${Math.floor(p)}%`;
    });
    document.querySelectorAll('[data-exit]').forEach((el) => {
      if (el.dataset.exit === '') return;
      const rem = Number(el.dataset.exit) * 60 - (nowMin() * 60 + sec);
      el.textContent = rem > 0 ? [Math.floor(rem / 3600), Math.floor(rem / 60) % 60, rem % 60].map((n) => String(n).padStart(2, '0')).join(':') : 'Jornada cumprida';
    });
    const txt = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
    document.querySelectorAll('[data-live]').forEach((el) => { el.textContent = txt; });
  };
  tick();
  setInterval(tick, 1000);
  document.addEventListener("visibilitychange", tick); // ao voltar do segundo plano, acerta na hora
}
startTicker();
