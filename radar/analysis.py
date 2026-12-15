"""Price history, discount verdicts, unit prices, personal tags, comparison and alerts."""
import datetime as dt
import re
import statistics

# Evidence thresholds. A price drop we observed ourselves is evidence after a short time; the absence of an
# advertised "was" price is only evidence after a long, well-covered window.
MIN_OBSERVED = 14     # days before we compare today's price with prices we actually saw
MISLEADING_DAYS = 90  # days of history before "was price never charged" can be stated
MIN_COVERAGE = 0.8    # share of those days on which the item was actually observed

# Akelny lists one product page per item and maps each store's SKU to it, so a store's price can belong to a
# different pack size (seen: "Red Bull 6 x 250ml" at 0.510 KD, a single can's price). Its prices are shown for
# comparison but never drive discount verdicts or drop alerts.
COMPARISON_ONLY = {"akelny"}
# Items with these flags are never ranked, compared or alerted on.
NOT_ALERTABLE = {"implausible", "pack_size_unverified", "price_outlier", "not_current"}
MULTIPACK = re.compile(r"\d\s*[x×]\s*\d|[x×]\s*\d+\b|pack of \d|\b\d+\s*(?:-?pack|pk|pcs|pieces|cans|bottles)\b")


def _date(s):
    return dt.date.fromisoformat(s)


# ---------- history ----------
def record(history, it, today):
    """history[id] = {"n", "r", "first", "seen", "d": days observed, "h": [[date, price, was], ...]}
    A point is appended only when price or 'was' changes, so the file stays small."""
    h = history.setdefault(it["id"], {"n": it["name"], "r": it["retailer"], "first": today, "h": []})
    if h.get("seen") != today:
        h["d"] = h.get("d", 0) + 1
    h["n"], h["seen"] = it["name"], today
    pt = [today, it["price"], it["was"]]
    if not h["h"] or h["h"][-1][1:] != pt[1:]:
        if h["h"] and h["h"][-1][0] == today:
            h["h"][-1] = pt
        else:
            h["h"].append(pt)


def daily_prices(h, today, days, skip_today=True):
    """(price, was) in effect on each of the last `days` days, from change points. Days before tracking began are skipped."""
    t, first = _date(today), _date(h["first"])
    out = []
    for k in range(days, 0 if skip_today else -1, -1):
        ds = (t - dt.timedelta(days=k))
        if ds < first:
            continue
        ds = ds.isoformat()
        cur = None
        for p in h["h"]:
            if p[0] <= ds:
                cur = p
            else:
                break
        if cur:
            out.append((cur[1], cur[2]))
    return out


def confidence(tracked, coverage, source_reliability="high"):
    if tracked >= MISLEADING_DAYS and coverage >= MIN_COVERAGE:
        c = "high"
    elif tracked >= 30 and coverage >= 0.6:
        c = "medium"
    else:
        c = "low"
    order = ["low", "medium", "high"]
    return order[min(order.index(c), order.index(source_reliability if source_reliability in order else "medium"))]


def judge(it, h, today, source_reliability="high"):
    """Verdicts:
    genuine_low           real drop >= 5% vs prices we saw, and the lowest price since tracking began
    genuine               real drop >= 5% vs the 30-day median of prices we saw
    minor                 real drop under 5%
    insufficient_history  a 'was' price is claimed but we have under 14 days: cannot judge yet
    unconfirmed           claim of >= 10% off, no real drop, but under 90 well-covered days: the 'was' price
                          may have been charged before tracking began, so this is NOT called misleading
    misleading            claim of >= 10% off, no real drop, and the 'was' price was never charged in
                          90+ days of history observed on at least 80% of days
    none                  no claim and no drop
    """
    tracked = (_date(today) - _date(h["first"])).days
    coverage = round(h.get("d", 1) / (tracked + 1), 2)
    price, was = it["price"], it["was"]
    claimed = round((was - price) / was * 100, 1) if was else 0.0
    pts = [p[1] for p in h["h"]]
    atl = min(pts)
    atl_date = next(p[0] for p in h["h"] if p[1] == atl)
    prev = [p for p in h["h"] if p[0] < today]
    drop = None
    if prev and prev[-1][1] > price:
        drop = {"pct": round((prev[-1][1] - price) / prev[-1][1] * 100, 1), "from": prev[-1][1], "since": prev[-1][0]}
    a = {"tracked_days": tracked, "coverage": coverage, "claimed_pct": claimed, "real_pct": None, "ref": None,
         "low_window": None, "atl": atl, "atl_date": atl_date, "at_atl": price <= atl + 1e-9 and tracked >= MIN_OBSERVED,
         "drop": drop, "flags": [], "confidence": confidence(tracked, coverage, source_reliability)}
    if was and claimed >= 80:
        a["flags"].append("implausible")  # e.g. 0.100 KD placeholder prices
    a["flags"] += it.get("checks", [])
    if tracked < MIN_OBSERVED:
        a["verdict"] = "insufficient_history" if was else "none"
        a["score"] = 0.0
        return a
    last30 = [p for p, _ in daily_prices(h, today, 30)]
    window = [p for p, _ in daily_prices(h, today, MISLEADING_DAYS)]
    ref = statistics.median(last30)
    real = round((ref - price) / ref * 100, 1)
    a.update(ref=ref, low_window=min(window), real_pct=real, lowest_prior_30=min(last30))
    charged_window = max(window)
    if was and was > charged_window * 1.02:
        # Stated as a fact only with enough evidence; otherwise only as "not seen yet in N days".
        a["flags"].append("was_never_charged" if tracked >= MISLEADING_DAYS and coverage >= MIN_COVERAGE else "was_not_seen_yet")
    older = window[:-30]
    if tracked >= 60 and older and statistics.median(older) < ref * 0.95:
        a["flags"].append("raised_before_sale")
    if tracked >= 60 and was and all(w for _, w in daily_prices(h, today, 60)) and len({p for p, _ in daily_prices(h, today, 60)}) == 1:
        a["flags"].append("permanent_sale")
    if real >= 5 and price <= min(window) + 1e-9:
        v = "genuine_low"
    elif real >= 5:
        v = "genuine"
    elif claimed >= 10 and real < 3:
        v = "misleading" if "was_never_charged" in a["flags"] or "permanent_sale" in a["flags"] else "unconfirmed"
    elif real > 0:
        v = "minor"
    else:
        v = "none"
    if it["retailer"] in COMPARISON_ONLY:
        v = "none"  # a price change may be a different pack size, not a discount
    weight = {"low": 0.6, "medium": 0.85, "high": 1.0}[a["confidence"]]
    a["verdict"], a["score"] = v, round((max(real, 0) + (5 if v == "genuine_low" else 0)) * weight, 2)
    return a


def rankable(it):
    """Buyable now at this price: in stock, observed today, and no doubt about what the price is for."""
    return it["in_stock"] and not NOT_ALERTABLE & set(it.get("a", {}).get("flags", []) + it.get("checks", []))


def check_listings(items):
    """Flag Akelny listings whose pack size cannot be trusted: multipacks, and prices far below other stores."""
    by_page = {}
    for it in items:
        if it["retailer"] in COMPARISON_ONLY:
            by_page.setdefault(it["url"], []).append(it)
            if MULTIPACK.search(it["name"].lower()):
                it.setdefault("checks", []).append("pack_size_unverified")
    for its in by_page.values():
        for it in its:
            others = [o["price"] for o in its if o is not it]
            if len(others) >= 1 and it["price"] < 0.7 * statistics.median(others):
                it.setdefault("checks", []).append("price_outlier")


# ---------- unit prices ----------
_W = {"kg": 1, "g": 0.001, "gm": 0.001, "gr": 0.001, "gram": 0.001, "grams": 0.001, "lb": 0.4536, "lbs": 0.4536, "oz": 0.02835}
_V = {"l": 1, "ltr": 1, "litre": 1, "liter": 1, "litres": 1, "liters": 1, "ml": 0.001, "fl oz": 0.0296}
_U = r"(fl oz|kg|grams|gram|gm|gr|g|lbs|lb|oz|ml|ltr|litres|liters|litre|liter|l)"
_N = r"(\d+(?:\.\d+)?)"
_AR = {"كجم": "kg", "كغ": "kg", "كيلو": "kg", "جم": "g", "غرام": "g", "غ": "g", "مل": "ml", "لتر": "l"}


def unit_prices(name, price):
    """Price per kg / per litre / per serving / per piece, parsed from the product name. Returns a list of dicts."""
    s = " " + name.lower().replace(",", " ").replace("×", "x") + " "
    for ar, en in _AR.items():
        s = re.sub(rf"(\d)\s*{ar}(?=\W)", rf"\1 {en}", s)
    out = []
    qty = None
    m1 = re.search(rf"(\d+)\s*x\s*{_N}\s*{_U}\b", s)       # 2 x 1 kg
    m2 = re.search(rf"{_N}\s*{_U}\s*x\s*(\d+)\b", s)         # 250 ml x 24
    if m1:
        qty = (float(m1.group(1)) * float(m1.group(2)), m1.group(3))
    elif m2:
        qty = (float(m2.group(1)) * float(m2.group(3)), m2.group(2))
    else:
        m = re.search(rf"{_N}\s*{_U}\b", s)
        if m:
            n = float(m.group(1))
            pack = re.search(r"(?:pack of|pk of|x)\s*(\d+)\b|(\d+)\s*(?:packets|sachets|pieces|pcs|cans|bottles|pack)\b.*\beach\b", s)
            mult = float(pack.group(1) or pack.group(2)) if pack else 1
            qty = (n * mult, m.group(2))
    if qty:
        n, u = qty
        if u in _W and n * _W[u] >= 0.01:
            out.append({"per": "kg", "value": round(price / (n * _W[u]), 3)})
        elif u in _V and n * _V[u] >= 0.01:
            out.append({"per": "L", "value": round(price / (n * _V[u]), 3)})
    sv = re.search(r"(\d+)\s*(?:servings?|serv)\b", s)
    if sv and int(sv.group(1)) > 0:
        out.append({"per": "serving", "value": round(price / int(sv.group(1)), 3)})
    elif not out:
        c = re.search(r"(\d+)\s*(?:veggie capsules|vegetarian capsules|capsules|caps|tablets|softgels|gummies|packets|sachets)\b", s)
        if c and int(c.group(1)) > 1:
            out.append({"per": "piece", "value": round(price / int(c.group(1)), 3)})
    return out


# ---------- personal interests ----------
def tag(it, interests):
    text = f" {it['name']} {it.get('name_ar', '')} ".lower()
    tags = []
    for k, rule in interests.items():
        if any(x in text for x in rule.get("exclude", [])):
            continue
        if any(x in text for x in rule.get("keywords", [])) or it.get("group") in rule.get("groups", []) or it.get("category") in rule.get("categories", []):
            tags.append(k)
    return tags


GROUPS = {"gaming": "Gaming", "camping & outdoor": "Camping & outdoor", "gym equipment": "Gym equipment",
          "supplements": "Supplements", "creatine": "Supplements", "protein": "Supplements", "clothing": "Clothing",
          "energy drinks": "Groceries", "meat & poultry": "Groceries", "beverages": "Groceries", "groceries": "Groceries", "hot deals": "Groceries"}


def group(it, retailers):
    return GROUPS.get((it.get("category") or "").lower()) or retailers.get(it["retailer"], {}).get("category", "Other")


# ---------- cross-retailer comparison ----------
def delivery(it, retailers):
    r = retailers.get(it["retailer"], {})
    fee, free_over = r.get("delivery_fee"), r.get("free_over")
    if fee is None:
        return None
    return 0.0 if free_over is not None and it["price"] >= free_over else fee


def total_cost(it, retailers):
    return it["price"] + (delivery(it, retailers) or 0)


def compare(items, retailers):
    """Same model number at 2+ retailers -> each item lists the others; cheapest (incl. known delivery) is flagged."""
    groups = {}
    for it in items:
        if not rankable(it):
            continue  # never call an out-of-stock, stale or doubtful price the cheapest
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


# ---------- watchlist + alerts ----------
def check_watch(watch, items_by_id, items):
    hits = []
    for w in watch:
        matches = []
        if w.get("id") and w["id"] in items_by_id:
            matches = [items_by_id[w["id"]]]
        elif w.get("query"):
            words = w["query"].lower().split()
            matches = [i for i in items if all(x in f"{i['name']} {i.get('name_ar', '')}".lower() for x in words)]
        w["matches"] = sorted(({"id": m["id"], "price": m["price"], "retailer": m["retailer"], "available": rankable(m)} for m in matches),
                              key=lambda m: (not m["available"], m["price"]))[:5]
        w["best"] = w["matches"][0] if w["matches"] and w["matches"][0]["available"] else None  # only a price you can pay now
        w["hit"] = bool(w["best"] and w.get("target") and w["best"]["price"] <= float(w["target"]))
        if w["hit"]:
            hits.append(w)
    return hits


def exceptional(w, it):
    """Reasons a watched product deserves an immediate alert (empty list = no alert)."""
    a, why = it["a"], []
    if not rankable(it):
        return []
    if w.get("target") and it["price"] <= float(w["target"]):
        why.append(f"at or below your target {float(w['target']):.3f} KD")
    if it["retailer"] in COMPARISON_ONLY:
        return [why[0] + " (price comparison listing: confirm the pack size in store)"] if why else []
    if a.get("drop") and a["drop"]["pct"] >= 15:
        why.append(f"dropped {a['drop']['pct']}% from {a['drop']['from']:.3f} KD")
    if a.get("at_atl") and a.get("drop"):
        why.append(f"lowest price in {a['tracked_days']} days of tracking")
    if a["verdict"] in ("genuine", "genuine_low") and (a["real_pct"] or 0) >= 20:
        why.append(f"{a['real_pct']}% below its usual price")
    return why


def new_alerts(watch, items_by_id, sent, today):
    """Alerts for watched items, de-duplicated: re-alert only when the price falls further (1%+) or after 7 days."""
    out = []
    for w in watch:
        for m in w.get("matches", [])[:1]:
            it = items_by_id.get(m["id"])
            why = exceptional(w, it) if it else []
            if not why:
                continue
            last = sent.get(it["id"])
            if last and it["price"] > last["price"] * 0.99 and (_date(today) - _date(last["date"])).days < 7:
                continue
            sent[it["id"]] = {"price": it["price"], "date": today}
            out.append({"label": w.get("label") or w.get("query") or it["name"], "id": it["id"], "name": it["name"],
                        "retailer": it["retailer"], "price": it["price"], "url": it["url"], "why": why})
    return out


# ---------- dashboard categories and brands ----------
SECTIONS = ["electronics", "gaming", "energy", "supplements", "groceries", "protein_food", "clothing", "outdoor", "gym", "other"]
_PROTEIN_FOOD = re.compile(r"chicken|turkey breast|beef|steak|mince|\blamb\b|meat|tuna|salmon|sardine|shrimp|prawn|\bfish\b|\beggs?\b|greek yog|skyr|"
                           r"cottage cheese|protein bar|high protein|protein (?:pudding|yog|milk|shake|cookie|chips)|lentil|chickpea|"
                           # Arabic words: whole word, optionally with و/ب/ال prefixes, so أبيض (white) is not بيض (eggs)
                           r"(?<![\u0600-\u06FF])(?:و|ب|ف)?(?:ال)?(?:دجاج|لحم|تونة|تونه|سلمون|روبيان|سمك|بيض|زبادي يوناني|عدس|حمص)ة?(?![\u0600-\u06FF])")
_FOOTWEAR = re.compile(r"\bshoes?\b|sneakers?|trainers|boots?\b|sandals?|slides\b|حذاء|أحذية")
_OTHER_CATS = {"perfumes", "baby care", "pet must-haves", "toys & kids essentials", "home & living", "cleaning & laundry",
               "personal care", "home accessories", "watches", "proudly kuwaiti", "debit/credit card skin"}


def section(it):
    """One of SECTIONS: the dashboard's category for a product."""
    text = f" {it['name']} {it.get('name_ar', '')} ".lower()
    cat, grp, tags = (it.get("category") or "").strip().lower(), it.get("group"), it.get("tags", [])
    if "energy" in tags or cat == "energy drinks":
        return "energy"
    if grp == "Supplements":
        return "supplements"
    if grp == "Gym equipment" or "gym" in tags:
        return "gym"
    if grp == "Groceries":
        return "protein_food" if _PROTEIN_FOOD.search(text) or "chicken" in tags else "groceries"
    if grp == "Clothing" or _FOOTWEAR.search(text) and grp != "Gaming":
        return "clothing"
    if grp == "Camping & outdoor" or "camping" in tags or cat == "outdoor & travel":
        return "outdoor"
    if grp == "Gaming" or "gaming" in tags:
        return "gaming"
    if cat in _OTHER_CATS or cat.startswith("health, gym") or grp not in ("Electronics",):
        return "other"
    return "electronics"


_NOT_BRAND = {"the", "new", "original", "gaming", "wireless", "men's", "women's", "mens", "womens", "kids", "set", "pack", "premium",
              "smart", "portable", "mini", "pro", "professional", "electric", "digital", "classic", "organic", "fresh", "black",
              "white", "red", "blue", "large", "small", "a", "an", "for", "with", "and", "by", "in", "of", "unisex", "official"}


def brands(items):
    """Brand = an item's first word (or first two, e.g. "Lian Li") when at least 3 products start with it.
    A heuristic: most feeds do not name the brand."""
    words = lambda i: [re.sub(r"[^\w&'+-]", "", w).lower() for w in i["name"].split()[:2]] + [""]
    one, two = {}, {}
    for i in items:
        a, b = words(i)[:2]
        one[a] = one.get(a, 0) + 1
        two[(a, b)] = two.get((a, b), 0) + 1
    for i in items:
        a, b = words(i)[:2]
        ok = one[a] >= 3 and a not in _NOT_BRAND and len(a) > 1 and not re.fullmatch(r"[\d.]+|i\d|[\d]+\w{0,2}", a) and not re.search(r"[\u0600-\u06ff]", a)
        if not ok:
            i["brand"] = None
            continue
        pair = re.fullmatch(r"[a-z]{2,}", b) and b not in _NOT_BRAND and two[(a, b)] >= 3 and two[(a, b)] >= 0.95 * one[a]
        name = f"{a} {b}" if pair else a
        i["brand"] = name.upper() if len(name) <= 3 else name.title()
