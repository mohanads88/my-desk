'use strict';
/* يحفظ ملفات المنصة (وليس بياناتك) لتعمل دون اتصال، ويفضّل النسخة الأحدث من الشبكة. */
const NAME = 'khazna-app-v1', FILES = ['./', 'style.css', 'vault.js', 'excel.js', 'app.js', 'icon.svg', 'icon.png', 'manifest.webmanifest', 'fonts/riyal.woff2', ...['400', '600', '700'].flatMap(w => ['arabic', 'latin'].map(s => `fonts/plex-${s}-${w}.woff2`))];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('khazna-app-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(NAME).then(x => x.put(e.request, c))); } return r; }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error())); });
