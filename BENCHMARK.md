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
