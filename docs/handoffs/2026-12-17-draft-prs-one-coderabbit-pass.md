# Handoff — milestone PRs are drafts; one external AI review per chain

> **For the agent working on the Threadmill skill.** This is a PROPOSAL, not an engine change: it
> names the files and sections where each change would go. Do not treat it as already decided beyond
> the rule in section 2 (decided by the operator, 2026-12-17). Nothing in `skills/` is edited by this PR.

## 1. Problem (what happened)

An overnight multi-agent run (a downstream project, not this repo) burned the team's CodeRabbit
weekly fair-usage quota:

- **27 ready stacked PRs.** Every milestone PR was opened ready for review.
- Each was **retargeted to master** so CI would run, so each PR showed its whole chain as its diff:
  **1269 files in total** across the PRs, far over CodeRabbit's 300-file review limit.
- A **loop requested reviews one by one** (`@coderabbitai full review` per PR).

Result: the quota was gone, and the reviews that did run covered no coherent diff. The skill today
tells every Peasant to open a PR in Phase 5 and treats bot comments as part of the definition of done,
so a fan-out of N milestones produces N external reviews by construction.

## 2. The rule (decided by the operator)

When agents work in parallel or in stacked chains, every milestone/intermediate PR is opened as a
**draft** (`gh pr create --draft`; CI still runs on drafts, CodeRabbit skips them). Only the **top PR
of each chain** (the integration PR that contains the whole chain) is marked ready, and only after the
orchestrator ran its own `/simplify` and `/code-review` over the whole combined diff. That is the ONE
external AI review pass per chain. Nobody else posts `@coderabbitai full review`; review requests are
never looped. Keep a review under CodeRabbit's 300-file limit.

## 3. Proposal for the engine and skills

(a) **Milestone PRs are drafts.** Peasant brief templates, and `references/launch-modes.md`, instruct
`gh pr create --draft` for every milestone PR. Where: `skills/threadmill/SKILL.md` → *Phase 5 — Push +
open PR + monitor CI* ("open a PR if none exists"), and `references/launch-modes.md` → *The wave
runbook (Threadmill)* and the brief-mandate sections (*The peasant MUST commit*, and the
dispatch-bookkeeping list (a)-(d)) as the place the brief text is specified. Add the draft
instruction there, with the reason attached (quota), in the imperative.

(b) **The top PR is the only ready PR.** The orchestrator flow says: the integration (top) PR is the
only one marked ready, after `/simplify` + `/code-review` over the combined diff, then exactly one
external AI review. Where: `SKILL.md` Phase 5 "Required finisher" paragraph (today it applies per
branch; say that for a Peasant's draft PR the finisher is still run, but the external review is
deferred to the top PR) and `references/launch-modes.md` → *Optional pre-PR gate* (`workflow.pr_gate`,
also in `references/field-yml-schema.md` lines 27 and 313): run the gate on the integration PR over
the whole diff. The per-milestone finish ritual lives in Phase 5; add a short "chain" paragraph.

(c) **Stacked chains.** CI via base master on drafts is fine, but intermediates are never marked
ready. Where: `references/launch-modes.md` → *Collecting a milestone* (the retarget/collect step) and
the Phase 5 "Definition of done" list in `SKILL.md`: condition 2 (every review comment addressed) and
3 (approved) apply to the top PR; for a draft intermediate PR "done" means green CI plus merged into
the chain, since no external reviewer is expected to comment on it.

(d) **Size check.** Before marking the top PR ready, run `git diff --stat base...top` (early, at plan
time, and again before ready) and compare against the reviewer's file limit (CodeRabbit: 300). If
over, split the chain into phase-sized integration PRs, each its own top PR. Where: `launch-modes.md`
*The wave runbook* (wave planning) and `SKILL.md` Phase 5. Make the limit a `field.yml` knob (for
example `workflow.review_file_limit: 300`), documented in `references/field-yml-schema.md`.

(e) **Never automate repeated review requests.** Add to `SKILL.md` → *What this skill explicitly does
NOT do* (it already lists `/code-review ultra` as user-invoked; add `@coderabbitai full review` and any
loop that re-requests reviews). A Peasant or orchestrator may request at most one, on the top PR.

## 4. Open questions for the fixing run

- Whether a repo without a bot reviewer needs any of this: probably the draft default is harmless, but
  make it conditional on `field.yml` declaring an external reviewer if that is cheaper.
- Whether `bin/` tooling that opens PRs (rather than prose briefs) needs a `--draft` flag; grep it
  during the run.

## 5. Acceptance

A fresh multi-milestone run opens every milestone PR as a draft, marks only the integration PR ready,
posts no review-request comments from agents, and records the file count of the top diff.
