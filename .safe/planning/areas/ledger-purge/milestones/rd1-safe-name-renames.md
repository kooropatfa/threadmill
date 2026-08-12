---
id: rd1
slug: safe-name-renames
depends_on: []
owns:
  - "skills/threadmill/references/ledger-protocol.md"                      # → safe-protocol.md (git mv)
  - "skills/threadmill/references/safe-protocol.md"
  - "skills/threadmill-parallel-planning/references/planning-ledger.md"    # → planning-safe.md (git mv)
  - "skills/threadmill-parallel-planning/references/planning-safe.md"
  - "skills/_aliases/**"                                                   # generator + regenerated alias dirs
cites:
  - "§5.2 — renames with all-callers sweep (ledger-protocol.md→safe-protocol.md, planning-ledger.md→planning-safe.md)"
  - "decision:1202-ledger-purge-historical-docs-untouched"
done_when: "Both files exist under their new names via git mv (history preserved) and `git grep -lE 'ledger-protocol\\.md|planning-ledger\\.md' -- skills/ docs/feature-catalog.md README.md field.yml` returns zero files, with skills/_aliases regenerated so a second generator run is byte-identical, and the renamed references resolve through the ~/.claude/skills symlink farm."
---

## Scope
Rename the two protocol references to canonical safe names — `skills/threadmill/references/ledger-protocol.md` → `safe-protocol.md` and `skills/threadmill-parallel-planning/references/planning-ledger.md` → `planning-safe.md` — via `git mv`, then update every live citer of either filename: canonical SKILL.mds (threadmill, resume, save, report, uninstall, parallel-planning, confer), bin comments (`safe-write.mjs`, `confer.mjs`, `bootstrap-agents.mjs`, `threadmill-panel.mjs`), `docs/feature-catalog.md`, and cross-references inside the renamed files themselves. Regenerate `skills/_aliases` so all t-*/threadmill-* alias mirrors carry the new paths. Lands EARLY so every other area cites stable names from day one.

## Out of scope
- The word-level "ledger" text purge — rd2a owns the sweep; rd1 touches only the two filenames and lines citing them.
- The `ledger-*.mjs` bin symlinks and their callers — rd2a.
- Historical documents: `docs/superpowers/specs/**`, `docs/handoffs/**`, dated docs under `docs/`, the committed `.ledger/` prior-run record, and `.safe/planning/` briefs keep old names untouched (decision 1202).
- Renaming anything traktor→threadmill (separate rebrand, not §5).

## Expected coordination
No hard dependencies — schedule in the earliest wave so areas A/B/C/F/G write new prose against `safe-protocol.md` / `planning-safe.md` (cross-area contract in planning index). Citer-line edits touch SKILL.md files that areas A (threadmill-save/resume) and C (threadmill/SKILL.md) also edit — rd1's edits are mechanical path-string replacements; land rd1 first, then A/C rebase trivially. The `~/.claude/skills` farm links at directory level, so no symlink surgery is needed — verify only. Alias regeneration also re-runs in rd2a (generator is idempotent).
