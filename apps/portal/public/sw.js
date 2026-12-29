// Guarda solo la carcasa de la aplicación. Nada de /v1 se guarda: son datos privados.
const CACHE = 'one-7';
const SHELL = [
  '/app',
  '/style.css',
  '/app.js',
  '/ui.js',
  '/views.js',
  '/desk.js',
  '/hq.js',
  '/work.js',
  '/studio.js',
  '/ops.js',
  '/media.js',
  '/mesh.js',
  '/search.js',
  '/modules.js',
  '/icons.js',
  '/logo.png',
  '/manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      ),
  );
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const path = /^\/(app|r|s)(\/|$)/.test(url.pathname) ? '/app' : url.pathname;
  if (event.request.method !== 'GET' || url.origin !== location.origin || !SHELL.includes(path))
    return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(path, copy)));
        }
        return response;
      })
      .catch(async () => (await caches.match(path)) ?? Response.error()),
  );
});
