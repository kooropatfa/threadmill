---
id: 0303-pp-hook-auto-when-bound-vs-ask-once
area: pp-hook
raised_by: plan-pp-hook
created: 2026-07-01T13:05:00Z
status: confirmed
recommended: ask-once-mirror-threadmill
chosen: ask-once-mirror-threadmill
confirmed_by: null
confirmed_at: null
affects_milestones: [m-u3]
artifact: null
options:
  - key: ask-once-mirror-threadmill
    label: Ask-once at P1.5 (mirror /threadmill ask_models_on_implement) when a model is bound
    tradeoff: reuses the exact conservative default already in /threadmill SKILL.md:180 — never fires a foreign CLI without consent; honors the same `ask_models_on_implement` / `review_plans` knobs; one prompt, then autonomous; matches the family's "never silently spawn a foreign model" rule; recommended
  - key: auto-when-bound
    label: Auto-open the confer whenever a second model is bound, no prompt
    tradeoff: fewer clicks and literally implements D1 "when a model is bound, planning STARTS from a confer"; but silently spawns a foreign CLI (heat/token cost, consent), diverging from /threadmill's ask-first pattern
---
## Decision
When a second model is bound, is the P1.5 confer AUTO (fires on bound) or ASK-ONCE (prompt the user first), and which field.yml knobs gate it?

## Why this matters now
m-u3's gate wording depends on this. The spec D1 says "when a model is bound, planning STARTS from a confer" (reads auto), but the existing /threadmill pattern (line 180) is deliberately ask-first. m-u3 must not contradict the sibling skill.

## Recommendation & assumption (planning proceeds under this)
Ask-once, mirroring `/threadmill`'s `ask_models_on_implement` gate (SKILL.md:180): at P1.5, if a participant is bound (`multi_agent.confer.default_participants` non-empty or a `--with`), ask the user (one AskUserQuestion) whether to open the approach-confer and with whom; accept → open; decline → proceed solo, plan review-ready immediately. This satisfies D1's intent (a model bound → confer offered as the default entry) without silently firing a foreign CLI. Reuse the same `ask_models_on_implement` (default true) / `review_plans` (auto path) knobs so pp and /threadmill behave identically. m-u3 scoped as ask-once.
