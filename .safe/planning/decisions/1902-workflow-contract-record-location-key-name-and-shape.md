---
id: 1902-workflow-contract-record-location-key-name-and-shape
area: workflow-contract
raised_by: plan-workflow-contract
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: safe-dir-and-safe-branch-registered-in-both
chosen: safe-dir-and-safe-branch-registered-in-both
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [wc2]
artifact: areas/workflow-contract/artifacts/config-schema-surface-inventory.md
options:
  - key: safe-dir-and-safe-branch-registered-in-both
    label: "`safe.dir` (enum `.safe|.ledger|.agents-hub`, default `.safe`) and `safe.branch` (string, default `safe`) in the existing `safe:` block, registered in `field-yml-schema.md`, `field.yml.example`, `field-config.mjs` AND `panel-config.mjs`"
    tradeoff: "CONVERGED with `plan-record-location`'s decision 1601, which was amended to this spelling in thread `field-yml-record-keys` — both areas reached `safe.*` independently and 1601 took the shorter `dir`. `safe:` already exists in `field.yml` and in the schema doc (`safe.push`), and two separate scalars keep #41's `SAFE_BRANCH` a straight env override of one key rather than a sub-field of a compound. Recommended."
  - key: record-dir-spelling
    label: "`safe.record_dir` instead of `safe.dir` (1601's original spelling)"
    tradeoff: "More self-describing in isolation. Superseded: 1601 amended itself to `safe.dir` before either area executed, and re-opening a name both areas already agreed on costs a round trip for nothing."
  - key: registration-is-optional
    label: "Leave both keys unregistered — 1601 verified `--get` resolves paths the SCHEMA does not know, so the resolver works without this area"
    tradeoff: "True for reading, and 1601 is right that it is therefore not blocked on this area. But it is false for everything else: measured, NEITHER bin can `--set` a key whose line is absent from the file (field-config exit 3, panel-config exit 2), the Control Panel renders only registered knobs, and an unregistered knob has no documented default or enum anywhere a human looks. It is also precisely audit §3.7's defect — a knob live in a profile and absent from every schema — which this run exists to stop repeating."
---
## Decision
`plan-record-location` needs a declared `field.yml` key for the record location and coordination branch
(audit §7.4, #42's third proposal, with #41's `SAFE_BRANCH` as its env tier). The schema doc and both
config bins are **this area's** files, so this area registers the key. Which spelling, and does
registration actually matter?

## Why this matters now
`wc2` writes the key into four surfaces and `plan-record-location`'s `rl1` writes the resolver that
reads it. Two areas naming the same fact independently is how §3.7 happened.

## Recommendation & assumption (planning proceeds under this)
`safe-dir-and-safe-branch-registered-in-both`. `wc2` lands **`safe.dir`** and **`safe.branch`** in the
existing `safe:` block. The naming is **settled, not assumed**: this area proposed `safe.dir` and
`plan-record-location` amended decision 1601 to match it in thread `field-yml-record-keys`, so both
areas now spell it the same way and neither is waiting on the other.

**Three mechanics `wc2` carries, all measured on `797a3ae`:**

1. **`--get` needs no registration; everything else does.** Both bins answer `safe.push` (registered in
   neither) with `true`, exit 0 — 1601's finding, confirmed. But **neither bin can `--set` a key whose
   line is not already in the file**: `field-config --set workflow.commit_granularity per-file` →
   `path not found (and auto-create of new paths is intentionally unsupported)`, exit 3; the same for
   `safe.dir`, and for `workflow.ready_gate`, *which is registered* — so SCHEMA membership is not
   what unlocks creation. `panel-config --set` refuses the same three with
   `unknown path (no matching leaf line)`, exit **2**. Consequence: the line has to reach a profile
   through `field.yml.example` and the Phase-1 intake, not through `--set`, which is exactly why #38
   put `commit_granularity` in the example file.
2. **A doc-vs-code contradiction in a file this area owns.** `field-config.mjs`'s own header claims
   `--set` *"Creates the key under an existing parent map if absent (appended after the parent's last
   child, same indent)"*. Measured behaviour is exit 3 even when the parent map exists (`workflow:`,
   `safe:`). `wc2` corrects that comment; it does not implement auto-create (out of scope, and the
   error text calls the refusal intentional).
3. **`safe:` is absent from `field.yml.example` entirely**, so the example a new repo copies cannot
   carry either key until `wc2` adds the block. The schema doc documents `safe:` at line 158; the
   example does not have it.

**The documented precedence, from 1601, is what `wc2` writes into the schema doc** (the gate that
asserts it belongs to `plan-record-location`, per the confer's "asserted by a gate rather than described
in prose" — prose and gate both, not prose instead of gate): CLI flag → env (`SAFE_WORKTREE` /
`SAFE_BRANCH`) → `field.yml` declaration → probing → hard error when a half-migrated repo has no
declaration selecting one, at every intent except `migrate`. Absent declaration = today's behaviour.
