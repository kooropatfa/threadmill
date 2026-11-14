---
id: inv1
slug: frame
owns:
  - skills/threadmill/bin/worktree-map.mjs
  - skills/threadmill/bin/lib/wtmap/inventory/core/**
  - skills/threadmill/references/worktree-map.md
  - skills/threadmill/bin/selftest.mjs
depends_on: []
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case listed under `## Gate`, and `node skills/threadmill/bin/selftest.mjs` exits 0 with a `worktree-map` row among the harnesses it ran.
out_of_scope:
  - Any probe of a worktree's content - git state, the record, activity, liveness, sizes, provenance and the verdict rules are inv2, inv3 and prov2; a row says `verdict-unavailable` until `verdict.mjs` lands.
  - Any verb besides `scan`, `--help` and `--selftest` - every other verb arrives through another area's `command.mjs`.
  - Writing the saved inventory, the page, a dry run or an archive - view2, act2 and act3 write them through this milestone's two home-write helpers; `scan` creates nothing, not even the state directory.
  - A meaning for the per-repo `rebuildable` and `discard` lists, `archive_dir` or `archive_max_bytes` - handed on in `ctx.config`; act1 and act3 interpret them.
  - The `parked` and `interrupted` collectors (act3, act2) - the frame places their blocks at repo scope.
  - Repairing, adopting or removing missing or unregistered directories - they are listed with what is known.
  - Reading `field.yml` or the panel's config - `/t-w` seeds `roots` from the panel's discovery roots once (life2); the map reads only its machine file.
  - SKILL.md, README, catalog text, the `/t-w` skill and `safe-selftest.mjs` (life2) - the one edit outside this area is the `HARNESSES` entry.
expected_coordination:
  - Every other milestone plugs in through `command.mjs`, `collect.mjs` and `selftest.mjs`. The seam is the section "The seams I offer" of `.safe/planning-worktree-map/areas/inventory/threads.md` with the amendments settled below (the `light` flag replaces `needs` and narrowed blocks; `ctx.run` replaces `ctx.scopeArgv`). Change one only by thread: other milestones' `## Gate` sections name them.
  - The contract document is written whole here, every area's section included, from the planning sketches and the settled list below. No other milestone edits it; a deviation found later is a thread to the orchestrator, applied as one doc-sync commit at a wave boundary.
  - prov1 derives a repository's common git dir and repo id only through the identity function exported here; `record-location.mjs` `repoPaths` falls back to the working directory and is not used for this.
  - act2 (saved dry runs), act3 (`archive_dir`) and view2 (the page and the saved inventory) make every home write through `refuseInsideWorkTree` and `writeStateFile`.
  - act2, act3, life1 and `plan` re-read through `ctx.scan({ only, light: true })`. inv2's `state`, `activity` and `record` collectors and prov2's `liveness` declare `light`; inv3's `disk` and prov2's `origin` and `about` do not.
  - life1 runs other verbs through `ctx.run(verb, argv, stdin)`; it still spawns `safe-write.mjs` and `safe-resolve.mjs` under the fixture kit's hermetic environment.
  - inv2 bounds its git processes through the runner's count; act1's walker and prov2's transcript reader run under `ctx.limiter`; inv3 reads `--fresh-sizes` from the context.
  - life2 makes `safe-selftest.mjs` S99 recursive under `bin/lib/`, widens S94's import regex to any depth with one exemption row per wtmap module that imports a record lib (until then a module stays inert by review), and seeds `roots` on `/t-w`'s first run. It no longer touches `bin/selftest.mjs`.
  - This milestone's one record-lib import, for life2's S94 row: core imports the name constants of `bin/lib/record-location.mjs` only (the worktree names for the `record_checkout` hint, the record-directory names for the fixture kit) and calls no resolver. Send life2 the importing module's path and that reason by thread.
  - view reads a saved inventory only through this milestone's reader; view3's panel route imports only the `stateDir` leaf module and nothing else from `bin/lib/wtmap/`. Open PR #63 also edits `bin/selftest.mjs`: add the one entry by content, wherever the table is when you build.
---

## Scope

You own the `worktree-map` entry and the inventory frame: it loads every area's verbs, collectors and selftest cases by module name, finds every repo and worktree under the configured roots (registered, missing, unregistered), and prints one versioned JSON inventory. `scan` only reads. You also own the contract document, the harness and its registration, and the helpers every area shares: identity, the git runner, the light re-read, in-process verbs and the two home-write guards.

## Why it is first

Every other milestone plugs into this one and names its harness. It is the smallest thing that
makes that possible: the frame, the shared helpers and the written contract, with no knowledge of
what is inside a worktree. Milestone shape: `skills/threadmill/SKILL.md` -> "For planners".

## Settled for the agent (engineering choices, already made)

- **The seam**: three module names found at any depth under `bin/lib/wtmap/`, loaded in sorted
  path order; collector scopes `worktree`, `repo`, `inventory`; the `ctx` object; fail-closed
  loading; exit classes 0-4; `--help` generated from the loaded verbs. A collector descriptor is
  `{ key, scope, collect, light?, activity_signals? }`. There is no `needs`: a collector never
  reads another block, and a probe two collectors share goes through `ctx.memo`. A collector that
  declares activity signals must also declare `light`; the loader refuses one that does not
  (a load failure, below), so no re-read can lose a live signal. The envelope's
  `scope.activity_blocks` names the declaring keys, so `isActive` can tell a failed or absent
  declaring block from one that does not exist. `selftest.mjs` modules are imported only under
  `--selftest`.
- **Exit 2 is only the environment** (C6). A plug-in module that fails to load (does not import,
  claims a taken verb or key, an activity-signals collector without `light`) is a code defect:
  a verb stops with nothing on stdout, the file named, and the class of a throw (4); under
  `--selftest` it and a `selftest.mjs` that throws at import are each a `FAIL <case name>` line
  naming the module, exit 1. Under `--selftest`, exit 2 with `worktree-map-selftest: COULD NOT RUN`
  is reserved for no usable git (missing or below the stated version), a Node below the minimum
  the contract states, and an unreadable fixture root. `bin/selftest.mjs` reads exit 2 as "could
  not run, nothing regressed", so a broken module there would hide as an environment problem.
- **The light re-read.** `ctx.scan({ only: <path>, light: true })` reads one worktree from its
  path, lists no root, and runs only collectors that declare `light` (that row, and its repo at
  repo scope): identity, state, activity with liveness, and the `record` block. No disk walk, no
  `origin`, no `about`, no verdict; marked partial in `scope`. A full `ctx.scan({ only })`
  without `light` runs everything for that row.
- **In-process verbs.** `ctx.run(verb, argv, stdin)` runs a loaded verb with the caller's scope
  (machine file, state directory, environment) and returns `{ code, out, err }`: the same text
  and exit class the verb gives as a process, a throw coming back as 4. Each call gets a fresh
  scan memo, so a verb run this way re-reads everything it would re-read as a process.
- **Scope flags belong to the entry**: machine file, state directory, roots, repos, the current
  worktree, PR list files per repo, `--fresh-sizes`. A verb's `argv` holds only its own flags.
- **Libs stay inert** (`references/bin-architecture.md` section 2): the entry owns argv,
  printing and the exit code; everything under `bin/lib/wtmap/` returns.
- **Plug-in directory from the entry's real path** (bins run through the skills symlink farm;
  `bin/selftest.mjs` shows the pattern). The loader takes it as a parameter, so a case can point
  it at a temp tree.
- **One git runner**: argv and optional stdin, no shell, `--no-optional-locks`, result returned
  with exit code and stderr, never swallowed. It counts the processes it spawns, so a gate can
  bound them. git older than what `merge-tree --write-tree --stdin` and
  `for-each-ref %(ahead-behind:)` need is exit 2 with the version named.
- **Bounded work.** Discovery stops descending at the first `.git` and at a stated depth (written
  in the contract), then runs one `git worktree list --porcelain -z` per common git dir. One
  limiter, `ctx.limiter` (about half the cores), is shared by the git runner, act1's walker and
  prov2's transcript reader. The scan lowers its own priority (`os.setPriority`,
  `PRIORITY_BELOW_NORMAL`) when it starts.
- **Machine file**: one JSON file, read once, handed on as `ctx.config` with unknown keys kept.
  Keys: `roots`, `policy` (`active_within_days`, `record_offer_after_days`,
  `archive_max_bytes`), `archive_dir` and `repos` (`bases`, `remote`, and the actions area's
  `rebuildable` / `discard`). Path overridable by flag and environment; the cases always override
  it under a fake home. Without the file `scan` covers the repo it runs in.
- **Roots and the panel.** The contract says how the two lists relate: `/t-w`'s first run seeds
  `roots` from the panel's discovery roots (its built-in defaults plus
  `panel-config.mjs --get panel.discovery_roots`); after that each list is edited on its own, and
  the map reads only `roots`.
- **State directory**: `stateDir(home, env)`, a pure leaf in its own module that imports only
  `node:path` and `node:os` (C13): overrides for the machine file and for the directory, next to
  the machine file by default and moved with an overridden one. No git call, no refusal, nothing
  created at lookup. `ctx.stateDir` is its result; the panel route imports that leaf and nothing
  else under `bin/lib/wtmap/`. Entries: `inventory.json` and the page (view2), `plans/` (act2).
- **Two home-write helpers.** `refuseInsideWorkTree(path)` refuses a path inside any git work
  tree or git directory, listed by a root or not, by asking git from the nearest existing
  ancestor. `writeStateFile` writes whole: it first passes the target through
  `refuseInsideWorkTree` (the inside-a-work-tree refusal happens here, at write time, before
  anything is created), then a 0700 directory created if missing, a 0600 temp file, fsync,
  rename; every failure is thrown with its errno and leaves the previous file intact. No other
  module writes under home.
- **Saved inventory**: `inventory.json` in the state directory, written whole and owner-only.
  Core exports the reader (parse, validate, refuse a partial read, a newer schema or a malformed
  file) and the schema validator as pure functions; nobody else parses the file.
- **Discovery of the unknown**: an unregistered directory is a sibling of registered worktrees
  that git does not list, or a directory whose `.git` file points at an admin dir that is gone.
  The agent settles and documents the exact rule.
- **Identity**: one exported function, a path in, the common git dir, repo id and worktree id
  out; it throws when git cannot answer and never falls back to the working directory. The
  worktree id is opaque hex from the common git dir and git's own worktree name, valid as one ref
  path component, and reused when a new worktree takes a removed one's name; the document says
  so. `record_checkout` is a name-only hint from `COORDINATION_WORKTREE_NAMES` in
  `bin/lib/record-location.mjs` (import the constant, call no resolver), for grouping only:
  whether a row IS a record checkout is inv2's `record` block.
- **Bases per repo**: the machine file's list, else the remote's default branch, else the main
  checkout's branch; the remote-tracking ref is preferred when it exists; each carries its full
  OID and when it was last observed. None found is `no-base`, never a guess.
- **Verdict hook**: after the collectors of a row in a full read, call the function exported by
  `bin/lib/wtmap/verdict.mjs`. Absent file: state `unknown`, reason `verdict-unavailable`.
- **Schema validator**: checks the envelope and inventory's own blocks; a foreign block only has
  to be a value or an error envelope. An optional block or field added later needs no schema
  bump and no migration; the document says so.
- **The contract document** carries, besides the shapes of every area (provenance's `origin`,
  `about` and `liveness`; inv2's blocks and verdict; inv3's `disk` with `measured_at`; prov1's
  repo-scope `registry`; actions' `parked` and `interrupted`, allowlist grammar and
  `archive_dir`), the rules every module obeys, stated once: zero dependencies and `git` as the
  only external binary; no network, push or branch deletion; libs inert and what S99, S92b and
  S94 of `safe-selftest.mjs` check (record-directory names only through the constants of
  `record-location.mjs`, no resolver; every wtmap module that imports a record lib has its own
  S94 exemption row with its reason, and an unlisted import is red); rescue refs and the registry live in the repo's `.git`, so
  after a re-clone nothing can be unparked, while the archive copies survive.
- **The harness**: the summary line, exit contract, `FAIL <case name>` and
  `SKIP <case name>: <reason>` lines, `t.skip(reason)` and `t.flags` of the threads file, plus
  `--only <prefix>` (cases under one module prefix) and `--bail` (stop after the first FAIL,
  summary still printed) for mutation runs. The fixture kit builds hermetic repos with linked
  worktrees, a local remote and a record checkout on its own branch with a populated record
  directory (names from the constants), isolated from the user's git config and home; it hands
  out that environment and the real bin directory. Read-only cases share one fixture built at
  most once per run; a case that writes gets its own. The read-only case runs the whole scan
  with every collector installed at that moment, so later milestones are covered without
  touching it.
- **Registration**: one `HARNESSES` entry in `bin/selftest.mjs`, spelled exactly: name
  `worktree-map`, file `worktree-map.mjs`, args `["--selftest"]`, `what`
  `"the worktree map and every area's cases, on hermetic git fixtures"` (every row carries one;
  `--help` prints it), green `/^worktree-map-selftest: \d+\/\d+ PASS, 0 FAIL/m`, cannot_run
  `[{ re: /^worktree-map-selftest: COULD NOT RUN/m, why: "the hermetic fixture could not be built" }]`,
  env_exits `[2]` (no usable git, a too-old Node, an unreadable fixture root - nothing else), and
  one line in its "WHAT IT RUNS" comment.
- No mutation campaign: nothing in this milestone deletes or moves anything.

## Gate

Cases under `bin/lib/wtmap/inventory/core/`, on hermetic fixtures:

1. `scan` lists every registered worktree of every repo under the roots plus one missing and one
   unregistered directory, each with its full HEAD OID where git has one.
2. The whole fixture (worktrees, git dirs, fake home, state directory) is byte- and
   mtime-identical after a full scan with every collector installed at that moment.
3. A throwing collector yields an `error` block named in that row's `errors`; every other row is
   intact.
4. A light read of one path succeeds while every configured root is unreadable, runs no collector
   without `light`, computes no verdict and marks itself partial; a loaded collector that
   declares activity signals without `light` stops a verb with exit 4 naming the module, and
   under `--selftest` is a `FAIL` line naming it with exit 1, never 2.
5. Discovery does not descend below a directory holding `.git` or past the stated depth, and
   runs one `git worktree list --porcelain -z` per common git dir, counted through the runner.
6. With the limiter at 2, no more than two git processes are in flight during a fixture scan.
7. A plug-in module two directories below `bin/lib/wtmap/` is loaded; a `selftest.mjs` that
   throws at import leaves `scan` working and makes `--selftest` print a `FAIL` line naming it
   and exit 1, never 2.
8. A deliberately failing case prints `FAIL <its name>` and exits 1; `--only <prefix>` runs only
   that prefix's cases; `--bail` stops after the first FAIL and still prints the summary.
9. For `scan`: an unrunnable `git`, a `git` below the stated version or a malformed machine file
   exits 2 with nothing on stdout; a plug-in module that fails to load exits 4 with nothing on
   stdout and the file named. Under `--selftest` the same broken module is a `FAIL` line naming
   it and exit 1.
10. A plug-in verb run through `ctx.run` with argv and stdin returns the same output and exit
    class as the same verb run through the entry as a process; a throwing verb returns 4; a scan
    inside it does not reuse the caller's memo.
11. The identity function gives the main clone and a linked worktree the same common git dir and
    repo id, and throws for a path outside any repository instead of answering for the working
    directory.
12. `refuseInsideWorkTree` refuses a path inside a git work tree no root lists and one inside a
    git directory, and accepts one outside both. `stateDir`, given only a home and an
    environment, names the directory `ctx.stateDir` holds, runs no git and creates nothing,
    also when that directory lies inside a work tree; a static case reads its module's import
    list and finds only `node:path` and `node:os`.
13. `writeStateFile` aimed at a state directory inside a git work tree refuses before creating
    anything; otherwise it leaves the directory 0700 and the file 0600, never shows a reader half
    a file, and on an injected failure at write, sync or rename throws with the errno and leaves
    the previous file byte-identical.
14. The saved-inventory reader refuses a malformed, a partial and a newer-schema file.
15. Every field the schema validator accepts is named in `references/worktree-map.md`.
16. Under `--selftest`, exit 2 comes only with `worktree-map-selftest: COULD NOT RUN` and a named
    cause: an unreadable fixture root gives it, and so does the version check handed a `git` or a
    Node below the stated minimum; no other failure reaches exit 2.

Second gate: `bin/selftest.mjs` runs `safe-selftest.mjs` too, whose S92b and S94 read these
files, and its `--help` lists `worktree-map` with its `what` text. A run where a harness could not run (exit 2, for example no bindable port for the panel
harness) is not a pass; the handoff carries the line of a run that could.
