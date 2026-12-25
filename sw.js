// Offline cache. Raise the version whenever you change a file.
const V = 'ringside-1';
const FILES = ['./', 'index.html', 'app.css', 'rig.js', 'data.js', 'app.js', 'manifest.json', 'fonts/bc500.woff2', 'fonts/bc600.woff2', 'fonts/bc700.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ringside-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
