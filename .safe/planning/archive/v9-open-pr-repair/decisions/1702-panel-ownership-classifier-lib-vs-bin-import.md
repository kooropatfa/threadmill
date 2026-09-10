---
id: 1702-panel-ownership-classifier-lib-vs-bin-import
area: panel
raised_by: plan-panel
created: 2026-09-09T01:00:00Z
status: confirmed
recommended: lib-extraction-with-43-as-interim
chosen: lib-extraction-with-43-as-interim
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [pn1-coord-record-dedup-and-run-identity]
artifact: .safe/planning/areas/panel/artifacts/degradation-seams.md
cites: ["§3.1", "§4.6", "§7.7"]
cross_area: plan-record-location
options:
  - key: lib-extraction-with-43-as-interim
    label: the classifier becomes an inert bin/lib helper (plan-record-location's surface); safe-ownership.mjs stays as its CLI; the panel imports the lib, drops its COORD_WORKTREE_BASES copy and narrows its mirror to the beats-only case. #43's bin import stands as the interim until the lib exists
    tradeoff: satisfies the locked rule with no exemption and retires two drifted copies inside the panel; costs a cross-area dependency and leaves a rule-violating import on main for the length of one milestone — priced exactly the way the confer priced #43's copied helper; recommended
  - key: guarded-bin-exemption
    label: amend the rule to "a bin MAY be imported when its CLI is behind an isMain guard", keeping #43's import permanently
    tradeoff: cheapest, and defensible on the facts (safe-ownership.mjs:257 makes the import genuinely side-effect-free); but it writes the precedent §4.6 warns about into policy and makes every future bin an import candidate on a property nothing gates
  - key: revert-to-spawn
    label: put back the per-run safe-ownership spawn the in-process call replaced
    tradeoff: needs no rule change, and reintroduces N serial blocking spawns per 30s cache refill — the event-loop stall the panel was rewritten to remove (comment at threadmill-panel.mjs:1150-1153); rejected
---
## Decision
How does the panel reach the ownership classifier, given the locked ban on bin-to-bin imports?

## Why this matters now
#43's panel half adds `import { classify as ownershipClassify } from "./safe-ownership.mjs"`, and
`safe-ownership.mjs` is an executable bin: `#!/usr/bin/env node`, mode `755`, an arg parser, and an
`isMain` guard at `:257`. So the import is side-effect-free in practice **and** against this plan's
locked rule *"executable bins do not import other executable bins; they may import side-effect-free
`bin/lib` helpers."* Verified: it is the panel's **only** in-process cross-bin call — the baseline
import block (`:62-68`) is Node built-ins only — so this decision is about one edge, not a pattern.

The same seam carries two drifted copies the rule would retire: `COORD_WORKTREE_BASES` is declared
identically at `threadmill-panel.mjs:346` and `safe-ownership.mjs:81` (whose comment at `:80` names
the panel's copy), and `classifyOwnershipMirror` (`:1181`+) is a second implementation of decision
1001's rules that, once #43's seam is live, is reachable only through a fallback — the classic
condition for undetected drift. This is §4.6 inside one file.

Wave 0 lands #43 as-is (locked: "not reworking #43 before it lands"), so the question is only what
happens *after*.

## Recommendation & assumption (planning proceeds under this)
`lib-extraction-with-43-as-interim`. pn1 keeps #43's import untouched and does **not** attempt the
extraction; it only makes the fallback loud (decision 1703). Threaded to `plan-record-location` as
`ownership-classifier-lib`: if their lib-extraction milestone takes `bin/lib/ownership.mjs`, pn1's
import target and the panel's `COORD_WORKTREE_BASES` copy are theirs to switch; if it does not, this
decision comes back as a panel milestone in a later wave.
