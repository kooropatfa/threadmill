---
id: 0203-confer-plan-read-both-fallback-when-record-missing
area: confer-plan
raised_by: plan-confer-plan
created: 2026-07-01T00:00:00Z
status: confirmed
recommended: graceful-degrade
chosen: graceful-degrade
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u2-2-read-both-join]
options:
  - key: graceful-degrade
    label: Missing confer record → plan reads without a confer link; missing plan → confer renders unbound
    tradeoff: never crashes a reader; a dangling link is silently dropped; recommended (matches spec error-handling)
  - key: strict-error
    label: A confer_id that resolves to no file is an error the reader surfaces/fails on
    tradeoff: catches drift loudly; but a normal solo plan or an archived confer would false-alarm
---
## Question
When a plan's `confer_id` points at a confer record that is absent (deleted, archived, renamed, or on another machine), what does the read-both join do?

## Options
- **graceful-degrade** — the plan still reads; the confer link resolves to "not found" and the reader shows the plan without a confer (and vice versa: a confer whose `plan` file is gone renders unbound). No crash. This mirrors the spec's error-handling line: "Missing/renamed confer id in a plan → panel shows the plan without a confer link (graceful), not a crash."
- **strict-error** — a dangling `confer_id` is treated as an error. Loud about drift, but a solo plan (empty `confer_id`) or a legitimately archived confer would trip it.

## Recommendation & assumption (planning proceeds under this)
`graceful-degrade`. The spec mandates the panel degrades gracefully on a missing confer, and empty `confer_id` (solo planning, D1's no-model path) must be a normal, non-error state. m-u2-2's documented fallback and its selftest scenario assume graceful degrade: absent confer file → plan reads unlinked; absent/empty `plan` → confer renders unbound; empty `confer_id` → no join attempted. U4 consumes the same rule for its list.
