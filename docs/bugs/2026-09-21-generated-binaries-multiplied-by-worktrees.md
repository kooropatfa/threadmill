# Committed screenshots and print PDFs are multiplied by every worktree, and the skill told agents to commit them

**Filed:** 2026-09-21
**Reported from:** `familyhub` (kooropatfa/BrainStudio), after the owner's disk fell to 1.7 GB free.
**Severity:** the machine runs out of disk mid-run. Nothing in the run errors until it does.
**Status:** FIXED in prose by this PR (a hard rule in `skills/threadmill/SKILL.md`, and rule 7 plus
the end-of-run sweep narrowed to sources). No mechanical gate yet - see "Not done".
**Related:** `docs/bugs/2026-07-04-durable-capture-must-be-automatic.md` - the rule this one narrows.
Durable capture stays automatic; it now says WHAT is durable.

## What happened

Peasants in `familyhub` followed the skill literally. Rule 7 ("durable-capture reflex") and the
end-of-run sweep say: any artifact produced for the user is committed in the step that produces it.
Nothing separated a source from a generated output, so every measurement round committed its
screenshots, every mockup iteration committed its preview PNGs, and every print job committed its
full PDF set "because the printer might ask for another variant".

Per worktree that became ~0.6 GB of `docs/` (plus ~190 MB in a second screenshot directory):

- one print set of a poster: ~300 MB, a single CMYK A3 PDF weighing 69.5 MB;
- ~600 PNG screenshots from design rounds and reviews;
- 632 PNG captures in a `podglad/` directory at the repo root.

Every worktree is a full checkout. One run created 135 worktrees in two days - 168 GB - and the
worktree root peaked at 219 directories and ~169 GB. `docs/` alone, repeated ~155 times, was
~93 GB of it. `node_modules` (~0.35 GB per worktree) was the smaller half of the problem.

## Why committing them was never the evidence

A measurement is proved by the runner passing and by its numbers: the runner, its fixture and a
result JSON or README can be re-run and checked. A screenshot cannot be re-run - it records one
moment, and nobody diffs it. The owner's words: "measurements have to be run and agree; we are not
building an archive here".

It also hid broken generators. Two layout checkers in `familyhub` had a hardcoded absolute path to a
worktree deleted weeks earlier and could not run anywhere. Nobody noticed, because their outputs
were already in the repo. A generator whose output is committed is never exercised.

## The fix

- **Hard rule:** commit sources and numbers, never generated binaries. Screenshots, renders,
  previews, print PDFs, captures, logs, `dist/`, coverage and anything a committed script
  regenerates stay on disk. No `git add -f` past `.gitignore` for an output. The only binaries in a
  commit are **inputs** the code or a mockup actually loads.
- **Rule 7 and the end-of-run sweep** now name sources (md, HTML, runner, numbers) as the durable
  artifact; a regenerable binary is left on disk with the command that recreates it.
- In `familyhub` (BrainStudio PR #612): 1257 binaries removed from `docs/` and `podglad/`,
  `.gitignore` blocks new ones, a single `docs/marketing/ODTWARZANIE.md` maps each material to its
  source and command. Checkout of those directories: 689 MB -> 42 MB per worktree.

## Not done

- **No mechanical gate.** A pre-commit or `safe-write` check that refuses staged binaries outside a
  repo-declared allow-list would make this a gate instead of prose. Prose is what failed last time.
- **Worktree weight at bootstrap.** Peasants could check out with `git sparse-checkout` excluding
  heavy non-code directories, and clone `node_modules` copy-on-write (`cp -c -R`) instead of a full
  install per worktree.
