// Cloudflare Worker entry. Public routes: /login, /logout, /setup. Every other request (page, data files,
// /api/*) passes the session check in functions/_middleware.js first and fails closed when login is not configured.
import { onRequest as requireSession } from "../functions/_middleware.js";
import * as watchlist from "../functions/api/watchlist.js";
import * as prices from "../functions/api/prices.js";
import * as run from "../functions/api/run.js";
import * as prefs from "../functions/api/prefs.js";
import { checkPassword, clearCookie, configured, guard, makeSession, sessionCookie } from "../lib/auth.js";
import { loginPage, setupPage } from "./pages.js";
import HEADERS from "./headers.js";
export { LoginGuard } from "../lib/auth.js";
export { Prefs } from "../functions/api/prefs.js";

const API = { "/api/watchlist": watchlist, "/api/prices": prices, "/api/run": run, "/api/prefs": prefs };
const match = (pattern, path) => pattern.endsWith("*") ? path.startsWith(pattern.slice(0, -1)) : path === pattern;
const sameOrigin = (request) => request.headers.get("Origin") === new URL(request.url).origin;

async function login(request, env) {
  if (request.method !== "POST") return loginPage();
  if (!configured(env)) return loginPage("Login is not configured yet.", 503);
  if (!sameOrigin(request) || !(request.headers.get("Content-Type") || "").startsWith("application/x-www-form-urlencoded")) return loginPage("Please try again.", 403);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const g = await guard(env, "check", ip);
  if (!g.allowed) return loginPage(`Too many attempts. Try again in ${Math.ceil(g.retryAfter / 60)} min.`, 429, { "Retry-After": String(g.retryAfter) });
  const form = await request.formData().catch(() => null);
  if (!(await checkPassword(form && form.get("password"), env))) {
    await guard(env, "fail", ip);
    return loginPage("Wrong password.", 401);
  }
  await guard(env, "success", ip);
  return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": sessionCookie(await makeSession(env)), "Cache-Control": "no-store" } });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/login") return login(request, env);
    if (path === "/setup") return setupPage();
    if (path === "/logout") {
      if (request.method !== "POST" || !sameOrigin(request)) return new Response("Method not allowed", { status: 405 });
      return new Response(null, { status: 303, headers: { Location: "/login", "Set-Cookie": clearCookie(), "Clear-Site-Data": '"cache"', "Cache-Control": "no-store" } });
    }
    const data = {};
    const next = async () => {
      if (path.startsWith("/api/")) {
        const mod = API[path];
        const fn = mod && mod["onRequest" + request.method[0] + request.method.slice(1).toLowerCase()];
        return fn ? fn({ request, env, data }) : new Response(mod ? "Method not allowed" : "Not found", { status: mod ? 405 : 404 });
      }
      const asset = await env.ASSETS.fetch(request);
      const res = new Response(asset.body, asset);
      for (const [pattern, hs] of HEADERS) if (match(pattern, path)) for (const [k, v] of Object.entries(hs)) res.headers.set(k, v);
      return res;
    };
    return requireSession({ request, env, data, next });
  },
};
