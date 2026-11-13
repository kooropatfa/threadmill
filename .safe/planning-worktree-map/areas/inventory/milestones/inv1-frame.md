---
id: inv1
slug: frame
owns:
  - skills/threadmill/bin/worktree-map.mjs
  - skills/threadmill/bin/lib/wtmap/inventory/core/**
  - skills/threadmill/references/worktree-map.md
depends_on: []
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 and prints `worktree-map-selftest: <n>/<n> PASS, 0 FAIL`, with cases on hermetic git fixtures proving that `scan` lists every registered worktree of every repo under the configured roots plus one missing and one unregistered directory, each with its full HEAD OID where git has one; that the whole fixture (worktrees, git dirs, fake home) is byte- and mtime-identical after the scan; that a throwing collector yields an `error` block named in that row's `errors` and leaves every other row intact; that an unrunnable `git`, a malformed machine file or a plug-in module that fails to load exits 2 with nothing on stdout; and that every field the schema validator accepts is named in `skills/threadmill/references/worktree-map.md` - while `node skills/threadmill/bin/safe-selftest.mjs` still reports 0 FAIL.
out_of_scope:
  - No probe of a worktree's content - git state, absorbed evidence, activity, sizes and the verdict rules are inv2 and inv3; this milestone ships the seam they plug into, and a row says `verdict-unavailable` until they land.
  - No verb besides `scan`, `--help` and `--selftest` - `table`, `map`, `plan`, `park`, `apply`, `unpark`, `slim`, `recover`, `born`, `note` and `run-end` arrive through other areas' `command.mjs` files.
  - No write by `scan`, anywhere - no output file, no cache, no registry entry, no fetch, no creation of the machine file.
  - No external binary besides `git` (no `du`, `gh`, `rg`, `sqlite3`, `open`), and no reading of the Paradev database, session transcripts or `field.yml`.
  - No meaning for the per-repo `rebuildable` and `discard` lists of the machine file - the entry parses the file and hands it on; the actions area interprets those lists.
  - No repair, adoption or removal of missing or unregistered directories - they are listed with what is known.
  - No registration in `bin/selftest.mjs`, no SKILL.md, README or catalog text (lifecycle).
expected_coordination:
  - Every other milestone of the plan plugs in here through three module names (`command.mjs`, `collect.mjs`, `selftest.mjs`). The seam, the `ctx` object, the exit classes and the summary line are fixed in `.safe/planning-worktree-map/areas/inventory/threads.md`; change one only by thread, because other `done_when` lines name them.
  - provenance and actions do not edit the contract document - copy the field lists of `origin` and `about` from the provenance shapes sketch and the allowlist section of the machine file from the actions sketch, and take later changes by thread.
  - lifecycle registers the harness in `bin/selftest.mjs` against the summary line; the `/t-w` skill offers to write the machine file and passes PR lists.
  - inv2 and inv3 treat the contract document and the schema validator as their spec; a field or reason-code change is a thread to this milestone, or to the orchestrator once it is collected.
---

## Scope

Owns the `worktree-map` CLI entry and the inventory frame: it loads every area's commands, collectors and selftest cases from well-known module names, finds every repo and worktree under the configured roots (registered, missing, and directories git does not know), and prints one versioned JSON inventory whose shape, error model and plug-in rules it documents in `references/worktree-map.md`. `scan` only reads; a probe that cannot run is an error on that row, never an empty result.

## Why it is first

Every other milestone of this plan plugs into this one - four of them already name its harness in
their `done_when`. It is deliberately the smallest thing that makes that possible: the frame and
the written contract, with no knowledge of what is inside a worktree. Milestone shape and sanity
gate: `skills/threadmill/SKILL.md` -> "For planners".

## Settled for the agent (engineering choices, already made)

- **The seam** is the section "The seams I offer" of
  `.safe/planning-worktree-map/areas/inventory/threads.md`: three module names found anywhere
  under `bin/lib/wtmap/`, three collector scopes (`worktree`, `repo`, `inventory`), the `ctx`
  object, fail-closed loading, the exit classes 0-4, `--help` generated from the loaded verbs.
- **Scope flags belong to the entry** (machine file, roots, repos, the current worktree, PR list
  files per repo). They shape `ctx.scan()` for every verb; a verb's `argv` holds only its own.
- **Libs stay inert** (`references/bin-architecture.md` §2). The entry owns argv, printing and
  the exit code; everything under `bin/lib/wtmap/` returns. `safe-selftest.mjs` S99 is not
  recursive, so the harness carries its own inertness case over `bin/lib/wtmap/**`. Every area's
  gate runs it, so a module that prints at import is caught in its own milestone.
- **Resolve the plug-in directory from the entry's real path** - bins run through the skills
  symlink farm (`bin/selftest.mjs` shows the pattern). The loader takes that directory as a
  parameter so a case can point it at a temp tree holding a broken module.
- **One git runner** for every area: argv only, no shell, `--no-optional-locks`, result returned
  with exit code and stderr, never swallowed. git older than the version `merge-tree --write-tree`
  needs is exit 2 with the version named.
- **Machine file**: one JSON file, read once here, handed on as `ctx.config` with unknown keys
  kept. Shape in the contract sketch. Path overridable by flag and environment; the cases always
  override it and run under a fake home. Without the file `scan` covers the repo it runs in.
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
- **Verdict hook**: after the collectors of a row, call the function exported by
  `bin/lib/wtmap/verdict.mjs`. Absent file -> state `unknown`, reason `verdict-unavailable`.
- **Schema validator**: exported, so another area can run its fixture inventory through it. It
  checks the envelope and inventory's own blocks; a foreign block only has to be a value or an
  error envelope.
- **The harness**: summary line, exit contract, `t.skip(reason)` (skips are listed by name) and
  `t.flags` as in the threads file. The fixture kit builds hermetic repos with linked worktrees
  and a local "remote", isolated from the user's git config and home. The read-only case runs the
  whole scan with every collector installed at that moment, so later milestones are covered by it
  without touching it.
- No mutation campaign: nothing in this milestone deletes or moves anything.
