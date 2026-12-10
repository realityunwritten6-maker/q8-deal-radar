import { verifyAccess } from "../lib/access.js";

// Every request (page, data files and /api/*) must carry a valid Cloudflare Access token, and state-changing requests must come from this site.
export async function onRequest(context) {
  const { request, env } = context;
  const user = await verifyAccess(request, env);
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!["GET", "HEAD"].includes(request.method)) {
    const origin = request.headers.get("Origin");
    if (origin !== new URL(request.url).origin || !(request.headers.get("Content-Type") || "").startsWith("application/json")) {
      return new Response("Bad origin", { status: 403 });
    }
  }
  context.data.user = user.email;
  const res = await context.next();
  if (!new URL(request.url).pathname.startsWith("/api/")) return res;
  const out = new Response(res.body, res);
  out.headers.set("Cache-Control", "no-store");
  return out;
}
