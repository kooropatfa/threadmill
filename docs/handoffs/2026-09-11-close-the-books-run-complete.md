# Handoff — run `close-the-books`

## STATUS

**COMPLETE.** 7/7 collected onto `run/close-the-books`, every agent record `done`, checklist fully
ticked, nothing on `main`. One human decision left: merge the run PR (`promote: ask-each-time`).

Third run of the chain: `open-pr-repair` (PR #44) → `finish-the-class` (PR #47) → this. Anchored on
`.safe/backlog/`, not a spec doc.

## Verify in one command

```sh
cd /Users/m/projects/threadmill-worktrees/_safe
node skills/threadmill/bin/selftest.mjs      # UNSANDBOXED — panel-selftest binds a port
# selftest: exit 0 — 4 passed, 0 failed, 0 could not run
```

`safe-selftest` **118/118** · `panel-selftest` **78** · `panel-config --selftest` **41** ·
`scr-audit --selftest` **34**. Session-wide: safe-selftest **91 → 104 → 112 → 118**, panel-selftest
**41 → 70 → 78**, panel-config **22 → 41**. No count is pinned in any document.

Backlog: **17 fixed · 5 open · 1 withdrawn** — and for the first time that count is true, because
each milestone stamped its own tickets at collection.

## What shipped

| id | what |
|---|---|
| `cb1` | The beat line goes **before** the beacon (the old order meant one unwritable temp file cost the whole beat); an unwritable beacon warns and exits 0, an unwritable beat tier is fatal with a new exit 6; the temp file retries in `local_beats_dir`. `safe-run.mjs` had it worse — `writeBeacon` ran at module top level, so under the sandbox the wrapped command never spawned and the caller read exit 1 as the command's failure |
| `cb2` | `runId` as an opt-in key on the record tier only: two runs of one repo resolve different beat dirs when each declares, the same when neither does. **315 full-output comparisons, 0 differ** against the pre-change modules materialised out of git |
| `cb3` | 60/54 → **67/67**, zero one-sided paths, `safe.push` registered at last; a parity gate that also refuses **a field that is neither compared nor named**; enums enforced before the file is opened |
| `cb4` | `confer.mjs` is the last read-intent bin to name its legacy record; `bin-architecture.md`'s disposition rows now describe the implementation that is actually on `main` |
| `cb5` | The branch model defers to one canonical section across four canonical skill docs and eight generated mirrors |
| `cb6` | A fallback read prefers the branch that was **named** — the third option, absent from decision 1604's list |
| `cb7` | Collection asserts **provenance**, not just outcome, and stamps the tickets it closes in the same commit as the checklist tick |

## The three defects that lived in the seams

None was inside a milestone; all three were between them, which is what collection is for.

1. **Two correct changes killed `safe-write` fleet-wide.** The orchestrator's `.gitignore` hygiene rule
   ignored `.safe/.write-lock/`; `fc3`'s refusal appends `:(exclude).safe/.write-lock/…` to the same
   `git add`; git refuses an exclude pathspec naming an ignored path. Every mode died for everyone.
   **`fc3`'s own gate cannot see it by construction** — its fixture's first load-bearing property is
   *"it carries no `.gitignore`"*, which was the right call for the property it measures.
2. **`rl6`'s conformance drill fails on `module-not-found`, not behaviour**, because the orchestrator's
   archiving moved it from five levels deep to seven. It needs `RL6_REPO=<checkout>`.
3. **`planning-safe.md` was never in any repro** of the branch-model ticket, because three consecutive
   generations scoped `owns` to `SKILL.md` rather than the skill's directory.

## The shared-file waiver's first real collision

After three waves and up to four simultaneous writers, `cb1` and `cb2` both took `S88b` — both reading
the beat-tier region as theirs, both honouring "distinct regions". The merge **stopped loudly**;
`cb1` was renumbered to `S88d`/`S88e`. The convention held: it produced a conflict, not a bad tree.

## Two more of the orchestrator's own, both now filed

- `20260910-2200` — collection verified **outcome, never provenance**, which is how PR #41 closed as
  superseded rather than merged; and the `tracked_by:`/`fixed_by:` rule this chain locked was never
  applied to its own output. **Closed by `cb7`, in the contract.**
- `20260911-0010` — **open, high.** The orchestrator collects by merging inside `_safe`, the same
  worktree every live agent's `safe-write` commits through. `cb4` found it mid-run and wrote that its
  writes *"happened to land around it cleanly"*. Nothing was lost; nothing in the design made that
  true. Three directions recorded; the cleanest is to collect in a throwaway worktree and fast-forward.

## Still open

`20260910-1700`'s `$TMPDIR` remainder (`20260910-2230`), the unowned reference documents
(`20260910-2210`), the collection window above, plus two `low` items deferred by earlier decisions:
auto-nudge at the context-fill threshold, and PR #27's subtree-scoped safe.

## Next step

Merge the run PR. Nothing else is owed by this run.
