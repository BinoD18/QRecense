const C = 'gdd-v7', TILES = 'gdd-tiles', SHELL = ['/static/style.css', '/static/app.js', '/static/manifest.json'];
const isTile = u => /tile\.openstreetmap\.org|server\.arcgisonline\.com/.test(u);
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => e.waitUntil(Promise.all([self.clients.claim(),
  caches.keys().then(k => Promise.all(k.filter(x => x !== C && x !== TILES).map(x => caches.delete(x))))])));
async function tile(req) {   // cache d'abord ; téléchargement en mode CORS (évite les réponses « opaques » très lourdes pour le quota)
  const cache = await caches.open(TILES), hit = await cache.match(req.url); if (hit) return hit;
  const r = await fetch(req.url, { mode: 'cors' });
  if (r.ok) { cache.put(req.url, r.clone()); cache.keys().then(async k => { if (k.length > 700) await Promise.all(k.slice(0, k.length - 600).map(x => cache.delete(x))); }); }
  return r;
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (isTile(e.request.url)) return e.respondWith(tile(e.request).catch(() => Response.error()));
  if (/\/(login|logout|api\/)/.test(e.request.url)) return;   // réseau d'abord, cache en secours
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
