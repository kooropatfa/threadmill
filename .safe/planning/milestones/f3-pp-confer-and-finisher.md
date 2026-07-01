---
id: f3
slug: pp-confer-and-finisher
depends_on:
  - f1
  - f2
owns:
  - skills/threadmill-parallel-planning/SKILL.md
done_when: pp SKILL.md has a confer-first phase (P1.5) that ASK-ONCE-gates a bound second model, opens a confer over the whole approach before decompose, stamps F2's confer_id on CONSENSUS, marks review-ready, AND a required /simplify + /code-review finisher at P6; rg confirms both (grep confer + grep simplify each >0).
---
## Scope
Single owner for pp SKILL.md. (a) Add a P1.5 confer-first phase: when a 2nd model is bound, ASK ONCE (mirror /threadmill:180 — never silently fire a foreign CLI) then open `/threadmill-confer` over the whole approach, decompose FROM it, on CONSENSUS stamp F2's `confer_id` + mark review-ready, leave not-ready on LOOPING/ESCALATE (0301/0302/0303). Make the gate a HARD step. (b) Add the D6 `/simplify`→`/code-review` finisher at P6 pre-handoff (0304).

## Done when
`rg` shows the P1.5 confer phase (ask-once, confer-first, stamps confer_id, consensus-gates review) AND the P6 finisher gate; `grep confer` and `grep simplify` in pp SKILL.md are both >0 (were 0).

## Out of scope
- mintGroupId / confer-record fields (F1).
- The confer_id schema + join (F2).
- The panel review-ready badge (F4).
- Reimplementing the confer contract (cite it, don't rewrite).

## Expected coordination
Consolidates m-u3 + m-u3b (both owned pp SKILL.md). Depends on F1 (mint) + F2 (the confer_id field it stamps). F4's badge reads the consensus/review-ready state this produces — but the badge is computed panel-side (0401), so F3 only needs to stamp confer_id, not a review_ready boolean.
