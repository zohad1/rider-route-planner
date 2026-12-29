/**
 * Keeps the website on the phone, so that it opens where there is no signal. Roads and deliveries
 * are not here: the page keeps them itself.
 */
const NAME = 'rider-1';
/** The same address is the same file, whoever asks for it. */
const find = (request) => caches.match(request, { ignoreVary: true });

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(NAME).then((cache) => cache.add('/')));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

/** The page says what it has loaded, because the first visit goes past this worker. */
self.addEventListener('message', (event) => {
  const own = event.data.filter((url) => new URL(url).origin === self.location.origin);
  event.waitUntil(
    caches.open(NAME).then(async (cache) => {
      const known = new Set((await cache.keys()).map(({ url }) => url));
      const fresh = own.filter(
        (url) => !known.has(url) && !new URL(url).pathname.startsWith('/api'),
      );
      await Promise.allSettled(fresh.map((url) => cache.add(url)));
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api')) return;
  // Files in /assets have their version in the name, so they never change.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      find(request).then((kept) => kept ?? fetch(request).then((answer) => keep(request, answer))),
    );
    return;
  }
  const key = request.mode === 'navigate' ? '/' : request;
  event.respondWith(
    fetch(request)
      .then((answer) => keep(key, answer))
      .catch(async () => (await find(key)) ?? Response.error()),
  );
});

async function keep(key, answer) {
  if (answer.ok) await (await caches.open(NAME)).put(key, answer.clone());
  return answer;
}
