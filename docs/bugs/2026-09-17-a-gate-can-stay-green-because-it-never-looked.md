# A mutation campaign proves nothing unless the gate's reach covers the mutated artifact

**Reported:** 2026-09-17, from a 20-milestone Threadmill run on familyhub (invoicing through an
external provider into the Polish e-invoice system). **Three independent instances inside one day**,
in unrelated parts of the plan, each caught only because a Peasant ran the mutation and then looked
at the result instead of trusting it. Three in one run is the reason this is a contract problem and
not an anecdote.
**Severity:** a milestone ships with a guard that cannot fail. Worse than no guard, because the plan,
the PR and the orchestrator all record it as verified. The next person to touch that contract gets a
green run and no warning.
**Status:** proposed here — sanity gate point 10, and one sentence in the milestone template.

## The shape

First, the honest framing. Threadmill does not teach mutation campaigns at all - the word
"mutation" appears nowhere in either SKILL.md. The discipline that caught both instances below is a
house rule of the project being built (*"for each gate, name the one-line change after which the
gate MUST fail; a gate you cannot falsify is decoration"*), and it is a good one. This report argues
for adopting it, and for adopting it in a stronger form than the house rule itself had - because the
house rule only asks whether the **mutation** was applied, and never asks whether the **gate can see
the file the mutation touched**. Both instances slipped through the house rule as written; only a
Peasant looking at a surprising green caught them.

When the gate's reach does not cover the mutated artifact, the campaign runs, the mutation is
genuinely on disk, the gate genuinely executes, and the result is genuinely green. Every step looks
correct. The conclusion — "the guard works" — is false.

## Instance A: the gate's own runner discards the error class

A milestone added a column and needed the map that translates typed fields into row columns to stay
complete, because that map silently skips keys it does not know: a field added to the type but
forgotten in the map is written by nobody, and the column is empty in production forever while every
unit test that never crosses the store stays green.

The obvious guard is a compile-time constraint at the definition
(`as const satisfies Record<keyof Required<Patch>, string>`). It is the right thing to write. It is
also, on its own, invisible to the gate: this repo's `vitest.config.ts` sets
`typecheck.ignoreSourceErrors: true`, so a **definition-site** error is discarded by the very runner
the gate invokes. Deleting an entry from the map produced exactly the error the guard exists for, and
the gate stayed green.

What makes this instance worth writing down is that the project had already learned it once. The
header of that same config file carries the rule and the mutation that established it:

> A contract is gated exactly to the extent that an assertion in a `.test-d.ts` file pins it.
> A definition-site error is dropped. Therefore a new export added later, with no assertion,
> has NO GATE.

The knowledge existed, in the right file, written by someone who had measured it — and the next
person to write a guard nearly walked past it anyway, because nothing in the milestone contract asks
the question that would have surfaced it.

## Instance B: the gate's scope never included the file type

A different milestone's gate list ended with a repo-wide guard (`npm run check:no-emoji`) and the
milestone named its falsifying mutation: *"insert an emoji in the migration's header comment"*.

The Peasant applied it, confirmed it on disk with `git diff --stat`, ran the gate, and got exit 0.
Not a flaky run: that scanner walks `src/**` for `.ts`, `.tsx` and `.astro` and has said so in its
own header since it was written. It had never looked at a `.sql` file in its life. The Peasant then
did the one thing that turns a confusing result into a finding — it checked that the guard was alive
at all by putting the same emoji in a `.ts` file, where the gate failed correctly — and reported the
scope gap instead of quietly dropping the mutation as "doesn't apply".

Note what is and is not broken here. The scanner is behaving as designed and its scope may well be
the right scope. The defect is in the **milestone**: it listed a gate for an artifact the gate does
not cover, and named a mutation that could never fail. Without the campaign, that milestone would
have shipped claiming a guard it did not have.

## Instance C: the linter does not read the tree the milestone lives in

A third milestone owned five files, four of them under `supabase/functions/` - a Deno tree. Its gate
list included `npm run lint` and named an unused import as the falsifying mutation. The mutation left
lint green.

The Peasant took three runs to separate the readings, and the three are worth copying as a method:
the unused import in the Deno tree produced a run that **did not mention the file at all**, because
`eslint.config.mjs` ignores `supabase/functions/**` outright with the comment *"Deno runtime,
separate toolchain"*; the same import in a `src/` file **was** reported, but only as a warning under
a documented warn-baseline, so still exit 0; and a `@ts-ignore` in that same `src/` file exited 1.
So the gate is alive, the configuration is deliberate, and the guard simply does not reach four
fifths of what this milestone changed. The neither-typecheck-nor-tsc half matters too: an unused
import is invisible to both, so nothing else was covering it either.

This is the same shape as instance B with a different cause - there a file-type filter, here an
ignore list - and it is the one most likely to recur, because "run the linter" reads as universal
coverage in a way "run the emoji scanner" does not.

## Why the existing rules do not catch it

- **Point 5 (testable)** asks whether the predicate can be evaluated. All three gates evaluate fine.
- **Point 9 (attainable)** asks whether the milestone's own authority can make the predicate true.
  All three were attainable; the agent held every file involved.
- **The house mutation rule** asks for a change after which the gate must fail. Both milestones named
  one, and in instance B the named mutation was the one that could not fail. Threadmill has no such
  rule at all today, so a run that does not import the house convention has neither the weaker form
  nor the stronger one.

The missing question is narrower than all three and sits between them: **does the gate's reach
include the artifact the mutation touches?** Reach means the runner's include globs, its file-type
filter, and the diagnostics its configuration keeps rather than discards.

## Proposal

**Sanity gate, point 10 — reach.** For every gate a milestone lists, the milestone states the
artifact the gate examines and the mutation lands *in that artifact*. A gate whose named mutation
touches a file the gate does not read is refused at planning time. When a repo-wide guard is listed
for an artifact outside its scope, the milestone either scopes the gate down to something it does
cover, or widens the guard as declared work in its own `owns` — never lists it and hopes.

**Where it attaches in today's contract.** The per-milestone contract (SKILL.md, "safe-ready") has
no gate or mutation key - it has a one-sentence testable `done_when:`, and in practice that sentence
names the commands a Peasant runs. Point 10 therefore binds to `done_when`: when it names a command,
the milestone says which artifact that command reads, and that artifact is one the milestone
changes. No new key is required for the check to bite. If mutation campaigns are adopted as a
contract key later, the same rule reads naturally as "the mutation lands inside the artifact the
gate reads".

**For the Peasant runbook.** A mutation that leaves the gate green is a finding to report, never a
mutation to drop. Two readings fit that result and they are opposite: the guard is broken, or the
guard never looked. Distinguishing them costs one extra run — apply the same mutation somewhere the
gate certainly does reach and confirm it fails there. Instance B was diagnosed in exactly that
minute; instance A was diagnosed by reading the runner's configuration after the same surprise.

## What this does not claim

This is not an argument for widening every guard. Instance C's linter is right to skip a Deno tree it
has no toolchain for, and instance B's scanner was widened only after measuring that the new scope
was already clean - a gate that starts red is a gate everybody learns to ignore. It is an argument that a milestone may not *claim* a guard whose reach it never checked,
and that "the mutation was applied" is the wrong stopping point for a campaign — the right one is
"the mutation was applied **and** the gate was in a position to notice".
