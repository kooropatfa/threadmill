---
id: 1904-workflow-contract-panel-selftest-count-and-exit-contract
area: workflow-contract
raised_by: plan-workflow-contract
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: never-pin-a-count-thread-the-exit-split
chosen: never-pin-a-count-thread-the-exit-split
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [wc4]
artifact: areas/workflow-contract/artifacts/test-surface-measured.md
options:
  - key: never-pin-a-count-thread-the-exit-split
    label: "No milestone hardcodes an assertion count; the aggregate asserts 'every harness exited 0', and `panel-selftest.mjs`'s exit-1-on-unrunnable is threaded to plan-panel as their file"
    tradeoff: "Survives the discrepancy either way — 41 or 42, the gate is 'all green', which is what anyone actually wants to know, and #37 (+1) and #43 (+3) are both about to move the numbers anyway. The exit split goes to the file's owner instead of being fixed from outside. Recommended."
  - key: correct-the-anchor
    label: "Treat 41 as authoritative, amend the audit's §3.1/§5 figures, and pin counts in `done_when`"
    tradeoff: "Makes the record consistent with what the machine prints. But amending the anchor is not this area's call — the audit is the run's source_of_truth and one planner rewriting its numbers from one machine's runs is exactly the recall-over-verification failure the no-guess clause exists to stop. And pinned counts break on the next scenario anyone adds."
  - key: reproduce-before-planning
    label: "Block until the 42 is reproduced or refuted on the same environment the audit used"
    tradeoff: "Highest confidence. Also a block, which the parallel-planning contract forbids for a discrepancy that changes no milestone's shape: nothing in this area depends on whether the number is 41 or 42."
---
## Decision
The anchor states `panel-selftest.mjs` carries **42** assertions on baseline (§3.1, §5 — 'panel 42 → 43
is #37's assertion'), and this area's brief repeats it. Two consecutive runs at `797a3ae` in the main
clone print **41** (`panel-selftest: ALL 41 assertions passed`, and 41 `PASS` lines). How does the plan
proceed?

`UNVERIFIED: panel-selftest.mjs has 42 assertions on baseline 797a3ae.` The figure this area can
defend is 41, measured twice. `safe-selftest`'s 91 is confirmed exactly as the anchor states.

**Corroborated since this decision was raised.** `plan-panel` reproduced 41 independently, twice, from
a clean `skills/` on different ephemeral ports (thread `panel-harness-corrections`), and reconciled the
anchor's other two figures against it: §3.1's `42/42` on #43 alone is 41 + #43's one `ownership.source`
assertion, and §5's `43` for the seven-way integration is 41 + #43 + #37's one confer-tab assertion. So
the anchor's arithmetic is internally consistent with a **41** baseline and the `42` in §4.4 is the one
figure that does not fit. Two independent measurements agree; the marker above stays only because
amending the run's `source_of_truth` is not a planner's call.

## Why this matters now
`wc4` builds a command whose whole job is to report every harness's result. A `done_when` that pins a
number would fail on the very tree it is meant to gate, and the run has two branches in flight
(#43: +3 scenarios, #37: +1 assertion) that move the numbers regardless.

## Recommendation & assumption (planning proceeds under this)
`never-pin-a-count-thread-the-exit-split`. Every `done_when` in this area is written against exit
status and named output, never against a count.

**The second half of this decision is the finding that matters more than the arithmetic.** Measured on
the same commit, in two environments:

- port bind denied → `FAIL     could not start the panel server on any ephemeral port`, **exit 1**
- port bind allowed → `ALL 41 assertions passed (port 20381)`, exit 0

`panel-selftest.mjs:33` documents `0 = all passed · 1 = a failure` and nothing else. So the harness
reports *"I could not open the thing I measure"* with the same status and the same `FAIL` prefix as
*"an assertion about the panel is false"* — audit §3.8's exit-1/exit-2 collapse, in this repo's own
gate. Any PR gate or aggregate reading that status is handed a regression report by an environment
that merely withheld a port. Threaded to `plan-panel`, whose file it is; not claimed here.
