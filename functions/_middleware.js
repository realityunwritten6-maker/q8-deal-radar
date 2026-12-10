import { configured, validSession } from "../lib/auth.js";

// Every request (page, data files and /api/*) needs a valid session cookie; state-changing requests must come from this site.
// Fails closed: without well-formed AUTH_PASSWORD_HASH and SESSION_SECRET secrets nothing is served.
export async function onRequest(context) {
  const { request, env } = context;
  if (!configured(env)) return new Response("Login is not configured (see /setup)", { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!(await validSession(request, env))) {
    const page = ["GET", "HEAD"].includes(request.method) && (request.headers.get("Sec-Fetch-Mode") === "navigate" || /text\/html/.test(request.headers.get("Accept") || ""));
    return page ? new Response(null, { status: 302, headers: { Location: "/login", "Cache-Control": "no-store" } })
                : new Response("Unauthorized", { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (!["GET", "HEAD"].includes(request.method)) {
    const origin = request.headers.get("Origin");
    if (origin !== new URL(request.url).origin || !(request.headers.get("Content-Type") || "").startsWith("application/json")) {
      return new Response("Bad origin", { status: 403 });
    }
  }
  context.data.user = "owner";
  const res = await context.next();
  const out = new Response(res.body, res);
  out.headers.set("Cache-Control", new URL(request.url).pathname.startsWith("/api/") ? "no-store" : "private, no-cache");
  return out;
}
