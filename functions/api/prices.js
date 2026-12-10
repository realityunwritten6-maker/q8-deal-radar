import { gh, cleanPrices, codec } from "../../lib/github.js";
// In-store prices typed in or read from a receipt. Stored in the private repo as config/manual_prices.json;
// the daily job turns them into price history next to the online prices.
const FILE = "contents/config/manual_prices.json";
const j = (o, status = 200) => Response.json(o, { status });

export async function onRequestGet({ env }) {
  const r = await gh(env, FILE);
  if (r.status === 404) return j({ sha: null, prices: [] });
  if (!r.ok) return j({ error: `GitHub ${r.status}` }, 502);
  const f = await r.json();
  return j({ sha: f.sha, prices: JSON.parse(codec.unb64(f.content)) });
}

export async function onRequestPut({ request, env, data }) {
  let body;
  try { body = await request.json(); } catch { return j({ error: "invalid JSON" }, 400); }
  let prices;
  try { prices = cleanPrices(body.prices); } catch (e) { return j({ error: e.message }, 400); }
  const r = await gh(env, FILE, {
    method: "PUT",
    body: JSON.stringify({ message: `prices: update from dashboard (${data.user || "owner"})`, ...(body.sha ? { sha: body.sha } : {}), content: codec.b64(JSON.stringify(prices, null, 1) + "\n") }),
  });
  if (r.status === 409 || r.status === 422) return j({ error: "The price list changed elsewhere. Reload and try again." }, 409);
  if (!r.ok) return j({ error: `GitHub ${r.status}` }, 502);
  return j({ sha: (await r.json()).content.sha, prices });
}
