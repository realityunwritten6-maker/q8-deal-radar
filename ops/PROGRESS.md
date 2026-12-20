# Progress log

Since D-009 the log is **one file per entry** in `ops/progress/`, so parallel worktree branches never conflict:

```
ops/progress/<YYYYMMDDTHHMMSSZ>-<agent>-<T-NNN>.md
```

Read it in order with `cat ops/progress/*.md`. Never edit or delete an entry; correct it with a new one. Format: `ops/PROTOCOL.md` section 6.

## Entries written before D-009

2026-12-20 10:30 UTC | supervisor | setup | done | Read-only assessment of `main` at 8cbdaea. Baseline: 44 Python tests and 22 Node tests pass. `docs/` is the deployed asset directory; the bot commits `docs/data/` every 4 hours. No existing `.claude/` or `CLAUDE.md`.
2026-12-20 10:30 UTC | supervisor | setup | done | Findings raised as owner decisions: D-002 (private non-commercial basis vs affiliate and marketing roles), D-003 ("BCHAM" not found in the repo), D-006 (GitHub reports the repo as public; README says private).
2026-12-20 10:45 UTC | supervisor | setup | review | Added `CLAUDE.md`, five agents in `.claude/agents/`, and `ops/` protocol, task board, progress log and decision register on branch `claude/agent-operating-system`. No website, data, config or workflow file changed. T-008 opened for audit.
