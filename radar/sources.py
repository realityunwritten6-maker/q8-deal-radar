"""Retailer adapters. Each returns a list of item dicts:
{retailer, id, name, url, price, was, category, image, in_stock, model}
Only public pages/feeds that robots.txt allows are fetched (checked in http_get).
"""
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
    host = urllib.parse.urlsplit(url).netloc
    wait = DELAY - (time.time() - _last.get(host, 0))
    if wait > 0:
        time.sleep(wait)
    h = {"User-Agent": UA, "Accept-Language": "en-US,en;q=0.8,ar;q=0.5"}
    h.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=h)
    try:
        with _opener.open(req, timeout=40) as r:
            return r.read().decode("utf8", "ignore")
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
        "category": category or "", "image": image or "", "in_stock": bool(in_stock),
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


def xcite():
    items = {}
    for path in ["/", "/flyer"]:
        for it in _xcite_items(http_get("https://www.xcite.com" + path)):
            items[it["id"]] = it
    return list(items.values())


def xcite_product(url):
    its = [i for i in _xcite_items(http_get(url)) if url.rstrip("/").endswith(i["url"].split("xcite.com")[-1].rstrip("/"))]
    return its[0] if its else None


# ---------- The Sultan Center (public JSON used by its own web homepage) ----------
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


# ---------- Tilga (marketplace; server-rendered list pages with KWD price and struck-through price) ----------
TILGA_PAGES = {
    "https://tilga.com.kw/cat/641/strength-training-in-kuwait/prods/": "Gym equipment",
    "https://tilga.com.kw/cat/632/fitness-accessories-in-kuwait/prods/": "Gym equipment",
    "https://tilga.com.kw/cat/1620/vitamins-minerals-supplements/prods/": "Supplements",
    "https://tilga.com.kw/cat/500/tents-shelters-in-kuwait/prods/": "Camping & outdoor",
    "https://tilga.com.kw/cat/501/sleeping-bags-mattresses-kuwait/prods/": "Camping & outdoor",
    "https://tilga.com.kw/cat/503/coolers-in-kuwait/prods/": "Camping & outdoor",
    "https://tilga.com.kw/cat/71/gaming-consoles-in-kuwait/prods/": "Gaming",
    "https://tilga.com.kw/cat/72/gaming-controllers-in-kuwait/prods/": "Gaming",
    "https://tilga.com.kw/cat/140/video-games-in-kuwait/prods/": "Gaming",
    "https://tilga.com.kw/cat/643/fitness-clothing-in-kuwait/prods/": "Clothing",
}


def _tilga_price(fragment):
    m = re.search(r'<span class="amt">([\d,]+)</span>(?:\.<span class="dec">(\d+)</span>)?', fragment or "")
    return num(m.group(1) + "." + (m.group(2) or "0")) if m else None


def tilga():
    out = {}
    for url, cat in TILGA_PAGES.items():
        page = http_get(url)
        for li in re.findall(r'<li class="item p\d+">(.*?)</li>', page, re.S):
            link = re.search(r'href="(/prod/(\d+)/)" class="nm">([^<]+)</a>', li)
            blk = li.partition('<span class="price_blk">')[2]
            if not (link and blk):
                continue
            cur = re.search(r'<span class="price[^"]*">(.*?)</span></span>', blk, re.S)
            was = re.search(r'<del class="price">(.*?)</del>', blk, re.S)
            img = re.search(r'<img src="([^"]+)"', li)
            it = item("tilga", link.group(2), link.group(3), "https://tilga.com.kw" + link.group(1),
                      _tilga_price(cur.group(1) if cur else ""), _tilga_price(was.group(1)) if was else None, cat,
                      img.group(1) if img else "")
            if it:
                out[it["id"]] = it
    return list(out.values())


def tilga_product(url):
    page = http_get(url)
    for raw in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        d = json.loads(raw)
        if d.get("@type") == "Product":
            offers = d["offers"] if isinstance(d["offers"], list) else [d["offers"]]
            o = min(offers, key=lambda o: num(o.get("price")) or 1e9)
            pid = re.search(r"/prod/(\d+)", url).group(1)
            return item("tilga", pid, d.get("name"), url, num(o.get("price")), None, "", "", "InStock" in str(o.get("availability", "InStock")))
    return None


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
    if "tilga.com.kw" in host:
        return tilga_product(url)
    if "/products/" in url:
        return shopify_product(url)
    raise ValueError(f"No single-product adapter for {host}")


COUPON_RE = re.compile(r"(?i:promo ?code|coupon|discount code|use code|code|كود(?: الخصم)?|كوبون|الرمز)\s*[:：]?\s*[\"“'«]?([A-Z][A-Z0-9]{3,14})\b")
COUPON_STOP = {"HTTPS", "HTML", "JSON", "TRUE", "FALSE", "NULL", "UTF8", "SKU", "COPY", "APPLY", "HERE", "CODE"}


def find_coupons(text):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text))
    return sorted({c for c in COUPON_RE.findall(text) if c not in COUPON_STOP and not c.isdigit()})
