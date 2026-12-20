# Audit T-025: PR #28 operating system and the Supervisor's PR #13 review

- Auditor: quality-auditor, fresh cloud session, 2026-12-20 (UTC). I did not write any of the audited work.
- Commits audited: PR #28 `24b683c` (branch `claude/agent-operating-system`, base `origin/main` `8cbdaea`); PR #13 `726853d` (`origin/bcham-commercial`, merge base `3490ad4`).
- Verdict, part A (PR #28): **PASS WITH NOTES**. The PR does what it says, stays in its file scope, tests pass, agent files parse and every current path has exactly one owner. The protocol has workflow gaps (A1-A4 below) that will cause wrong commits or duplicate work once BCHAM tasks start. Fix them before handing out T-011, T-018 or T-020.
- Verdict, part B (the PR #13 review): **PASS WITH NOTES**. All 10 findings reproduce. Finding 3 overstates its impact and finding 9 cites the wrong evidence. The review missed four issues, two of them major (B1, B2). PR #13 itself is not mergeable on quality grounds: its tests fail and its restricted-product filter is weak. That is a separate verdict from this audit of the review.

## Commands run and results

| Check | Command | Result |
|---|---|---|
| PR #28 scope | `git diff --name-status origin/main 24b683c` | 13 files, all `A` (added): `CLAUDE.md`, 5 × `.claude/agents/*.md`, 7 under `ops/`. Nothing else. |
| Tracker Python tests | `python3 -m unittest discover -s tests -t .` | `Ran 44 tests in 0.122s` / `OK` |
| Tracker Node tests | `npm test` | `# tests 22` `# pass 22` `# fail 0` |
| Agent frontmatter | PyYAML 6.0.3 `yaml.safe_load` on each frontmatter block | All 5 parse. Keys are exactly `name`, `description`, `tools`. `name` matches the file name in all 5. Tools: data-engineer `Read, Grep, Glob, Edit, Write, Bash, WebFetch, WebSearch, Skill`; marketing-manager and partnership-manager `Read, Grep, Glob, Write, Edit, WebFetch, WebSearch, Skill`; quality-auditor `Read, Grep, Glob, Bash, Write, WebFetch, Skill`; web-developer `Read, Grep, Glob, Edit, Write, Bash, WebFetch, Skill`. No `mcp__` connector tools in any list. |
| Ownership coverage | Script that matches every path on `git ls-tree -r` against the PROTOCOL section 2 tables (`*` does not cross `/`, `/**` is a prefix) | `origin/main`: 65 files. `24b683c`: 78 files. `origin/bcham-commercial` `bcham/`: 9 files. Each file has exactly one owner role; none has zero or two. |
| Confidential data | `git diff origin/main...24b683c \| grep -niE "token\|secret\|password\|api[_-]?key\|bearer\|campaign\|account\|@…\|[0-9]{6,}\|AGR-\|utm_\|phone\|\+965"`; I read every hit | No credential, account ID, campaign or tracking number, contact name, email or phone. Hits are rule text, `@bcham.kw`, the opaque example `AGR-2026-004` and the public coupon code `MALBACK`. |
| D-009 merge test | Throwaway branches from `24b683c` (details under A2) | Distinct entry files merge cleanly. Same file name: add/add conflict. Appends to a shared file: conflict. Branches deleted and never pushed. |
| BCHAM tests | `cd bcham && python3 -m unittest test_catalog` (on an extracted copy of `726853d`) | `Ran 5 tests` `FAILED (errors=1)`, `KeyError: 'name'` at `catalog.py` line 93 in `test_ingest` |
| Restricted-product probe | `catalog.parse()` with 31 cases (results under B1) | 3 of 3 review cases are accepted, plus 21 more restricted products. |
| Check runs | `gh api repos/realityunwritten6-maker/q8-deal-radar/commits/<sha>/check-runs` | `Workers Builds: q8-deal-radar`: `726853d` failure, `bbbb6ac` failure, `325d090` failure, `24b683c` failure, `8cbdaea` (main) success |
| PR metadata (read-only) | `gh api …/pulls/13`, `…/pulls/28`, `gh api repos/…` | PR #13: open, draft, `mergeable: true`, `mergeable_state: unstable`, 12 commits, 9 files, +610. Its body says "tests added but not executed". PR #28: open, head `24b683c`, 13 files. Repository: `private: false`, `visibility: public`. |
| Base and merge | `git merge-base`, `git log`, `git merge-tree --write-tree origin/main origin/bcham-commercial` | Base `3490ad4` (2026-12-15). All 40 `main` commits since then are by `q8-deal-radar-bot` and touch only `docs/data/`. The merge is clean. |
| Preview smoke test | `python3 catalog.py export --db /tmp/bcham.sqlite --out site/catalog.json`, then `python3 -m http.server 8080 --directory site`; pre-installed Playwright Chromium, iPhone 13 profile (390×664 CSS px), Asia/Kuwait | Details under "Preview". No console errors with the catalogue present. The 404 case reproduces finding 5. Server stopped; `site/catalog.json` and `/tmp/bcham.sqlite` deleted. |

## Part A: PR #28 findings (most severe first)

**A1. Major: BCHAM worktree agents have no safe place to write their required progress entry.**
- Evidence: `ops/PROTOCOL.md:81` says `bcham-commercial` has no `ops/`, and that agents "write only inside their own worktree". `ops/PROTOCOL.md:153` and every agent file's "Finish" section require a new `ops/progress/…` file. `ops/PROTOCOL.md:113` and `quality-auditor.md` require that nothing outside the task's file list changes. No task's **Files** column lists a progress file.
- Impact: For T-015 to T-019, the agent must break one of these rules. It writes `ops/` into a branch based on `bcham-commercial`, which adds operating files to the BCHAM PR and fails the auditor's scope check. Or it writes outside its worktree. D-009's "merges never conflict" claim only holds when all entries return to one base branch.
- Fix direction: say where progress for BCHAM tasks goes, for example returned in the handoff and written by the Supervisor in the main checkout.

**A2. Major: the planned feed adapters are git-ignored.**
- Evidence: `bcham/.gitignore:2` on `726853d` is `feeds/`. Running `git check-ignore -v bcham/feeds/mumzworld.py` prints `bcham/.gitignore:2:feeds/`. `ops/PROTOCOL.md:56` assigns "any future `bcham/feeds/*.py` adapter" to the Data Engineer, and `ops/TASKS.md:13` (T-011) claims `bcham/feeds/mumzworld.py`.
- Impact: The T-011 adapter is silently left out of commits. The obvious workaround, `git add -f` or loosening the ignore rule, could also commit licensed raw feed files, which the ignore exists to keep out (D-011).
- Fix direction: move adapters to a path that is not ignored (for example `bcham/adapters/`), or ignore only feed data patterns.

**A3. Major: task dependencies and claims are wrong in four places (`ops/TASKS.md`).**
- T-020 (line 21, acceptance line 86) is `ready` and listed as parallel-safe (line 34). Its acceptance needs "feed availability (from T-004)" and rankings for Trolley, Talabat Mart and the co-ops (T-012 to T-014). **Depends on** says `none`. Running them in parallel would duplicate the T-004 research or produce a ranking with guessed inputs.
- T-018 (line 19, acceptance line 80) is `ready` with `none`. Its acceptance needs the owner's DCM "My Coupons" list, an owner dependency that is not recorded. Its 2026-12-25 deadline makes this urgent.
- T-010, T-012, T-013 and T-014 (lines 11-15, acceptance lines 47 and 56) each require a draft in `ops/partnerships/drafts/`. Their **Files** columns list only the brief, so writing the draft breaks PROTOCOL section 4.3 (`ops/PROTOCOL.md:87`). No file name is given, so four PM tasks running in parallel (line 34) can pick the same draft name.
- T-015 (line 16, acceptance line 69) has `none`, but its co-op entries depend on T-014. The task text allows a placeholder, so this is acceptable. It does mean a second claim on `bcham/retailers.json` will be needed later.
- No task is `ready` with a dependency that is not `done`. T-011, T-017, T-023 and T-024 are correctly `blocked`. Among the tasks marked parallel-safe, no code tasks share files: T-015 `retailers.json`, T-016 `catalog.py`/`test_catalog.py`, T-018 `coupons.js`, T-019 `app.js`/`_headers`.

**A4. Minor: D-009 removes merge conflicts only under conditions it does not state, and its time ordering is not reliable.**
- The experiment: from `24b683c` I created `tmp-t025-a`, which adds `ops/progress/20261220T143000Z-data-engineer-T-016.md`, and `tmp-t025-b`, which adds `…T143100Z-web-developer-T-019.md`. Merging both into `tmp-t025-c` succeeded with no conflict. Three entries are present.
- Two branches that each add `…20261220T150000Z-data-engineer-T-016.md` with different content give `CONFLICT (add/add)`. This happens when a task is retried or two agents run in the same second.
- Two branches that each append a line to `ops/TASKS.md` conflict. This is expected; PROTOCOL keeps that file Supervisor-only.
- All seven throwaway branches were deleted locally. None was pushed; `git ls-remote` shows no `tmp` heads.
- Ordering: agents write the time themselves. `ops/progress/20261220T120000Z-supervisor-T-025.md` was committed at 10:34:47 UTC in `24b683c`, so its name is 85 minutes in the future. `ops/PROGRESS.md` holds a "10:45 UTC" entry but was added in `325d090` at 10:16:04 UTC. "File names sort by time" (`ops/PROTOCOL.md:149`) therefore does not hold. This audit's entry, which really was written later, sorts before the Supervisor's entry.
- Fix direction: take the timestamp from `date -u` and add a short random suffix.

**A5. Minor: contradictions between documents.**
- Who commits: `CLAUDE.md:29` and `ops/PROTOCOL.md:33` say only the Supervisor commits and pushes. T-025 (`ops/TASKS.md:113`) and this audit's brief have the auditor push a branch. The exception is not recorded in `ops/DECISIONS.md`.
- Recording approvals: `ops/PROTOCOL.md:174` requires every owner approval to be "recorded in `ops/DECISIONS.md`". `CLAUDE.md:35` does not require that. `ops/PROTOCOL.md:216` requires approval per Metricool post, which would mean one public decision entry per post.
- Merging: `ops/PROTOCOL.md:80` and `CLAUDE.md:27` say "the Supervisor merges finished worktree branches". `ops/PROTOCOL.md:179` requires owner approval to merge into `main` or `bcham-commercial`. The texts don't say which branch worktree merges target.
- Branch names: `ops/PROTOCOL.md:79` prescribes `claude/<product>-T-NNN-<slug>`. The PR #28 branch (`claude/agent-operating-system`) and this audit's branch (`claude/audit-T-025`) do not follow it.
- File lists: `data-engineer.md:27` omits `tests/__init__.py`, which PROTOCOL line 43 assigns to the Data Engineer.

**A6. Minor: no auditor exists for Quality Auditor tasks.**
- `CLAUDE.md:28` says every task goes to `quality-auditor` before `done`, and that the auditor never audits its own work. T-007 and T-025 are owned by QA. Under the written rules, neither can reach `done`.

**A7. Minor: future paths have no owner.**
- Every current path is covered. New files would have no owner, so two agents could both treat them as theirs. Examples:
  - `tests/test_*.py` other than `test_radar.py`
  - `config/*.json` other than the five named files
  - `docs/` files outside the listed patterns (`docs/robots.txt`, `docs/*.json`, `docs/*.png`, `docs/_redirects`)
  - `.github/` files outside `workflows/` (`CODEOWNERS`, `dependabot.yml`)
  - `ops/research/` files not named by a task ID
  - `bcham/site/_headers` (T-019); "future site assets" probably covers it, but the wording is loose
  - `bcham/site/catalog.json` (generated)

**A8. Note: hard limits are enforced by instruction, not by tooling.**
- The session environment injects credentials for `api.apify.com` and `huggingface.co` through the proxy. Any agent with `Bash` (Data Engineer, Web Developer, Quality Auditor) could reach Apify, which has paid credits and scraping actors, without a connector tool. PROTOCOL section 10 says "Nobody" uses Apify. I did not call either host.
- `WebFetch` on an affiliate or tracking link would register a click. No rule forbids fetching affiliate links.

No confidential data was found in PR #28 (D-011). D-006 (`ops/DECISIONS.md:55`) mentions the campaign reference in `bcham/README.md` without repeating it, which is correct.

## Part B: verification of `ops/reviews/PR-13-bcham-commercial.md`

| # | Review claim | Result | Evidence |
|---|---|---|---|
| 1 | Energy-drink filter checks title only; three probe rows accepted (`catalog.py:39-40`) | **Reproduced, and wider than stated** | `restricted()` is at lines 39-40. It is called only with `title+" "+ar` at line 52; `brand` and `model` are never checked. All three review cases are accepted. Also accepted: `Red-Bull`, `energy-drink` (hyphenated), Rockstar, Sting, XL, Code Red, Bison, Burn, `model="Red Bull"`, Arabic `مونستر`, `باور هورس`, and singular `مشروب الطاقة` (the regex only matches the plural `مشروبات الطاقة` or the indefinite `مشروب طاقة`). |
| 2 | Test suite fails, 4 pass, 1 error, `KeyError: 'name'` (`test_catalog.py:7`, `catalog.py:93`) | **Reproduced** | `Ran 5 tests`, `FAILED (errors=1)`, traceback at `catalog.py` line 93. The fixture at `test_catalog.py:7` has no `name`. PR body: "tests added but not executed". |
| 3 | Private Worker's Workers Builds builds PR branches; listed check results; a successful branch build would upload a version "built from BCHAM code" | **Check runs reproduced; impact overstated** | Conclusions match exactly. PR #28's own head `24b683c` also failed (10:35:19Z), after the review was written. `wrangler.jsonc` is identical on both branches and serves `./docs` with `"preview_urls": false`. A successful build would therefore be the tracker as of `3490ad4`, including that day's `docs/data`; `bcham/` is outside the assets directory and would not be served. With preview URLs off, the uploaded version would not be reachable unless promoted. The real risk is a future branch that edits `wrangler.jsonc` or `worker/` and is built with the private Worker's bindings. The cause of the failures is not visible without Cloudflare logs. |
| 4 | 7 of 8 coupons have `reviewBy` 2026-12-25; `MALBACK` runs to 2027-01-17; Kuwait cap unknown | **Reproduced** | `coupons.js` lines 18, 33, 48, 63, 78, 93, 108, 123. The `MALBACK` terms (line 12) quote AED/SAR caps and say "confirm Kuwait equivalent at checkout". With the browser clock set to 2026-12-26, only `MALBACK` is shown. Policy check: `checked` 2026-12-18 + 7 days = 2026-12-25 for retailer codes; + 30 days = 2027-01-17 for the affiliate code. Compliant. |
| 5 | Missing `catalog.json` shows "Could not load prices" (`app.js:19`) | **Reproduced** | With `site/catalog.json` removed, `#status` reads "تعذر تحميل الأسعار. حاول مرة ثانية." The fetch is on line 19 of the 19-line file. This also produces a console error, `Failed to load resource: … 404`, so the default "no console errors" acceptance fails whenever the deploy build skips `export`. |
| 6 | Ingest accepts observations up to 30 days old; export only up to 2 days (`catalog.py:55`, `:78`) | **Reproduced** | Line 55 `(today-checked).days>30`; line 78 `cutoff=today-2 days`. |
| 7 | An offer missing from a later full feed stays published up to 2 days; README lists full-snapshot deletion | **Reproduced** | `ingest()` only upserts (line 72) and never deletes. `bcham/README.md` "Before production" says "add full-snapshot deletion". |
| 8 | No Trolley, Talabat Mart or co-op registry entries | **Reproduced** | 35 entries: 31 `pending`, 4 `restricted` (`eureka`, `grand`, `akelny`, `balek`), 0 `approved`. None of `trolley`, `talabat`, `talabat_mart` or `coops` exists, and no entry matches `talabat\|trolley\|co-?op\|جمعي`. All 35 have `name`, empty `approval_ref` and empty `hosts`. |
| 9 | No security headers or CSP; required per README "Before production" | **Gap reproduced; cited evidence wrong** | `bcham/site/` has no `_headers`, and `index.html` has no CSP meta. The README "Before production" list does **not** mention headers or CSP; it covers feed refresh, deletion, images, sharding, performance and accessibility tests, alerts, and a separate project. The requirement exists only in this review and T-019. |
| 10 | Branch base `3490ad4`; `main` moved with bot commits only; no conflict | **Reproduced** | `git merge-base` = `3490ad4` (2026-12-15 10:22 UTC). All 40 commits since are by `q8-deal-radar-bot` and touch only `docs/data/`. `git merge-tree --write-tree` is clean. |

Other review claims checked:
- 12 commits, 2026-12-15 to 2026-12-18: confirmed.
- 9 files, 610 lines: confirmed.
- PR is draft and mergeable: confirmed (`mergeable: true`, state `unstable` because of the failing check).
- No private-tracker file changed: confirmed.
- Approval-gated ingestion: confirmed. `ingest` raises for an unapproved retailer, and `export` drops it.
- `rel="sponsored"` on the affiliate link: confirmed (`"sponsored noopener noreferrer"`).
- textContent-only rendering: confirmed. No `innerHTML` in `app.js` or `coupons.js`.
- No external requests: confirmed. The only request host is `127.0.0.1:8080`.
- "Energy-drink **and tobacco** exclusion" is inaccurate (see B1).

### Issues the review missed (most severe first)

**B1. Major (legal/policy): the tobacco, nicotine and alcohol exclusion is nominal, and the filter also over-blocks.**
- The regex at `catalog.py:40` matches only the words `nicotine`, `tobacco`, `كحول` and `نيكوتين`. `parse()` accepts all of these:
  - Marlboro cigarettes
  - Vape pod 20mg
  - HEETS Amber
  - Al Fakher shisha molasses
  - Arabic `سجائر` (cigarettes) and `معسل` (shisha tobacco)
  - Beer 330ml
- It rejects non-restricted products: "Red Bull Racing cap" and "Tom Ford Tobacco Vanille" (a perfume). "Monster High doll" is accepted.
- The auditor brief (`quality-auditor.md`) names tobacco, nicotine and alcohol as restricted. T-017 covers only energy drinks, so it needs widening or a sibling task.

**B2. Major (design): one restricted or malformed row rejects the whole feed.**
- `ingest()` re-raises every `parse()` error inside one transaction (`catalog.py:66-69`). Probe: a 2-row feed with Milk and "Red Bull 250ml" raised `line 3: invalid or excluded product` and stored 0 offers.
- Grocery feeds from co-ops, Talabat Mart or Trolley (D-013 priority 2) will carry energy drinks. With the current design, no such feed can ever be ingested. Implementers will then be tempted to weaken the filter or pre-filter outside tested code. Combined with B1's false positives, one perfume row also blocks a beauty feed.
- T-017 should decide on "skip and count excluded rows" versus "abort", and test it.

**B3. Major (confidentiality, D-011 / PROTOCOL section 9): an affiliate campaign number is committed in the public repository.**
- `bcham/README.md:15` on `726853d` contains the DCMnetwork campaign number. I have not copied it here.
- D-006 mentions this obliquely, but the review raises no finding and the board has no task to remove it.
- Because the repository is public, removing it from the tip does not remove it from history. Rewriting history is an owner decision (`ops/SEPARATION.md` step 2).

**B4. Major (process): the feed-adapter path is git-ignored.** This is the same issue as A2. It belongs to `bcham/.gitignore:2`, which the review did not cover.

**B5. Minor: weak coupon sources (not fetched; flag for T-018).**
- Namshi `FIRST` cites a terms article whose URL slug is dated `18-7-2024` (`coupons.js:89`).
- Sun & Sand Sports `GIFT25` cites a single product page (`coupons.js:119`).
- Neither is a stable listing of current codes. I did not fetch any retailer or coupon page, per the brief.

**B6. Minor: smaller code issues.**
- `was` is not checked against `price`: `was="0.100"` with price `0.650` is accepted (`catalog.py:60`). The site does not render `was` yet, so this is latent.
- `write_json` leaves its temporary file behind if `json.dump` raises (`catalog.py:96-98`).
- `test_restricted` (`test_catalog.py:16-18`) covers only titles.
- The coupon status line appends the count after the sentence ("…confirm discounts at checkout. 8"; `app.js` line 13 of the original file, the `view==="coupons"` branch).

### Preview smoke test (Chromium, iPhone 13 profile, deviceScaleFactor 1, Asia/Kuwait, 2026-12-20)

- Arabic: `lang="ar" dir="rtl"`. The All, Price drops, Saved and Shopping list views show the pending message "الكتالوج قيد التجهيز…". The Coupons view lists 8 cards and hides the filters. Searching `ممزورلد` gives 1 card, whose link has `rel="sponsored noopener noreferrer"` and `target="_blank"`.
- English: `lang="en" dir="ltr"`. Coupons shows 8. Searching `namshi` gives 1. The All view shows "Catalogue setup in progress. No prices have been published yet."
- Horizontal overflow: 0 px in every view. Console errors and warnings: none. Requests: only `127.0.0.1:8080`.
- Copy buttons are `type="button"` and have an `aria-label`. The category bar stays visible in the Coupons view and filters coupons by category.
- Without `catalog.json`: see finding 5 above.

## Acceptance criteria (T-025, `ops/TASKS.md:114` and the brief)

| Criterion | Status | Evidence |
|---|---|---|
| PR #28 diff limited to `CLAUDE.md`, `.claude/agents/*`, `ops/**` | met | 13 added files, all in scope |
| Private tracker tests pass | met | 44 Python OK; Node 22/22 |
| Agent files parse with name, description, tools; name matches file | met | PyYAML results above |
| Ownership covers every path on both branches, exactly one owner each | met for current paths | 65 + 78 + 9 files; future-path gaps in A7 |
| Contradictions, dependency mistakes, confidential data checked | met | A1, A3, A5, A6; no confidential data in PR #28 |
| D-009 assessed with a real merge, throwaway branches deleted, not pushed | met | A4 |
| Protocol gaps listed | met | A1-A8 |
| Every PR #13 review finding reproduced or refuted with evidence | met | Table above: 10 of 10 reproduced; #3 and #9 with corrections |
| Independent review of `bcham/` | met | B1-B6 |
| Preview smoke test, Arabic and English, phone viewport, Coupons, console | met | Above; `site/catalog.json` not left behind |
| No confidential data in this report | met | Campaign number, IDs and contacts not reproduced |

## Not checked, and why

- Retailer and coupon pages, including whether codes are still listed: the brief forbids fetching them in this audit. That work is T-018.
- Cloudflare build logs and the cause of the `Workers Builds` failures: owner dashboard only. I also could not confirm whether non-production builds upload Worker versions.
- Whether a successful non-production build would be reachable: inferred from `"preview_urls": false`, not tested.
- Whether Agent-tool `isolation: "worktree"` branches from the current HEAD rather than from `main` or `bcham-commercial` as `CLAUDE.md:26` expects. This was not tested and is worth one dry run.
- Accessibility (WCAG contrast, screen reader) and performance of the preview beyond the smoke test.
- Legal classification of products under Kuwaiti law beyond the energy-drink decision the repository cites. B1 uses the restricted list in `quality-auditor.md`.
- Tablet and desktop viewports.
