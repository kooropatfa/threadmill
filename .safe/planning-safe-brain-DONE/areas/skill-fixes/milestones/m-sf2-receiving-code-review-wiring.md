---
id: m-sf2
slug: receiving-code-review-wiring
depends_on: []
owns:
  - skills/threadmill/SKILL.md
---
## Scope
Wire `superpowers:receiving-code-review` into `skills/threadmill/SKILL.md` so Phase 5's standing
obligation "every review comment is read and addressed" finally says HOW, not just WHAT. Two edits:
(a) add `receiving-code-review` to the `superpowers:*` delegation list (SKILL.md:12-16, currently
worktrees/plans/subagent/finishing/debugging/skill-edits); (b) in the Phase-5 comment-handling step
(SKILL.md:191, "Every review comment is read and addressed") delegate the per-comment verify-then-act
discipline to `superpowers:receiving-code-review` instead of leaving it implicit.

## Done when
`rg "receiving-code-review" skills/threadmill/SKILL.md` shows it in BOTH the delegation list
(~line 12-16) AND the Phase-5 comment step (~line 191), and the Phase-5 step names it as the skill
governing how each comment is evaluated (verify before implementing) rather than only restating that
comments must be addressed.

## Out of scope
- Editing the comment-enumeration tooling (`gh pr view --json reviews,comments`, `gh api .../comments`)
  — the HOW-to-fetch stays; only the HOW-to-evaluate gains the skill reference.
- The `/simplify` + `/code-review` finisher gate and the line-268 billed-tools invariant — that is
  m-sf3's territory; do not touch line 268 here.
- Changing the three-part definition of done (SKILL.md:189-196) or the polling loop.
- Editing `skills/threadmill-save/**` or any alias mirror.
- Regenerating aliases — m-sf4 reruns the generator after the SKILL.md body settles.

## Expected coordination
`skills/threadmill/SKILL.md` is a SHARED file: m-sf3 (finisher gate) edits the SAME Phase-5 region
(lines 187-196 + line 268), and the separate `broadcast-save` area also edits this file (Phase 1 /
panel save-baton path). Sequence to avoid collision: give m-sf2, m-sf3 and the broadcast-save
SKILL.md milestone the SAME executor (one owner serializes the edits), OR chain them via `depends_on`
so only one touches `skills/threadmill/SKILL.md` at a time. Line numbers WILL drift as edits land —
re-`rg` the anchor strings ("delegates to `superpowers:*`", "Every review comment is read") before
applying, do not trust the pinned numbers blindly.
