// Animações de feedback ao bater o ponto: selo de confirmação e confete na jornada completa.
// Sem dependências; respeita "reduzir movimento" e some sozinho (não pesa no iPhone).
import { icon } from './icons.js';

const MSG = {
  in: ['Entrada registrada', 'Bom trabalho!'],
  pause: ['Pausa registrada', 'Descanse um pouco.'],
  lunchOut: ['Saída para o almoço', 'Bom apetite!'],
  lunchIn: ['Retorno registrado', 'Vamos para a segunda parte.'],
  out: ['Saída registrada', 'Até amanhã!'],
  done: ['Jornada completa!', 'Parabéns, você cumpriu o dia.'],
};
const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function banner(kind, time) {
  document.querySelectorAll('.fx-banner').forEach((e) => e.remove());
  const [t, s] = MSG[kind];
  const el = document.createElement('div');
  el.className = `fx-banner${kind === 'done' ? ' done' : ''}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="fx-badge">${icon(kind === 'done' ? 'trend' : 'clock', 26)}</span><div><b>${t}</b><small>${time ? `${time} · ` : ''}${s}</small></div>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), kind === 'done' ? 4200 : 2600);
}

function confetti() {
  const cv = document.createElement('canvas');
  cv.className = 'fx-canvas';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = (cv.width = innerWidth * dpr), H = (cv.height = innerHeight * dpr);
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  const cols = ['#1d4ed8', '#3b82f6', '#60a5fa', '#bfdbfe', '#ffffff', '#fbbf24', '#38bdf8'];
  const bits = [];
  for (let i = 0; i < 120; i++) bits.push({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35, vx: (Math.random() - .5) * 14 * dpr, vy: (-Math.random() * 15 - 4) * dpr, s: (4 + Math.random() * 6) * dpr, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[i % cols.length], life: 1 });
  // dois "fogos": explosões radiais
  for (const [fx, fy] of [[.25, .28], [.75, .22]]) for (let i = 0; i < 38; i++) { const a = (i / 38) * Math.PI * 2, v = (3 + Math.random() * 4) * dpr; bits.push({ x: W * fx, y: H * fy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: 3 * dpr, r: 0, vr: 0, c: cols[(i + 2) % cols.length], life: 1, spark: true }); }
  const t0 = performance.now();
  let raf;
  const step = (now) => {
    const k = (now - t0) / 3400;
    g.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.vy += (b.spark ? .12 : .35) * dpr; b.vx *= .992; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      g.globalAlpha = Math.max(0, 1 - k * (b.spark ? 1.4 : 1));
      g.fillStyle = b.c;
      if (b.spark) { g.beginPath(); g.arc(b.x, b.y, b.s, 0, 7); g.fill(); } else { g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore(); }
    }
    if (k < 1) raf = requestAnimationFrame(step); else { cancelAnimationFrame(raf); cv.remove(); }
  };
  raf = requestAnimationFrame(step);
}

/** field: 'in' | 'lunchOut' | 'lunchIn' | 'out'; complete = saída que fechou a jornada prevista. */
export function celebrate(field, { complete = false, time = '' } = {}) {
  const kind = complete ? 'done' : field;
  if (!MSG[kind]) return;
  banner(kind, time);
  if (complete && !reduce()) confetti();
}
