import { gh, cleanWatchlist, codec } from "../../lib/github.js";
const FILE = "contents/config/watchlist.json";
const j = (o, status = 200) => Response.json(o, { status });

export async function onRequestGet({ env }) {
  const r = await gh(env, FILE);
  if (!r.ok) return j({ error: `GitHub ${r.status}` }, 502);
  const f = await r.json();
  return j({ sha: f.sha, watch: JSON.parse(codec.unb64(f.content)) });
}

export async function onRequestPut({ request, env, data }) {
  let body;
  try { body = await request.json(); } catch { return j({ error: "invalid JSON" }, 400); }
  let watch;
  try { watch = cleanWatchlist(body.watch); } catch (e) { return j({ error: e.message }, 400); }
  const r = await gh(env, FILE, {
    method: "PUT",
    body: JSON.stringify({ message: `watchlist: update from dashboard (${data.user || "owner"})`, sha: body.sha, content: codec.b64(JSON.stringify(watch, null, 1) + "\n") }),
  });
  if (r.status === 409 || r.status === 422) return j({ error: "The watchlist changed elsewhere. Reload and try again." }, 409);
  if (!r.ok) return j({ error: `GitHub ${r.status}` }, 502);
  return j({ sha: (await r.json()).content.sha, watch });
}
