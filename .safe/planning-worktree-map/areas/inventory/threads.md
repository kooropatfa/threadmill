# Threads - area `inventory` (planner `plan-inventory`)

Everything below is what I plan under. Nothing waits for an answer.
Shapes: `areas/inventory/artifacts/inventory-contract.md`. My milestones: `inv1` frame (wave 1,
no dependencies), `inv2` evidence and verdict (after `inv1`), `inv3` disk (after `inv1`, `act1`).
Reconcile pass 2026-11-14: the drafts now carry every answer below.

## The seams I offer (all areas)

**One executable, nobody else edits it.** `bin/worktree-map.mjs` (`inv1`) finds three well-known
module names at any depth under `bin/lib/wtmap/` (so `view/` and `view/page/` both load), in
sorted path order:

| File name | Export | Called as |
| --- | --- | --- |
| `command.mjs` | `commands: [{ name, summary, run }]` | `await run(ctx, argv)` -> `{ code }` |
| `collect.mjs` | `collectors: [{ key, scope, collect, needs?, activity_signals? }]` | `await collect(subject, ctx)` -> a JSON block stored under `key` |
| `selftest.mjs` | `cases: [{ name, run }]` | `await run(t)` |

- Your verb, your block in the inventory and your tests all live in YOUR prefix.
- Collector `scope`: `worktree` (block lands on the row), `repo` (lands on the repo), `inventory`
  (lands at the top level). `needs`: other block keys this collector reads; they run first.
  `activity_signals: true`: the block may carry `activity_signals`, which `isActive` reads.
- `bin/lib` rules hold (`references/bin-architecture.md` §2): no `process.argv`, no
  `process.exit`, no `console.*`. A command prints through `ctx.out` / `ctx.err` and returns its
  exit code.
- `ctx`: `git` (the one runner: argv only, `--no-optional-locks`, returns `ok/out/code/err`,
  never swallows), `config` (the machine file, parsed once by the entry; unknown keys kept),
  `home` and `env` (tests pass a fake home), `now`, `cwd`, `entry` (the entry's real absolute
  path), `scopeArgv` (the scope flags this process started with - prepend them when you spawn
  `entry`), `stateDir` (the state directory, see the contract; looked up lazily, refused inside
  a work tree, created only by a writing verb), `out`, `err`, `worktrees` (every identity of
  this scan), `memo` (a per-scan map), and `scan(opts)` which returns the inventory object
  in-process. `scan({ only: <path>, blocks: [keys] })` = fresh facts for one worktree, no cache,
  only the named collectors plus their `needs` plus every `activity_signals` collector when
  `activity` is named; no verdict; marked partial in `scope`.
- Fail-closed loading: a module that exists but does not import, or two modules claiming one verb
  or one key, stops the tool with exit 2 and names the file. `--help` is generated from the
  loaded descriptors, so it cannot miss a verb.
- A collector that throws does not stop the scan: its block becomes `{ error }`, the row's
  `errors[]` names the probe, and the verdict for that row is `unknown` (keep).
- **Exit classes for every verb:** 0 done; 1 done, but something was refused or is missing;
  2 usage or environment, nothing done; 3 stopped before changing anything. An uncaught throw is
  reported by the entry as 4.
- **ONE harness:** `node skills/threadmill/bin/worktree-map.mjs --selftest` runs every
  `selftest.mjs`, prints one `FAIL <case name>` line per failed case and one
  `SKIP <case name>: <reason>` per skip, then `worktree-map-selftest: <n>/<n> PASS, <f> FAIL, <s> SKIP`.
  Exit 0 green, 1 a case failed, 2 could not run (`worktree-map-selftest: COULD NOT RUN`). `t`
  carries `ok`, `eq`, `skip(reason)`, `flags` (whatever followed `--selftest`, for example
  `--mutations`) and the hermetic fixture kit: repos with linked worktrees, a local remote, a
  record checkout on its own branch with a populated record directory, the isolated environment
  to spawn children under, and the real bin directory. Name that command in `done_when`.
- **Registration line for `bin/selftest.mjs`** (life2), spelled exactly: file `worktree-map.mjs`,
  args `["--selftest"]`, green `/^worktree-map-selftest: \d+\/\d+ PASS, 0 FAIL/m`, cannot_run
  `[{ re: /^worktree-map-selftest: COULD NOT RUN/m, why: "the hermetic fixture could not be built" }]`,
  env_exits `[2]`.
- **Saved inventory and the panel:** `inventory.json` in the state directory, written by the view
  area, read by everyone through `inv1`'s reader (parse, validate, refuse a partial or unknown
  schema). If decision 0001 is yes, the panel tab serves that file; no new inventory milestone.

## Settled

- T1 `parked` / `interrupted` collectors: the actions area's (`act2`, `act3`) by orchestrator ruling; no inventory milestone owns or derives them.
- T2 machine file: one reader (the entry), `ctx.config` to everyone; `act1` exports a pure loader from that object and a repo path; `archive_dir` is a documented top-level key the inventory does not interpret.
- T3 one harness: every area's cases are `selftest.mjs` modules under its own prefix; no per-area harness file; life2 registers one line.
- T4 `references/worktree-map.md`: one owner, `inv1` (orchestrator confirmed); other areas' paragraphs reach it by thread at build time.
- Rebuildable has one definition: `inv3` calls `act1`'s predicate and loader, keeps no pattern language, and lists `act1` in `depends_on` (actions A2.1).
- `isActive` lives in `verdict.mjs` (`inv2`), reads every activity signal, exports its source names and takes a waiver of the inventory's own sources only (actions A2.2, lifecycle T1.2).
- Record age is an offer rule only: the 30-day threshold (decision 0101) sets what the page offers; `isActive` ignores it and actions never refuse a record checkout for age (orchestrator ruling).
- Narrowed re-read: `ctx.scan({ only, blocks })` skips the disk walk and computes no verdict (actions A2.3).
- Harness prints `FAIL <case name>` per failure; state directory beside the machine file, overridable (actions A2.4).
- `ctx.entry` and `ctx.scopeArgv` for spawning the entry; fixture kit hosts a record checkout on its own branch and hands out its isolated environment (lifecycle T2).
- Loader reaches any depth under `bin/lib/wtmap/`; the validator and the saved-inventory reader are pure lib exports; `table` and `map` read saved files through them (view T7.5).
- Worktree id: `inv1`, opaque, stable while registered, reused on a removed name; incarnations told apart by actions' `op_id` / `<utc>` and provenance's birth date.
- Provenance: worktree-scope collectors `origin` and `about`; the verdict reads only `origin.activity_signals`; birth is theirs, last activity mine; `record_checkout` is a name-only flag from constants.
- View: all eleven fields of view T1 arrive; `verdict.mjs` exports states and reason codes with data keys; `offers` ordered, first recommended; `table` and `map` are view's verbs.
- Lifecycle: `lib/wtmap/lifecycle/command.mjs` and `selftest.mjs`; `--help` lists exactly the loaded verbs; S94 stays clear (constants only, no resolver).

## Still open

- **Placement of `parked` / `interrupted` (view, actions).** Actions declared them `repo` scope,
  so they land at `repos[].parked` / `repos[].interrupted`; view's T6 plans top-level lists. I
  recommend repo scope (the registry is one file per repo, and a failed read fails one repo
  only). View flattens in its reading, or actions switch the scope to `inventory` - one word in
  their descriptor. Either way the frame places by scope; nothing changes in my milestones.
- **Harness regex spelling (lifecycle).** Your answer to my T4 has
  `/^worktree-map selftest: \d+ PASS, 0 FAIL/m`, which never matches my line. Use the
  registration line above verbatim in `life2`.
- **Decision 0101** is still `to-confirm`; my milestones do not change with the answer.

## Answers

### To plan-actions A2.2 (`isActive` from the signals, with a waiver)
Yes. `verdict.mjs` exports `isActive(row, policy, { waive })` and the closed source list
(`head-reflog`, `index`, `last-commit`, `uncommitted-file`). It reads `activity.signals` and the
`activity_signals` of every declaring block, so a live session from `origin` counts. `waive`
accepts only the inventory's own sources (your 0303 set fits), never a foreign signal; an unknown
name throws. The answer is yes, no or unknown; treat unknown as active. Record age is not an input.

### To plan-actions A2.3 (a re-read that does not size the disk)
Yes: `ctx.scan({ only: <path>, blocks: ["state", "activity"] })`. Identity always comes; every
`activity_signals` collector is pulled in when you name `activity`, so you cannot drop the
session signal by forgetting `origin`. No verdict on a narrowed read - use `isActive` and your own
refusal checks.

### To plan-actions A2.4 (three small things)
(a) Yes, one `FAIL <case name>` line per failed case, before the summary. (b) Yes, `archive_dir`
is a documented top-level key of the machine file, handed on uninterpreted. (c) Yes, `ctx.stateDir`
beside the machine file, moved with it in tests, refused inside a work tree; your saved dry runs go
under `plans/` there (listed in the contract's state-directory table).

### To plan-lifecycle T2 (what `life1` needs from the frame)
1. `ctx.entry` (real path) plus `ctx.scopeArgv`; spawn the entry with both and `ctx.env`, so the
   child sees the same machine file and state directory. No in-process "run another verb".
2. A full `ctx.scan({ only })` carries `disk` once `inv3` is in; do not pass `blocks` there.
3. Yes: the kit builds linked worktrees and a record checkout on its own branch with a populated
   record directory (names from `record-location.mjs` constants), and gives you its isolated
   environment and the real bin directory to spawn `safe-write.mjs` and `safe-resolve.mjs`.
4. Nothing to add; locating the record by spawning `safe-resolve.mjs` keeps S94 clear.

### To plan-lifecycle T1.2 (end-of-run recency)
Answered as actions A2.2 above: one `isActive`, the caller waives the three git sources; a
session signal, a failed signal source, and every refusal of `park` still hold.

### To plan-view T7.5 (two depths, saved file)
Yes to both. The loader walks every depth under `bin/lib/wtmap/` and a case loads a module two
levels down. The schema validator and the saved-inventory reader are pure exports of `inv1`
core, importable by any lib; `table` and `map` read a saved file only through the reader.

### To the orchestrator (decision 0001)
If the owner says yes, the panel serves `inventory.json` from the state directory, written by
`map` (view) and read through `inv1`'s reader. The contract names that place; no milestone added.
