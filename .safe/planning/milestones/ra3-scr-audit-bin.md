---
id: ra3
slug: scr-audit-bin
area: scr-save
depends_on: []
owns:
  - skills/threadmill/bin/scr-audit.mjs
  - docs/proposals/2026-07-05-t-scr-completeness-audit.md
done_when: A skeleton-marker or empty-next_step fixture makes scr-audit.mjs exit non-zero with no bypass accepted, a heuristic-only finding passes solely with `--force --reason` appending one JSON line to `.safe/scr-audit.jsonl`, and its built-in `--selftest` passes when invoked through a symlink (a temp symlink is acceptable during this run — the install farm resolves to the main checkout until promote, §11.4) with non-empty output asserted.
cites:
  - "§4.2 — PR #22 IMPLEMENT: Step 1.5 audit + scr-audit.mjs gating /clear; skeleton markers `_Fill from`/`TODO`/`_(...)_` → FAIL; scratchpad//tmp/off-git-beats without committed distillate → WARN + ack; 'type /clear' printed only after exit 0"
  - "§11.2 — selftest lesson: invoke through a symlink and assert non-empty output (silent-success is the worst failure mode)"
  - "decision:0901"
---
## Scope
Implement `scr-audit.mjs` — the completeness audit gating /clear (PR #22, proposal-only): structural checks (handoff exists with a concrete Next step and a `## Filesystem context` section; `agents/<id>.json` `resume.next_step` non-empty and concrete; invoker's checklist section non-empty) are NON-forceable; heuristic checks (skeleton markers `_Fill from`/`TODO`/`_(...)_` in safe files touched this session; scratchpad//tmp/off-git-beats content without a committed distillate) accept `--force --reason`; every bypass appends one JSON line to `.safe/scr-audit.jsonl`; ships a built-in `--selftest`. Absorb the PR #22 proposal doc as implemented.

- LOCKED severity split (consensus a600899): structural = non-forceable, heuristic = `--force --reason`, single bypass log `.safe/scr-audit.jsonl` (agy's single-log over per-file).
- Exit codes are the gate: 0 = pass (acked warns included), non-zero = refuse; the caller prints "type /clear" only after 0 (§4.2).
- Absorb = land `docs/proposals/2026-07-05-t-scr-completeness-audit.md` from branch `proposal/t-scr-completeness-audit` with Status updated to implemented-by-this-run; PR #22 closes at integration.

## Out of scope
- editing skills/threadmill-save/SKILL.md — the Step 1.5 runbook wiring is ra4
- registering cases inside skills/threadmill/bin/safe-selftest.mjs (Area B's file — offered via thread, their call)
- changing /threadmill-resume's read side (unchanged per the proposal's own out-of-scope)
- auto-writing or auto-fixing the handoff — the audit verifies, never authors
- other bins' entrypoint-guard fixes (§11 is Area D's rd0)

## Expected coordination
- scoped under decision 0901 (CONFIRMED: skills/threadmill/bin/, invoked as `node ~/.claude/skills/traktor/bin/scr-audit.mjs`)
- ra4 wires this bin's exit-0 gate into the scr runbook — the severity split and bypass-log semantics here are the contract ra4 documents
- thread to safe-bins (Area B): built-in --selftest keeps safe-selftest.mjs untouched; reply if you want it registered there instead
- during this run test via the run-worktree real path (§11.4 — the symlink farm resolves to the main checkout)
