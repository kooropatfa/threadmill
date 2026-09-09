---
id: 1602-record-location-glob-boundaries
area: record-location
raised_by: plan-record-location
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: as-proposed
chosen: as-proposed
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [rl2, rl4, rl5, rl6]
artifact: areas/record-location/artifacts/record-dir-resolver-inventory.md
options:
  - key: as-proposed
    label: "grant this area the four surfaces below, on the terms listed"
    tradeoff: "recommended — keeps each fix with its behaviour; costs two negotiated seams (`safe-selftest.mjs`, `SKILL.md`)"
  - key: reassign-to-owners
    label: "leave each surface with its charter owner; this area only threads the required change"
    tradeoff: "zero glob contention; but the resolver's own gate would be written by an agent that did not write the resolver — the exact failure the confer rejected when it killed the `gates` area"
  - key: defer-non-charter
    label: "defer everything outside the charter prefix to the backlog"
    tradeoff: "smallest area; but §7.6, the §7.3-superseded gate and the beats-dir accountability all fall out of the plan, and the brief assigns all three here"
---
## Decision
Four surfaces this area's work needs sit **outside** its charter's PRIMARY OWNS PREFIX. Who owns
each, and on what terms?

## Why this matters now
`owns` globs must be disjoint before the sanity gate can pass, and the brief is explicit: flag any
glob outside the prefix rather than silently claiming it. All four are flagged here in one place.

## Recommendation & assumption (planning proceeds under this)
**`as-proposed`**, surface by surface:

**1. `skills/threadmill/bin/safe-selftest.mjs` → rl5, S-id range S93-S99.**
The §7.3-superseded gate is a property of the resolver *class*, so it belongs to the milestone that
owns the class contract, not split across four milestones. Verified id state: baseline tops out at
**S91**; #43 adds S92a/S92b; #37 adds S47b (a sub-letter). **S93+ is free.** This area claims
**S93-S99** and threads the claim to `plan-confer-adapter` (whose #37 already edits this file) and
`plan-panel`. rl1-rl4 each carry a *reproducible command* in `done_when`; rl5 turns those commands
into the permanent enumeration. This is not a departure from "tests live with the behaviour they
gate" — the behaviour rl5 gates *is* the cross-bin intent contract.

**2. `skills/threadmill/SKILL.md:248` (§7.6, `git worktree add -B safe`) → stays with
`plan-workflow-contract`.**
That file is their charter surface and #38+#40's union hunk lives in it; a second area editing it on
day one is the seam problem the index explicitly designed away. This area threads the exact
replacement wording and owns the same drift in the reference docs it *does* own
(`references/safe-protocol.md`, `references/field-yml-schema.md`) — rl4.

**3. The four beats-dir bins (`safe-run.mjs`, `safe-beat.mjs`, `safe-table.mjs`,
`panel-metrics.mjs`) → rl6, provisionally.**
No area's owns hint names them, and the brief makes the lib extraction accountable for every copy it
leaves behind. rl6 claims exactly those four. `confer.mjs` (`plan-confer-adapter`) and
`threadmill-panel.mjs` (`plan-panel`) carry the same derivation and are **threaded, not claimed** —
see decision 1603 for what "migrated or justified in writing" means for each.

**4. `docs/bugs/**` → claimed by nobody, and this area recommends it stays that way.**
#42's `tracked_by:` stamp is a **landing-time** action on the merge the orchestrator performs (wave 0
/ §6 step 4), not milestone work — the doc's metadata must name rl1/rl3 the moment it lands, before
any milestone has run. #36's *content* is carried by this area as the artifact plus rl3's `cites:`,
per the confer ("its content moves into `record-location`"); it needs no re-filed document, and
re-filing it would recreate the boot-scan hazard that closed #36 in the first place. **No milestone
in this area claims `docs/bugs/**`.**
