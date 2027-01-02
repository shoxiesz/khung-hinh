"use strict";
// Giữ khung trang để mở được khi mất mạng. Bài và ảnh do web.js tự lưu.
const SHELL = "khung-hinh-trang";
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(["./", "web.js", "app.js", "style.css", "fonts.css", "icon.png", "fonts/serif-1.woff2", "fonts/serif-2.woff2", "fonts/serif-3.woff2"])));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/d/")) return;
  e.respondWith((async () => {
    const c = await caches.open(SHELL), old = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, { cache: "no-cache" }).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!old) return net;
    e.waitUntil(net.catch(() => {}));
    // Mạng chậm quá 2 giây thì dùng bản đã lưu.
    return Promise.race([net.catch(() => old), new Promise((ok) => setTimeout(() => ok(old), 2000))]);
  })());
});
