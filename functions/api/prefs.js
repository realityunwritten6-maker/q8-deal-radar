// Saved products, favourite stores and categories, recently viewed: synced between devices.
// Kept in a Durable Object (Workers Free plan), not in GitHub, so changes need no commit or redeploy.
const j = (o, status = 200) => Response.json(o, { status });
const strs = (v, max, len) => {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > max || v.some((s) => typeof s !== "string" || !s || s.length > len)) throw new Error("invalid list");
  return [...new Set(v)];
};
export function cleanPrefs(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("invalid prefs");
  const out = { saved: strs(p.saved, 500, 200), favR: strs(p.favR, 50, 40), favK: strs(p.favK, 30, 40), viewed: strs(p.viewed, 60, 200),
    updated: Number.isFinite(p.updated) ? Math.floor(p.updated) : 0 };
  if (["system", "light", "dark"].includes(p.theme)) out.theme = p.theme;
  if (["en", "ar"].includes(p.lang)) out.lang = p.lang;
  return out;
}
const store = (env) => env.PREFS.get(env.PREFS.idFromName("owner"));

export async function onRequestGet({ env }) {
  if (!env.PREFS) return j({ error: "sync not set up" }, 404);
  return j(await (await store(env).fetch("https://prefs/")).json());
}

export async function onRequestPut({ request, env }) {
  if (!env.PREFS) return j({ error: "sync not set up" }, 404);
  const text = await request.text();
  if (text.length > 65536) return j({ error: "too large" }, 413);
  let prefs;
  try { prefs = cleanPrefs(JSON.parse(text)); } catch (e) { return j({ error: e.message }, 400); }
  return j(await (await store(env).fetch("https://prefs/", { method: "PUT", body: JSON.stringify(prefs) })).json());
}

export class Prefs {
  constructor(ctx) { this.storage = ctx.storage; }
  async fetch(request) {
    const cur = (await this.storage.get("prefs")) || { saved: [], favR: [], favK: [], viewed: [], updated: 0 };
    if (request.method !== "PUT") return Response.json(cur);
    const next = await request.json();
    if (next.updated < cur.updated) return Response.json(cur);  // an older device state never overwrites a newer one
    await this.storage.put("prefs", next);
    return Response.json(next);
  }
}
