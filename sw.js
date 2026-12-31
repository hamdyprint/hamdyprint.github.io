const CACHE = 'album-root-v91';
const CORE = ['./', './index.html', './style.css?v=90', './libs.js?v=60', './app.js?v=90', './app2.js?v=90', './gal.js?v=82', './memories.js?v=76', './select.js?v=76', './caption.js?v=84', './dup.js?v=90', './viewclean.js?v=90',
  './manifest.webmanifest?v=60', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.indexOf('/version.json') >= 0) return;   /* always live, never cached */
  /* same-origin files are revalidated, not trusted from the browser cache:
     a new build shows up on the next open, and nothing has to reload itself */
  let opts;
  try { if (new URL(e.request.url).origin === location.origin) opts = { cache: 'no-cache' }; } catch (err) {}
  e.respondWith(
    fetch(e.request, opts).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request).then(hit => {
        if (hit) return hit;
        if (e.request.mode === 'navigate') return caches.match('./index.html');
        return new Response('', { status: 504, statusText: 'offline' });
      }))
  );
});
