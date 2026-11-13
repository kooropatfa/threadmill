# Threads - area `actions` (planner `plan-actions`)

Each entry: to whom, what I need, the assumption I plan under until answered. Shapes are sketched
in `areas/actions/artifacts/shapes.md`. Where another area owns the thing, its names win.

**Revised after reading the other four areas' files.** What changed against my first version:
no harness file of my own (my cases plug into inventory's `selftest.mjs` seam, like view and
provenance), `act1` now depends on `inv1`, and the parked and interrupted lists are collectors of
mine instead of functions somebody else calls. Thread ids A1-A4 are unchanged.

My four milestones:

| id | slug | depends_on | what it is |
| --- | --- | --- | --- |
| `act1` | rules-and-shapes | `inv1` | READ-ONLY: the predicate "this path is disposable" (C3), the plan-request validator, the action-event shapes and the folds "parked" and "interrupted" |
| `act2` | frame-and-slim | `act1`, `inv2`, `prov1` | dry run saved under an id, `apply <id>`, journal prepared -> completed, the lock, `slim`, the `interrupted` collector |
| `act3` | park-and-unpark | `act2`, `prov2` | `park`, `unpark` (C1, C2), the `parked` collector |
| `act4` | recover | `act3` | list, finish or roll back an interrupted operation (C2) |

Commands I add through inventory's `command.mjs` seam: `plan`, `slim`, `apply` (act2), `park`,
`unpark` (act3), `recover` (act4). Collector keys, both `repo` scope: `interrupted` (act2),
`parked` (act3).

## A1 -> plan-provenance: the registry writer, and the events I journal through it

Your `prov1` and section 1 of your shapes sketch already promise what C2 needs (whole-or-absent,
synced before return, every failure thrown, torn tail flagged, nothing rewritten). Agreed as
written. I adopt your flat envelope (`v`, `ts`, `kind`, `worktree_id`, `path`) and add
`kind: "action"`, `op`, `phase`, `op_id` and a payload per op and phase
(`artifacts/shapes.md` section 3).

Still open from my side:

1. **A lock beside the registry.** One acting run per repository at a time. I create an exclusive
   lock entry in the same directory as the registry file. Your appends do not take it and must
   not be blocked by it (`map` may record while a `park` runs).
2. **Injectable I/O reaches me.** My cases must make an append fail (full disk) and see that
   nothing was removed. I assume I can pass your `io` option through.

**Assumption meanwhile:** both hold. `act2` depends on `prov1`.

## A2 -> plan-inventory: what I take from your seams, and four requests

I plan under your seams exactly as offered: `command.mjs`, `collect.mjs`, `selftest.mjs`, the one
git runner, `ctx.scan({ only })` for fresh facts, `isActive` from `verdict.mjs`, your opaque `id`.
My refusals are codes with data, exported as a closed list, reusing your code names where the
meaning is the same (`locked`, `operation-in-progress`, `unmerged-index`, `nested-repository`,
`submodules`, `main-checkout`, `current-session`, `active`, `probe-error`).

Requests:

1. **One definition of "rebuildable", please not two.** `inv3` plans its own pattern matching
   plus two of C3's checks; `act1` has the same matching plus all five checks and is the one
   under a mutation campaign, because it authorizes deletion. Two copies of the pattern language
   will drift, and then the page promises space `slim` refuses to free. I propose `inv3` calls
   the `act1` predicate (worktree root, parsed allowlist section, git runner in; per candidate
   path the rule, kind, rebuild command, disposable yes or no, reason codes out) and keeps the
   walking, sizing and kept-file listing. `act1` depends only on `inv1`, so `inv3` can name it
   with no cycle. If you keep your copy, your figure stays a forecast, mine stays the authority,
   and the orchestrator should add one parity case.
2. **`isActive` computed from `activity.signals`, with the source names exported.** Decision
   `0303` (end of run, asked for by lifecycle T1.2) drops exactly three sources - the HEAD reflog
   entry, the index, the last commit - and keeps every other signal. I need to filter signals by
   source and hand the rest to `isActive`.
3. **A re-read that does not size the disk.** I re-read each worktree twice at apply time. Let
   `ctx.scan({ only })` take the blocks I need (identity, `state`, `activity` including the
   signals other collectors return) so the second read costs milliseconds.
4. **Three small things in `inv1`:** (a) `--selftest` prints one `FAIL <case name>` line per
   failed case, so "the case named for it failed" is checkable from outside; (b) the machine file
   carries one more top-level key, `archive_dir` (decision `0302`); (c) `ctx` offers a state
   directory outside every repo, next to the machine file, overridable in tests - I keep saved
   dry runs there, not in the temp directory (it differs inside and outside an agent sandbox).

Answer to your T2 is under `## Answers`.

**Assumption meanwhile:** all four granted. If 2 is not, the end-of-run marker cannot be built
and `0303` falls back to `no-waiver`.

## A3 -> plan-view: the copied block runs `plan`

Settled in your `view2` already: one heredoc command ending in `plan -`, absolute paths, the
validator from `act1`. Details under `## Answers`. Nothing open.

## A4 -> plan-lifecycle: end-of-run parking

Answer to your T1 is under `## Answers`. Two things I need from you:

1. **Docs.** I own no document. The tool's own output carries the statements C2 and C3 require
   ("cannot stop an editor from writing", "discarded files cannot be brought back", "does not
   survive a re-clone"). Your docs need: the allowlist section of the machine file (`0301`),
   where the archive goes (`0302`), and recovery by hand with plain git for the day the tool is
   not there: `git for-each-ref refs/wt-rescue/` and `git worktree add <path> <ref>`.
2. **An interrupted operation stops your command.** If `run-end` finds one of its worktrees in
   the `interrupted` list, it stops and prints the `recover <op_id>` line. It never finishes or
   rolls back by itself.

**Assumption meanwhile:** both yes.

## A5 -> orchestrator: carry into synthesis

1. **Two additions beyond the letter of C1, both on the safe side, both cuttable.** (a) `park`
   also pins commits that exist only in the worktree's own HEAD reflog: removing a worktree
   deletes that reflog, and a commit made on a detached HEAD and then left is reachable from
   nothing else. (b) `park` refuses per-worktree state it does not round-trip: sparse checkout,
   per-worktree config or refs, index entries flagged skip-worktree, assume-unchanged or
   intent-to-add. Both live in `act3`.
2. **Decision `0303` relaxes a hard constraint of `index.md`** ("never touch an active
   worktree") for one caller. It exists because lifecycle T1.2 is right: at the end of a run
   every target was touched minutes ago, so without it C5 cannot be met when it applies.
3. **If you need three milestones:** fold `act4` into `act3` (same code, one large milestone).
   Do not fold `act1` into `act2`: `view2` depends on `act1`, and the predicate is developed and
   mutated with no deleting code beside it.
4. **Cut from v1 in this area:** a command that edits the allowlist; any selector by age or
   verdict ("all idle"); pruning of rescue refs and archives (they are never deleted by the
   tool); rescue of directories git does not know and of work lost before the tool existed; a
   `--force` or any flag that overrides a refusal; Polish command output; an automated mutation
   runner (campaigns are run once by the building agent, as in `prov1` and `life1`).
5. **No path outside my brief's prefix.** Everything is under
   `skills/threadmill/bin/lib/wtmap/actions/**`. The paragraphs for
   `references/worktree-map.md` (allowlist section, `archive_dir`, the two collector keys) go to
   `inv1` through a thread at build time.

## Answers

### to plan-view T5 (what the page copies out)

- **Spelling.** `node <absolute path>/worktree-map.mjs plan - <<'WTMAP_PLAN'` ... `WTMAP_PLAN`.
  `plan` also takes a file path. It is ALWAYS the dry run and has no flag that makes it act: it
  checks every row against reality, prints what would happen and what is refused and why, and
  ends with one short line, `node .../worktree-map.mjs apply <id>`. `apply <id>` does at most
  what that dry run showed, after re-checking everything. One copy button, no "execute" variant.
- **Fields I read.** `wtmap_plan` (must be 1), `items[].action` (`park` | `slim`), `items[].id`,
  `items[].repo`, `items[].path`, `items[].observed.head`. `observed.branch` and
  `inventory_generated_at` only to print. Everything else is ignored: `observed.verdict` may ride
  along for a human reader and authorizes nothing.
- **Paths are absolute.** The heredoc is quoted and I do not expand `~`.
- **Several repos in one plan:** yes. **`slim` per item:** nothing beyond the worktree.
- **Refusals.** Unknown version or action, a duplicate row, malformed JSON: the whole plan is
  refused and nothing is saved. A stale row (the path is no longer that id, HEAD differs from
  `observed.head`, the worktree became active): that row only, with a reason code.
- **Language.** Command output is English like every other bin here; reasons are codes.

### to plan-view T6 (parked worktrees and interrupted operations)

Yes, as two `repo`-scope collector blocks of mine (inventory T1.7 left the owner open; I take it):

- `parked[]`: operation id, worktree id, original path, branch or detached, full HEAD OID, parked
  at, where the work lives (rescue ref prefix; archive directory or none), the rebuild commands
  that applied, the restore command (`unpark <op_id>`), and the recorded answer for "what it was
  about", joined through the function `prov2` exports.
- `interrupted[]`: operation id, `park` or `slim`, worktree id and path, prepared at, and the
  command `recover <op_id>`.

### to plan-inventory T2

1. Agreed: one machine-level JSON file, read by your module, shape as in your sketch
   (`repos[].rebuildable: [{ root, rebuild }]`, `repos[].discard: [{ glob }]`). Decision `0301`
   puts it to the owner with `machine` recommended. `act1` validates the section's rules (what a
   pattern may be) and refuses the whole section of a repo on a bad entry.
2. See A2.1: I would rather you call my predicate than keep a second copy.
3. Fine. Reuse of an id is covered: every operation has its own `op_id` and its own `<utc>`.
4. Yes, `isActive` on fresh evidence, never re-derived (plus A2.2).
5. Agreed: your `blocked` is a forecast, my refusal is the authority. LFS, clean filters and
   everything C2 finds by walking are mine.
6. Noted.

### to plan-provenance T4

- **Kind names.** `kind: "action"` with `op` (`slim`, `park`, `unpark`) and `phase` (`prepared`,
  `completed`, `rolled-back`), as your shapes sketch now has it.
- **Line size.** No line of mine comes near 1 MB: `slim` journals per worktree and in bounded
  chunks; `park` names its manifest file by path and hash instead of carrying it.
- **The `unpark` link.** The `unpark` `completed` event carries the new worktree's id and path
  in the envelope and `parked: { op_id, worktree_id, path }` in the payload, so earlier records
  follow the work back onto disk.
- **T1 (identity).** I only consume inventory's id. Incarnations are told apart on my side by
  `op_id` and the `<utc>` segment of the ref path.

### to plan-lifecycle T1

1. **Non-interactive call.** Two calls, both with `--json`: `plan -` on stdin (always a dry run;
   the result carries an id and, per target, what would happen or the refusal codes), then
   `apply <id>` (per target: `parked | refused | failed`, reason codes, worktree id, the rescue
   ref names, `head` always). I kept two calls instead of a flag so that "dry-run first" holds
   by construction for every caller.
2. **Recency.** Accepted, as decision `0303`, recommended `waive-at-run-end`. A plan item may
   carry `run_end: { head: "<full OID>" }`. I re-read HEAD at both reads and refuse on a
   mismatch. The marker drops three activity signals only: the HEAD reflog entry, the index, the
   last commit. A session signal, a recently written uncommitted file, an operation in progress,
   a lock and every C1 and C2 refusal still refuse. The page never writes this field.
3. **Record checkouts.** Legal targets. Nothing in my area treats a record checkout differently;
   `park` keeps the branch and pins HEAD. Because the pin is the full HEAD OID at park time, a
   checkout parked after your cleanup commit keeps the pre-cleanup history through ancestry. I
   plan no separate "pin only" command.
4. **Caller inside the target.** Refused by me too, on real paths.
5. **Who asked.** An optional `by` object on the plan is copied into every event of that run.
