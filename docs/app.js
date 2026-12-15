// Q8 Deal Radar dashboard. Plain ES modules, no framework or build step.
// Data: data/latest.json (sources, settings), data/catalog.json (every product, compact rows), data/changes.json
// (today vs yesterday), data/h/NN.json (price history, loaded per product). See radar/run.py pack() for the row format.
import { T } from "./i18n.js";
import { Index, normalize } from "./search.js";
import { shardOf } from "./shard.js";
import { daily, renderChart } from "./chart.js";

// ---------- small helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const DAY = 86400e3;
const BLOCK = new Set(["implausible", "pack_size_unverified", "price_outlier", "not_current"]);
const PAGE = 48;
const idle = (fn) => (window.requestIdleCallback || ((f) => setTimeout(f, 30)))(fn);

const ICON = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  pulse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" stroke-linecap="round"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 20s-7-4.4-9-9.2C1.7 7.4 4 4 7.4 4c2 0 3.5 1.1 4.6 2.7C13.1 5.1 14.6 4 16.6 4 20 4 22.3 7.4 21 10.8 19 15.6 12 20 12 20z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4" stroke-linecap="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17 19 7"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3 2 20h20z" stroke-linejoin="round"/><path d="M12 10v4M12 17v.5"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  ban: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/></svg>',
  chev: '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg>',
  logo: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--accent)"/><circle cx="16" cy="17" r="9" fill="none" stroke="var(--accent-ink)" stroke-opacity=".35" stroke-width="1.6"/><circle cx="16" cy="17" r="4.5" fill="none" stroke="var(--accent-ink)" stroke-opacity=".6" stroke-width="1.6"/><path d="M16 17 22.5 9.5" stroke="var(--accent-ink)" stroke-width="2.2" stroke-linecap="round"/><circle cx="16" cy="17" r="1.8" fill="var(--accent-ink)"/></svg>',
};

// Dashboard categories (radar/analysis.py SECTIONS) plus restaurant card offers.
const CATS = [["electronics", "💻"], ["gaming", "🎮"], ["energy", "⚡"], ["supplements", "💊"], ["groceries", "🛒"], ["protein_food", "🍗"],
  ["clothing", "👟"], ["outdoor", "🏕️"], ["gym", "🏋️"], ["restaurants", "🍽️"], ["other", "📦"]];
const CAT_E = Object.fromEntries(CATS);

// ---------- state ----------
const S = { D: null, C: [], byId: new Map(), CH: null, idx: null, docs: null, loading: true, error: null, offline: false, hist: new Map(),
  P: null, scanRows: [], installEvt: null, results: null, resultsKey: "", shown: 0, sheet: false, sugg: [], suggAt: -1 };
let prefs = (() => {
  let p = {};
  try { p = JSON.parse(store.get("prefs") || "{}"); } catch {}
  return { saved: [], favR: [], favK: [], viewed: [], theme: "system", lang: store.get("lang") || "en", updated: 0, ...p };
})();
let lang = prefs.lang;
const t = (k, vars) => {
  let s = T[lang][k] ?? T.en[k] ?? k;
  if (vars) for (const [a, b] of Object.entries(vars)) s = s.replaceAll(`{${a}}`, b);
  return s;
};

// ---------- formatting ----------
const locale = () => (lang === "ar" ? "ar-KW-u-nu-latn" : "en-GB");
const kd = (p) => (p == null ? "–" : `${(+p).toFixed(3)} ${t("kd")}`);
const kdh = (p) => (p == null ? "–" : `${(+p).toFixed(3)}<small>${t("kd")}</small>`);
const fmtDate = (d, short) => (d ? new Date(d + "T12:00:00Z").toLocaleDateString(locale(), short ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" }) : "–");
const fmtTime = (iso) => new Date(iso).toLocaleString(locale(), { timeZone: "Asia/Kuwait", weekday: "short", hour: "2-digit", minute: "2-digit" });
const ago = (ms) => {
  const m = Math.round(Math.abs(ms) / 60e3), h = Math.round(m / 60);
  return m < 60 ? t("mins", { n: m }) : h < 48 ? t("hours", { n: h }) : t("days_n", { n: Math.round(h / 24) });
};
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const rname = (k) => { const r = S.D?.retailers?.[k] || {}; return k === "manual" ? t("mine") : lang === "ar" ? r.name_ar || r.name || k : r.name || k; };
const nm = (x) => {
  let n = lang === "ar" && x.na ? x.na : x.n;
  if (x.st && n.endsWith(" · " + x.st)) n = n.slice(0, -3 - x.st.length);
  return n;
};
const catName = (k) => t("c_" + k);
const href = (path, params) => {
  const q = params && new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null && v !== false)).toString();
  return "#" + path + (q ? "?" + q : "");
};
const pLink = (x) => href("/p/" + encodeURIComponent(x.id));

function thumb(u, w = 360) {
  if (!u) return "";
  if (u.includes("amplience.net")) return u.replace(/([?&])w=\d+/, `$1w=${w}`);
  if (u.includes("cdn.shopify.com") || u.includes("/cdn/shop/")) return u + (u.includes("?") ? "&" : "?") + "width=" + w;
  return u;
}
const img = (x, w) => (x.i ? `<img src="${esc(thumb(x.i, w))}" alt="" loading="lazy" decoding="async">` : `<div class="noimg" aria-hidden="true">${CAT_E[x.k] || "📦"}</div>`);

// ---------- data ----------
async function api(path, opts = {}) {
  const r = await fetch("/api/" + path, { credentials: "same-origin", ...opts, headers: { "Content-Type": "application/json", ...(opts.headers || {}) } });
  if (r.status === 401) { location.href = "/login"; throw Object.assign(new Error("login"), { status: 401 }); }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.error || "HTTP " + r.status), { status: r.status });
  return body;
}
async function getJSON(path) {
  const r = await fetch(path, { cache: "no-cache", credentials: "same-origin" });
  if (r.status === 401) { location.href = "/login"; throw new Error("login"); }
  if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
  if (r.headers.get("x-from-cache") === "1") S.offline = true;
  return r.json();
}

// Rows leave out fields that hold their default (radar/run.py pack()); fill them in once.
function prep(x) {
  const D = S.D;
  x.v ||= "none"; x.cf ||= "low"; x.fl ||= []; x.pd ||= x.f; x.ld ||= x.pd; x.lo ??= x.p; x.hi ??= x.p;
  if (!x.u) { const site = (D.retailers[x.r] || {}).site || ""; x.u = site.replace(/\/$/, "") + "/products/" + x.id.slice(x.id.indexOf(":") + 1); }
  x.pct = x.w > x.p ? Math.round(((x.w - x.p) / x.w) * 100) : 0;
  x.bad = x.fl.some((f) => BLOCK.has(f));
  x.old = x.fl.includes("not_current") || (x.ck && x.ck < D.date);
  x.cur = x.s && !x.bad;                         // a price you can pay now
  x.ver = x.v === "genuine" || x.v === "genuine_low";
  x.drop = x.pp > x.p ? Math.round(((x.pp - x.p) / x.pp) * 1000) / 10 : 0;
  x.rise = x.pp < x.p ? Math.round(((x.p - x.pp) / x.pp) * 1000) / 10 : 0;
  x.deal = x.cur && (x.ver || (x.pct >= 5 && x.pct < 80) || (x.drop >= 3 && x.pd >= recent()));
  return x;
}
const recent = () => new Date(Date.parse(S.D.date) - 7 * DAY).toISOString().slice(0, 10);

// Before the first run that writes catalog.json, fall back to the old latest.json items.
function fromOld(i) {
  return { id: i.id, n: i.name, na: i.name_ar, r: i.retailer, u: i.url, p: i.price, w: i.was, c: i.category, i: i.image, s: i.in_stock, st: i.store,
    k: { Electronics: "electronics", Gaming: "gaming", Groceries: "groceries", Supplements: "supplements", Clothing: "clothing", "Camping & outdoor": "outdoor", "Gym equipment": "gym" }[i.group] || "other",
    f: i.first || i.checked, v: i.a?.verdict, cf: i.a?.confidence, cp: i.a?.claimed_pct, rp: i.a?.real_pct, rf: i.a?.ref, fl: i.a?.flags, un: i.unit, dl: i.delivery,
    lo: i.a?.atl, ld: i.a?.atl_date, tg: i.tags, cm: (i.compare || []).map((c) => [c.id, c.price, c.total]), ch: i.cheapest };
}

async function load() {
  render();
  try {
    const [D, C, CH] = await Promise.all([getJSON("data/latest.json"), getJSON("data/catalog.json").catch((e) => (e.status === 404 ? null : Promise.reject(e))),
      getJSON("data/changes.json").catch(() => null)]);
    S.D = D;
    S.C = (C ? C.items : (D.items || []).map(fromOld)).map(prep);
    S.byId = new Map(S.C.map((x) => [x.id, x]));
    S.CH = CH;
  } catch (e) {
    if (e.message === "login") return;
    S.error = e;
  }
  S.loading = false;
  render();
  idle(buildIndex);
  pullPrefs();
}

function buildIndex() {
  if (S.idx || !S.C.length) return;
  const R = S.D.retailers || {};
  S.idx = new Index(S.C.map((x) => [`${x.n} ${x.na || ""}`,
    `${x.b || ""} ${x.c || ""} ${T.en["c_" + x.k]} ${T.ar["c_" + x.k]} ${(R[x.r] || {}).name || x.r} ${(R[x.r] || {}).name_ar || ""} ${x.st || ""}`]));
}

// ---------- preferences (this device + synced through /api/prefs) ----------
let syncTimer = null;
function savePrefs(sync = true) {
  prefs.updated = Date.now();
  store.set("prefs", JSON.stringify(prefs));
  if (sync) { clearTimeout(syncTimer); syncTimer = setTimeout(pushPrefs, 900); }
}
async function pushPrefs() { try { await api("prefs", { method: "PUT", body: JSON.stringify(prefs) }); } catch {} }
async function pullPrefs() {
  try {
    const r = await api("prefs");
    if (r.updated > prefs.updated) {
      prefs = { ...prefs, ...r };
      store.set("prefs", JSON.stringify(prefs));
      if (prefs.lang !== lang) lang = prefs.lang;
      applyTheme();
      render();
    } else if (prefs.updated > r.updated) pushPrefs();
  } catch {}
}
const isSaved = (id) => prefs.saved.includes(id);
function toggle(list, v) { const a = prefs[list]; prefs[list] = a.includes(v) ? a.filter((x) => x !== v) : [v, ...a]; savePrefs(); }
function viewed(id) { prefs.viewed = [id, ...prefs.viewed.filter((x) => x !== id)].slice(0, 40); savePrefs(); }

const mql = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const dark = prefs.theme === "dark" || (prefs.theme !== "light" && mql.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $('meta[name="theme-color"]').content = dark ? "#15181d" : "#ffffff";
}
mql.addEventListener?.("change", applyTheme);

// ---------- selections used on several pages ----------
function bestDeals() {
  const ver = S.C.filter((x) => x.cur && x.ver).sort((a, b) => (b.sc || 0) - (a.sc || 0));
  if (ver.length >= 8) return { items: ver, verified: true };
  const claim = S.C.filter((x) => x.cur && !x.ver && x.pct >= 10 && x.pct < 80).sort((a, b) => b.pct - a.pct || a.p - b.p);
  return { items: diversify([...ver, ...claim]), verified: false };
}
// No more than `max` items from one store or brand among the first ones, so one shop's clearance does not fill the page.
function diversify(xs, max = 3, head = 24) {
  const n = new Map(), first = [], rest = [];
  for (const x of xs) {
    const k1 = "r" + x.r, k2 = "b" + (x.b || x.id), k3 = "n" + x.n.slice(0, 28).toLowerCase();  // k3: colour/size variants of one product
    if (first.length < head && (n.get(k1) || 0) < max && (n.get(k2) || 0) < 2 && !n.get(k3)) { first.push(x); for (const k of [k1, k2, k3]) n.set(k, (n.get(k) || 0) + 1); }
    else rest.push(x);
  }
  return [...first, ...rest];
}
const dropsToday = () => diversify(S.C.filter((x) => x.cur && x.drop > 0 && x.pd === S.D.date).sort((a, b) => b.drop - a.drop), 4);
const newToday = () => {
  const d = S.D.date, fresh = S.C.filter((x) => x.cur && x.f === d);
  return { deals: diversify(fresh.filter((x) => x.pct >= 5 && x.pct < 80).sort((a, b) => b.pct - a.pct), 4), all: fresh };
};
const lowest = () => diversify(S.C.filter((x) => x.cur && x.hi > x.p && x.p <= x.lo).sort((a, b) => (b.hi - b.p) / b.hi - (a.hi - a.p) / a.hi), 4);

function forYou() {
  const ints = new Set(Object.keys(S.D.interests || {}));
  const intCat = { electronics: "electronics", gaming: "gaming", camping: "outdoor", gym: "gym", energy: "energy", protein: "supplements", creatine: "supplements", chicken: "protein_food" };
  const catW = new Map(), brandW = new Map();
  for (const k of ints) if (intCat[k]) catW.set(intCat[k], (catW.get(intCat[k]) || 0) + 1);
  for (const k of prefs.favK) catW.set(k, (catW.get(k) || 0) + 4);
  prefs.viewed.slice(0, 20).forEach((id, i) => { const x = S.byId.get(id); if (x) { catW.set(x.k, (catW.get(x.k) || 0) + (i < 5 ? 1.5 : 0.7)); if (x.b) brandW.set(x.b, (brandW.get(x.b) || 0) + 1.5); } });
  for (const id of prefs.saved) { const x = S.byId.get(id); if (x) { catW.set(x.k, (catW.get(x.k) || 0) + 2); if (x.b) brandW.set(x.b, (brandW.get(x.b) || 0) + 2.5); } }
  const favR = new Set(prefs.favR), seen = new Set(prefs.viewed.slice(0, 5));
  const scored = [];
  for (const x of S.C) {
    if (!x.deal || seen.has(x.id)) continue;
    const aff = (catW.get(x.k) || 0) + (favR.has(x.r) ? 2.5 : 0) + (brandW.get(x.b) || 0) + ((x.tg || []).some((g) => ints.has(g)) ? 1.5 : 0);
    if (aff <= 0) continue;
    const q = (x.ver ? 30 + (x.rp || 0) : Math.min(x.pct, 70)) + x.drop * 1.5 + (x.f === S.D.date ? 5 : 0);
    scored.push([aff * (10 + q), x]);
  }
  return diversify(scored.sort((a, b) => b[0] - a[0]).map((s) => s[1]), 2, 30);
}

function siblings(x) {   // the same product at other stores: Akelny's per-store listings and matching model numbers
  const out = new Map();
  if (x.r === "akelny") { const slug = x.id.split(":")[1]; for (const y of S.C) if (y.r === "akelny" && y.id !== x.id && y.id.split(":")[1] === slug) out.set(y.id, y); }
  for (const [id] of x.cm || []) { const y = S.byId.get(id); if (y) out.set(id, y); }
  return [...out.values()];
}

// ---------- schedule ----------
function nextRun(crons, from = Date.now()) {
  let best = null;
  for (const c of crons || []) {
    const [m, h] = c.split(/\s+/);
    for (let k = 0; k < 49; k++) {
      const d = new Date(from + k * 3600e3);
      const hr = d.getUTCHours();
      const okH = h === "*" || (h.startsWith("*/") ? hr % +h.slice(2) === 0 : h.split(",").map(Number).includes(hr));
      if (!okH) continue;
      const at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hr, +m);
      if (at > from) { if (!best || at < best) best = at; break; }
    }
  }
  return best;
}

// ---------- pieces ----------
function stateOf(x) {
  if (x.r === "manual") return ["own", t("st_own", { d: fmtDate(x.ob) })];
  if (!x.s) return ["oos", t("st_oos")];
  if (x.old) return ["old", t("st_old", { d: fmtDate(x.ck || S.D.status?.[x.r]?.checked) })];
  if (x.bad) return ["unv", t("st_unv")];
  return ["now", t("st_now", { d: fmtDate(x.ck || S.D.status?.[x.r]?.checked || S.D.date) })];
}
function pctBadge(x) {
  if (!x.pct || x.bad || !x.s) return "";
  return `<span class="pct${x.ver ? "" : " claim"}" title="${esc(x.ver ? t("pct_ver") : t("pct_claim"))}">−${x.pct}%</span>`;
}
function delta(x) {
  if (!x.pp || x.pd < recent()) return "";
  return x.drop ? `<span class="delta down" title="${esc(t("prev_was", { p: kd(x.pp), d: fmtDate(x.pd) }))}">▼ ${x.drop}%</span>`
    : `<span class="delta up" title="${esc(t("prev_was", { p: kd(x.pp), d: fmtDate(x.pd) }))}">▲ ${x.rise}%</span>`;
}
function cardTags(x) {
  const tags = [];
  const [st] = stateOf(x);
  if (st === "oos") tags.push(["bad", t("tag_oos")]);
  else if (st === "old") tags.push(["warn", t("tag_old")]);
  else if (st === "unv") tags.push(["warn", t("tag_unv")]);
  else if (st === "own") tags.push(["info", t("tag_own")]);
  else {
    if (x.v === "genuine_low") tags.push(["good", t("tag_low")]);
    else if (x.ver) tags.push(["good", t("tag_ver")]);
    else if (x.hi > x.p && x.p <= x.lo) tags.push(["good", t("tag_atl")]);
    if (x.f === S.D.date) tags.push(["info", t("tag_new")]);
  }
  if (x.un?.length && tags.length < 2) tags.push(["", `${x.un[0].value.toFixed(3)}/${t("per_" + x.un[0].per)}`]);
  return tags.length ? `<div class="tags">${tags.slice(0, 2).map(([c, s]) => `<span class="tag ${c}">${esc(s)}</span>`).join("")}</div>` : "";
}
function card(x, i = 0) {
  const sv = isSaved(x.id);
  return `<article class="card${x.s ? "" : " unavail"}" style="--i:${i % 12}">
    <a class="cover" href="${pLink(x)}"><span class="sr-only">${esc(nm(x))}</span></a>
    <div class="media">${img(x)}${pctBadge(x)}</div>
    <button class="fav" data-save="${esc(x.id)}" aria-pressed="${sv}" aria-label="${esc(t(sv ? "unsave" : "save"))}">${ICON.heart}</button>
    <div class="body"><div class="ret">${esc(rname(x.r))}${x.st ? ` · ${esc(x.st)}` : ""}</div>
    <div class="nm">${esc(nm(x))}</div>
    <div class="prices"><span class="price">${kdh(x.p)}</span>${x.w && !x.bad ? `<span class="was">${kd(x.w)}</span>` : ""}${delta(x)}</div>
    ${cardTags(x)}</div></article>`;
}
const skelCards = (n) => Array.from({ length: n }, () => `<div class="card skel" aria-hidden="true"><div class="media"><div class="sk"></div></div><div class="body"><div class="sk sk-line" style="width:40%"></div><div class="sk sk-line"></div><div class="sk sk-line" style="width:70%"></div><div class="sk sk-line" style="width:35%;height:18px;margin-top:8px"></div></div></div>`).join("");
const rail = (xs) => `<div class="rail">${xs.map(card).join("")}</div>`;
function section(title, sub, xs, more, n = 12) {
  if (!xs.length) return "";
  return `<section class="section"><div class="section-head"><div><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ""}</div>${more ? `<a class="link-btn" href="${more}">${esc(t("see_all"))}</a>` : ""}</div>${rail(xs.slice(0, n))}</section>`;
}
const empty = (ico, title, body = "", action = "") => `<div class="empty" role="status"><div class="e-ico">${ico}</div><h3>${esc(title)}</h3>${body ? `<p>${body}</p>` : ""}${action}</div>`;
function catChips(active) {
  return `<nav class="cats" aria-label="${esc(t("categories"))}">${CATS.map(([k, e]) =>
    `<a class="cat-chip" href="${k === "restaurants" ? "#/restaurants" : href("/browse", { k })}" aria-current="${k === active}"><span class="ce" aria-hidden="true">${e}</span>${esc(catName(k))}</a>`).join("")}</nav>`;
}
function row(x, right) {
  return `<a class="rowi" href="${x.id && S.byId.has(x.id) ? pLink(x) : esc(x.u || "#")}"${S.byId.has(x.id) ? "" : ' target="_blank" rel="noopener"'}>${x.i ? `<img src="${esc(thumb(x.i, 160))}" alt="" loading="lazy">` : `<div class="noimg">${CAT_E[x.k] || "📦"}</div>`}
    <div class="t"><div>${esc(nm(x))}</div><div>${esc(rname(x.r))}${x.st ? " · " + esc(x.st) : ""}</div></div><div class="p">${right}</div></a>`;
}

// ---------- views ----------
function statusStrip() {
  const D = S.D, now = Date.now(), gen = Date.parse(D.generated), full = D.last_full || (D.mode === "full" ? D.generated : null);
  const nf = nextRun((D.schedule || {}).full?.slice(0, 1)), nw = nextRun((D.schedule || {}).watch);
  const stale = now - gen > 30 * 3600e3, errs = Object.entries(D.status || {}).filter(([k, s]) => s.status === "error" && (D.retailers || {})[k]).length;
  return `<div class="status" role="status"><span class="pulse${stale || errs ? " warn" : ""}"></span>
    <span>${esc(t("updated"))} <b>${esc(ago(now - gen))}</b> · ${esc(fmtTime(D.generated))}</span>
    ${full ? `<span class="wide-only">${esc(t("last_full"))} <b>${esc(fmtTime(full))}</b></span>` : ""}
    ${nf ? `<span>${esc(t("next_full"))} <b>${esc(fmtTime(nf))}</b></span>` : ""}
    ${nw ? `<span class="desk-only">${esc(t("next_watch"))} <b>${esc(fmtTime(nw))}</b></span>` : ""}
    <a class="link-btn" href="#/sources">${esc(t(errs ? "sources_err" : "sources_ok", { n: errs }))}</a></div>
    ${stale ? `<div class="banner" style="margin-top:10px">${esc(t("stale"))}</div>` : ""}`;
}
function homeView() {
  if (S.loading) return `<div class="sk" style="height:44px;border-radius:14px"></div><div class="section"><div class="sk" style="height:22px;width:200px;margin-bottom:12px"></div><div class="rail">${skelCards(6)}</div></div><div class="section"><div class="rail">${skelCards(6)}</div></div>`;
  const best = bestDeals(), drops = dropsToday(), fresh = newToday(), low = lowest(), mine = forYou();
  const seen = prefs.viewed.map((id) => S.byId.get(id)).filter(Boolean);
  const alerts = (S.D.alerts || []), hits = (S.D.watch || []).filter((w) => w.hit);
  const nDeals = S.C.filter((x) => x.deal).length, CH = S.CH;
  return `${statusStrip()}
    <div class="hero">
      <a class="stat" href="${href("/browse", { deals: 1 })}"><div class="v num">${nDeals.toLocaleString(locale())}</div><div class="l">${esc(t("stat_deals"))}</div></a>
      <a class="stat" href="#/changes?t=dropped"><div class="v good num">${(CH?.dropped?.length ?? drops.length).toLocaleString(locale())}</div><div class="l">${esc(t("stat_drops"))}</div></a>
      <a class="stat" href="#/changes?t=new"><div class="v num">${(CH?.new?.length ?? fresh.all.length).toLocaleString(locale())}</div><div class="l">${esc(t("stat_new"))}</div></a>
      <a class="stat" href="${href("/browse", { all: 1 })}"><div class="v num">${S.C.length.toLocaleString(locale())}</div><div class="l">${esc(t("stat_tracked", { n: Object.keys(S.D.retailers || {}).length - 1 }))}</div></a>
    </div>
    ${alerts.length || hits.length ? `<section class="section panel"><h2>🎯 ${esc(t("alerts"))}</h2><div class="rows" style="margin-top:10px">${[...alerts.map((a) => row({ ...(S.byId.get(a.id) || {}), id: a.id, n: a.label, r: a.retailer, u: a.url }, `<b>${kd(a.price)}</b><div class="small muted">${esc(a.why.join("; "))}</div>`)),
      ...hits.filter((w) => !alerts.some((a) => a.id === w.best.id)).map((w) => row({ ...(S.byId.get(w.best.id) || { n: w.label }), id: w.best.id }, `<b class="num">${kd(w.best.price)}</b><div class="small muted">🎯 ${(+w.target).toFixed(3)}</div>`))].join("")}</div></section>` : ""}
    <div class="section" style="margin-top:20px">${catChips()}</div>
    ${section(esc(t("h_best")), esc(best.verified ? t("h_best_ver") : t("h_best_claim", { d: fmtDate(firstDay()) })), best.items, href("/browse", { deals: 1, sort: "best" }))}
    ${section(esc(t("h_drops")), esc(t("h_drops_sub")), drops, "#/changes?t=dropped")}
    ${section(esc(t("h_new")), esc(t("h_new_sub")), fresh.deals.length ? fresh.deals : fresh.all, "#/changes?t=new")}
    ${section(esc(t("h_low")), esc(t("h_low_sub", { d: fmtDate(firstDay()) })), low, href("/browse", { atl: 1 }))}
    ${mine.length ? section(esc(t("h_foryou")), esc(t("h_foryou_sub")), mine, "#/foryou") : `<section class="section panel"><h2>${esc(t("h_foryou"))}</h2><p class="sub">${esc(t("foryou_empty"))}</p><a class="btn" style="margin-top:10px" href="#/you">${esc(t("set_favs"))}</a></section>`}
    ${section(esc(t("h_seen")), "", seen, "#/saved?tab=viewed")}`;
}
const firstDay = () => S.C.reduce((m, x) => (x.f < m ? x.f : m), S.D.date);

// ----- browse & search -----
const SORTS = ["rel", "best", "cheap", "disc", "new", "drop"];
function params() { return new URLSearchParams(location.hash.split("?")[1] || ""); }
function filterState(q = params()) {
  const list = (k) => (q.get(k) || "").split(",").filter(Boolean);
  return { q: q.get("q") || "", k: q.get("k") || "", r: list("r"), b: list("b"), min: parseFloat(q.get("min")) || null, max: parseFloat(q.get("max")) || null,
    d: +q.get("d") || 0, all: q.get("all") === "1", deals: q.get("deals") === "1", atl: q.get("atl") === "1", sort: SORTS.includes(q.get("sort")) ? q.get("sort") : q.get("q") ? "rel" : "best" };
}
function setParams(patch, replace = true) {
  const f = { ...filterState(), ...patch };
  const h = href("/browse", { q: f.q, k: f.k, r: f.r.join(","), b: f.b.join(","), min: f.min, max: f.max, d: f.d || "", all: f.all ? 1 : "", deals: f.deals ? 1 : "", atl: f.atl ? 1 : "",
    sort: f.sort === (f.q ? "rel" : "best") ? "" : f.sort });
  if (replace) history.replaceState(null, "", h); else location.hash = h;
}
// Products matching the search and every filter except `skip` (used for the counts beside each filter option).
function matches(f, skip) {
  let base = S.C, score = null;
  if (f.q) { buildIndex(); score = S.idx.search(f.q); base = score ? [...score.keys()].map((i) => S.C[i]) : S.C; }
  const out = [];
  for (const x of base) {
    if (f.k && skip !== "k" && x.k !== f.k) continue;
    if (!f.all && !x.cur && x.r !== "manual") continue;
    if (f.deals && !x.deal) continue;
    if (f.atl && !(x.hi > x.p && x.p <= x.lo)) continue;
    if (f.d && (x.pct < f.d || x.bad)) continue;
    if (f.min != null && x.p < f.min) continue;
    if (f.max != null && x.p > f.max) continue;
    if (skip !== "r" && f.r.length && !f.r.includes(x.r)) continue;
    if (skip !== "b" && f.b.length && !f.b.includes(x.b)) continue;
    out.push(x);
  }
  return { out, score };
}
function results(f) {
  const key = JSON.stringify(f);
  if (S.resultsKey === key && S.results) return S.results;
  const { out, score } = matches(f);
  if (score && f.sort === "rel") { const pos = new Map(S.C.map((x, i) => [x, i])); out.sort((a, b) => (score.get(pos.get(b)) - score.get(pos.get(a))) || (b.cur - a.cur) || b.pct - a.pct); }
  else {
    const key2 = { best: (x) => -((x.ver ? 200 + (x.sc || 0) : 0) + (x.deal ? x.pct + x.drop * 2 : 0)), cheap: (x) => x.p, disc: (x) => -(x.bad ? 0 : x.pct),
      new: (x) => -Date.parse(x.f) / DAY - (x.deal ? x.pct / 1000 : 0), drop: (x) => -x.drop + (x.pd === S.D.date ? -0.001 : 0) }[f.sort] || ((x) => 0);
    const k = new Map(out.map((x) => [x, key2(x)]));
    out.sort((a, b) => k.get(a) - k.get(b));
  }
  S.results = out; S.resultsKey = key;
  return out;
}
function facet(f, field) {
  const counts = new Map();
  for (const x of matches(f, field).out) { const v = x[field]; if (v) counts.set(v, (counts.get(v) || 0) + 1); }
  return [...counts].sort((a, b) => b[1] - a[1]);
}
const cb = (name, v, label, n, on) => `<label><input type="checkbox" data-f="${name}" value="${esc(v)}"${on ? " checked" : ""}><span>${esc(label)}</span><span>${n}</span></label>`;
function brandChecks(f) {
  const bs = facet(f, "b"), bq = S.brandQ || "", bn = normalize(bq);
  const list = [...bs.filter(([b]) => f.b.includes(b)), ...bs.filter(([b]) => !f.b.includes(b) && (!bn || normalize(b).includes(bn))).slice(0, bq ? 60 : 25)];
  return list.map(([b, n]) => cb("b", b, b, n, f.b.includes(b))).join("") || `<span class="muted small">–</span>`;
}
function filtersHtml(f) {
  const rs = facet(f, "r"), ks = facet(f, "k");
  return `<div class="fgroup"><div class="lg">${esc(t("category"))}</div><div class="checks">
      <label><input type="radio" name="fk" data-f="k" value=""${f.k ? "" : " checked"}><span>${esc(t("all_cats"))}</span></label>
      ${CATS.filter(([k]) => k !== "restaurants").map(([k, e]) => { const n = (ks.find((c) => c[0] === k) || [0, 0])[1]; return `<label><input type="radio" name="fk" data-f="k" value="${k}"${f.k === k ? " checked" : ""}><span>${e} ${esc(catName(k))}</span><span>${n}</span></label>`; }).join("")}
    </div></div>
    <div class="fgroup"><div class="lg">${esc(t("show"))}</div>
      <label class="switch"><span>${esc(t("f_deals"))}</span><input type="checkbox" data-f="deals"${f.deals ? " checked" : ""}></label>
      <label class="switch"><span>${esc(t("f_atl"))}</span><input type="checkbox" data-f="atl"${f.atl ? " checked" : ""}></label>
      <label class="switch"><span>${esc(t("f_all"))}</span><input type="checkbox" data-f="all"${f.all ? " checked" : ""}></label></div>
    <div class="fgroup"><div class="lg">${esc(t("f_disc"))}</div><div class="seg" role="group">${[0, 10, 25, 50].map((d) => `<button type="button" data-fd="${d}" aria-pressed="${f.d === d}">${d ? d + "%+" : esc(t("any"))}</button>`).join("")}</div></div>
    <div class="fgroup"><div class="lg">${esc(t("f_price"))}</div><div class="range"><input class="input" data-f="min" inputmode="decimal" placeholder="${esc(t("min"))}" aria-label="${esc(t("min"))}" value="${f.min ?? ""}"><span>–</span><input class="input" data-f="max" inputmode="decimal" placeholder="${esc(t("max"))}" aria-label="${esc(t("max"))}" value="${f.max ?? ""}"></div></div>
    <div class="fgroup"><div class="lg">${esc(t("stores"))}</div><div class="checks">${rs.map(([r, n]) => cb("r", r, rname(r), n, f.r.includes(r))).join("") || `<span class="muted small">–</span>`}</div></div>
    <div class="fgroup"><div class="lg">${esc(t("brands"))}</div><input class="input" data-brandq style="width:100%;margin-bottom:6px" placeholder="${esc(t("brand_find"))}" aria-label="${esc(t("brand_find"))}" value="${esc(S.brandQ || "")}">
      <div class="checks" data-brands>${brandChecks(f)}</div></div>`;
}
function activeChips(f) {
  const chips = [];
  if (f.q) chips.push(["q", "", `“${f.q}”`]);
  if (f.k) chips.push(["k", "", catName(f.k)]);
  f.r.forEach((r) => chips.push(["r", r, rname(r)]));
  f.b.forEach((b) => chips.push(["b", b, b]));
  if (f.deals) chips.push(["deals", "", t("f_deals")]);
  if (f.atl) chips.push(["atl", "", t("f_atl")]);
  if (f.all) chips.push(["all", "", t("f_all")]);
  if (f.d) chips.push(["d", "", `${f.d}%+`]);
  if (f.min != null || f.max != null) chips.push(["price", "", `${f.min ?? 0} – ${f.max ?? "∞"} ${t("kd")}`]);
  return chips.length ? `<div class="active-filters">${chips.map(([k, v, l]) => `<span class="chip-x">${esc(l)}<button data-unf="${k}" data-v="${esc(v)}" aria-label="${esc(t("remove"))} ${esc(l)}">${ICON.x}</button></span>`).join("")}
    ${chips.length > 1 ? `<button class="link-btn" data-unf="*">${esc(t("clear_all"))}</button>` : ""}</div>` : "";
}
function browseView() {
  const f = filterState();
  if (S.loading) return `<div class="page-head"><div class="sk" style="height:30px;width:220px"></div></div><div class="grid">${skelCards(12)}</div>`;
  const title = f.q ? t("results_for", { q: f.q }) : f.k ? catName(f.k) : f.deals ? t("all_deals") : f.atl ? t("h_low") : t("browse");
  const tiles = !f.q && !f.k && !f.deals && !f.atl && !f.r.length && !f.b.length;
  return `<div class="page-head"><div><h1>${f.k ? `<span aria-hidden="true">${CAT_E[f.k]}</span> ` : ""}${esc(title)}</h1>${f.k === "energy" ? `<p class="sub">🔞 ${esc(t("energynote"))}</p>` : ""}</div>
    ${f.k ? `<button class="btn" data-favk="${f.k}" aria-pressed="${prefs.favK.includes(f.k)}">${prefs.favK.includes(f.k) ? "★" : "☆"} ${esc(t(prefs.favK.includes(f.k) ? "fav_on" : "fav_cat"))}</button>` : ""}</div>
    ${tiles ? `<div class="tiles" style="margin-bottom:22px">${CATS.map(([k, e]) => `<a class="tile" href="${k === "restaurants" ? "#/restaurants" : href("/browse", { k })}"><span class="ce" aria-hidden="true">${e}</span><b>${esc(catName(k))}</b><span>${k === "restaurants" ? t("n_offers", { n: (S.D.dining || []).length }) : t("n_products", { n: S.C.filter((x) => x.k === k && x.cur).length.toLocaleString(locale()) })}</span></a>`).join("")}</div>` : ""}
    <div class="browse"><aside class="filters" aria-label="${esc(t("filters"))}" id="fside">${filtersHtml(f)}</aside>
    <div id="results">${resultsHtml(f)}</div></div>`;
}
function sheetHtml() {
  const f = filterState();
  return `${S.sheet ? `<div class="sheet-back" data-close-sheet></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(t("filters"))}" id="fsheet"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><h2>${esc(t("filters"))}</h2><button class="icon-btn" data-close-sheet aria-label="${esc(t("close"))}">${ICON.x}</button></div><div id="fsheet-body">${filtersHtml(f)}</div><button class="btn primary block" data-close-sheet id="sheet-go">${esc(t("show_n", { n: results(f).length.toLocaleString(locale()) }))}</button></div>` : ""}`;
}
function resultsHtml(f) {
  const xs = results(f), nf = f.r.length + f.b.length + (f.k ? 1 : 0) + (f.deals ? 1 : 0) + (f.atl ? 1 : 0) + (f.all ? 1 : 0) + (f.d ? 1 : 0) + (f.min != null || f.max != null ? 1 : 0);
  S.shown = Math.min(xs.length, Math.max(PAGE, S.keepShown || 0)); S.keepShown = 0;
  return `<div class="toolbar"><span class="count" role="status">${esc(t("n_results", { n: xs.length.toLocaleString(locale()) }))}</span>
    <button class="btn filter-btn" data-open-sheet>${ICON.filter}${esc(t("filters"))}${nf ? ` <span class="badge-n">${nf}</span>` : ""}</button>
    <label class="sr-only" for="sort">${esc(t("sort"))}</label><select id="sort" data-f="sort">${SORTS.filter((s) => s !== "rel" || f.q).map((s) => `<option value="${s}"${f.sort === s ? " selected" : ""}>${esc(t("sort_" + s))}</option>`).join("")}</select></div>
    ${activeChips(f)}
    ${xs.length ? `<div class="grid" id="grid">${xs.slice(0, S.shown).map(card).join("")}</div><div class="sentinel" id="sentinel"></div>`
      : empty("🔎", t("no_results"), esc(t(f.all ? "no_results_tip" : "no_results_all")), f.all ? "" : `<button class="btn" data-f-all>${esc(t("f_all"))}</button>`)}`;
}
function refreshResults(keepFilters) {
  const f = filterState();
  const box = $("#results");
  if (!box) return render();
  box.innerHTML = resultsHtml(f);
  if (!keepFilters) { const side = $("#fside"); if (side) side.innerHTML = filtersHtml(f); const sb = $("#fsheet-body"); if (sb) sb.innerHTML = filtersHtml(f); }
  const go = $("#sheet-go"); if (go) go.textContent = t("show_n", { n: results(f).length.toLocaleString(locale()) });
  observeMore();
}
let io = null;
function observeMore() {
  io?.disconnect();
  const s = $("#sentinel");
  if (!s) return;
  io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    const xs = S.results || [], grid = $("#grid");
    if (!grid || S.shown >= xs.length) return;
    grid.insertAdjacentHTML("beforeend", xs.slice(S.shown, S.shown + PAGE).map(card).join(""));
    S.shown += PAGE;
  }, { rootMargin: "900px" });
  io.observe(s);
}

// ----- product -----
async function loadHistory(id) {
  const k = shardOf(id);
  if (!S.hist.has(k)) S.hist.set(k, getJSON(`data/h/${k}.json`).catch(() => ({})));
  return (await S.hist.get(k))[id];
}
function productView(id) {
  if (S.loading) return `<div class="pd"><div class="pd-media sk"></div><div><div class="sk" style="height:28px;width:80%"></div><div class="sk sk-line" style="width:40%;margin-top:12px"></div><div class="sk" style="height:140px;margin-top:16px;border-radius:14px"></div></div></div>`;
  const x = S.byId.get(id);
  if (!x) return empty("🫥", t("not_found"), esc(t("not_found_tip")), `<a class="btn" href="#/">${esc(t("home"))}</a>`);
  const [st, stText] = stateOf(x), tracked = days(x.f, S.D.date), sib = siblings(x).sort((a, b) => a.p - b.p);
  const watch = (S.D.watch || []).find((w) => w.id === x.id);
  const sv = isSaved(x.id), stIcon = { now: ICON.check, oos: ICON.ban, old: ICON.clock, unv: ICON.warn, own: ICON.check }[st];
  const vInfo = { genuine_low: ["good", "✅"], genuine: ["good", "✅"], minor: ["neutral", "➖"], misleading: ["bad", "⚠️"], insufficient_history: ["warn", "⏳"], unconfirmed: ["warn", "❔"], none: ["neutral", "•"] }[x.v] || ["neutral", "•"];
  const confN = { low: 1, medium: 2, high: 3 }[x.cf] || 1;
  const similar = S.C.filter((y) => y.id !== x.id && y.k === x.k && y.deal && (x.b ? y.b === x.b : true)).sort((a, b) => b.pct - a.pct).slice(0, 12);
  const sim2 = similar.length >= 4 ? similar : S.C.filter((y) => y.id !== x.id && y.k === x.k && y.deal).sort((a, b) => b.pct - a.pct).slice(0, 12);
  const allRows = [x, ...sib].sort((a, b) => (a.cur === b.cur ? a.p - b.p : b.cur - a.cur));
  return `<nav class="crumbs" aria-label="${esc(t("breadcrumb"))}"><a href="#/">${esc(t("home"))}</a><span>/</span><a href="${href("/browse", { k: x.k })}">${esc(catName(x.k))}</a>${x.b ? `<span>/</span><a href="${href("/browse", { k: x.k, b: x.b })}">${esc(x.b)}</a>` : ""}</nav>
  <div class="pd">
    <div class="pd-side"><div class="pd-media">${x.i ? `<img src="${esc(thumb(x.i, 800))}" alt="${esc(nm(x))}">` : `<div class="noimg">${CAT_E[x.k] || "📦"}</div>`}</div></div>
    <div>
      <h1>${esc(nm(x))}</h1>${lang === "ar" && x.na ? `<div class="alt">${esc(x.n)}</div>` : x.na && lang === "en" ? `<div class="alt" dir="rtl" lang="ar">${esc(x.na)}</div>` : ""}
      <div class="meta-line"><a href="${href("/browse", { r: x.r })}">${esc(rname(x.r))}</a>${x.st ? `<span>${esc(x.st)}</span>` : ""}${x.b ? `<a href="${href("/browse", { b: x.b })}">${esc(x.b)}</a>` : ""}<span>${esc(x.c || catName(x.k))}</span></div>
      <div class="buy">
        <div class="state ${st}">${stIcon}<span>${esc(stText)}</span></div>
        <div><div class="big">${x.cur || x.r === "manual" ? "" : `<small>${esc(t(x.s && !x.old ? "unverified" : "lastprice"))} </small>`}${kdh(x.p)}</div>
          <div class="prices" style="margin-top:6px;display:flex;gap:10px;flex-wrap:wrap;align-items:baseline">${x.w && !x.bad ? `<span class="was">${kd(x.w)}</span>${pctBadgeInline(x)}` : ""}
          ${x.pp ? `<span class="small muted">${esc(t("prev_was", { p: kd(x.pp), d: fmtDate(x.pd) }))}</span>${delta(x) || (x.drop ? `<span class="delta down">▼ ${x.drop}%</span>` : `<span class="delta up">▲ ${x.rise}%</span>`)}` : ""}</div>
          ${x.un?.length ? `<div class="small" style="margin-top:6px">${x.un.map((u) => `<b>${kd(u.value)}</b> / ${esc(t("per_" + u.per))}`).join(" · ")}</div>` : ""}</div>
        ${x.k === "energy" ? `<div class="state old">🔞 <span>${esc(t("energynote"))}</span></div>` : ""}
        <div class="row">${x.u ? `<a class="btn primary" href="${esc(x.u)}" target="_blank" rel="noopener">${esc(t("open_at", { r: rname(x.r) }))} ${ICON.ext}</a>` : ""}
          <button class="btn" data-save="${esc(x.id)}" aria-pressed="${sv}">${ICON.heart} ${esc(t(sv ? "saved" : "save"))}</button></div>
        <form class="row" id="alertf" data-id="${esc(x.id)}"><label class="sr-only" for="tgt">${esc(t("target"))}</label>
          <input class="input" id="tgt" name="target" inputmode="decimal" required pattern="[0-9]+([.,][0-9]{1,3})?" style="flex:1 1 120px" value="${watch?.target ?? (x.p * 0.9).toFixed(3)}" aria-describedby="alertmsg">
          <button class="btn">${ICON.bell} ${esc(t(watch ? "alert_update" : "alert_set"))}</button></form>
        <div class="small muted" id="alertmsg" role="status">${watch ? esc(t("alert_on", { p: kd(watch.target) })) : esc(t("alert_tip"))}</div>
        ${x.dl != null && x.r !== "manual" ? `<div class="small muted">${esc(t("delivery"))}: ${x.dl === 0 ? esc(t("free")) : kd(x.dl)} · ${esc(t("total"))} ${kd(x.p + (x.dl || 0))}</div>` : ""}
      </div>
    </div>
    <section class="panel pd-full"><div class="section-head"><div><h2>${esc(t("history"))}</h2><p class="sub" id="histsub">${esc(t("tracking_since", { d: fmtDate(x.f), n: tracked }))}</p></div>
      <div class="seg" role="group" aria-label="${esc(t("range"))}">${[["1m", 30], ["3m", 90], ["6m", 182], ["1y", 365], ["all", 1e5]].map(([k, n]) => `<button data-range="${n}" aria-pressed="${(S.range || 1e5) === n}">${esc(t("r_" + k))}</button>`).join("")}</div></div>
      <div id="chart"><div class="sk" style="height:240px"></div></div>
      <dl class="kv" style="margin-top:14px"><div><dt>${esc(t("lowest"))}</dt><dd>${kd(x.lo)}<small>${esc(fmtDate(x.ld))}</small></dd></div>
        <div><dt>${esc(t("highest"))}</dt><dd>${kd(x.hi)}</dd></div>
        <div><dt>${esc(t("tracked"))}</dt><dd>${tracked} ${esc(t("days"))}<small id="coverage"></small></dd></div>
        <div><dt>${esc(t("cur_since"))}</dt><dd>${esc(fmtDate(x.pd))}</dd></div></dl>
      <details style="margin-top:12px"><summary class="small">${esc(t("as_table"))}</summary><div class="tscroll" id="histtable"></div></details>
    </section>
    <section class="panel pd-full"><h2 style="margin-bottom:12px">${esc(t("authenticity"))}</h2>
      <div class="verdict"><div class="vi ${vInfo[0]}" aria-hidden="true">${vInfo[1]}</div><div><h3>${esc(t("v_" + x.v))}</h3><p class="sub">${esc(t("vx_" + x.v, { n: S.D.rules?.min_observed ?? 14, m: S.D.rules?.misleading_days ?? 90 }))}</p>
        <div class="small" style="margin-top:8px">${esc(t("confidence"))}: <b>${esc(t("conf_" + x.cf))}</b></div><div class="meter" aria-hidden="true">${[1, 2, 3].map((n) => `<i class="${n <= confN ? "on" : ""}"></i>`).join("")}</div></div></div>
      <ul class="list-plain">${x.cp ? `<li>${esc(t("claimed", { n: x.cp }))}</li>` : ""}${x.rp != null ? `<li>${esc(t("real_vs", { n: x.rp, p: kd(x.rf) }))}</li>` : ""}
        ${x.fl.filter((g) => g !== "not_current").map((g) => `<li>⚠️ ${esc(t("fl_" + g))}</li>`).join("")}<li>${esc(t("conf_why"))}</li></ul></section>
    ${allRows.length > 1 ? `<section class="panel pd-full"><h2>${esc(t("compare_stores"))}</h2><p class="sub">${esc(t(x.r === "akelny" ? "compare_akelny" : "compare_model"))}</p><div class="tscroll" style="margin-top:8px"><table>
      <thead><tr><th>${esc(t("store"))}</th><th>${esc(t("price"))}</th><th>${esc(t("total"))}</th><th></th></tr></thead><tbody>
      ${allRows.map((y, i) => `<tr class="${i === 0 && y.cur ? "best" : ""}"><td>${y.id === x.id ? "<b>" : `<a href="${pLink(y)}">`}${esc(rname(y.r))}${y.st ? " · " + esc(y.st) : ""}${y.id === x.id ? "</b>" : "</a>"}${y.cur ? "" : ` <span class="tag bad">${esc(t(y.s ? "tag_unv" : "tag_oos"))}</span>`}</td>
        <td class="num"><b>${kd(y.p)}</b></td><td class="num">${y.dl != null ? kd(y.p + (y.dl || 0)) : "–"}</td><td><a href="${esc(y.u)}" target="_blank" rel="noopener" aria-label="${esc(t("open_at", { r: rname(y.r) }))}">${ICON.ext.replace("<svg", '<svg width="16" height="16"')}</a></td></tr>`).join("")}</tbody></table></div></section>` : ""}
    <div class="pd-full">${section(esc(t("similar")), "", sim2, href("/browse", { k: x.k, deals: 1 }))}</div>
  </div>`;
}
const pctBadgeInline = (x) => (x.pct && !x.bad && x.s ? `<span class="tag ${x.ver ? "good" : ""}" title="${esc(x.ver ? t("pct_ver") : t("pct_claim"))}">−${x.pct}% ${esc(x.ver ? t("verified") : t("store_claim"))}</span>` : "");
async function productAfter(id) {
  const x = S.byId.get(id);
  if (!x) return;
  viewed(id);
  const h = await loadHistory(id);
  if (!$("#chart") || location.hash.indexOf(encodeURIComponent(id)) < 0) return;
  let pts = h?.h?.length ? h.h : [[x.f, x.p, x.w]];
  if (x.r === "manual") pts = h?.h || pts;
  const end = x.s && !x.old ? S.D.date : h?.s || pts[pts.length - 1][0];
  const all = daily(pts, end), from = new Date(Date.parse(end) - (S.range || 1e5) * DAY).toISOString().slice(0, 10);
  const ser = all.filter((s) => s.d >= from);
  const draw = () => renderChart($("#chart"), ser.length ? ser : all, { fmtPrice: (v, short) => (short ? (+v).toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2) : kd(v)), fmtDate,
    labels: { aria: t("chart_aria", { n: nm(x) }), price: t("price"), was: t("store_was"), low: t("lowest") } });
  draw();
  S.redraw = draw;
  if (h) {
    const cov = Math.round((h.d / (days(h.f, h.s) + 1)) * 100);
    $("#coverage").textContent = t("seen_pct", { n: Math.min(100, cov) });
  }
  $("#histtable").innerHTML = `<table><thead><tr><th>${esc(t("date"))}</th><th>${esc(t("price"))}</th><th>${esc(t("store_was"))}</th></tr></thead><tbody>${[...pts].reverse().map((p) => `<tr><td>${esc(fmtDate(p[0]))}</td><td class="num">${kd(p[1])}</td><td class="num">${p[2] ? kd(p[2]) : "–"}</td></tr>`).join("")}</tbody></table>`;
}

// ----- what changed -----
function changesView() {
  if (S.loading) return `<div class="sk" style="height:30px;width:240px"></div><div class="rows" style="margin-top:16px">${Array.from({ length: 6 }, () => '<div class="sk" style="height:72px;border-radius:14px"></div>').join("")}</div>`;
  const CH = S.CH;
  if (!CH) return `<div class="page-head"><h1>${esc(t("changes"))}</h1></div>${empty("🗓️", t("ch_none"), esc(t("ch_none_tip")))}`;
  const tab = params().get("t") || "dropped";
  const get = (ids) => ids.map((id) => S.byId.get(id)).filter(Boolean);
  const lists = { dropped: get(CH.dropped).sort((a, b) => b.drop - a.drop), new: get(CH.new).sort((a, b) => b.pct - a.pct), raised: get(CH.raised).sort((a, b) => b.rise - a.rise), expired: CH.expired };
  const priceCell = (x) => `${x.pp ? `<span class="was">${kd(x.pp)}</span><br>` : ""}<b class="num">${kd(x.p)}</b><br>${x.drop ? `<span class="delta down">▼ ${x.drop}%</span>` : x.rise ? `<span class="delta up">▲ ${x.rise}%</span>` : x.pct ? `<span class="tag">−${x.pct}%</span>` : ""}`;
  const body = tab === "expired" ? lists.expired.map((e) => row({ ...e, ...(S.byId.get(e.id) ? {} : {}) }, `<span class="was">${kd(e.last)}</span><br><span class="tag ${e.gone ? "bad" : "warn"}">${esc(t(e.gone ? "ch_gone" : "tag_oos"))}</span>`))
    : lists[tab].map((x) => row(x, priceCell(x) + (tab === "raised" && x.pct === 0 && x.pp ? "" : "")));
  const n = (k) => (k === "unchanged" ? CH.unchanged : (CH[k] || []).length).toLocaleString(locale());
  return `<div class="page-head"><div><h1>${esc(t("changes"))}</h1><p class="sub">${esc(t("ch_sub", { a: fmtDate(CH.since), b: fmtDate(CH.date), n: CH.observed.length }))}</p></div></div>
    <div class="hero" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">${[["dropped", "good"], ["new", ""], ["raised", "bad"], ["expired", "bad"], ["unchanged", ""]].map(([k, c]) => `<a class="stat" href="#/changes?t=${k === "unchanged" ? tab : k}"${k === "unchanged" ? ' aria-disabled="true"' : ""}><div class="v ${c} num">${n(k)}</div><div class="l">${esc(t("ch_" + k))}</div></a>`).join("")}</div>
    <div class="tabs" role="tablist">${["dropped", "new", "raised", "expired"].map((k) => `<button role="tab" aria-selected="${k === tab}" data-chtab="${k}">${esc(t("ch_" + k))}<span class="n">${n(k)}</span></button>`).join("")}</div>
    <p class="sub" style="margin:-4px 0 12px">${esc(t("chx_" + tab))}</p>
    <div class="rows">${body.slice(0, 300).join("") || empty("✨", t("ch_empty"))}</div>
    ${body.length > 300 ? `<p class="sub">${esc(t("first_n", { n: 300, m: body.length }))}</p>` : ""}`;
}

// ----- personal -----
function savedView() {
  if (S.loading) return `<div class="grid">${skelCards(8)}</div>`;
  const tab = params().get("tab") || "saved";
  const ids = tab === "viewed" ? prefs.viewed : prefs.saved, xs = ids.map((id) => S.byId.get(id)).filter(Boolean), gone = ids.length - xs.length;
  return `<div class="page-head"><h1>${esc(t(tab === "viewed" ? "h_seen" : "saved_title"))}</h1></div>
    <div class="tabs" role="tablist">${["saved", "viewed"].map((k) => `<button role="tab" aria-selected="${k === tab}" data-savedtab="${k}">${esc(t(k === "viewed" ? "h_seen" : "saved_title"))}<span class="n">${(k === "viewed" ? prefs.viewed : prefs.saved).length}</span></button>`).join("")}</div>
    ${xs.length ? `<div class="grid">${xs.map(card).join("")}</div>` : empty(tab === "viewed" ? "👀" : "🤍", t(tab === "viewed" ? "seen_empty" : "saved_empty"), esc(t(tab === "viewed" ? "seen_empty_tip" : "saved_empty_tip")))}
    ${gone ? `<p class="sub">${esc(t("saved_gone", { n: gone }))}</p>` : ""}
    ${tab === "viewed" && xs.length ? `<button class="btn" data-clear-viewed style="margin-top:16px">${esc(t("clear_viewed"))}</button>` : ""}`;
}
function forYouView() {
  if (S.loading) return `<div class="grid">${skelCards(12)}</div>`;
  const xs = forYou();
  return `<div class="page-head"><div><h1>${esc(t("h_foryou"))}</h1><p class="sub">${esc(t("foryou_how"))}</p></div><a class="btn" href="#/you">${esc(t("set_favs"))}</a></div>
    ${xs.length ? `<div class="grid">${xs.slice(0, 120).map(card).join("")}</div>` : empty("✨", t("foryou_empty"))}`;
}
function youView() {
  if (S.loading) return `<div class="sk" style="height:200px;border-radius:14px"></div>`;
  const rs = Object.entries(S.D.retailers || {}).filter(([k, r]) => r.enabled !== false && k !== "manual");
  const seg = (name, cur, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-${name}="${v}" aria-pressed="${cur === v}">${esc(l)}</button>`).join("")}</div>`;
  return `<div class="page-head"><h1>${esc(t("you"))}</h1></div><div class="you">
    <section class="panel"><h2>${esc(t("fav_cats"))}</h2><p class="sub" style="margin-bottom:12px">${esc(t("fav_tip"))}</p><div class="pills">${CATS.filter(([k]) => k !== "restaurants").map(([k, e]) => `<button class="pill" data-favk="${k}" aria-pressed="${prefs.favK.includes(k)}">${e} ${esc(catName(k))}</button>`).join("")}</div></section>
    <section class="panel"><h2>${esc(t("fav_stores"))}</h2><p class="sub" style="margin-bottom:12px">${esc(t("fav_tip"))}</p><div class="pills">${rs.map(([k]) => `<button class="pill" data-favr="${k}" aria-pressed="${prefs.favR.includes(k)}">${esc(rname(k))}</button>`).join("")}</div></section>
    <nav class="menu" aria-label="${esc(t("you"))}">
      <a href="#/saved"><span class="ce">🤍</span>${esc(t("saved_title"))}<small>${prefs.saved.length}</small>${ICON.chev}</a>
      <a href="#/foryou"><span class="ce">✨</span>${esc(t("h_foryou"))}${ICON.chev}</a>
      <a href="#/watch"><span class="ce">🎯</span>${esc(t("watch"))}<small>${(S.D.watch || []).length}</small>${ICON.chev}</a>
      <a href="#/prices"><span class="ce">🧾</span>${esc(t("prices"))}${ICON.chev}</a>
      <a href="#/compare"><span class="ce">⚖️</span>${esc(t("compare"))}${ICON.chev}</a>
    </nav>
    <nav class="menu" aria-label="${esc(t("more"))}">
      <a href="#/restaurants"><span class="ce">🍽️</span>${esc(t("c_restaurants"))}<small>${(S.D.dining || []).length}</small>${ICON.chev}</a>
      <a href="#/flyers"><span class="ce">📰</span>${esc(t("flyers"))}<small>${(S.D.flyers || []).length}</small>${ICON.chev}</a>
      <a href="#/coupons"><span class="ce">🏷️</span>${esc(t("coupons"))}<small>${(S.D.coupons || []).length}</small>${ICON.chev}</a>
      <a href="#/sources"><span class="ce">📡</span>${esc(t("sources"))}${ICON.chev}</a>
      ${S.installEvt ? `<button data-install><span class="ce">📲</span>${esc(t("install"))}</button>` : ""}
    </nav>
    <section class="panel"><h2 style="margin-bottom:12px">${esc(t("appearance"))}</h2>
      <div style="display:grid;gap:12px"><div>${seg("theme", prefs.theme, [["system", t("th_system")], ["light", t("th_light")], ["dark", t("th_dark")]])}</div><div>${seg("lang", lang, [["en", "English"], ["ar", "العربية"]])}</div></div>
      <p class="sub" style="margin-top:12px">${esc(t("sync_note"))}</p></section>
    <section class="panel"><h2>${esc(t("account"))}</h2><p class="sub" style="margin-bottom:12px">${esc(t("account_note"))}</p><form method="post" action="/logout" class="logout"><button class="btn">${esc(t("logout"))}</button></form></section>
  </div>`;
}
function compareView() {
  if (S.loading) return "";
  const groups = new Map();
  for (const x of S.C) {
    if (!x.cur) continue;
    if (x.r === "akelny") { const k = "a:" + x.id.split(":")[1]; (groups.get(k) || groups.set(k, []).get(k)).push(x); }
    else if (x.cm) { const k = "m:" + [x.id, ...x.cm.map((c) => c[0])].sort().join("|"); (groups.get(k) || groups.set(k, []).get(k)).push(x); }
  }
  const gs = [...groups.values()].filter((g) => g.length > 1).map((g) => g.sort((a, b) => a.p - b.p)).map((g) => [g, (g[g.length - 1].p - g[0].p) / g[g.length - 1].p]).filter(([, s]) => s > 0.01).sort((a, b) => b[1] - a[1]);
  return `<div class="page-head"><div><h1>${esc(t("compare"))}</h1><p class="sub">${esc(t("compare_sub"))}</p></div></div>
    <div class="rows">${gs.slice(0, 150).map(([g, s]) => `<div class="panel" style="padding:12px"><div class="rowi" style="border:0;padding:0">${g[0].i ? `<img src="${esc(thumb(g[0].i, 160))}" alt="" loading="lazy">` : `<div class="noimg">${CAT_E[g[0].k]}</div>`}<div class="t"><div><a href="${pLink(g[0])}">${esc(nm(g[0]))}</a></div><div>${esc(t("save_up", { n: Math.round(s * 100), p: kd(g[g.length - 1].p - g[0].p) }))}</div></div></div>
      <div class="pills" style="margin-top:8px">${g.slice(0, 8).map((y, i) => `<a class="pill" href="${pLink(y)}"${i === 0 ? ' aria-pressed="true"' : ""}>${esc(y.st || rname(y.r))} · <b class="num">${kd(y.p)}</b></a>`).join("")}</div></div>`).join("") || empty("⚖️", t("compare_none"))}</div>`;
}
function restaurantsView() {
  const ds = S.D?.dining || [], bank = params().get("bank") || "";
  const banks = [...new Set(ds.map((d) => d.source || "burgan"))];
  const name = { burgan: "Burgan", boubyan: "Boubyan", nbk: "NBK", kfh: "KFH" };
  return `<div class="page-head"><div><h1>🍽️ ${esc(t("c_restaurants"))}</h1><p class="sub">${esc(t("diningnote"))}</p></div></div>
    <div class="seg" style="margin-bottom:14px">${["", ...banks].map((b) => `<button data-bank="${b}" aria-pressed="${bank === b}">${esc(b ? name[b] || b : t("all"))}</button>`).join("")}</div>
    <div class="dining">${ds.filter((d) => !bank || (d.source || "burgan") === bank).map((d) => `<article class="dcard"><div class="bank">${esc(name[d.source || "burgan"] || d.source)}</div><h3>${esc(lang === "ar" && d.name_ar ? d.name_ar : d.name)}</h3>
      <div class="off">${esc(d.offer)}</div>${d.code ? `<div>${esc(t("code"))}: <code>${esc(d.code)}</code></div>` : ""}<div class="small muted">${d.until ? esc(t("until", { d: fmtDate(d.until) })) + " · " : ""}${esc(d.eligibility || "")}</div>
      ${d.url ? `<a class="small" href="${esc(d.url)}" target="_blank" rel="noopener">${esc(t("details"))} ↗</a>` : ""}</article>`).join("") || empty("🍽️", t("none_now"))}</div>`;
}
function flyersView() {
  const fs = S.D?.flyers || [];
  return `<div class="page-head"><div><h1>📰 ${esc(t("flyers"))}</h1><p class="sub">${esc(t("flyersnote"))}</p></div></div>
    <div class="rows">${fs.map((f) => `<a class="rowi" href="${esc(f.url)}" target="_blank" rel="noopener"><div class="noimg">📰</div><div class="t"><div>${esc(f.title)}</div><div>${esc(f.store)} · ${esc(t("until", { d: fmtDate(f.until) }))}</div></div><div class="p">${ICON.ext.replace("<svg", '<svg width="18" height="18"')}</div></a>`).join("") || empty("📰", t("none_now"))}</div>`;
}
function couponsView() {
  const cs = S.D?.coupons || [];
  return `<div class="page-head"><div><h1>🏷️ ${esc(t("coupons"))}</h1><p class="sub">${esc(t("coupons_sub"))}</p></div></div>
    <div class="dining">${cs.map((c) => `<article class="dcard"><div class="bank">${esc(rname(c.retailer))}</div><div class="off"><code style="font-size:16px">${esc(c.code)}</code></div><div class="small">${esc(c.note || "")}</div>
      <div class="small muted">${esc(c.auto ? t("auto_found", { d: fmtDate(c.last_seen) }) : t("added_by_you"))}${c.expires ? " · " + esc(t("until", { d: fmtDate(c.expires) })) : ""}</div><button class="btn" data-copy="${esc(c.code)}">${esc(t("copy"))}</button></article>`).join("") || empty("🏷️", t("nocoupons"))}</div>`;
}
const UNTRACKED = [["Balek", "بالك", "Contract: terms forbid automated collection without written permission"], ["Talabat", "طلبات", "Contract: terms forbid robots, crawlers and scraping"],
  ["Tilga", "تيلقا", "Contract: terms forbid data mining, robots and extraction tools"], ["Grand Hyper (direct)", "جراند هايبر", "Contract: content may be stored only on your own device. Its prices still appear via Akelny"],
  ["Eureka", "يوريكا", "Contract: personal browsing only, copying forbidden"], ["6thStreet / aivi", "6th Street / aivi", "Contract: copying forbidden without written consent"],
  ["Sweet Store", "سويت ستور", "Contract: copying forbidden"], ["ads21 flyer images", "صور نشرات ads21", "Contract: personal viewing only, so flyer images are not read (links still shown)"],
  ["Tsawq, Centrepoint, H&M, Lulu (direct), Warba Bank", "تسوق، سنتربوينت، إتش آند إم، لولو، بنك وربة", "Bot wall for every automated client (not bypassed). Lulu prices still appear via Akelny"],
  ["Jarir, Max", "جرير، ماكس", "Terms could not be checked automatically: not added"], ["Deliveroo", "ديليفرو", "Menus need a location API that robots.txt disallows"],
  ["Carrefour, Namshi", "كارفور، نمشي", "Unreachable during testing"], ["Mirage Hypermarket", "ميراج", "Shows no discounts, nothing to judge"]];
function sourcesView() {
  if (S.loading) return "";
  const rs = S.D.retailers || {};
  return `<div class="page-head"><div><h1>📡 ${esc(t("sources"))}</h1><p class="sub">${esc(t("sources_sub", { g: fmtTime(S.D.generated), m: S.D.mode }))}</p></div></div>
    <div class="panel tscroll"><table><thead><tr><th>${esc(t("store"))}</th><th>${esc(t("status"))}</th><th>${esc(t("items"))}</th><th>${esc(t("checked"))}</th><th class="desk-only">${esc(t("delivery"))}</th></tr></thead><tbody>
    ${Object.entries(S.D.status || {}).map(([k, s]) => `<tr><td><b>${esc(rname(k))}</b>${rs[k]?.coverage ? `<div class="small muted desk-only">${esc(rs[k].coverage)}</div>` : ""}</td><td>${s.status === "ok" ? `<span class="tag good">✓ ${esc(t("ok"))}</span>` : s.status === "skipped" ? `<span class="tag warn">⏸ ${esc(t("skipped"))}</span>` : s.status === "empty" ? `<span class="tag">–</span>` : `<span class="tag bad">✕ ${esc(t("error"))}</span>`}${s.error ? `<div class="small muted">${esc(s.error)}</div>` : ""}</td>
      <td class="num">${(s.count || 0).toLocaleString(locale())}</td><td>${esc(fmtDate(s.checked))}</td><td class="small muted desk-only">${esc(rs[k]?.delivery_note || "")}</td></tr>`).join("")}</tbody></table></div>
    <section class="panel" style="margin-top:14px"><h2>${esc(t("untracked"))}</h2><div class="tscroll"><table><tbody>${UNTRACKED.map((u) => `<tr><td><b>${esc(lang === "ar" ? u[1] : u[0])}</b></td><td class="small muted">${esc(u[2])}</td></tr>`).join("")}</tbody></table></div></section>
    <p class="sub" style="margin-top:12px">${esc(t("rules", { n: S.D.rules?.min_observed, m: S.D.rules?.misleading_days, c: Math.round((S.D.rules?.min_coverage || 0) * 100) }))}</p>`;
}

// ----- watchlist (config/watchlist.json in GitHub via /api/watchlist; the alert runs in GitHub Actions) -----
const localWatch = () => { try { return JSON.parse(store.get("watch") || "[]"); } catch { return []; } };
async function saveWatch(mutator) {
  try {
    const cur = await api("watchlist");
    const res = await api("watchlist", { method: "PUT", body: JSON.stringify({ sha: cur.sha, watch: mutator(cur.watch) }) });
    S.D.watch = res.watch.map((w) => ({ ...w, ...((S.D.watch || []).find((s) => (s.id || s.query || s.url) === (w.id || w.query || w.url)) || {}), target: w.target }));
    return t("synced");
  } catch (e) {
    if (e.status && ![404, 405, 502].includes(e.status)) return e.message;
    store.set("watch", JSON.stringify(mutator(localWatch())));
    return t("local");
  }
}
function watchView() {
  if (S.loading) return "";
  const server = S.D.watch || [], loc = localWatch().filter((l) => !server.some((s) => (s.id || s.query) === (l.id || l.query)));
  const item = (w, src) => { const x = S.byId.get(w.best?.id || w.id);
    return `<div class="rowi">${x?.i ? `<img src="${esc(thumb(x.i, 160))}" alt="" loading="lazy">` : `<div class="noimg">🎯</div>`}<div class="t"><div>${x ? `<a href="${pLink(x)}">${esc(w.label || w.query || w.id)}</a>` : esc(w.label || w.query || w.id || w.url)}</div>
      <div>${esc(t("target"))}: ${w.target ? kd(+w.target) : "–"}${w.best ? ` · ${esc(t("now"))} <b>${kd(w.best.price)}</b> ${esc(rname(w.best.retailer))}` : w.matches ? " · " + esc(t("nomatch")) : ""}${w.error ? ` · <span style="color:var(--rise)">${esc(w.error)}</span>` : ""}</div></div>
      <div class="p act">${w.hit ? `<span class="tag good">${esc(t("hit"))}</span>` : ""}<button class="btn" data-unwatch="${esc(src + "|" + (w.id || w.query || w.url))}">${esc(t("remove"))}</button></div></div>`; };
  return `<div class="page-head"><div><h1>🎯 ${esc(t("watch"))}</h1><p class="sub">${esc(t("watch_sub"))}</p></div></div>
    <div class="you"><section class="panel"><h2 style="margin-bottom:10px">${esc(t("addwatch"))}</h2><form class="stack" id="wf">
      <label>${esc(t("query"))}<input class="input" name="query" maxlength="120"></label><label>${esc(t("url"))}<input class="input" name="url" type="url"></label>
      <label>${esc(t("target"))}<input class="input" name="target" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,3})?"></label>
      <button class="btn primary">${esc(t("add"))}</button><span class="small muted" id="wmsg" role="status"></span></form></section>
    <section class="panel"><h2>${esc(t("run_title"))}</h2><p class="sub" style="margin-bottom:12px">${esc(t("run_sub"))}</p><div class="row" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-run="watch">${esc(t("runnow"))}</button><button class="btn" data-run="full">${esc(t("runfull"))}</button></div><p class="small muted" id="rmsg" role="status"></p></section>
    <div class="rows wide">${server.map((w) => item(w, "s")).join("")}${loc.map((w) => item(w, "l")).join("")}${server.length + loc.length ? "" : empty("🎯", t("watch_empty"))}</div></div>`;
}

// ----- my prices (config/manual_prices.json via /api/prices) and on-device receipt scanning -----
const localPrices = () => { try { return JSON.parse(store.get("prices") || "[]"); } catch { return []; } };
async function loadPrices() {
  try { S.P = await api("prices"); } catch { S.P = { sha: null, prices: localPrices(), local: true }; }
  if (route().path === "/prices") render();
}
async function savePrices(add, remove = null) {
  const next = [...(S.P.prices || []).filter((e, k) => k !== remove), ...add];
  if (!S.P.local) {
    try { S.P = await api("prices", { method: "PUT", body: JSON.stringify({ sha: S.P.sha, prices: next }) }); return t("synced"); }
    catch (e) { if (e.status && ![404, 405].includes(e.status)) return e.message; S.P.local = true; }
  }
  store.set("prices", JSON.stringify(next)); S.P.prices = next; return t("local");
}
function pricesView() {
  if (!S.P) { loadPrices(); return `<div class="sk" style="height:300px;border-radius:14px"></div>`; }
  const today = new Date().toISOString().slice(0, 10), stores = [...new Set((S.P.prices || []).map((e) => e.store))];
  const rows = (S.P.prices || []).map((e, k) => [e, k]).reverse().slice(0, 200), R = S.scanRows;
  return `<div class="page-head"><div><h1>🧾 ${esc(t("prices"))}</h1><p class="sub">${esc(t("pricesnote"))}</p></div></div>
  <div class="you"><section class="panel"><h2 style="margin-bottom:10px">${esc(t("add_price"))}</h2><form class="stack" id="pf">
    <label>${esc(t("pname"))}<input class="input" name="name" required maxlength="120"></label>
    <div class="form-row"><label>${esc(t("pstore"))}<input class="input" name="store" required maxlength="60" list="pstores"></label><label>${esc(t("pdate"))}<input class="input" name="date" type="date" value="${today}" max="${today}" required></label></div>
    <datalist id="pstores">${stores.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>
    <div class="form-row"><label>${esc(t("pprice"))}<input class="input" name="price" required inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,3})?"></label><label>${esc(t("pwas"))}<input class="input" name="was" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,3})?"></label></div>
    <div class="form-row"><label>${esc(t("pqty"))}<input class="input" name="qty" maxlength="40"></label><label>${esc(t("pnote"))}<input class="input" name="note" maxlength="200"></label></div>
    <button class="btn primary">${esc(t("add"))}</button><span class="small muted" id="pmsg" role="status"></span></form></section>
  <section class="panel"><h2>${esc(t("scan"))}</h2><p class="sub" style="margin-bottom:12px">${esc(t("scan_sub"))}</p>
    <label class="switch" style="justify-content:flex-start"><input type="checkbox" id="scanar"> ${esc(t("scanar"))}</label>
    <label class="btn primary block" style="margin-top:10px">📷 ${esc(t("scan_btn"))}<input type="file" id="receipt" accept="image/*" capture="environment" class="sr-only"></label>
    <p class="small muted" id="smsg" role="status"></p>
    ${R.length ? `<p class="sub">${esc(t("scanned"))}</p><form id="sf" class="stack"><div class="form-row"><label>${esc(t("pstore"))}<input class="input" name="store" required maxlength="60" list="pstores" value="${esc(R.store || "")}"></label>
      <label>${esc(t("pdate"))}<input class="input" name="date" type="date" value="${esc(R.date || today)}" max="${today}" required></label></div>
      <table><tbody>${R.map((r, k) => `<tr><td><input type="checkbox" name="use${k}" checked aria-label="${esc(t("use_line"))}"></td><td><input class="input" style="width:100%" name="n${k}" value="${esc(r.name)}" maxlength="120" aria-label="${esc(t("pname"))}"></td><td><input class="input" style="width:90px" name="p${k}" value="${r.price.toFixed(3)}" inputmode="decimal" aria-label="${esc(t("pprice"))}"></td></tr>`).join("")}</tbody></table>
      <button class="btn primary">${esc(t("savesel"))}</button></form>` : ""}</section>
  <section class="panel wide"><h2 style="margin-bottom:8px">${esc(t("recorded"))}</h2>${rows.length ? `<div class="tscroll"><table><tbody>${rows.map(([e, k]) => `<tr><td class="small">${esc(fmtDate(e.date))}</td><td><b>${esc(e.name)}</b>${e.qty ? ` · ${esc(e.qty)}` : ""}${e.source === "receipt" ? " 🧾" : ""}<div class="small muted">${esc(e.store)}</div></td><td class="num">${kd(e.price)}${e.was ? `<div class="was">${kd(e.was)}</div>` : ""}</td><td><button class="btn" data-delprice="${k}">${esc(t("remove"))}</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">${esc(t("noentries"))}</p>`}</section></div>`;
}

// ---------- router & shell ----------
const OLD = { today: "/", foryou: "/foryou", deals: "/browse", compare: "/compare", watch: "/watch", prices: "/prices", flyers: "/flyers", dining: "/restaurants", coupons: "/coupons", sources: "/sources" };
function route() {
  let h = location.hash.slice(1);
  if (OLD[h]) { history.replaceState(null, "", "#" + OLD[h]); h = OLD[h]; }
  const path = (h.split("?")[0] || "/").replace(/^(?!\/)/, "/");
  return { path, id: path.startsWith("/p/") ? decodeURIComponent(path.slice(3)) : null };
}
const VIEWS = { "/": homeView, "/browse": browseView, "/changes": changesView, "/saved": savedView, "/foryou": forYouView, "/you": youView, "/watch": watchView,
  "/prices": pricesView, "/compare": compareView, "/restaurants": restaurantsView, "/flyers": flyersView, "/coupons": couponsView, "/sources": sourcesView };
const NAV = [["/", "home", ICON.home], ["/browse", "browse", ICON.grid], ["/search", "search", ICON.search], ["/changes", "nav_changes", ICON.pulse], ["/you", "you", ICON.user]];
function shell() {
  const { path } = route(), sec = path.startsWith("/p/") ? "/browse" : ["/saved", "/foryou", "/watch", "/prices", "/compare", "/restaurants", "/flyers", "/coupons", "/sources"].includes(path) ? "/you" : path;
  $("#topnav").innerHTML = NAV.filter(([p]) => p !== "/search").map(([p, k]) => `<a href="#${p}"${sec === p ? ' aria-current="page"' : ""}>${esc(t(k === "nav_changes" ? "changes" : k))}</a>`).join("") + `<a href="#/saved"${path === "/saved" ? ' aria-current="page"' : ""}>${esc(t("saved_title"))}</a>`;
  $("#bottomnav").innerHTML = NAV.map(([p, k, ic]) => `<a href="#${p === "/search" ? "/browse?focus=1" : p}"${sec === p ? ' aria-current="page"' : ""}${p === "/search" ? " data-focus-search" : ""}>${ic}<span>${esc(t(k))}</span>${p === "/changes" && S.CH?.dropped?.length ? `<span class="dot">${Math.min(99, S.CH.dropped.length)}</span>` : ""}</a>`).join("");
  $("#lang").textContent = lang === "ar" ? "EN" : "ع";
  $("#lang").setAttribute("aria-label", lang === "ar" ? "English" : "العربية");
  $("#theme").innerHTML = document.documentElement.dataset.theme === "dark" ? ICON.sun : ICON.moon;
  $("#theme").setAttribute("aria-label", t("toggle_theme"));
  const q = $("#q");
  q.placeholder = t("search_ph");
  q.setAttribute("aria-label", t("search"));
  if (document.activeElement !== q) q.value = path === "/browse" ? filterState().q : "";
  $(".brand-name").textContent = t("title");
  $(".brand small").textContent = t("tagline");
}
function render() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.title = t("title");
  applyTheme();
  shell();
  const { path, id } = route();
  if (S.error && !S.D) { $("#main").innerHTML = empty("📡", t("load_fail"), esc(t("load_fail_tip")), `<button class="btn" data-reload>${esc(t("retry"))}</button>`); return; }
  const view = id ? () => productView(id) : VIEWS[path] || homeView;
  const banner = S.offline ? `<div class="banner">${esc(t("offline"))}</div>` : "";
  $("#main").innerHTML = `<div class="view">${banner}${view()}</div>`;
  $("#overlay").innerHTML = path === "/browse" && !S.loading ? sheetHtml() : "";
  document.body.classList.toggle("sheet-open", !!S.sheet);
  if (id && !S.loading) productAfter(id);
  if (path === "/browse") { observeMore(); if (params().get("focus") === "1") { setParams({}, true); $("#q").focus(); } }
}
let lastPath = "";
window.addEventListener("hashchange", () => {
  const p = location.hash.split("?")[0];
  if (p !== lastPath) { S.sheet = false; S.brandQ = ""; S.range = null; window.scrollTo({ top: 0 }); }
  lastPath = p;
  closeSuggest();
  const go = () => render();
  if (document.startViewTransition && p !== lastPathPrev && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const vt = document.startViewTransition(go);
    for (const pr of [vt.ready, vt.finished, vt.updateCallbackDone]) pr?.catch(() => {});  // skipped transitions are harmless
  } else go();
  lastPathPrev = p;
});
let lastPathPrev = "";

// ---------- search box with suggestions (WAI-ARIA combobox) ----------
let sugT = null;
function suggest(q) {
  if (!q.trim() || S.loading) return closeSuggest();
  buildIndex();
  const nq = normalize(q.trim()), out = [];
  for (const [k, e] of CATS) if (normalize(catName(k)).includes(nq) || normalize(T.en["c_" + k]).includes(nq) || normalize(T.ar["c_" + k]).includes(nq)) out.push({ type: "cat", k, e, label: catName(k) });
  const brands = new Map();
  for (const x of S.C) if (x.b && !brands.has(x.b) && normalize(x.b).startsWith(nq)) brands.set(x.b, 1);
  [...brands.keys()].slice(0, 3).forEach((b) => out.push({ type: "brand", label: b }));
  for (const [k] of Object.entries(S.D.retailers || {})) if (k !== "manual" && normalize(rname(k)).includes(nq)) out.push({ type: "store", k, label: rname(k) });
  const sc = S.idx.search(q) || new Map();
  const names = new Set(), top = [];
  for (const [i] of [...sc].sort((a, b) => b[1] - a[1] || S.C[b[0]].cur - S.C[a[0]].cur || S.C[b[0]].pct - S.C[a[0]].pct)) {
    const x = S.C[i], key = normalize(nm(x));  // one line per product, not one per store listing
    if (!x.cur || names.has(key)) continue;
    names.add(key); top.push(x);
    if (top.length === 6) break;
  }
  top.forEach((x) => out.push({ type: "item", x }));
  S.sugg = out; S.suggAt = -1;
  const box = $("#suggest");
  if (!out.length) { box.innerHTML = `<div class="sg-h">${esc(t("no_results"))}</div>`; box.hidden = false; $("#q").setAttribute("aria-expanded", "true"); return; }
  const mark = (s) => { const i = normalize(s).indexOf(nq); return i < 0 ? esc(s) : esc(s.slice(0, i)) + "<mark>" + esc(s.slice(i, i + q.trim().length)) + "</mark>" + esc(s.slice(i + q.trim().length)); };
  let html = "", last = "";
  out.forEach((o, i) => {
    const head = o.type === "item" ? t("products") : t("jump_to");
    if (head !== last) { html += `<div class="sg-h" role="presentation">${esc(head)}</div>`; last = head; }
    html += o.type === "item" ? `<div role="option" id="sg-${i}" data-sg="${i}" aria-selected="false">${o.x.i ? `<img src="${esc(thumb(o.x.i, 96))}" alt="">` : `<div class="sg-ico">${CAT_E[o.x.k]}</div>`}<div class="sg-t">${mark(nm(o.x))}<div class="sg-m">${esc(rname(o.x.r))}${o.x.cur ? "" : " · " + esc(t("tag_oos"))}</div></div><span class="sg-p">${kd(o.x.p)}</span></div>`
      : `<div role="option" id="sg-${i}" data-sg="${i}" aria-selected="false"><div class="sg-ico">${o.type === "cat" ? o.e : o.type === "brand" ? "🏷️" : "🏬"}</div><div class="sg-t">${mark(o.label)}<div class="sg-m">${esc(t("sg_" + o.type))}</div></div></div>`;
  });
  html += `<div role="option" id="sg-all" data-sg="all" aria-selected="false"><div class="sg-ico">${ICON.search.replace("<svg", '<svg width="18" height="18"')}</div><div class="sg-t">${esc(t("see_all_for", { q: q.trim() }))}<div class="sg-m">${esc(t("n_results", { n: [...sc.keys()].filter((i) => S.C[i].cur).length.toLocaleString(locale()) }))}</div></div></div>`;
  box.innerHTML = html; box.hidden = false;
  $("#q").setAttribute("aria-expanded", "true");
}
function closeSuggest() { const b = $("#suggest"); if (b) { b.hidden = true; $("#q").setAttribute("aria-expanded", "false"); $("#q").removeAttribute("aria-activedescendant"); } }
function pickSuggest(i) {
  const q = $("#q").value.trim();
  closeSuggest();
  if (i === "all" || i == null || !S.sugg[i]) { $("#q").blur(); location.hash = href("/browse", { q }); return; }
  const o = S.sugg[i];
  $("#q").value = ""; $("#q").blur();
  location.hash = o.type === "item" ? pLink(o.x) : o.type === "cat" ? (o.k === "restaurants" ? "#/restaurants" : href("/browse", { k: o.k })) : o.type === "brand" ? href("/browse", { b: o.label }) : href("/browse", { r: o.k });
}
function moveSuggest(d) {
  const opts = [...document.querySelectorAll("#suggest [role=option]")];
  if (!opts.length) return;
  S.suggAt = (S.suggAt + d + opts.length) % opts.length;
  opts.forEach((o, i) => o.setAttribute("aria-selected", i === S.suggAt));
  $("#q").setAttribute("aria-activedescendant", opts[S.suggAt].id);
  opts[S.suggAt].scrollIntoView({ block: "nearest" });
}

// ---------- events ----------
let toastT = null;
function toast(msg) {
  let el = $(".toast");
  if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.append(el); }
  el.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 3200);
}
document.addEventListener("click", async (e) => {
  const el = e.target.closest("button, [data-sg], a[data-focus-search]");
  if (!el) { if (!e.target.closest(".search-box")) closeSuggest(); return; }
  const d = el.dataset;
  if (d.sg != null) return pickSuggest(d.sg === "all" ? "all" : +d.sg);
  if (d.focusSearch != null) { e.preventDefault(); if (route().path !== "/browse") location.hash = "#/browse"; setTimeout(() => { $("#q").focus(); window.scrollTo({ top: 0 }); }, 60); return; }
  if (el.id === "lang") { lang = lang === "en" ? "ar" : "en"; prefs.lang = lang; savePrefs(); S.resultsKey = ""; return render(); }
  if (el.id === "theme") { prefs.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; savePrefs(); return render(); }
  if (el.id === "qclear") { $("#q").value = ""; closeSuggest(); if (route().path === "/browse") { setParams({ q: "", sort: "" }); refreshResults(); } return; }
  if (d.save) {
    e.preventDefault(); e.stopPropagation();
    toggle("saved", d.save);
    const on = isSaved(d.save);
    document.querySelectorAll(`[data-save="${CSS.escape(d.save)}"]`).forEach((b) => { b.setAttribute("aria-pressed", on); if (b.classList.contains("btn")) b.lastChild.textContent = " " + t(on ? "saved" : "save"); else b.setAttribute("aria-label", t(on ? "unsave" : "save")); });
    return toast(t(on ? "saved_toast" : "unsaved_toast"));
  }
  if (d.favk) { toggle("favK", d.favk); return render(); }
  if (d.favr) { toggle("favR", d.favr); return render(); }
  if (d.theme) { prefs.theme = d.theme; savePrefs(); return render(); }
  if (d.lang) { lang = prefs.lang = d.lang; savePrefs(); return render(); }
  if (d.range) { S.range = +d.range; document.querySelectorAll("[data-range]").forEach((b) => b.setAttribute("aria-pressed", b === el)); return productAfter(route().id); }
  if (d.chtab) { history.replaceState(null, "", "#/changes?t=" + d.chtab); return render(); }
  if (d.savedtab) { history.replaceState(null, "", "#/saved?tab=" + d.savedtab); return render(); }
  if (d.bank != null) { history.replaceState(null, "", "#/restaurants" + (d.bank ? "?bank=" + d.bank : "")); return render(); }
  if (d.openSheet != null) { S.sheet = true; render(); $("#fsheet")?.querySelector("input,button")?.focus(); return; }
  if (d.closeSheet != null) { S.sheet = false; S.keepShown = S.shown; return render(); }
  if (d.fd != null) { setParams({ d: +d.fd }); return refreshResults(); }
  if (d.fAll != null) { setParams({ all: true }); return refreshResults(); }
  if (d.unf) {
    const f = filterState(), v = d.v;
    const patch = d.unf === "*" ? { q: "", k: "", r: [], b: [], min: null, max: null, d: 0, all: false, deals: false, atl: false }
      : d.unf === "r" ? { r: f.r.filter((x) => x !== v) } : d.unf === "b" ? { b: f.b.filter((x) => x !== v) } : d.unf === "price" ? { min: null, max: null }
      : d.unf === "d" ? { d: 0 } : { [d.unf]: ["q", "k"].includes(d.unf) ? "" : false };
    setParams(patch);
    if (patch.q === "") $("#q").value = "";
    return d.unf === "k" || d.unf === "*" ? render() : refreshResults();
  }
  if (d.install != null && S.installEvt) { S.installEvt.prompt(); S.installEvt = null; return render(); }
  if (d.clearViewed != null) { prefs.viewed = []; savePrefs(); return render(); }
  if (d.reload != null) return location.reload();
  if (d.copy) { try { await navigator.clipboard.writeText(d.copy); toast(t("copied")); } catch { toast(d.copy); } return; }
  if (d.unwatch) {
    const key = d.unwatch.slice(2), match = (w) => (w.id || w.query || w.url) === key;
    el.disabled = true;
    if (d.unwatch[0] === "s") toast(await saveWatch((ws) => ws.filter((w) => !match(w)))); else store.set("watch", JSON.stringify(localWatch().filter((w) => !match(w))));
    S.D.watch = (S.D.watch || []).filter((w) => !match(w));
    return render();
  }
  if (d.delprice) { el.disabled = true; await savePrices([], +d.delprice); return render(); }
  if (d.run) {
    el.disabled = true;
    try { await api("run", { method: "POST", body: JSON.stringify({ mode: d.run }) }); $("#rmsg").textContent = t("ran"); } catch (er) { $("#rmsg").textContent = er.message; }
    el.disabled = false;
  }
});
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.id === "q") {
    clearTimeout(sugT);
    sugT = setTimeout(() => {
      suggest(el.value);
      if (route().path === "/browse") { setParams({ q: el.value.trim(), sort: "" }); refreshResults(); }
    }, 90);
    return;
  }
  if (el.dataset.brandq != null) { S.brandQ = el.value; el.nextElementSibling.innerHTML = brandChecks(filterState()); return; }
  if (el.dataset.f === "min" || el.dataset.f === "max") {
    clearTimeout(sugT);
    sugT = setTimeout(() => { const v = parseFloat(el.value.replace(",", ".")); setParams({ [el.dataset.f]: Number.isFinite(v) ? v : null }); refreshResults(true); }, 250);
  }
});
document.addEventListener("change", async (e) => {
  const el = e.target, f = el.dataset.f;
  if (f === "sort") { setParams({ sort: el.value }); return refreshResults(true); }
  if (f === "k") { setParams({ k: el.value }); S.keepShown = 0; return S.sheet ? refreshResults() : render(); }
  if (["deals", "atl", "all"].includes(f)) { setParams({ [f]: el.checked }); return refreshResults(); }
  if (f === "r" || f === "b") { const cur = filterState()[f]; setParams({ [f]: el.checked ? [...cur, el.value] : cur.filter((x) => x !== el.value) }); return refreshResults(); }
  if (el.id === "receipt" && el.files[0]) {
    const msg = $("#smsg"); msg.textContent = t("scanning");
    try {
      const { scanReceipt } = await import("./receipt.js");
      const r = await scanReceipt(el.files[0], $("#scanar").checked, (p) => { msg.textContent = `${t("scanning")} ${Math.round(p * 100)}%`; });
      S.scanRows = r.items; S.scanRows.date = r.date; render();
      if (!S.scanRows.length) $("#smsg").textContent = t("scanfail");
    } catch { msg.textContent = t("scanfail"); }
  }
});
document.addEventListener("keydown", (e) => {
  if (e.target.id === "q") {
    const open = !$("#suggest").hidden;
    if (e.key === "ArrowDown") { e.preventDefault(); if (!open) suggest(e.target.value); moveSuggest(1); }
    else if (e.key === "ArrowUp" && open) { e.preventDefault(); moveSuggest(-1); }
    else if (e.key === "Enter") { e.preventDefault(); const sel = $("#suggest [aria-selected=true]"); pickSuggest(open && sel ? (sel.dataset.sg === "all" ? "all" : +sel.dataset.sg) : "all"); }
    else if (e.key === "Escape") closeSuggest();
    return;
  }
  if (e.key === "Escape" && S.sheet) { S.sheet = false; render(); }
  if (e.key === "/" && !/input|textarea|select/i.test(e.target.tagName)) { e.preventDefault(); $("#q").focus(); }
});
document.addEventListener("focusin", (e) => { if (e.target.id === "q" && e.target.value.trim()) suggest(e.target.value); });
document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (form.classList.contains("logout")) return;  // real POST to /logout
  e.preventDefault();
  const fd = new FormData(form), num = (k) => { const v = String(fd.get(k) || "").replace(",", ".").trim(); return v ? Math.round(+v * 1000) / 1000 : undefined; };
  if (form.id === "alertf") {
    const x = S.byId.get(form.dataset.id), target = num("target");
    if (!(target > 0)) return;
    $("#alertmsg").textContent = t("saving");
    const msg = await saveWatch((ws) => [...ws.filter((w) => w.id !== x.id), { label: x.n.slice(0, 80), id: x.id, url: x.u, target }]);
    if (!(S.D.watch || []).some((w) => w.id === x.id)) (S.D.watch ||= []).push({ label: x.n.slice(0, 80), id: x.id, url: x.u, target });
    $("#alertmsg").textContent = `${t("alert_on", { p: kd(target) })} · ${msg}`;
    form.querySelector("button").lastChild.textContent = " " + t("alert_update");
  } else if (form.id === "wf") {
    const w = { label: (fd.get("query") || fd.get("url")).trim(), query: fd.get("query").trim() || undefined, url: fd.get("url").trim() || undefined, target: num("target") || null };
    if (!w.query && !w.url) return;
    const msg = await saveWatch((ws) => [...ws, w]);
    if (!(S.D.watch || []).some((x) => (x.query || x.url) === (w.query || w.url))) (S.D.watch ||= []).push(w);
    render(); $("#wmsg").textContent = msg;
  } else if (form.id === "pf") {
    const entry = { name: fd.get("name").trim(), store: fd.get("store").trim(), price: num("price"), was: num("was"), qty: fd.get("qty").trim() || undefined, date: fd.get("date"), note: fd.get("note").trim() || undefined, source: "manual" };
    if (!(entry.price > 0)) return;
    const msg = await savePrices([entry]); render(); $("#pmsg").textContent = msg;
  } else if (form.id === "sf") {
    const add = S.scanRows.map((r, k) => fd.get("use" + k) && { name: String(fd.get("n" + k)).trim(), store: fd.get("store").trim(), price: Math.round(+String(fd.get("p" + k)).replace(",", ".") * 1000) / 1000, date: fd.get("date"), source: "receipt" }).filter((x) => x && x.name && x.price > 0);
    const msg = await savePrices(add); S.scanRows = []; render(); $("#smsg").textContent = msg;
  }
});
// Broken product images: show the category icon instead (no inline handlers: the CSP forbids them).
document.addEventListener("error", (e) => {
  const im = e.target;
  if (im.tagName !== "IMG" || im.dataset.failed) return;
  im.dataset.failed = 1;
  const x = S.byId.get(decodeURIComponent((im.closest("article,.pd")?.querySelector("a.cover")?.getAttribute("href") || location.hash).split("/p/")[1] || ""));
  im.replaceWith(Object.assign(document.createElement("div"), { className: "noimg", textContent: CAT_E[x?.k] || "📦" }));
}, true);
let rz = null;
window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => S.redraw && $("#chart") && S.redraw(), 150); });
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); S.installEvt = e; if (route().path === "/you") render(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
lastPath = lastPathPrev = location.hash.split("?")[0];
load();
