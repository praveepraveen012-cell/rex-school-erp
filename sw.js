// Grexio School Management - PWA Service Worker v3.6.0
const CACHE_NAME = 'grexotix-school-v3.6.0';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './assets/logo.png',
  './assets/grexotix_logo.png',
  './assets/grexotix_emblem.png',
  './assets/app_icon_512.png',
  './css/design-system.css?v=3.6.0',
  './css/layout.css?v=3.6.0',
  './css/components.css?v=3.6.0',
  './css/modules.css?v=3.6.0',
  './css/home-webapp.css?v=3.6.0',
  './css/mobile-app.css?v=3.6.0',
  './css/print.css?v=3.6.0',
  './js/data.js?v=3.6.0',
  './js/api.js?v=3.6.0',
  './js/auth-ui.js?v=3.6.0',
  './js/platform.js?v=3.6.0',
  './js/transport.js?v=3.6.0',
  './js/home.js?v=3.6.0',
  './js/dashboard.js?v=3.6.0',
  './js/students.js?v=3.6.0',
  './js/teachers.js?v=3.6.0',
  './js/attendance.js?v=3.6.0',
  './js/fees.js?v=3.6.0',
  './js/exams.js?v=3.6.0',
  './js/timetable.js?v=3.6.0',
  './js/communication.js?v=3.6.0',
  './js/app.js?v=3.6.0'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(ASSETS_TO_CACHE).catch(err => console.log('SW cache populate warning:', err));
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => {
          console.log('Purging legacy service worker cache:', k);
          return caches.delete(k);
        })
      );
    })
  );
  self.clients.claim();
});

// Network-first strategy for live updates, completely bypassing API & Downloads
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = event.request.url;

  // Never cache or intercept API endpoints or binary downloads
  if (url.includes('/api/') || url.includes('/download/') || url.endsWith('.apk')) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then(networkResponse => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request).then(cachedResponse => {
          if (cachedResponse) return cachedResponse;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html') || caches.match('./');
          }
        });
      })
  );
});
