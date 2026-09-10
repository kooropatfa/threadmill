---
id: rl3
slug: bootstrap-start-intent
area: record-location
depends_on:
  - rl1
owns:
  - skills/threadmill/bin/bootstrap-agents.mjs
done_when: Running bootstrap-agents.mjs <milestones-dir> in a repo whose only record dir is .ledger/ exits non-zero, writes no agent file anywhere, and prints the same verbatim --migrate-legacy hint safe-write.mjs prints on that repo — while the identical invocation on a .safe/ repo, and on a legacy-only repo with the migrate escape hatch requested, behave exactly as they do today.
cites:
  - "§3.5 — bootstrap-agents.mjs:63 falls back to .ledger silently; the comment claiming it mirrors safe-write.mjs's resolveSafeDir is false"
  - "§7.1 — the silent legacy fallback in bootstrap-agents.mjs:63, still live after #36 merges"
  - "§4.3 — one fix for the class, not two for the instances (corrected by §8.1-5: three instances, not two — safe-write.mjs --inbox at :631 is the third)"
  - "confer: #36 is closed as superseded and its content moves into record-location"
  - "confer: write/start paths must never silently write to a legacy dir"
  - "decision:1601-record-location-declaration"
---
## Scope
Close §7.1 by making the tool that *starts* a run resolve at start intent through rl1's lib: a legacy-only repo is a hard error with the verbatim migrate hint, never a silent `.ledger` return at exit 0. This is where #36's content lands as behaviour. Deleting the local copy is the point — its comment has claimed to mirror `safe-write.mjs` while doing the opposite, and the same copy was already hand-patched once for a different half of the same bug.

- Reproduced on baseline: `bootstrap-agents.mjs ms` on a legacy-only repo wrote
  `.ledger/agents/m1-x.json` and printed `prefilled 1 agent file(s)` at exit 0 — the propagation path
  §3.5 describes, where the dead name then rides into `run.json`, every milestone document and every
  peasant brief.
- Also on the record: `docs/bugs/2026-07-04-bootstrap-agents-safedir.md` (status CONFIRMED) reports
  that this same copy took `safe-write.mjs`'s half-migrated `die()` **without** its `SAFE_WORKTREE`
  escape hatch. That hatch was later added; the silent `.ledger` return two lines above it was not.
  One copy, patched once, still drifting — which is why this milestone shares rather than re-patches.
- Keep every escape hatch this bin already has: `SAFE_WORKTREE`/`LEGACY_WORKTREE`/`HUB_WORKTREE`, the
  derived output dir, and the archive-on-INHERITED behaviour, all unchanged.
- The `.agents-hub` branch already warns; the point is that `.ledger` must stop being the quiet one,
  and that both now come from one place.
- Fail before writing anything, not after — no partially-prefilled agent directory on the error path.

## Out of scope
- The lib and CLI (rl1); this bin adopts them and must not carry a private resolver afterwards.
- `safe-write.mjs` (rl2), prose and reference docs (rl4), the beats-dir bins (rl6).
- The `archiveTargets` import from `safe-ownership.mjs` — the bin-import question is settled by rl1's
  lib extraction and decision 1603, not by editing this call site.
- Re-filing #36's report document anywhere; its content is carried by this milestone's behaviour, the
  area artifact, and the cites above. Re-filing it under `docs/handoffs/` is what closed #36.
- Adding milestone-parser features, `--ready-gate` behaviour, or anything else in this bin.

## Expected coordination
- depends_on rl1: the start intent and the hint text come from the lib, so the lib's contract must be
  frozen first.
- rl2 changes the same policy in `safe-write.mjs`. Both must print the *same* verbatim hint, so agree
  the exact string in the lib rather than in either bin.
- Thread to the orchestrator's landing step, not to a peer area: #42's `docs/bugs/` doc must carry
  `tracked_by:` naming this milestone and rl1 at landing time — never `fixed_by:`, which only the
  milestone that actually merges the fix may write (decision 1602 records why no milestone here
  claims `docs/bugs/**`).
