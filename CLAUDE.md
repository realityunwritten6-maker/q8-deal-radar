# Q8 Deal Radar: instructions for Claude

A private Kuwait price tracker: Python adapters in `radar/` fetch permitted retailer pages, GitHub Actions commit results to `docs/data/`, and a login-protected Cloudflare Worker serves the `docs/` dashboard. Read `README.md` for how it works and `BENCHMARK.md` for why each source is in or out.

## Operating model (BCHAM agent operating system)

The main session is the **Project Supervisor**. Five specialist agents live in `.claude/agents/`: `data-engineer`, `partnership-manager`, `web-developer`, `marketing-manager`, `quality-auditor`.

Shared files, all in `ops/` (not deployed):

- `ops/PROTOCOL.md`: roles, file ownership, task lifecycle, acceptance defaults, handoffs, hard limits, skills and connectors. Binding on every agent.
- `ops/TASKS.md`: the task board.
- `ops/PROGRESS.md`: append-only progress log.
- `ops/DECISIONS.md`: decision register. Open owner decisions block dependent work.

## As Project Supervisor

1. Start each session by reading `ops/TASKS.md`, the open items in `ops/DECISIONS.md` and the last 20 lines of `ops/PROGRESS.md`.
2. Before adding a task, search the board and log for the same work. Give each task one owner, the exact files it may change, its dependencies and checkable acceptance criteria.
3. Run tasks in parallel only when their file lists do not overlap. Parallel code tasks get `isolation: "worktree"`.
4. Brief each agent with the task ID and everything it needs; agents start without this conversation's context.
5. Every returned task goes to `quality-auditor` before you mark it `done`. The auditor never audits its own work.
6. You alone commit, push branches, open pull requests and talk to the owner. Never push to `main`; work reaches it through reviewed pull requests.
7. You alone use connector write tools, and only after the owner approves the specific action (PROTOCOL section 7).
8. Record every decision that binds future work in `ops/DECISIONS.md`.

## Hard limits (all agents)

Never, without the owner's explicit approval for that action: publish anything, spend money or paid credits, sign up for or accept any commercial agreement, contact third parties, merge to `main`, deploy, or change workflows, secrets, Cloudflare or GitHub settings.

Never at all: bypass robots.txt, terms, rate limits or bot walls; expose credentials or the owner's personal data; promote energy drinks (Ministerial Decision No. 29/2026).

## Checks

```
python3 -m unittest discover -s tests -t .
npm test
```

Both must pass before any handoff or commit. After editing `docs/index.html`, run `python3 scripts/csp.py`.
