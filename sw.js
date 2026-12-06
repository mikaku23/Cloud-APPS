const CACHE_NAME = "cloudin-shell-v301";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/assets/css/app.css?v=3.0.1",
  "/assets/js/config.js?v=3.0.1",
  "/assets/js/app.js?v=3.0.1",
  "/assets/js/dashboard-chart-v300.js?v=3.0.1",
  "/assets/icons/cloudin-symbol-192.png?v=3.0.1",
  "/assets/icons/cloudin-symbol-512.png?v=3.0.1",
  "/assets/icons/cloudin-maskable-192.png",
  "/assets/icons/cloudin-maskable-512.png",
  "/assets/robot/affectionate.webp?v=3.0.1",
  "/assets/robot/angry.webp?v=3.0.1",
  "/assets/robot/calm.webp?v=3.0.1",
  "/assets/robot/celebrating.webp?v=3.0.1",
  "/assets/robot/confused.webp?v=3.0.1",
  "/assets/robot/curious.webp?v=3.0.1",
  "/assets/robot/excited.webp?v=3.0.1",
  "/assets/robot/friendly.webp?v=3.0.1",
  "/assets/robot/joyful.webp?v=3.0.1",
  "/assets/robot/love.webp?v=3.0.1",
  "/assets/robot/neutral.webp?v=3.0.1",
  "/assets/robot/sad.webp?v=3.0.1",
  "/assets/robot/sleepy.webp?v=3.0.1",
  "/assets/robot/surprised.webp?v=3.0.1",
  "/assets/robot/thinking.webp?v=3.0.1",
  "/assets/robot/wink.webp?v=3.0.1"
];
// Analytics is optional: a missing/stale chart asset must not prevent the new
// worker from installing, otherwise an older worker can keep serving a broken app.js.
const OPTIONAL_SHELL_ASSETS = new Set([
  "/assets/js/dashboard-chart-v300.js?v=3.0.1"
]);
const REQUIRED_APP_SHELL = APP_SHELL.filter((asset) => !OPTIONAL_SHELL_ASSETS.has(asset));
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(REQUIRED_APP_SHELL);
    await Promise.all([...OPTIONAL_SHELL_ASSETS].map(async (asset) => {
      try {
        await cache.add(asset);
      } catch (error) {
        // app.js dynamically imports this module and handles a missing asset.
        // Keep core login/navigation available even if analytics cannot be cached.
        console.warn("Optional Cloud-in shell asset unavailable:", asset, error);
      }
    }));
    await self.skipWaiting();
  })());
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
