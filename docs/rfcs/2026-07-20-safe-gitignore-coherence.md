# RFC — The `.safe/` gitignore convention is self-contradictory; pick one coherent stance

Status: proposed (bug report + guidance fix; no engine code change proposed here — for maintainer decision)
Date: 2026-07-20
Reporter: field agent on an unrelated project (familyhub), hit this while inventorying/unifying backlogs
Related: `docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md` (the WRITE-SIDE guard angle;
this RFC is the complementary GITIGNORE-CONVENTION angle - read both together).

## Summary

Threadmill guidance around whether `.safe/` (the run record) is git-tracked has drifted into an
**incoherent `.gitignore` pattern** that projects copy. A downstream project (familyhub) now ships a
`.gitignore` whose *stated intent* and *actual rule* contradict each other, and the intent is one
`.gitignore` cannot express at all. The result: run-scoped durables (e.g. `.safe/backlog/*`,
`.safe/PROGRESS.md`) silently vanish on feature branches, defeating "everything committed +
restartable".

## The contradiction (observed live in familyhub's `.gitignore`)

Two blocks about `.safe/`:

```gitignore
# ─── THREADMILL SAFE (.safe/ — coordination-only run record) ──
# The safe is NOT gitignored: it is the durable, portable run record and must be
# trackable (resumable from a clean clone / another machine). To avoid the
# branch-leak ..., the safe is committed ONLY on the default branch (master) —
# never on a feature branch ...
...
# Threadmill safe - coordination-only, per-run, never cross-branch (infra-debt fix)
.safe/
```

- The **comment** (block 1) declares: "NOT gitignored ... committed ONLY on the default branch,
  never on a feature branch."
- The only **rule** (block 2, a plain `.safe/`) **ignores `.safe/` on every branch, including the
  default branch.**

So the effective behavior (rule wins - `.gitignore` has no notion of "comment intent") is
`.safe/` ignored everywhere, which is the OPPOSITE of block 1's stated policy. And critically:

> **`.gitignore` cannot be branch-conditional.** "Track on `main`, ignore on feature branches" is
> not expressible in `.gitignore` at all - it applies identically to every branch. So the
> block-1 intent is unachievable by gitignore; it can only be achieved by *process*
> (commit-on-default-only) with the file **untracked-by-convention but not gitignored**, or by a
> write-side guard.

This is not a familyhub typo - it is the natural end state of guidance that says both "the safe is
the durable tracked record" (the 2026-07-11 RFC's premise) AND "never let it ride onto a feature
branch" (the leak fix), without stating which mechanism enforces the second. familyhub reached for
`.gitignore` (the obvious tool), and got an incoherent result.

## Why it bites

- **Silent loss of run-scoped durables on feature branches.** `.safe/backlog/<date>-*.md` (a
  documented convention - see `docs/handoffs/*` references to `.safe/backlog/`), `.safe/PROGRESS.md`,
  and planning subtrees are written during a run on a feature/run branch. With `.safe/` gitignored
  everywhere, none of them are committed there. If the run's durable output is meant to survive
  (a deferred backlog ticket, a progress log a resume reads), it is lost the moment the branch is
  left - exactly the failure "everything committed + restartable" is supposed to prevent.
- **The intent reads as satisfied when it isn't.** A maintainer reading block 1 believes the safe
  is tracked-and-portable; the rule quietly makes it ephemeral. The two RFCs together show both the
  write side (foreign `run.json` vetoes a new run) and the read side (this) are under-specified.

## The three coherent stances (pick ONE; document it as THE pattern)

Only three self-consistent policies exist. Guidance should pick one and give projects a copy-paste
`.gitignore` (or explicit "do not gitignore") that MATCHES it - not the current mix.

1. **Track everywhere + write-side guard** (the 2026-07-11 RFC's direction). `.safe/` is NOT
   gitignored on any branch; `safe-write.mjs` refuses to commit the safe onto a branch the run does
   not own (the missing write guard), and the resume guard stays as the read-side check. Durables
   survive; leaks are prevented at write time, not by gitignore. `.gitignore`: **no `.safe/` entry**
   + a comment pointing at the write guard.

2. **Gitignore everywhere + accept ephemeral-on-branches.** `.safe/` is gitignored on ALL branches
   (what familyhub's *rule* actually does today). Simple, no leak possible - but the safe is NOT a
   committed durable; resume-from-clean-clone and cross-machine handoff do NOT work, and any durable
   a run must keep (backlog ticket, decision record) MUST be promoted OUT of `.safe/` into a tracked
   doc at run end. `.gitignore`: plain `.safe/` + a comment stating "ephemeral; promote durables
   out before leaving the branch."

3. **Commit-on-default-only, by process (not gitignore).** `.safe/` is NOT gitignored, but the
   convention is to commit it only on the default branch and never on a feature branch. This is
   what familyhub's *comment* wants - but it CANNOT be a `.gitignore` rule; it is a discipline
   (and ideally the write-side guard from stance 1 enforces it). `.gitignore`: **no `.safe/`
   entry**; the guard + a documented rule do the work.

Stance 2 is what familyhub's rule silently gives; stance 3 is what its comment claims. They are
incompatible, and the current file ships both.

## Recommendation

- **Decide the canonical stance** (1, 2, or 3) in threadmill guidance, and make the `traktor`/
  `threadmill` skill's self-configuring gitignore step emit a `.gitignore` block that MATCHES it,
  with a comment that does not claim a behavior the rule doesn't produce.
- If the durable-record invariant matters (resume from clean clone / another machine), that rules
  out stance 2 for the safe as a whole; then the leak must be handled by the write-side guard
  (RFC 2026-07-11), not by gitignore - and guidance should say "do NOT gitignore `.safe/`; the
  write guard prevents cross-branch leaks."
- Whichever is chosen, add a one-line "promote run durables (backlog tickets, decisions) to a
  TRACKED doc at run end" step, so nothing important lives only inside a possibly-ephemeral
  `.safe/`. (In the reporting session, a deferred backlog ticket had to be hand-copied out of
  `.safe/planning-*/` into a tracked `docs/todo.md` for exactly this reason.)

No engine code is proposed in this PR - this is a guidance/coherence bug for maintainer decision,
paired with the write-side RFC.
