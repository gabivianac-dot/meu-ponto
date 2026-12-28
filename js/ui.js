// Utilitários de interface. Todo texto vindo do usuário passa por esc() antes de entrar em HTML.
import { fmtMoney } from './core/money.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = fmtMoney;
export const signedMoney = (c) => (c > 0 ? '+' : c < 0 ? '−' : '') + fmtMoney(Math.abs(c));
export const cls = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');

let toastTimer;
export function toast(msg, isErr = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `show${isErr ? ' err' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, isErr ? 4500 : 2200);
}

export const stat = (label, value, sub = '', c = '') =>
  `<div class="card stat"><div class="l">${esc(label)}</div><div class="v ${c}">${value}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;

export const subTabs = (base, items, cur) =>
  `<div class="tabs">${items.map(([k, label]) => `<a href="#/${base}/${k}" class="${k === cur ? 'on' : ''}">${esc(label)}</a>`).join('')}</div>`;

/** Barra proporcional; a largura é aplicada depois por applyBars (compatível com a CSP). */
export const barHtml = (value, max) => `<div class="bar"><i data-w="${max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0}"></i></div>`;
export function applyBars(root) { root.querySelectorAll('[data-w]').forEach((el) => { el.style.width = `${el.dataset.w}%`; }); }

export const formData = (form) => Object.fromEntries(new FormData(form).entries());

export function download(filename, data, mime) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Delegação de eventos: on(root,'click','[data-act]', (el, ev) => ...) */
export function on(root, type, selector, fn) {
  root.addEventListener(type, (ev) => {
    const el = ev.target.closest(selector);
    if (el && root.contains(el)) fn(el, ev);
  });
}

export const opt = (value, label, sel) => `<option value="${esc(value)}"${String(value) === String(sel) ? ' selected' : ''}>${esc(label)}</option>`;

/** Seção recolhida (detalhes a um toque). hint = selo pequeno ao lado do título. */
export const fold = (title, body, hint = '', open = false) =>
  `<details class="fold"${open ? ' open' : ''}><summary><span>${title}</span>${hint ? `<small>${hint}</small>` : ''}</summary><div class="body">${body}</div></details>`;
