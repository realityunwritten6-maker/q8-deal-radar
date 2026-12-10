# Data-collection tools and failed sources: benchmark (2026-12-09)

All tests ran from a cloud sandbox. GitHub Actions uses different (Azure) IP addresses, and bot walls can treat those differently. The daily Sources tab is the real check.

## 1. Tools

| Tool | Licence / cost | Fits Python + Actions? | Tested here | Result | Decision |
|---|---|---|---|---|---|
| **Python stdlib (`urllib`)**: current | Free | Yes: no install, ~0 s setup | All sources | Got clean data from every source that permits access, including 3 new ones | **Keep as the only fetcher** |
| **Playwright** (Python 1.63, stock headless Chromium) | Apache-2.0, free | Yes. Adds ~1-2 min per run to install the browser | 20 sites | It rendered Xcite's client-side category list (93 prices vs 0 in raw HTML). It was **blocked more often than urllib**: Talabat, Max, Jarir and Sporter return 200 to urllib but challenge headless Chrome. Rendering Xcite also loads `/_next/static/chunks/`, which Xcite's robots.txt disallows | **Not integrated.** Every rendered page turned out to have a robots-allowed JSON source underneath, which is faster and more accurate |
| **Crawl4AI** 0.9.6 | Apache-2.0, free | Possible, but heavy: 724 MB venv, 99 packages, its own Playwright build | Xcite laptops, Sporter protein (default config, robots check on) | It worked: 7.6 s and 2.8 s. The output is LLM-oriented markdown, so prices still need a CSS schema or a paid LLM call to become name/price/was fields. It **ships `playwright-stealth`, `patchright` and `fake-useragent`**, which are evasion tooling | **Not integrated.** No accuracy gain over the JSON sources, a large dependency, and evasion features we must not use |
| **Firecrawl** | AGPL-3.0 self-host (API + Playwright service + Redis + RabbitMQ + Postgres). Cloud free tier ~1,000 credits/month, check the live pricing page | Self-host is too heavy for a 7-minute Action. The cloud needs an account and API key | Not run: needs a new account or a 5-service Docker stack | One crawl of the current sources is ~30-40 page loads; Xcite alone has 27,900 products. The free credits cover only a small part of that | **Rejected**: new external service, credit-limited, no data it could reach that urllib cannot |
| **Apify** | Free plan $5 usage/month; access pauses when used up | Via API from Actions, with a stored token | Not run: needs an account | Store "actors" for Kuwaiti retailers commonly use residential proxies and anti-bot bypass | **Rejected**: new paid-tier-adjacent service; its main value is bypassing blocks, which we do not do |
| **Camoufox** | Open source, free | Would work in Actions | **Deliberately not run against any site** | Its purpose is to defeat bot detection by spoofing browser fingerprints | **Rejected on principle.** Using it would circumvent the sites' access controls |

**Bottom line:** none of the five tools is needed. The best results came from finding the structured JSON each site already sends to its own pages, then checking robots.txt and the terms for that exact path.

## 2. Failed sources, reclassified

| Source | Before | Classification now | Evidence |
|---|---|---|---|
| **Xcite (full catalogue)** | "client-side search, not tracked" | **JavaScript rendering**: solved without a browser | Category HTML has 0 prices; the list comes from `POST /api/algolia/proxy` on xcite.com, which robots.txt allows. The index has 27,922 products |
| **Sporter** | "403 / redirect loop" | **Works with honest urllib** | 200 OK with the honest user agent and products in `__NEXT_DATA__`. Robots.txt allows it; the 21k-character terms have no automation clause. Only headless browsers get the Cloudflare challenge |
| **Sun & Sand Sports** | "403 / redirect loop" | **Works with honest urllib + cookies** | The 302 to `/home` needs the cookie jar urllib already has. Tiles carry price JSON; the terms have no automation clause |
| **Tilga** (was integrated) | Tracked | **Contractual restriction: removed** | Terms: "any collection and use of any product listings, descriptions, or prices … or any use of data mining, robots, or similar data gathering and extraction tools" |
| **Talabat** | "403 bot wall" | **Contractual restriction** | urllib gets 200, but the terms forbid access "with any robot, spider, web crawler, extraction software … to scrape, copy, or monitor" |
| **Balek** | Contract | **Contractual restriction** (unchanged) | Terms forbid automated collection without written permission |
| **Tsawq** | Cloudflare challenge | **Bot wall** (unchanged) | `cf-mitigated: challenge` for urllib and for the browser |
| **Centrepoint** | 403 | **Bot wall** | `cf-mitigated: challenge` for both |
| **H&M** | 403 | **Bot wall** | Akamai "Access Denied", even for robots.txt |
| **Max Fashion** | 403 | **Reachable; terms unverified** | urllib gets 200 with 84 JSON-LD Products per category page. The terms load only through JavaScript, and headless browsers are challenged, so they could not be read automatically. **Not added until you read them** |
| **Jarir** | 403 | **Reachable; terms unverified** | urllib gets 200. Robots.txt blocks AI crawlers by name (not us) and the terms page returns 403. **Not added** |
| **Deliveroo** | Cloudflare 403 | **Explicit restriction** | The homepage is reachable now, but restaurant menus need a location API under `/api/`, which robots.txt disallows |
| **Lulu** | 403 | **Unreachable**: robots.txt returned 522, which per RFC 9309 means treat as disallowed | Retry automatically later |
| **Carrefour, Grand Hyper, Namshi** | 403 / refused | **Unreachable** from the sandbox (502 / timeout) | It could differ from GitHub's network |
| **Best, Eureka, Boutiqaat, 6thStreet (now aivi.com)** | client-side API | **JavaScript rendering, not benchmarked yet** | Their prices come from client-side APIs on other hosts |
| **Energy drinks** | 0 products | **No source** | Sporter Kuwait's energy-drinks category is empty (0 of 0), Taw9eel's search is robots-disallowed, and Talabat's terms forbid it |

## 3. Integrated: measured on a live run

| Adapter | Products | With a discount | Requests per run | Time | Price accuracy vs product page |
|---|---|---|---|---|---|
| Xcite (search JSON) | 4,069 (was 178) | 2,536 | ~25 | 76 s | **6/6 exact** (price and was-price) |
| Sporter (`__NEXT_DATA__`) | 269 + 9 coupon codes | 97 | 13 | 29 s | **10/10 exact price.** Stock matches the server HTML (3/3) |
| Sun & Sand Sports (tile JSON) | 1,155 | 863 | 13 | 186 s | **6/6 exact** vs product JSON-LD |

The full daily run takes 6 min 25 s (it was ~3.5 min). The 4-hour watch run is unchanged, because Xcite and Sun & Sand join Blink in the "daily only" group. Estimated Actions use is about 600 of the 2,000 free minutes a month. The dashboard data is 4.8 MB, which Cloudflare serves as about 0.6 MB compressed. The dashboard showed its first cards in 1.2 s on a simulated Galaxy with the CPU slowed 4×.

## 4. What is never done
No stealth browsers, fingerprint spoofing, user-agent impersonation, CAPTCHA solving, residential proxies, paid scraping APIs or logins. If a site challenges the honest client, it is reported as blocked.

---

# Round 2: Chrome DevTools MCP, curl_cffi, Camoufox, PaddleOCR, Scrapy (2026-12-10)

Same sandbox caveat as above. "Before" is the end of round 1 (2026-12-09). "After" is a full live run on 2026-12-10 at 04:29 UTC.

## 5. Tools

| Tool | Installed? | What it was tested on | Measured result | Decision |
|---|---|---|---|---|
| **Chrome DevTools MCP** (`chrome-devtools-mcp`, Apache-2.0) | Yes (npm, 37 tools, driven over stdio) | Network panel of Best, Sultan Center, Eureka, Boutiqaat, aivi; typing into Sultan's real search box | Found **Best's product API** (`mrflex.best.com.kw/occ/v2/best/products/search`) and **Sultan Center's search endpoint** (`/mobile/api/search`). Both are plain JSON that the stdlib fetcher reads. | **Used as a development tool only.** It is not needed at run time, so Actions does not install a browser. |
| **curl_cffi** 0.15 (MIT) | Yes (pip) | 6 sources, same URLs as urllib | About 2× faster than the old urllib code. Almost all of that came from compressed transfer: wire size fell 10-20× (Blink page 5.56 MB down to 0.54 MB). **Without impersonation it was challenged by Cloudflare on Sporter**, which honest urllib passes. | **Not integrated.** I added `Accept-Encoding: gzip` to the stdlib fetcher instead, which gives the same speed-up with no dependency. Browser impersonation is never used. |
| **Camoufox** (MPL-2.0) | Python package yes; browser binary **no** (the sandbox proxy allows only git reads from GitHub releases) | Nothing | Its purpose is to hide automation by spoofing browser fingerprints | **Rejected on principle.** It would need no install from you, because it will not be used. |
| **PaddleOCR** 3.8 (Apache-2.0) | Yes (pip, about 1.1 GB venv, plus 225 MB of models from Baidu's model host) | A **synthetic** 12-product AR/EN flyer (1200×1700 JPEG, see §7) | See §7: English names, prices, was-prices and sizes all 12/12. Arabic names 11/12 with the server model. Peak memory 2.1 GB for English and 11.1 GB for Arabic. | **Not integrated.** The only permitted flyer source found (ads21 / wowdeals images) has terms that allow personal browser viewing only. Also, 11 GB is more than a private-repo Actions runner has (7 GB). |
| **Scrapy** 2.20 (BSD) | Yes (pip) | 15 URLs on 4 hosts, with the same politeness rules (robots.txt obeyed, 1.5 s per host, 1 request at a time per host) | Scrapy (AutoThrottle on) got 15/15 in **69.8 s at 116 MB**. The stdlib thread pool got 15/15 in **44.2 s at 57 MB**. Bytes were identical. Scrapy 2.20 also has no built-in Kuwaiti parsers, and it needs `async def start()` (the old `start_requests` silently ran nothing). | **Not integrated.** It was slower and used more memory, and it adds a dependency. Parallel per-host fetching gives the reliability gain with 6 lines of stdlib code. |
| **"Official Scrapy MCP"** | Not found | Searched the Scrapy and Zyte repositories and the MCP registries | There is **no official Scrapy MCP server**. Zyte (the company behind Scrapy) runs a hosted MCP at `mcp.zyte.com`, which needs a Zyte account and OAuth and is metered. Community `scrapy-mcp` packages exist, but they are unofficial. | **Not used**: it would be a new external service, and run-time AI or MCP is not wanted. |

## 6. Sources: before and after

| Source | Before (round 1) | After (round 2) | How |
|---|---|---|---|
| **Best Al-Yousifi** | Not tracked ("client-side API") | **926 gaming products, 163 with a was-price. Price accuracy 5/5 exact against the live product API. Stock status 5/5.** | The OCC product API was found with DevTools MCP. Robots.txt explicitly allows product and category reading. The terms (23.5k characters) have no automation clause. The API host's robots.txt asks for `Crawl-delay: 10` and `Visit-time: 0400-0845` UTC, so the adapter waits 10 s between pages and refuses to run outside that window. The daily job moved to **04:17 UTC (07:17 Kuwait)** for this. |
| **Sultan Center** | 183 products (home-page widgets only) | **297** (chicken breast 6 to 40; camping and tents 0 to 47) | Search endpoint found with DevTools MCP, queried for 4 priority terms. |
| Xcite | 4,069 | 4,070 | unchanged |
| Sporter | 269 + coupons | 269 + coupons | unchanged |
| Sun & Sand Sports | 1,155 | 1,156 | unchanged, but faster with gzip |
| Blink, iHerb, Taw9eel, flyer links, Burgan dining | ok | ok | unchanged |
| Tsawq | bot wall | bot wall (403) | still not bypassed |
| **Whole daily run** | **6 min 25 s**, sequential | **3 min 15 s** with Best added (2 min 00 s without Best) | per-host thread pool plus gzip |

Actions use: about 3.5 min a day plus six short watch runs. That is roughly 400-450 of the 2,000 free minutes a month.

### Priority categories

| Priority | Status after round 2 |
|---|---|
| **Monster Energy, Red Bull** | **Still no permitted source.** Sporter Kuwait's energy-drink category is empty. Sultan's "energy drink" search returns juices. Taw9eel's search is disallowed by robots.txt. Talabat's terms forbid it. Carrefour, Lulu and Grand were unreachable. The only place found is supermarket flyer images, and their terms rule out automated reading. |
| Supplements | Sporter, iHerb, Taw9eel, Xcite (unchanged). Sultan has no whey. |
| Groceries | Sultan +114 products (meat and poultry 71), Taw9eel, Blink |
| Clothing | Sun & Sand Sports 1,156 |
| Camping | Sultan camping and tents 47 (new), Xcite "Outdoor & Travel", Taw9eel outdoor |
| Restaurant discounts | Burgan card dining offers (33). Talabat and Deliveroo are still restricted (terms / robots.txt). |
| Gaming (new) | Best 926 |

## 7. PaddleOCR on a supermarket flyer (synthetic test image)

Real ads21/wowdeals flyer images were **not** OCR'd. Their terms say: "Only Personal Use is Authorized… copying … only to the extent that such copying … is automatically done through your browser software incidentally". So I generated a flyer in the same layout: 12 products, Arabic name above the English name, size, struck-through was-price, big offer price, and a bilingual "valid until 15/12/2026" line. Products included Monster, Red Bull, chicken breast, whey, creatine and a tent. Scoring compares the OCR text with the known truth.

| Model set | Time (CPU, after model download) | Peak RAM | EN names | AR names | Sizes | Offer price | Was-price | Expiry date |
|---|---|---|---|---|---|---|---|---|
| `lang="en"` (PP-OCRv6 medium) | 25 s | 2.1 GB | 12/12 | 0/12 (no Arabic model) | 12/12 | 12/12 | 12/12 | no (Arabic digits area garbled) |
| `lang="ar"` + server detector | 36 s | **11.1 GB** | 12/12 | **11/12** (missed "أرز") | 12/12 | 12/12 | 12/12 | yes |
| `lang="ar"` + server detector, image capped at 1200 px | 29 s | 5.9 GB | 12/12 | 0/12 | 12/12 | 12/12 | 12/12 | yes |
| `lang="ar"` + mobile detector | 18 s | 1.2 GB | 12/12 | 0/12 | 12/12 | 12/12 | 12/12 | yes |

Notes: the Arabic recogniser returns Arabic one word per box, in screen order, so names must be rebuilt from box positions. Paddle 3.3 on this CPU needs `enable_mkldnn=False`, or it crashes with `ConvertPirAttribute2RuntimeAttribute not support`. Models download from `paddle-model-ecology.bj.bcebos.com`, which GitHub's runners can reach.

**Verdict:** accurate enough for prices and English names. It would be worth adding the day a retailer publishes flyers under terms that allow automated reading. The parser would map boxes to cards and pair struck/large prices. It would run in Actions on a public repo (16 GB runner) but not a private one (7 GB) with the Arabic server model.

## 8. Still inaccessible

| Source | Reason | Category |
|---|---|---|
| Talabat | Terms forbid robots and scraping | Contract |
| Balek | Terms forbid automated collection | Contract |
| Tilga | Terms forbid data mining and robots | Contract |
| ads21 / wowdeals flyer images | Terms allow personal browser viewing only | Contract |
| Tsawq, Centrepoint, H&M | Cloudflare/Akamai challenge for every client | Bot wall |
| Deliveroo | Menu API disallowed by robots.txt | Robots |
| Taw9eel search | Disallowed by robots.txt | Robots |
| Jarir, Max Fashion | Reachable, but terms could not be read automatically | Needs your check |
| Lulu, Carrefour, Grand Hyper, Namshi | Unreachable from the sandbox (5xx / timeouts) | Network |
| Eureka, Boutiqaat, aivi (6thStreet) | Not finished in this round | Not benchmarked |

Disclosure: during discovery, 3 Best API calls (one search and two facet/sort queries) were made outside Best's 04:00-08:45 UTC visit window, after robots.txt had been read. The production adapter cannot do this, because it checks the clock first.
