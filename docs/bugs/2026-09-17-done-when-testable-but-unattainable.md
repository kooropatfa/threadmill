# The sanity gate asks whether a `done_when` is testable, never whether it is attainable

**Reported:** 2026-09-17, from a 26-milestone Threadmill run on hooper-api (personalising a per-user
content queue). Two milestones hit it independently in the same run; a third only escaped because its
planner happened to write the problem into its own prose.
**Severity:** a Peasant is handed a contract it cannot fulfil without breaking the one-owner rule, and
discovers it only after doing the work. In the worse shape it also puts the integration branch red
across whole waves, which destroys the orchestrator's ability to tell a real regression from the
expected redness.
**Status:** proposed here — sanity gate point 9 (attainability) and a new `integrates_with:` key.

## What happened

**Shape A — the whole-repo predicate.** Milestone `wir1` renamed an app's slug. Its `done_when`
required `rg -il pitch app lib config db` to come back clean. Perfectly testable. But ~15 of the
files carrying that word are comment-only, and two of them sit in other milestones' `owns`
(`app/models/account.rb`, `app/services/today_contents/generator.rb`). The Peasant did the work,
then reported that its contract and the one-owner rule were in direct conflict and asked which to
break. It was right to ask, and the answer had to be an orchestrator amendment mid-run.

**Shape B — the breaking producer.** Milestone `gen1` changed `LineupWriter`'s signature. Its
`done_when` said *"full suite green at 100%"*; its own `out_of_scope` said *"Touching `Generator`,
`Backfill` or `Republish`; they adopt the new signature in gen3, gen4, gen5"* — three milestones two
waves later. Both cannot hold. The Peasant finished its own files (spec green, 42/42 lines covered),
ran the full suite, got **90 failures in nine files it does not own**, every one the same
`ArgumentError: missing keyword: :entries`, and stopped to ask rather than inventing a shim. The shim
it declined would have had to read `User.kept` — precisely the thing its `done_when` requires it to
disprove.

A third milestone, `sel4`, has the same shape and survived only because its planner wrote the red
window into the `done_when` as prose: *"fails nowhere except generator_spec, backfill_spec,
lineup_plan_spec and republish_spec, which gen3/gen4/gen5 convert in this same integration."* That is
a planner working around a missing feature, in a field the gate does not read.

## Root cause

**Gate point 5 asks "is this externally testable?" and nothing asks "can the agent that owns these
files make it true?"**

`rg -il pitch` is trivially testable. `bundle exec rspec` is trivially testable. Both range over the
*whole repository*, while `owns` grants authority over a slice of it. The gate validates the
predicate's observability and never its **attainability from the milestone's own authority**, so a
contract can be well-formed, checkable, and impossible at the same time.

Shape B has a second cause underneath that one. `depends_on` is a **start-order** relation: *I need
your output before I can begin.* A breaking interface change needs a different relation entirely —
**integration-order**: *I break you, so we must land together or the branch is red in between.* The
DAG cannot express it. So the producer is scheduled two waves before its consumers, is individually
"done", and is individually unmergeable. The orchestrator's only remedies are to accept a multi-wave
red integration branch (losing the ability to verify any wave in between) or to hold the branch back
by hand and remember why.

Both shapes are invisible to points 1-8: the ids are unique, `owns` is disjoint, the DAG is acyclic,
the `done_when`s are testable, the `out_of_scope` lists are long enough, the cites resolve.

## Proposed fix

**1. Sanity gate point 9 — attainability.** Every `done_when` predicate must be satisfiable by files
in the milestone's own `owns` plus the outputs of its `depends_on`. A predicate quantified over the
whole repo (`rg` over the tree, "no file contains X", "nothing references Y", and a bare "the full
suite is green" on a milestone that changes a shared interface) is refused unless it is scoped to the
milestone's own files or the breaking set is declared. This is a planner-time check, costs one
reading per milestone, and catches shape A outright.

**2. A new optional frontmatter key, `integrates_with:`** — a set of milestone ids that must merge as
ONE unit. It is deliberately NOT `depends_on`: that orders starts, this orders integration. The wave
planner keeps the set in a single integration unit; the orchestrator merges them together and runs
the suite on the MERGED result rather than per branch, which is where the 100% gate is honestly met.
It replaces the current practice of describing the red window in prose inside a `done_when`, where
no tool reads it and the next planner cannot learn from it.

With both, `gen1` would have carried `integrates_with: [gen3, gen4, gen5, sel4]`, been scheduled into
their integration unit from the start, and never produced a contract it could not meet. `wir1` would
have been refused at planning time with a message naming the two files outside its `owns`.
