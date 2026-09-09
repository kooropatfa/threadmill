---
id: ca2
slug: unmasked-confer-gates
area: confer-adapter
depends_on:
  - ca1
  - ca4
owns:
  - skills/threadmill/bin/safe-selftest.mjs
done_when: `safe-selftest.mjs` carries at least one confer scenario whose child spawn has both `SAFE_BEATS_DIR` and `LEDGER_BEATS_DIR` deleted and which asserts that `--list-models --cli claude` never reports a codex-sourced model, that an unsupported `--cli` exits non-zero, and that `--extract-reply` normalises the envelope ca4 captured (or, when ca4 recorded BLOCKED, that fixture is logged as backlog with `tracked_by:`); every new scenario is appended **beside the existing confer block, immediately after #37's `S47b`**, with suffixed ids per decision 1802 and NEVER at the file tail — the tail is `rl5`'s region and `rl5` runs in the SAME wave, so two tail appends collide while an S47-region append and a tail append merge cleanly; and the suite reports 0 FAIL.
cites:
  - "§4.5 — safe-selftest.mjs:128 injects LEDGER_BEATS_DIR into every child spawn, so every confer scenario ran the masked path; a gate for an env-masked defect builds its own spawn"
  - "§3.4 — #37 cited an inherited 92/92 as verification of a bin that cannot start"
  - "§4.5 — #43's S92a is the correct shape: its own spawn with both variables env -u'd out (§3.1 describes S92b, the static audit; S92a's rationale is §4.5)"
  - "§7.9 — the adapter happy path was never exercised against a live model"
  - "decision:1800"
  - "decision:1802"
---
## Scope
Extend the confer gates to walk the path an operator walks: reuse #43's mask-deleted spawn shape to cover #37's new surfaces — `--list-models --cli claude`, an unsupported `--cli`, and `--extract-reply` over the envelope ca4 captured from the real CLI. The harness's own `run()` helper injects `LEDGER_BEATS_DIR` into every child, so any scenario that needs the unset path builds its own spawn.

- **Reuse, do not reinvent.** #43's S92a already builds a `bare()` spawn with both masks deleted and
  covers `confer.mjs --status`/`--open`. Extend that shape to #37's surfaces; lifting it into a shared
  helper or writing a sibling scenario is the executor's call.
- **The regression that matters most.** Verified on baseline: `--list-models --cli claude --json`
  returns **codex** models under `"cli":"claude"` (no allowlist before #37). Pin that it can never come
  back — assert the source, not just the shape.
- **`--extract-reply` is currently gated only against hand-written envelopes** (#37's S47b writes its
  own JSON through the masking helper). The fixture must be the envelope a real CLI produced, which is
  why this milestone waits on ca4.
- Append beside the existing confer block with suffixed ids (S47c…) per decision 1802; never renumber
  another area's scenarios. **This is a gate, not a preference, and it is now in the `done_when`:**
  `rl5` owns the same file, mints its block above the highest existing id (the tail) and runs in the
  same wave under 1802's waiver. Measured: both appending at the tail conflicts; this milestone in the
  S47 region and `rl5` at the tail is a clean union merge.
- Assert `0 FAIL`, never a hardcoded total — wave 0 and three areas are all adding scenarios.

## Out of scope
- spending model quota: every scenario here is hermetic, reading ca4's committed fixture from disk
- editing `panel-selftest.mjs` — `plan-panel`'s file (the panel host-neutral assertion is threaded)
- editing `confer.mjs` (ca1) or any confer doc (ca3)
- re-implementing #43's static undefined-symbol audit (S92b) or its S92a — they land in wave 0 and a
  static audit is necessary, not sufficient
- gating the resolver's intent semantics — `record-location`'s behavioural gate, not this one
- renumbering or reorganising the existing S31-S47 confer scenarios

## Expected coordination
- depends on **ca1** (the surfaces must exist in the merged bin) and on **ca4** (the real envelope
  fixture); if ca4 records BLOCKED, land the unconditional half and log the fixture as backlog with
  `tracked_by: ca4`.
- decision 1802 sets the shared-file convention; threaded to `plan-record-location`, `plan-panel` and
  `plan-workflow-contract` so all appends stay union-safe.
- thread → `plan-panel`: the behavioural host-neutral panel assertion belongs in their harness
  (decision 1804), with the fixture shape supplied.
