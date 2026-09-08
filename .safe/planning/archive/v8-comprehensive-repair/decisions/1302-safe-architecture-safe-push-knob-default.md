---
id: 1302-safe-architecture-safe-push-knob-default
area: safe-architecture
raised_by: plan-safe-architecture
created: 2026-07-11T02:00:00Z
status: confirmed
recommended: default-off
chosen: default-off
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rf1, rb4-safe-push-impl, rb5-selftest-coverage]
artifact: areas/safe-architecture/artifacts/safe-architecture-assessment.md
options:
  - key: default-off
    label: "safe: { push: false } default — opt-in mirror"
    tradeoff: matches §7.2 'OPTIONALLY push' and the documented local-first contract (0101/0102); zero network coupling by default; multi-machine runs must flip it on (design doc states this loudly); recommended
  - key: default-on-when-remote
    label: push on whenever a remote exists
    tradeoff: cross-machine durability out of the box; but silently creates/updates record branches on shared remotes — the exact surprise 0101/0102 removed
  - key: ask-first-run
    label: ask once at bootstrap, record in field.yml
    tradeoff: explicit consent; one more first-run question; default when unanswered still needs choosing
---
## Decision
What is the `safe.push` knob's default value and shape (a top-level `safe:` block is assumed —
"own knob, never workflow.push" is LOCKED by confer, not part of this decision)?

## Why this matters now
rf1's schema section and B's implementation both need the default pinned; it changes whether a
fresh repo ever touches the network on a safe write.

## Recommendation & assumption (planning proceeds under this)
`default-off`. rf1 is being written assuming `safe: { push: false }` absent-means-off, a dashboard
toggle that sets a runtime override (never silently edits field.yml), and an explicit design-doc
warning that multi-machine runs require push on.
