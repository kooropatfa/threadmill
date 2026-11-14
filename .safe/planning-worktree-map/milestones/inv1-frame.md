---
id: inv1
slug: frame
owns:
  - skills/threadmill/bin/worktree-map.mjs
  - skills/threadmill/bin/lib/wtmap/inventory/core/**
  - skills/threadmill/references/worktree-map.md
depends_on: []
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 and prints `worktree-map-selftest: <n>/<n> PASS, 0 FAIL`, with cases on hermetic git fixtures proving that `scan` lists every registered worktree of every repo under the configured roots plus one missing and one unregistered directory, each with its full HEAD OID where git has one; that the whole fixture (worktrees, git dirs, fake home, state directory) is byte- and mtime-identical after the scan; that a throwing collector yields an `error` block named in that row's `errors` and leaves every other row intact; that a read limited to one path and named blocks runs no other collector and computes no verdict; that a plug-in module two directories below `bin/lib/wtmap/` is loaded; that a deliberately failing case prints `FAIL <its name>` and makes the harness exit 1; that an unrunnable `git`, a malformed machine file or a plug-in module that fails to load exits 2 with nothing on stdout; that the state-directory lookup refuses a directory inside a git work tree and the exported state-directory function, given only a home and an environment, names the directory `ctx.stateDir` holds; that the saved-inventory reader refuses a malformed, partial or newer-schema file; and that every field the schema validator accepts is named in `skills/threadmill/references/worktree-map.md` - while `node skills/threadmill/bin/safe-selftest.mjs` still reports 0 FAIL.
out_of_scope:
  - No probe of a worktree's content - git state, absorbed evidence, activity, sizes and the verdict rules are inv2 and inv3; this milestone ships the seam they plug into, and a row says `verdict-unavailable` until they land.
  - No verb besides `scan`, `--help` and `--selftest` - `table`, `map`, `plan`, `park`, `apply`, `unpark`, `slim`, `recover`, `born` and `run-end` arrive through other areas' `command.mjs` files.
  - No write by `scan`, anywhere - no output file, no cache, no registry entry, no fetch, no creation of the machine file or of the state directory.
  - No writer of the saved inventory file - the view area writes it; this milestone names where it lives and reads it back through the validator.
  - No external binary besides `git` (no `du`, `gh`, `rg`, `sqlite3`, `open`), and no reading of the Paradev database, session transcripts or `field.yml`.
  - No meaning for the per-repo `rebuildable` and `discard` lists or for `archive_dir` - the entry parses the machine file and hands it on; the actions area interprets those keys.
  - No collector of parked worktrees or interrupted operations - those are the actions area's (`act2`, `act3`); the frame places their blocks at repo scope, `repos[].parked` and `repos[].interrupted` (orchestrator ruling 1).
  - No repair, adoption or removal of missing or unregistered directories - they are listed with what is known.
  - No registration in `bin/selftest.mjs`, no SKILL.md, README or catalog text (lifecycle).
expected_coordination:
  - Every other milestone of the plan plugs in here through three module names (`command.mjs`, `collect.mjs`, `selftest.mjs`). The seam, the `ctx` object, the exit classes and the summary line are fixed in `.safe/planning-worktree-map/areas/inventory/threads.md`, section "The seams I offer"; change one only by thread, because other `done_when` lines name them.
  - The contract document is written whole here, every area's section included, from the planning sketches: `origin` and `about` from the provenance shapes sketch (sections 1, 3-4; `about.note` stays in the shape and is always null in v1, decision 0202 is in the backlog); inv2's `record` block (the in-use facts of a record checkout); the allowlist grammar, `archive_dir`, the policy keys and the `parked` / `interrupted` blocks at repo scope from the actions sketch. It says plainly that rescue refs and the registry live in the repo's `.git`, so after a re-clone nothing can be unparked, while the archive copies survive. No other milestone edits it: a deviation found later is a thread to the orchestrator, applied as one doc-sync commit at a wave boundary while nobody else writes the file.
  - lifecycle registers the harness in `bin/selftest.mjs` against the summary line exactly as spelled in the threads file; the `/t-w` skill offers to write the machine file and passes PR lists. Its end-of-run command spawns this entry, so `ctx.entry`, `ctx.scopeArgv` and the fixture kit's hermetic environment are its interface.
  - view reads a saved inventory through this milestone's reader only - view1 renders its refusal and never parses; the panel tab (view3, decision 0001 confirmed `both`) finds the file through the state-directory function and reads it through the same reader.
  - inv2 and inv3 treat the contract document and the schema validator as their spec; a field or reason-code change is a thread to this milestone, or to the orchestrator once it is collected.
---

## Scope

Owns the `worktree-map` CLI entry and the inventory frame: it loads every area's commands, collectors and selftest cases from well-known module names, finds every repo and worktree under the configured roots (registered, missing, and directories git does not know), and prints one versioned JSON inventory whose shape, error model, plug-in rules, state directory and saved-file reader it documents in `references/worktree-map.md`. `scan` only reads; a probe that cannot run is an error on that row, never an empty result.

## Why it is first

Every other milestone of this plan plugs into this one and names its harness in `done_when`. It
is deliberately the smallest thing that makes that possible: the frame and the written contract,
with no knowledge of what is inside a worktree. Milestone shape and sanity gate:
`skills/threadmill/SKILL.md` -> "For planners".

## Settled for the agent (engineering choices, already made)

- **The seam** is the section "The seams I offer" of
  `.safe/planning-worktree-map/areas/inventory/threads.md`: three module names found at any depth
  under `bin/lib/wtmap/` (the view area ships one pair in `view/` and one in `view/page/`), loaded
  in sorted path order; three collector scopes (`worktree`, `repo`, `inventory`); the `ctx`
  object; fail-closed loading; the exit classes 0-4; `--help` generated from the loaded verbs.
- **A read can be narrowed.** `ctx.scan({ only, blocks })` reads one path and runs only the named
  collectors, plus the blocks they declare in `needs`, plus every collector that declares it
  carries activity signals whenever `activity` is named (so a re-read cannot lose a live-session
  signal by forgetting a block). A narrowed read computes no verdict and marks itself partial in
  `scope`. It exists so the actions area can re-read a worktree twice at apply time without
  walking the disk.
- **Scope flags belong to the entry** (machine file, state directory, roots, repos, the current
  worktree, PR list files per repo). They shape `ctx.scan()` for every verb; a verb's `argv`
  holds only its own. `ctx.scopeArgv` returns the scope flags this process was started with, so a
  verb that spawns the entry (lifecycle's end-of-run command) keeps the same machine file and
  state directory in the child.
- **Libs stay inert** (`references/bin-architecture.md` §2). The entry owns argv, printing and
  the exit code; everything under `bin/lib/wtmap/` returns. `safe-selftest.mjs` S99 is not
  recursive, so the harness carries its own inertness case over `bin/lib/wtmap/**`. Every area's
  gate runs it, so a module that prints at import is caught in its own milestone.
- **Resolve the plug-in directory from the entry's real path** - bins run through the skills
  symlink farm (`bin/selftest.mjs` shows the pattern). The loader takes that directory as a
  parameter so a case can point it at a temp tree holding a broken module or a failing case.
- **One git runner** for every area: argv only, no shell, `--no-optional-locks`, result returned
  with exit code and stderr, never swallowed. git older than the version `merge-tree --write-tree`
  needs is exit 2 with the version named.
- **Machine file**: one JSON file, read once here, handed on as `ctx.config` with unknown keys
  kept. Top-level keys documented in the contract: `roots`, `policy` (inventory's
  `active_within_days` and `record_offer_after_days`, actions' `live_within_minutes` and
  `archive_max_bytes`), `archive_dir` (actions; the code default is generic and `/t-w` offers the
  owner's folder) and `repos` (with the actions area's `rebuildable` / `discard` lists beside
  `bases` and `remote`). Path overridable by flag and environment; the cases always override it
  and run under a fake home. Without the file `scan` covers the repo it runs in.
- **State directory**: one directory outside every repo, next to the machine file by default
  (and next to an overridden machine file, so a test that moves one moves both), with its own
  flag. Looking it up refuses a path inside any git work tree (exit 2) and creates nothing; the
  first verb that writes creates it owner-only through one core helper. Each area writes under
  its own entry name, listed in the contract: the last saved inventory and the page (view), saved
  dry runs (actions). `scan` never touches it. The
  directory is ONE exported pure function of home and environment (environment overrides for
  the machine file and for the directory itself); `ctx.stateDir` is its result, and the panel
  route (view3) calls the same function outside the CLI (orchestrator ruling 6). The saved
  inventory's path is derived from it in the same module.
- **Saved inventory**: the contract names its place (`inventory.json` in the state directory)
  and its rule (written whole, owner-only). Core exports a reader that parses, validates and
  refuses a partial read or a schema it does not know; `table`, `map` and the panel tab use it,
  never their own parsing. The schema validator itself is a pure export a lib can import.
- **Discovery**: repos are found under the roots by their `.git` entry and grouped by common git
  dir; worktrees come from git's own listing. An unregistered directory is a sibling of registered
  worktrees that git does not list, or a directory whose `.git` file points at an admin dir that
  is gone. The agent settles and documents the exact rule.
- **Identity**: opaque `id` hashed from the common git dir and git's own worktree name, valid as
  one ref path component, exported as a function. It is reused when a new worktree takes a
  removed one's name; the document says so. `record_checkout` comes from the name constants in
  `bin/lib/record-location.mjs` only - import the constants, call no resolver (S94's table in
  `safe-selftest.mjs` must stay untouched).
- **Bases per repo**: the machine file's list, else the remote's default branch, else the branch
  of the main checkout; the remote-tracking ref is preferred when it exists; each carries its full
  OID and when it was last observed. None found is `no-base`, never a guess.
- **Verdict hook**: after the collectors of a row in a full read, call the function exported by
  `bin/lib/wtmap/verdict.mjs`. Absent file -> state `unknown`, reason `verdict-unavailable`.
- **Schema validator**: checks the envelope and inventory's own blocks; a foreign block only has
  to be a value or an error envelope.
- **The harness**: summary line, exit contract, one `FAIL <case name>` line per failed case and
  one `SKIP <case name>: <reason>` line per skip, `t.skip(reason)`, `t.flags`, as in the threads
  file. The fixture kit builds hermetic repos with linked worktrees, a local "remote", and a
  record checkout on its own branch with a populated record directory (names from the constants
  of `bin/lib/record-location.mjs`), isolated from the user's git config and home. It hands out
  that hermetic environment and the real bin directory, so a case can spawn this entry or
  `safe-write.mjs` / `safe-resolve.mjs` under the same isolation. The read-only case runs the
  whole scan with every collector installed at that moment, so later milestones are covered by
  it without touching it.
- No mutation campaign: nothing in this milestone deletes or moves anything.
