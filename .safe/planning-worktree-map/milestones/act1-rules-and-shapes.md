---
id: act1
slug: rules-and-shapes
owns:
  - skills/threadmill/bin/lib/wtmap/actions/rules/**
depends_on: [inv1]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case and mutation listed under `## Gate`.
out_of_scope:
  - Changing anything - no deletion, ref, journal append, lock or saved dry run; those are act2 and act3. Every case asserts the fixture is untouched.
  - Sizing, hard-link accounting and the kept-file listing - inv3's visitor on this walker.
  - Any built-in, default or suggested allowlist or discard entry, Threadmill's own runtime files included, and any command that edits the allowlist.
  - Reading `field.yml` - the allowlist lives in the machine file only.
  - Deciding what counts as active, idle or protected - `verdict.mjs` (inv2); this milestone never reads activity.
  - Sentences and Polish labels - a refusal is a code with data.
  - Reading the registry - the folds take the event list as an argument; nothing here imports a registry or provenance module.
expected_coordination:
  - inv1 - the harness, the hermetic fixture kit, the git runner and `ctx.limiter` (the walker runs under it) come from there. The machine file arrives parsed as `ctx.config`, so the loader is a pure function of that object and a repo path. inv1 writes the allowlist grammar and `archive_dir` into `references/worktree-map.md`; a deviation is a thread to the orchestrator; do not edit that file.
  - inv3 walks with a visitor and calls the matcher and the predicate; it never re-derives them. Fix the visitor's and the predicate's exact signatures with inv3 by thread before either side builds.
  - act2, act3 and act4 consume the walker (apply-time re-walk, park verification, recover's finish), the refusal codes, the event shapes and the folds. They are the spec for those milestones; change one only by thread.
  - prov2 imports `unparkLinks(events)` to carry records over to an unparked worktree; prov2 depends on this milestone, never the reverse.
  - prov1 - the folds take the events of prov1's memoized registry read, torn lines flagged, as a plain argument (the repo-scope `registry` block in the inventory carries no events). No import: this milestone depends on inv1 alone, so the rules are built and mutated before any deleting code exists.
  - view2 runs its copied block through the plan validator. The agreed form is in `areas/actions/artifacts/shapes.md`, section 1; a field change is a thread to view2.
---

## Scope

You own the rules every action obeys, and nothing here changes anything: the one no-follow walker and pure matcher that sizing, slim, park and recover share, the predicate that says whether a path in a worktree may be deleted (C3), the reader of the owner's allowlist, the validator for a copied plan, the event shapes, the closed list of refusal codes, and the three folds over the journal: parked, interrupted and unpark links.

## Why it is its own milestone, first in the area

The predicate authorizes deletion and the walker decides what verification sees, so both are
built and mutated with no deleting code beside them. inv3 and view2 need them early and must not
wait for `park`. Milestone shape: `skills/threadmill/SKILL.md` -> "For planners". Contracts C1-C3:
`.safe/confer/2026-11-13-2200-worktree-map-approach.md`. Shapes and the working code list:
`.safe/planning-worktree-map/areas/actions/artifacts/shapes.md`.

## Settled for the agent (engineering choices, already made)

- **The allowlist lives in the machine file only.** Per repo, keyed by absolute path:
  `rebuildable: [{ root, rebuild }]` and `discard: [{ glob }]`. The tool is machine-wide and must
  work on repos without a `field.yml`; the `/t-w` skill asks and writes the file, the owner never
  edits it by hand. Repo keys and worktree paths are compared as real paths.
- **The pattern language is small on purpose.** Relative to the worktree; literal segments, `*`
  inside one segment, `**` across segments; nothing else. Refused: absolute, empty, `.`, `..`,
  any `.git` segment, a pattern matching the worktree root itself, a `rebuildable` entry without
  a non-empty `rebuild`. One bad entry refuses the repo's whole section (`allowlist-invalid`): a
  typo must neither widen nor quietly narrow it.
- **The walker.** One no-follow walk with a visitor, shared by inv3 (sizing and matching on the
  same pass), act2's apply-time re-walk, act3's verification and act4's finish. Each entry is
  reported with type, mode, size, allocated blocks, device and inode. A symlink is reported as a
  link and never entered; an unreadable entry is reported as an error, never skipped; a `.git`
  entry is reported, so nested repositories and worktrees are seen. It runs under `ctx.limiter`.
- **The matcher** is pure: the repo's entries and a relative path in, the matching rule or none
  out. No I/O.
- **The predicate runs all of C3's checks, every time,** over the whole candidate list of one
  worktree: one `git check-ignore --stdin -z` and one `git ls-files -z` for that worktree, never
  one per path. A candidate is disposable only when an entry matches it; git ignores it; no index
  entry lives under it; every path component from the worktree root down is a real directory,
  not a symlink, and the real path stays inside the worktree's real path; and the walk of the
  same pass met no `.git` entry inside it. Ignored and untracked are two checks; neither replaces
  the other. A discard glob expands to regular files only; a directory or symlink match is never
  a target. Out per candidate: rule, kind (`rebuild` or `discard`), rebuild command, disposable or
  not, reason codes.
- **Refusal codes** are one closed exported list with the data keys of each, covering every
  action milestone; act2-act4 add none without a thread here. Where the verdict names the same
  fact it keeps one spelling (`locked`, `operation-in-progress`, `unmerged-index`,
  `nested-repository`, `submodules`, `main-checkout`, `current-session`, `active`, `probe-error`,
  `record-in-use`). Working list: shapes sketch, section 5, plus `run-end-unverified` (act2's
  check of the marker against the run's agent file) and `record-in-use` (act2's refusal of a
  record checkout a run still uses).
- **Plan validator.** `wtmap_plan` must be 1; `action` is `park` or `slim`; `id`, `repo` and an
  absolute `path` are present; `observed.head` is a full OID; optional `run_end` is
  `{ head, record, agent }` for a member or `{ head, record, record_checkout: true }` for the
  record checkout - a full OID and an absolute path - which act2 then verifies against the
  committed record (decision 0002); optional `by` is a small object copied into events. Other
  fields are ignored and authorize nothing. Any violation refuses the whole plan.
- **The folds**, all pure, events in, list out; a torn line is never an event. Parked: a `park`
  `completed` with no later `unpark` `completed` for the same `op_id`. Interrupted: a `park` or
  `slim` `prepared` with no later `completed` or `rolled-back` for the same `op_id`.
  `unparkLinks(events)`: per `unpark` `completed`, the new worktree's id and path, its
  `parked: { op_id, worktree_id, path }` link and the `ts` of the `park` `completed` line with
  that `op_id`, null when that line is missing.
- **Event shapes.** `kind: "action"` with `op`, `phase`, `op_id` and a payload per op and phase
  (shapes sketch, section 3), validated before act2 appends them.
- **Mutation campaign, and why here.** A wrong "disposable" deletes the owner's files with nothing
  to restore them from, and a walker that follows a link or skips an unreadable entry makes
  park's verification pass on what it never saw. Each mutation in `## Gate` targets one rule; one
  that leaves the gate green is a finding to report, not a mutation to drop.

## Traps

- **`git check-ignore` stays silent for tracked paths** unless told otherwise, and a directory
  needs its trailing slash to match a directory-only pattern (`node_modules/`). That silence is
  why a force-added file under an ignored root needs the separate index check.
- **A symlink in an ancestor** (`infra -> /elsewhere`) defeats a check on the final path (confer).
- **`.terraform`:** only `providers/` is disposable; the backend pointer and workspace choice
  stay. The owner's entry is `infra/**/.terraform/providers`, never `.terraform`.
- **Case-insensitive volumes.** Match entries against the real path git and the filesystem
  report, case-sensitively; a mismatch only refuses, which is the safe side.

## Gate

Cases under `bin/lib/wtmap/actions/rules/`, on hermetic fixtures:

1. An allowlisted root is disposable only when git ignores it, nothing tracked lives under it, no
   path component between the worktree and it is a symlink or leaves the worktree, and no
   repository or worktree is nested in it.
2. A discard glob expands to single regular files, each checked the same way.
3. A repo with no allowlist, or with one invalid entry, has nothing disposable.
4. The predicate runs one `git check-ignore --stdin -z` and one `git ls-files -z` per worktree,
   whatever the number of candidates, counted through inv1's runner.
5. The walker reports a symlink (one pointing outside the worktree included) as a link without
   entering it, an unreadable directory as an error entry and a nested `.git` entry as such, and
   never has more entries in flight than the limiter allows.
6. The matcher keeps `*` inside one segment, lets `**` cross segments and treats nothing else as
   special.
7. The plan validator accepts a mixed park-and-slim plan in the agreed copied form and refuses a
   wrong version, an unknown action, a duplicate row, a relative path and a `run_end` marker
   without a full OID or an absolute record path.
8. The parked and interrupted folds answer correctly over interleaved operations and a torn last
   line; `unparkLinks` returns each link with the time of its `park` `completed` line, and null
   when that line is missing.
9. The fixture is byte- and mtime-identical afterwards.

Mutations, run once by the building agent (`--selftest --only actions/rules/ --bail`) and listed
in its handoff; the harness exits 1 after each: dropping the ignored check; dropping the
tracked-descendants check; checking only the final path for symlinks; dropping the
nested-repository check; accepting `..` in an entry; letting a discard glob match a directory;
letting the walker enter a symlinked directory; letting the walker skip an unreadable directory
without reporting it.

## Cut

A command that edits the allowlist; any selector by age or verdict ("all idle"); globs richer
than `*` and `**`.
