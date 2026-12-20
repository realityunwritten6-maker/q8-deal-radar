# Task board

Managed by the Project Supervisor. Rules: `ops/PROTOCOL.md` sections 3-5. Priorities follow D-013. One row per task; details below.

Owners: SUP Supervisor · DE Data Engineer · PM Partnership Manager · WD Web Developer · MM Marketing Manager · QA Quality Auditor. Product: **B** BCHAM (`bcham-commercial`), **T** private tracker (`main`), **O** operating system.

| ID | P | Title | Prod | Owner | Status | Depends on | Files |
|---|---|---|---|---|---|---|---|
| T-001 | 0 | Owner decisions D-006 (visibility) and D-012 (separation) | O | SUP | blocked | owner | `ops/DECISIONS.md` |
| T-025 | 0 | Independent audit of PR #28 and of the PR #13 review | O | QA | done (PASS WITH NOTES; fixes in T-028) | none | `ops/audits/T-025-ops-and-pr13-review.md` |
| T-026 | 0 | Remove the affiliate campaign number from `bcham/README.md` | B | SUP | blocked | owner approval to push to a BCHAM branch; history rewrite is D-012 step 2 | `bcham/README.md` |
| T-010 | 1 | Mumzworld product feed access brief | B | PM | ready | none | `ops/partnerships/mumzworld-feed.md`, `ops/partnerships/drafts/mumzworld-request.md` |
| T-011 | 1 | Mumzworld feed adapter | B | DE | blocked | T-010, T-017, owner approval of feed (D-010) | `bcham/adapters/mumzworld.py`, `bcham/test_catalog.py` |
| T-012 | 2 | Trolley partnership brief | B | PM | ready | none | `ops/partnerships/trolley.md`, `ops/partnerships/drafts/trolley-request.md` |
| T-013 | 2 | Talabat Mart partnership brief | B | PM | ready | none | `ops/partnerships/talabat-mart.md`, `ops/partnerships/drafts/talabat-mart-request.md` |
| T-014 | 2 | Co-operative societies partnership brief | B | PM | ready | none | `ops/partnerships/coops.md`, `ops/partnerships/drafts/coops-request.md` |
| T-015 | 2 | Add Trolley, Talabat Mart and co-op entries to the registry as `pending` | B | DE | ready | none | `bcham/retailers.json` |
| T-016 | 3 | Fix failing BCHAM test and document ingest/export freshness | B | DE | ready | none | `bcham/catalog.py`, `bcham/test_catalog.py` |
| T-017 | 3 | Restricted-product exclusion and per-row rejection design | B | DE | blocked | T-016 | `bcham/catalog.py`, `bcham/test_catalog.py` |
| T-018 | 3 | Re-verify coupons before 2026-12-25 | B | DE | ready (retailer codes); `MALBACK` part needs owner | owner: DCM "My Coupons" list for `MALBACK` only | `bcham/site/coupons.js`, `ops/research/T-018-coupons.md` |
| T-019 | 3 | Preview deploy readiness: missing-catalogue state, security headers | B | WD | ready | none | `bcham/site/app.js`, `bcham/site/_headers` (new) |
| T-020 | 3 | Catalogue expansion plan and full-snapshot deletion design | B | DE | blocked | T-004, T-012, T-013, T-014 | `ops/research/T-020-expansion.md` |
| T-004 | 3 | Affiliate and feed programme inventory for the 35 registry retailers | B | PM | ready | none | `ops/partnerships/affiliate-inventory.md` |
| T-021 | 4 | @bcham.kw audit and Instagram growth strategy | B | MM | ready | none (Xpoz data needs owner budget) | `ops/marketing/instagram-strategy.md` |
| T-022 | 4 | Instagram monetisation and compliance plan | B | MM | ready | none | `ops/marketing/monetisation.md` |
| T-023 | 4 | 4-week Arabic-first content calendar (drafts) | B | MM | blocked | T-021, T-022 | `ops/marketing/calendar-*.md` |
| T-024 | 0 | Execute the separation plan | O | SUP | blocked | D-012 | per `ops/SEPARATION.md` |
| T-002 | 5 | Re-check terms for Max and Jarir (private tracker) | T | DE | ready | none | `ops/research/T-002.md` |
| T-003 | 5 | Source health baseline from the latest run | T | DE | ready | none | `ops/research/T-003.md` |
| T-005 | 5 | Private dashboard performance baseline | T | WD | ready | none | `ops/research/T-005-performance.md` |
| T-007 | 5 | Private tracker data integrity audit | T | QA | ready | none | `ops/audits/T-007-data.md` |
| T-006 | - | Content and SEO strategy draft | B | MM | superseded by T-021, T-022, T-023 | | |
| T-008 | - | Verify the agent operating system PR | O | QA | superseded by T-025 | | |
| T-027 | 3 | Small catalogue fixes: `was` vs `price`, temp-file cleanup, coupon status wording | B | DE, then WD | blocked | T-017 | `bcham/catalog.py`, `bcham/test_catalog.py`; then `bcham/site/app.js` (WD, after T-019) |
| T-028 | 0 | Apply T-025 audit fixes to the operating system | O | SUP | review | T-025 | `CLAUDE.md`, `.claude/agents/*`, `ops/PROTOCOL.md`, `ops/TASKS.md`, `ops/DECISIONS.md`, `ops/reviews/PR-13-bcham-commercial.md` |

**Parallel-safe now:** T-010, T-012, T-013, T-014 and T-004 (each writes its own brief and draft, in the main checkout); T-015, T-016, T-018 and T-019 (disjoint files, each in its own worktree from `bcham-commercial`); T-021 and T-022. T-017 waits for T-016 (shared files); T-020 waits for the partner research.

---

## Priority 1: Mumzworld

### T-010: Mumzworld product feed access brief
- **Owner:** Partnership Manager. **Depends on:** none.
- **Context:** BCHAM has a Mumzworld coupon code through DCMnetwork. That allows coupon promotion, not product data (D-008).
- **Acceptance:**
  - Published routes to a Mumzworld Kuwait product feed: DCMnetwork product feeds or datafeeds, other networks Mumzworld lists on, Mumzworld's own affiliate or partner pages. Each with a link and check date; unknowns marked unknown.
  - The rights BCHAM needs, as a checklist: display, storage, refresh frequency, image use, price and stock fields, Arabic titles, Kuwait (`kw-en`/`kw-ar`) scope, attribution, deep-link format, termination.
  - The CSV fields `bcham/catalog.py` requires (`sku,title,title_ar,category,price,currency,url,stock,checked,...`) mapped against what a typical feed provides; gaps listed.
  - A DRAFT request message for the owner to send to the DCMnetwork account manager, in `ops/partnerships/drafts/mumzworld-request.md`. Not sent.
  - No account IDs, contract terms or contacts written down (D-011).

### T-011: Mumzworld feed adapter
- **Owner:** Data Engineer. **Depends on:** T-010; T-017 (a grocery or baby feed needs per-row rejection); the owner's recorded approval of the feed (D-010).
- Code goes in `bcham/adapters/`, never `bcham/feeds/` (git-ignored for raw feeds).
- **Acceptance:** converter from the licensed feed format to the `catalog.py` CSV, tested on a synthetic fixture that matches the real schema; restricted products excluded; hosts limited to the approved list; no network fetch in tests.

## Priority 2: Trolley, Talabat Mart, co-operative societies

Shared acceptance for T-012, T-013, T-014: published facts with links and dates; what each partner could provide (feed, API, file drop, affiliate programme); the rights checklist from T-010; known restrictions; the owner decision needed; a DRAFT outreach note in `ops/partnerships/drafts/<partner>-request.md` (the name in the task's Files column), not sent. No contact, forms or sign-ups.

### T-012: Trolley
- Trolley prices already appear in Akelny for the private tracker. That does **not** give BCHAM any rights (D-007). Find Trolley's own partner or affiliate route.

### T-013: Talabat Mart
- The private tracker excludes Talabat for contractual reasons (README line 30). For BCHAM only a licensed feed or formal partnership can work. Note any Talabat affiliate or partner programme and its rules on price comparison and coupon sites.

### T-014: Co-operative societies
- Map the Union of Consumer Co-operative Societies and the largest individual societies: how prices are published, who can authorise data sharing, and any public price-monitoring data from the Ministry of Commerce and Industry. Verify every name and role from a primary source. Energy drinks are sold in co-ops but must never appear in BCHAM (D-004, PROTOCOL section 8).

### T-015: Registry entries for priority partners
- **Owner:** Data Engineer. **Depends on:** none (only `bcham/retailers.json`; refine co-op entries after T-014).
- **Acceptance:** `trolley`, `talabat_mart`, and one entry per co-op society that T-014 identifies (or a single `coops` placeholder until then), each `status: pending`, empty `approval_ref` and `hosts`, `method: "licensed feed or written permission"`; tests pass.

## Priority 3: catalogue and coupons

### T-016: Fix failing BCHAM test
- **Acceptance:** `cd bcham && python3 -m unittest test_catalog` passes 5/5 or more; `export()` tolerates a registry entry without `name` (falls back to the key) and a test covers it; the 30-day ingest vs 2-day export window is documented in the module docstring and `bcham/README.md` handoff (README is Supervisor-owned: send text).

### T-017: Restricted-product exclusion and per-row rejection design
- **Owner:** Data Engineer. **Depends on:** T-016.
- **Why:** PR #13 review finding 1 and T-025 B1, B2. Today `restricted()` reads only title text: brand, model and many products pass (Red Bull by brand, Monster Ultra, Power Horse, Rockstar, Sting, cigarettes, vapes, shisha, beer). It also blocks "Red Bull Racing cap" and "Tom Ford Tobacco Vanille" perfume. And one excluded row aborts the whole feed, so no grocery feed could ever be ingested.
- **Acceptance:**
  - Restricted categories: energy drinks, tobacco and nicotine (cigarettes, heated tobacco, vapes, shisha molasses), alcohol. Checked against title, Arabic title, brand and model, in English and Arabic spellings (including singular `مشروب الطاقة`, `مونستر`, `باور هورس`, `سجائر`, `معسل`).
  - Tests for every case listed in the review and the audit, plus false-positive tests (Red Bull Racing merchandise, perfumes named "Tobacco", Monster High toys) with the decision and reason for each.
  - A written proposal, for a Supervisor decision, on handling restricted rows in a feed: skip and count (recommended, with counts reported by `ingest`) versus abort. Malformed rows (bad price, bad URL) keep aborting.
  - The Quality Auditor reviews the term lists.
### T-018: Re-verify coupons before 2026-12-25
- **Depends on:** the owner supplying the DCM "My Coupons" list for the `MALBACK` part only. The 7 retailer codes can start now.
- **Note (T-025 B5):** Namshi `FIRST` cites a 2024 terms article and Sun & Sand Sports `GIFT25` a single product page; find a current listing or drop them.
- **Acceptance:** each of the 7 retailer-published codes re-checked on its source page with the honest user agent and only where robots.txt allows; `checked` and `reviewBy` updated or the code removed; evidence (URL, date, quoted text) in `ops/research/T-018-coupons.md`; the Mumzworld affiliate code re-checked against the owner's DCM "My Coupons" list, which the owner must supply (agents have no affiliate-dashboard login). No checkout tests.

### T-019: Preview deploy readiness
- **Acceptance:** missing `catalog.json` (404) shows the "catalogue in progress" state, not the error; a `bcham/site/_headers` with a CSP allowing only self plus approved retailer image hosts, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; Chromium check in Arabic and English, phone viewport, no console errors. No deploy.

### T-020: Catalogue expansion plan
- **Depends on:** T-004, T-012, T-013, T-014 (their findings are its inputs).
- **Acceptance:** ranking of the 35 registry retailers plus Trolley, Talabat Mart and co-ops by category demand, feed availability (from T-004), and effort; a design for full-snapshot deletion (offers missing from a full feed are withdrawn) and freshness checks; metrics from `bcham/README.md` (distinct SKUs, availability, coverage by category, price accuracy, duplicates). Report only.

### T-004: Affiliate and feed programme inventory
- **Acceptance:** for each `bcham/retailers.json` entry: affiliate or partner programme (network, Kuwait eligibility, published commission range "as published on DATE"), whether a product feed is offered, restrictions on coupon or comparison sites, and source links. No sign-ups.

## Priority 4: Instagram

### T-021: @bcham.kw audit and growth strategy
- **Owner:** Marketing Manager. Instagram data comes through the Supervisor via Xpoz (credits) or Metricool (if @bcham.kw is connected), each only within an owner-approved budget. Without that data, the strategy says which numbers are missing.
- **Acceptance:** current profile facts (followers, posts, formats, cadence) with the date pulled; 5 comparable Kuwaiti deal or price accounts profiled; positioning, content pillars, formats (reels, carousels, stories), posting cadence, growth targets with how they will be measured; Arabic-first. DRAFT label. No energy drinks.

### T-022: Monetisation and compliance plan
- **Acceptance:** revenue routes (affiliate codes such as Mumzworld, partner-paid placements, site traffic once live) with what each needs; disclosure rules (Instagram paid-partnership label, "إعلان" or similar marking, affiliate disclosure matching the site's wording); Kuwait rules for commercial social-media advertising and any licence requirement, from primary sources and marked for owner or legal confirmation; energy-drink ban; what needs owner approval.

### T-023: 4-week content calendar (drafts)
- **Depends on:** T-021, T-022.
- **Acceptance:** 4 weeks of draft posts in Arabic and English, full natural language, each with format, caption, hashtags, visual brief, claim source and disclosure; only coupons and prices BCHAM may use; nothing scheduled or published.

## Operating system

### T-026: Remove the affiliate campaign number from `bcham/README.md`
- **Owner:** Supervisor (file owner). **Depends on:** owner approval to push a branch into `bcham-commercial`'s PR.
- **Why:** T-025 B3. `bcham/README.md` line 15 publishes the DCMnetwork campaign number in a public repository (D-011). Removing it from the tip does not remove it from history: see D-012 step 2.
- **Acceptance:** the number is gone from the tip of `bcham-commercial`; the README still says the Mumzworld code permits coupon promotion only.

### T-027: Small catalogue fixes
- **Owner:** Data Engineer for `catalog.py` (reject `was` at or below `price`; remove the temp file if `write_json` fails, with tests), then Web Developer for the coupon status wording in `app.js` (count first, in both languages) after T-019.

### T-028: Apply T-025 audit fixes
- **Owner:** Supervisor. **Acceptance:** each T-025 finding A1-A8 and B1-B6 is fixed, turned into a task, or explained in `ops/reviews/PR-13-bcham-commercial.md`; the Supervisor spot-checked B1, B2 and A2 and reproduced them.

### T-001: Owner decisions
- **Acceptance:** D-006 and D-012 marked accepted or rejected with the owner's choice; dependent tasks re-evaluated.

### T-024: Execute the separation plan
- **Depends on:** D-012. **Acceptance:** each approved step in `ops/SEPARATION.md` done and checked; tracker and BCHAM tests pass in their new homes.

### T-025: Independent audit of PR #28 and the PR #13 review
- **Owner:** Quality Auditor, in a fresh cloud session. Report pushed to a separate branch and copied here.
- **Acceptance:** PR #28 diff limited to `CLAUDE.md`, `.claude/agents/*`, `ops/**`; private tracker tests pass; agent files parse; ownership covers every path on both branches; every finding in `ops/reviews/PR-13-bcham-commercial.md` reproduced or refuted with evidence; no confidential data (D-011) in PR #28; protocol gaps listed.

## Private tracker (lower priority)

### T-002: Re-check terms for Max and Jarir
- README line 32 lists both as "terms not readable yet". Quote robots.txt and terms with URL and date; classify as allowed / contract / bot wall / robots / unreachable; note separately whether commercial use is allowed (input for BCHAM, T-004). No code or `config/` change.

### T-003: Source health baseline
- Per source from `docs/data/latest.json`: status, item count, last success, compared with the README table. List sources down more than 30% or erroring, with the error text. Report only.

### T-005: Private dashboard performance baseline
- Local build (`node scripts/build.mjs && python3 -m http.server -d docs 8000`), Playwright on a mid-range phone profile: load time, transfer size, `catalog.json` size, long tasks, search latency for 3 queries (one Arabic). Top 3 bottlenecks with evidence. No code change.

### T-007: Private tracker data integrity audit
- Sample 30 items across sources against `docs/data/catalog.json` and `history.json`; verdicts consistent with README "How genuine is decided"; every code in `docs/data/coupons_found.json` and `config/coupons.json` checked for source and expiry through robots-allowed pages. Findings ranked with evidence; no fixes. BCHAM coupons are T-018.
