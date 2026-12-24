# Proposal: separate the private tracker from the BCHAM business (D-012)

Status: **proposal, waiting for the owner**. Nothing here has been done. Every step is either an owner-only action or needs owner approval (PROTOCOL section 8).

## Why

Today one public repository holds two things with opposite needs:

| | Q8 Deal Radar | BCHAM بجم |
|---|---|---|
| Audience | The owner alone | The public, Instagram @bcham.kw |
| Data rights | Personal, non-commercial use of public pages | Licensed feeds, permission, affiliate material |
| Sensitive content | Watchlist, in-store prices, receipt entries, price history | Partner agreements, commission terms, account IDs |
| Deploy | Login-gated Cloudflare Worker from `main` | Not deployed; must be public |

Risks today:

1. **Personal data is public.** The repository is public (GitHub API, 2026-12-20), so `config/watchlist.json`, `config/manual_prices.json`, `config/interests.json` and `docs/data/` are readable by anyone, with full history. The dashboard login protects none of it.
2. **Commercial plans are public.** `bcham-commercial` and PR #13 expose BCHAM's partner pipeline and affiliate network reference.
3. **Shared build pipeline.** Cloudflare Workers Builds for the private Worker run on every branch, BCHAM branches included (PR #13 review, finding 3). Every push to `main` deploys the private Worker, so merging BCHAM into `main` couples the two deploys.
4. **Rights could blur.** If BCHAM shares a repository with tracker data, a later change could reuse tracker prices commercially, which Akelny's terms and others forbid.

## Target state

```
q8-deal-radar (PRIVATE repo)            bcham (PRIVATE repo, new)
  radar/ docs/ worker/ ...                catalog.py, retailers.json, site/, tests
  login-gated Worker q8-deal-radar        .claude/agents/, ops/  (agent operating system)
  short CLAUDE.md (tracker only)          Cloudflare project "bcham" (public site, separate account
                                          or at least separate project, own secrets)
          no shared code, data, secrets, tokens or deploy pipeline
```

Only BCHAM's built `site/` is public. Feeds, the SQLite database and agreements stay private (`bcham/.gitignore` already excludes feeds and databases).

## Steps, in order

| # | Step | Who | Reversible? | Notes |
|---|---|---|---|---|
| 1 | Make `q8-deal-radar` private | Owner (GitHub, Settings, General, Change visibility) | Yes | Stops new exposure. Cannot recall existing copies. Check Actions minutes (README line 120: about 450-550 of 2,000 a month) |
| 2 | Review what was exposed | Owner, Supervisor helps | n/a | If any receipt-derived or personal entries are sensitive, consider deleting them from history (a rewrite that needs a force-push and breaks clones; owner decision) |
| 3 | Create a new **private** repository for BCHAM | Owner (the Supervisor can prefill the form when asked) | Yes | Suggested name `bcham` |
| 4 | Stop non-production branch builds for the private Worker | Owner (Cloudflare dashboard, Workers, q8-deal-radar, Settings, Builds) | Yes | Production builds from `main` stay on |
| 5 | Move `bcham/` with its history into the new repo | Supervisor, after 3 | Yes (original branch kept) | `git subtree split --prefix=bcham -b bcham-only` on `bcham-commercial`, push `bcham-only` to the new repo's `main`. No tracker files go with it |
| 6 | Move the agent operating system | Supervisor, after 5 | Yes | Copy `.claude/agents/` and `ops/` (minus tracker-only tasks) to the BCHAM repo. Keep `CLAUDE.md` and tracker-only tasks here |
| 7 | Close PR #13 without merging; keep `bcham-commercial` as a read-only archive until the move is verified, then delete it | Owner approves | Branch deletion is reversible only while the commits exist elsewhere | |
| 8 | Create a separate Cloudflare project for BCHAM that deploys only `site/` with its own secrets, CSP and headers | Owner approves, Web Developer prepares | Yes | Builds run `catalog.py export` first (PR #13 review, finding 5). Its own domain is an owner purchase decision |
| 9 | Add a boundary test in the BCHAM repo: fail if any file references `q8-deal-radar`, `docs/data`, `radar/` or tracker config | Data Engineer | Yes | Guards D-007 after the move |
| 10 | Store agreements and approval records privately | Owner, Supervisor via Google Drive when asked | Yes | `approval_ref` stays opaque (D-011) |

Until step 1 is done, agents treat every commit as public (D-011).

## Alternatives considered

- **Keep one repository, make it private, keep BCHAM on a branch.** Fewer moves, but the shared Cloudflare build stays, and BCHAM's deploy remains tied to a repo holding personal data. Acceptable as a short interim (steps 1 and 4 only).
- **Monorepo with two Cloudflare projects watching different paths.** Possible with build watch paths, but a mistaken path filter would publish tracker data. Not recommended.
