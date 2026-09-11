# RFC — Safe cross-branch leak: the write side needs a guard, not just resume

Status: proposed (bug report + fix options; no code change in this PR — for maintainer decision)
Date: 2026-07-11
Reporter: field agent on an unrelated project (familyhub), hit this live while starting a fresh `t-pp` run

## Summary

The Safe (`.safe/`, legacy `.ledger/`) is **intentionally git-tracked** — that is the core
"everything committed + restartable" invariant, and it is correct. The current design defends the
one downside of tracking it (a Safe leaking across branches via git history) with **exactly one
mechanism: the resume-time branch-ownership guard** (`run.json.base_branch` check). See
`.gitignore`:

```
# NOTE: .ledger/ (the Safe) is INTENTIONALLY tracked ... Cross-branch
# leak of an inherited Ledger is handled by the resume branch-ownership guard (run.json
# base_branch check), NOT by gitignoring the durable record.
```

**That single mechanism is not enough.** The resume guard catches the *symptom* at read time; it
does nothing to prevent the *leak* at write time, and — worse — the write path (`safe-write.mjs` /
`ledger-write.mjs`) actively **blocks a legitimate new run** whose worktree inherited a foreign
`run.json`. Both failure modes hit a real user in one session.

## What actually happened (repro, familyhub)

1. A completed run (`two-rooms-calendar`) committed its Safe onto its own run branch
   `safe/two-rooms-calendar-planning` (248 commits touching `.safe/`). That branch was later merged
   toward `main`.
2. Because the Safe is tracked and was committed on a shared branch, `.safe/` — including
   `run.json` (`base_branch: safe/two-rooms-calendar-planning`, `wave: DONE`), `agents/` (52
   entries), `threads/`, and three prior runs' `planning*` subtrees — **leaked onto `gh/main`** and
   into every branch forked from it, including an unrelated feature branch.
3. Starting a brand-new, unrelated planning run from that inherited state, two things broke:
   - **`/t-r` (resume) correctly stopped** with a base-branch mismatch → good, the read guard works.
   - **`safe-write.mjs` refused every write.** With an explicit, correct `LEDGER_BASE` for the new
     run, it died at `safe-write.mjs:221-222`:
     `LEDGER_BASE='safe/security-audit-planning' but run.json records
     base_branch='safe/two-rooms-calendar-planning' — refusing to write to a branch the run does
     not own.` The inherited foreign `run.json` (from a DONE run on another branch) held the write
     path hostage.
   - Overwriting `run.json` in my own safe worktree did not stick: `safe-write.mjs` checks out the
     run branch and the **committed foreign `run.json` was restored from git**, re-blocking the
     next write. Net effect: **`safe-write` was unusable for a legitimate run**; I had to bypass it
     and `git add`/`commit` the Safe subtree by hand.

So the invariant "the write path is the single lock-guarded way to touch the Safe" was defeated in
practice — a foreign, already-finished run's committed `run.json` silently vetoes an unrelated new
run, and the documented escape ("fix run.json") is undone by the tool's own checkout.

## Root cause

The policy "a Safe belongs to ONE run branch and must not ride onto shared/feature branches" is
**stated in comments but enforced by nothing on the write side.** `safe-write.mjs` never checks the
*current* branch against the run branch before committing the Safe (the only
`rev-parse --abbrev-ref HEAD` in the file, ~line 661, is unrelated). Nothing stops a run from
committing `.safe/` onto a branch that later forks; and once forked, the inherited `run.json` is
treated as authoritative by the very tool that is supposed to let a new run write.

## Proposed fixes (for maintainer to choose — not implemented here)

Two independent, additive guards; ideally both:

1. **Write-side leak guard (prevent).** Before `safe-write.mjs` commits `.safe/`, assert the
   *current* branch equals the run's `base_branch` (or is a designated run branch). If a Safe write
   is attempted on a non-run branch, refuse with a clear message ("Safe must be committed only on
   its run branch `<base>`, not `<current>` — this prevents cross-branch leak; see RFC"). This is
   the symmetric write-time counterpart to the existing read-time resume guard.

2. **Disambiguate a foreign vs. owning `run.json` (unblock).** When `LEDGER_BASE` is set and
   disagrees with the committed `run.json.base_branch`, distinguish "this worktree is on the run's
   own branch and `run.json` is genuinely ours" from "we inherited a *different, possibly DONE*
   run's `run.json` via history." Options:
   - if the inherited `run.json` names a branch that is **not** the current branch AND its run is
     `wave: DONE` / a different `run_id`, treat it as inherited and let an explicit `LEDGER_BASE`
     (matching the current branch) win, rather than die;
   - and/or make the "fix run.json" escape actually stick — don't restore the committed foreign
     `run.json` over the operator's corrected one on checkout.

3. **Optional belt-and-suspenders:** a subtree-scoped Safe (one run writes only under
   `.safe/planning-<slug>/` + its own `run.json`) plus a `.gitignore` of *other runs'* Safe subtrees
   on non-run branches, so an inherited Safe is inert rather than authoritative. (This is the manual
   workaround I ended up using: dedicated subtree, commit only my own paths, never merge the run
   branch to the default branch.)

## Why it matters

`main` of a production repo now carries three unrelated finished runs' Safe records, and any new
`t-pp`/`threadmill` run started from that history is dead on arrival at the write path until the
operator hand-patches around the tool. The read guard is doing its job; the **write guard is
missing**, and its absence turns a cosmetic leak into a hard block on new work.

Refs: `safe-write.mjs:186-230` (base resolution + the `die` at 221-222), `.gitignore` (Safe
intentionally-tracked note), `references/ledger-protocol.md` (branch-ownership guard).
