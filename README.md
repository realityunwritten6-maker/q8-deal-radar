# Q8 Deal Radar · رادار عروض الكويت

A private, personal deal tracker for Kuwait. A GitHub Actions job checks permitted public retailer pages each morning and your watchlist every 4 hours. It keeps price history and judges whether each discount is genuine. The results go to a dashboard that you can install on your phone, protected by its own password login. Everything runs on free tiers.

## What is tracked, and how reliable it is (live run 2026-12-10, 05:14 UTC)

| Source | Categories | Result | Reliability | Notes |
|---|---|---|---|---|
| Xcite | Electronics, gaming, gym, outdoor | ✔ 4,072 items | High | Best Deals, Promotions, Gaming, Health/Gym and Outdoor, from the JSON search its own pages use. Daily only. |
| Blink | Electronics, gaming | ✔ 10,000 items | High | Public Shopify feed. Too large for the 4-hour check, so it runs daily only. |
| Sultan Center | Groceries, chicken, camping | ✔ 297 items | Medium | Homepage sections plus searches for chicken breast, chicken fillet, tent and camping (Salmiya prices). |
| iHerb Kuwait | Protein, creatine, supplements | ✔ 135 items | Medium | First page of Deals, Creatine and Whey. Later pages are disallowed by robots.txt. |
| Taw9eel | Groceries, chicken, supplements, gym, outdoor | ✔ 248 items | Medium | First page of 8 categories. Arabic names; English names come from the URL. |
| Sporter | Protein, creatine, pre-workout, bars | ✔ 269 items + coupon codes | High | Server-rendered page data. Coupon codes from the Discount Hub. |
| Sun & Sand Sports | Sportswear, shoes, gym equipment | ✔ 1,156 items | High | Sale and equipment listings. Daily only. |
| Best Al-Yousifi | Gaming | ✔ 928 items | High | Public product API. Its robots.txt asks for 10 s between requests and visits between 04:00 and 08:45 UTC only, so it runs in the daily job at 04:17 UTC and is skipped at other times. Daily only. |
| **Akelny** (price comparison) | Energy drinks, chicken, protein bars, whey, rice, eggs | ✔ 318 store prices | Medium | Per-store prices from Akelny's public product pages for 7 priority searches, across Grand Hyper, Lulu, Sultan, City Hyper, Monoprix, Hypermax, CC Hyper, Trolley and Sabah Al Salem Co-op. Its robots.txt disallows `/api`, so only pages are read (~90 a day). Its terms forbid scraping only for commercial purposes. Cross-store matching sometimes mixes pack sizes: check the size. Daily only. |
| **My prices** | Anything | Your entries | High | Prices you type in, or scan from a receipt, in the **My prices** tab. |
| Tilga | – | ✖ Removed | – | Its terms forbid data mining, robots and extraction tools. |
| ads21.net flyers | Groceries, electronics, fashion | ✔ 58 flyers | Links only | Prices are inside images, so there is no per-item price history. Listed in the Flyers tab with expiry dates. |
| Burgan Bank offers | Restaurants | ✔ 33 offers | Links only | Card dining discounts. They apply only if you pay with a Burgan card. |
| Boubyan Bank offers | Restaurants, cafés | ✔ 57 offers | Links only | Food & Beverage offers from the JSON its offers page uses, with end dates and promo codes. |
| KFH offers | Restaurants | ✔ 11 offers | Links only | Restaurant section of KFH's card offers page. |
| NBK offers | Restaurants, cafés, bakeries | ✔ 6 offers | Links only | Only the **featured** offers its dining pages show without JavaScript; no end dates are published there. |
| Warba Bank offers | – | ✖ Bot wall | – | Cloudflare challenge for every client. Not bypassed. |
| tsawq.net | Flyers | ✖ HTTP 403 | – | Cloudflare bot challenge. It is reported, not bypassed. |
| balek.net | Aggregator | ✖ Not integrated | – | Its terms forbid automated collection without written permission. |

**Not tracked**, with the reason for each in [BENCHMARK.md](BENCHMARK.md):
- contract: Talabat, Balek, Tilga, Grand Hyper direct (storage on a networked server not allowed), Eureka (personal browsing only), 6thStreet/aivi and Sweet Store (no copying), and OCR of ads21/wowdeals flyer images;
- bot wall: Tsawq, Centrepoint, H&M, Lulu direct, Warba Bank;
- terms not readable yet: Max, Jarir;
- robots.txt: Deliveroo menus, Akelny's API;
- unreachable: Carrefour, Namshi;
- allowed but not useful: Mirage Hypermarket (no discount data), Boutiqaat (beauty, not a priority).

Grand Hyper's and Lulu's prices still reach you through Akelny, which publishes them on its own pages.

**Coverage gaps, stated plainly:**
- **Energy drinks (Monster, Red Bull):** 24 store prices via Akelny (Red Bull at Grand Hyper, Sultan, CC Hyper; Monster only as a "last known price" at the moment). Online stores mostly show them out of stock, which matches the delivery ban below. For the co-op you actually shop at, use **My prices**.
- **Clothing:** sportswear and shoes only (Sun & Sand Sports), plus fashion flyers. Max may be added once you confirm its terms allow automated access.
- **Restaurants:** card offers only. Delivery apps block automated access.
- **Delivery fees:** published by Blink only. The other stores show "unknown". Real fees appear at checkout.

## Energy drinks and Ministerial Decision No. 29 of 2026

The Ministry of Commerce and Industry issued Decision No. 29/2026 on 18 March 2026 ([Times Kuwait / KUNA](https://timeskuwait.com/commerce-minister-issues-decision-regulating-sale-distribution-of-energy-drinks/), [Arab Times, articles 1-5](https://www.arabtimesonline.com/news/know-the-new-rules-for-energy-drink-sales-and-distribution-in-kuwait/)). As reported:

- sale only in **co-operative societies, parallel markets and designated areas** (Art. 2.5); no sale to under-18s; at most two cans a day;
- no sale in government bodies, sports clubs, schools and universities, restaurants, cafés, grocery stores (baqalas), juice shops, food trucks and self-service machines, **or "through delivery and takeout platforms"** (Art. 3);
- no "advertising, promoting, marketing, or commercially sponsoring energy drinks, whether directly or indirectly, through any media outlet, electronic platform, or social media platform" (Art. 4);
- penalties: warning, temporary closure, licence cancellation for repeat violations (Art. 5).

How this app stays on the right side of it:

| Prohibited by the decision | What this app does |
|---|---|
| Selling online or via delivery/takeout platforms | Sells nothing and has no cart, ordering or delivery links for energy drinks. Energy-drink cards say "18+, in store only". |
| Advertising, promoting or marketing on an electronic platform | Nothing is published. The dashboard is behind your own password login, so it is your own price notebook, not a public deal site. |
| Sponsorship | None. |

Keep it that way: **do not make the dashboard public, share energy-drink deals in groups or channels, or post them on social media**, because that could count as indirect promotion. This is a reading of press reports, not legal advice, and I could not find the full text in the Official Gazette (Kuwait Al-Youm). The two reports also word the definition slightly differently ("non-alcoholic, non-carbonated" vs "non-alcoholic or non-carbonated"). If you need certainty, ask the Ministry's consumer protection department.

## How "genuine" is decided

Every price is stored when it changes (`docs/data/history.json`). Each product then gets one of these verdicts:

| Verdict | Meaning |
|---|---|
| ⏳ Too new to judge | Under 14 days of history. Only the store's claimed discount is shown. |
| ❔ Original price not seen yet | The store shows a "was" price that we have not observed. With under 90 days of good coverage, that proves nothing: the store may have charged it before tracking began. |
| ✅ Genuine discount | At least 5% below the median price this store actually charged over the last 30 days. |
| ✅ Genuine · lowest seen | As above, and also the lowest price we have recorded. |
| ⚠️ Misleading | **Only** after 90+ days of history with at least 80% of days observed, and the "was" price was never charged in that time. Or the item has been "on sale" for 60+ days in a row. |

Each card also shows:
- a **confidence** rating: low under 30 days; medium at 30+ days with 60% coverage; high at 90+ days with 80% coverage. It is capped by the source's reliability;
- the **lowest price seen** and its date, and the **price drop %** since the last change;
- the **unit price** (per kg, L, serving or piece) when the name states a size;
- warnings such as "price raised before the sale" or "implausible discount".

Fourteen days of history alone never marks a discount as misleading.

### Current, last-known and doubtful prices

Every card says plainly which kind of price it shows:

| Label | Meaning | Used for alerts, rankings, "cheapest"? |
|---|---|---|
| 🟢 In stock now · checked DATE | Seen in stock on today's check. | Yes |
| ⛔ Out of stock · last listed price | The store lists a price but you cannot buy it. The price is grey and prefixed "last price". Out-of-stock prices are **not stored in history**, so they never become a "lowest price" or a drop. | No |
| 🕘 Last known price · checked DATE | The source was not checked today (for example Best outside its permitted hours). | No |
| ⚠️ Price not verified | An Akelny listing whose pack size is in doubt (see below). | No |
| 🧾 In-store price you recorded on DATE | Your own entry from **My prices**. | Shown, never alerted |

A watchlist "best price" is always an in-stock price checked today.

### Akelny pack sizes cannot trigger alerts

Akelny maps each store's product to one page, and sometimes the store's price is for a different pack (seen: "Red Bull Sugar Free 6 x 250ml" at 0.510 KD, a single can's price). So:
- Akelny prices never get a discount verdict and never cause drop, "lowest price" or "below usual" alerts.
- Multipack listings (6 x 250ml, 30 pcs, pack of 4...) and prices under 70% of the other stores' median for the same Akelny page are marked **Price not verified**. They are excluded from alerts, rankings, comparisons and unit prices.
- Only your own target price can alert on any other Akelny price, and that alert says "confirm the pack size in store".

## Notifications

| What | When | How you get it |
|---|---|---|
| Daily summary (Arabic + English) | 07:17 Kuwait time (backup run at 09:47 if that one did not finish) | A GitHub issue. Install **GitHub Mobile** on your Samsung and allow notifications. |
| Watchlist alert | Checked every 4 hours, and right after you edit the watchlist | An issue that @mentions you. GitHub Mobile sends a push. |

An alert fires when a watched product reaches your target price, drops 15% or more, hits its lowest price after a drop, or becomes a genuine deal 20% or more below its usual price. The same alert is not repeated unless the price falls another 1% or 7 days pass.

Optional, also free: for a second channel, install the **ntfy** app and subscribe to a long random topic name. Then add the topic as the repository secret `NTFY_TOPIC`. Anyone who guesses the topic name can read the alerts, so make it long and random.

To test: open the Actions tab, then **Watchlist check**, then **Run workflow**, and tick "Send a test notification".

## Deploy (free: GitHub + Cloudflare)

Cost: €0. GitHub Actions on a private repo uses about 450-550 of the 2,000 free minutes a month (the full daily run takes about 3 minutes and starts at 07:17 Kuwait time; a backup check at 09:47 costs under a minute when the first run succeeded). Cloudflare Workers Free: every request, static files included, runs the Worker's login check; a heavy day is a few hundred of the 100,000 free daily requests, and the login limiter uses the free SQLite Durable Objects. No Zero Trust, no payment details.

### 1. GitHub (5 min)
1. Create a **private** repository, for example `q8-deal-radar`, with no README.
2. Upload this folder: `git remote add origin https://github.com/YOU/q8-deal-radar.git && git push -u origin main`, or ask me to push it.
3. Under Settings → Actions → General → Workflow permissions, choose **Read and write**.
4. Under the Actions tab, run **Daily deal update** once.

### 2. A GitHub token that only the server sees (3 min)
Create a **fine-grained** personal access token (Settings → Developer settings → Fine-grained tokens):
- Repository access: **only** `q8-deal-radar`.
- Permissions: **Contents: Read and write**, **Actions: Read and write**. Nothing else.
- Expiry: 1 year. Put a reminder in your calendar.

This token is stored only as an encrypted Cloudflare secret. The page never sees it: the browser calls `/api/...` and the Cloudflare Function adds the token on the server. A test (`NoSecretsInFrontend`) fails the build if any token pattern, `api.github.com` or `localStorage.token` appears in `docs/`.

### 3. Cloudflare (Workers or Pages)
**Workers (current deployment, `q8-deal-radar.<account>.workers.dev`):** `wrangler.jsonc` makes Cloudflare run `worker/index.js` before every request. It applies the same session check as the Pages middleware to the page, the data files and `/api/*`, and fails closed until the login secrets exist. Preview URLs are switched off (`preview_urls: false`). Set the variables below under the Worker's Settings → Variables and Secrets. `keep_vars` stops deploys from wiping them. For the daily outside-in check, set `PAGES_PROJECT` to the full workers.dev host.

**Pages (alternative):**
1. Go to dash.cloudflare.com → Workers & Pages → Create → Pages → **Connect to Git** and choose the repository.
2. Framework preset: **None**. Build command: *(empty)*. Build output directory: **`docs`**. The `functions/` folder at the repo root is picked up automatically.
3. Under Settings → Variables and Secrets, for **both Production and Preview**:

| Name | Type | Value |
|---|---|---|
| `GITHUB_TOKEN` | **Secret** | the token from step 2 |
| `GITHUB_REPO` | Text | `YOU/q8-deal-radar` |
| `GITHUB_BRANCH` | Text | `main` |
| `ALLOWED_EMAIL` | Text | your email |

4. Redeploy so the variables take effect.

### 4. Password login (free, no Cloudflare Access or payment details)
The Worker has its own single-user login. Nothing is served without it: the page, `data/*.json`, the receipt scanner files and `/api/*` all answer 401 (or redirect to `/login`), and everything answers 503 if the login is not configured.

1. Open `https://<your worker>.workers.dev/setup`. The page runs entirely in your browser and never sends the password anywhere. Enter a passphrase of 14+ characters twice. It shows two values.
2. In Cloudflare → Workers & Pages → your Worker → Settings → Variables and Secrets, add both as type **Secret**:
   - `AUTH_PASSWORD_HASH`: PBKDF2-SHA256 (100,000 iterations) with a random salt.
   - `SESSION_SECRET`: a random key that signs the session cookie.
3. Log in at `/login`. The session cookie is `__Host-`, `Secure`, `HttpOnly` and `SameSite=Lax`, and lasts 30 days.

- **Brute-force protection:** after 5 wrong passwords from one IP in 15 minutes, that IP is locked for 15 minutes. After 20 wrong passwords from anywhere in an hour, all new logins are paused for up to an hour; devices already logged in are not affected. The failure counter is a SQLite-backed Durable Object, which the Workers Free plan includes. If it is missing, login is refused.
- **Change the password:** run `/setup` again and replace `AUTH_PASSWORD_HASH`. Every device is logged out, because sessions are bound to the hash.
- **Log out everywhere:** replace `SESSION_SECRET`.
- **Log out:** the header button clears the cookie and the browser's HTTP cache.

### 5. Verify that it is really protected
```
python3 scripts/check_access.py q8-deal-radar            # plus your custom domain, if any
```
This script requests production, `data/latest.json`, `/api/watchlist`, a random preview subdomain and a branch alias, without logging in. Every one must answer with a redirect to `cloudflareaccess.com` or a 401/403. If any URL is open, it exits with code 1.

The site also sends security headers from `docs/_headers`: a Content-Security-Policy that allows only this site's own scripts (the inline script is pinned by hash) plus WebAssembly for the receipt scanner, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy: same-origin` (retailer sites never learn your dashboard URL; same-origin form posts keep their Origin header for the CSRF check), HSTS and a locked-down Permissions-Policy. After logging in, open the browser's developer tools → Network → the page → Response headers to see them.

To run this check automatically every day, set the repository variable `PAGES_PROJECT` (Settings → Secrets and variables → Actions → Variables) to `q8-deal-radar`. The daily job then opens a `security` issue if anything becomes reachable without login.

### 6. Install on your Samsung
Open the `workers.dev` URL in **Samsung Internet** or **Chrome** and log in with your password. Then use menu → **Add page to → Home screen** (Samsung Internet) or **Install app** (Chrome), or tap the **Install app** button in the header when it appears. The app opens full-screen. It keeps the last data for offline use and shows a banner when that data is cached or older than 30 hours. When your 30-day session expires, opening the app sends you to the login page again.

## My prices: in-store prices and receipts

The **My prices** tab records prices from physical shops and co-ops, which no website covers.

- **Type one in:** product with size, store, price, optional was-price, date and note.
- **Scan a receipt:** take a photo; text recognition runs **on your phone** with Tesseract.js (Apache-2.0), served from this site (`docs/vendor/tesseract/`, about 4.8 MB downloaded once, only when you first scan). The photo never leaves the phone. Each line it finds is shown with a tick box and editable name and price. Nothing is saved until you press **Save selected**. Tick "Receipt has Arabic names" for bilingual receipts.
- Entries are saved to `config/manual_prices.json` in your private repo by the `/api/prices` function (the same login-protected, server-side token as the watchlist). The next watch run (started automatically by that commit) adds them to the price history, so the same verdicts and charts apply.
- If the server function is not set up, entries stay on that phone only, and the tab says so.

Measured on a synthetic Kuwaiti co-op receipt (8 items): 7/8 prices and names correct, total line correctly ignored, date read; 0.8 s English-only, 1.5-2.3 s with Arabic, 150-180 MB memory. A receipt that is crumpled, curved or poorly lit will do worse, which is why every line is shown for review.

## Watchlist

In the dashboard, tap **☆ Watch** on any product, or add keywords or a product URL in the Watchlist tab. You can also edit `config/watchlist.json` directly:

```json
[
  {"label": "iPhone 18 Pro 256GB", "query": "iphone 18 pro 256gb", "target": 400},
  {"label": "Dyson Airwrap", "url": "https://www.xcite.com/dyson-hs09-co-anda-2x-airwrap-multi-styler-red-velvet/p", "target": 199}
]
```

`query` searches all tracked items by keywords. `url` fetches that product page every day, which works for Xcite and any Shopify store. Watched items are checked every 4 hours. Editing the watchlist in the dashboard commits `config/watchlist.json` through the server-side function, which triggers a check right away. If the function is not set up yet, the dashboard saves the watchlist on that device only and says so.

## Adding a Kuwaiti Shopify store

Many local fashion, perfume and supplement shops run on Shopify. If `https://STORE/products.json` opens in a browser and the store's robots.txt does not block it, add the store to `config/retailers.json`:

```json
"mystore": {"name": "My Store", "name_ar": "متجري", "category": "Fashion", "shopify": "https://mystore.com",
            "max_pages": 10, "delivery_fee": 1.5, "free_over": 15, "delivery_note": "from their shipping policy"}
```

## The dashboard

A mobile-first PWA in plain ES modules (no framework, no build step for the page itself). Light and dark themes, English and Arabic (full right-to-left layout).

- **Home**: last successful update and next scheduled refresh, today's best deals, biggest drops since yesterday, new today, all-time lows, picks for you (from your saved items, favourite stores and categories, and recently viewed), recently viewed, and your watchlist hits.
- **Browse** (`#/browse`): 11 sections (electronics, gaming, energy drinks, supplements, groceries, high-protein foods, clothing and footwear, camping and outdoor, gym, restaurants, other). Filter by store, brand, price range, minimum discount, deals only, all-time lows and availability. Sort by best, cheapest, biggest discount, newest or largest drop. Results load 48 at a time as you scroll.
- **Search**: instant, typo-tolerant (edit distance 1-2), Arabic and English (Arabic letters are normalised, and common words map both ways, e.g. بروتين = protein). Suggestions jump to a section, brand, store or product.
- **Product** (`#/p/<id>`): current, previous and store-claimed prices, unit price, interactive price-history chart (1M/3M/6M/1Y/All), lowest and highest recorded, the discount verdict with a confidence meter, the same product at other stores, save, price alert and a link to the retailer. Unavailable products show their last-known price and date.
- **What changed** (`#/changes`): today vs the previous run: price drops, new products, price rises and products that went out of stock, plus unchanged.
- **You** (`#/you`): favourite stores and categories, theme, language, My prices (manual entry and receipt scan), watchlist, compare, restaurant offers, flyers, coupons and source status. Saved items, favourites and recently viewed sync between your devices through `/api/prefs` (a Durable Object on the free plan).

### Data files

- `docs/data/catalog.json`: every current product, one compact row per line (short keys; fields at their default are left out, see `pack()` in `radar/run.py`).
- `docs/data/changes.json`: what changed since the previous run.
- `docs/data/latest.json`: run metadata only (date, source status, schedule, alerts, dining, flyers, coupons).
- `docs/data/history.json`: full price history, the source of truth. At deploy, `scripts/build.mjs` splits it into 64 shards (`docs/data/h/NN.json`), so a product page loads about 1/64 of it.

## Running locally

```
python3 -m unittest discover -s tests -t .
npm test                                   # Cloudflare Function tests (Node 20+)
python3 -m radar.run                       # writes docs/data/
python3 -m radar.run --watch               # watchlist only
node scripts/build.mjs && python3 -m http.server -d docs 8000   # open http://localhost:8000 (no login locally)
```

## Good-citizen rules built in

- Every URL is checked against the site's robots.txt before it is fetched. If robots.txt cannot be read, the site is skipped.
- Requests to the same site are at least 1.5 seconds apart, or longer if robots.txt sets a `Crawl-delay`. A robots.txt `Visit-time` window is respected (Best). Different sites are fetched in parallel. The full job runs once a day, and the watch job fetches only your watched URLs.
- The user agent honestly identifies the tool: `Q8DealRadar/1.0 (personal non-commercial price tracker)`.
- Comparison and bank sites are read the same way: public pages only, never an API path their robots.txt disallows.
- There are no logins, no CAPTCHA or bot-wall bypassing, and no paid proxies. If a retailer starts blocking the job, that source shows as `error` on the Sources tab and the other sources keep working.

## Known limits

- GitHub's servers are outside Kuwait. A retailer could block or geo-vary those requests even though they worked from the test machine. Check the Sources tab after the first scheduled run.
- Product names appear as each retailer publishes them: English for Xcite, Blink, Sultan Center and iHerb. The interface itself is bilingual.
- `catalog.json` holds every current product (about 8 MB, 1.4 MB compressed, for 17,000 products), below the 25 MiB per-file limit. Search and filters stay fast at that size (about 0.1 s to index 30,000 products on a laptop). Price history stays in `history.json` (about 220 KB of repository growth a day after git compression).
- Product images load from each retailer's own image server. If a retailer blocks hot-linking, a category icon is shown instead.
- Retailers change their sites. When an adapter breaks, it shows as `error` on the Sources tab and in the daily issue.

## Files

| Path | Purpose |
|---|---|
| `radar/sources.py` | One adapter per source. Every adapter checks robots.txt and spaces its requests. |
| `radar/analysis.py` | Verdicts, confidence, unit prices, interest tags and alerts |
| `radar/run.py` | Full run (`python -m radar.run`) or watch run (`--watch`) |
| `config/*.json` | Retailers, interests, watchlist, manual coupons |
| `docs/` | The dashboard: `index.html`, `app.js` (views), `search.js` (fuzzy AR/EN index), `chart.js`, `i18n.js`, `app.css`, `sw.js`, and `data/` |
| `scripts/build.mjs` | Deploy build step: history shards |
| `functions/api/prefs.js` | Saved items and favourites sync (Durable Object) |
| `wrangler.jsonc`, `worker/`, `functions/`, `lib/` | Cloudflare Worker entry + Pages Functions: password login and session check on every path (fails closed), watchlist and price saving, run buttons |
| `.github/workflows/daily.yml`, `watch.yml` | Schedules |
| `scripts/check_access.py` | Outside-in check that every URL needs the login |
| `scripts/csp.py` | Writes `docs/_headers` (Content-Security-Policy and other security headers). Re-run after editing `index.html`; a test fails otherwise. |
| `docs/receipt.js`, `docs/vendor/tesseract/` | On-device receipt scanning |
| `config/manual_prices.json` | Your in-store prices (written from the My prices tab) |
