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

const PKEYS = { name: 120, store: 60, qty: 40, category: 40, note: 200 };
export function cleanPrices(list, today = new Date().toISOString().slice(0, 10)) {
  if (!Array.isArray(list) || list.length > 5000) throw new Error("prices must be an array of at most 5000 entries");
  return list.map((e) => {
    if (!e || typeof e !== "object") throw new Error("bad entry");
    const o = {};
    for (const [k, max] of Object.entries(PKEYS)) {
      if (e[k] == null || e[k] === "") continue;
      if (typeof e[k] !== "string" || e[k].trim().length > max) throw new Error(`bad ${k}`);
      o[k] = e[k].trim();
    }
    if (!o.name || !o.store) throw new Error("entry needs name and store");
    if (typeof e.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || isNaN(Date.parse(e.date)) || e.date > today) throw new Error("bad date");
    o.date = e.date;
    for (const k of ["price", "was"]) {
      if (e[k] == null || e[k] === "") continue;
      const n = Number(e[k]);
      if (!(n > 0 && n < 100000)) throw new Error(`bad ${k}`);
      o[k] = Math.round(n * 1000) / 1000;
    }
    if (!o.price) throw new Error("entry needs price");
    if (o.was && o.was <= o.price) delete o.was;
    o.source = e.source === "receipt" ? "receipt" : "manual";
    return o;
  });
}

const b64 = (s) => {  // chunked: spreading a large array into fromCharCode overflows the call stack
  const u = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(bin);
};
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
export const codec = { b64, unb64 };
