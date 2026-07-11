---
id: 1401
area: comms-fill
raised_by: plan-comms-fill
created: 2026-07-11T03:30:00Z
status: confirmed
recommended: A
chosen: A
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rg2]
title: "Rule for the dashboard recommendation: '/clear now' vs '/t-scr now'"
cites: ["§8.2"]
---

## Question

Spec §8.2 requires the fill alert to recommend "/clear now" vs "/t-scr now". `/t-scr`
(save→/clear→resume) is always safe but costs a handoff write; a bare `/clear` is free but lossy
unless a resume-ready record already exists. What rule does the panel use to pick the wording?

## Options

- **A (recommended): default "/t-scr now"; show "/clear now" only when the panel can SEE a fresh
  resume record** — `agents/<id>.json` has non-empty `resume.next_step` AND the record's fold
  timestamp is newer than the agent's latest material beat (cheap check off existing
  `/api/agent/detail`; approximates Area A's scr-audit structural checks read-only). At ≥95% the
  banner always leads with "/t-scr now".
- **B: always recommend "/t-scr now"**, never "/clear now" (simplest, zero false-safety risk, but
  ignores the spec's explicit two-option wording and burns handoff tokens on agents that just
  saved).
- **C: threshold-split — "/clear now" at 75%, "/t-scr now" at 95%** (rejected-by-analysis: at 75%
  an unsaved agent losing context is exactly the failure /t-scr exists to prevent; backwards).

## Impact if deferred

rg2 ships the alert with option B wording (safe default) and swaps the rule in one function when
confirmed.
