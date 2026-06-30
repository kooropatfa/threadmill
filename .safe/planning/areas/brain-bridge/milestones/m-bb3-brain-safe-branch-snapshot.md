---
id: m-bb3
slug: brain-safe-branch-snapshot
depends_on: [m-bb2]
owns:
  - skills/threadmill/SKILL.md
---

## Scope

Add OPTIONAL, opt-in cross-machine comms: push a run SNAPSHOT/distillate (NOT raw per-beat stream) to
a dedicated `safe` branch inside the bound Brain repo, so a user on another machine — and the
dashboard — can see active/recent runs. Documents in the `threadmill` skill how the snapshot is built
from the same distillate m-bb1/m-bb2 produce, what it contains (see decision 0204), and that it is
opt-in (off unless the user turns it on). Reads the run state from the safe-branch read point owned by
`plan-safe-branch`; it does not redefine where the raw safe lives.

## Done when

With the feature enabled and a Brain bound, finishing a run pushes a snapshot to the Brain repo's
`safe` branch that another machine can pull to see the run, and with the feature off nothing is pushed.

## Out of scope

- Defining or relocating the raw safe / the local `safe` branch model — owned by `plan-safe-branch`; this milestone only READS from its published read point.
- The dashboard UI/rendering changes that consume the snapshot — flag as a cross-area note to the panel owner; do not build the reader UI here.
- The `_inbox/` capture flow (that is m-bb2, a different Brain target — a normal PR, not a branch push).
- Pushing raw per-beat data anywhere (explicitly forbidden — snapshot/distillate only).
- The ask-once Brain bootstrap (owned by `plan-brain-bootstrap`).

## Expected coordination

- depends_on m-bb2: reuses the bound-Brain resolution + distillate content from m-bb2.
- Cross-area seam (READ-ONLY dependency): the safe-branch model and its snapshot read point are owned by `plan-safe-branch` — open a thread for the exact read interface; do NOT redefine the safe-branch layout.
- Cross-area note: the dashboard read of this snapshot is owned by the panel area — surface the snapshot's location + shape via a thread, don't claim the reader work.
- Decision 0204 governs exactly what the snapshot contains.
