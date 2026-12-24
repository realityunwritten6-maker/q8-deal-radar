# Decision register

Decisions that bind every agent. The Supervisor records them; only the owner accepts decisions marked **owner**. Never edit an accepted decision: supersede it with a new one and link back.

Status: `open` (waiting), `accepted`, `rejected`, `superseded by D-NNN`.

| ID | Date | Decision | Status | Decided by |
|---|---|---|---|---|
| D-001 | 2026-12-20 | Adopt the multi-agent operating model in `ops/PROTOCOL.md` | accepted | owner (request) |
| D-002 | 2026-12-20 | Commercial direction: BCHAM is a separate commercial brand; the private tracker stays private | accepted | owner |
| D-003 | 2026-12-20 | BCHAM is the Kuwaiti price comparison brand بجم, Instagram @bcham.kw | accepted | owner |
| D-004 | 2026-12-20 | Existing source policy binds all agents and both products | accepted | owner (README, BENCHMARK) |
| D-005 | 2026-12-20 | Agent work stays out of `docs/` and `docs/data/` unless a task claims `docs/` files | accepted | Supervisor |
| D-006 | 2026-12-20 | Repository visibility: the repo is public | **open** | owner |
| D-007 | 2026-12-20 | BCHAM infrastructure is `bcham/` on `bcham-commercial` (PR #13), with a hard data boundary | accepted | owner (instruction) |
| D-008 | 2026-12-20 | Mumzworld: the DCM coupon campaign is not a product-feed licence | accepted | owner (bcham/README.md) |
| D-009 | 2026-12-20 | Progress log is one file per entry in `ops/progress/` | accepted | Supervisor |
| D-010 | 2026-12-20 | A BCHAM retailer becomes `approved` only through a recorded owner decision | accepted | owner (bcham/README.md) |
| D-011 | 2026-12-20 | No confidential commercial information in the repository | accepted | Supervisor |
| D-012 | 2026-12-20 | Separate the private tracker from the BCHAM business (plan in `ops/SEPARATION.md`) | **open** | owner |
| D-013 | 2026-12-20 | Work priorities: Mumzworld feed, Trolley / Talabat Mart / co-ops, catalogue and coupons, Instagram | accepted | owner |
| D-014 | 2026-12-20 | Fresh-session auditors may push their report to their own `claude/audit-T-NNN` branch | accepted | Supervisor |
| D-015 | 2026-12-20 | BCHAM restricted products: energy drinks, tobacco and nicotine, alcohol | accepted | Supervisor (owner may widen or narrow) |

---

## D-001: Adopt the multi-agent operating model

- **Decision:** Agents in `.claude/agents/`; protocol, board, decisions and log in `ops/`, which the private Worker does not serve (`wrangler.jsonc` serves only `./docs`). Work reaches shared branches only through reviewed pull requests.

## D-002: Commercial direction (accepted 2026-12-20)

- **Context:** The private tracker is built for personal, non-commercial use (README line 3; user agent in `radar/sources.py` line 16; Akelny's terms, BENCHMARK.md line 138).
- **Owner decision (2026-12-20):** "BCHAM is the commercial Kuwaiti price comparison brand بجم ... preserve the original private tracker." This is option 2 of the earlier draft: a separate public brand on its own data basis, the private tracker unchanged.
- **Consequences:** The tracker keeps its non-commercial user agent and sources. BCHAM uses only sources it is licensed or permitted to use (D-007, D-010). Partnership and Marketing work is for BCHAM.

## D-003: BCHAM identity (accepted 2026-12-20)

- **Owner decision:** BCHAM is the Kuwaiti price comparison brand **بجم**; Instagram handle **@bcham.kw**.
- **Consequences:** Agents never register other handles, domains or accounts. The site preview's mascot is a placeholder, not the approved Instagram asset (`bcham/README.md`).

## D-004: Existing source policy is binding

- **Decision:** Every private-tracker source must allow access in robots.txt and its terms, be fetched only through `http_get()` in `radar/sources.py` with the honest user agent, honour Crawl-delay and visit windows, and be recorded with evidence. Blocked stays blocked.
- **Rejected tools stay rejected:** Camoufox, playwright-stealth, patchright, fake-useragent, curl_cffi impersonation, residential proxies, Apify retail actors (BENCHMARK.md).
- **BCHAM:** additionally needs commercial rights (D-010); D-004 alone is never enough.

## D-005: Agent work stays out of `docs/data/`

- **Context:** `docs/` is the deployed asset directory. The scheduled bot commits `docs/data/` to `main` every 4 hours and daily.
- **Decision:** Operating files live in `ops/`. Only a Web Developer task that claims them edits `docs/` files, and never `docs/data/`.

## D-006: Repository visibility (OPEN, owner)

- **Facts (checked 2026-12-20 through the GitHub API):** `realityunwritten6-maker/q8-deal-radar` is **public**, 0 forks, 0 stars. README line 123 says to create the repository **private**.
- **Exposed today to anyone on the internet:** full price history and catalogue (`docs/data/`), the owner's watchlist (`config/watchlist.json`), the owner's in-store prices and any receipt-derived entries (`config/manual_prices.json`), interests (`config/interests.json`), and the full git history of all of these. The dashboard login does not protect any of it.
- **Also exposed:** BCHAM's commercial plans on `bcham-commercial` and in PR #13, including the affiliate network and campaign reference in `bcham/README.md` (not repeated here, D-011).
- **Recommendation:** make the repository private now (owner-only action: GitHub, Settings, General, Danger Zone, Change visibility). This stops further exposure but cannot recall what was already public: copies, caches and clones may exist. Then follow D-012.
- **Side effect to check:** private repos use the 2,000 free Actions minutes per month; README line 120 estimates 450-550 used.

## D-007: BCHAM infrastructure and the data boundary (accepted)

- **Facts:** Draft PR #13 (`bcham-commercial` into `main`, 12 commits, 9 files, all in `bcham/`) adds a standalone catalogue (`bcham/catalog.py`, SQLite, CSV ingestion gated by retailer approval), a registry of 35 candidate retailers (`bcham/retailers.json`: 31 pending, 4 restricted, 0 approved), an Arabic-first preview site (`bcham/site/`) and an 8-code coupon catalogue (`bcham/site/coupons.js`). Review: `ops/reviews/PR-13-bcham-commercial.md`.
- **Decision:** BCHAM work happens in `bcham/` on branches from `bcham-commercial`. Nothing from the private tracker (data, config, history, `radar/` code or output) enters `bcham/`, and BCHAM changes never touch tracker files. `bcham/README.md` already states this.

## D-008: Mumzworld coupon partnership vs product feed (accepted)

- **Facts (`bcham/README.md`, "Coupon catalogue"):** BCHAM has an assigned Mumzworld coupon code through DCMnetwork. It "permits coupon promotion, not unrestricted product-feed harvesting".
- **Decision:** Mumzworld stays `pending` in `bcham/retailers.json` until a licensed Kuwait product feed with display, storage, refresh and image rights, and a permitted delivery method and schema, is obtained and recorded as its own decision (D-010). No agent collects Mumzworld product data from its website for BCHAM in the meantime.
- **Only evidenced partnership:** this is the only affiliate relationship recorded in the repository. Others the owner has should be added as decisions, without confidential terms (D-011).

## D-009: Progress log is one file per entry

- **Context:** An append-only `ops/PROGRESS.md` conflicts whenever two worktree branches each append a line at the end.
- **Decision:** Each entry is a new file `ops/progress/<YYYYMMDDTHHMMSSZ>-<agent>-<T-NNN>.md`. No two writers share a file, so merges never conflict. `ops/PROGRESS.md` keeps the entries written before this decision and explains the format. `ops/TASKS.md` and `ops/DECISIONS.md` are edited only by the Supervisor in the main checkout.

## D-010: BCHAM retailer approval gate (accepted)

- **Facts:** `bcham/catalog.py` `approved()` requires `status == "approved"`, a non-empty `approval_ref` and `hosts`; `ingest()` refuses unapproved retailers and `export()` drops them.
- **Decision:** A retailer is set to `approved` only after the owner confirms a licence, feed agreement or written permission covering display, storage, refresh and images, recorded here as a new D-entry that names the retailer, the scope, the allowed hosts and the opaque `approval_ref`. The agreement itself is stored outside the repository (D-011).

## D-011: No confidential commercial information in the repository

- **Decision:** No agreements, negotiated rates, payout details, account or tracking IDs, API keys, tokenised feed URLs, contact details or confidential partner plans in any commit, while the repository is public and after. See PROTOCOL section 9.

## D-012: Separate the private tracker from BCHAM (OPEN, owner)

- **Proposal:** `ops/SEPARATION.md`. Summary: make this repo private; move `bcham/` with its history into its own private repository; deploy BCHAM's built `site/` to its own Cloudflare project with its own secrets; stop the private Worker from building non-production branches; move the agent operating system to the BCHAM repository and keep only a short `CLAUDE.md` here.
- **Needed from owner:** approve, change or reject each step. Every step is an owner action or needs owner approval.

## D-013: Work priorities (accepted)

In order: (1) Mumzworld product feed access; (2) Trolley, Talabat Mart and co-operative society partnerships; (3) catalogue expansion and verified coupons; (4) Instagram growth and monetisation. Tasks on the board follow this order.

## D-014: Auditor branch exception

- **Context:** The owner asked for an independent audit in a fresh session (T-025). A fresh cloud session cannot hand files back except through git.
- **Decision:** An auditor in a fresh session may commit only its report and progress entry, and push them only to its own `claude/audit-T-NNN` branch. It never pushes elsewhere, opens or comments on pull requests, or merges. The Supervisor reviews and merges the branch.

## D-015: BCHAM restricted products

- **Context:** `bcham/catalog.py` already aims to exclude energy drinks, tobacco, nicotine and alcohol, but its filter is narrow (PR #13 review finding 1; T-025 B1).
- **Decision:** BCHAM publishes no energy drinks (Ministerial Decision No. 29/2026), no tobacco or nicotine products (cigarettes, heated tobacco, vapes, shisha molasses) and no alcohol, in listings, coupons or Instagram. T-017 implements this.
- **Caveat:** Only the energy-drink rule is backed by a cited Kuwaiti decision in this repository. The tobacco and alcohol exclusions are a policy choice that the owner may change; their legal status was not researched.
