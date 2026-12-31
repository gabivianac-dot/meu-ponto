// Gera os ícones PNG do app (relógio branco sobre degradê azul). Uso: node tools/make-icons.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { crc32 } from '../js/core/xlsx.js';

function png(size) {
  const fg = [255, 255, 255];
  const c = size / 2, R = size * 0.34, ring = size * 0.045;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const segDist = (px, py, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1; const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)); };
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
      const onRing = Math.abs(d - R) < ring;
      const hand = segDist(x + 0.5, y + 0.5, c, c, c, c - R * 0.62) < ring * 0.8 || segDist(x + 0.5, y + 0.5, c, c, c + R * 0.45, c + R * 0.2) < ring * 0.8;
      const t = (x + y) / (2 * size), bg = [Math.round(11 + 36 * t), Math.round(42 + 65 * t), Math.round(107 + 133 * t)];
      const col = onRing || hand ? fg : bg;
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2]; raw[o + 3] = 255;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const s of [180, 192, 512]) fs.writeFileSync(new URL(`../icons/icon-${s}.png`, import.meta.url), png(s));
console.log('ícones gerados');
