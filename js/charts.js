// Gráfico de barras em SVG inline (sem bibliotecas). Cores e fontes vêm do CSS (classes .chart .b1/.b2/.ch-t/.ch-v).
import { stackLayout } from './core/chart.js';
import { esc } from './ui.js';

/** labels: texto por barra; rows: números por barra (1 ou 2 séries); valueLabels: texto sobre cada barra (opcional). */
export function barChart({ title, labels, rows, valueLabels = [] }) {
  const W = 320, H = 140, top = 18, bottom = 22, pad = 4;
  const L = stackLayout(rows, { w: W - pad * 2, h: H });
  const grid = [0, 1, 2, 3].map((i) => `<line class="grid" x1="${pad}" x2="${W - pad}" y1="${top + (H * i) / 3}" y2="${top + (H * i) / 3}"/>`).join('');
  const bars = L.map((b, i) => {
    const rects = b.segs.map((s, k) => (s.h > 0 ? `<rect class="b${k + 1}" x="${(pad + b.x).toFixed(1)}" y="${(top + s.y).toFixed(1)}" width="${b.w.toFixed(1)}" height="${s.h.toFixed(1)}" rx="3"/>` : '')).join('');
    const topY = top + (H - b.segs.reduce((t, s) => t + s.h, 0));
    const val = valueLabels[i] && b.total > 0 ? `<text class="ch-v" x="${(pad + b.x + b.w / 2).toFixed(1)}" y="${(topY - 4).toFixed(1)}" text-anchor="middle">${esc(valueLabels[i])}</text>` : '';
    return `${rects}${val}<text class="ch-t" x="${(pad + b.x + b.w / 2).toFixed(1)}" y="${top + H + 14}" text-anchor="middle">${esc(labels[i])}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H + top + bottom}" role="img" aria-label="${esc(title)}">${grid}${bars}</svg>`;
}
