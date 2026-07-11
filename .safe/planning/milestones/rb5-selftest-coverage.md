---
id: rb5
slug: selftest-coverage
depends_on:
  - rb2
  - rb4
owns:
  - skills/threadmill/bin/safe-selftest.mjs
done_when: `node skills/threadmill/bin/safe-selftest.mjs` exits 0 with 0 FAIL, retaining the merged S1b and adding S63+ cases (no S-number collisions; S62 is the pre-run ceiling) that prove: bootstrap on a forked fixture archives run-<base>-INHERITED.json + agents-<base>-INHERITED/ and seeds fresh; each of the three OWNED predicates (base-branch match, agents/*.json branch/worktree match, .agent-session.md mapping) suppresses archival; safe.push off→no remote movement, on→push lands, on+armed push-race→reset-and-rerun preserved, on+unreachable remote→exit 0 with warning; AND (decision 1004) safe-write refuses a commit from an INHERITED-classified fixture checkout printing the cd_hint, while an explicit LEDGER_BASE/SAFE_BASE overriding an inherited run.json lets the write proceed.
cites:
  - "§2.1 — classifier behavior under test"
  - "§4.1 — S1b retained green post-merge"
  - "§7.2 — push path behaviors under test"
  - "decision:1001"
  - "decision:1002"
  - "decision:1004"
---
## Scope
Extend safe-selftest.mjs so every rb2/rb4 behavior change has a PASS/FAIL case, numbered S63+. Reuse the existing fixture machinery: scratch git repos with committed run.json for the OWNED/INHERITED matrix (S1/S1b pattern), and the bare `remote.git` + `armPushRace` pre-push hook for the safe.push race case — the deterministic non-fast-forward forcing already exists. The unreachable-remote case points origin at a nonexistent path. The decision-1004 write-guard cases reuse the same INHERITED fixtures against safe-write directly (refusal + env-wins override). Every existing check, including the merged S1b, stays green.

## Out of scope
- Implementing the classifier, the push path, or the write-side guard (rb2/rb4 — this only proves them).
- Panel-side tests for the INHERITED filter (area G).
- Renaming the selftest or shims (area D's purge).
- New confer.mjs cases (area D owns §11's symlink regression test).

## Expected coordination
Depends on rb2 (classifier + archival must exist to test) and rb4 (push knob + write-guard semantics must exist to test); rb1 is transitively satisfied via rb2 and supplies S1b, whose retention this milestone asserts. If decision 1002's confirmed default differs from the recommendation, the push-mode cases flip their env/knob setup accordingly — the case list itself is stable. This is the area's safety proof; it must be green before the run's finisher.
