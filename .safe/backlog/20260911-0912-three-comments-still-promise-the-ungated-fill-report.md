---
id: 20260911-0912-three-comments-still-promise-the-ungated-fill-report
title: "Three code comments still say the fill report fires on EVERY beat; since cs7 it fires only with an off-model signal"
status: fixed
fixed_by: "cs13"
type: defect
priority: low
created: 2026-09-11T09:12:00Z
updated: 2026-09-11T13:28:18Z
origin: "run:clear-the-shelf · found by cs11 sweeping for the promise after applying cs7's peasant-comms wording (thread 2026-09-11-0642); none of the files is cs11's"
cites: ["thread:2026-09-11-0642-cs7-asks-threadmill-peasant-comms-fill-wording", "backlog:20260812-0200"]
---
# The gate won in the contract, and three comments did not hear

## Repro

```sh
rg -n 'fires on EVERY beat|fires panel-metrics.mjs on every beat' skills/threadmill/bin/
# safe-beat.mjs:106     the --report-fill no-op alias: "the context-fill report fires on EVERY beat (see below)"
# safe-selftest.mjs:3187/3192   S61's comment AND its check title: "report fires on EVERY beat"
# safe-selftest.mjs:4771        S88: "safe-beat fires panel-metrics.mjs on every beat"
```

cs7 decided the fill-signal GATE is the contract (`hasFillSignal` in safe-beat.mjs: a beat appends a
metrics point only when `CONTEXT_FILL`, or `CONTEXT_TOKENS_USED` + `CONTEXT_WINDOW`, is set), made
safe-beat's contract comment and threadmill/SKILL.md say so, and S87f-cs7 pins those two; cs11 applied
the same wording to peasant-comms.md. S87f's FALSE_PROMISE regex does not match "fires on EVERY beat",
so these three survived. S61 and S88 still PASS — both set `CONTEXT_FILL`, so they exercise the gated
path — only their words are wrong; a reader of S61's title learns the opposite of the contract.

## Proposed fix

Reword the three to the gate ("fires on every beat that carries an off-model fill signal"; S61's title
likewise) and add `fires on EVERY beat` to S87f-cs7's FALSE_PROMISE, scanning safe-beat.mjs and
safe-selftest.mjs's comments — or accept that the test file is out of the scan and fix it by hand.

## Out of scope

- The gate itself and decision 1404 (cs7's, settled).
- peasant-comms.md and threadmill/SKILL.md (already state the gate).
- safe-beat.mjs's refusal message for the legacy orchestrator id (true under R5).

## Resolution — cs13, run clear-the-shelf (2026-09-11T13:28:18Z)

Fixed by `cs13` (`d29542a`, `c23817f`, and `c5c7000` for a half-comment rr5 stranded), collected at `f788597`. The three sites (`safe-beat.mjs:~106`, S61's comment and title, S88's comment) now state cs7's fill-signal gate; `S121-cs13` keeps the ungated promise out of `bin/` (red on exactly the ticket's sites).
