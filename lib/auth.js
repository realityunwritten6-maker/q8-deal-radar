// Single-user password login for the Cloudflare Worker (replaces Cloudflare Access; no paid plan needed).
// Worker secrets (encrypted by Cloudflare, never in the repo or the page):
//   AUTH_PASSWORD_HASH  pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>, made on /setup in your own browser
//   SESSION_SECRET      at least 32 random characters, signs the session cookie
// Missing or malformed secrets: every protected route fails closed (503), only /login and /setup answer.

export const COOKIE = "__Host-q8_session";
export const SESSION_DAYS = 30;
export const MAX_ITERATIONS = 100000; // Workers' PBKDF2 limit
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64u = (buf) => b64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => unb64(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));

export function parseHash(h) {
  const m = /^pbkdf2-sha256\$(\d+)\$([A-Za-z0-9+/=]{16,})\$([A-Za-z0-9+/=]{40,})$/.exec(h || "");
  if (!m || +m[1] < 50000 || +m[1] > MAX_ITERATIONS) return null;
  try { return { iterations: +m[1], salt: unb64(m[2]), hash: unb64(m[3]) }; } catch { return null; }
}

/** Fail closed: true only when both secrets exist and are well-formed. */
export function configured(env) {
  return !!(parseHash(env.AUTH_PASSWORD_HASH) && typeof env.SESSION_SECRET === "string" && env.SESSION_SECRET.length >= 32);
}

export async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}

export async function makeHash(password, iterations = MAX_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${iterations}$${b64(salt)}$${b64(await pbkdf2(password, salt, iterations))}`;
}

function sameBytes(a, b) { // constant time for equal lengths
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export async function checkPassword(password, env) {
  const p = parseHash(env.AUTH_PASSWORD_HASH);
  if (!p || typeof password !== "string" || !password || password.length > 1024) return false;
  return sameBytes(await pbkdf2(password, p.salt, p.iterations), p.hash);
}

const hmacKey = (env, use) => crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, [use]);
// The signature also covers the password hash, so changing the password logs every device out.
const payload = (env, exp) => enc.encode(`v1.${exp}.${env.AUTH_PASSWORD_HASH}`);

export async function makeSession(env, now = Date.now()) {
  const exp = Math.floor(now / 1000) + SESSION_DAYS * 86400;
  return `v1.${exp}.${b64u(await crypto.subtle.sign("HMAC", await hmacKey(env, "sign"), payload(env, exp)))}`;
}

export async function validSession(request, env, now = Date.now()) {
  if (!configured(env)) return false;
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=v1\\.(\\d{1,12})\\.([A-Za-z0-9_-]{43})(?:;|$)`).exec(request.headers.get("Cookie") || "");
  if (!m || +m[1] <= now / 1000) return false;
  try { return await crypto.subtle.verify("HMAC", await hmacKey(env, "verify"), unb64u(m[2]), payload(env, m[1])); } catch { return false; }
}

export const sessionCookie = (value) => `${COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
export const clearCookie = () => `${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`;

// ---------- brute-force protection: one Durable Object (SQLite-backed, Workers Free plan) counts failures ----------
export const LIMITS = { perIp: 5, ipWindow: 15 * 60e3, global: 20, globalWindow: 60 * 60e3 };

export class LoginGuard {
  constructor(ctx) { this.storage = ctx.storage; }
  async fetch(request) {
    const { op, ip } = await request.json();
    const now = Date.now();
    const recent = async (k, win) => ((await this.storage.get(k)) || []).filter((t) => t > now - win);
    const ipFails = await recent("ip:" + ip, LIMITS.ipWindow), allFails = await recent("global", LIMITS.globalWindow);
    if (op === "check") {
      const waits = [];
      if (ipFails.length >= LIMITS.perIp) waits.push(ipFails[ipFails.length - LIMITS.perIp] + LIMITS.ipWindow - now);
      if (allFails.length >= LIMITS.global) waits.push(allFails[allFails.length - LIMITS.global] + LIMITS.globalWindow - now);
      return Response.json({ allowed: !waits.length, retryAfter: Math.ceil(Math.max(0, ...waits) / 1000) });
    }
    if (op === "fail") {
      await this.storage.put("ip:" + ip, [...ipFails, now].slice(-50));
      await this.storage.put("global", [...allFails, now].slice(-200));
    } else if (op === "success") {
      await this.storage.delete("ip:" + ip);
    }
    return Response.json({ ok: true });
  }
}

export async function guard(env, op, ip) {
  if (!env.LOGIN_GUARD) return { allowed: false, retryAfter: 60 }; // fail closed without the limiter
  const stub = env.LOGIN_GUARD.get(env.LOGIN_GUARD.idFromName("login"));
  return (await stub.fetch("https://guard/", { method: "POST", body: JSON.stringify({ op, ip }) })).json();
}
