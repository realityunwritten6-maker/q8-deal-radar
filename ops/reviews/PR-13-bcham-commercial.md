# Review: PR #13 `bcham-commercial` (BCHAM independent commercial catalogue)

- Reviewer: Project Supervisor (main session), 2026-12-20. Read-only: no commit was made to `bcham-commercial`.
- Commit reviewed: `726853d` (12 commits since `3490ad4` on `main`, 2026-12-15 to 2026-12-18). The PR is a draft and mergeable.
- Scope: 9 files, 610 lines, all under `bcham/`. No private-tracker file changed, which keeps the boundary in D-007.
- Independent check: Quality Auditor, fresh session, report in `ops/audits/`.

## What the branch contains

| File | Purpose |
|---|---|
| `bcham/catalog.py` | Stdlib-only catalogue. Ingests CSV feeds **only for approved retailers**: KWD amounts in fils, https URLs on approved hosts only, GTIN checksum, exact-variant matching (never by title), energy-drink and tobacco exclusion, observations no more than 30 days old. SQLite offers and history. Exports offers checked in the last 2 days with 90 days of history and an observed price drop. Atomic JSON write |
| `bcham/test_catalog.py` | 5 unit tests |
| `bcham/retailers.json` | 35 candidate retailers: 31 `pending`, 4 `restricted` (Eureka, Grand Hyper, Akelny, Balek), **0 `approved`** |
| `bcham/site/` | Arabic-first bilingual preview: search with Arabic normalisation and AR/EN synonyms, categories, price drops, saved list and basket in localStorage, exact-variant comparison, coupons view. No accounts, no tracking, no external requests besides retailer links |
| `bcham/site/coupons.js` | 8 codes: Mumzworld `MALBACK` (BCHAM affiliate, DCMnetwork), 4 Azadea, Namshi, Junaid Perfumes, Sun & Sand Sports. Hidden automatically after `reviewBy` |
| `bcham/README.md` | Boundary rules, permission-first growth plan (target 50,000 offers across 25 approved retailers), coupon policy, pre-production list |

The design is sound: approval-gated ingestion, no scraping path, exact-variant comparison, coupon disclosure with `rel="sponsored"`, and textContent-only rendering (no `innerHTML`).

## Findings (most severe first)

| # | Severity | Where | Finding | Evidence | Task |
|---|---|---|---|---|---|
| 1 | **Major (legal)** | `bcham/catalog.py:39-40` | The energy-drink filter checks title text only, for a few phrases. Accepted in a probe: `brand="Red Bull"` with title "Sugar Free 250ml"; title "Monster Ultra Zero 500ml"; title "Power Horse 250ml". Once real feeds arrive, such rows would be published, which Decision 29/2026 Art. 4 forbids | Probe with `catalog.parse()` against the branch, 2026-12-20 | T-017 |
| 2 | **Major** | `bcham/test_catalog.py:7`, `bcham/catalog.py:93` | The test suite fails: 4 pass, 1 error, `KeyError: 'name'` in `test_ingest`. The fixture registry has no `name`, and `export()` reads `v["name"]`. The PR body says the tests were "added but not executed" | `cd bcham && python3 -m unittest test_catalog` | T-016 |
| 3 | **Major (ops)** | Cloudflare | The **private** Worker `q8-deal-radar` has Workers Builds connected to the repo and builds every pull request branch. Check runs: `main` `8cbdaea` success; `bcham-commercial` `726853d` and `bbbb6ac` failure; PR #28 `325d090` failure. The cause is in Cloudflare build logs, which only the owner can open. A successful branch build would upload a version of the private Worker built from BCHAM code | GitHub check runs, 2026-12-20 | D-012 step 4 |
| 4 | Minor (time-bound) | `bcham/site/coupons.js` | 7 of 8 codes have `reviewBy` 2026-12-25 and disappear then unless re-verified. `MALBACK` runs to 2027-01-17. Its terms quote AED/SAR caps; the Kuwait cap is unknown (the card says so) | File contents | T-018 |
| 5 | Minor | `bcham/site/app.js:19` | `site/catalog.json` is git-ignored. Served without running `export`, the page shows "Could not load prices" instead of the "catalogue in progress" message. The deploy build must run `export` | Code reading | T-019 |
| 6 | Minor | `bcham/catalog.py:55`, `:78` | Ingest accepts observations up to 30 days old, but export publishes only those 2 days old or newer. Rows 3-30 days old are stored and never shown. Not wrong, but undocumented | Code reading | T-016 |
| 7 | Minor | `bcham/catalog.py` export | An offer missing from a later full feed stays published until 2 days pass. `bcham/README.md` already lists "full-snapshot deletion" before production | README "Before production" | T-020 |
| 8 | Gap | `bcham/retailers.json` | No entries for the priority partners: Trolley, Talabat Mart, co-operative societies. Talabat is "contract"-excluded for the private tracker (README line 30), so for BCHAM only a licensed feed or partnership can work | File contents | T-015 |
| 9 | Gap | `bcham/site/` | No security headers or CSP yet; required before any deploy | `bcham/README.md` "Before production" | T-019 |
| 10 | Info | Branch base | The branch base is `3490ad4` (2026-12-15). `main` has moved on with bot data commits only. No conflict, since the PR touches only `bcham/` | `git merge-base` | none |

## Verified working (2026-12-20, local, Chromium 390x844)

- `python3 catalog.py export` on an empty database writes an empty, valid catalogue ("published offers: 0").
- Preview loads with no console errors. Pending message shows. Coupons view lists 8 codes; searching "ممزورلد" finds 1. Language switch sets `lang="en" dir="ltr"`. No horizontal overflow on a phone viewport.

## Not checked

- Coupon codes against their source pages today, or at any checkout. Checkout tests are out of bounds for agents.
- Cloudflare build logs (owner dashboard only).
- The DCMnetwork agreement terms (not in the repository, and should not be: D-011).

## Corrections and additions after the independent audit (T-025, 2026-12-20)

The Quality Auditor reproduced all 10 findings (`ops/audits/T-025-ops-and-pr13-review.md`). Corrections:

- **Finding 3 overstated.** `wrangler.jsonc` is identical on both branches and serves only `./docs` with `"preview_urls": false`. A successful branch build would be the private tracker as of the branch base, not a BCHAM site, and would not be reachable unless promoted. The real risk is a future branch that changes `wrangler.jsonc` or `worker/` and gets built with the private Worker's bindings. Separation step 4 still applies.
- **Finding 9 cited the wrong evidence.** `bcham/README.md` "Before production" does not mention headers or CSP. The requirement comes from this review and T-019.

Missed by this review, found by the audit and reproduced by the Supervisor:

| # | Severity | Finding | Task |
|---|---|---|---|
| B1 | Major | Tobacco, vape, shisha and alcohol products pass `parse()` (Marlboro, Al Fakher, Beer accepted), and the filter wrongly blocks "Tom Ford Tobacco Vanille" perfume | T-017, D-015 |
| B2 | Major | One excluded row aborts the whole feed: Milk plus "Red Bull 250ml" stored 0 offers. No grocery feed could be ingested | T-017 |
| B3 | Major | `bcham/README.md` line 15 publishes the affiliate campaign number in a public repository | T-026, D-011 |
| B4 | Major | `bcham/.gitignore` ignores `feeds/`, the path first planned for adapters. Adapters now go in `bcham/adapters/` | PROTOCOL section 2, T-011 |
| B5 | Minor | Weak sources for two coupons (Namshi `FIRST`, Sun & Sand Sports `GIFT25`) | T-018 |
| B6 | Minor | `was` not checked against `price`; temp file left if `write_json` fails; coupon count appended after the sentence | T-027 |
