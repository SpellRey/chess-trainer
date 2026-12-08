/* Офлайн-режим. Код застосунку: спершу мережа (щоб оновлення з'являлися одразу), без мережі — кеш.
   Рушій і шрифти: спершу кеш (вони великі й не змінюються). */
const VERSION = 'ct-v9';
const FILES = ['./', './index.html', './app.js', './engine.js', './pieces.js', './repertoire.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './engine/stockfish-19-lite-single.js', './engine/stockfish-19-lite-single.wasm'];

self.addEventListener('install', e => {
  // cache: 'reload' — беремо свіжі файли з сервера, а не з HTTP-кешу браузера
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;
  const staticAsset = (sameOrigin && url.pathname.includes('/engine/')) || /fonts\.(googleapis|gstatic)\.com$|cdnjs\.cloudflare\.com$/.test(url.hostname);
  if (!sameOrigin && !staticAsset) return; // запити до сервера синхронізації не чіпаємо

  if (staticAsset) {
    e.respondWith(caches.open(VERSION).then(async cache => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    }));
    return;
  }

  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error());
    }
  })());
});
