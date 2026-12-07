const CACHE_NAME = "cloudin-shell-v38";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/assets/css/app.css?v=2.2.10",
  "/assets/js/config.js?v=2.2.10",
  "/assets/js/app.js?v=2.2.10",
  "/assets/icons/cloudin-symbol-192.png?v=2.2.10",
  "/assets/icons/cloudin-symbol-512.png?v=2.2.10",
  "/assets/icons/cloudin-maskable-192.png",
  "/assets/icons/cloudin-maskable-512.png",
  "/assets/robot/affectionate.webp?v=2.2.10",
  "/assets/robot/angry.webp?v=2.2.10",
  "/assets/robot/calm.webp?v=2.2.10",
  "/assets/robot/celebrating.webp?v=2.2.10",
  "/assets/robot/confused.webp?v=2.2.10",
  "/assets/robot/curious.webp?v=2.2.10",
  "/assets/robot/excited.webp?v=2.2.10",
  "/assets/robot/friendly.webp?v=2.2.10",
  "/assets/robot/joyful.webp?v=2.2.10",
  "/assets/robot/love.webp?v=2.2.10",
  "/assets/robot/neutral.webp?v=2.2.10",
  "/assets/robot/sad.webp?v=2.2.10",
  "/assets/robot/sleepy.webp?v=2.2.10",
  "/assets/robot/surprised.webp?v=2.2.10",
  "/assets/robot/thinking.webp?v=2.2.10",
  "/assets/robot/wink.webp?v=2.2.10"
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
