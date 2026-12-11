# The orchestrator must monitor and cap its own context fill

**Reported:** 2026-12-11, from a long hooper-api run (orchestrator = the main Claude Code session).
Operator's words: "monitor the context so it doesn't fill - it overflows lately and you don't control it."
**Severity:** the orchestrator is the one agent whose loss costs the whole run. When its context
overflows mid-run, in-flight dispatch state, merge-train order and PR-monitoring knowledge live only
in a window that is about to be dropped. Peasants have a fill meter and a save move; the
orchestrator has the same tools but nothing makes it use them.
**Status:** proposed here - five acceptance criteria below.

## What happened

One main session carried, in a single day:

- a live AWS release (a demo pool environment),
- a cross-repo planning run (`/t-pp`) and the dispatch of 8+ background Peasants across two repos,
- a merge train,
- Slack coordination,
- continuous PR monitoring.

Every Peasant completion notification, every Peasant report (often 40-80 lines), every CI or log
read and every screenshot landed in the orchestrator's context. None of it was summarized on the
way in. The session ran out of context during the run.

## Root cause

The skill already has the fill signals: `panel-metrics.mjs --report --fill`, the ~75% / ~95%
thresholds, and `/threadmill-scr` (save -> `/clear` -> resume). They are written for Peasants.
Three gaps remain for the orchestrator:

1. **Nothing makes the orchestrator measure its own fill.** The thresholds are inert until a real
   figure is reported, and the orchestrator has no step that says "check yourself on each wakeup".
   Its own ingest rate is also the highest in the run.
2. **Peasant reports are unbounded.** Completion output is whatever the Peasant chose to write.
3. **Raw CI/log/poll output is pasted into the orchestrator.** A single `gh run view --log` can
   outweigh an entire Peasant report.

A fourth, related pressure: usage limits were also a concern in the same run, because every role
(orchestrator, planners, Peasants) ran on the same expensive model.

## Acceptance criteria

1. **Orchestrator self-check on every wakeup and notification.** The orchestrator estimates its own
   context fill (the harness figure when exposed, otherwise a conservative estimate from turns and
   large tool results). At **~60%** it writes the handoff to the safe and recommends `/t-scr` to the
   user. At **~80%** it **refuses new dispatches** until the handoff is saved and the session has
   been cleared or resumed. The check is a numbered step in the wakeup routine (next to the
   status-table render), not prose advice, and it reports through
   `panel-metrics.mjs --report --id threadmill --fill <0..1>` so the dashboard's orchestrator meter
   is fed with a real value.
2. **Hard size budget for Peasant final reports.** At most **15 lines** (configurable). Detail goes
   to a committed file in the safe (for example `<SAFE>/reports/<id>.md`); the report names that
   path and the orchestrator reads it only on demand. A report over budget is bounced back to the
   Peasant to shorten, not absorbed.
3. **No raw CI/log/poll output in the orchestrator.** CI, job-log and polling output is summarized
   by the Peasant that owns the work, or by a cheap subagent, and only the verdict plus the failing
   lines (a few, quoted) reach the orchestrator. The same rule covers screenshots: describe, don't
   paste.
4. **Model-cost policy knob.** A `field.yml` setting (for example `models.peasants`,
   `models.planners`, `models.orchestrator`) whose default puts Peasants and planners on a cheaper
   model and has the orchestrator escalate only when needed. Documented in the config schema so it
   shows in `field-config.mjs --schema`.
5. **A regression check or a worked example of saving before overflow.** Either a selftest that
   feeds the wakeup routine a rising fill series and asserts: handoff written and `/t-scr`
   recommended at 60%, dispatch refused at 80%; or, at minimum, a doc example (transcript or
   fixture) showing the orchestrator saving before overflow. A change to the self-check that stops
   it firing must fail that check.

## Out of scope

- Changing how `/clear` or `/threadmill-scr` work. They are correct; they are just not triggered.
- Peasant-side fill handling (already covered by decision 1404 and `references/peasant-comms.md`).
- Picking specific model names. The knob carries the policy; the default values are the
  maintainers' call.

## Done when

An orchestrator running a multi-Peasant, multi-repo run saves its handoff at ~60% fill and refuses
new dispatches at ~80% without the operator asking, Peasant reports arrive within the line budget,
and criterion 5's check fails if the self-check is removed.
