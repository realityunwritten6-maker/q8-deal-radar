# Task board

Managed by the Project Supervisor. Rules: `ops/PROTOCOL.md` sections 3-5. One row per task; details below the table.

Owners: SUP Supervisor · DE Data Engineer · PM Partnership Manager · WD Web Developer · MM Marketing Manager · QA Quality Auditor.

| ID | Title | Owner | Status | Depends on | Files |
|---|---|---|---|---|---|
| T-001 | Owner decisions D-002, D-003, D-006 | SUP | blocked | owner | `ops/DECISIONS.md` |
| T-002 | Re-check terms for Max and Jarir | DE | ready | none | `ops/research/T-002.md` (report only) |
| T-003 | Source health baseline from latest run | DE | ready | none | `ops/research/T-003.md` (report only) |
| T-004 | Affiliate programme inventory for tracked retailers | PM | ready | none | `ops/partnerships/affiliate-inventory.md` |
| T-005 | Dashboard performance baseline | WD | ready | none | `ops/research/T-005-performance.md` (report only) |
| T-006 | Content and SEO strategy draft | MM | blocked | D-002, D-003 | `ops/marketing/strategy.md` |
| T-007 | Data and coupon integrity audit | QA | ready | none | `ops/audits/T-007-data.md` |
| T-008 | Verify the agent operating system PR | QA | review | none | `ops/audits/T-008-ops-pr.md` |

T-002 to T-005 and T-007 touch disjoint files and may run in parallel.

---

### T-001: Owner decisions D-002, D-003, D-006
- **Owner:** Supervisor. **Depends on:** the owner.
- **Acceptance:** each decision marked accepted or rejected in `ops/DECISIONS.md` with the owner's choice; dependent tasks re-evaluated.

### T-002: Re-check terms for Max and Jarir
- **Owner:** Data Engineer. **Depends on:** none.
- **Why:** README line 32 lists both as "terms not readable yet".
- **Acceptance:**
  - robots.txt and terms of use for each fetched with the project user agent; the relevant clauses quoted with URL and date.
  - Classification for each: allowed / contract / bot wall / robots / unreachable, matching the BENCHMARK.md categories.
  - Whether the terms also allow commercial use is stated separately (input to D-002).
  - No adapter code and no change to `config/` in this task. If allowed, propose a follow-up task.

### T-003: Source health baseline from latest run
- **Owner:** Data Engineer. **Depends on:** none.
- **Acceptance:**
  - Per source from `docs/data/latest.json`: status, item count, last success date, compared with the README table counts.
  - Sources whose count fell by more than 30% or that errored are listed with the error text.
  - Report only; any fix becomes its own task.

### T-004: Affiliate programme inventory for tracked retailers
- **Owner:** Partnership Manager. **Depends on:** none (research only; acting on it depends on D-002).
- **Acceptance:**
  - For each retailer in `config/retailers.json`: whether a public affiliate or partner programme exists, network (if any), commission terms as published, Kuwait eligibility, and restrictions relevant to D-002 (for example, bans on price-comparison or coupon sites).
  - Every row has a source link and check date; unknowns marked unknown.
  - No sign-ups, applications, emails or form submissions.

### T-005: Dashboard performance baseline
- **Owner:** Web Developer. **Depends on:** none.
- **Acceptance:**
  - Local build (`node scripts/build.mjs && python3 -m http.server -d docs 8000`) measured with the pre-installed Playwright/Chromium on a mid-range mobile profile: load time, transfer size, catalog.json size, long tasks, search latency for 3 queries (one Arabic).
  - Top 3 bottlenecks with evidence. No code change in this task.

### T-006: Content and SEO strategy draft
- **Owner:** Marketing Manager. **Depends on:** D-002, D-003.
- **Acceptance:** audience, positioning, content pillars, Instagram format plan and a 4-week calendar, all as drafts in `ops/marketing/`; no energy-drink content; nothing published or scheduled.

### T-007: Data and coupon integrity audit
- **Owner:** Quality Auditor. **Depends on:** none.
- **Acceptance:**
  - Sample 30 catalogue items across sources: price, was-price and URL match `docs/data/catalog.json` fields; verdicts consistent with the rules in README "How genuine is decided".
  - Every coupon in `docs/data/coupons_found.json` and `config/coupons.json` checked for source, expiry and whether the source page still shows it (fetched only through robots-allowed pages, honest user agent).
  - Findings ranked, each with evidence; no fixes.

### T-008: Verify the agent operating system PR
- **Owner:** Quality Auditor. **Depends on:** none.
- **Acceptance:** branch changes only `CLAUDE.md`, `.claude/agents/*` and `ops/*`; both test suites pass; no file under `docs/`, `config/`, `radar/`, `worker/`, `functions/`, `lib/`, `scripts/` or `.github/` changed; agent files parse (YAML frontmatter with `name`, `description`, `tools`); ownership table covers every top-level path.
