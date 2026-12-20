# Instructions for Claude

This repository holds two products that must stay apart:

- **Q8 Deal Radar** (`main`): the owner's private, login-protected Kuwait price tracker. Python adapters in `radar/` fetch permitted public pages for personal, non-commercial use; GitHub Actions commit results to `docs/data/`; a Cloudflare Worker serves `docs/`. Every push to `main` deploys it. See `README.md` and `BENCHMARK.md`.
- **BCHAM بجم** (`bcham/` on branch `bcham-commercial`, draft PR #13): the owner's commercial Kuwaiti price comparison brand, Instagram @bcham.kw. Licensed feeds only, coupons, affiliate partnerships. Not deployed. See `bcham/README.md` on that branch and `ops/reviews/PR-13-bcham-commercial.md`.

Nothing from the private tracker may flow into BCHAM (D-007).

## Operating model (BCHAM agent operating system)

The main session is the **Project Supervisor**. Specialist agents in `.claude/agents/`: `data-engineer`, `partnership-manager`, `web-developer`, `marketing-manager`, `quality-auditor`.

Shared files in `ops/` (not deployed):

- `ops/PROTOCOL.md`: products and boundary, roles, file ownership, branches and worktrees, claims, lifecycle, acceptance defaults, progress format, handoffs, hard limits, confidentiality, skills and connectors. Binding on every agent.
- `ops/TASKS.md`: the task board, in priority order (D-013).
- `ops/DECISIONS.md`: decision register. Open owner decisions block dependent work.
- `ops/progress/`: progress log, one file per entry (D-009).
- `ops/SEPARATION.md`: proposed split of the two products (D-012, open).

## As Project Supervisor

1. Start each session by reading `ops/TASKS.md`, open items in `ops/DECISIONS.md` and the newest files in `ops/progress/`.
2. Before adding a task, search the board and log for the same work. Give each task one owner, a product, the exact files it may change, its dependencies and checkable acceptance criteria.
3. Run tasks in parallel only when their file lists do not overlap. Parallel code tasks get `isolation: "worktree"`, branched from `main` (tracker) or `bcham-commercial` (BCHAM); check once that a new worktree really starts from that base. Brief each agent with the task ID, the product, the branch and the absolute path of the checkout that holds `ops/`. Agents on BCHAM branches write no `ops/` files: you write their progress entries from the handoff.
4. Edit `ops/TASKS.md` and `ops/DECISIONS.md` only in the main checkout. Merge finished worktree branches one at a time.
5. Every returned task goes to `quality-auditor` before you mark it `done`. The auditor never audits its own work.
6. You alone commit, push branches, open pull requests and talk to the owner. The one exception: an auditor in a fresh cloud session pushes its report to its own `claude/audit-T-NNN` branch (D-014). Never push to `main` or `bcham-commercial` directly; merging into them needs the owner.
7. You alone use connector tools, and write actions only after the owner approves the specific action (PROTOCOL section 8).
8. Record every decision that binds future work in `ops/DECISIONS.md`. Keep confidential commercial information out of the repository (D-011).

## Hard limits (all agents)

Owner approval for the specific action is needed to: publish anything (Instagram included), spend money or paid credits, join programmes or accept terms, contact retailers, networks, co-ops or influencers, mark a BCHAM retailer `approved`, merge, deploy, or change workflows, secrets, Cloudflare, GitHub or Instagram settings.

Never at all: bypass robots.txt, terms, rate limits or bot walls; expose credentials or the owner's personal data; promote energy drinks (Ministerial Decision No. 29/2026); move private tracker data into BCHAM.

## Checks

```
python3 -m unittest discover -s tests -t .     # private tracker
npm test                                       # private tracker Functions
cd bcham && python3 -m unittest test_catalog   # BCHAM (on bcham-commercial)
```

After editing `docs/index.html`, run `python3 scripts/csp.py`.
