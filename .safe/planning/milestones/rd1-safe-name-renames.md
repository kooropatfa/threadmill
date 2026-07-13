---
id: rd1
slug: safe-name-renames
depends_on: []
owns:
  - skills/threadmill/references/ledger-protocol.md
  - skills/threadmill/references/safe-protocol.md
  - skills/threadmill-parallel-planning/references/planning-ledger.md
  - skills/threadmill-parallel-planning/references/planning-safe.md
done_when: Both references exist under their new names via `git mv` (history preserved) with cross-references INSIDE the renamed files updated AND the mv + stubs landing in ONE atomic commit (a gap between them dangles boot-critical pointers, e.g. threadmill-r/SKILL.md's Phase-0 reference), a one-paragraph compatibility stub sits at each OLD path ("moved to <new name> — stub removed by the final purge") so every IN-REPO citer and post-promote session keeps resolving (NOTE: the ~/.claude/skills farm points at the MAIN checkout until promote — it never sees this worktree's renames mid-run; do not "verify" through it), and NO file outside the four owned paths is modified (owners update citing lines they touch as courtesy; rd2a is the ACCOUNTABLE owner of the full citer sweep and stub removal).
cites:
  - "§5.2 — renames with all-callers sweep (ledger-protocol.md→safe-protocol.md, planning-ledger.md→planning-safe.md; the sweep half is DELEGATED: owners update their own citing lines, rd2a asserts zero at the end)"
  - "decision:1202-ledger-purge-historical-docs-untouched"
---
## Scope
Rename the two protocol references to canonical safe names — `skills/threadmill/references/ledger-protocol.md` → `safe-protocol.md` and `skills/threadmill-parallel-planning/references/planning-ledger.md` → `planning-safe.md` — via `git mv`, update cross-references inside the renamed files themselves, and leave a one-paragraph stub at each old path pointing at the new name (so live sessions and yet-unedited citers keep working mid-run; rd2a removes the stubs). Do NOT edit any citing file: citers owned by other milestones (SKILL.mds of A/C, bin comments of B, panel of G) get updated by their owners as those files are rewritten anyway (courtesy, not obligation), and rd2a's final sweep is the ACCOUNTABLE owner of every remaining citer — including the ~8 files NO earlier milestone owns (threadmill-parallel-planning/SKILL.md, t-pp, confer-protocol.md, threadmill-report/t-report, threadmill-uninstall, distillate-to-brain.md, docs/feature-catalog.md) and the one-line confer.mjs comment (rd0's guard-block-only note governs rd0's wave-0 edit, not rd2a's final sweep). Do NOT run the alias generator (ra4 regenerates its owned mirrors after A-canonical edits; rd2a runs the final full regen). Lands EARLY so every other area cites stable names from day one. Owns note: the old and new filenames both listed because the milestone is the `git mv` + stubs.

## Out of scope
- Citer-line edits in ANY other file — owners update lines they touch (courtesy); rd2a carries the accountable sweep of everything left, including the 8 unowned citing files and confer.mjs's comment line.
- Alias regeneration (ra4 for its six mirrors; rd2a final full pass).
- The word-level "ledger" text purge — rd2a owns the sweep.
- The `ledger-*.mjs` bin symlinks and their callers — rd2a.
- Historical documents: `docs/superpowers/specs/**`, `docs/handoffs/**`, dated docs under `docs/`, the committed `.ledger/` prior-run record, and `.safe/planning/` briefs keep old names untouched (decision 1202).

## Expected coordination
No hard dependencies — earliest wave, so areas A/B/C/F/G write new prose against `safe-protocol.md` / `planning-safe.md` from day one (cross-area contract in planning index). The stubs make the rename non-breaking for every live citer, which is what allows the citer-line sweep to be DELEGATED to owners instead of rd1 racing six same-wave milestones over their files: each owner updates its citing lines in its own milestone; rd2a (which depends on every area's final milestone) removes the stubs, asserts `git grep -lE 'ledger-protocol\.md|planning-ledger\.md' -- skills/ docs/feature-catalog.md README.md field.yml` is empty, and runs the final alias regen. rb3 depends_on rd1 so the fork-ritual section is written into the stable new name. The `~/.claude/skills` farm links at directory level, so no symlink surgery is needed — verify only.
