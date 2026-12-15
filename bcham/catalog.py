"""Separate BCHAM commercial catalogue. Stdlib only; no private tracker imports.
python catalog.py ingest RETAILER feed.csv --db /private/catalog.sqlite
python catalog.py export --db /private/catalog.sqlite --out site/catalog.json
CSV: sku,title,title_ar,category,price,currency,url,stock,checked,gtin,brand,model,variant,delivery,image,was
Only import authorized full or partial feeds. Explicit stock, date, and KWD required.
"""
import argparse, csv, datetime as dt, decimal, json, os, re, sqlite3, tempfile
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parent
CATEGORIES=set("electronics gaming groceries fashion beauty sports home baby pets other".split())
def registry():
    return json.loads((ROOT/"retailers.json").read_text(encoding="utf-8"))
def approved(r):
    return r.get("status")=="approved" and bool(r.get("approval_ref")) and bool(r.get("hosts"))
def money(s,optional=False):
    if optional and not s: return None
    try:
        d=decimal.Decimal(s)
        if not d.is_finite() or d<0 or d>100000 or d*1000!=(d*1000).to_integral_value(): raise ValueError()
        return int(d*1000)
    except (decimal.InvalidOperation,ValueError,TypeError): raise ValueError("invalid KWD amount")
def safe_url(s,hosts):
    u=urlsplit(s)
    if u.scheme!="https" or not u.hostname or u.username or u.password or u.port not in (None,443) or u.hostname.lower() not in hosts: raise ValueError("unapproved URL")
    return s
def gtin(s):
    if not s: return ""
    if not re.fullmatch(r"(?:[0-9]{8}|[0-9]{12}|[0-9]{13}|[0-9]{14})",s): raise ValueError("invalid GTIN")
    if (sum(int(d)*(3 if i%2==0 else 1) for i,d in enumerate(reversed(s[:-1])))+int(s[-1]))%10: raise ValueError("invalid GTIN checksum")
    return s.zfill(14)
def norm(s): return " ".join(s.casefold().split())
def key(g,brand,model,variant):
    # Require exact variant on model matching. Never match by title similarity.
    if g: return "gtin:"+g+":"+norm(variant)
    if brand and model and variant: return "model:"+json.dumps([norm(brand),norm(model),norm(variant)],ensure_ascii=False,separators=(",",":"))
    return ""
def restricted(title):
    return bool(re.search(r"energy\s*drink|red\s*bull|monster\s*energy|مشروب\s*طاق[هة]|مشروبات\s*الطاق[هة]|ريد\s*بول|nicotine|tobacco|كحول|نيكوتين",title,re.I))
def connect(path):
    db=sqlite3.connect(path)
    db.executescript("""
    CREATE TABLE IF NOT EXISTS offers(retailer TEXT,sku TEXT,checked TEXT,body TEXT,PRIMARY KEY(retailer,sku));
    CREATE TABLE IF NOT EXISTS history(retailer TEXT,sku TEXT,checked TEXT,price INTEGER,PRIMARY KEY(retailer,sku,checked));
    """)
    return db
def parse(row,rid,r,today):
    row={k:(v or "").strip() for k,v in row.items() if isinstance(k,str) and isinstance(v,(str,type(None)))}
    get=lambda k:row.get(k,"")
    sku,title,ar,cat=get("sku"),get("title"),get("title_ar"),get("category")
    if not sku or len(sku)>200 or not title or len(title)>500 or cat not in CATEGORIES or restricted(title+" "+ar): raise ValueError("invalid or excluded product")
    if get("currency")!="KWD" or get("stock") not in ("in_stock","out_of_stock","unknown"): raise ValueError("currency/stock")
    checked=dt.date.fromisoformat(get("checked"))
    if checked>today or (today-checked).days>30: raise ValueError("invalid/stale observation")
    p=money(get("price"))
    if p<=0: raise ValueError("zero price")
    g=gtin(get("gtin"))
    hosts={h.lower() for h in r["hosts"]}
    return dict(id=rid+":"+sku,retailer=rid,sku=sku,title=title,title_ar=ar,category=cat,price=p,was=money(get("was"),True),delivery=money(get("delivery"),True),stock=get("stock"),checked=checked.isoformat(),url=safe_url(get("url"),hosts),image=safe_url(get("image"),hosts) if get("image") else "",gtin=g,brand=get("brand"),model=get("model"),variant=get("variant"),match=key(g,get("brand"),get("model"),get("variant")))
def ingest(db,rid,path,reg,today):
    r=reg.get(rid,{})
    if not approved(r): raise ValueError("retailer not approved for commercial publication")
    seen=set(); accepted=0
    # Transaction rolls back on malformed input; do not silently count rejected rows.
    with db, open(path,encoding="utf-8-sig",newline="") as f:
        for line,row in enumerate(csv.DictReader(f),2):
            try: o=parse(row,rid,r,today)
            except ValueError as e: raise ValueError(f"line {line}: {e}") from e
            if o["sku"] in seen: raise ValueError(f"line {line}: duplicate SKU")
            seen.add(o["sku"])
            db.execute("INSERT INTO offers VALUES(?,?,?,?) ON CONFLICT(retailer,sku) DO UPDATE SET checked=excluded.checked,body=excluded.body WHERE excluded.checked>=offers.checked",(rid,o["sku"],o["checked"],json.dumps(o,ensure_ascii=False)))
            if o["stock"]=="in_stock":
                db.execute("INSERT OR REPLACE INTO history VALUES(?,?,?,?)",(rid,o["sku"],o["checked"],o["price"]))
            accepted+=1
    return accepted
def export(db,reg,today):
    cutoff=(today-dt.timedelta(days=2)).isoformat()
    active={k:v for k,v in reg.items() if approved(v)}
    offers=[]
    for rid,sku,checked,body in db.execute("SELECT retailer,sku,checked,body FROM offers ORDER BY retailer,sku"):
        if rid not in active or checked<cutoff: continue
        o=json.loads(body)
        # Revalidate links if retailer authorization changes.
        try:
            safe_url(o["url"],active[rid]["hosts"])
            if o["image"]: safe_url(o["image"],active[rid]["hosts"])
        except ValueError: continue
        points=list(db.execute("SELECT checked,price FROM history WHERE retailer=? AND sku=? AND checked>=? ORDER BY checked",(rid,sku,(today-dt.timedelta(days=90)).isoformat())))
        o["history"]=points
        o["drop"]=max(0,points[-2][1]-o["price"]) if len(points)>=2 and o["stock"]=="in_stock" else 0
        offers.append(o)
    return dict(schema=1,generated=today.isoformat(),currency="KWD",retailers={k:v["name"] for k,v in active.items() if any(o["retailer"]==k for o in offers)},offers=offers)
def write_json(path,data):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=path.parent,delete=False) as f:
        json.dump(data,f,ensure_ascii=False,separators=(",",":"));tmp=f.name
    os.replace(tmp,path)
def main():
    p=argparse.ArgumentParser();p.add_argument("action",choices=["ingest","export"]);p.add_argument("retailer",nargs="?");p.add_argument("feed",nargs="?");p.add_argument("--db",required=True);p.add_argument("--out",default=str(ROOT/"site/catalog.json"));a=p.parse_args()
    today=dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).date();reg=registry();db=connect(a.db)
    if a.action=="ingest":
        if not a.retailer or not a.feed: p.error("retailer and feed required")
        print("accepted:",ingest(db,a.retailer,a.feed,reg,today))
    else:
        data=export(db,reg,today);write_json(a.out,data);print("published offers:",len(data["offers"]))
if __name__=="__main__": main()
