// Service Worker: Offline-Cache für die App-Dateien + Push-Benachrichtigungen.
// Bei Änderungen an App-Dateien VERSION erhöhen, damit Geräte das Update laden.
const VERSION = 'v4';
const STATIC_CACHE = `life-os-static-${VERSION}`;
const RUNTIME_CACHE = `life-os-runtime-${VERSION}`;

const STATIC_FILES = [
  './',
  './index.html',
  './css/main.css',
  './js/app.js',
  './js/config.js',
  './js/editor.js',
  './js/icons.js',
  './js/push.js',
  './js/router.js',
  './js/store.js',
  './js/ui.js',
  './js/utils.js',
  './js/views/daily.js',
  './js/views/goals.js',
  './js/views/learnings.js',
  './js/views/reviews.js',
  './js/views/secret.js',
  './js/views/settings.js',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(cache => cache.addAll(STATIC_FILES)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names
        .filter(name => name.startsWith('life-os-') && name !== STATIC_CACHE && name !== RUNTIME_CACHE)
        .map(name => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Firebase-/Google-APIs nie cachen (Firestore hat einen eigenen Offline-Cache).
  if (/googleapis\.com$|firebaseio\.com$/.test(url.hostname) && !url.hostname.startsWith('fonts.')) return;

  if (url.origin === self.location.origin) {
    // Stale-while-revalidate: schnell aus dem Cache, im Hintergrund aktualisieren.
    event.respondWith(caches.open(STATIC_CACHE).then(async cache => {
      const cached = await cache.match(request, { ignoreSearch: true });
      const network = fetch(request).then(response => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      }).catch(() => null);
      return cached || (await network) || cache.match('./index.html');
    }));
    return;
  }

  // Externe Libraries (Firebase SDK, Fonts): Cache zuerst, sie sind versioniert.
  if (url.hostname === 'www.gstatic.com' || url.hostname.startsWith('fonts.')) {
    event.respondWith(caches.open(RUNTIME_CACHE).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
      return response;
    }));
  }
});

self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = { body: event.data && event.data.text() };
  }
  const title = payload.title || 'Life OS';
  event.waitUntil(self.registration.showNotification(title, {
    body: payload.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: payload.tag || 'life-os',
    data: { url: payload.url || './' }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target).catch(() => {});
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
