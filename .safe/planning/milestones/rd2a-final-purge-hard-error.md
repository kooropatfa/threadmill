---
id: rd2a
slug: final-purge-hard-error
depends_on:
  - rd0
  - rd1
  - ra4
  - rb5
  - rc4
  - rf3
  - rg4
owns:
  - skills/**
  - README.md
  - field.yml
  - docs/feature-catalog.md
  - docs/system-demo.html
cites:
  - "§5.1 — no live ledger wording (52 live files on base); generated aliases via regeneration"
  - "§5.2 — drop the 5 ledger-*.mjs symlinks in bin/ and update every caller incl. resume/pp/save skills and field.yml commands.test"
  - "§5.3 — LEDGER_* env silent-accept / .ledger fallback hard error + migrate hint / .ledger.bak stays"
  - "decision:1201-ledger-purge-env-silent"
  - "decision:1202-ledger-purge-historical-docs-untouched"
  - "decision:1203-ledger-purge-ledger-bak-stays"
  - "decision:1204-ledger-purge-hard-error-fallback"
  - "decision:1205"
done_when: `git grep -il ledger -- skills/ README.md field.yml docs/feature-catalog.md docs/system-demo.html` returns only files whose every match is on the functional-compat allowlist recorded in a committed audit note (LEDGER_* env reads, legacy .ledger/.agents-hub detection+migration code and their messages, legacy trigger phrases), the five ledger-*.mjs symlinks are deleted with zero remaining callers, and the full selftest passes including new legacy-only→hard-error, half-migrated→error, and migrate-flag-success cases.
---
## Scope
Final live-text purge: strip "ledger" wording from live files (≈52 on base — skill texts, bin messages/comments, panel JS, field.yml, README, feature-catalog, system-demo), keeping only a recorded functional-compat allowlist: `LEDGER_*` env reads (silently accepted, undocumented — decision 1201), legacy `.ledger`/`.agents-hub` detection + migration code and their messages, and legacy trigger phrases. Flip the `.ledger/` resolver fallback (safe-write.mjs `resolveSafeDir` + read-path precedence) from silent read to a hard error naming one working migrate flag (decision 1204). Remove the five `ledger-*.mjs` bin symlinks, update every caller (resume/pp/save skills, `field.yml commands.test`, docs). Regenerate `skills/_aliases`. Extend selftest: legacy-only, half-migrated, migration paths.

Note on the hint flag: spec §5.3 names `--migrate-legacy`, but today `--migrate-legacy` maps `.agents-hub`→`.ledger` while `--migrate-ledger` maps `.ledger`→`.safe` (safe-write.mjs l.131-132). Post-purge, converge so the printed hint names a real one-command path from any legacy record to `.safe` — exact flag consolidation is the executing agent's call; the contract is: hard error, hint works verbatim.

Consume PR #28's handoff (docs/handoffs/2026-07-12-ledger-eradication-and-silent-entrypoint-guard.md, decision 1205) as the sweep's verified input: the file:line inventory of remaining `.ledger` write-paths/defaults/doc-references and its acceptance criteria. Priority targets it proved live-harmful: `threadmill-confer/SKILL.md:69-75` (mandated `export LEDGER_BEATS_DIR` silently defeats the bins' write-new-to-safe default — doc mandates are NOT on the 1201 allowlist; 1201 keeps env READS in code, not doc text instructing the export), `:210-227` (`.ledger/confer/` staging creates fresh `.ledger/` in migrated repos), `threadmill-parallel-planning/SKILL.md:338` (tail-default `.ledger`, missing the `|| echo .safe` its :235/:271 have).

## Out of scope
- Historical documents (dated docs under `docs/`, `docs/superpowers/specs/**`, handoffs, archives) and the committed prior-run `.ledger/` record — never rewritten (decision 1202); the record's disposition belongs to rd2b.
- `.ledger.bak/` directories anywhere — user backup, stays (decision 1203).
- Removing or warning on `LEDGER_*` env fallbacks — they stay silently accepted (decision 1201).
- Any behavioral change to bins beyond the resolver hard-error (area B owns bin logic; areas A/C/F/G own their features).
- The machine-wide sweep of other repos (rd2b).

## Expected coordination
Depends on rd0 (fixed guard is part of the post-purge toolchain check) and rd1 (stable reference names — the sweep must not chase moving filenames), PLUS the final integration milestone of every other area — ra4 (A), rb5 (B), rc4 (C), rf3 (F), rg4 (G) — because all of them edit files inside `skills/**`; rd2a's broad `owns` is legitimate only because it runs alone in the last content wave (same pattern as v9's `m-safe-binmv`). The `resolveSafeDir` edit lands after B's §2/§4.1/§7.2 safe-write.mjs work; the panel text sweep lands after G's §8 panel work. All areas: never hand-edit `skills/_aliases` — rd2a's generator run is the final word.
