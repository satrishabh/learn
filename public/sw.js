// Caches the app shell and hashed build assets so the Learn site opens offline.
// Live data under /api/ is never cached, so readers always see current progress.
// Paths are relative to the worker's scope, so it works on a custom domain ("/") and on a sub-path ("/learn/").
const CACHE = "sarvaikam-learn-v2";
const BASE = new URL(self.registration.scope).pathname;
const SHELL = [
  "offline.html",
  "logo-mark.png",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
].map((path) => BASE + path);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Content data (data/*.json) changes with each deployment, so it always comes from the network, like /api/.
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith(BASE + "data/")) return;

  // Pages always try the network first, so a new deployment is picked up immediately.
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(BASE + "offline.html")));
    return;
  }

  // Hashed build assets and the shell are safe to serve from cache.
  if (url.pathname.startsWith(BASE + "assets/") || SHELL.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
            return response;
          }),
      ),
    );
  }
});
