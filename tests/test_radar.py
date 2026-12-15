import datetime as dt
import gzip
import io
import json
import os
import tempfile
import time
import unittest
from unittest import mock

from radar import analysis as an
from radar import run, sources


def days_ago(n, today="2026-12-09"):
    return (dt.date.fromisoformat(today) - dt.timedelta(days=n)).isoformat()


def hist(first_days_ago, points, coverage=1.0, today="2026-12-09"):
    """points: [(days_ago, price, was), ...]"""
    tracked = first_days_ago
    return {"n": "x", "r": "t", "first": days_ago(first_days_ago, today), "seen": today,
            "d": max(1, round((tracked + 1) * coverage)), "h": [[days_ago(d, today), p, w] for d, p, w in points]}


def it(price, was=None, **kw):
    d = {"retailer": "t", "id": "t:1", "name": "Test thing", "url": "u", "price": price, "was": was,
         "category": "", "image": "", "in_stock": True, "model": []}
    d.update(kw)
    return d


T = "2026-12-09"


class Verdicts(unittest.TestCase):
    def test_new_item_is_insufficient_history_not_misleading(self):
        a = an.judge(it(80, 100), hist(5, [(5, 80, 100)]), T)
        self.assertEqual(a["verdict"], "insufficient_history")
        self.assertEqual(a["confidence"], "low")

    def test_14_days_never_establishes_misleading(self):
        # same price for 20 days with a 'was' claim: we did not see 100 charged, but that is not proof
        a = an.judge(it(80, 100), hist(20, [(20, 80, 100)]), T)
        self.assertEqual(a["verdict"], "unconfirmed")
        self.assertIn("was_not_seen_yet", a["flags"])
        self.assertNotIn("was_never_charged", a["flags"])

    def test_misleading_needs_90_well_covered_days(self):
        a = an.judge(it(79, 120), hist(120, [(120, 80, None), (0, 79, 120)]), T)
        self.assertEqual(a["verdict"], "misleading")
        self.assertIn("was_never_charged", a["flags"])
        self.assertEqual(a["confidence"], "high")

    def test_poor_coverage_blocks_misleading(self):
        a = an.judge(it(79, 120), hist(120, [(120, 80, None), (0, 79, 120)], coverage=0.4), T)
        self.assertEqual(a["verdict"], "unconfirmed")
        self.assertIn("was_not_seen_yet", a["flags"])

    def test_genuine_observed_drop(self):
        a = an.judge(it(80, 100), hist(40, [(40, 100, None), (0, 80, 100)]), T)
        self.assertEqual(a["verdict"], "genuine_low")
        self.assertEqual(a["real_pct"], 20.0)
        self.assertEqual(a["drop"]["pct"], 20.0)
        self.assertTrue(a["at_atl"])
        self.assertEqual(a["confidence"], "medium")

    def test_raised_before_sale(self):
        h = hist(130, [(130, 80, None), (34, 100, None), (0, 80, 100)])
        a = an.judge(it(80, 100), h, T)
        self.assertIn("raised_before_sale", a["flags"])

    def test_permanent_sale_is_misleading(self):
        a = an.judge(it(80, 100), hist(70, [(70, 80, 100)]), T)
        self.assertIn("permanent_sale", a["flags"])
        self.assertEqual(a["verdict"], "misleading")

    def test_implausible_not_rankable(self):
        x = it(0.1, 1.9)
        x["a"] = an.judge(x, hist(0, [(0, 0.1, 1.9)]), T)
        self.assertIn("implausible", x["a"]["flags"])
        self.assertFalse(an.rankable(x))

    def test_source_reliability_caps_confidence(self):
        self.assertEqual(an.confidence(200, 1.0, "medium"), "medium")


class History(unittest.TestCase):
    def test_record_only_on_change_and_counts_days(self):
        h = {}
        an.record(h, it(10), "2026-12-01")
        an.record(h, it(10), "2026-12-01")  # second run same day
        an.record(h, it(10), "2026-12-02")
        an.record(h, it(9, 10), "2026-12-03")
        self.assertEqual(h["t:1"]["h"], [["2026-12-01", 10, None], ["2026-12-03", 9, 10]])
        self.assertEqual(h["t:1"]["d"], 3)


class Units(unittest.TestCase):
    def cases(self):
        return [
            ("Sadia Whole Chicken Griller 2 X 1 Kg", 1.8, {"kg": 0.9}),
            ("Red Bull Energy Drink 250ml x 24", 9.6, {"L": 1.6}),
            ("ON Gold Standard Whey, 5 lbs (2.27 kg), 74 Servings", 29.6, {"serving": 0.4}),
            ("Chicken Breast 500g", 1.2, {"kg": 2.4}),
            ("ساديا دجاج 2 × 1 كجم", 1.8, {"kg": 0.9}),
            ("Probiotic 60 Veggie Capsules", 3.0, {"piece": 0.05}),
        ]

    def test_unit_prices(self):
        for name, price, want in self.cases():
            got = {u["per"]: u["value"] for u in an.unit_prices(name, price)}
            for k, v in want.items():
                self.assertAlmostEqual(got.get(k, -1), v, places=2, msg=name)

    def test_no_unit_for_tv(self):
        self.assertEqual(an.unit_prices("Samsung 65 inch TV", 100), [])


class Tags(unittest.TestCase):
    def test_interests(self):
        rules = json.load(open(os.path.join(run.CONFIG, "interests.json"), encoding="utf8"))
        t = lambda name, g="Other": an.tag({"name": name, "group": g}, rules)
        self.assertIn("creatine", t("Olimp Creatine Monohydrate 250 g"))
        self.assertIn("protein", t("Optimum Nutrition Gold Standard Whey 5 lbs"))
        self.assertIn("energy", t("Red Bull Energy Drink 250ml"))
        self.assertIn("chicken", t("Al Mutaheda Frozen Chicken Breast 500g"))
        self.assertIn("gym", t("CAP Barbell Dumbbell Set"))
        self.assertIn("gaming", t("Sony PlayStation 5 DualSense Controller"))
        self.assertIn("camping", t("Coleman 4 person tent"))
        self.assertNotIn("camping", t("High content cocoa"))
        self.assertNotIn("protein", t("Protein hair shampoo"))


class Helpers(unittest.TestCase):
    def test_model_tokens(self):
        self.assertEqual(sources.model_tokens("Apple iPhone 18 Pro, 256GB, MJR64AH/A - Silver"), ["MJR64AHA"])
        self.assertEqual(sources.model_tokens("Wansa 32-inch TV"), [])

    def test_item_drops_fake_was(self):
        self.assertIsNone(sources.item("t", 1, "n", "u", 10, 9)["was"])
        self.assertIsNone(sources.item("t", 1, "n", "u", 0))

    def test_coupons(self):
        self.assertEqual(sources.find_coupons("Use code <b>SAVE20</b> today"), ["SAVE20"])
        self.assertEqual(sources.find_coupons("استخدم كود: RAMADAN10"), ["RAMADAN10"])
        self.assertEqual(sources.find_coupons("no codes here, just JSON"), [])

    def test_compare_and_delivery(self):
        ret = {"a": {"delivery_fee": 0}, "b": {"delivery_fee": 1, "free_over": 50}}
        x = it(30, retailer="a", id="a:1", model=["ABC1234"])
        y = it(29.5, retailer="b", id="b:1", model=["ABC1234"])
        an.compare([x, y], ret)
        self.assertTrue(x["cheapest"])
        self.assertFalse(y["cheapest"])
        self.assertEqual(an.delivery(it(60, retailer="b"), ret), 0.0)

    def test_compare_skips_generic_tokens(self):
        xs = [it(10 + k, retailer="b", id=f"b:{k}", model=["INSTA360"]) for k in range(5)]
        a = it(9, retailer="a", id="a:1", model=["INSTA360"])
        an.compare(xs + [a], {})
        self.assertNotIn("compare", a)

    def test_robots_404_allows_5xx_blocks(self):
        import urllib.error
        for code, want in [(404, True), (503, False)]:
            sources._robots.clear()
            err = urllib.error.HTTPError("u", code, "x", {}, None)
            with mock.patch.object(sources._opener, "open", side_effect=err):
                self.assertEqual(sources.allowed("https://example.test/page"), want)
        sources._robots.clear()


class Alerts(unittest.TestCase):
    def test_target_alert_dedup(self):
        x = it(9)
        x["a"] = an.judge(x, hist(0, [(0, 9, None)]), T)
        w = [{"query": "test thing", "target": 10}]
        an.check_watch(w, {"t:1": x}, [x])
        sent = {}
        self.assertEqual(len(an.new_alerts(w, {"t:1": x}, sent, T)), 1)
        self.assertEqual(an.new_alerts(w, {"t:1": x}, sent, T), [])  # same price: no repeat
        x["price"] = 8.5
        self.assertEqual(len(an.new_alerts(w, {"t:1": x}, sent, T)), 1)  # fell further

    def test_big_drop_alert_without_target(self):
        x = it(80)
        x["a"] = an.judge(x, hist(30, [(30, 100, None), (0, 80, None)]), T)
        why = an.exceptional({"query": "x"}, x)
        self.assertTrue(any("dropped 20.0%" in r for r in why))


class PriceTrust(unittest.TestCase):
    """Out-of-stock, stale and Akelny pack-size prices never become alerts, rankings or 'cheapest' claims."""
    def ak(self, price, store, name="Red Bull Sugar Free Energy Drink 6 x 250ml", h=None):
        x = it(price, id=f"akelny:rb:{store}", retailer="akelny", name=f"{name} · {store}", url="https://akelny.net/kw/products/rb",
               category="Energy drinks", model=["redbull"])
        return x, h or hist(0, [(0, price, None)])

    def test_akelny_multipack_never_alerts(self):
        x, h = self.ak(0.51, "Sultan", h=hist(30, [(30, 2.5, None), (0, 0.51, None)]))  # 80% "drop" = pack-size mix-up
        an.check_listings([x])
        x["a"] = an.judge(x, h, T, "medium")
        self.assertIn("pack_size_unverified", x["a"]["flags"])
        self.assertEqual(x["a"]["verdict"], "none")
        w = [{"query": "red bull", "target": 2}]
        an.check_watch(w, {x["id"]: x}, [x])
        self.assertIsNone(w[0]["best"])
        self.assertFalse(w[0]["hit"])
        self.assertEqual(an.new_alerts(w, {x["id"]: x}, {}, T), [])

    def test_akelny_price_outlier_and_drop_ignored(self):
        xs = [self.ak(p, s, name="Red Bull 250ml")[0] for p, s in [(0.45, "A"), (0.5, "B"), (0.2, "C")]]
        an.check_listings(xs)
        self.assertEqual([("price_outlier" in x.get("checks", [])) for x in xs], [False, False, True])
        a = xs[0]
        a["a"] = an.judge(a, hist(30, [(30, 0.6, None), (0, 0.45, None)]), T, "medium")
        self.assertEqual(a["a"]["verdict"], "none")  # 25% "drop" is not called a discount
        self.assertEqual(an.exceptional({"query": "red bull"}, a), [])
        why = an.exceptional({"query": "red bull", "target": 0.5}, a)
        self.assertEqual(len(why), 1)
        self.assertIn("confirm the pack size", why[0])

    def test_out_of_stock_not_recorded_or_alerted(self):
        x = it(5, in_stock=False)
        x["a"] = an.judge(x, hist(30, [(30, 10, None), (0, 5, None)]), T)
        self.assertEqual(an.exceptional({"query": "test", "target": 6}, x), [])
        y = it(7, id="t:2")
        y["a"] = an.judge(y, hist(0, [(0, 7, None)]), T)
        w = [{"query": "test", "target": 6}]
        an.check_watch(w, {"t:1": x, "t:2": y}, [x, y])
        self.assertEqual(w[0]["best"]["id"], "t:2")  # cheaper out-of-stock item is not "best"
        self.assertFalse(w[0]["hit"])
        self.assertEqual([m["available"] for m in w[0]["matches"]], [True, False])
        z = it(9, id="t:3", model=["abc123"], retailer="r1")
        z["a"] = an.judge(z, hist(0, [(0, 9, None)]), T)
        x.update(model=["abc123"], retailer="r2")
        an.compare([x, z], {})
        self.assertNotIn("compare", z)  # out-of-stock item is not offered as a cheaper alternative


class AccessCheck(unittest.TestCase):
    def test_classification(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("ca", os.path.join(os.path.dirname(run.CONFIG), "scripts", "check_access.py"))
        ca = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(ca)
        self.assertTrue(ca.protected(302, "https://team.cloudflareaccess.com/cdn-cgi/access/login/x"))
        self.assertTrue(ca.protected(403, ""))
        self.assertTrue(ca.protected(302, "/login"))
        self.assertFalse(ca.protected(302, "https://evil.example/login"))
        self.assertFalse(ca.protected(302, "/"))
        self.assertFalse(ca.protected(200, ""))
        self.assertFalse(ca.protected(404, ""))
        self.assertFalse(ca.protected(302, "https://evil.example/cloudflareaccess.com"))
        self.assertEqual(len([u for u in ca.urls("p") if ".p.pages.dev" in u]), 3)  # random deployment hash, branch alias, branch alias data
        w = ca.urls("q8.me.workers.dev")
        self.assertIn("https://q8.me.workers.dev/data/history.json", w)
        self.assertIn("https://q8.me.workers.dev/data/catalog.json", w)
        self.assertEqual(len([u for u in w if "-q8.me.workers.dev" in u]), 2)  # preview URLs


class NoSecretsInFrontend(unittest.TestCase):
    def test_no_github_tokens_or_token_ui_in_site(self):
        import re
        docs = os.path.join(os.path.dirname(run.CONFIG), "docs")
        for root, _, files in os.walk(docs):
            for f in files:
                if f.endswith((".html", ".js", ".json", ".webmanifest")):
                    text = open(os.path.join(root, f), encoding="utf8", errors="ignore").read()
                    self.assertIsNone(re.search(r"gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}", text), f)
                    self.assertNotIn("api.github.com", text, f)
                    self.assertNotIn("localStorage.token", text, f)


class SecurityHeaders(unittest.TestCase):
    def test_headers_file_matches_page(self):
        import importlib.util
        path = os.path.join(os.path.dirname(run.CONFIG), "scripts", "csp.py")
        spec = importlib.util.spec_from_file_location("csp", path); csp = importlib.util.module_from_spec(spec); spec.loader.exec_module(csp)
        with open(os.path.join(csp.DOCS, "_headers"), encoding="utf8") as f:
            self.assertEqual(f.read(), csp.headers(), "index.html changed: run python3 scripts/csp.py")
        with open(csp.WORKER, encoding="utf8") as f:
            self.assertEqual(f.read(), csp.worker_module(), "run python3 scripts/csp.py")
        self.assertIn("frame-ancestors 'none'", csp.headers())
        self.assertNotIn("'unsafe-eval'", csp.headers())


class Adapters(unittest.TestCase):
    """Offline parser checks with trimmed copies of the live 2026-12-09 page shapes."""

    def test_sporter_next_data(self):
        nd = {"props": {"pageProps": {"pageData": {"childrenTree": {"1": {"name": "Gym Buddies - Code : GYMBUD"}},
              "products": {"hits": [{"_source": {"sku": "101532", "name": ["Dymatize ISO 100 - 5 lbs."], "url_key": ["dymatize-iso-100-7165"],
                           "image": ["/1/0/a.jpg"], "stock": {"is_in_stock": True}, "price_data": {"final_price": 58.15, "price": 69.78}}}]}}}}}
        page = '<script id="__NEXT_DATA__" type="application/json">' + json.dumps(nd) + "</script>"
        with mock.patch.object(sources, "http_get", return_value=page):
            got = sources.sporter()
        self.assertEqual(len(got), 1)
        self.assertEqual((got[0]["price"], got[0]["was"], got[0]["url"]), (58.15, 69.78, "https://www.sporter.com/en-kw/dymatize-iso-100-7165/"))
        self.assertIn("GYMBUD", sources.find_coupons(sources.sporter.promo_messages[0]))

    def test_sss_tiles(self):
        imp = json.dumps({"item_variant_id": "NBMR530SG-110", "item_brand": "New Balance", "price": 28, "item_original_price": 55, "item_category": "Footwear"})
        tile = ('<div class="product-tile js-product-tile" data-pid="NBMR530SG-110" data-product-name="Men&#39;s 530 Shoe" '
                f'data-gtm-enhanced-ecommerce-impression="{sources.html.escape(imp)}"><a href="/new-balance-mens-530-shoe/NBMR530SG-110.html">'
                '<img src="https://en-kw.sssports.com/i.jpg?sw=400&amp;sh=400"></a></div>')
        with mock.patch.object(sources, "http_get", return_value=tile):
            got = sources.sss()
        self.assertEqual((got[0]["name"], got[0]["price"], got[0]["was"], got[0]["category"]), ("New Balance Men's 530 Shoe", 28, 55, "Clothing"))
        self.assertTrue(got[0]["image"].endswith("sw=400&sh=400"))

    def test_xcite_search_and_product(self):
        res = {"results": [{"nbPages": 1, "hits": [{"objectID": "551718", "slug": "jbl-flip-7", "name": "JBL Flip 7", "price": 32.9, "unmodifiedPrice": 59.9,
                                                     "inStock": True, "categories": {"lvl0": ["Best Deals", "Phones & Personal Audio"]}, "crossLanguage": "جي بي إل - JBL"}]}]}
        with mock.patch.object(sources, "http_get", return_value=json.dumps(res)):
            got = sources.xcite()
        self.assertEqual((got[0]["price"], got[0]["was"], got[0]["category"], got[0]["name_ar"]), (32.9, 59.9, "Phones & Personal Audio", "جي بي إل"))
        nd = {"props": {"pageProps": {"meta": {"product": {"sku": "551718", "name": "JBL Flip 7", "status": "InStock", "price": {"value": 32.9, "valueUnmodified": 59.9}}}}}}
        page = '<script id="__NEXT_DATA__" type="application/json">' + json.dumps(nd) + "</script>"
        with mock.patch.object(sources, "http_get", return_value=page):
            p = sources.xcite_product("https://www.xcite.com/jbl-flip-7/p")
        self.assertEqual((p["price"], p["was"], p["url"]), (32.9, 59.9, "https://www.xcite.com/jbl-flip-7/p"))

    def test_best_occ_api_and_visit_window(self):
        res = {"pagination": {"totalPages": 1}, "products": [{"code": "16-AM0029NE", "nameEn": "HP OMEN Gaming Laptop", "url": "/All-Categories/HP-OMEN/p/16-AM0029NE",
               "price": {"value": 549.9}, "wasPrice": 699.9, "stock": {"stockLevelStatus": "inStock"}, "images": [{"format": "product", "url": "/medias/a.jpg"}]}]}
        inside, outside = time.struct_time((2026, 12, 10, 4, 17, 0, 3, 344, 0)), time.struct_time((2026, 12, 10, 8, 50, 0, 3, 344, 0))
        with mock.patch.object(sources, "http_get", return_value=json.dumps(res)) as get, mock.patch.object(sources.time, "gmtime", return_value=inside):
            got = sources.best()
        self.assertEqual((got[0]["price"], got[0]["was"], got[0]["url"], got[0]["image"]),
                         (549.9, 699.9, "https://best.com.kw/All-Categories/HP-OMEN/p/16-AM0029NE", "https://mrflex.best.com.kw/medias/a.jpg"))
        self.assertEqual(get.call_count, len(sources.BEST_CATS))
        with mock.patch.object(sources, "http_get") as get, mock.patch.object(sources.time, "gmtime", return_value=outside):
            self.assertRaises(RuntimeError, sources.best)  # robots.txt Visit-time 0400-0845 UTC
            get.assert_not_called()

    def test_sultan_search_merges_with_widgets(self):
        widgets = {"widgets": [], "widgetList": [{"widgetType": "homepage-hot-deals", "product": [{"sku": "1", "name": "Rice", "price": "3.1", "spclprice": "2.45", "is_in_stock": 1}]}]}
        search = {"products": {"product_list": [{"sku": "2", "name": "Chicken Breast", "product_measurement": "1 kg", "price": "1.99", "spclprice": "", "is_in_stock": 1}]}}
        def fake(url, data=None, headers=None):
            if data is None:
                return ""
            if url.endswith("/search"):
                return json.dumps(search if json.loads(data)["search_data"] == "chicken breast" else {"products": None})
            return json.dumps(widgets)
        with mock.patch.object(sources, "http_get", side_effect=fake):
            got = {i["id"]: i for i in sources.sultan_center()}
        self.assertEqual((got["sultan:1"]["price"], got["sultan:1"]["was"], got["sultan:1"]["category"]), (2.45, 3.1, "Groceries"))
        self.assertEqual((got["sultan:2"]["name"], got["sultan:2"]["category"]), ("Chicken Breast 1 kg", "Meat & poultry"))

    def test_http_get_decodes_gzip(self):
        class Resp(io.BytesIO):
            headers = {"Content-Encoding": "gzip"}
            def __enter__(self): return self
            def __exit__(self, *a): pass
        with mock.patch.object(sources, "allowed", return_value=True), mock.patch.object(sources._opener, "open", return_value=Resp(gzip.compress("سعر 1.750 KD".encode()))):
            self.assertEqual(sources.http_get("https://example.com/x"), "سعر 1.750 KD")

    def test_akelny_store_rows(self):
        flight = ('[{"storeId":"grandhyper","storeName":"Grand Hyper"}],["$","div",null,{"className":"unit","children":"In stock"}]]}]]}],'
                  '["$","div",null,{"className":"p","children":["$","$L3b",null,{"amount":0.51,"country":"kw"}]}]'
                  '[{"storeId":"sultan","storeName":"Sultan Center"}],["$","div",null,{"className":"unit","children":"Out of stock"}]]}]]}],'
                  '["$","div",null,{"className":"p","children":["$","$L3b",null,{"amount":0.5,"country":"kw"}]}]')
        product = ('<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Red Bull 250ml","image":["https://i/x.jpg"]}</script>'
                   '<script>self.__next_f.push([1,' + json.dumps(flight) + '])</script>')
        pages = {"browse": '<a href="/kw/products/red-bull-250ml">x</a><a href="/kw/products/red-bull-250ml">dup</a>', "product": product}
        with mock.patch.object(sources, "AKELNY_QUERIES", {"red bull": "Energy drinks"}), \
             mock.patch.object(sources, "http_get", side_effect=lambda u, *a, **k: pages["browse" if "browse" in u else "product"]) as get:
            got = {i["store"]: i for i in sources.akelny()}
        self.assertEqual(get.call_count, 2)  # one search page, one product page (duplicate link fetched once)
        self.assertEqual((got["Grand Hyper"]["price"], got["Grand Hyper"]["in_stock"], got["Grand Hyper"]["category"]), (0.51, True, "Energy drinks"))
        self.assertEqual((got["Sultan Center"]["price"], got["Sultan Center"]["in_stock"]), (0.5, False))
        self.assertEqual(got["Grand Hyper"]["name"], "Red Bull 250ml · Grand Hyper")

    def test_bank_offer_parsers(self):
        page1 = {"next": "https://www.bankboubyan.com/en/api/discounts_v1/?category=1&page=2", "data": [{"company_name_en": "Try Merci", "company_name_ar": "ميرسي",
                 "description_en": "10%", "condition_description_en": "<ul><li>10% discount</li></ul><p>Terms &amp; Conditions:</p>", "offer_description_en": "",
                 "validity_to": "2026-12-31", "promo_code": "BBYN10", "cards": [{"name_en": "Visa Platinum"}]}]}
        page2 = {"next": None, "data": []}
        with mock.patch.object(sources, "http_get", side_effect=[json.dumps(page1), json.dumps(page2)]):
            b = sources.boubyan_dining()
        self.assertEqual((b[0]["name"], b[0]["until"], b[0]["code"], b[0]["offer"]), ("Try Merci", "2026-12-31", "BBYN10", "10% – 10% discount"))
        kfh = ('<li>Apparel</li><li>Restaurants</li><li>Other Offers</li><h3>Apparel</h3><p>25% Discount on Golden Frog</p><p>Valid until 31-12-2026</p><a>Read more</a>'
               '<h3>Restaurants</h3><p>15% Discount on Petra</p><p>Valid until 31-12- 2026</p><p>All KFH cards on Petra...</p><a>Read more</a><h3>Other Offers</h3>')
        with mock.patch.object(sources, "http_get", return_value=kfh):
            k = sources.kfh_dining()
        self.assertEqual([(x["name"], x["until"]) for x in k], [("Petra", "2026-12-31")])
        nbk = "<p>Recently Added</p><h4>GIA</h4><p>Enjoy 10% instant discount when ordering at GIA's store.</p><a>More Offers</a>"
        with mock.patch.object(sources, "NBK_DINING", ["dining/cafes"]), mock.patch.object(sources, "http_get", return_value=nbk):
            n = sources.nbk_dining()
        self.assertEqual((n[0]["name"], n[0]["until"]), ("GIA", None))
        with mock.patch.object(sources, "NBK_DINING", ["dining"]), mock.patch.object(sources, "http_get", return_value="<p>menu</p>"):
            self.assertRaises(ValueError, sources.nbk_dining)  # layout change is reported, not parsed into junk

    def test_manual_prices_become_history(self):
        hist = {}
        entries = [{"name": "Red Bull 250ml", "store": "Co-op", "price": 0.55, "date": "2026-11-20"},
                   {"name": "Red Bull 250ml", "store": "Co-op", "price": 0.5, "was": 0.55, "date": "2026-12-09", "source": "receipt"},
                   {"name": "Future", "store": "Co-op", "price": 1, "date": "2099-01-01"},
                   {"name": "Bad", "store": "Co-op", "price": "x", "date": "2026-12-01"}, "junk"]
        got = run.manual_items(entries, hist, "2026-12-10")
        self.assertEqual(len(got), 1)
        h = hist[got[0]["id"]]
        self.assertEqual((h["first"], h["d"], h["h"]), ("2026-11-20", 2, [["2026-11-20", 0.55, None], ["2026-12-09", 0.5, 0.55]]))
        self.assertEqual((got[0]["price"], got[0]["observed"], got[0]["retailer"]), (0.5, "2026-12-09", "manual"))

    def test_contract_blocked_sources_stay_out(self):
        # Tilga's terms forbid robots and data extraction; balek's forbid automated collection; Talabat's forbid scraping.
        for k in ("tilga", "balek", "talabat", "grandhyper", "eureka", "aivi", "sweetstore", "lulu"):
            self.assertNotIn(k, run.ADAPTERS)
        self.assertFalse(hasattr(sources, "tilga"))


class EndToEnd(unittest.TestCase):
    def run_main(self, d, **kw):
        cfg = os.path.join(d, "cfg")
        with mock.patch.object(run, "DATA", os.path.join(d, "data")), mock.patch.object(run, "CONFIG", cfg):
            return run.main(T, flyers_fn=lambda: ([{"store": "S", "title": "t", "until": "2026-12-12", "url": "f"}], {"tsawq": "403"}),
                            dining_fn=lambda: [{"name": "R", "offer": "10%", "until": "2026-12-31"}], **kw)

    def test_full_then_watch_run(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "cfg"))
            with open(os.path.join(d, "cfg", "watchlist.json"), "w") as f:
                json.dump([{"query": "test", "target": 100}], f)
            boom = mock.Mock(side_effect=RuntimeError("blocked"))
            heavy = mock.Mock(return_value=[it(5, id="blink:1", retailer="blink", name="Other")])
            oos = lambda: [it(40, 60, id="oos:1", retailer="oos", name="Test gone", in_stock=False)]
            self.assertEqual(self.run_main(d, adapters={"ok": lambda: [it(50, 60)], "bad": boom, "blink": heavy, "oos": oos}), 0)
            self.assertNotIn("oos:1", json.load(open(os.path.join(d, "data", "history.json"))))  # only payable prices recorded
            out = json.load(open(os.path.join(d, "data", "latest.json")))
            self.assertEqual(out["status"]["bad"]["status"], "error")
            self.assertEqual(out["status"]["tsawq"]["status"], "error")
            cat = json.load(open(os.path.join(d, "data", "catalog.json")))
            self.assertEqual({r["id"]: r.get("v", "none") for r in cat["items"]}["t:1"], "insufficient_history")
            self.assertIn("oos:1", {r["id"] for r in cat["items"]})  # the catalogue keeps unavailable products
            self.assertNotIn("items", out)
            self.assertEqual(len(out["alerts"]), 1)
            self.assertTrue(os.path.exists(os.path.join(d, "data", "alert.md")))
            # watch run: heavy source skipped, its items kept, same alert not repeated
            self.assertEqual(self.run_main(d, adapters={"ok": lambda: [it(50, 60)], "blink": heavy}, watch_mode=True), 0)
            self.assertEqual(heavy.call_count, 1)
            out = json.load(open(os.path.join(d, "data", "latest.json")))
            self.assertEqual(out["status"]["blink"]["status"], "ok")  # carried over from the full run
            hist_ = json.load(open(os.path.join(d, "data", "history.json")))
            self.assertEqual(hist_["blink:1"]["d"], 1)  # not re-observed by the watch run
            self.assertEqual(out["alerts"], [])
            self.assertFalse(os.path.exists(os.path.join(d, "data", "alert.md")))


    def test_visit_window_skip_keeps_last_items(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "cfg"))
            with open(os.path.join(d, "cfg", "manual_prices.json"), "w") as f:
                json.dump([{"name": "Red Bull", "store": "Co-op", "price": 0.5, "date": T}], f)
            first = mock.Mock(return_value=[it(9, 12, id="best:1", retailer="best", name="Pad")])
            self.run_main(d, adapters={"best": first})
            skipped = mock.Mock(side_effect=sources.OutsideVisitWindow("outside window"))
            self.run_main(d, adapters={"best": skipped})  # e.g. "Full refresh" pressed in the afternoon
            out = json.load(open(os.path.join(d, "data", "latest.json")))
            cat = {r["id"]: r for r in json.load(open(os.path.join(d, "data", "catalog.json")))["items"]}
            self.assertEqual((out["status"]["best"]["status"], out["status"]["best"]["count"]), ("skipped", 1))
            self.assertIn("best:1", cat)
            self.assertEqual(json.load(open(os.path.join(d, "data", "history.json")))["best:1"]["d"], 1)
            self.assertIn("not_current", cat["best:1"]["fl"])  # shown as last known price
            self.assertEqual(out["status"]["best"]["checked"], T)
            self.assertIn("manual:co-op-red-bull", cat)

class Catalog(unittest.TestCase):
    def test_sections(self):
        S = lambda **kw: an.section(it(1, **kw))
        self.assertEqual(S(name="Red Bull 250ml", tags=["energy"], group="Groceries"), "energy")
        self.assertEqual(S(name="Chicken breast 1kg", group="Groceries"), "protein_food")
        self.assertEqual(S(name="صدور دجاج", group="Groceries"), "protein_food")
        self.assertEqual(S(name="Basmati rice 5kg", group="Groceries"), "groceries")
        # Arabic matches whole words: أبيض (white) is not بيض (eggs), محمصة (roasted) is not حمص
        self.assertEqual(S(name="Led Bulb E27", name_ar="لمبة أبيض دافئ", group="Groceries"), "groceries")
        self.assertEqual(S(name="Coffee", name_ar="قهوة محمصة", group="Groceries"), "groceries")
        self.assertEqual(S(name="Eggs", name_ar="البيض الطازج", group="Groceries"), "protein_food")
        self.assertEqual(S(name="Nike running shoes", group="Electronics"), "clothing")
        self.assertEqual(S(name="DualSense controller", group="Gaming"), "gaming")
        self.assertEqual(S(name="Tent 4 person", group="Electronics", category="Outdoor & Travel"), "outdoor")
        self.assertEqual(S(name="Dior Sauvage", group="Electronics", category="Perfumes"), "other")
        self.assertEqual(S(name="Samsung TV", group="Electronics", category="Smart TV"), "electronics")
        self.assertEqual(S(name="Whey 2lb", group="Supplements"), "supplements")
        self.assertEqual(S(name="Adjustable dumbbell", group="Electronics", tags=["gym"]), "gym")

    def test_brands_need_three_products(self):
        xs = [it(1, name=n) for n in ("Sony WH-1000", "Sony PS5", "sony TV", "Bose QC", "Wireless mouse", "Wireless pad", "Wireless kb")]
        an.brands(xs)
        self.assertEqual([x["brand"] for x in xs], ["Sony", "Sony", "Sony", None, None, None, None])

    def test_pack_unpack_roundtrip(self):
        x = it(5, 8, name_ar="شيء", model=["ab12"])
        x.update(a=an.judge(x, hist(2, [(2, 6, 8), (0, 5, 8)]), T), section="other", tags=[], delivery=1, brand=None,
                 _h=hist(2, [(2, 6, 8), (0, 5, 8)]))
        x["url"] = "https://shop.example/products/1"
        sites = {"t": "https://shop.example"}
        row = run.pack(x, T, {"t": T}, sites)
        self.assertEqual((row["pp"], row["pd"], row.get("lo"), row["hi"], row["s"]), (6, T, None, 6, True))  # lo omitted: equals price
        self.assertNotIn("ck", row)  # checked today with its source: not repeated on every row
        self.assertNotIn("u", row)   # Shopify URL rebuilt from the store address
        back = run.unpack(row, sites)
        self.assertEqual(back, {k: x[k] for k in ("id", "name", "name_ar", "retailer", "url", "price", "was", "category", "image", "in_stock", "model")})

    def test_changes(self):
        y = days_ago(1, T)
        history = {"t:new": {"n": "N", "r": "t", "first": T, "seen": T, "h": [[T, 5, None]]},
                   "t:down": {"n": "D", "r": "t", "first": y, "seen": T, "h": [[y, 10, None], [T, 8, None]]},
                   "t:end": {"n": "E", "r": "t", "first": y, "seen": T, "h": [[y, 8, 10], [T, 8, None]]},  # sale ended, same price
                   "t:same": {"n": "S", "r": "t", "first": y, "seen": T, "h": [[y, 3, None]]},
                   "t:gone": {"n": "G", "r": "t", "first": y, "seen": y, "h": [[y, 7, None]]},
                   "t:oos": {"n": "O", "r": "t", "first": y, "seen": y, "h": [[y, 4, None]]},
                   "z:skip": {"n": "Z", "r": "z", "first": y, "seen": y, "h": [[y, 4, None]]}}
        items = [it(5, id="t:new"), it(8, id="t:down"), it(8, id="t:end"), it(3, id="t:same"), it(4, id="t:oos", in_stock=False)]
        c = run.changes(history, items, {"items": [{"id": "t:gone", "n": "G", "r": "t", "i": "img"}]}, {}, {"t"}, T)
        self.assertEqual((c["new"], c["dropped"], c["raised"], c["unchanged"]), (["t:new"], ["t:down"], ["t:end"], 1))
        ex = {e["id"]: e for e in c["expired"]}
        self.assertEqual(set(ex), {"t:gone", "t:oos"})  # z was not fetched today: not judged
        self.assertEqual((ex["t:gone"]["i"], ex["t:gone"]["gone"], ex["t:oos"]["gone"], ex["t:oos"]["last"]), ("img", True, False, 4))

    def test_schedule_reads_workflow_crons(self):
        self.assertEqual(run.schedule()["full"][0], "17 4 * * *")


if __name__ == "__main__":
    unittest.main()
