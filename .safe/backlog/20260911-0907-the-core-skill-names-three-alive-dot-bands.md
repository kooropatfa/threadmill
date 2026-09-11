---
id: 20260911-0907-the-core-skill-names-three-alive-dot-bands
title: "threadmill/SKILL.md's status-clock summary names green/yellow/red; cs2 added a fourth band, I"
status: fixed
fixed_by: "cs13"
type: defect
priority: low
created: 2026-09-11T09:07:00Z
updated: 2026-09-11T13:28:18Z
origin: "run:clear-the-shelf · found by cs11 while documenting cs2's band in peasant-comms.md + threadmill-report (its owns); SKILL.md is in no member's owns this wave"
cites: ["thread:2026-09-11-0148-threadmill-asks-cs2-idle-member-painted-red", "commit:3ada986"]
---
# The core runbook lists three bands where the table renders four

## Repro

```sh
rg -n 'the alive-dot is the tree' skills/threadmill/SKILL.md   # green / yellow / red — no I
rg -n 'IDLE: "I"' skills/threadmill/bin/safe-table.mjs          # the fourth band cs2 added (3ada986, S85e-cs2)
```

cs2 gave a never-dispatched member its own display band `I` — the seed `status: idle` with no launch
evidence renders `I`, not R, because "all three clocks stale" is vacuously true of a member that
never ran. cs11 recorded it in `references/peasant-comms.md` (the alive-dot list) and in
`skills/threadmill-report/SKILL.md` (its legend). The same enumeration in `skills/threadmill/SKILL.md`
("Three status clocks" → the monitoring paragraph: "the alive-dot is the tree's verdict class: green
= working/announced, yellow = suspect, red = presumed dead or hung") still names three. Not false in
what it says, but a reader who sees `I` in the table finds no word for it in the runbook.

## Proposed fix

One clause after "red = presumed dead or hung": "; `I` = never dispatched — no launch evidence, so
never dead (and not live either)", pointing at `references/peasant-comms.md` for the rest.

## Out of scope

- `peasant-comms.md` and `threadmill-report/SKILL.md` — already done (cs11).
- `safe-table.mjs`'s band logic — cs2's, correct, pinned by S85e-cs2.
- The skill's frontmatter trigger phrases (R5 — untouchable).

## Resolution — cs13, run clear-the-shelf (2026-09-11T13:28:18Z)

Fixed by `cs13` (`b173966`), collected at `f788597` — one clause in `threadmill/SKILL.md`'s BODY names the fourth band `I`. Frontmatter and every `/traktor-*` trigger phrase untouched (R5); S90 green.
