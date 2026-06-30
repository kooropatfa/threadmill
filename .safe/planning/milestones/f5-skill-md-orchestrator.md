---
id: f5
slug: skill-md-orchestrator
depends_on:
  - f1
  - f7
  - f8
owns:
  - skills/threadmill/SKILL.md
  - skills/threadmill/references/peasant-comms.md
  - skills/threadmill/references/field-yml-schema.md
done_when: SKILL.md carries all five orchestrator edits — Phase-1 ask-once Brain question, Phase-5 receiving-code-review wiring, Phase-5 simplify+code-review finisher gate (with the line-268 reconcile), the going-down broadcast-save instruction, and the safe-branch worktree-create note — and `rg` confirms each.
---
## Scope
Single owner for every `skills/threadmill/SKILL.md` edit. Apply five changes: (1) Phase-1 ask-once solo-vs-Brain question that first explains the Brain and persists to `field.yml brain.choice` (0301); (2) Phase-5 wire `superpowers:receiving-code-review` into the delegation list and comment-handling step; (3) Phase-5 required `/simplify`→`/code-review` finisher before a PR, reconciling the line-268 no-auto-billed-ultra contradiction; (4) the going-down broadcast-save instruction (enumerate live Peasants, broadcast, ack policy 0401-0404); (5) document the `safe`-branch worktree-create line.

## Done when
SKILL.md carries all five orchestrator edits and `rg` confirms each (Brain ask, receiving-code-review in delegation+Phase5, finisher gate + reconcile, broadcast-save, worktree note).

## Out of scope
- The wire-level broadcast mechanism (f8 owns ledger-write.mjs + protocol refs).
- The field.yml `brain.choice` writer in field-config.mjs (f7).
- threadmill-save/SKILL.md edits (f6).
- The distillate snapshot mechanism (f6).

## Expected coordination
Consolidates m-bs1 + m-bbs1 + m-bb3(prose) + m-sf2 + m-sf3 + m-sb1(doc) — all touched SKILL.md. Depends on f7 (brain.choice key it references), f8 (the broadcast wire its instruction invokes), f1 (the worktree it documents). The Brain cross-machine snapshot's user-facing wording lives here; its mechanism is f6.
