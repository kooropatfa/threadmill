---
id: rd2b
slug: machine-ledger-sweep
depends_on:
  - rd2a
owns:
  - docs/audits/**
cites:
  - "§5.4 — machine-wide sweep: any live .ledger/ in other repos → migrate / copy to .safe (this dev repo's own committed historical .ledger/ rides along as a machine-resident record; rd2a's out_of_scope routes its disposition here)"
  - "§9.1 — durable capture: the report is written in the same step that produces the result"
  - "decision:1202-ledger-purge-historical-docs-untouched"
  - "decision:1203-ledger-purge-ledger-bak-stays"
done_when: A committed sweep report under docs/audits/ enumerates every repo scanned on this machine and shows zero repos left with a live unmigrated .ledger/ (non-.bak) — including this dev repo, whose committed historical record moves via the ONE sanctioned repo edit `git mv .ledger .ledger.bak` (content untouched per 1202; backup posture per 1203) — and safe-selftest.mjs plus confer.mjs invoked through a symlink to THIS run's checkout succeed with non-empty output (a temp symlink — the ~/.claude/skills farm resolves to the pre-fix MAIN checkout until promote, where exit-0-with-no-output would false-positive on the very bug rd0 fixed; the farm-path check re-runs at promote).
---
## Scope
Machine-wide sweep of live `.ledger/` records: enumerate repos on this machine (`~/projects`, known worktree roots such as `~/projects/threadmill-worktrees` and `~/.superset/worktrees`, plus a filesystem search for stragglers), and for each live `.ledger/` run the documented one-command migration to `.safe` — or, where `.safe` already exists alongside it, archive `.ledger/` to `.ledger.bak/` (backup posture, decision 1203). This includes the threadmill dev repo's OWN committed historical `.ledger/` (v9 run record, verified present at repo root next to `.safe/`). Verify the post-purge toolchain end-to-end through the `~/.claude/skills` symlink farm. Commit the sweep report in the same step that produces it (§9.1). Owns note: only the committed sweep report under docs/audits/ — all other work is off-repo (machine-level).

## Out of scope
- Rewriting the CONTENT of migrated/archived records — history moves verbatim; only the directory name changes.
- Deleting any `.ledger.bak/` (decision 1203 — stays).
- Touching `~/.claude/CLAUDE.md` — its single legacy-`.ledger` trigger mention is functional legacy-detection wording (and §6 instruction edits were handled pre-planning).
- Any repo edits in this repository beyond the audit report AND the single sanctioned `git mv .ledger .ledger.bak` archival move — rd2a finished everything else.

## Expected coordination
Depends on rd2a — the hard-error fallback and working migrate hint must exist before sweeping (the sweep uses exactly the hint command the error prints, which doubles as its end-to-end test). Runs strictly last in area D. Off-repo writes to other repositories on this machine are execution-time actions outside this repo's owns model — the Peasant states each repo touched in the report and never edits another repo's source, only its `.ledger/`→`.safe`/`.ledger.bak` record directories.
