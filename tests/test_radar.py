import datetime as dt
import json
import os
import tempfile
import unittest
from unittest import mock

from radar import run, sources


def hist(first, points):
    return {"n": "x", "r": "t", "first": first, "seen": points[-1][0], "h": points}


def it(price, was=None, **kw):
    d = {"retailer": "t", "id": "t:1", "name": "Test thing", "url": "u", "price": price, "was": was,
         "category": "", "image": "", "in_stock": True, "model": []}
    d.update(kw)
    return d


class Judge(unittest.TestCase):
    def test_new_item_is_unverified(self):
        a = run.judge(it(80, 100), hist("2026-12-01", [["2026-12-01", 80, 100]]), "2026-12-09")
        self.assertEqual(a["verdict"], "unverified")
        self.assertEqual(a["claimed_pct"], 20.0)

    def test_genuine_drop_to_90_day_low(self):
        h = hist("2026-09-01", [["2026-09-01", 100, None], ["2026-12-09", 80, 100]])
        a = run.judge(it(80, 100), h, "2026-12-09")
        self.assertEqual(a["verdict"], "genuine")
        self.assertEqual(a["real_pct"], 20.0)
        self.assertNotIn("was_never_charged", a["flags"])

    def test_inflated_was_price_is_misleading(self):
        # always sold at 80, now "was 120, now 79"
        h = hist("2026-09-01", [["2026-09-01", 80, None], ["2026-12-09", 79, 120]])
        a = run.judge(it(79, 120), h, "2026-12-09")
        self.assertEqual(a["verdict"], "misleading")
        self.assertIn("was_never_charged", a["flags"])

    def test_raised_before_sale(self):
        # 80 for months, raised to 100 for 30 days, then "20% off" back to 80
        h = hist("2026-08-01", [["2026-08-01", 80, None], ["2026-11-05", 100, None], ["2026-12-09", 80, 100]])
        a = run.judge(it(80, 100), h, "2026-12-09")
        self.assertIn("raised_before_sale", a["flags"])

    def test_implausible_claim_not_rankable(self):
        x = it(0.1, 1.9)
        x["a"] = run.judge(x, hist("2026-12-09", [["2026-12-09", 0.1, 1.9]]), "2026-12-09")
        self.assertIn("implausible", x["a"]["flags"])
        self.assertFalse(run.rankable(x))

    def test_permanent_sale(self):
        h = hist("2026-09-01", [["2026-09-01", 80, 100]])
        a = run.judge(it(80, 100), h, "2026-12-09")
        self.assertEqual(a["verdict"], "misleading")
        self.assertIn("permanent_sale", a["flags"])


class History(unittest.TestCase):
    def test_record_only_on_change(self):
        h = {}
        run.record(h, it(10), "2026-12-01")
        run.record(h, it(10), "2026-12-02")
        run.record(h, it(9, 10), "2026-12-03")
        self.assertEqual(h["t:1"]["h"], [["2026-12-01", 10, None], ["2026-12-03", 9, 10]])
        self.assertEqual(h["t:1"]["seen"], "2026-12-03")


class Helpers(unittest.TestCase):
    def test_model_tokens(self):
        self.assertEqual(sources.model_tokens("Apple iPhone 18 Pro, 256GB, MJR64AH/A - Silver"), ["MJR64AHA"])
        self.assertIn("RV805PS1KV", sources.model_tokens("Hitachi Refrigerator (R-V805PS1KV)"))
        self.assertEqual(sources.model_tokens("Lays chips 25 g"), [])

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
        run.compare([x, y], ret)
        self.assertTrue(x["cheapest"])  # 30 + 0 < 29.5 + 1
        self.assertFalse(y["cheapest"])
        self.assertEqual(run.delivery(it(60, retailer="b"), ret), 0.0)

    def test_compare_skips_generic_tokens(self):
        self.assertEqual(sources.model_tokens("Wansa 32-inch TV"), [])
        # a brand token on many items of one store is not a model number
        xs = [it(10 + k, retailer="b", id=f"b:{k}", model=["INSTA360"]) for k in range(5)]
        a = it(9, retailer="a", id="a:1", model=["INSTA360"])
        run.compare(xs + [a], {})
        self.assertNotIn("compare", a)

    def test_watch_target(self):
        items = [it(9, id="t:1"), it(12, id="t:2", name="Test thing big")]
        w = [{"query": "test thing", "target": 10}]
        alerts = run.check_watch(w, {i["id"]: i for i in items}, items)
        self.assertEqual(len(alerts), 1)
        self.assertEqual(w[0]["best"]["price"], 9)


class EndToEnd(unittest.TestCase):
    def test_main_with_fake_adapters_and_one_failure(self):
        with tempfile.TemporaryDirectory() as d:
            data, cfg = os.path.join(d, "data"), os.path.join(d, "cfg")
            os.makedirs(cfg)
            with open(os.path.join(cfg, "watchlist.json"), "w") as f:
                json.dump([{"query": "test", "target": 100}], f)
            boom = mock.Mock(side_effect=RuntimeError("blocked"))
            with mock.patch.object(run, "DATA", data), mock.patch.object(run, "CONFIG", cfg):
                code = run.main("2026-12-09", {"ok": lambda: [it(50, 60)], "bad": boom})
            self.assertEqual(code, 0)
            out = json.load(open(os.path.join(data, "latest.json")))
            self.assertEqual(out["status"]["bad"]["status"], "error")
            self.assertEqual(out["items"][0]["a"]["verdict"], "unverified")
            self.assertEqual(out["alerts"], ["test"])
            self.assertIn("Watchlist targets hit", open(os.path.join(data, "summary.md")).read())


if __name__ == "__main__":
    unittest.main()
