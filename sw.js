// 서비스 워커: 한 번 열면 인터넷이 약해도 열림.
// 고칠 때마다 VER를 올려야 사람들 폰에 새 버전이 반영됩니다. (새 버전을 받으면 화면 위에 '새 버전이 나왔어요' 알림, ui/update.js)
const VER = 'damda-v0.7.1';
const CORE = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'vendor/matter.min.js', 'js/main.js', 'vendor/fonts/gowun-dodum.css', 'vendor/fonts/jua.css', 'icons/icon-192.png', 'brand/damda-symbol.svg', 'brand/damda-dami.svg', 'brand/damda-wordmark.svg', 'brand/damda-wordmark-dark-t.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // 서체 조각·라이브러리: 한 번 받으면 캐시에서
  if (url.pathname.includes('/vendor/')) {
    e.respondWith(caches.open(VER).then(async c => (await c.match(req)) || fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  // 나머지: 캐시를 먼저 보여주고 뒤에서 새로 받아 둠
  e.respondWith(caches.open(VER).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
