---
id: 20260711-0200-defer-auto-nudge
title: Auto-nudge an agent via inbox when it crosses the context-fill threshold
status: fixed
tracked_by: "cs9"
fixed_by: "cs9"
type: task
origin: "run:repair/comprehensive · confer:2026-07-10-2202-comprehensive-repair-approach (deferred) · spec §8.4"
priority: low
created: 2026-07-11T02:00:00Z
updated: 2026-09-11T09:06:03Z
cites: ["§8.4", "confer:2026-07-10-2202-comprehensive-repair-approach"]
---
# Auto-nudge at context-fill threshold (deferred from spec §8.4)

## Context

Spec §8.4 (comprehensive-repair, 2026-07-10) asks for an OPTIONAL auto-nudge: when an agent's
reported context-fill crosses the alert threshold, the orchestrator drops a nudge into that
agent's beat-tier inbox (`inbox-<id>.md`) recommending `/clear` vs `/t-scr` per the §8.2
recommendation logic. The three-way confer deferred it to the backlog: it is optional, easy to
make noisy (codex), and adds no durability — unless it falls out free of Area G's §8.2 threshold
work, it should not ride this run.

## Proposed approach (when picked up)

Reuse existing transports only — no new wire: G's §8.2 threshold detection emits one fast-lane
inbox line (same append + ack mechanics as broadcast-save) with the "/clear now" vs "/t-scr now"
recommendation; debounce so one crossing = one nudge (re-arm only after the fill drops below the
threshold or the agent acks). Both Peasants and the orchestrator are nudge-eligible.

## Done when

An agent crossing the configured fill threshold receives exactly one inbox nudge per crossing,
visible in its next beat ack, with the nudge on/off knob documented in `field-yml-schema.md`.

## Notes

No `Repro` section: `type: task` — per the backlog contract (`references/backlog.md`), `Repro` is
mandatory only for `type: defect`. This ticket doubles as the format example for the contract.

## Resolution — cs9, run clear-the-shelf (2026-09-11T09:06:03Z)

Fixed by `cs9` (`df2d010`, `63a24f4`, `bae9284`, `74d60f3`), collected at `eb02fbd`. Deferred twice as "optional, easy to make noisy, adds no durability" — so it shipped **default OFF and debounced**, exactly as the ticket's own done_when asks. Knob: `multi_agent.context_fill_nudge` (boolean, default `false`; an absent key is also off), registered on BOTH config surfaces in one commit (the parity gate is the single source — cs8's decision) and documented at `references/field-yml-schema.md:99`. With the knob on, an agent whose REAL fill crosses the alert gets exactly one `inbox-<id>.md` line per crossing, re-armed only by a real drop below the threshold or an ack; an **estimated** fill never nudges and never re-arms (decision 1404, and cs7's gate-is-the-contract decision). The threshold and the `/clear` vs `/threadmill-scr` choice are read from `panel/dashboard.js`'s PURE-CORE, so the rule has no second copy; if that core cannot load, it does not nudge and says so once. The latch lives on the metrics point that fired it — no new files, no git-tier write per nudge. Red-before: S111–S114-cs9 were the only four failures against the pre-change code (136/140). Filed alongside: `20260911-0900` — the fast-lane append now exists in three places.
