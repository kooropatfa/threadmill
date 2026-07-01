---
id: 0501-context-fill-report-fill-flag-fate
area: context-fill
raised_by: plan-context-fill
created: 2026-07-01T00:00:00Z
status: to-confirm                 # to-confirm | confirmed | rejected | superseded
recommended: no-op-alias           # planning proceeds under THIS until the user says otherwise
chosen: null                       # set by the user (batch review, or a hand-edit / teammate on GitHub)
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u5]
artifact: null
options:
  - key: no-op-alias
    label: Keep --report-fill as an accepted no-op flag
    tradeoff: back-compat safe (a live peasant or handoff prose still passing it won't crash the beat); tiny dead branch stays; recommended
  - key: remove
    label: Remove the --report-fill flag entirely
    tradeoff: cleaner CLI, but safe-beat.mjs then dies with "unknown arg: --report-fill" (exit 2) for any caller still passing it — a heartbeat regression
---
## Decision

Once `panel-metrics.mjs --report` fires on EVERY beat (dropping the opt-in gate), the `--report-fill`
flag is redundant. Do we keep it as an accepted no-op alias, or remove it?

## Why this matters now

`safe-beat.mjs` rejects any unknown `--` arg with exit 2 (`die("unknown arg: ...")`). A live peasant
process, a paste-command, or resume/handoff prose may still pass `--report-fill`. Removing the flag
turns that into a beat failure (a heartbeat regression); keeping it accepted keeps the beat healthy.
m-u5 scopes its parsing change around whichever we pick.

## Recommendation & assumption (planning proceeds under this)

Keep `--report-fill` as a recognized no-op alias (still set `opt.reportFill`, but the report now
fires unconditionally so the flag changes nothing). Zero crash risk, trivial to drop later. m-u5 is
scoped to keep the flag accepted and simply move the `panel-metrics --report` spawn out of the
`if (opt.reportFill)` guard so it runs on every beat.
