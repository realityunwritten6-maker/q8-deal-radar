// Cloudflare Worker entry: every request (page, data files, /api/*) passes the Access check in
// functions/_middleware.js first, so nothing is served without a valid Cloudflare Access login.
import { onRequest as guard } from "../functions/_middleware.js";
import * as watchlist from "../functions/api/watchlist.js";
import * as prices from "../functions/api/prices.js";
import * as run from "../functions/api/run.js";
import HEADERS from "./headers.js";

const API = { "/api/watchlist": watchlist, "/api/prices": prices, "/api/run": run };
const match = (pattern, path) => pattern.endsWith("*") ? path.startsWith(pattern.slice(0, -1)) : path === pattern;

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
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
    return guard({ request, env, data, next });
  },
};
