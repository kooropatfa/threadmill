# Brief — plan-ledger-purge (Area D)

CHARTER: "always safe" — SPLIT per consensus: D0 = §11 confer.mjs realpath entrypoint-guard fix
IMMEDIATELY (wave 0; + selftest case invoking through a symlink asserting non-empty output);
D1 = renames EARLY (references/ledger-protocol.md→safe-protocol.md, planning-ledger.md→
planning-safe.md, update ALL citers incl. resume/pp/save skills' tool paths + ~/.claude/skills
symlink farm); D2 = LAST: purge live text (52 files), .ledger/ dir fallback → hard error +
--migrate-legacy hint, remove 5 ledger-*.mjs symlinks + callers, machine-wide sweep of live
.ledger/ repos. Spec cites: §5 (all), §11. Decisions: 12xx range.
PRIMARY OWNS: confer.mjs (entrypoint guard ONLY — B owns other bins' logic), all *.md renames,
repo-wide live-text sweep, skills/_aliases regeneration.
LOCKED consensus: LEDGER_* env aliases stay silently accepted; historical handoffs/archives NOT
rewritten; .ledger.bak/ stays (user backup) — still record these as confirmed-by-consensus
decision files for the record. Selftests: legacy-only, half-migrated, migration paths.
DELIVER: milestones rd0, rd1x, rd2x with explicit DAG (rd0 no deps; rd1 early; rd2 depends_on
ALL other areas' integration — state that dependency explicitly).
