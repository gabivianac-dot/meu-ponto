import { seedIfEmpty } from './store.js';
import { applyBars, esc } from './ui.js';
import * as painel from './views/painel.js';
import * as ponto from './views/ponto.js';
import * as dinheiro from './views/dinheiro.js';
import * as faculdade from './views/faculdade.js';
import * as integracao from './views/integracao.js';
import * as simulador from './views/simulador.js';
import * as ajustes from './views/ajustes.js';

const ROUTES = [
  ['painel', 'Painel', painel], ['ponto', 'Ponto', ponto], ['dinheiro', 'Dinheiro', dinheiro],
  ['faculdade', 'Faculdade', faculdade], ['integracao', 'Trabalho × Aulas', integracao],
  ['simulador', 'Simulador', simulador], ['ajustes', 'Ajustes', ajustes],
];
const root = document.getElementById('app');
const nav = document.getElementById('nav');

function parseHash() {
  const [path, qs] = (location.hash.slice(2) || 'painel').split('?');
  const [name, sub] = path.split('/');
  return { name: ROUTES.some((r) => r[0] === name) ? name : 'painel', sub: sub || '', q: Object.fromEntries(new URLSearchParams(qs || '')) };
}

let seq = 0;
export async function render() {
  const mine = ++seq;
  const { name, sub, q } = parseHash();
  nav.innerHTML = ROUTES.map(([k, label]) => `<a href="#/${k}" class="${k === name ? 'on' : ''}">${esc(label)}</a>`).join('');
  const view = ROUTES.find((r) => r[0] === name)[2];
  // container novo a cada render: os ouvintes de evento das views não se acumulam
  const page = document.createElement('div');
  try {
    await view.render(page, { sub, q, rerender: render, name });
    applyBars(page);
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
    root.innerHTML = `<div class="card"><h2>Não foi possível abrir o banco de dados</h2><p>${esc(e.message)}</p><p class="muted">Navegação privada pode bloquear o armazenamento local.</p></div>`;
  }
}
boot();
// atualiza a tela quando o app volta ao primeiro plano (ex.: celular desbloqueado) para o relógio/"agora" ficarem corretos
// ao voltar para o app (ex.: celular desbloqueado) o Painel recalcula o "agora"
document.addEventListener('visibilitychange', () => { if (!document.hidden && parseHash().name === 'painel') render(); });
