// App-Shell offline verfügbar machen. Scryfall-Daten kommen immer frisch aus dem Netz.
const CACHE = "schmiede-v14";
const SHELL = ["./", "index.html", "style.css?v=14", "app.js?v=14", "rules.js?v=14", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== "GET" || url.pathname.endsWith("version.json")) return;
  // Netz zuerst, damit Updates sofort ankommen; Cache als Rückfall.
  e.respondWith(
    // no-cache: immer beim Server nachfragen (ETag), damit Updates sofort ankommen
    fetch(e.request.url, { cache: "no-cache" }).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
  );
});
