// Keeps public pages for offline use. Private pages are sent with "no-store" and are never kept.
const ASSETS = 'assets-__VERSION__', PAGES = 'pages', WAIT = 5000;
const CORE = ['/', '/offline', '/quiz', '/careers', '/schools', '/advice'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(ASSETS).then((c) => c.addAll(['app.css', 'app.js', 'icon.svg'].map((f) => '/s/__VERSION__/' + f)))
    .then(() => caches.open(PAGES)).then((c) => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('assets-') && k !== ASSETS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const isPublic = (r) => r.ok && !r.redirected && (r.headers.get('Cache-Control') || '').startsWith('public');

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/s/')) {
    // Any version of a style file is better than none, for pages saved before an update.
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(ASSETS).then((c) => c.put(e.request, copy))); }
      return r;
    }).catch(async () => {
      const name = url.pathname.split('/').pop();
      for (const k of await caches.keys()) if (k.startsWith('assets-')) { const c = await caches.open(k); for (const q of await c.keys()) if (q.url.endsWith('/' + name)) return c.match(q); }
      return Response.error();
    })));
    return;
  }
  if (e.request.mode !== 'navigate') return;
  e.respondWith((async () => {
    const cache = await caches.open(PAGES);
    const saved = await cache.match(e.request);
    const net = fetch(e.request).then((r) => {
      // Quiz answers and searches are not kept: they are personal and would fill the phone.
      if (isPublic(r) && !url.search) { const copy = r.clone(); e.waitUntil(cache.put(e.request, copy)); }
      return r;
    });
    e.waitUntil(net.catch(() => {}));
    try {
      if (!saved) return await net;
      // On a very slow connection, show the saved page instead of a blank screen.
      return await Promise.race([net, new Promise((ok) => setTimeout(() => ok(saved), WAIT))]);
    } catch {
      return saved || (await cache.match(url.pathname)) || (await cache.match('/offline')) || Response.error();
    }
  })());
});
