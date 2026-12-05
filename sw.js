const CACHE_NAME = "cloudin-shell-v22";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/assets/css/app.css?v=1.9.9",
  "/assets/js/config.js?v=1.9.9",
  "/assets/js/app.js?v=1.9.9",
  "/assets/icons/cloudin-favicon-192.png",
  "/assets/icons/cloudin-192.png",
  "/assets/icons/cloudin-512.png",
  "/assets/icons/cloudin-maskable-192.png",
  "/assets/icons/cloudin-maskable-512.png"
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put("/", copy));
      return response;
    }).catch(() => caches.match("/")));
    return;
  }
  const isShellAsset = APP_SHELL.some((asset) => new URL(asset, self.location.origin).pathname === url.pathname);
  if (isShellAsset) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      return response;
    })));
  }
});
