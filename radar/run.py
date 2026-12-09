"""Daily job: fetch retailers, update price history, judge discounts, write dashboard data + summary.
Usage: python -m radar.run   (from the repo root)
"""
import datetime as dt
import json
import os
import statistics
import sys
import traceback

from radar import sources

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "docs", "data")
CONFIG = os.path.join(ROOT, "config")
MIN_DAYS = 14  # history needed before a discount can be called genuine or misleading


def load(path, default):
    try:
        with open(path, encoding="utf8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def save(path, obj):
    """One top-level key / list item per line: small git diffs for daily commits."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    dumps = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    if isinstance(obj, dict):
        body = "{\n" + ",\n".join(dumps(k) + ":" + (
            "[\n" + ",\n".join(map(dumps, v)) + "\n]" if isinstance(v, list) and v else dumps(v)) for k, v in obj.items()) + "\n}\n"
    else:
        body = "[\n" + ",\n".join(map(dumps, obj)) + "\n]\n" if obj else "[]\n"
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf8") as f:
        f.write(body)
    os.replace(tmp, path)  # atomic: a crash never leaves half-written history


# ---------- history ----------
def record(history, it, today):
    """history[id] = {"n": name, "r": retailer, "first": date, "seen": date, "h": [[date, price, was], ...]}
    A point is appended only when price or 'was' changes, so the file stays small."""
    h = history.setdefault(it["id"], {"n": it["name"], "r": it["retailer"], "first": today, "h": []})
    h["n"], h["seen"] = it["name"], today
    pt = [today, it["price"], it["was"]]
    if not h["h"] or h["h"][-1][1:] != pt[1:]:
        if h["h"] and h["h"][-1][0] == today:
            h["h"][-1] = pt
        else:
            h["h"].append(pt)


def daily_prices(h, today, days, skip_today=True):
    """Price in effect on each of the last `days` days, from change points. Days before tracking began are skipped."""
    t = dt.date.fromisoformat(today)
    first = dt.date.fromisoformat(h["first"])
    out = []
    for k in range(days, 0 if skip_today else -1, -1):
        d = t - dt.timedelta(days=k)
        if d < first:
            continue
        ds = d.isoformat()
        cur = None
        for p in h["h"]:
            if p[0] <= ds:
                cur = p
            else:
                break
        if cur:
            out.append((cur[1], cur[2]))
    return out


def judge(it, h, today):
    """Return analysis dict: verdict in {genuine, good, minor, misleading, unverified, none}."""
    tracked = (dt.date.fromisoformat(today) - dt.date.fromisoformat(h["first"])).days
    price, was = it["price"], it["was"]
    claimed = round((was - price) / was * 100, 1) if was else 0.0
    a = {"tracked_days": tracked, "claimed_pct": claimed, "real_pct": None, "ref": None, "low90": None, "flags": []}
    if was and claimed >= 80:
        a["flags"].append("implausible")  # e.g. 0.100 KD placeholder prices
    if tracked < MIN_DAYS:
        a["verdict"] = "unverified" if was else "none"
        a["score"] = claimed * 0.4
        return a
    last30 = [p for p, _ in daily_prices(h, today, 30)]
    last90 = [p for p, _ in daily_prices(h, today, 90)]
    ref = statistics.median(last30)
    low90 = min(last90)
    real = round((ref - price) / ref * 100, 1)
    a.update(ref=ref, low90=low90, real_pct=real)
    if was and was > max(last90) * 1.02:
        a["flags"].append("was_never_charged")
    prev = [p for p, _ in daily_prices(h, today, 90)][:-30]
    if prev and statistics.median(prev) < ref * 0.95:
        a["flags"].append("raised_before_sale")
    if was and all(w for _, w in daily_prices(h, today, 30)) and len(set(last30)) == 1 and abs(last30[0] - price) < 0.001:
        a["flags"].append("permanent_sale")
    if price <= low90 * 1.001 and real >= 5:
        v = "genuine"
    elif real >= 5:
        v = "good"
    elif claimed >= 10 and real < 3:
        v = "misleading"
    elif real > 0:
        v = "minor"
    else:
        v = "none"
    a["verdict"], a["score"] = v, max(real, 0) + (5 if v == "genuine" else 0)
    return a


def rankable(it):
    return it["in_stock"] and "implausible" not in it["a"]["flags"]


# ---------- cross-retailer comparison ----------
def compare(items, retailers):
    """Same model number at 2+ retailers -> each item lists the others; cheapest (incl. known delivery) is flagged."""
    groups = {}
    for it in items:
        for tok in it["model"]:
            groups.setdefault(tok, []).append(it)
    for its in groups.values():
        per = {}
        for i in its:
            per[i["retailer"]] = per.get(i["retailer"], 0) + 1
        # 2+ retailers, and the token is specific (a brand or series name shows up on many items of one store)
        if len(per) < 2 or max(per.values()) > 3:
            continue
        for i in its:
            others = i.setdefault("_cmp", {})
            for o in its:
                if o["retailer"] != i["retailer"]:
                    others[o["id"]] = {"id": o["id"], "retailer": o["retailer"], "price": o["price"],
                                       "total": round(total_cost(o, retailers), 3), "url": o["url"]}
    for i in items:
        if "_cmp" in i:
            i["compare"] = sorted(i.pop("_cmp").values(), key=lambda o: o["total"])
            i["cheapest"] = total_cost(i, retailers) <= i["compare"][0]["total"]


def delivery(it, retailers):
    r = retailers.get(it["retailer"], {})
    fee, free_over = r.get("delivery_fee"), r.get("free_over")
    if fee is None:
        return None
    return 0.0 if free_over is not None and it["price"] >= free_over else fee


def total_cost(it, retailers):
    d = delivery(it, retailers)
    return it["price"] + (d or 0)


# ---------- watchlist ----------
def check_watch(watch, items_by_id, items):
    alerts = []
    for w in watch:
        matches = []
        if w.get("id") and w["id"] in items_by_id:
            matches = [items_by_id[w["id"]]]
        elif w.get("query"):
            words = w["query"].lower().split()
            matches = [i for i in items if all(x in i["name"].lower() for x in words)]
        w["matches"] = sorted(({"id": m["id"], "price": m["price"], "retailer": m["retailer"]} for m in matches),
                              key=lambda m: m["price"])[:5]
        best = w["matches"][0] if w["matches"] else None
        w["best"] = best
        w["hit"] = bool(best and w.get("target") and best["price"] <= float(w["target"]))
        if w["hit"]:
            alerts.append(w)
    return alerts


# ---------- summary ----------
def fmt(p):
    return f"{p:.3f} KD"


def summary_md(today, top, alerts, misleading, status, coupons):
    L = [f"# Q8 Deal Radar · {today}", ""]
    if alerts:
        L += ["## 🎯 Watchlist targets hit / تم بلوغ السعر المستهدف", ""]
        for w in alerts:
            L.append(f"- **{w.get('label') or w.get('query') or w['id']}**: {fmt(w['best']['price'])} at {w['best']['retailer']} (target {fmt(float(w['target']))})")
        L.append("")
    L += ["## ✅ Best genuine deals / أفضل العروض الحقيقية", ""]
    if not top:
        L.append("_Not enough price history yet. Deals are rated after 14 days of tracking._")
    for it in top:
        a = it["a"]
        L.append(f"- [{it['name'][:90]}]({it['url']}) · {it['retailer']} · **{fmt(it['price'])}** · "
                 f"{a['real_pct']}% below 30-day typical ({fmt(a['ref'])}){' · 90-day low' if a['verdict'] == 'genuine' else ''}")
    if misleading:
        L += ["", "## ⚠️ Misleading discounts / خصومات مضللة", ""]
        for it in misleading[:10]:
            L.append(f"- {it['name'][:80]} · {it['retailer']}: claims {it['a']['claimed_pct']}% off, real {it['a']['real_pct']}% ({', '.join(it['a']['flags']) or 'price was not higher before'})")
    if coupons:
        L += ["", "## 🏷️ Coupons / كوبونات", ""] + [f"- {c['retailer']}: `{c['code']}` {c.get('note', '')}" for c in coupons[:15]]
    L += ["", "## Sources / المصادر", ""] + [f"- {k}: {v['status']} ({v['count']} items){' · ' + v['error'] if v.get('error') else ''}" for k, v in status.items()]
    return "\n".join(L) + "\n"


ADAPTERS = {
    "xcite": sources.xcite,
    "blink": lambda: sources.shopify("blink", "https://www.blink.com.kw", "Electronics"),
    "sultan": sources.sultan_center,
    "iherb": sources.iherb,
}


def main(today=None, adapters=None):
    today = today or dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).date().isoformat()  # Kuwait time
    retailers = load(os.path.join(CONFIG, "retailers.json"), {})
    history = load(os.path.join(DATA, "history.json"), {})
    watch = load(os.path.join(CONFIG, "watchlist.json"), [])
    manual_coupons = load(os.path.join(CONFIG, "coupons.json"), [])
    old_coupons = {(c["retailer"], c["code"]): c for c in load(os.path.join(DATA, "coupons_found.json"), [])}

    items, status = {}, {}
    for key, fn in (adapters or ADAPTERS).items():
        cfg = retailers.get(key, {})
        if not cfg.get("enabled", True):
            continue
        try:
            got = fn()
            for it in got:
                items[it["id"]] = it
            status[key] = {"status": "ok" if got else "empty", "count": len(got)}
        except Exception as e:  # one broken retailer must not stop the others
            traceback.print_exc()
            status[key] = {"status": "error", "count": 0, "error": f"{type(e).__name__}: {str(e)[:160]}"}

    # Custom Shopify stores added in config/retailers.json with "shopify": "https://..."
    for key, cfg in retailers.items():
        if cfg.get("shopify") and cfg.get("enabled", True) and key not in (adapters or ADAPTERS):
            try:
                got = sources.shopify(key, cfg["shopify"].rstrip("/"), cfg.get("category", ""), cfg.get("max_pages", 10))
                for it in got:
                    items[it["id"]] = it
                status[key] = {"status": "ok" if got else "empty", "count": len(got)}
            except Exception as e:
                status[key] = {"status": "error", "count": 0, "error": f"{type(e).__name__}: {str(e)[:160]}"}

    # Watchlist entries with a URL are fetched directly, even when not on a deals page
    for w in watch:
        if w.get("url") and not w.get("id"):
            try:
                it = sources.fetch_url(w["url"])
                if it:
                    items[it["id"]] = it
                    w["id"] = it["id"]
            except Exception as e:
                w["error"] = str(e)[:160]
        elif w.get("url") and w["id"] not in items:
            try:
                it = sources.fetch_url(w["url"])
                if it:
                    items[it["id"]] = it
            except Exception as e:
                w["error"] = str(e)[:160]

    for it in items.values():
        record(history, it, today)
        it["a"] = judge(it, history[it["id"]], today)
        d = delivery(it, retailers)
        it["delivery"] = d
    compare(list(items.values()), retailers)

    # coupons: manual + promo text auto-detected on fetched pages
    found = []
    for msg in sources.iherb.promo_messages:
        for code in sources.find_coupons(msg):
            found.append({"retailer": "iherb", "code": code, "note": msg[:120], "source": "https://kw.iherb.com/deals"})
    for c in found:
        c["first_seen"] = old_coupons.get((c["retailer"], c["code"]), {}).get("first_seen", today)
        c["last_seen"] = today
    # keep auto-found codes for 14 days after last seen, flagged as possibly expired
    for k, c in old_coupons.items():
        if k not in {(f["retailer"], f["code"]) for f in found} and (dt.date.fromisoformat(today) - dt.date.fromisoformat(c["last_seen"])).days <= 14:
            found.append(c)
    coupons = [dict(c, auto=False) for c in manual_coupons if not c.get("expires") or c["expires"] >= today] + [dict(c, auto=True) for c in found]

    all_items = list(items.values())
    alerts = check_watch(watch, items, all_items)
    ranked = sorted((i for i in all_items if i["a"]["verdict"] in ("genuine", "good") and rankable(i)), key=lambda i: -i["a"]["score"])
    misleading = sorted((i for i in all_items if i["a"]["verdict"] == "misleading"), key=lambda i: -i["a"]["claimed_pct"])

    watched = {m["id"] for w in watch for m in w.get("matches", [])} | {w.get("id") for w in watch}
    # dashboard payload: discounted, price-changed, compared or watched items only (full catalogue stays in history.json)
    all_items = [i for i in all_items if i["was"] or i["a"]["verdict"] != "none" or i.get("compare") or i["id"] in watched
                 or len(history[i["id"]]["h"]) > 1]
    for it in all_items:  # trim history in the payload the dashboard downloads
        it["hist"] = history[it["id"]]["h"][-60:]
        it["first"] = history[it["id"]]["first"]

    save(os.path.join(DATA, "history.json"), history)
    save(os.path.join(DATA, "coupons_found.json"), found)
    save(os.path.join(DATA, "latest.json"), {
        "date": today, "generated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "status": status, "retailers": retailers, "coupons": coupons, "watch": watch,
        "alerts": [w.get("id") or w.get("query") for w in alerts], "items": all_items,
    })
    md = summary_md(today, ranked[:15], alerts, misleading, status, coupons)
    with open(os.path.join(DATA, "summary.md"), "w", encoding="utf8") as f:
        f.write(md)
    print(md)
    ok = any(s["status"] == "ok" for s in status.values())
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
