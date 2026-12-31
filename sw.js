// Service worker: funciona offline com cache dos arquivos do app. Não há requisições de dados do usuário.
const CACHE = 'meu-ponto-v23';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './js/app.js', './js/ui.js', './js/icons.js', './js/fx.js', './js/notify.js', './js/charts.js', './js/core/chart.js', './js/views/graficos.js', './js/db.js', './js/store.js',
  './js/core/time.js', './js/core/money.js', './js/core/day.js', './js/core/period.js', './js/core/academic.js',
  './js/core/planner.js', './js/core/simulator.js', './js/core/xlsx.js',
  './js/views/painel.js', './js/views/ponto.js', './js/views/dinheiro.js', './js/views/faculdade.js',
  './js/views/integracao.js', './js/views/simulador.js', './js/views/ajustes.js', './js/views/mais.js', './js/views/tutorial.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-180.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('./'))));
});
// Rede primeiro (pega atualizações), cache como reserva offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request).then((m) => m || caches.match('./index.html'))),
  );
});
