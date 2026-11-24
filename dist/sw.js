const CACHE = 'pimbo-local-v2.2';
const FILES = ['./','./index.html','./style.css','./extended.css','./app.mjs','./ui.mjs','./icons.mjs','./finance.mjs','./vendor/xlsx.mjs','./icon.svg','./manifest.webmanifest'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k=>(k.startsWith('catatu-local-')||k.startsWith('pimbo-local-'))&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).catch(async () => (await caches.match(event.request)) || (event.request.mode==='navigate' ? await caches.match('./index.html') : Response.error())));
});
