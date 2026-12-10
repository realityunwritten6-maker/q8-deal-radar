// Tests for the Cloudflare Pages Functions (run: node --test tests/functions.test.js). No dependencies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyAccess, resetCertCache } from "../lib/access.js";
import { cleanWatchlist, cleanPrices, codec } from "../lib/github.js";
import { onRequest as middleware } from "../functions/_middleware.js";
import worker from "../worker/index.js";

const TEAM = "myteam.cloudflareaccess.com", AUD = "aud-tag-123";
const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ALLOWED_EMAIL: "me@example.com" };
const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const other = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", publicKey)), kid: "k1" };
const certsFetch = async () => new Response(JSON.stringify({ keys: [jwk] }));
globalThis.fetch = certsFetch;

async function token(claims = {}, key = privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const h = enc({ alg: "RS256", kid: "k1" }), p = enc({ aud: [AUD], iss: `https://${TEAM}`, email: "me@example.com", exp: now + 600, iat: now, ...claims });
  const sig = Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(h + "." + p))).toString("base64url");
  return `${h}.${p}.${sig}`;
}
const req = (t, init = {}, path = "/api/watchlist") => new Request("https://q8.pages.dev" + path, { ...init, headers: { ...(t ? { "Cf-Access-Jwt-Assertion": t } : {}), ...(init.headers || {}) } });

test("valid Access token accepted", async () => {
  resetCertCache();
  assert.equal((await verifyAccess(req(await token()), env, certsFetch)).email, "me@example.com");
});

test("missing, forged, expired, wrong audience, wrong issuer, wrong email are rejected", async () => {
  for (const t of [null, await token({}, other.privateKey), await token({ exp: 1 }), await token({ aud: ["x"] }), await token({ iss: "https://evil.cloudflareaccess.com" }), await token({ email: "x@y.z" }), "a.b.c"]) {
    assert.equal(await verifyAccess(req(t), env, certsFetch), null);
  }
});

test("missing configuration fails closed", async () => {
  assert.equal(await verifyAccess(req(await token()), {}, certsFetch), null);
});

test("middleware: 401 without token, 403 for cross-site write, passes same-origin JSON write", async () => {
  const next = async () => new Response("ok");
  const ctx = (r) => ({ request: r, env, data: {}, next });
  assert.equal((await middleware(ctx(req(null)))).status, 401);
  const t = await token();
  assert.equal((await middleware(ctx(req(t, { method: "PUT", headers: { Origin: "https://evil.example", "Content-Type": "application/json" } })))).status, 403);
  assert.equal((await middleware(ctx(req(t, { method: "PUT", headers: { Origin: "https://q8.pages.dev", "Content-Type": "text/plain" } })))).status, 403);
  const ok = await middleware(ctx(req(t, { method: "PUT", headers: { Origin: "https://q8.pages.dev", "Content-Type": "application/json" } })));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("Cache-Control"), "no-store");
  for (const p of ["/", "/index.html", "/data/latest.json", "/data/history.json", "/manifest.webmanifest"]) {
    assert.equal((await middleware(ctx(req(null, {}, p)))).status, 401, p);  // static files fail closed too
    assert.equal((await middleware(ctx(req(await token(), {}, p)))).status, 200, p);
  }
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

test("worker: login required everywhere; logged-in requests get files with security headers and reach the API", async () => {
  const ASSETS = { fetch: async (r) => new Response("asset " + new URL(r.url).pathname) };
  const wenv = { ...env, ASSETS, GITHUB_REPO: "o/r", GITHUB_TOKEN: "x" };
  const get = (path, t, init = {}) => worker.fetch(req(t, init, path), wenv);
  for (const p of ["/", "/data/latest.json", "/api/watchlist", "/api/prices"]) assert.equal((await get(p, null)).status, 401, p);
  const t = await token();
  const page = await get("/", t);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("Content-Security-Policy"), /frame-ancestors 'none'/);
  assert.equal(page.headers.get("X-Frame-Options"), "DENY");
  assert.equal(page.headers.get("Cache-Control"), null);
  assert.equal((await get("/data/latest.json", t)).headers.get("Cache-Control"), "no-cache");
  const calls = [];
  globalThis.fetch = async (u, init) => { if (String(u).includes("/certs")) return certsFetch(); calls.push(String(u)); return new Response(JSON.stringify({ sha: "s", content: codec.b64("[]") })); };
  try {
    const api = await get("/api/watchlist", t);
    assert.equal(api.status, 200);
    assert.deepEqual(await api.json(), { sha: "s", watch: [] });
    assert.equal(api.headers.get("Cache-Control"), "no-store");
    assert.equal(calls[0], "https://api.github.com/repos/o/r/contents/config/watchlist.json");
    assert.equal((await get("/api/watchlist", t, { method: "DELETE", headers: { Origin: "https://q8.pages.dev", "Content-Type": "application/json" } })).status, 405);
    assert.equal((await get("/api/nope", t)).status, 404);
  } finally { globalThis.fetch = certsFetch; }
});
