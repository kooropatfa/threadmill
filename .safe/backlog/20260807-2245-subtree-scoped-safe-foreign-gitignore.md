---
id: 20260807-2245-subtree-scoped-safe-foreign-gitignore
title: "PR #27 fix 3 — subtree-scoped safe + gitignore of foreign safe subtrees"
status: rejected
resolution: superseded
decided_by: "user, 2026-09-11 (answer to human-escalations/2026-09-11-0720)"
tracked_by: "cs10 (decision RFC — the gitignore half collides with the locked \"fork-time ritual, not a gitignore\" stance)"
type: task
origin: "run:repair/comprehensive · milestone:rf3 · decision:1004 (absorb-into-B; fix 3 deferred) · pr:27 · rfc:docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md"
priority: low
created: 2026-08-07T22:45:00Z
updated: 2026-09-11T08:19:30Z
cites: ["decision:1004"]
---
# PR #27 fix 3 — subtree-scoped safe + gitignore of foreign safe subtrees

## Context

PR #27 (`docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md`, branch
`fix/safe-cross-branch-leak-guard`) reports a live field failure: a completed run's safe, committed
on its own run branch and merged toward `main`, leaked onto every branch forked from `main`; a
brand-new unrelated run was then **blocked** because the inherited foreign `run.json` held the write
path hostage (`safe-write.mjs` died at the base-branch check), and hand-fixing `run.json` did not
stick because the tool restored the committed foreign copy.

The RFC proposes three fixes. Decision 1004 (`absorb-into-B`, confirmed) routed **fix 1** (write-side
leak guard — refuse to commit the safe from a checkout that classifies INHERITED, printing the
classifier's `cd_hint`) and **fix 2** (explicit `LEDGER_BASE`/`SAFE_BASE` wins over an inherited
`run.json`; the operator's correction sticks) into milestone rb4, and explicitly deferred **fix 3**
to this ticket: *"Fix 3 (subtree-scoped Safe + gitignore of foreign subtrees): exceeds this run's
locked scope → rf3 files it as a `<SAFE>/backlog/` ticket."* rb4's `out_of_scope` repeats the
deferral.

Fix 3 is belt-and-suspenders, not the primary defense: with fixes 1+2 shipped, an inherited record
is already refused at write time and an explicit base already unblocks a legitimate run. Fix 3
attacks the remaining half — an inherited record is still *present and authoritative-looking* to
every reader on the forked branch.

The leak is not hypothetical in this repository either: the §7.1 assessment
(`docs/rfcs/2026-07-11-safe-architecture-assessment.md` §4.2) records that `gh/main` carries a
tracked `.ledger/` tree belonging to run `v9-panel-safe-context`
(`base_branch: traktor-v7-smooth-chat-rebrand`), pushed to its run branch by the write path and
carried onto `main` by a merge.

## Proposed approach

From the RFC (`…leak-write-guard.md:81-85`), to be designed — not prescribed — by whoever takes
this:

- **Subtree-scoped safe:** one run writes only under its own subtree (the RFC's sketch:
  `.safe/planning-<slug>/` plus its own `run.json`), so two runs' records can coexist in one tree
  without either claiming to be *the* record.
- **Gitignore of foreign safe subtrees on non-run branches**, so an inherited record is **inert**
  rather than authoritative — it is visible history, never a live record another run's tooling
  consults.

Constraints any design must respect:

- The safe stays **intentionally git-tracked** — that is the "everything committed + restartable"
  invariant, and the RFC affirms it. Gitignoring the *own* record is the rejected anti-pattern
  (decision 0102 option C).
- `<SAFE>` is resolved by the tooling; no literal path may be hardcoded in agents, docs or panels
  (`references/backlog.md`, resolver in `safe-write.mjs`).
- Two sibling mechanisms are being built by run `comprehensive-repair` and must be composed with,
  not duplicated: the fork-time archival ritual (milestone rb3 — a "Forking off a run branch"
  section of `references/safe-protocol.md` using the decision-1001 `*-INHERITED` archive names) and
  the ownership classifier (milestone rb2 — `safe-ownership.mjs`, decision 1001), which rb4's
  write-side guard consumes. Check their landed state before designing; neither existed at
  `c7b21c1`, when this ticket was filed.
- Migration for existing single-subtree records must be one-time and blob-preserving (`git mv`,
  like `--migrate-legacy` / `--migrate-ledger`), and must not rewrite historical run records
  (decision 1202).

## Done when

A fresh run started in a checkout that inherited another run's committed safe finds that foreign
record inert — the new run reads and writes only its own subtree, no tooling treats the foreign
`run.json` as authoritative, and the behavior is pinned by a selftest case alongside the
decision-1004 guard cases.

## Out of scope

- Fixes 1 and 2 of the RFC — shipped by milestone rb4 in run `comprehensive-repair`.
- Rewriting or deleting any already-leaked historical record (decisions 1202/1203 — content moves
  verbatim, `.ledger.bak/` stays).

## Decision pending — cs10, run clear-the-shelf (2026-09-11T07:15:16Z)

**Not fixed, and deliberately so — this ticket ends in a human decision, which is the whole point of milestone `cs10`.** The RFC is `docs/rfcs/2026-09-11-subtree-scoped-safe.md` (525 lines, 4 atomic commits, ZERO `UNVERIFIED:` markers; every `file:line` re-pinned on the run branch because cs10's fork point predated cs1 and cs3). Recommendation: **`close-superseded`** — close fix 3, keep the record one-per-checkout and tracked, keep the stance, and file the one measured remainder as its own ticket. Three reasons the RFC establishes with measurements rather than argument: (a) the ticket's premise no longer holds — an inherited record is authoritative-looking to exactly ONE reader today, not "every reader", and that reader's fix is one import; (b) **the gitignore half cannot do the job at all** — `main`'s `.safe/` is TRACKED, and git consults ignore rules only for untracked paths, so a `.gitignore` leaves the leaked record exactly where it is; making it inert would need `git rm --cached`, which the ticket itself rules out under decisions 1202/1203. It buys nothing and costs a locked stance; (c) the subtree half is overtaken by cs1's opener, which reaches the same outcome through `planning/archive/v<N>-<run_id>/`. **Status stays `open` pending the user's answer** — the orchestrator does not get to close a ticket by agreeing with its own run's RFC. Escalation filed under `human-escalations/`.

_(This cs10 section was first appended to `20260807-2245-safe-branch-model-doc-drift.md` by the orchestrator's prefix lookup — two tickets share the `20260807-2245` prefix — and is moved here, verbatim, in the same commit that restores that ticket.)_

## Decision — the user, 2026-09-11T08:19:30Z

**Closed as superseded (`close-superseded`), on the user's explicit answer** to
`human-escalations/2026-09-11-0720-subtree-scoped-safe-decision.md`. The record stays one-per-checkout
and tracked; the locked stance ("the remedy is the fork-time ritual, not a gitignore") stands. Fix 3 is
not built. The record of the decision is `docs/rfcs/2026-09-11-subtree-scoped-safe.md` (cs10).

Why, briefly — the RFC carries the measurements:
- **The gitignore half is inert, not just stance-colliding:** `main`'s `.safe/` is TRACKED and git
  applies ignore rules only to untracked paths; only `git rm --cached` would help, and this ticket
  itself rules that out (decisions 1202/1203).
- **The subtree half buys one unique capability — two LIVE runs in one checkout — which decision 0701
  already declined, deliberately and not as a knob** (`references/launch-modes.md:400`). Its purpose,
  two runs' records coexisting in one tree with one live, is already delivered by
  `planning/archive/v<N>-<run_id>/` and now by cs1's `--run --open`.
- The premise shrank: an inherited record is authoritative-looking to exactly ONE reader today.

**The condition that keeps this honest** (why "close" is not "ignore"): the class re-opens whenever a
new reader presents a record without asking the classifier. That is milestone `cs12` of this run —
`safe-table` asks (backlog `20260911-0715`), and `references/safe-protocol.md` gains the norm that any
record reader asks the classifier before presenting a record as the run.

**If decision 0701 is ever reversed** (real concurrent runs per checkout), the right shape is option B
(subtree-scoped, NO gitignore) — never C — and the migration mechanics are already proven by the opener.
