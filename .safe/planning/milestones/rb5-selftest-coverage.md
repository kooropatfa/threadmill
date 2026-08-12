---
id: rb5
slug: selftest-coverage
depends_on:
  - rb2
  - rb4
  - rd0
owns:
  - skills/threadmill/bin/safe-selftest.mjs
done_when: `node skills/threadmill/bin/safe-selftest.mjs` exits 0 with 0 FAIL, retaining the merged S1b and adding new cases numbered from the NEXT FREE S-number (S66+ as of synthesis — S63-S65 already exist on the run branch; verify the ceiling at execution, never assume) that prove: bootstrap on a forked fixture archives run-<base*>-INHERITED.json + agents-<base*>-INHERITED/ (sanitized per decision 1001) and seeds fresh; each of the three OWNED predicates (base-branch match, agents/*.json branch/worktree match, .agent-session.md mapping) suppresses archival; safe.push off OR absent→no remote movement (decision 1302; NOTE the knob exists in NO fixture today — this milestone RETROFITS `safe.push: on` into the existing remote-backed fixtures, e.g. the armPushRace case ~l.577 and S64, so they keep exercising the push path once absent means off), on→push lands, on+armed push-race→reset-and-rerun preserved, on+unreachable remote→exit 0 with warning; (decision 1004) safe-write refuses a commit from an INHERITED-classified fixture checkout printing the cd_hint, while an explicit LEDGER_BASE/SAFE_BASE overriding an inherited run.json lets the write proceed; AND (§11.2, from rd0's spec + the PR #28 regression-test spec) confer.mjs invoked through a symlink exits 0 WITH non-empty stdout for a real command and NON-ZERO for `--definitely-bad-flag`, plus the permanent §11.3 audit case: no bin/*.mjs carries an unrealpathed pathToFileURL entrypoint guard (static grep case — protects the run's own new bins, safe-ownership.mjs and scr-audit.mjs, from re-introducing the silent-exit class), plus the PR #28 fresh-repo simulation: bootstrap + safe-write in a scratch repo with NO legacy dirs never create or touch any `.ledger` path.
cites:
  - "§2.1 — classifier behavior under test"
  - "§4.1 — S1b retained green post-merge"
  - "§7.2 — push path behaviors under test"
  - "§11.2 — the confer symlink-invocation regression case lands here (rb5 owns the selftest; rd0 supplies the spec)"
  - "decision:1001"
  - "decision:1002"
  - "decision:1302"
  - "decision:1004"
  - "decision:1205"
---
## Scope
Extend safe-selftest.mjs so every rb2/rb4 behavior change has a PASS/FAIL case, numbered from the next free S-number. Reuse the existing fixture machinery: scratch git repos with committed run.json for the OWNED/INHERITED matrix (S1/S1b pattern), and the bare `remote.git` + `armPushRace` pre-push hook for the safe.push race case — the deterministic non-fast-forward forcing already exists. The decision-1004 write-guard cases reuse the same INHERITED fixtures against safe-write directly (refusal + env-wins override). Also implement, from rd0's spec + the PR #28 handoff (decision 1205): the §11.2 confer symlink-invocation case (exit 0 + non-empty stdout; `--definitely-bad-flag` → non-zero), the §11.3 no-unrealpathed-guard audit case, and the fresh-repo no-`.ledger` simulation (rd0 fixes the guard but does not touch this file — single-writer discipline). INTENTIONAL NARROWING (recorded per confer 2026-07-13-2113): PR #28's "symlink + bad-flag test for EVERY bin" is replaced by the static §11.3 audit for the guard class (covers all current AND future bins; only confer.mjs has an entrypoint guard) — a runtime every-bin bad-flag gate would force arg-strictness changes in bins outside this milestone's owns and risks side effects (threadmill-panel.mjs binds a port); revisit via backlog if a second guard ever appears. While in the file, retitle S61's stale `--report-fill` mention (title-only, no behavior — rg3's thread `s61-retitle`). Every existing check, including the merged S1b, stays green.

## Out of scope
- Implementing the classifier, the push path, or the write-side guard (rb2/rb4 — this only proves them).
- Panel-side tests for the INHERITED filter (area G).
- Renaming the selftest or shims (area D's purge).
- Fixing confer.mjs itself (rd0 owns the guard fix; this milestone only lands its regression case).

## Expected coordination
Depends on rb2 (classifier + archival must exist to test), rb4 (push knob + write-guard semantics must exist to test), and rd0 (the fixed confer guard must exist for its symlink case to pass); rb1 is transitively satisfied via rb2 and supplies S1b, whose retention this milestone asserts. Absent-knob default follows decision 1302 (absent = off; 1002 superseded per its own clause) — existing push-semantics fixtures set `safe.push: on` explicitly. This is the area's safety proof; it must be green before the run's finisher.
