// Tests for the Worker's login, session guard and API functions (run: node --test tests/functions.test.js). No dependencies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanWatchlist, cleanPrices, codec } from "../lib/github.js";
import { onRequest as middleware } from "../functions/_middleware.js";
import { checkPassword, configured, LIMITS, LoginGuard, makeHash, makeSession, validSession, COOKIE } from "../lib/auth.js";
import worker from "../worker/index.js";
import { cleanPrefs, Prefs } from "../functions/api/prefs.js";

const PASSWORD = "correct horse battery staple";
const HASH = await makeHash(PASSWORD);
const env = { AUTH_PASSWORD_HASH: HASH, SESSION_SECRET: "s".repeat(40) };
const ORIGIN = "https://q8.example.workers.dev";
const req = (cookie, init = {}, path = "/api/watchlist") => new Request(ORIGIN + path, { ...init, headers: { ...(cookie ? { Cookie: `${COOKIE}=${cookie}` } : {}), ...(init.headers || {}) } });

// In-memory stand-in for the Durable Object binding.
function guardBinding() {
  const store = new Map(), obj = new LoginGuard({ storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k) } });
  return { idFromName: () => "id", get: () => ({ fetch: (url, init) => obj.fetch(new Request(url, init)) }) };
}
const ASSETS = { fetch: async (r) => new Response("asset " + new URL(r.url).pathname) };
function prefsBinding() {
  const store = new Map(), obj = new Prefs({ storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, v) } });
  return { idFromName: () => "id", get: () => ({ fetch: (url, init) => obj.fetch(new Request(url, init)) }) };
}
const wenv = () => ({ ...env, ASSETS, LOGIN_GUARD: guardBinding(), PREFS: prefsBinding(), GITHUB_REPO: "o/r", GITHUB_TOKEN: "x" });
const loginReq = (password, ip = "1.1.1.1", origin = ORIGIN) => new Request(ORIGIN + "/login", { method: "POST", body: new URLSearchParams({ password }), headers: { Origin: origin, "Content-Type": "application/x-www-form-urlencoded", "CF-Connecting-IP": ip } });

test("password hash and session signing", async () => {
  assert.ok(configured(env));
  assert.equal(await checkPassword(PASSWORD, env), true);
  for (const bad of ["", "correct horse battery stapl", null, undefined, "x".repeat(2000)]) assert.equal(await checkPassword(bad, env), false);
  const s = await makeSession(env);
  assert.equal(await validSession(req(s), env), true);
  assert.equal(await validSession(req(s.slice(0, -2) + "AA"), env), false);                        // forged signature
  assert.equal(await validSession(req(s), { ...env, SESSION_SECRET: "t".repeat(40) }), false);       // rotated secret
  assert.equal(await validSession(req(s), { ...env, AUTH_PASSWORD_HASH: await makeHash("another long password") }), false); // password changed
  assert.equal(await validSession(req(s), env, Date.now() + 31 * 86400e3), false);                  // expired after 30 days
  assert.equal(await validSession(req(await makeSession(env, 0)), env), false);
});

test("misconfiguration fails closed", async () => {
  for (const bad of [{}, { AUTH_PASSWORD_HASH: HASH }, { SESSION_SECRET: "s".repeat(40) }, { ...env, SESSION_SECRET: "short" },
    { ...env, AUTH_PASSWORD_HASH: "plaintext-password" }, { ...env, AUTH_PASSWORD_HASH: HASH.replace("100000", "1000") }]) {
    assert.equal(configured(bad), false);
    const e = { ...wenv(), ...bad, ...(bad.AUTH_PASSWORD_HASH ? {} : { AUTH_PASSWORD_HASH: undefined }), ...(bad.SESSION_SECRET ? {} : { SESSION_SECRET: undefined }) };
    for (const p of ["/", "/data/latest.json", "/api/watchlist"]) assert.equal((await worker.fetch(req(null, {}, p), e)).status, 503, p);
    assert.equal((await worker.fetch(loginReq(PASSWORD), e)).status, 503);
  }
  const noGuard = { ...wenv(), LOGIN_GUARD: undefined };
  assert.equal((await worker.fetch(loginReq(PASSWORD), noGuard)).status, 429); // no limiter: no login
});

test("every protected route refuses requests without a valid session", async () => {
  const e = wenv(), forged = (await makeSession(env)).slice(0, -2) + "AA";
  const paths = ["/", "/index.html", "/data/latest.json", "/data/history.json", "/manifest.webmanifest", "/sw.js", "/receipt.js",
    "/vendor/tesseract/worker.min.js", "/vendor/tesseract/eng.traineddata.gz", "/icons/icon-192.png", "/_headers", "/nope",
    "/api/watchlist", "/api/prices", "/api/run", "/api/prefs", "/api/nope", "/data/catalog.json", "/data/changes.json", "/data/h/00.json",
    "/app.js", "/app.css", "/search.js"];
  for (const p of paths) for (const cookie of [null, forged, "garbage"]) {
    for (const method of ["GET", "HEAD", "POST", "PUT", "DELETE"]) {
      const r = await worker.fetch(req(cookie, { method, headers: { Origin: ORIGIN, "Content-Type": "application/json" } }, p), e);
      assert.ok([401, 403].includes(r.status), `${method} ${p} ${cookie} -> ${r.status}`);
    }
    const nav = await worker.fetch(req(cookie, { headers: { "Sec-Fetch-Mode": "navigate" } }, p), e);
    assert.equal(nav.status, 302, p);
    assert.equal(nav.headers.get("Location"), "/login");
  }
});

test("login: wrong password, cross-site post, rate limit, then a working session", async () => {
  const e = wenv();
  assert.equal((await worker.fetch(new Request(ORIGIN + "/login"), e)).status, 200);
  assert.equal((await worker.fetch(loginReq(PASSWORD, "9.9.9.9", "https://evil.example"), e)).status, 403);
  for (let i = 0; i < LIMITS.perIp; i++) assert.equal((await worker.fetch(loginReq("wrong password", "2.2.2.2"), e)).status, 401);
  const locked = await worker.fetch(loginReq(PASSWORD, "2.2.2.2"), e);                // even the right password is refused while locked
  assert.equal(locked.status, 429);
  assert.ok(+locked.headers.get("Retry-After") > 0);
  const ok = await worker.fetch(loginReq(PASSWORD, "3.3.3.3"), e);                   // other IPs are not affected
  assert.equal(ok.status, 303);
  const cookie = ok.headers.get("Set-Cookie");
  assert.match(cookie, new RegExp(`^${COOKIE}=v1\\.`));
  for (const flag of ["Secure", "HttpOnly", "SameSite=Lax", "Path=/"]) assert.ok(cookie.includes(flag), flag);
  const value = cookie.split(";")[0].split("=")[1];
  const page = await worker.fetch(req(value, {}, "/"), e);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("Content-Security-Policy"), /frame-ancestors 'none'/);
  assert.equal(page.headers.get("X-Frame-Options"), "DENY");
  assert.equal((await worker.fetch(req(value, {}, "/data/latest.json"), e)).headers.get("Cache-Control"), "private, no-cache");
  const out = await worker.fetch(new Request(ORIGIN + "/logout", { method: "POST", headers: { Origin: ORIGIN, Cookie: `${COOKIE}=${value}` } }), e);
  assert.equal(out.status, 303);
  assert.match(out.headers.get("Set-Cookie"), /Max-Age=0/);
  assert.equal((await worker.fetch(new Request(ORIGIN + "/logout", { method: "POST", headers: { Origin: "https://evil.example" } }), e)).status, 405);
});

test("global limit stops distributed guessing", async () => {
  const e = wenv();
  for (let i = 0; i < LIMITS.global; i++) await worker.fetch(loginReq("wrong password", `10.0.${i}.1`), e);
  assert.equal((await worker.fetch(loginReq(PASSWORD, "4.4.4.4"), e)).status, 429);
});

test("signed in: API reaches GitHub, cross-site writes refused", async () => {
  const e = wenv(), s = await makeSession(env), calls = [], real = globalThis.fetch;
  globalThis.fetch = async (u) => { calls.push(String(u)); return new Response(JSON.stringify({ sha: "s", content: codec.b64("[]") })); };
  try {
    const api = await worker.fetch(req(s), e);
    assert.equal(api.status, 200);
    assert.deepEqual(await api.json(), { sha: "s", watch: [] });
    assert.equal(api.headers.get("Cache-Control"), "no-store");
    assert.equal(calls[0], "https://api.github.com/repos/o/r/contents/config/watchlist.json");
    assert.equal((await worker.fetch(req(s, { method: "PUT", headers: { Origin: "https://evil.example", "Content-Type": "application/json" } }), e)).status, 403);
    assert.equal((await worker.fetch(req(s, { method: "PUT", headers: { Origin: ORIGIN, "Content-Type": "text/plain" } }), e)).status, 403);
    assert.equal((await worker.fetch(req(s, { method: "DELETE", headers: { Origin: ORIGIN, "Content-Type": "application/json" } }), e)).status, 405);
    assert.equal((await worker.fetch(req(s, {}, "/api/nope"), e)).status, 404);
  } finally { globalThis.fetch = real; }
});

test("setup page computes the hash in the browser and never posts the password", async () => {
  const r = await worker.fetch(new Request(ORIGIN + "/setup"), wenv());
  const html = await r.text();
  assert.equal(r.status, 200);
  assert.ok(!/<form[^>]*action=/.test(html) && !/fetch\(/.test(html), "setup page must not send anything");
  assert.match(r.headers.get("Content-Security-Policy"), /script-src 'nonce-/);
});

test("watchlist validation", () => {
  assert.deepEqual(cleanWatchlist([{ query: " whey ", target: "12.5", junk: "x" }]), [{ query: "whey", target: 12.5 }]);
  assert.throws(() => cleanWatchlist([{ url: "javascript:alert(1)" }]));
  assert.throws(() => cleanWatchlist([{ target: 5 }]));
  assert.throws(() => cleanWatchlist({}));
});

test("manual price validation", () => {
  assert.deepEqual(cleanPrices([{ name: " Red Bull 250ml ", store: "Co-op", price: "0.5104", was: "0.4", date: "2026-12-09", junk: 1 }], "2026-12-10"),
    [{ name: "Red Bull 250ml", store: "Co-op", price: 0.51, date: "2026-12-09", source: "manual" }]);
  assert.equal(cleanPrices([{ name: "Eggs", store: "Sultan", price: 1.35, was: 1.6, date: "2026-12-10", source: "receipt" }], "2026-12-10")[0].was, 1.6);
  for (const bad of [{ store: "x", price: 1, date: "2026-12-01" }, { name: "x", store: "x", price: 0, date: "2026-12-01" },
                     { name: "x", store: "x", price: 1, date: "2027-01-01" }, { name: "x", store: "x", price: 1, date: "12/01/2026" },
                     { name: "<b>".repeat(50), store: "x", price: 1, date: "2026-12-01" }]) {
    assert.throws(() => cleanPrices([bad], "2026-12-10"));
  }
  assert.throws(() => cleanPrices({}));
});

test("base64 codec round-trips large Arabic text", () => {
  const s = "حليب ".repeat(40000);
  assert.equal(codec.unb64(codec.b64(s)), s);
});


test("prefs sync: validated, newest wins, signed-in only", async () => {
  const e = wenv(), s = await makeSession(env);
  const put = (body) => worker.fetch(req(s, { method: "PUT", body: typeof body === "string" ? body : JSON.stringify(body), headers: { Origin: ORIGIN, "Content-Type": "application/json" } }, "/api/prefs"), e);
  assert.deepEqual(await (await worker.fetch(req(s, {}, "/api/prefs"), e)).json(), { saved: [], favR: [], favK: [], viewed: [], updated: 0 });
  assert.equal((await put({ saved: ["xcite:1", "xcite:1"], favR: ["blink"], theme: "dark", lang: "ar", updated: 5, extra: "dropped" })).status, 200);
  let got = await (await worker.fetch(req(s, {}, "/api/prefs"), e)).json();
  assert.deepEqual(got, { saved: ["xcite:1"], favR: ["blink"], favK: [], viewed: [], updated: 5, theme: "dark", lang: "ar" });
  await put({ saved: [], updated: 3 });  // older state from another device: ignored
  assert.deepEqual((await (await worker.fetch(req(s, {}, "/api/prefs"), e)).json()).saved, ["xcite:1"]);
  for (const bad of ["{", "[]", { saved: "x" }, { saved: [1] }, { saved: Array(501).fill("a") }, { favR: ["x".repeat(41)] }])
    assert.equal((await put(bad)).status, 400, JSON.stringify(bad).slice(0, 40));
  assert.equal((await put("x".repeat(70000))).status, 413);
  assert.equal((await worker.fetch(req(s, { method: "PUT", body: "{}", headers: { Origin: "https://evil.example", "Content-Type": "application/json" } }, "/api/prefs"), e)).status, 403);
  assert.equal((await worker.fetch(req(s, {}, "/api/prefs"), { ...e, PREFS: undefined })).status, 404);
  assert.throws(() => cleanPrefs(null));
});
