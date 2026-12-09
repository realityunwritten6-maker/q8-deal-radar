// Server-side GitHub calls. The token lives only in the Cloudflare Pages secret GITHUB_TOKEN, never in the page.
export async function gh(env, path, init = {}, fetchImpl = fetch) {
  return fetchImpl(`https://api.github.com/repos/${env.GITHUB_REPO}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "q8-deal-radar", "X-GitHub-Api-Version": "2022-11-28", ...(init.headers || {}) },
  });
}

const KEYS = { label: 120, query: 120, url: 500, id: 200 };
export function cleanWatchlist(list) {
  if (!Array.isArray(list) || list.length > 300) throw new Error("watchlist must be an array of at most 300 entries");
  return list.map((w) => {
    if (!w || typeof w !== "object") throw new Error("bad entry");
    const o = {};
    for (const [k, max] of Object.entries(KEYS)) {
      if (w[k] == null || w[k] === "") continue;
      if (typeof w[k] !== "string" || w[k].length > max) throw new Error(`bad ${k}`);
      o[k] = w[k].trim();
    }
    if (o.url && !/^https:\/\/[^\s]+$/.test(o.url)) throw new Error("url must be https");
    if (w.target != null && w.target !== "") {
      const t = Number(w.target);
      if (!(t > 0 && t < 100000)) throw new Error("bad target");
      o.target = t;
    }
    if (!o.query && !o.url && !o.id) throw new Error("entry needs query, url or id");
    return o;
  });
}

const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
export const codec = { b64, unb64 };
