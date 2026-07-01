---
id: m-sf3
slug: simplify-codereview-finisher-gate
depends_on: []
owns:
  - skills/threadmill/SKILL.md
---
## Scope
Add a REQUIRED finisher gate to Phase 5 of `skills/threadmill/SKILL.md` so an agent always runs
`/simplify` then `/code-review` (fixing Critical/Important findings) BEFORE it pushes and opens a PR.
Today Phase 5 (SKILL.md:187) goes straight push → open PR → CI with no self-review step. Two edits:
(a) insert the finisher before "push the feature branch … open a PR"; (b) reconcile the contradiction
at SKILL.md:268 ("Does not run billed user-only tools e.g. /code-review ultra") so the no-auto-BILLED-
ultra rule survives while standard `/simplify` + `/code-review` become a mandatory finisher.

## Done when
`rg "/simplify" skills/threadmill/SKILL.md` shows the finisher in Phase 5 ordered before push/open-PR
("/simplify → /code-review (fix Critical/Important) → THEN push + open PR"), and line ~268 reads so
that auto-running the BILLED `/code-review ultra` is still forbidden while standard `/simplify` +
`/code-review` are explicitly REQUIRED — the two statements no longer contradict.

## Out of scope
- Adding `receiving-code-review` to the delegation list or the comment step — that is m-sf2.
- Auto-running `/code-review ultra` or any billed cloud-tier review — the gate uses only the standard
  (non-billed) `/simplify` + `/code-review`; the ultra prohibition stays intact.
- Changing the three-part definition of done (checks green / comments addressed / approved) or the CI
  polling loop.
- Editing `skills/threadmill-save/**`, the alias mirrors, or `field.yml` push-policy semantics.
- Regenerating aliases — m-sf4 owns that after the SKILL.md body settles.

## Expected coordination
`skills/threadmill/SKILL.md` is SHARED. m-sf2 edits the same Phase-5 block (line 191 comment step +
the delegation list at 12-16) and the `broadcast-save` area also edits this file. Both m-sf3 edits
(the Phase-5 finisher near line 187 and the invariant at line 268) sit in regions m-sf2 / broadcast-
save also touch. Sequence them under ONE executor or via `depends_on` so only a single milestone holds
`skills/threadmill/SKILL.md` at any moment. Re-`rg` the anchor strings ("push the feature branch",
"billed user-only tools") before applying — line numbers drift as sibling edits land.
