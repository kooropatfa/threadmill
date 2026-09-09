---
id: 20260909-0200-config-schema-parity-drift
title: field-config.mjs and panel-config.mjs both claim to be the schema source of truth, and disagree
status: open
type: bug
origin: "run:planning/open-pr-audit · confer:2026-09-09-0035-open-pr-repair-approach · decision:1906-workflow-contract-schema-parity-drift-deferred (confirmed defer)"
priority: medium
created: 2026-09-09T02:00:00Z
updated: 2026-09-09T02:00:00Z
cites: ["§8.2-13", "decision:1906-workflow-contract-schema-parity-drift-deferred"]
---
# Two config schemas, both authoritative, mutually inconsistent

## Context

`plan-workflow-contract` verified this while scoping where `workflow.commit_granularity` and the new
`safe.*` keys must be registered. Both bins describe themselves in their own headers as the source of
truth the Control Panel renders from. Measured, they disagree:

- **60 knobs versus 54.**
- **9 paths present only in `field-config.mjs`; 3 only in `panel-config.mjs`.**
- Five group names spelled dotted in one and flat in the other.
- `project.stack.test` defaults to `""` in one and `null` in the other.
- **Neither registers any `safe.*` knob**, although `safe.push` is documented at
  `field-yml-schema.md:158` and is live in this repo's own `field.yml:43`.

Nothing gates any of it — no selftest compares the two schemas.

Two further behaviours found alongside, and worth fixing with it:

- **Neither bin can `--set` a key whose line is absent from `field.yml`, even when the key IS
  registered** (`workflow.ready_gate` is registered and still exits 3). This contradicts
  `field-config.mjs`'s own header comment.
- **`--set workflow.push totally-invalid` exits 0.** Enums are declared and not enforced.

## Why it was deferred, not fixed

`wc2` registers the three keys this run needs in **both** bins, so the run is not blocked. Reconciling
60-versus-54 knobs is a separate piece of work with its own risk surface, and folding it into a
milestone whose job is "add three knobs" would have hidden a schema migration inside a knob addition.

## What makes it tractable later

`wc2` leaves both schemas touched and green, and `panel-config.mjs --selftest` already exists (22
assertions, invoked by nothing — see the harness-discoverability ticket in `wc4`). A parity assertion
between the two schemas is the natural first gate, and it belongs in whatever aggregate runner `wc4`
produces.
