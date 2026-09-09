# The planning safe-resolver falls back to `.ledger/` silently, and resolves on one branch only

**Filed:** 2026-09-04
**Reported from:** a real `/t-pp` run on `hooper-api`, where it sent the planner to the wrong record.
**Severity:** the agent lands on a dead record dir and reports it as the normal state. Nothing errors.
**Status:** OPEN — the defect is live on `main`.
**Tracked by:** milestone `rl4` (prose-calls-the-resolver) in run `open-pr-repair`, plan PR #44,
with `rl1` supplying the `safe-resolve.mjs --intent` surface it calls and `rl5` gating it.
This report is knowledge, NOT a fix: merging it closed no defect. Only the milestone that
actually merges the fix writes a `Fixed by:` line here — never this one.
**Verified during planning:** the one-liner has **11** occurrences across `skills/`, not the three
plus mirror this report counted; and `safe-write.mjs` — held up here as the implementation that
gets it right — is itself a third offender (`--inbox` serves `.ledger` at `:631`, exit 0).
**Related:** `docs/bugs/2026-07-04-bootstrap-agents-safedir.md` (the *bin* resolver's missing env
override). This one is the *prose* resolver in the planning skill, and a different failure.

## What happened

A `/t-pp` run on `hooper-api` opened with the P0 resolve step and reported:

```
<SAFE> = .ledger
```

That was wrong. The repository's live record is `.safe/`, and it lives on the branch **`safe`**
(coordination worktree `hooper-api-worktrees/_safe`). The `.ledger/` the resolver found is a
**stale pre-migration leftover still committed on `master`**.

The user's reaction is the accurate summary of the impact: `.ledger` has been the wrong name for
months, the migration was supposed to be done, and an agent confidently announcing `<SAFE> = .ledger`
reads as the tooling having silently regressed.

## Why the resolver gets it wrong

`skills/threadmill-parallel-planning/SKILL.md` lines 38-43 (and its generated mirror
`skills/t-pp/SKILL.md` lines 39-44):

> **Resolve the record dir once.** Before staging anything, determine the dir name: `.safe/` if it
> exists, else `.ledger/`, else `.agents-hub/`, else (fresh planning) create `.safe/`. Call it
> `<SAFE>`. […] Fallback `.ledger/` is kept for repos that have not yet migrated.

Two defects, and they compound:

**1. The resolution is branch-local, and the instruction never says so.** "if it exists" is evaluated
against whatever tree the agent happens to be standing in. A repo that has already migrated — `.safe/`
live on its record branch — but still carries an orphaned `.ledger/` on `master` resolves to
`.ledger/` whenever the agent reads `master`. Which is exactly what P0 tells it to do: the boot ritual
opens with `git fetch <remote> <base>` "so you read committed state", and `<base>` is `master`.
So the prescribed preflight actively steers the resolver at the branch most likely to hold the stale
copy. `hooper-api` is not an unusual repo here; a record branch plus a leftover on the base branch is
the *expected* shape after a partial migration.

**2. The fallback is silent, and silence is what makes it permanent.** Landing on `.ledger/` produces
no warning, no nudge, and no "this repo looks unmigrated — run `--migrate-legacy`". The agent has no
signal that anything is off, so it reports the fallback as a finding and moves on. `safe-write.mjs`
does better: its hard errors print the migration command (see the `--migrate-legacy` docstring,
"This is the exact command the resolver's hard errors print"). The planning skill's prose resolver
inherited the fallback without inheriting the nudge.

The comment "kept for repos that have not yet migrated" describes the intent correctly. The problem is
that a silent fallback does not help such a repo migrate — it removes the only moment anyone would
have noticed.

## Reproduction

```
repo with:
  master : .ledger/          (stale, committed, pre-migration)
  safe   : .safe/            (live record)

run /t-pp from any worktree; P0 fetches base (master) and resolves the record dir
=> <SAFE> = .ledger
=> no warning, no migration hint, planner writes to the dead record
```

## Suggested fix

Three changes, smallest first. The first alone would have prevented this incident.

1. **Never fall back silently.** When the resolver lands on `.ledger/` or `.agents-hub/`, it must say
   so and print the migration command:
   `node <root>/bin/safe-write.mjs --migrate-legacy` — the same string the bin's hard errors already
   emit. A fallback that announces itself is a fallback that gets fixed.

2. **Resolve across branches, not just the current tree.** Before accepting a legacy dir, check whether
   `.safe/` exists on any other branch or in a sibling coordination worktree
   (`git ls-tree --name-only <branch>`, `git worktree list`). If `.safe/` is found anywhere, the legacy
   dir is a leftover, not the record — refuse it and say where the real one is. A half-migrated repo
   should be a loud state, exactly as `safe-write.mjs` already treats "both dirs present"
   (`die("half-migrated — both .ledger and .agents-hub exist; resolve manually")`).

3. **Say where the record lives, per repo.** The resolver guesses because nothing tells it. A
   `field.yml` key — `project.safe_branch` / `project.safe_worktree` — would let a repo state the
   answer once and end the guessing. `hooper-api` would say `safe`, and no agent would ever have to
   infer it from directory presence again.

## Scope note

This report changes no code. It is a bug report with a proposed fix, per the convention that handoffs
and bug reports to this repository arrive as pull requests rather than issues. The reporter did not
edit the skills, and did not run the migration on `hooper-api` — that repository's `master` still
carries the stale `.ledger/`, and cleaning it is a separate change for its owners to approve.
