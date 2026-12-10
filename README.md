# Q8 Deal Radar · رادار عروض الكويت

A private, personal deal tracker for Kuwait. A GitHub Actions job checks permitted public retailer pages each morning and your watchlist every 4 hours. It keeps price history and judges whether each discount is genuine. The results go to a dashboard that you can install on your phone, protected by Cloudflare Access. Everything runs on free tiers.

## What is tracked, and how reliable it is (live run 2026-12-10)

| Source | Categories | Result | Reliability | Notes |
|---|---|---|---|---|
| Xcite | Electronics, gaming, gym, outdoor | ✔ 4,070 items | High | Best Deals, Promotions, Gaming, Health/Gym and Outdoor, from the JSON search its own pages use. Daily only. |
| Blink | Electronics, gaming | ✔ 10,000 items | High | Public Shopify feed. Too large for the 4-hour check, so it runs daily only. |
| Sultan Center | Groceries, chicken, camping | ✔ 297 items | Medium | Homepage sections plus searches for chicken breast, chicken fillet, tent and camping (Salmiya prices). |
| iHerb Kuwait | Protein, creatine, supplements | ✔ 135 items | Medium | First page of Deals, Creatine and Whey. Later pages are disallowed by robots.txt. |
| Taw9eel | Groceries, chicken, supplements, gym, outdoor | ✔ 248 items | Medium | First page of 8 categories. Arabic names; English names come from the URL. |
| Sporter | Protein, creatine, pre-workout, bars | ✔ 269 items + coupon codes | High | Server-rendered page data. Coupon codes from the Discount Hub. |
| Sun & Sand Sports | Sportswear, shoes, gym equipment | ✔ 1,156 items | High | Sale and equipment listings. Daily only. |
| Best Al-Yousifi | Gaming | ✔ 926 items | High | Public product API. Its robots.txt asks for 10 s between requests and visits between 04:00 and 08:45 UTC only, so it runs in the daily job at 04:17 UTC and is skipped at other times. Daily only. |
| Tilga | – | ✖ Removed | – | Its terms forbid data mining, robots and extraction tools. |
| ads21.net flyers | Groceries, electronics, fashion | ✔ 58 flyers | Links only | Prices are inside images, so there is no per-item price history. Listed in the Flyers tab with expiry dates. |
| Burgan Bank offers | Restaurants | ✔ 33 offers | Links only | Card dining discounts. They apply only if you pay with a Burgan card. |
| tsawq.net | Flyers | ✖ HTTP 403 | – | Cloudflare bot challenge. It is reported, not bypassed. |
| balek.net | Aggregator | ✖ Not integrated | – | Its terms forbid automated collection without written permission. |

**Not tracked**, with the reason for each in [BENCHMARK.md](BENCHMARK.md):
- contract: Talabat, Balek, Tilga, and OCR of ads21/wowdeals flyer images (their terms allow personal browser viewing only);
- bot wall: Tsawq, Centrepoint, H&M;
- terms not readable yet: Max, Jarir;
- robots.txt: Deliveroo menus;
- unreachable: Lulu, Carrefour, Grand Hyper, Namshi;
- client-side API not benchmarked: Eureka, Boutiqaat, 6thStreet (aivi).

**Coverage gaps, stated plainly:**
- **Energy drinks (Monster, Red Bull):** no permitted source. Sporter Kuwait's energy-drinks category is empty, Sultan Center does not list them, Taw9eel's search is disallowed by robots.txt and Talabat's terms forbid it. Grocery flyers in the Flyers tab may still show them.
- **Clothing:** sportswear and shoes only (Sun & Sand Sports), plus fashion flyers. Max may be added once you confirm its terms allow automated access.
- **Restaurants:** card offers only. Delivery apps block automated access.
- **Delivery fees:** published by Blink only. The other stores show "unknown". Real fees appear at checkout.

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

## Notifications

| What | When | How you get it |
|---|---|---|
| Daily summary (Arabic + English) | 06:17 Kuwait time | A GitHub issue. Install **GitHub Mobile** on your Samsung and allow notifications. |
| Watchlist alert | Checked every 4 hours, and right after you edit the watchlist | An issue that @mentions you. GitHub Mobile sends a push. |

An alert fires when a watched product reaches your target price, drops 15% or more, hits its lowest price after a drop, or becomes a genuine deal 20% or more below its usual price. The same alert is not repeated unless the price falls another 1% or 7 days pass.

Optional, also free: for a second channel, install the **ntfy** app and subscribe to a long random topic name. Then add the topic as the repository secret `NTFY_TOPIC`. Anyone who guesses the topic name can read the alerts, so make it long and random.

To test: open the Actions tab, then **Watchlist check**, then **Run workflow**, and tick "Send a test notification".

## Deploy (free: GitHub + Cloudflare)

Cost: €0. GitHub Actions on a private repo uses about 400-450 of the 2,000 free minutes a month (the full daily run takes about 3.5 minutes and starts at 07:17 Kuwait time). Cloudflare Pages uses about 210 of 500 free builds a month. Cloudflare Zero Trust is free for up to 50 users. Cloudflare may ask for a payment card when you activate the $0 Zero Trust plan; you are not charged. I could not verify this from here.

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

### 3. Cloudflare Pages (5 min)
1. Go to dash.cloudflare.com → Workers & Pages → Create → Pages → **Connect to Git** and choose the repository.
2. Framework preset: **None**. Build command: *(empty)*. Build output directory: **`docs`**. The `functions/` folder at the repo root is picked up automatically.
3. Under Settings → Variables and Secrets, for **both Production and Preview**:

| Name | Type | Value |
|---|---|---|
| `GITHUB_TOKEN` | **Secret** | the token from step 2 |
| `GITHUB_REPO` | Text | `YOU/q8-deal-radar` |
| `GITHUB_BRANCH` | Text | `main` |
| `ACCESS_TEAM_DOMAIN` | Text | `yourteam.cloudflareaccess.com` |
| `ACCESS_AUD` | Text | the Application Audience (AUD) tag from step 4 |
| `ALLOWED_EMAIL` | Text | your email |

4. Redeploy so the variables take effect.

### 4. Cloudflare Access: protect production **and** previews (5 min)
The "Enable access policy" toggle in Pages covers **preview deployments only**. You also need to protect production:

1. In Zero Trust → Access → Applications, choose **Add an application → Self-hosted**.
2. Add **two** public hostnames to the same application:
   - `q8-deal-radar.pages.dev` (production)
   - `*.q8-deal-radar.pages.dev` (every preview and branch URL)
   - plus your custom domain, if you add one.
3. Policy: **Allow**, Include → **Emails** → your email. Under Login methods, use **One-time PIN**, which is free and needs no setup.
4. Copy the **Application Audience (AUD) tag** into the `ACCESS_AUD` variable.

Defence in depth: even if Access were misconfigured, every `/api/*` call independently checks the Access JWT. It checks the signature against your team's public keys, plus the issuer, audience, expiry and email. With no valid token it returns 401, and it refuses cross-site writes.

### 5. Verify that it is really protected
```
python3 scripts/check_access.py q8-deal-radar            # plus your custom domain, if any
```
This script requests production, `data/latest.json`, `/api/watchlist`, a random preview subdomain and a branch alias, without logging in. Every one must answer with a redirect to `cloudflareaccess.com` or a 401/403. If any URL is open, it exits with code 1.

To run this check automatically every day, set the repository variable `PAGES_PROJECT` (Settings → Secrets and variables → Actions → Variables) to `q8-deal-radar`. The daily job then opens a `security` issue if anything becomes reachable without login.

### 6. Install on your Samsung
Open the `pages.dev` URL in **Samsung Internet** or **Chrome** and log in with the emailed PIN. Then use menu → **Add page to → Home screen** (Samsung Internet) or **Install app** (Chrome), or tap the **Install app** button in the header when it appears. The app opens full-screen. It keeps the last data for offline use and shows a banner when that data is cached or older than 30 hours. When your Access session expires, opening the app sends you to the login page again.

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

## Running locally

```
python3 -m unittest discover -s tests -t .
npm test                                   # Cloudflare Function tests (Node 20+)
python3 -m radar.run                       # writes docs/data/
python3 -m radar.run --watch               # watchlist only
python3 -m http.server -d docs 8000        # open http://localhost:8000
```

## Good-citizen rules built in

- Every URL is checked against the site's robots.txt before it is fetched. If robots.txt cannot be read, the site is skipped.
- Requests to the same site are at least 1.5 seconds apart, or longer if robots.txt sets a `Crawl-delay`. A robots.txt `Visit-time` window is respected (Best). Different sites are fetched in parallel. The full job runs once a day, and the watch job fetches only your watched URLs.
- The user agent honestly identifies the tool: `Q8DealRadar/1.0 (personal non-commercial price tracker)`.
- There are no logins, no CAPTCHA or bot-wall bypassing, and no paid proxies. If a retailer starts blocking the job, that source shows as `error` on the Sources tab and the other sources keep working.

## Known limits

- GitHub's servers are outside Kuwait. A retailer could block or geo-vary those requests even though they worked from the test machine. Check the Sources tab after the first scheduled run.
- Product names appear as each retailer publishes them: English for Xcite, Blink, Sultan Center and iHerb. The interface itself is bilingual.
- Retailers change their sites. When an adapter breaks, it shows as `error` on the Sources tab and in the daily issue.

## Files

| Path | Purpose |
|---|---|
| `radar/sources.py` | One adapter per source. Every adapter checks robots.txt and spaces its requests. |
| `radar/analysis.py` | Verdicts, confidence, unit prices, interest tags and alerts |
| `radar/run.py` | Full run (`python -m radar.run`) or watch run (`--watch`) |
| `config/*.json` | Retailers, interests, watchlist, manual coupons |
| `docs/` | The dashboard (static PWA) and `data/` |
| `functions/api/`, `lib/` | Cloudflare Pages Functions: Access check, watchlist save, run buttons |
| `.github/workflows/daily.yml`, `watch.yml` | Schedules |
| `scripts/check_access.py` | Access exposure check |
