# Worktrees accumulate until the disk is full, and every in-flight agent dies at once

**Date:** 2026-09-15. **Repo where it hit:** a long-lived Astro + Supabase project driven by
Threadmill runs since June. **Impact:** all parallel work stopped; one dispatch failed mid-checkout.

## What happened

A new Peasant workspace could not be created:

```
fatal: cannot create directory at 'docs/design/partner-panel-r1/grafik/zrzuty':
       No space left on device
```

Measured at that moment:

- `df -h` on the data volume: **116 MB free of 460 GB**.
- `<worktrees_root>`: **155 worktrees, 174 GB**, 120 of them with installed dependencies.
- Of those, **95 were clean AND fully merged** into the run's base branch (99.6 GB), i.e. carriers of
  nothing; 30 had uncommitted changes (25.5 GB) and were the only copy of that work.
- Two directories from finished runs held 40 GB by themselves (23 + 10 sibling worktrees).

Agents already running kept writing into that filesystem, so the failure surfaced as unrelated
symptoms (a build that wrote no output, a test run that ended without a report) before the
`No space left on device` line made it obvious.

## Why Threadmill did not prevent it

The skill already tears branches and worktrees down in the **end-of-run ritual**
(`references/safe-protocol.md` - step 2 via `superpowers:finishing-a-development-branch`). That is
correct and insufficient:

1. **It fires once, at the end.** A run with fifteen milestones holds fifteen populated workspaces
   until its last PR lands - and a run that is paused, superseded, or simply long never reaches the
   ritual at all. The workspaces outlive the run that made them.
2. **Nothing checks free space before `git worktree add`.** The cost of a workspace is known
   (dependencies dominate; here ~1.1-1.3 GB each), so the check is cheap and the failure it prevents
   is not local: a full disk breaks *other* agents mid-write, which is the expensive kind of failure.

## Fix in this PR

- **Phase 2 gains a disk preflight**: refuse to create a workspace below ~3x the size of one
  populated sibling, reclaim first, and never delete another session's workspace to make room.
- **Phase 6 gains a retirement rule**: remove a Peasant's workspace as soon as its PR merges, gated
  on BOTH `git status --porcelain` empty and zero commits ahead of base - a clean tree still hides
  unmerged commits, and a merged branch still hides uncommitted files. Anything failing either check
  is reported, never removed; the end-of-run ritual stays as the backstop sweep.

## What the human still decides

Reclaiming space touches workspaces the agent did not create. The rule deliberately stops at
proposing: in the incident above, the operator chose to drop the two finished-run directories (40 GB,
every child clean and merged to both base branches) and left the 30 dirty workspaces alone.
