const VERSION = 'v1.1.2';
const PREFIX = 'babushkino-utro:' + self.registration.scope + ':';
const CACHE = PREFIX + VERSION;
const files = [
  'index.html', 'style.css', 'app.js', 'time.js', 'weather.js', 'moon.js', 'manifest.webmanifest',
  'assets/morning.jpg', 'assets/stars.jpg', 'assets/icon-192.png', 'assets/icon-512.png',
  'assets/apple-touch-icon.png', 'vendor/astronomy.min.js',
  'content/config.js', 'content/wishes.js', 'content/horoscopes.js',
  'content/thoughts.js', 'content/storm-comments.js', 'content/daily.js', 'content/special-days.json',
];
const scoped = path => new URL(path, self.registration.scope).href;
const shell = new Set(files.map(scoped));

self.addEventListener('install', event => {
  // При неполной установке остаётся предыдущая рабочая версия.
  event.waitUntil(caches.open(CACHE).then(cache => {
    return cache.addAll(files.map(path => new Request(scoped(path), {cache: 'reload'})));
  }));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const home = request.mode === 'navigate' &&
    (url.pathname === new URL(self.registration.scope).pathname || url.pathname === new URL(scoped('index.html')).pathname) &&
    url.origin === self.location.origin;
  const key = home ? scoped('index.html') : request.url;
  if (!home && !shell.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(key) || fetch(request);
  })());
});
