---
id: tz6
slug: the-run-knows-its-own-budget
area: limits
depends_on:
  - tz3
owns:
  - skills/threadmill/bin/safe-run.mjs
  - skills/threadmill/bin/safe-beat.mjs
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/panel/**
  - skills/threadmill/references/safe-protocol.md
done_when: The orchestrator can answer, at any moment and from committed state, how much of the five-hour and weekly budget this machine has spent and when the current window resets — the exact `resetsAt` and `rateLimitType` taken from the harness's own `quotaLimits` object when a rejection has occurred, and a rolling token total summed from the session and member transcripts otherwise, labelled as the estimate it is; the figure and the projection are visible in the status table's header and the panel; and a rejection is recorded in the record as a first-class event (when, which limit, when it resets) instead of being parsed out of an error string by whoever notices.
cites:
  - "operator 2026-09-11 — the Threadmill has to monitor the session and weekly limit"
  - "run:clear-the-shelf — three parked waves; the reset time was read out of an error message by hand each time"
---
## Scope

Run `clear-the-shelf` was killed by the five-hour limit three times, and run `traktor-zero` inherited
the lesson as a hand-written concurrency cap. Each time the orchestrator learned the reset time by
reading it out of an error string. The harness already says it properly.

**The structured source, verified before this milestone was written.** A rejected request's transcript
line carries:

```json
"quotaLimits": { "status": "rejected", "resetsAt": 1789130400,
                 "rateLimitType": "five_hour", "isUsingOverage": false }
```

`resetsAt` is a unix epoch and `rateLimitType` distinguishes the five-hour window from the weekly one.
That is exact — but it exists only AFTER a rejection. So:

- **The measured half:** on rejection, record the event in the record (`run.json` or a small ledger):
  when, which limit, `resetsAt`. A parked run then schedules its revival from a number, not from a
  human reading a sentence.
- **The estimated half:** "are we heading into it" is the orchestrator's own arithmetic — sum billed
  tokens (`input + cache_read + cache_creation + output`) per rolling five-hour window across this
  machine's session and member transcripts. Measured on the session that asked for this feature:
  364.8M tokens over 13 hours, 65.9M in a single hour, 109.5M in the last five. **Label it an
  estimate** (1404's discipline) and never present it as the remaining budget.
- **Calibration, if it is cheap:** five rejections are already recorded in that session's transcript
  with distinct reset epochs. The tokens that fit in a window before each "no" bound the ceiling. If
  the numbers are noisy, say so and ship the burn rate without a percentage rather than invent one.
- **Surface it** where the orchestrator already looks: the status table header and the panel.

## Out of scope

- Per-agent context fill — `tz5` owns the whole fill chain.
- Throttling or refusing dispatches automatically: this milestone MEASURES and WARNS. A cap that stops
  work is a product decision the operator has not made.
- Anything that phones home; every number comes from this machine's own files.
- Changing how a parked run is revived (`/threadmill-resume` already does it) — only give it a number.

## Expected coordination

`tz5` owns the fill chain and `panel-metrics.mjs`; you own the quota side. You meet in the panel's
header and in `safe-table`'s — agree the line's shape on a thread instead of both editing it. `tz3`
hands you `safe-beat.mjs` and the panel; read its notes.
