"""Retailer adapters. Each returns a list of item dicts:
{retailer, id, name, url, price, was, category, image, in_stock, model}
Only public pages/feeds that robots.txt allows are fetched (checked in http_get).
"""
import gzip
import html
import http.cookiejar
import json
import re
import time
import urllib.parse
import urllib.error
import urllib.request
import urllib.robotparser

UA = "Q8DealRadar/1.0 (personal non-commercial price tracker)"
DELAY = 1.5  # seconds between requests to the same host
_last, _robots = {}, {}
_jar = http.cookiejar.CookieJar()
_opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(_jar))


def allowed(url):
    host = urllib.parse.urlsplit(url)
    base = f"{host.scheme}://{host.netloc}"
    if base not in _robots:
        rp = urllib.robotparser.RobotFileParser(base + "/robots.txt")
        try:
            req = urllib.request.Request(base + "/robots.txt", headers={"User-Agent": UA})
            rp.parse(_opener.open(req, timeout=30).read().decode("utf8", "ignore").splitlines())
        except urllib.error.HTTPError as e:
            # RFC 9309: 4xx (no robots.txt) means no restrictions; 5xx means assume full disallow
            rp.parse([] if 400 <= e.code < 500 else ["User-agent: *", "Disallow: /"])
        except Exception:
            rp = None  # robots.txt unreachable: treat as "do not crawl"
        _robots[base] = rp
    rp = _robots[base]
    # shortcut: stdlib robotparser ignores '*' wildcards inside paths; the fixed URLs used here were also checked by hand
    return bool(rp) and rp.can_fetch(UA, url)


def http_get(url, data=None, headers=None):
    if not allowed(url):
        raise PermissionError(f"robots.txt disallows {url}")
    parts = urllib.parse.urlsplit(url)
    host, rp = parts.netloc, _robots.get(f"{parts.scheme}://{parts.netloc}")
    wait = max(DELAY, (rp.crawl_delay(UA) if rp else None) or 0) - (time.time() - _last.get(host, 0))  # honour robots.txt Crawl-delay
    if wait > 0:
        time.sleep(wait)
    h = {"User-Agent": UA, "Accept-Language": "en-US,en;q=0.8,ar;q=0.5", "Accept-Encoding": "gzip"}
    h.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=h)
    try:
        with _opener.open(req, timeout=40) as r:
            raw = r.read()
            return (gzip.decompress(raw) if r.headers.get("Content-Encoding") == "gzip" else raw).decode("utf8", "ignore")
    finally:
        _last[host] = time.time()


def num(s):
    if s in (None, ""):
        return None
    m = re.search(r"\d[\d,]*\.?\d*", str(s))
    return float(m.group(0).replace(",", "")) if m else None


MODEL_RE = re.compile(r"\b(?=[A-Z0-9/-]*\d)(?=[A-Z0-9/-]*[A-Z])[A-Z0-9][A-Z0-9/-]{4,}[A-Z0-9]\b")


def model_tokens(*texts):
    """Model-number-like tokens (e.g. MJR64AH/A, R-V805PS1KV) used to match the same product across retailers."""
    out = set()
    for t in texts:
        for tok in MODEL_RE.findall(str(t or "").upper()):
            norm = re.sub(r"[/-]", "", tok)
            if len(norm) >= 6 and not re.fullmatch(r"\d+(INCH|INCHES|GB|TB|MP|MAH|W|HZ|MM|CM|ML|KG|G|L|PCS|K)?", norm):
                out.add(norm)
    return sorted(out)


def item(retailer, pid, name, url, price, was=None, category="", image="", in_stock=True, extra_model=""):
    if price is None or price <= 0:
        return None
    if was is not None and was <= price:
        was = None
    return {
        "retailer": retailer, "id": f"{retailer}:{pid}", "name": html.unescape(name or "").strip(),
        "url": url, "price": round(price, 3), "was": round(was, 3) if was else None,
        "category": category or "", "image": re.sub(r"^http://", "https://", image or ""), "in_stock": bool(in_stock),
        "model": model_tokens(name, extra_model),
    }


# ---------- Shopify stores (public /products.json feed) ----------
def shopify(retailer, base, category_default, max_pages=40):
    items = []
    for page in range(1, max_pages + 1):
        d = json.loads(http_get(f"{base}/products.json?limit=250&page={page}"))
        prods = d.get("products", [])
        if not prods:
            break
        for p in prods:
            vs = [v for v in p.get("variants", []) if num(v.get("price"))]
            if not vs:
                continue
            v = min(vs, key=lambda v: num(v["price"]))
            img = (p.get("images") or [{}])[0].get("src", "")
            it = item(retailer, p["handle"], p["title"], f"{base}/products/{p['handle']}", num(v["price"]),
                      num(v.get("compare_at_price")), p.get("product_type") or category_default, img,
                      any(x.get("available") for x in vs), f"{v.get('sku') or ''} {v.get('barcode') or ''}")
            if it:
                items.append(it)
    return items


def shopify_product(url):
    """Single Shopify product (watchlist URLs)."""
    base = url.split("/products/")[0]
    handle = url.split("/products/")[1].split("?")[0].strip("/")
    p = json.loads(http_get(f"{base}/products/{handle}.js"))
    v = min(p["variants"], key=lambda v: v["price"])
    host = urllib.parse.urlsplit(base).netloc.replace("www.", "").split(".")[0]
    return item(host, handle, p["title"], url, v["price"] / 100,
                (v.get("compare_at_price") or 0) / 100 or None, p.get("type", ""), "https:" + (p.get("featured_image") or "") if p.get("featured_image") else "",
                p.get("available", True), v.get("sku") or "")


# ---------- Xcite (server-rendered __NEXT_DATA__ JSON) ----------
def _next_data(page):
    m = re.search(r'id="__NEXT_DATA__"[^>]*>(.*?)</script>', page, re.S)
    return json.loads(m.group(1)) if m else {}


def _walk(o, found):
    if isinstance(o, dict):
        pr = o.get("price")
        if isinstance(pr, dict) and "value" in pr and (o.get("sku") or o.get("slug")):
            found.append(o)
        for v in o.values():
            _walk(v, found)
    elif isinstance(o, list):
        for v in o:
            _walk(v, found)


def _xcite_items(page):
    found, seen, out = [], set(), []
    _walk(_next_data(page), found)
    for o in found:
        sku = str(o.get("sku") or o.get("slug"))
        if sku in seen:
            continue
        seen.add(sku)
        pr = o["price"]
        url = o.get("url") or f"/{o.get('slug')}/p"
        img = o.get("image")
        img = img.get("src", "") if isinstance(img, dict) else (img[0].get("src", "") if isinstance(img, list) and img and isinstance(img[0], dict) else "")
        it = item("xcite", sku, o.get("name"), "https://www.xcite.com" + url if url.startswith("/") else url,
                  num(pr.get("value")), num(pr.get("valueUnmodified")),
                  (o.get("ctNameCard") or [o.get("ctName") or ""])[0], img,
                  str(o.get("status", "InStock")).lower() != "outofstock")
        if it:
            out.append(it)
    return out


XCITE_CATS = ["Best Deals", "Promotions", "Gaming", "Health, Gym & Personal Care", "Outdoor & Travel"]


def _xcite_search(params):
    body = {"requests": [{"indexName": "xcite_prod_kw_en_main", "params": params}], "operation": "search"}
    return json.loads(http_get("https://www.xcite.com/api/algolia/proxy", json.dumps(body).encode(),
                               {"Content-Type": "application/json"}))["results"][0]


def xcite(max_pages=12):
    """Category listings from the JSON search endpoint the xcite.com pages call (the list itself is client-rendered)."""
    out = {}
    for cat in XCITE_CATS:
        for page in range(max_pages):
            r = _xcite_search({"query": "", "hitsPerPage": 250, "page": page, "facetFilters": [[f"categories.lvl0:{cat}"]]})
            for h in r["hits"]:
                lvl = (h.get("categories") or {}).get("lvl0") or [cat]
                it = item("xcite", h.get("objectID") or h["slug"], h.get("name"), f"https://www.xcite.com/{h['slug']}/p",
                          num(h.get("price")), num(h.get("unmodifiedPrice")), next((c for c in lvl if c not in ("Best Deals", "Promotions")), lvl[0]),
                          h.get("thumbnail_url") or h.get("image_url") or "", h.get("inStock", True))
                if it:
                    it["name_ar"] = (h.get("crossLanguage") or "").rsplit(" - ", 1)[0]
                    out.setdefault(it["id"], it)
            if page + 1 >= r.get("nbPages", 0):
                break
    return list(out.values())


def xcite_product(url):
    p = (_next_data(http_get(url)).get("props", {}).get("pageProps", {}).get("meta") or {}).get("product")
    if not p or not isinstance(p.get("price"), dict):
        return None
    return item("xcite", p.get("sku") or p.get("ctId"), p.get("name"), url, num(p["price"].get("value")), num(p["price"].get("valueUnmodified")),
                p.get("ctName") or "", "", str(p.get("status", "InStock")).lower() != "outofstock")


# ---------- The Sultan Center (public JSON used by its own web homepage) ----------
SULTAN_QUERIES = {"chicken breast": "Meat & poultry", "chicken fillet": "Meat & poultry", "tent": "Camping & outdoor", "camping": "Camping & outdoor"}


def sultan_center():
    base = "https://www.sultan-center.com"
    http_get(base + "/")  # sets XSRF-TOKEN + session cookies
    tok = next((urllib.parse.unquote(c.value) for c in _jar if c.name == "XSRF-TOKEN" and "sultan" in c.domain), "")

    def call(ids):
        body = {"customerId": "", "subStoreId": "45", "quote_id": "", "delivery_type": "home_delivery",
                "identifierList": ids, "area": "Salmiya", "device_id": "q8radar", "store_type": "ecom",
                "store": 1, "is_web": 1, "latitude": "", "longitude": ""}
        return json.loads(http_get(base + "/mobile/api/fetchWidgetListInfo", json.dumps(body).encode(),
                                   {"Content-Type": "application/json", "X-XSRF-TOKEN": tok, "X-Requested-With": "XMLHttpRequest"}))

    first = call("homepage-hot-deals")
    ids = [w["identifier"] for w in first.get("widgets", []) if w.get("content_type") == "1"]
    lists = list(first.get("widgetList", []))
    rest = [i for i in ids if i != "homepage-hot-deals"]
    for k in range(0, len(rest), 3):
        lists += call(",".join(rest[k:k + 3])).get("widgetList", [])
    for term in SULTAN_QUERIES:  # search endpoint found with Chrome DevTools; homepage widgets show only ~10 items each
        body = {"customerId": "", "delivery_type": "home_delivery", "currentpage": 1, "filters": [], "sortType": "position", "currency": "KD",
                "substoreId": "45", "store": 1, "sortOrder": "asc", "search_data": term, "pagesize": 60, "area": "Salmiya", "deviceId": "q8radar",
                "is_web": 1, "store_type": "ecom", "latitude": "", "longitude": ""}
        r = json.loads(http_get(base + "/mobile/api/search", json.dumps(body).encode(),
                                {"Content-Type": "application/json", "X-XSRF-TOKEN": tok, "X-Requested-With": "XMLHttpRequest"}))
        lists.append({"widgetType": SULTAN_QUERIES[term], "product": (r.get("products") or {}).get("product_list") or []})
    out = {}
    for w in lists:
        cat = (w.get("widgetType") or w.get("widgetCode") or "Groceries").strip()
        for p in w.get("product", []):
            reg, spcl = num(p.get("price")), num(p.get("spclprice"))
            price, was = (spcl, reg) if spcl and spcl < (reg or 0) else (reg, None)
            name = f"{p.get('name', '')} {p.get('product_measurement') or ''}".strip()
            it = item("sultan", p.get("sku") or p["id"], name, f"{base}/product/{p.get('slug', '')}", price, was,
                      "Groceries" if cat.lower().startswith("homepage") else cat, p.get("image_url", ""),
                      str(p.get("is_in_stock")) == "1")
            if it:
                out[it["id"]] = it
    return list(out.values())


# ---------- iHerb Kuwait (public deals + category pages, first page only: paging is disallowed by robots.txt) ----------
IHERB_PAGES = {"https://kw.iherb.com/deals": "Supplements", "https://kw.iherb.com/c/creatine": "Creatine",
               "https://kw.iherb.com/c/whey-protein": "Protein"}


def iherb():
    out, coupons = {}, []
    for url, cat_default in IHERB_PAGES.items():
        page = http_get(url, headers={"Cookie": "ih-preference=store=0&country=KW&language=en-US&currency=KWD"})
        for cell in page.split('class="product-cell-container')[1:]:
            m = re.search(r'<a href="(https://kw\.iherb\.com/pr/[^"]+)"[^>]*data-product-id="(\d+)"[^>]*', cell)
            ci = re.search(r'data-cart-info="([^"]+)"', cell)
            if not (m and ci):
                continue
            li = json.loads(html.unescape(ci.group(1)))["lineItems"][0]
            promo = re.search(r'data-promo-code-message="([^"]+)"', cell)
            if promo:
                coupons.append(html.unescape(promo.group(1)))
            price, lst = num(li.get("discountPrice")), num(li.get("listPrice"))
            it = item("iherb", m.group(2), li["productName"], m.group(1), price or lst, lst if price else None,
                      cat_default, li.get("iURLMedium", ""), 'data-is-out-of-stock="false"' in cell, li.get("PartNumber", ""))
            if it:
                out[it["id"]] = it
    iherb.promo_messages = coupons
    return list(out.values())


iherb.promo_messages = []


# ---------- Taw9eel (Magento grocery, server-rendered regular + special price) ----------
TAW9EEL_PAGES = {
    "https://www.taw9eel.com/": "Groceries",
    "https://www.taw9eel.com/home-3/special-promotions-5/offers.html": "Groceries",
    "https://www.taw9eel.com/groceries-delicious-food-2/meat-poultry.html": "Meat & poultry",
    "https://www.taw9eel.com/groceries-delicious-food-2/frozen-2/frozen-meat-poultry.html": "Meat & poultry",
    "https://www.taw9eel.com/beverages-refreshing.html": "Beverages",
    "https://www.taw9eel.com/jewellery-watches-fashion-1/sports-equipments-supplements.html": "Supplements",
    "https://www.taw9eel.com/jewellery-watches-fashion-1/sports-equipments.html": "Gym equipment",
    "https://www.taw9eel.com/outdoor-sports-toys.html": "Camping & outdoor",
}


def taw9eel():
    out = {}
    for url, cat in TAW9EEL_PAGES.items():
        page = http_get(url)
        for m in re.finditer(r'<h2 class="product-name">\s*<a href="([^"]+)" title="([^"]*)"', page):
            chunk = page[m.end():m.end() + 1500]
            pid = re.search(r'id="product-price-(\d+)"[^>]*>([^<]*)<', chunk)
            if not pid:
                continue
            old = re.search(r'id="old-price-\d+"[^>]*>([^<]*)<', chunk)
            slug = m.group(1).rsplit("/", 1)[-1].replace(".html", "")
            name_en = slug.replace("-", " ").title()  # English from the URL slug; Arabic title kept as name_ar
            it = item("taw9eel", pid.group(1), name_en, m.group(1), num(pid.group(2)), num(old.group(1)) if old else None, cat)
            if it:
                it["name_ar"] = html.unescape(m.group(2)).strip()
                out[it["id"]] = it
    return list(out.values())


# Tilga removed: its terms forbid "any use of data mining, robots, or similar data gathering and extraction tools".


# ---------- Sporter (supplements; server-rendered Next.js data, KWD) ----------
SPORTER_PAGES = {  # path: (category, pages of 24)
    "sport-supplements/protein/": ("Supplements", 5),
    "sport-supplements/creatine/": ("Creatine", 2),
    "sport-supplements/energy-endurance/": ("Supplements", 2),
    "healthy-food/snacks-drinks/protein-bars/": ("Supplements", 1),
    "discount-hub/": ("Supplements", 3),
}


def sporter():
    out, promos = {}, []
    for path, (cat, pages) in SPORTER_PAGES.items():
        for p in range(1, pages + 1):
            pd = _next_data(http_get(f"https://www.sporter.com/en-kw/{path}" + (f"?p={p}" if p > 1 else "")))["props"]["pageProps"]["pageData"]
            if p == 1 and path == "discount-hub/":
                promos += [v["name"] for v in pd.get("childrenTree", {}).values()]
            hits = pd["products"]["hits"]
            for h in hits:
                src, pr = h["_source"], h["_source"]["price_data"]
                first = lambda v: v[0] if isinstance(v, list) else v
                it = item("sporter", src["sku"], first(src["name"]), f"https://www.sporter.com/en-kw/{first(src['url_key'])}/",
                          num(pr.get("final_price")), num(pr.get("price")), cat,
                          "https://www.sporter.com/media/catalog/product" + first(src.get("image") or [""]) if src.get("image") else "",
                          (src.get("stock") or {}).get("is_in_stock", True))
                if it:
                    out.setdefault(it["id"], it)
            if len(hits) < 24:
                break
    sporter.promo_messages = promos
    return list(out.values())


sporter.promo_messages = []


# ---------- Sun & Sand Sports (sportswear, gym equipment; server-rendered tiles with analytics JSON, KWD) ----------
SSS_PAGES = {"/sale": ("Clothing", 8), "/equipment": ("Gym equipment", 5)}  # path: (default category, pages of 96)
SSS_CATS = {"clothing": "Clothing", "footwear": "Clothing", "accessories": "Clothing", "equipment": "Gym equipment"}


def sss():
    out, base = {}, "https://en-kw.sssports.com"
    for path, (cat, pages) in SSS_PAGES.items():
        for p in range(pages):
            page = http_get(f"{base}{path}?start={p * 96}&sz=96")
            tiles = page.split('class="product-tile')[1:]
            for t in tiles:
                imp = re.search(r'data-gtm-enhanced-ecommerce-impression="([^"]+)"', t)
                link = re.search(r'href="(/[^"]+\.html)"', t)
                if not (imp and link):
                    continue
                d = json.loads(html.unescape(imp.group(1)))
                img = re.search(r'<img[^>]+(?:data-src|src)="(https://[^"]+)"', t)
                it = item("sss", d.get("item_variant_id") or d.get("item_id"), f"{d.get('item_brand', '')} {html.unescape(re.search(r'data-product-name="([^"]*)"', t).group(1))}".strip(),
                          base + link.group(1), num(d.get("price")), num(d.get("item_original_price")),
                          SSS_CATS.get(str(d.get("item_category", "")).lower(), cat), html.unescape(img.group(1)) if img else "")
                if it:
                    out.setdefault(it["id"], it)
            if len(tiles) < 96:
                break
    return list(out.values())


# ---------- Best Al-Yousifi (SAP Commerce OCC API behind best.com.kw; its robots.txt sets Crawl-delay 10, visits 04:00-08:45 UTC) ----------
BEST_CATS = {"gaming-nn": "Gaming"}


class OutsideVisitWindow(RuntimeError):
    """The source's robots.txt Visit-time excludes now: skip it and keep its last prices."""


def best(max_pages=12):
    now = time.gmtime()
    if not 400 <= now.tm_hour * 100 + now.tm_min < 845:  # the API host's robots.txt asks for visits between 04:00 and 08:45 UTC only
        raise OutsideVisitWindow("outside the visit window in Best's robots.txt (04:00-08:45 UTC); kept the last prices")
    out, api = {}, "https://mrflex.best.com.kw/occ/v2/best/products/search"
    for code, cat in BEST_CATS.items():
        for page in range(max_pages):
            r = json.loads(http_get(f"{api}?query=:relevance:category:{code}&pageSize=100&currentPage={page}&fields=FULL&lang=en&curr=KWD"))
            for p in r.get("products", []):
                img = next((i["url"] for i in p.get("images", []) if i.get("format") == "product"), "")
                it = item("best", p["code"], p.get("nameEn") or p.get("name"), "https://best.com.kw" + p["url"],
                          num((p.get("price") or {}).get("value")), num(p.get("wasPrice")), cat,
                          "https://mrflex.best.com.kw" + img if img.startswith("/") else img,
                          (p.get("stock") or {}).get("stockLevelStatus") != "outOfStock", p["code"])
                if it:
                    out.setdefault(it["id"], it)
            if page + 1 >= (r.get("pagination") or {}).get("totalPages", 0):
                break
    return list(out.values())


# ---------- Akelny: Kuwait supermarket price comparison (public search + product pages) ----------
# robots.txt disallows /api, so only the server-rendered pages are read. Terms forbid scraping "for commercial
# purposes" and bots beyond "reasonable use": this is personal, non-commercial and capped at ~90 pages a day.
AKELNY_QUERIES = {"red bull": "Energy drinks", "monster energy": "Energy drinks", "chicken breast": "Meat & poultry",
                  "protein bar": "Supplements", "whey protein": "Protein", "basmati rice": "Groceries", "eggs": "Groceries"}
AKELNY_ROW = re.compile(r'"storeId":"([\w-]+)","storeName":"([^"]+)"\}.*?"unit","children":"([^"]+)".*?"amount":([\d.]+)', re.S)


def _akelny_flight(page):
    return "".join(json.loads('"' + c + '"') for c in re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', page, re.S))


def akelny(per_query=12):
    base, out = "https://akelny.net", {}
    for q, cat in AKELNY_QUERIES.items():
        page = http_get(f"{base}/kw/browse?q={urllib.parse.quote(q)}")
        for slug in list(dict.fromkeys(re.findall(r'href="/kw/products/([^"?#]+)"', page)))[:per_query]:
            url = f"{base}/kw/products/{slug}"
            p = http_get(url)
            ld = next((json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(\{"@context":"https://schema.org","@type":"Product".*?)</script>', p)), {})
            name = ld.get("name") or slug.replace("-", " ")
            img = (ld.get("image") or [""])[0]
            for sid, store, stock, amount in AKELNY_ROW.findall(_akelny_flight(p)):
                if not store.strip():
                    continue
                it = item("akelny", f"{slug}:{sid}", f"{name} · {store}", url, num(amount), None, cat, img, stock.lower() == "in stock")
                if it:
                    it["store"] = store
                    out.setdefault(it["id"], it)
    return list(out.values())


# ---------- Restaurants: Burgan Bank card dining offers (public offers page) ----------
def burgan_dining():
    t = html.unescape(re.sub(r"\s+", " ", re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " | ", http_get("https://burgan.com/en/rewards/offers/"), flags=re.S)))
    t = re.sub(r"(\s*\|\s*)+", " | ", t)
    out = []
    for m in re.finditer(r"([^|]{2,60}) \| Discount: \|? ?([^|]+?) \|(?: ([^|]*?) \|)? Validity: until (\d{2}/\d{2}/\d{4}) \| Eligibility: ([^|]+)", t):
        name, disc, cond, until, elig = (x.strip() if x else "" for x in m.groups())
        d, mo, y = until.split("/")
        out.append({"source": "burgan", "name": name, "offer": f"{disc} {cond}".strip(), "until": f"{y}-{mo}-{d}",
                    "eligibility": elig, "url": "https://burgan.com/en/rewards/offers/"})
    return out


def _strip(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h or ""))).strip()


def boubyan_dining():
    """Boubyan's offers page reads this public JSON (robots.txt allows everything; the site terms have no automation clause)."""
    out, url = [], "https://www.bankboubyan.com/en/api/discounts_v1/?category=1"
    while url and len(out) < 300:
        r = json.loads(http_get(url))
        for d in r.get("data", []):
            cond = _strip(d.get("condition_description_en"))
            offer = d.get("offer_description_en") and _strip(d["offer_description_en"]) or cond.split(" Terms")[0]
            out.append({"source": "boubyan", "name": d["company_name_en"], "name_ar": d.get("company_name_ar"),
                        "offer": (d.get("description_en") or "") + (" – " + offer if offer else ""), "until": d.get("validity_to"),
                        "eligibility": ", ".join(c["name_en"] for c in d.get("cards", [])[:3]) or "Boubyan cards",
                        "code": d.get("promo_code") or "", "url": "https://www.bankboubyan.com/en/discounts-offers"})
        url = r.get("next")
    return out


NBK_DINING = ["dining/casual-dining", "dining/cafes", "dining/bakeries-and-desserts"]


def nbk_dining():
    """NBK's dining pages show their featured offers in the server HTML (no end date is published there)."""
    out = {}
    for path in NBK_DINING:
        url = f"https://www.nbk.com/kuwait/nbk-rewards/{path}.html"
        t = re.sub(r"(\s*\|\s*)+", " | ", _strip(re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " | ", http_get(url), flags=re.S)).replace("|", " | "))
        if "Recently Added |" not in t or "| More Offers" not in t:
            raise ValueError(f"NBK page layout changed: {url}")
        block = t.split("Recently Added |")[-1].split("| More Offers")[0]
        parts = [x.strip() for x in block.split("|") if x.strip()]
        for name, offer in zip(parts[::2], parts[1::2]):
            if len(name) < 60 and len(offer) > 15:
                out.setdefault(name, {"source": "nbk", "name": name, "offer": offer, "until": None, "eligibility": "NBK cards", "url": url})
    return list(out.values())


def kfh_dining():
    """KFH's card offers page lists every offer in the server HTML, grouped by category."""
    url = "https://www.kfh.com/en/home/Personal/Cards/Promotions/Cards-Offers-Promotions.html"
    t = re.sub(r"(\s*\|\s*)+", " | ", _strip(re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " | ", http_get(url), flags=re.S)).replace("|", " | "))
    sec = t.split("| Restaurants |")[-1].split("| Other Offers |")[0] if "| Restaurants |" in t else ""
    out = []
    for m in re.finditer(r"([^|]*?(?:Discount|discount|Off|off)[^|]*?) \| (?:Valid until|Offer valid till):? ([^|]+?) \|(?: ([^|]*?) \|)? Read more", sec):
        title, until, elig = m.group(1).strip(), m.group(2).strip(), (m.group(3) or "").strip()
        name = re.sub(r"^.*?\b(?:on|at|in)\s+", "", title)
        dm = re.search(r"(\d{1,2})-(\d{1,2})-\s*(\d{4})", until)
        d = f"{dm[3]}-{int(dm[2]):02d}-{int(dm[1]):02d}" if dm else dt_parse(until) or None
        out.append({"source": "kfh", "name": name, "offer": title, "until": d,
                    "eligibility": elig.rstrip(".") or "KFH cards", "url": url})
    return out


# ---------- Flyers / catalogues (ads21, tsawq): listings only, the prices are inside images ----------
def flyers():
    """Returns (flyers, errors). Each site may fail on its own (tsawq sometimes answers with a Cloudflare challenge)."""
    out, errors = [], {}
    try:
        out += _ads21()
    except Exception as e:
        errors["ads21"] = f"{type(e).__name__}: {str(e)[:120]}"
    try:
        out += _tsawq()
    except Exception as e:
        errors["tsawq"] = f"{type(e).__name__}: {str(e)[:120]}"
    seen, uniq = set(), []
    for f in out:
        if f["url"] not in seen:
            seen.add(f["url"])
            uniq.append(f)
    return uniq, errors


ADS21_PAGES = {"groceries": "Groceries", "electronics": "Electronics", "fashion": "Clothing", "other": "Other"}


def _ads21():
    out = []
    for slug, cat in ADS21_PAGES.items():
        out += _ads21_page(f"https://ads21.net/kw/{slug}/", cat)
    return out


def _ads21_page(url, cat):
    out = []
    page = http_get(url)
    for m in re.finditer(r'<article class="card" data-from="([\d-]+)" data-to="([\d-]+)">\s*<a class="card__link" href="([^"]+)" aria-label="([^"]+)"', page):
        store, _, title = html.unescape(m.group(4)).partition(" – ")
        out.append({"source": "ads21", "store": store, "title": title, "from": m.group(1), "until": m.group(2), "category": cat,
                    "url": "https://ads21.net" + m.group(3)})
    return out


def _tsawq():
    out = []
    page = http_get("https://tsawq.net/kw/en/home")  # a Cloudflare challenge raises HTTP 403: reported, never bypassed
    for m in re.finditer(r'<a href="(https://tsawq\.net/kw/en/offers/(\d+)/[^"]+)">\s*<h3>([^<]+)</h3>', page):
        title = html.unescape(m.group(3)).strip()
        until = re.search(r"to (\d{1,2} \w+ \d{4})", title)
        out.append({"source": "tsawq", "store": re.split(r" (?:offers|Offers)", title)[0], "title": title,
                    "until": dt_parse(until.group(1)) if until else "", "url": html.unescape(m.group(1))})
    return out


def dt_parse(s):
    import datetime as dt
    try:
        return dt.datetime.strptime(s, "%d %B %Y").date().isoformat()
    except ValueError:
        return ""


def fetch_url(url):
    """Fetch one product URL for the watchlist."""
    host = urllib.parse.urlsplit(url).netloc
    if "xcite.com" in host:
        return xcite_product(url)
    if "/products/" in url:
        return shopify_product(url)
    raise ValueError(f"No single-product adapter for {host}")


COUPON_RE = re.compile(r"(?i:promo ?code|coupon|discount code|use code|code|كود(?: الخصم)?|كوبون|الرمز)\s*[:：]?\s*[\"“'«]?([A-Z][A-Z0-9]{3,14})\b")
COUPON_STOP = {"HTTPS", "HTML", "JSON", "TRUE", "FALSE", "NULL", "UTF8", "SKU", "COPY", "APPLY", "HERE", "CODE"}


def find_coupons(text):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text))
    return sorted({c for c in COUPON_RE.findall(text) if c not in COUPON_STOP and not c.isdigit()})
