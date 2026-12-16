// 가족달력 오프라인 실행용 서비스 워커. 일정 데이터(구글 서버 통신)는 여기서 다루지 않습니다.
const APP_CACHE = 'family-calendar-app-v2';
const FONT_CACHE = 'family-calendar-font-v1';
const APP_FILES = ['./', './manifest.webmanifest', './apple-touch-icon.png', './icon-192.png', './icon-512.png'];
const PAGE_TIMEOUT_MS = 4000;

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(cache => cache.addAll(APP_FILES.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k.startsWith('family-calendar-') && k !== APP_CACHE && k !== FONT_CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// 화면: 인터넷이 되면 항상 최신 파일, 안 되거나 4초 넘게 느리면 보관본
async function loadPage(event) {
  const cache = await caches.open(APP_CACHE);
  const network = fetch(event.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(async res => {
    if (res.ok && !res.redirected) await cache.put('./', res.clone());
    return res;
  });
  event.waitUntil(network.catch(() => {}));

  const timeout = new Promise(resolve => setTimeout(resolve, PAGE_TIMEOUT_MS, null));
  const fast = await Promise.race([network.catch(() => null), timeout]);
  if (fast && fast.ok) return fast;
  return (await cache.match('./')) || network;
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  const scopePath = new URL(self.registration.scope).pathname;
  const isAppPage = url.origin === self.location.origin &&
    (url.pathname === scopePath || url.pathname === `${scopePath}index.html`);

  if (request.mode === 'navigate') {
    if (isAppPage) event.respondWith(loadPage(event));
  } else if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/pretendard@')) {
    event.respondWith(cacheFirst(request, FONT_CACHE));
  } else if (url.origin === self.location.origin && /\.(png|webmanifest)$/.test(url.pathname) && url.pathname.startsWith(scopePath)) {
    event.respondWith(cacheFirst(request, APP_CACHE));
  }
});
