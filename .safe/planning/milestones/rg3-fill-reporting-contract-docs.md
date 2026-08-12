---
id: rg3
slug: fill-reporting-contract-docs
owns:
  - skills/threadmill/references/peasant-comms.md
  - skills/threadmill/bin/safe-beat.mjs
  - docs/demo/2026-06-27-traktor-full-demo-prompt.md
depends_on: []
done_when: `rg -n 'report-fill' skills/threadmill/references/peasant-comms.md docs/demo/2026-06-27-traktor-full-demo-prompt.md` returns zero hits (owned files only — historical docs are never rewritten, decision 1202; the flag survives only as the documented no-op alias inside bins), peasant-comms.md documents the every-beat auto-report + passing `--fill <0..1>` at fold boundaries/threshold crossings and an explicit Threadmill wakeup step that beats via `safe-beat.mjs traktor …`, and running that exact command in a scratch repo appends both traktor.jsonl and traktor.metrics.jsonl.
cites:
  - "§8.2 — Peasants AND the orchestrator report their own fill (explicit orchestrator path); stale --report-fill instructions contradict the implemented every-beat report and must go for the contract to be followable"
  - "decision:1404"
  - "decision:1405"
---

## Scope

Own the reporting-side contract and its documentation. Purge stale `--report-fill` instructions
(peasant-comms.md:54-58; docs/demo/2026-06-27:58,106): the report has fired on every beat since
f5. Rewrite the peasant fill contract: automatic zero-cost report each beat, plus pass
`--fill <0..1>` (or the tokens pair) at fold boundaries and immediately on crossing ~75%/~95%,
per decision 1404's sourcing rule. Add the EXPLICIT orchestrator path: the Threadmill wakeup
ritual (peasant-comms.md:232) appends its beat VIA `safe-beat.mjs traktor "<step>"` so
`traktor.metrics.jsonl` grows for rg2's meter. Keep `safe-beat.mjs` behavior intact; refresh its
alias comment if wording drifts. Classification ruling: `docs/demo/2026-06-27-…` is a LIVE
operational prompt (re-run continuously), not a historical record — decision 1202's protected
"dated docs" class covers records of past events; this file is explicitly in-scope via owns.

## Out of scope

- Any panel file (rg1/rg2 own those) and any rendering.
- `safe-selftest.mjs` S61 retitle (`bin/safe-selftest.mjs:997-1003` mentions --report-fill) —
  Area B's file; request via thread, never edit.
- `SKILL.md` "Three status clocks" wording (Area C owns SKILL.md) — request the one-line mirror
  edit via thread if needed.
- Building an exact token counter or changing `estimateFill`'s honest-zero behavior
  (panel-metrics.mjs:207-213 stays; the unknown-vs-0% distinction is rg2's render concern).
- §8.4 auto-nudge (DEFERRED per decision 1405 — Area F's ticket).

## Expected coordination

- **Area D (ledger-purge)**: peasant-comms.md text edits here land BEFORE D2's repo-wide
  ledger→safe sweep (D2 is last per consensus); write new text with safe-* names so the sweep
  finds nothing — thread `purge-ordering` to confirm sequencing.
- **Area B (safe-bins)**: thread `s61-retitle` asking B to rename/retitle selftest S61 away from
  --report-fill when it next touches safe-selftest.mjs.
- **Area C (dispatch-contract)**: thread `skill-md-fill-line` for the SKILL.md clock-section
  mirror sentence (orchestrator beats via safe-beat.mjs).
- **rg2** consumes the resulting traktor series; no file overlap.
