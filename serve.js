// Servidor estático mínimo para uso local. Uso: node serve.js [porta] [--lan]
// Por padrão só aceita conexões deste computador. --lan libera para o celular na mesma rede Wi-Fi
// (sem HTTPS o iPhone abre o app, mas não instala offline: para isso hospede em HTTPS).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv.find((a) => /^\d+$/.test(a))) || 8080;
const host = process.argv.includes('--lan') ? '0.0.0.0' : '127.0.0.1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PUBLIC = /^(index\.html|sw\.js|manifest\.webmanifest|css\/|js\/|icons\/)/;

http.createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const file = path.resolve(root, rel);
  if (!file.startsWith(root + path.sep) || !PUBLIC.test(rel.replace(/\\/g, '/'))) { res.writeHead(404); return res.end('Não encontrado'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(port, host, () => console.log(`Meu Ponto em http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
