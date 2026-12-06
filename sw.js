const CACHE_NAME = "cloudin-shell-v302";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/assets/css/app.css?v=3.0.2",
  "/assets/js/config.js?v=3.0.2",
  "/assets/js/app.js?v=3.0.2",
  "/assets/js/dashboard-chart-v300.js?v=3.0.2",
  "/assets/icons/cloudin-symbol-192.png?v=3.0.2",
  "/assets/icons/cloudin-symbol-512.png?v=3.0.2",
  "/assets/icons/cloudin-maskable-192.png",
  "/assets/icons/cloudin-maskable-512.png"
];
const REQUIRED_APP_SHELL = APP_SHELL.filter(asset => !asset.includes("dashboard-chart-v300.js"));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Only core files are precached. Robot expressions and analytics are cached on demand.
    await cache.addAll(REQUIRED_APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) { const copy = response.clone(); void caches.open(CACHE_NAME).then(cache => cache.put("/", copy)); }
      return response;
    }).catch(() => caches.match("/")));
    return;
  }

  const isCoreAsset = APP_SHELL.some(asset => new URL(asset, self.location.origin).pathname === url.pathname);
  const isRuntimeAsset = url.pathname.startsWith("/assets/robot/") || url.pathname === "/assets/js/dashboard-chart-v300.js";
  if (isCoreAsset || isRuntimeAsset) {
    event.respondWith(caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response.ok) { const copy = response.clone(); void caches.open(CACHE_NAME).then(cache => cache.put(request, copy)); }
        return response;
      });
    }));
  }
});
