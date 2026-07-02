---
id: a2
slug: anchor-milestone-contract
owns:
  - skills/threadmill/SKILL.md
depends_on: []
done_when: "The For planners section of skills/threadmill/SKILL.md defines the cites: field, the out-of-doc must-NOT rule, the no-I-guess clause, and an eighth sanity-gate point conditional on an anchored plan, and the printable plan contract emits all of them."
---
## Scope
Extend the "For planners" contract in threadmill SKILL.md: an optional `cites:` frontmatter list (parser-safe: `- ` items or inline JSON `["..."]` with double quotes), required when the plan binds a source doc; each cite names a source-doc section/anchor or a confirmed decision id (`decision:<id>`). Add the must-NOT "never fold in work not traceable to the bound source doc — queue it", the no-I-guess clause (uncited spec claims are written `UNVERIFIED:` and queued, never asserted from recollection), and sanity-gate point 8: citation coverage when anchored.

## Out of scope
- Edits to any other section of skills/threadmill/SKILL.md (human gate, phases, comms — other areas)
- Changing bootstrap-agents.mjs to consume `cites` (parseDoc already tolerates unknown keys; carry-through is gate's call)
- Making `cites` mandatory for unanchored plans (backwards compat: absent binding → gate point 8 is a no-op)
- pp SKILL.md / planning-ledger.md edits (a1)

## Expected coordination
- gate area also edits skills/threadmill/SKILL.md — a2 touches ONLY the "For planners" section (lines ~292-299); synthesis must merge or sequence the two milestones, and if gate adds its own gate point, renumber the list together at synthesis.
