---
id: f6
slug: save-skill-and-distillate
depends_on:
  - f7
owns:
  - skills/threadmill-save/SKILL.md
  - skills/threadmill-save/references/handoffs.md
  - skills/threadmill/references/handoffs.md
done_when: threadmill-save's plan-mode guard enforces persist-or-no-clear with the escalate-to-exit rule, scr emits the full copy-paste /threadmill-resume block, the handoff carries the accumulated `## Run distillate` (what broke/how fixed/not-yet-recorded), and it ships to the bound Brain once at run-end via an ask-once-default-yes capture PR.
---
## Scope
Single owner for the whole `threadmill-save` skill plus the handoff contract. (1) B1 — make a durable `.safe/` write a PRECONDITION of `/clear` (cannot persist → escalate to exit plan mode), and make scr emit the full copy-paste `/threadmill-resume` block (B1 artifact verbatim); (2) handoff and every scr accumulate a clear-safe `## Run distillate` (what broke / fixed / not-yet-recorded); (3) at run-end ship it to the bound Brain via a `source: other` capture PR, ask-once-default-yes (0202, 0203).

## Done when
The guard enforces persist-or-no-clear with escalate-to-exit, scr emits the full copy-paste resume block, the handoff carries the accumulated distillate, and it ships to the bound Brain once at run-end via an ask-once capture PR.

## Out of scope
- threadmill/SKILL.md edits (f5).
- The field.yml `brain.choice` binding read (f7 provides it; this only gates on it).
- The new `automation_learnings` category PR to kooropatfa/brain (f9).
- Per-scr Brain PRs (rejected — 0202 run-finish-only).

## Expected coordination
Consolidates m-sf1 + m-bb1 + m-bb2 (all under threadmill-save). Gated on f7's `brain.choice` binding (distillate ships only when a Brain is bound). The B1 artifact at areas/skill-fixes/artifacts/b1-save-guard-and-resume-block.md is the drop-in text.
