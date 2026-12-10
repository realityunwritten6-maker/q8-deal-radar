// App shell cached; data network-first with cache fallback; /api/ never cached.
const CACHE = "q8radar-v4";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || /^\/(api\/|login|logout|setup)/.test(u.pathname)) return;
  const isData = u.pathname.endsWith("/data/latest.json");
  if (e.request.mode === "navigate" || isData) {
    e.respondWith(fetch(e.request).then(r => {
      // Login redirects are opaque/redirected: never cache them.
      if (r.status === 401) return r; // signed out: show the login, never cached data
      if (r.ok && !r.redirected && (isData || u.pathname === "/" || u.pathname === "/index.html")) { const c = r.clone(); caches.open(CACHE).then(cc => cc.put(isData ? "data/latest.json" : "index.html", c)); return r; }
      if (!isData) return r; // e.g. login redirect: let the browser follow it
      throw new Error("bad");
    }).catch(async () => {
      const hit = await caches.match(isData ? "data/latest.json" : "index.html");
      if (!hit) return Response.error();
      if (!isData) return hit;
      const h = new Headers(hit.headers); h.set("x-from-cache", "1");
      return new Response(await hit.blob(), {headers: h});
    }));
    return;
  }
  e.respondWith(caches.match(e.request).then(h => h || fetch(e.request)));
});
