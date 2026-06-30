---
id: 0204
area: brain-bridge
status: confirmed
recommended: distilled-run-index-plus-handoff
chosen: distilled-run-index-plus-handoff
confirmed_by: user (batch review)
affects_milestones: [m-bb3]
---

## Question

What exactly does the optional `safe`-branch-in-Brain cross-machine snapshot CONTAIN? It must let
another machine and the dashboard see runs, but must NOT carry the high-write raw per-beat stream (the
Brain is architecturally unfit for that).

## Options

- **distilled-run-index-plus-handoff** (recommended): push a small per-run snapshot = a run index
  (run id, title, status, waves, last-updated, Orchestra line) + the current run handoff + the
  accumulated distillate. No per-beat telemetry, no per-minute folds. Tradeoff: another machine sees
  "what runs exist and where they stand," not live per-second motion — which is exactly the opt-in
  cross-machine use case, and stays low-write.
- **full-safe-mirror**: mirror the entire `.safe/` (agents/*.json, threads, checklist, beats) onto the
  Brain branch. Tradeoff: that IS the high-write raw safe the architecture forbids on the Brain; rejected.
- **link-only-pointer**: push only a pointer/URL to where the raw safe lives. Tradeoff: useless
  cross-machine — the other machine can't reach the first machine's local safe branch; no actual visibility.

## Recommendation

Pick **distilled-run-index-plus-handoff**. It gives genuine cross-machine + dashboard visibility while
honoring raw-safe-local / distillate-only-to-Brain. The exact read interface (which fields, from where)
comes from `plan-safe-branch`'s published read point — m-bb3 reads it, does not redefine it.
