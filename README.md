# Q8 Deal Radar · رادار عروض الكويت

A private, personal deal tracker for Kuwaiti retailers. It is not a commercial service.

- A GitHub Actions job runs every morning at 06:17 Kuwait time. It fetches public prices, keeps a price history, rates each discount as genuine or misleading, checks your watchlist, and posts a daily summary as a GitHub issue. The GitHub mobile app sends that issue to your phone as a notification.
- The dashboard (`docs/index.html`) is a static page with English and Arabic (RTL) versions. It works on your Samsung phone and your computer, and you can add it to your home screen.
- It costs nothing to run. It uses only free GitHub Actions minutes (about 100 of the 2,000 free minutes a month on a private repo) and Python's standard library, with no paid APIs and no dependencies. Claude does not need to be running.

## What is tracked, and how reliable it is (tested 2026-12-09)

| Retailer | Category | Source used | Items per run | Reliability |
|---|---|---|---|---|
| **Blink** (blink.com.kw) | Electronics | Public Shopify `products.json` feed, which robots.txt allows | ~10,000 (capped at 40 pages) | **High**: structured JSON with the price and the "compare at" price |
| **Xcite** (xcite.com) | Electronics, appliances | Server-rendered JSON on the homepage and the `/flyer` page. Watchlist URLs are fetched directly from product pages | ~180 deal items plus your watched URLs | **High** for the items it covers. The full catalogue sits behind a client-side search service, so it is not crawled |
| **The Sultan Center** (sultan-center.com) | Groceries | The JSON endpoint the site's own homepage uses for its sections (Hot Deals, Fresh, and others). robots.txt allows everything | ~180 | **Medium-high**: an undocumented endpoint that may change without notice. Prices are for the Salmiya sub-store |
| **iHerb Kuwait** (kw.iherb.com) | Supplements, health, some grocery | Public Deals page, first page only (robots.txt disallows the later pages) | 48 | **Medium**: HTML parsing, a small sample, prices in KWD |

The checks also covered these retailers, which are **not tracked**:

| Retailer | Why not |
|---|---|
| Talabat (restaurants, grocery) | Returns HTTP 403 (bot wall) even for robots.txt. **This means no restaurant deals.** |
| Lulu Hypermarket, Max, Centrepoint, H&M | HTTP 403 bot walls. Bypassing them would ignore the retailer's access restriction |
| Carrefour Kuwait, Namshi, Grand Hyper | Connection refused or blocked |
| Jarir | 403 on pages, and robots.txt disallows `/api/` |
| Best Al-Yousifi, Eureka, Boutiqaat, 6thStreet | Prices load in the browser from separate APIs. There was no permitted, server-rendered price source to verify, so these are left out rather than guessed |

**Clothing and restaurants are not covered** by any reliable free source right now. Any Kuwaiti store on Shopify can be added in one line (see below). That is the most practical way to cover clothing, perfume and supplement boutiques.

## How "genuine" is decided

The tracker stores a price point every time a price or "was" price changes (`docs/data/history.json`). Once it has **14 days of history** for a product:

- **Genuine · 90-day low**: the price is at least 5% below the median price actually charged over the last 30 days, and it is the lowest price in 90 days.
- **Genuine discount**: the price is at least 5% below the 30-day median.
- **Misleading**: the retailer claims at least 10% off, but the price is less than 3% below what it actually charged.
- Warning flags: the "was" price was never charged in 90 days; the price was raised shortly before the "sale"; the item has been "on sale" at the same price for the whole month.
- Before 14 days, the retailer's claim is shown as **Unverified (new)**.

On the first day, every discount is therefore "unverified". Real verdicts start after two weeks of daily runs.

**Price comparison** matches the same model number across retailers (for example `WH1000XM5`, `UA65U8000HUXZN`). The cheapest option includes the delivery fee where the fee is known. Matching is by model code, so check colour and storage variants before you buy.

**Delivery costs** are in `config/retailers.json`, taken from each retailer's published policy: Blink charges 1 KWD for next-day delivery, and Xcite advertises free next-day delivery. Where a fee is not published (Sultan Center, iHerb), the dashboard shows "unknown".

**Coupons**: no free, permitted coupon feed exists for Kuwait. The tracker records promo codes that appear on the pages it already fetches (for example iHerb's promo messages), plus any you add to `config/coupons.json`:

```json
[{"retailer": "xcite", "code": "EXAMPLE10", "note": "10% on accessories", "expires": "2026-12-31"}]
```

## Setup (about 15 minutes, all free)

1. **Create a private GitHub repository** named `q8-deal-radar` and upload the contents of this folder (Add file, then Upload files, or `git push`). Keep the `.github` folder.
2. **Enable Actions** in the repo's **Actions** tab, then run **Daily deal update** once with **Run workflow**. It takes about 3 minutes and commits `docs/data/`.
3. **Get notifications**: install the GitHub app on your Samsung phone and sign in. Each morning's summary issue arrives as a notification, and GitHub also emails it.
4. **Host the dashboard privately** with free Cloudflare Pages and Cloudflare Access:
   - At dash.cloudflare.com, go to **Workers & Pages**, then **Create**, then **Pages**, then **Connect to Git**. Pick the repo, leave the build command empty, and set the output directory to `docs`. It redeploys after every daily commit.
   - In **Zero Trust**, go to **Access**, then **Applications**, and add a self-hosted app for your `*.pages.dev` domain with a policy that allows only your email. Login uses a one-time code, and the free plan covers up to 50 users.
   - On your phone, open the URL in Samsung Internet or Chrome and use **Add to Home screen**.
   - *Simpler but not private:* make the repo public and enable GitHub Pages from `/docs`. Anyone with the link could then see your watchlist.
5. **Let the dashboard edit your watchlist** (optional): create a fine-grained token under GitHub Settings, Developer settings, **Fine-grained tokens**. Limit it to this one repo with **Contents: Read and write** and **Actions: Read and write**. Paste it into the dashboard's **Settings** tab on each device. It is stored only in that browser. Without a token, the watchlist is saved on that device only, and you can still edit `config/watchlist.json` on github.com.

## Watchlist

In the dashboard, tap **☆ Watch** on any product, or add keywords or a product URL in the Watchlist tab. You can also edit `config/watchlist.json` directly:

```json
[
  {"label": "iPhone 18 Pro 256GB", "query": "iphone 18 pro 256gb", "target": 400},
  {"label": "Dyson Airwrap", "url": "https://www.xcite.com/dyson-hs09-co-anda-2x-airwrap-multi-styler-red-velvet/p", "target": 199}
]
```

`query` searches all tracked items by keywords. `url` fetches that product page every day, which works for Xcite and any Shopify store. When the best price is at or below `target`, it goes to the top of the daily summary.

## Adding a Kuwaiti Shopify store

Many local fashion, perfume and supplement shops run on Shopify. If `https://STORE/products.json` opens in a browser and the store's robots.txt does not block it, add the store to `config/retailers.json`:

```json
"mystore": {"name": "My Store", "name_ar": "متجري", "category": "Fashion", "shopify": "https://mystore.com",
            "max_pages": 10, "delivery_fee": 1.5, "free_over": 15, "delivery_note": "from their shipping policy"}
```

## Running locally

```
python3 -m unittest discover -s tests -t .
python3 -m radar.run                       # writes docs/data/
python3 -m http.server -d docs 8000        # open http://localhost:8000
```

## Good-citizen rules built in

- Every URL is checked against the site's robots.txt before it is fetched. If robots.txt cannot be read, the site is skipped.
- Requests to the same site are at least 1.5 seconds apart, and the job runs once a day.
- The user agent honestly identifies the tool: `Q8DealRadar/1.0 (personal non-commercial price tracker)`.
- There are no logins, no CAPTCHA or bot-wall bypassing, and no paid proxies. If a retailer starts blocking the job, that source shows as `error` on the Sources tab and the other sources keep working.

## Known limits

- GitHub's servers are outside Kuwait. A retailer could block or geo-vary those requests even though they worked from the test machine. Check the Sources tab after the first scheduled run.
- Product names appear as each retailer publishes them: English for Xcite, Blink, Sultan Center and iHerb. The interface itself is bilingual.
- Retailers change their sites. When an adapter breaks, it shows as `error` on the Sources tab and in the daily issue.
