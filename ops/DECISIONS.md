# Decision register

Decisions that bind every agent. The Supervisor records them; only the owner accepts decisions marked **owner**. Never edit an accepted decision: supersede it with a new one and link back.

Status: `open` (waiting), `accepted`, `rejected`, `superseded by D-NNN`.

| ID | Date | Decision | Status | Decided by |
|---|---|---|---|---|
| D-001 | 2026-12-20 | Adopt the multi-agent operating model in `ops/PROTOCOL.md` | accepted | owner (request) |
| D-002 | 2026-12-20 | Commercial and public direction vs the current private, non-commercial basis | **open** | owner |
| D-003 | 2026-12-20 | Meaning and scope of "BCHAM" | **open** | owner |
| D-004 | 2026-12-20 | Existing source policy is binding on all agents | accepted | owner (existing README/BENCHMARK) |
| D-005 | 2026-12-20 | Agent work stays out of `docs/` and `docs/data/` | accepted | Supervisor |
| D-006 | 2026-12-20 | Repository visibility: GitHub reports the repo as public | **open** | owner |

---

## D-001: Adopt the multi-agent operating model

- **Context:** The owner asked for five project agents (Data Engineer, Partnership Manager, Web Developer, Marketing Manager, Quality Auditor) under a Project Supervisor, with a shared task board, progress log, decision register, file ownership and handoffs.
- **Decision:** Agents live in `.claude/agents/`. The board, log, register and protocol live in `ops/`, which the Cloudflare deploy does not serve (`wrangler.jsonc` serves only `./docs`). Work happens on branches and reaches `main` only through reviewed pull requests.
- **Consequences:** No change to the website, data pipeline or workflows.

## D-002: Commercial and public direction (OPEN, owner)

- **Context:** The roles include affiliate programmes, partnerships, SEO and Instagram growth. The project today is built on a private, non-commercial basis:
  - README line 3: "A private, personal deal tracker for Kuwait"; the dashboard sits behind a password login.
  - `radar/sources.py` line 16: the user agent declares "personal non-commercial price tracker".
  - Akelny's terms forbid scraping "for commercial purposes without our written consent" (BENCHMARK.md line 138; `radar/sources.py` lines 407-408 rely on non-commercial use). Sweet Store and Eureka were excluded for similar clauses.
  - Ministerial Decision No. 29/2026, Art. 4 (README lines 45-62) bans advertising or promoting energy drinks on any electronic or social platform. The README says not to make the dashboard public or post energy-drink deals.
- **Why it matters:** Going public or earning affiliate revenue would change the legal basis for several sources, could require removing or re-licensing them, and changes the honest user-agent string.
- **Options for the owner:**
  1. Stay private. Partnership and Marketing work stays research only.
  2. Separate public brand. A new public site with only sources whose terms allow commercial use, or with written permission; the private tracker stays as is.
  3. Convert this site to public. Needs a source-by-source terms review, energy-drink removal from public views and a new user agent, before any launch.
- **Until accepted:** no public launch, no affiliate links in the site, no outreach to retailers, no posts. Partnership and Marketing tasks produce research and drafts in `ops/` only. Data Engineer adds no source whose terms forbid commercial use without flagging it against this decision.

## D-003: Meaning and scope of "BCHAM" (OPEN, owner)

- **Context:** The owner named the operating system for "BCHAM". The name does not appear anywhere in the repository.
- **Needed from owner:** Is BCHAM the public brand for this tracker, a separate business, or something else? Official name spelling (English and Arabic), and which Instagram or other handles, if any, exist.
- **Until accepted:** "BCHAM" is used only as the name of this agent operating system. No agent registers handles, domains or accounts.

## D-004: Existing source policy is binding

- **Decision:** Every source must allow access in robots.txt and its terms, be fetched by the honest user agent through `http_get()` in `radar/sources.py`, honour Crawl-delay and visit windows, and be recorded in README and BENCHMARK.md with evidence. Blocked sources stay blocked.
- **Rejected tools stay rejected:** Camoufox, playwright-stealth, patchright, fake-useragent, curl_cffi impersonation, residential proxies and Apify retail actors (BENCHMARK.md sections 1 and Round 2).
- **Consequence:** The Apify connector in this environment is not used for retailer data.

## D-005: Agent work stays out of `docs/` and `docs/data/`

- **Context:** `docs/` is the deployed asset directory. `docs/data/` is rewritten and committed to `main` by the scheduled bot every 4 hours (`.github/workflows/watch.yml`) and daily (`daily.yml`).
- **Decision:** Operating files go in `ops/`. Only the Web Developer edits `docs/` (never `docs/data/`). No branch commits `docs/data/`, which also keeps rebases on `main` conflict-free.

## D-006: Repository visibility (OPEN, owner)

- **Context:** On 2026-12-20 GitHub reported `realityunwritten6-maker/q8-deal-radar` as **public**. The README setup (line 123) says to create a **private** repository. In a public repo, `docs/data/` (all prices and history), `config/watchlist.json` and `config/manual_prices.json` (the owner's own entries) are readable by anyone, whatever the dashboard login protects.
- **Needed from owner:** Confirm whether public visibility is intended. Changing it is an owner-only action in GitHub settings. Note: README line 120 says the free Actions minutes estimate assumes a private repo.
- **Until accepted:** Agents treat everything committed as public. No agent adds personal data to the repo.
