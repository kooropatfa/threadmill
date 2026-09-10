---
id: 20260909-0200-config-schema-parity-drift
title: field-config.mjs and panel-config.mjs both claim to be the schema source of truth, and disagree
status: fixed
type: bug
origin: "run:planning/open-pr-audit · confer:2026-09-09-0035-open-pr-repair-approach · decision:1906-workflow-contract-schema-parity-drift-deferred (confirmed defer)"
priority: medium
fixed_by: cb3  # run close-the-books
created: 2026-09-09T02:00:00Z
updated: 2026-09-11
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

## Fixed

Closed by `cb3` in run `close-the-books` (commits `cf73d22`, `7d8ceee`, `e902ab3`, `8f33f55`,
`7dd2f20` on `cb3/one-schema-two-surfaces`).

**The two schemas.** 63 vs 57 knobs at the time this was taken (60 vs 54 when the ticket was
written; wc2's three landed in between) → **67 and 67**, with **zero** one-sided paths and **zero**
shared-knob disagreements. The nine knobs only `field-config.mjs` carried
(`multi_agent.local_beats_dir`/`status_cadence`/`safety_fold`, `timeouts.T_threadmill_dead`,
`confer.default_participants`/`ask_models_on_implement`/`live_summary`/`live_summary_detail`,
`brain.choice`) are registered on both, as are the three only `panel-config.mjs` carried
(`schema_version`, `threadmill.user_language`, `panel.discovery_roots`). **`safe.push` — the tell
— is registered on both**, boolean, default false. Group names are DOTTED on both (the spelling
safe-selftest S58 pins on field-config's side, so the only one both can hold).
`project.stack.{install,smoke_test,lint,test}` and `project.secrets.detail` default to `null` on
both; `workflow.worktree`, `project.stack.version_manager`, `project.database.engine`,
`notifications.channels` and `multi_agent.confer.default_reasoning` carry the same enums;
`T_liveness` and `beacon_cmd_timeout` read `bin` on both, which is what actually reads them.

**The gate.** `panel-config.mjs --selftest` (22 → **41** assertions, already run by
`selftest.mjs`) runs `field-config.mjs --schema --json` and compares knob by knob. It refuses a
one-sided knob in either direction, a disagreeing type/default/enum/min/max/reader, a group name
spelled two ways, missing help on either side, and a field that is neither compared nor named.
Exceptions are DATA: `PARITY_FIELD_EXCEPTIONS` names `basic` (panel-only UI hint) and `help`
(presence, not text); `PARITY_KNOB_EXCEPTIONS` ships EMPTY, and a stale row fails as loudly as an
unexplained asymmetry. The comparator is drilled on synthetic pairs — 19 assertions each demanding
exactly one failure of a named class — and was proved red end-to-end by adding a knob to
field-config alone. An unrunnable sibling bin FAILS rather than skips.

**The two behaviours found alongside.**
- *Enums declared and not enforced* — FIXED. `--set` on a registered knob now refuses a value
  outside its enum or past its min/max with **exit 4**, before the file is opened, on both bins.
  `--set workflow.push totally-invalid` exits 4 and writes nothing.
- *`--set` on a registered key whose line is absent* — deliberately NOT changed to auto-create:
  safe-selftest **S91** pins the refusal ("--set does not silently migrate the file by inventing the
  canonical key beside the legacy one"), which is the same case this ticket describes. What WAS
  wrong is now fixed: the two bins answered it with different exit codes (field-config 3,
  panel-config 2 — the usage code), so a caller could not tell "no such line" from "you typed the
  flags wrong". **Both exit 3.** The header-comment contradiction the ticket cites no longer exists
  in `field-config.mjs`; its `--set` block states the refusal explicitly.

**Verified:** `node skills/threadmill/bin/selftest.mjs` → exit 0, four PASS (safe-selftest 112/112,
panel-selftest 78, panel-config all-PASS at 41 assertions, scr-audit 34). Validating this repo's own
live `field.yml` against the reconciled schema returns **0** values outside their declaration
(`project.stack.package_manager: none` needed the enum to admit `none`, which both bins now do).

Threaded, out of this milestone's ownership: `panel/config-ui.js`'s GROUP_ORDER/TITLES/ICON maps are
keyed on the five FLAT group names and now fall back (humanized title, "·" icon, alphabetical tail);
and `references/field-yml-schema.md` documents neither `threadmill.user_language` nor
`panel.discovery_roots`, and its `package_manager` enum omits `none`.
