const CACHE = 'album-root-v61';
const CORE = ['./', './index.html', './style.css?v=60', './libs.js?v=60', './app.js?v=60', './app2.js?v=60',
  './manifest.webmanifest?v=60', '/our-album-hs/icons/icon-180.png', '/our-album-hs/icons/icon-192.png', '/our-album-hs/icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.indexOf('album-root-') === 0 && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const DOC = /^\/(index\.html)?$/;
const ASSET = /^\/(style\.css|libs\.js|app\.js|app2\.js|sw\.js|manifest\.webmanifest)$/;
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.indexOf('/version.json') >= 0) return;   /* always live, never cached */
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  /* this worker lives at the root of the account, so it must ignore the other apps */
  if (!DOC.test(u.pathname) && !ASSET.test(u.pathname)) return;
  e.respondWith(
    fetch(e.request).then(res => {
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
