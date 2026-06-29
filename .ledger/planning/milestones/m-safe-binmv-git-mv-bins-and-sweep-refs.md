---
id: m-safe-binmv
slug: git-mv-bins-and-sweep-refs
depends_on:
  - "m-safe-resolver"
  - "m-safe-discovery"
  - "m-safe-migrate"
  - "m-ux-needsyou-ui"
  - "m-ux-resume"
  - "m-ctx-baton"
owns:
  - "skills/traktor/bin/ledger-beat.mjs"
  - "skills/traktor/bin/ledger-run.mjs"
  - "skills/traktor/bin/ledger-table.mjs"
  - "skills/traktor/bin/ledger-write.mjs"
  - "skills/traktor/SKILL.md"
  - "skills/traktor/references/**"
done_when: "`node skills/traktor/bin/safe-write.mjs` (and safe-beat/run/table) run; the panel spawns them by the new name; old ledger-*.mjs still resolve via a thin shim; `rg 'ledger-(beat|run|table|write)\\.mjs' skills/` returns only intentional shims/historical mentions; selftest green."
---

## Scope
`git mv` the bins `ledger-{beat,run,table,write}.mjs` → `safe-*.mjs` and update ALL ~154 references so every invocation path resolves: SKILL.md, references/*.md, the other bins, and the `runBinAsync("ledger-table"…)`/`("ledger-write"…)` spawn-by-name sites in traktor-panel.mjs. Keep THIN `ledger-*.mjs` shims (1-line re-export of the new file) for one transition so any external/other-project caller still works (user-chosen: thin shims, not symlinks). Prose "Ledger"→"safe" sweep in docs/SKILL bodies (keep intentional historical mentions). Runs LAST — after every Track-A/C edit to traktor-panel.mjs + dashboard.js settles — so the mass ref-update isn't fighting concurrent edits.

## Out of scope
- The resolver/discovery/migrate LOGIC (their own milestones).
- The on-disk `.ledger/`→`.safe/` dir migration (m-safe-migrate).
- ledger-selftest.mjs (m-safe-selftest renames + extends it).
- The global ~/.claude/CLAUDE.md edit (DEFERRED D3).
- Skill DIRECTORY renames skills/traktor/→skills/threadmill/ (DEFERRED D3).

## Expected coordination
The integration milestone — depends on ALL shared-file editors (ledger-write hunks, traktor-panel hunks, dashboard hunks) landing first. Coordinate the thin-shim shape so old callers in OTHER repos keep working. m-safe-selftest depends on this.
