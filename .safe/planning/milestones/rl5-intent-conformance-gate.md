---
id: rl5
slug: intent-conformance-gate
area: record-location
depends_on:
  - rl2
  - rl3
  - rl6
owns:
  - skills/threadmill/bin/safe-selftest.mjs
done_when: node skills/threadmill/bin/safe-selftest.mjs passes with new scenarios minted as a contiguous block above the highest existing scenario id in the landed tree, suffixed per decision 1802, that enumerate every bin resolving a record dir and assert per bin the behaviour its intent permits — write and start non-zero with the verbatim migrate hint on a legacy-only repo, read zero but naming what it resolved, migrate zero — assert the CLI over env over declaration over probe order in a fixture where all four disagree, and reproduce PR 41's ref-name collision in a repo carrying a safe/<slug>-planning branch, each spawning with SAFE_BEATS_DIR, LEDGER_BEATS_DIR, SAFE_WORKTREE and SAFE_BRANCH removed from the child environment rather than inherited; and #43's S92b audit is widened to walk skills/threadmill/bin/**/*.mjs recursively instead of the top level only, so rl1's new bin/lib/ is inside the plan's own stated safety net rather than invisible to it.
cites:
  - "§7.3 — a regression enumerating every record-dir-resolving bin (superseded in form by the confer: scoped by intent, not blanket)"
  - "§4.5 — a harness that exports the mask proves nothing about the unset path; #43's S92a answers it by env -u'ing its own spawn"
  - "§4.4 — this repo ships two harnesses; the no-test-suite claim in #38/#39/#40 is false"
  - "§3.2 — #41's collision, reported from a repo with 28 safe/* branches and not reproducible in this one without a fixture"
  - "confer: a static undefined-symbol audit is necessary and not sufficient — the resolver needs a behavioural gate of its own"
  - "confer: the order is asserted by a gate rather than described in prose"
  - "decision:1602-record-location-glob-boundaries"
  - "decision:1604-record-location-unverified-read-fallback"
---
## Scope
Turn the intent contract into a permanent gate. Enumerate every bin that resolves a record dir, assert per bin the behaviour its intent permits, assert the override precedence rather than describing it, and reproduce #41's collision in a fixture so the repo can regress it locally. Every spawn builds its own environment with the masking variables removed, because the mask is exactly what made ninety-one green scenarios prove nothing.

- The enumeration is table-driven and covers the sites the area verified: `safe-write.mjs`'s write and
  read resolvers, `bootstrap-agents.mjs`, `safe-ownership.mjs`, `scr-audit.mjs`, and the record probes
  in `safe-table.mjs`, `safe-run.mjs`, `safe-beat.mjs`, `panel-metrics.mjs`. A bin whose intent is
  read is asserted **loud**, not silent — the distinction the confer substituted for §7.3's blanket
  hard error, which would have broken five working diagnostics.
- A new bin that resolves a record dir and is absent from the table must fail the gate; otherwise the
  fourth silent path survives the next sweep, which is the whole reason §7.3 exists.
- **Widen #43's S92b to `bin/**/*.mjs`.** Verified on `gh/fix/undefined-helper-refs`: S92b enumerates
  with `fs.readdirSync(BIN).filter((n) => n.endsWith(".mjs"))` — **top level only, no recursion**. `rl1`
  creates `skills/threadmill/bin/lib/`, so every helper the whole area extracts would sit outside the
  static undefined-symbol audit this plan repeatedly cites as its safety net. Make the walk recursive
  in the same commit as this milestone's own scenarios; leave S92b's analysis untouched.
- The precedence fixture makes all four tiers disagree at once and asserts which one wins, per intent.
- The `env -u` discipline is not optional: `safe-selftest.mjs:128`'s shared `run()` helper injects
  `LEDGER_BEATS_DIR` into every child, and that is the variable whose presence hid #43's undefined
  call through ninety-one green scenarios. These scenarios must not reuse that helper for the paths
  whose defect an exported variable would hide.
- While building the collision fixture, settle decision 1604 empirically: assert what a fallback read
  actually serves when the coordination branch cannot be resolved. If it can serve divergent content,
  that is a finding for the backlog, not a scope expansion here.

## Out of scope
- Changing any bin's behaviour. If a scenario fails because a bin is wrong, the fix belongs to that
  bin's milestone (rl2/rl3/rl6) — this milestone only asserts.
- `panel-selftest.mjs` and anything in `bin/panel/**` (`plan-panel`), including §7.5's two-rows
  regression.
- Minting an id at or below the highest scenario id the landed tree already carries, and any edit to an
  existing scenario — with **one** named exception, required by this milestone's `done_when`: widening
  #43's S92b file walk (below). Nothing else in an existing scenario is touched. Verified on baseline: the tail is **S91**, #43 adds S92a/S92b and #37 adds S47b, so
  the block starts above whatever wave 0 actually landed — count it, do not assume a range.
  Renumbering or rewriting another area's scenario is out of bounds.
- Adding an aggregate test command or a second `field.yml` test entry (`plan-workflow-contract`, per
  the confer's finding that `field.yml:30` names only one of the two harnesses).
- Asserting the `/traktor-*` trigger phrases or anything S90/S91 already covers.

## Expected coordination
- depends_on rl2, rl3 and rl6 — matching the frontmatter. The gate asserts the post-fix behaviour of
  each, so it lands last. The `rl4` edge was **deliberately dropped**: `rl4` is a prose-only milestone
  off this gate's critical path. Do not re-add it. Each of those milestones carries a reproducible command in its `done_when`; this
  milestone is where those commands become permanent scenarios.
- Thread to `plan-confer-adapter` and `plan-panel` before writing a line: this file is shared —
  #37 adds S47b to it — and the claimed id block needs their acknowledgement so two areas do not mint
  the same id in the same wave.
