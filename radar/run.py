"""Fetch retailers, update price history, judge discounts, write dashboard data, summary and alerts.
Usage (from the repo root):
  python -m radar.run           full daily run (all sources)
  python -m radar.run --watch   quick run for immediate watchlist alerts (skips the 10,000-product Blink crawl,
                                fetches watched URLs directly, keeps yesterday's Blink items in the dashboard)
"""
import concurrent.futures
import datetime as dt
import json
import os
import re
import sys
import traceback

from radar import analysis as an
from radar import sources

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "docs", "data")
CONFIG = os.path.join(ROOT, "config")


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


def fmt(p):
    return f"{p:.3f} KD"


VERDICT_TEXT = {"genuine_low": "lowest since tracking began", "genuine": "below its usual price"}


def summary_md(today, top, alerts, misleading, status, coupons, by_interest, interests, flyers, dining):
    L = [f"# Q8 Deal Radar · {today}", ""]
    if alerts:
        L += ["## 🎯 Watchlist / قائمة المتابعة", ""]
        for w in alerts:
            L.append(f"- **{w.get('label') or w.get('query') or w['id']}**: {fmt(w['best']['price'])} at {w['best']['retailer']} (target {fmt(float(w['target']))})")
        L.append("")
    L += ["## ✅ Best genuine deals / أفضل العروض الحقيقية", ""]
    if not top:
        L.append(f"_Price history is still building. A discount is compared with prices we actually saw after {an.MIN_OBSERVED} days; "
                 f"a discount is only called misleading after {an.MISLEADING_DAYS} well-covered days._")
    for it in top:
        a = it["a"]
        L.append(f"- [{it['name'][:90]}]({it['url']}) · {it['retailer']} · **{fmt(it['price'])}** · "
                 f"{a['real_pct']}% below its 30-day typical {fmt(a['ref'])} · {VERDICT_TEXT.get(a['verdict'], '')} · confidence {a['confidence']}")
    for k, its in by_interest.items():
        if its:
            L += ["", f"### {interests[k]['en']} / {interests[k]['ar']}", ""]
            for it in its[:5]:
                up = " · " + ", ".join(f"{u['value']:.3f} KD/{u['per']}" for u in it.get("unit", [])) if it.get("unit") else ""
                L.append(f"- [{it['name'][:80]}]({it['url']}) · {it['retailer']} · {fmt(it['price'])}{up}")
    if misleading:
        L += ["", "## ⚠️ Misleading discounts (90+ days of evidence) / خصومات مضللة", ""]
        for it in misleading[:10]:
            L.append(f"- {it['name'][:80]} · {it['retailer']}: claims {it['a']['claimed_pct']}% off, real {it['a']['real_pct']}% ({', '.join(it['a']['flags'])})")
    if flyers:
        L += ["", f"## 📰 New flyers / عروض جديدة ({len(flyers)})", ""] + [f"- [{f['store']} – {f['title'][:70]}]({f['url']}) until {f.get('until') or '?'}" for f in flyers[:12]]
    if dining:
        L += ["", "## 🍽️ Restaurant card offers / عروض المطاعم", ""] + [f"- {d['name']}: {d['offer'][:90]} ({d.get('source', 'bank').upper()}{', until ' + d['until'] if d.get('until') else ''})" for d in dining[:10]]
    if coupons:
        L += ["", "## 🏷️ Coupons / كوبونات", ""] + [f"- {c['retailer']}: `{c['code']}` {c.get('note', '')}" for c in coupons[:15]]
    L += ["", "## Sources / المصادر", ""] + [f"- {k}: {v['status']} ({v['count']}){' · ' + v['error'] if v.get('error') else ''}" for k, v in status.items()]
    return "\n".join(L) + "\n"


def alert_md(alerts, owner):
    L = [f"{'@' + owner + ' ' if owner else ''}🚨 Exceptional price on your watchlist / سعر استثنائي", ""]
    for a in alerts:
        L.append(f"- **[{a['label'][:80]}]({a['url']})** · {a['retailer']} · **{fmt(a['price'])}** · " + "; ".join(a["why"]))
    return "\n".join(L) + "\n"


ADAPTERS = {
    "xcite": sources.xcite,
    "blink": lambda: sources.shopify("blink", "https://www.blink.com.kw", "Electronics"),
    "sultan": sources.sultan_center,
    "iherb": sources.iherb,
    "taw9eel": sources.taw9eel,
    "sporter": sources.sporter,
    "sss": sources.sss,
    "best": sources.best,
    "akelny": sources.akelny,
}
HEAVY = {"blink", "xcite", "sss", "best", "akelny"}
DINING = {"burgan": sources.burgan_dining, "boubyan": sources.boubyan_dining, "nbk": sources.nbk_dining, "kfh": sources.kfh_dining}  # many requests: daily only, skipped in --watch runs (watched URLs are still fetched)


def manual_items(entries, history, today):
    """Prices you typed in or scanned from a receipt (config/manual_prices.json, written by /api/prices).
    Their history is rebuilt from the dated entries every run, so editing or deleting an entry is reflected."""
    groups = {}
    ok = lambda e: isinstance(e, dict) and all(isinstance(e.get(k), str) and e[k] for k in ("name", "store", "date")) \
        and re.fullmatch(r"\d{4}-\d{2}-\d{2}", e["date"]) and isinstance(e.get("price"), (int, float)) and e["price"] > 0
    for e in sorted(filter(ok, entries), key=lambda e: e["date"]):  # the file can be edited by hand: skip malformed entries
        if e["date"] > today:
            continue
        key = re.sub(r"[^a-z0-9\u0600-\u06ff]+", "-", f"{e['store']} {e['name']}".lower()).strip("-")
        groups.setdefault("manual:" + key, []).append(e)
    out = []
    for pid, es in groups.items():
        last = es[-1]
        h = {"n": f"{last['name']} · {last['store']}", "r": "manual", "first": es[0]["date"], "seen": last["date"],
             "d": len({e["date"] for e in es}), "h": []}
        for e in es:
            pt = [e["date"], e["price"], e.get("was")]
            if h["h"] and h["h"][-1][0] == e["date"]:
                h["h"][-1] = pt
            elif not h["h"] or h["h"][-1][1:] != pt[1:]:
                h["h"].append(pt)
        history[pid] = h
        it = sources.item("manual", pid.split(":", 1)[1], h["n"], "", last["price"], last.get("was"), last.get("category", ""), "", True)
        if it:
            it["id"], it["store"], it["observed"] = pid, last["store"], last["date"]
            it["note"] = " ".join(x for x in (last.get("qty", ""), last.get("note", "")) if x)
            out.append(it)
    return out


def run_adapter(key, fn, status):
    try:
        got = fn()
        status[key] = {"status": "ok" if got else "empty", "count": len(got)}
        return got
    except sources.OutsideVisitWindow as e:
        status[key] = {"status": "skipped", "count": 0, "error": str(e)}
        return []
    except Exception as e:  # one broken source must not stop the others
        traceback.print_exc()
        status[key] = {"status": "error", "count": 0, "error": f"{type(e).__name__}: {str(e)[:160]}"}
        return []


def main(today=None, adapters=None, watch_mode=False, flyers_fn=None, dining_fn=None):
    today = today or dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).date().isoformat()  # Kuwait time
    retailers = load(os.path.join(CONFIG, "retailers.json"), {})
    interests = load(os.path.join(CONFIG, "interests.json"), {})
    history = load(os.path.join(DATA, "history.json"), {})
    watch = load(os.path.join(CONFIG, "watchlist.json"), [])
    manual_coupons = load(os.path.join(CONFIG, "coupons.json"), [])
    old_coupons = {(c["retailer"], c["code"]): c for c in load(os.path.join(DATA, "coupons_found.json"), [])}
    sent = load(os.path.join(DATA, "alerts_sent.json"), {})
    prev = load(os.path.join(DATA, "latest.json"), {})
    adapters = adapters if adapters is not None else ADAPTERS

    items, status = {}, {}
    if watch_mode:  # keep the items of skipped sources from the last full run
        for it in prev.get("items", []):
            if it["retailer"] in HEAVY:
                items[it["id"]] = it
        status.update({k: v for k, v in prev.get("status", {}).items() if k in HEAVY})
    todo = {k: fn for k, fn in adapters.items() if retailers.get(k, {}).get("enabled", True) and not (watch_mode and k in HEAVY)}
    # Each adapter talks to its own host and http_get throttles per host, so adapters can run side by side.
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results = {k: pool.submit(run_adapter, k, fn, status) for k, fn in todo.items()}
    for k in todo:  # merge in a fixed order so runs stay reproducible
        for it in results[k].result():
            items[it["id"]] = it
    carried = {k for k in todo if status.get(k, {}).get("status") == "skipped"}
    for it in prev.get("items", []):  # a source skipped for its visit window keeps yesterday's items (not re-recorded)
        if it["retailer"] in carried:
            items[it["id"]] = it
    for k in carried:
        status[k]["count"] = sum(1 for i in items.values() if i["retailer"] == k)

    # Custom Shopify stores added in config/retailers.json with "shopify": "https://..."
    for key, cfg in retailers.items():
        if cfg.get("shopify") and cfg.get("enabled", True) and key not in adapters and not watch_mode:
            for it in run_adapter(key, lambda: sources.shopify(key, cfg["shopify"].rstrip("/"), cfg.get("category", ""), cfg.get("max_pages", 10)), status):
                items[it["id"]] = it

    for it in manual_items(load(os.path.join(CONFIG, "manual_prices.json"), []), history, today):
        items[it["id"]] = it
    status["manual"] = {"status": "ok", "count": sum(1 for i in items.values() if i["retailer"] == "manual")}

    # Watchlist entries with a URL are fetched directly, even when not on a deals page
    for w in watch:
        if w.get("url") and (not w.get("id") or w["id"] not in items or watch_mode):
            try:
                it = sources.fetch_url(w["url"])
                if it:
                    items[it["id"]] = it
                    w["id"] = it["id"]
            except Exception as e:
                w["error"] = str(e)[:160]

    flyers, dining = prev.get("flyers", []), prev.get("dining", [])
    if not watch_mode:
        try:
            flyers, errs = (flyers_fn or sources.flyers)()
            status["flyers"] = {"status": "ok" if flyers else "empty", "count": len(flyers)}
            for k, e in errs.items():
                status[k] = {"status": "error", "count": 0, "error": e}
        except Exception as e:
            status["flyers"] = {"status": "error", "count": 0, "error": str(e)[:160]}
        dining = [d for k, fn in ({"burgan": dining_fn} if dining_fn else DINING).items() for d in run_adapter(k, fn, status)]
    flyers = [f for f in flyers if not f.get("until") or f["until"] >= today]
    dining = [d for d in dining if not d.get("until") or d["until"] >= today]

    for it in items.values():
        for k in ("a", "hist", "first", "compare", "cheapest", "tags", "unit", "delivery", "group", "checks", "checked"):
            it.pop(k, None)  # derived fields are recomputed (items carried over from the last run have them)
    an.check_listings(items.values())
    for it in items.values():
        observed = it["retailer"] not in carried | {"manual"} and not (watch_mode and it["retailer"] in HEAVY)
        if observed and it["in_stock"]:  # history holds only prices you could pay: out-of-stock prices are not recorded
            an.record(history, it, today)
        h = history.get(it["id"])
        it["checked"] = today if observed else (h or {}).get("seen")
        if it["retailer"] in carried:
            it.setdefault("checks", []).append("not_current")  # source skipped today: last known price, not current
        rel = retailers.get(it["retailer"], {}).get("reliability", "medium")
        it["a"] = an.judge(it, h or {"first": today, "h": [[today, it["price"], it["was"]]]}, today, rel)
        it["delivery"] = an.delivery(it, retailers)
        it["group"] = an.group(it, retailers)
        it["tags"] = an.tag(it, interests)
        if (it["group"] in ("Groceries", "Supplements") or it["tags"]) and not {"pack_size_unverified", "price_outlier"} & set(it.get("checks", [])):
            it["unit"] = an.unit_prices(it["name"], it["price"]) or an.unit_prices(it.get("name_ar", ""), it["price"])
    an.compare(list(items.values()), retailers)

    # coupons: manual + promo text auto-detected on fetched pages
    found = []
    for key, fn, src in [("iherb", sources.iherb, "https://kw.iherb.com/deals"), ("sporter", sources.sporter, "https://www.sporter.com/en-kw/discount-hub/")]:
        for msg in fn.promo_messages:
            for code in sources.find_coupons(msg):
                found.append({"retailer": key, "code": code, "note": msg[:120], "source": src})
    for c in found:
        c["first_seen"] = old_coupons.get((c["retailer"], c["code"]), {}).get("first_seen", today)
        c["last_seen"] = today
    for k, c in old_coupons.items():  # keep auto-found codes 14 days after last seen
        if k not in {(f["retailer"], f["code"]) for f in found} and (dt.date.fromisoformat(today) - dt.date.fromisoformat(c["last_seen"])).days <= 14:
            found.append(c)
    coupons = [dict(c, auto=False) for c in manual_coupons if not c.get("expires") or c["expires"] >= today] + [dict(c, auto=True) for c in found]

    all_items = list(items.values())
    hits = an.check_watch(watch, items, all_items)
    alerts = an.new_alerts(watch, items, sent, today)
    ranked = sorted((i for i in all_items if i["a"]["verdict"] in ("genuine", "genuine_low") and an.rankable(i)), key=lambda i: -i["a"]["score"])
    misleading = sorted((i for i in all_items if i["a"]["verdict"] == "misleading"), key=lambda i: -i["a"]["claimed_pct"])

    def best_value(i):  # cheapest per unit when known, else biggest real (then claimed) discount
        return (i["unit"][0]["value"] if i.get("unit") else 1e9, -(i["a"]["real_pct"] or 0), -i["a"]["claimed_pct"])
    by_interest = {k: sorted((i for i in all_items if k in i["tags"] and an.rankable(i) and (i["was"] or i["a"]["verdict"] != "none")), key=best_value)
                   for k in interests}

    recent = (dt.date.fromisoformat(today) - dt.timedelta(days=30)).isoformat()

    def changed_recently(pid):  # keeps latest.json well under Cloudflare Pages' 25 MiB per-file limit as history grows
        h = history.get(pid, {"h": []})["h"]
        return len(h) > 1 and h[-1][0] >= recent

    watched = {m["id"] for w in watch for m in w.get("matches", [])} | {w.get("id") for w in watch}
    # dashboard payload: discounted, price-changed, compared, tagged or watched items (full catalogue stays in history.json)
    all_items = [i for i in all_items if i["was"] or i["a"]["verdict"] != "none" or i.get("compare") or i["id"] in watched or i["retailer"] == "manual"
                 or i["tags"] and i["group"] not in ("Electronics",) or changed_recently(i["id"])]
    for it in all_items:
        it["hist"] = history.get(it["id"], {}).get("h", [])[-90:]
        it["first"] = history.get(it["id"], {}).get("first", today)

    save(os.path.join(DATA, "history.json"), history)
    save(os.path.join(DATA, "coupons_found.json"), found)
    save(os.path.join(DATA, "alerts_sent.json"), sent)
    save(os.path.join(DATA, "latest.json"), {
        "date": today, "generated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "mode": "watch" if watch_mode else "full",
        "status": status, "retailers": retailers, "interests": interests, "coupons": coupons, "watch": watch,
        "alerts": alerts, "flyers": flyers, "dining": dining, "items": all_items,
        "rules": {"min_observed": an.MIN_OBSERVED, "misleading_days": an.MISLEADING_DAYS, "min_coverage": an.MIN_COVERAGE},
    })
    if not watch_mode:
        md = summary_md(today, ranked[:15], hits, misleading, status, coupons, by_interest, interests, flyers, dining)
        with open(os.path.join(DATA, "summary.md"), "w", encoding="utf8") as f:
            f.write(md)
        print(md)
    alert_path = os.path.join(DATA, "alert.md")
    if alerts:
        with open(alert_path, "w", encoding="utf8") as f:
            f.write(alert_md(alerts, os.environ.get("GITHUB_REPOSITORY_OWNER", "")))
        print(open(alert_path, encoding="utf8").read())
    elif os.path.exists(alert_path):
        os.remove(alert_path)
    ok = any(s["status"] == "ok" for s in status.values())
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(watch_mode="--watch" in sys.argv))
