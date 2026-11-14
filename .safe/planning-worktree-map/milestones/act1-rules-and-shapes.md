---
id: act1
slug: rules-and-shapes
owns:
  - skills/threadmill/bin/lib/wtmap/actions/rules/**
depends_on: [inv1]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with 0 FAIL while running the cases under `bin/lib/wtmap/actions/rules/`, which show on hermetic fixtures that an allowlisted root is disposable only when git ignores it, nothing tracked lives under it, no path component between the worktree and it is a symlink or leaves the worktree, and no repository or worktree is nested in it; that a discard glob expands to single regular files, each checked the same way; that a repo with no allowlist, or with one invalid entry, has nothing disposable; that the plan validator accepts a mixed park-and-slim plan in the agreed copied form and refuses a wrong version, an unknown action, a duplicate row, a relative path and a `run_end` marker without a full OID or an absolute record path; that both folds answer correctly over interleaved operations and a torn last line; and that the fixture is byte- and mtime-identical afterwards - and exits 1 after each of six single changes to the predicate, run once by the building agent and listed in its handoff: dropping the ignored check, dropping the tracked-descendants check, checking only the final path for symlinks, dropping the nested-repository check, accepting `..` in an entry, and letting a discard glob match a directory.
out_of_scope:
  - Changing anything - no deletion, no ref, no journal append, no lock, no saved dry run; those are act2 and act3. Every case asserts the fixture is untouched.
  - Sizes, the walk that measures them and the list of kept files - inv3 calls the predicate and does its own sizing.
  - Any built-in, default or suggested allowlist or discard entry, Threadmill's own runtime files included, and any command that edits the allowlist.
  - Reading `field.yml` - the allowlist lives in the machine file only (engineering choice below; decision 0301 was not raised).
  - Deciding what counts as active, idle or protected - that is `verdict.mjs` (inv2); this milestone never reads activity.
  - Sentences and Polish labels - a refusal is a code with data, and the view never labels action outcomes in v1.
expected_coordination:
  - inv1 - the harness, the hermetic fixture kit and the one git runner come from there. The machine file arrives parsed as `ctx.config` (inventory thread T2), so this milestone exports a pure function from that object and a repo path to the repo's two lists and reads no file itself. inv1 writes the allowlist paragraph and the `archive_dir` key into `references/worktree-map.md` from the shapes sketch; a deviation is a thread to the orchestrator; do not edit that file.
  - inv3 calls the predicate and never re-derives it (orchestrator ruling, actions thread A2.1). Fix its exact signature with inv3 by thread before either side builds - per candidate path out: rule, kind (`rebuild` or `discard`), rebuild command, disposable yes or no, reason codes.
  - view2 runs its copied block through the plan validator. A field change is a thread to view2; the agreed form is in `areas/actions/artifacts/shapes.md`, section 1 (decision 0401 withdrawn as engineering: `command`).
  - act2, act3 and act4 consume the refusal codes, the event shapes and both folds. They are the spec for those milestones; change one only by thread.
  - prov1 - the folds take the list of events its reader returns, torn lines flagged, as a plain argument. Do not import prov1 here: this milestone depends on inv1 alone so the predicate can be built and mutated before any deleting code exists.
---
## Scope

You own the rules every action obeys, and nothing here changes anything: the one predicate that says whether a path inside a worktree may be deleted (contract C3, also called by the map's disk sizing), the reader of the owner's per-repo allowlist, the validator for a plan copied from the page, the shapes of the action events, the closed list of refusal codes, and the two folds that find parked worktrees and interrupted operations in the journal.

## Why it is its own milestone, first in the area

The predicate authorizes deletion, so it is developed and mutated with no deleting code beside it.
`inv3` and `view2` need it early and must not wait for `park`. Milestone shape and sanity gate:
`skills/threadmill/SKILL.md` -> "For planners". Contracts: C1-C3 in
`.safe/confer/2026-11-13-2200-worktree-map-approach.md`. Shapes and the working code list:
`.safe/planning-worktree-map/areas/actions/artifacts/shapes.md`.

## Settled for the agent (engineering choices, already made)

- **Where the allowlist lives: the machine file only.** Per repo, keyed by absolute path:
  `rebuildable: [{ root, rebuild }]` and `discard: [{ glob }]`. Not put to the owner (planned as
  decision 0301, withdrawn): the tool is machine-wide and must work on repos that have no
  `field.yml`; either location is guarded by the same C3 checks, so neither risks his work; and
  he never edits the file by hand - the `/t-w` skill asks and writes. A second, committed source
  would only add a precedence rule. Repo keys and worktree paths are compared as real paths.
- **The pattern language is small on purpose.** Relative to the worktree; literal segments, `*`
  inside one segment, `**` across segments; nothing else (no braces, classes or negation).
  Refused: absolute, empty, `.`, `..`, any `.git` segment, a pattern that matches the worktree
  root itself, a `rebuildable` entry without a non-empty `rebuild`. One bad entry refuses the
  repo's whole section (`allowlist-invalid`): a typo must neither widen nor quietly narrow it.
- **The predicate runs all of C3's checks, every time.** Matched by an entry; ignored per git;
  no index entry under it; every path component from the worktree root down is a real directory,
  not a symlink, and the real path stays inside the worktree's real path; no `.git` entry
  anywhere inside. Ignored and untracked are two checks and neither replaces the other. A
  discard glob expands to regular files only; a directory or symlink match is never a target.
- **Refusal codes** are exported as one closed list with the data keys of each, covering every
  action milestone, so act2-act4 add none of their own without a thread here. Where inventory's
  verdict names the same fact it keeps one spelling (`locked`, `operation-in-progress`,
  `unmerged-index`, `nested-repository`, `submodules`, `main-checkout`, `current-session`,
  `active`, `probe-error`). Working list: shapes sketch, section 5, plus `run-end-unverified`
  (act2's check of the marker against the run's own agent file).
- **Plan validator.** `wtmap_plan` must be 1; `action` is `park` or `slim`; `id`, `repo` and
  absolute `path` are present; `observed.head` is a full OID; optional `run_end` is
  `{ head, record, agent }` for a member or `{ head, record, record_checkout: true }` for the
  record checkout - a full OID and an absolute path - which act2 then verifies against the
  committed record (decision 0303); optional `by` is a small object copied into events. Other fields are
  ignored and authorize nothing. Any violation refuses the whole plan.
- **The folds.** Parked = a `park` `completed` with no later `unpark` `completed` for the same
  `op_id`. Interrupted = a `park` or `slim` `prepared` with no later `completed` or `rolled-back`
  for the same `op_id`. A torn line is never an event. Both are pure: events in, list out.
- **Event shapes.** `kind: "action"` with `op`, `phase`, `op_id` and a payload per op and phase
  (shapes sketch, section 3), validated before act2 appends them.
- **Mutation campaign, and why here.** A wrong "disposable" deletes the owner's files with
  nothing to restore them from. The six mutations in `done_when` each target one check; a
  mutation that leaves the gate green is a finding to report, not a mutation to drop.

## Traps

- **`git check-ignore` stays silent for tracked paths** unless told otherwise, and a directory
  needs its trailing slash to match a directory-only pattern (`node_modules/`). That silence is
  why a force-added file under an ignored root needs the separate index check.
- **A symlink in an ancestor** (`infra -> /elsewhere`) defeats a check on the final path (confer).
- **`.terraform`:** only `providers/` is disposable; the backend pointer and workspace choice
  stay. The owner's entry is `infra/**/.terraform/providers`, never `.terraform`.
- **Case-insensitive volumes.** Match entries against the real path git and the filesystem
  report, case-sensitively; a mismatch only refuses, which is the safe side.
- **S94 in `safe-selftest.mjs`** fails any file under `bin/**` that spells the three record-dir
  names or names a record resolver. Nothing here needs either.
- **Libs stay inert** (`references/bin-architecture.md` section 2): no printing, no exit, no argv.

## Cut

A command that edits the allowlist; any selector by age or verdict ("all idle"); globs richer
than `*` and `**`.
