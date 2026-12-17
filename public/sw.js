/*
 * Web uygulamasının (hesabimmuhasebe.com/app) bilgisayara "uygulama olarak yüklenebilmesi" için hizmet çalışanı.
 * Hiçbir şeyi önbelleğe almaz: her istek doğrudan ağa gider, böylece güncellemeler hemen görünür.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request));
});
