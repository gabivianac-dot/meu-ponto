// Geometria de gráficos de barras (sem DOM): escala valores para uma área w × h.
/**
 * rows: um array de números por barra (várias séries = barra empilhada).
 * Devolve por barra { x, w, total, segs:[{ h, y }] } com y medido de cima para baixo (0 = topo da área).
 * A maior barra ocupa a altura toda; valores zerados têm altura 0.
 */
export function stackLayout(rows, { w, h, gap = 0.3 }) {
  const sum = (r) => r.reduce((t, v) => t + v, 0);
  const n = rows.length, max = Math.max(0, ...rows.map(sum));
  const slot = w / Math.max(n, 1), bw = slot * (1 - gap);
  return rows.map((r, i) => {
    let acc = 0;
    const segs = r.map((v) => { const sh = max > 0 ? (Math.max(0, v) / max) * h : 0; acc += sh; return { h: sh, y: h - acc }; });
    return { x: i * slot + (slot - bw) / 2, w: bw, total: sum(r), segs };
  });
}
