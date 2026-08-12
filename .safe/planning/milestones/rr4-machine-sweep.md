---
id: rr4
slug: machine-sweep
depends_on:
  - rr3
owns:
  - docs/audits/**
done_when: a committed audit report under docs/audits/ enumerates every repo and worktree root scanned on this machine showing zero live unmigrated `.ledger/` (each migrated repo carrying a one-paragraph `.ledger.bak/MIGRATED.md` breadcrumb), `readlink` on every `~/.claude/skills/threadmill*` entry resolves to the canonical checkout with `traktor*` entries as symlinks onto them, and `git worktree list` for this repo shows the shared write-worktree registered under git-dir `_safe` (re-registered from `_ledger`) with a safe-write round-trip succeeding through it.
cites:
  - "confer:2026-08-06-2324-area-r-rebrand-approach — R4 machine sweep"
  - "decision:1502-machine-wide-ledger-migration-no-coordination"
  - "decision:1203-ledger-purge-ledger-bak-stays"
---
## Scope
Machine-wide execution wave (off-repo actions, report is the repo artifact): migrate every live `.ledger/` on this machine to `.safe` per decision 1502 — no liveness coordination with foreign agents; stragglers adapt or continuators finish — leaving a one-paragraph `MIGRATED.md` breadcrumb inside each created `.ledger.bak/` so a returning agent isn't gaslit. Relink the `~/.claude/skills` farm per rr3's contract (threadmill canonical, traktor symlinks kept until rr5). Re-register this repo's shared write-worktree so its git-dir is `_safe` (worktree remove + add; content disposable — it resets to remote/base). Extends rd2b's completed sweep with the 1502 posture.

## Out of scope
- Rewriting content of migrated records (verbatim moves only).
- Deleting any `.ledger.bak/` (decision 1203).
- Editing foreign repos' source — only their `.ledger`→`.safe`/`.ledger.bak` record dirs + breadcrumb.
- Farm traktor-symlink REMOVAL (rr5).

## Expected coordination
Sequential after rr3 (consumes its farm contract). The Peasant states every repo touched in the report; one sanctioned off-repo action class, mirroring rd2b's model.
