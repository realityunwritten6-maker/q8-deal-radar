import unittest, datetime as dt, tempfile, csv
from pathlib import Path
import catalog
class TestCatalogue(unittest.TestCase):
    def setUp(self):
        self.today=dt.date(2026,12,15)
        self.r={"status":"approved","approval_ref":"test-only","hosts":["shop.example"]}
        self.row=dict(sku="1",title="Milk",category="groceries",price="0.650",currency="KWD",url="https://shop.example/milk",stock="in_stock",checked=str(self.today))
    def test_price(self):
        self.assertEqual(catalog.parse(self.row,"shop",self.r,self.today)["price"],650)
        for p in ("NaN","1.0001","-1","0"):
            with self.assertRaises(ValueError): catalog.parse(dict(self.row,price=p),"shop",self.r,self.today)
    def test_matching(self):
        self.assertNotEqual(catalog.key("","Apple","Phone","128GB"),catalog.key("","Apple","Phone","256GB"))
        self.assertEqual(catalog.key("","Apple","Phone",""),"")
    def test_restricted(self):
        for title in ("Red Bull", "مشروبات الطاقة"):
            with self.assertRaises(ValueError): catalog.parse(dict(self.row,title=title),"shop",self.r,self.today)
    def test_url(self):
        with self.assertRaises(ValueError): catalog.parse(dict(self.row,url="https://other.example/milk"),"shop",self.r,self.today)
    def test_ingest(self):
        with tempfile.TemporaryDirectory() as d:
            db=catalog.connect(":memory:");p=Path(d)/"feed.csv"
            with p.open("w",newline="") as f:
                w=csv.DictWriter(f,fieldnames=self.row);w.writeheader();w.writerow(self.row)
            with self.assertRaises(ValueError): catalog.ingest(db,"shop",p,{},self.today)
            self.assertEqual(catalog.ingest(db,"shop",p,{"shop":self.r},self.today),1)
            self.assertEqual(len(catalog.export(db,{"shop":self.r},self.today)["offers"]),1)
            self.assertEqual(len(catalog.export(db,{},self.today)["offers"]),0)
            self.assertEqual(len(catalog.export(db,{"shop":self.r},self.today+dt.timedelta(days=3))["offers"]),0)
if __name__=="__main__": unittest.main()
