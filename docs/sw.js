// Offline support. App files: served from cache, refreshed in the background. Data: network first, cached copy when offline.
// Never cached: /api/, /login, /logout, /setup, and anything answered 401 (signed out) or redirected.
const CACHE = "q8radar-v5";
const SHELL = ["./", "index.html", "app.js", "app.css", "i18n.js", "search.js", "shard.js", "chart.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

const keep = (r) => r.ok && !r.redirected && r.type === "basic";
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || /^\/(api\/|login|logout|setup)/.test(u.pathname)) return;
  const nav = e.request.mode === "navigate", data = u.pathname.startsWith("/data/");
  if (nav || data) {
    const key = nav ? "index.html" : u.pathname;
    e.respondWith(fetch(e.request).then((r) => {
      if (keep(r)) { const c = r.clone(); caches.open(CACHE).then((cc) => cc.put(key, c)); }
      return r;  // a 401 or a login redirect goes to the page as is: signed out never shows cached data
    }).catch(async () => {
      const hit = await caches.match(key);
      if (!hit) return Response.error();
      if (nav) return hit;
      const h = new Headers(hit.headers); h.set("x-from-cache", "1");
      return new Response(await hit.blob(), { headers: h });
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (c) => {   // stale-while-revalidate
    const hit = await c.match(e.request);
    const net = fetch(e.request).then((r) => { if (keep(r)) c.put(e.request, r.clone()); return r; }).catch(() => hit || Response.error());
    return hit || net;
  }));
});
