---
id: rc4
slug: durable-capture-contract
depends_on: ["rc3"]
owns:
  - "skills/threadmill/SKILL.md"
  - "docs/bugs/2026-07-04-durable-capture-must-be-automatic.md"
done_when: `rg -n 'transcript and .{0,2}/tmp.{0,2} are not records' skills/threadmill/SKILL.md` hits the durable-capture reflex rule in the autonomy contract (pattern tolerates inline-code backticks — the old exact pattern rejected idiomatic `/tmp` formatting); the self-remediation section names the tool-repo PR (writeup + fix + regression test) as the escalation for tooling bugs; the bug doc's header carries a 'Status: absorbed into SKILL.md contract' line.
cites:
  - "§9.1 — durable write in the same step that produces the artifact"
---

## Scope
Absorb the durable-capture meta-issue into the skill contract (§9.1). Add to SKILL.md's autonomy contract a durable-capture reflex rule: any bug, audit result, Artifact source, memory-derived rationale, or decision an agent produces is written to the durable tier (repo file + handoff entry; a tool-repo PR for tooling bugs) IN THE SAME STEP that produces it — automatically, never gated behind an ask-first prompt; the transcript and /tmp are not records. Extend self-remediation branch 1: a tooling-bug escalation is a PR with writeup + fix + regression test, not only a `human-escalations/` note. Add the end-of-run/save sweep sentence (uncommitted user-facing artifacts get committed at handoff time). Annotate the source bug doc as absorbed.

## Out of scope
- `references/handoffs.md` edits (cross-reference only — the handoff template surface belongs to area A's §1.1 work).
- Enforcement in the scr audit (`scr-audit.mjs` tmp-scratch WARN is area A's PR #22 implementation).
- Brain-capture mechanics and memory plumbing (existing contracts, unchanged).
- Retroactively sweeping past runs' transcripts for uncaptured artifacts.

## Expected coordination
Depends on rc3 (same-file chain on SKILL.md). The bug doc file arrives with area B's PR #21 merge — coordinate ordering via thread; if it hasn't landed when rc4 executes, materialize it verbatim from `git show pr/21:docs/bugs/2026-07-04-durable-capture-must-be-automatic.md`, which B's later merge then lands as identical content. Thread to area A: the sweep sentence names their scr Step-1.5 audit as its enforcement hook — wording should match their milestone.
