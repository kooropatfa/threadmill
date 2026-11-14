---
id: prov3
slug: birth-record
owns:
  - skills/threadmill/bin/lib/wtmap/provenance/write/**
  - skills/threadmill/references/launch-modes.md
depends_on: [prov1, prov2, inv1]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with `0 FAIL` while running the cases under `bin/lib/wtmap/provenance/write/`, which show on a fixture repository that a scan leaves the registry byte-identical, that recording a scanned inventory twice appends once, that `born` run twice with one member's agent file as its facts appends one line and with changed facts appends at most one more that leaves the birth record the answer, and that the command quoted under Dispatch bookkeeping in `skills/threadmill/references/launch-modes.md`, run with its placeholders filled right after `git worktree add`, makes that row's `origin` say recorded by Threadmill at birth and keeps that answer after the fixture's transcripts and agent records are deleted and the worktree directory is removed.
out_of_scope:
  - Git hooks of any kind - deferred by the confer.
  - Stamping the coordination checkout that `safe-write.mjs` creates, or worktrees the resume skills re-create - both are picked up as first observed, and neither `safe-write.mjs` nor the resume skills and their aliases are edited.
  - The `map` command and its `--no-record` flag - view2 owns `map`, wires the call and carries the gate for the flag.
  - Any other section of `launch-modes.md`, and any edit to `SKILL.md` or `safe-protocol.md`.
  - Wrapping or replacing `git worktree add` - the mandatory dispatch pattern stays, and the verb only records.
  - Carrying records over after `unpark` - prov2 follows the link in actions' own `unpark` event, so nothing is written for it.
  - Correcting a record from the page - the note is a terminal verb.
  - Suggesting or authorizing `park` or `slim` - a record is never evidence for a cleanup.
  - Rows for missing or unregistered directories - no worktree, or no repository to hold a registry.
expected_coordination:
  - prov1 - every append goes through its writer, and a thrown append is reported by repository, never swallowed.
  - prov2 - the recording snapshots the `origin` and `about` blocks it produced and relies on it to read them back. The shapes sketch (`areas/provenance/artifacts/registry-and-provenance-shapes.md`, sections 2-5) is the contract - do not read prov2's code.
  - inv1 - the two verbs `born` and `note` reach the entry through `provenance/write/command.mjs`, and a fresh row comes from the scan function on `ctx`.
  - view2 owns `map` - it imports the recording function, calls it after the scan unless `--no-record` (and never for a saved inventory file), lists this milestone in `depends_on` and gates the flag. This milestone must not depend on view2.
  - life1 spawns `born` through the entry for every worktree a finished run's agent files name, BEFORE parking and before the commit that deletes `agents/*` (order record, park, delete - enforced by life1). A non-zero exit stops life1 with the agent files intact. Asked, not yet answered (my T7): one more `born` for the record checkout with `role: record-checkout`, before that commit deletes `run.json`. life2 adds the half sentence in `SKILL.md` Phase 2.
  - plan-actions - asked, not yet answered: `apply` of a `park` calls the recording function on the fresh row before it journals `prepared`. If declined, a worktree parked without ever being seen by `map` keeps only what reconstruction still finds.
  - Decision 0201 changes what text is stored and decision 0202 decides whether `note` ships.
---
## Scope
You own the write side of provenance: one recording function the `map` command calls, and two verbs. Recording appends each worktree's answer the first time it is seen, so it outlives the transcripts, and nothing when nothing new is known. `born` records what Threadmill knows - run, member, milestone, scope, branch, path - at dispatch and again at the end of a run, idempotently. `note` is the owner's one line. A record never authorizes a cleanup.

## Why this is last in the area
It needs the writer (`prov1`), the blocks it snapshots (`prov2`) and the entry (`inv1`). It is the
only milestone of the area that writes, and the only one that touches a core document. Milestone
shape and sanity gate: `skills/threadmill/SKILL.md` -> "For planners".

## Engineering choices made at planning
- **When `map` appends.** When the registry holds no record for this incarnation of the
  worktree, or when the answer known now outranks every recorded one (sketch, section 5).
  Otherwise nothing: a second `map` is silent. A row whose `origin` is an error is skipped and
  counted, never recorded as an observation.
- **Two dates, never merged.** The line's own timestamp is when it was written; `born` travels
  inside it with its source.
- **Per repository, loudly.** A registry that cannot be written (a read-only `.git` in an agent
  sandbox, a full disk) is reported for that repository with the errno; the others go on. The
  function returns one result per repository so `map` can still write the page and choose its
  exit code.
- **The `born` verb** (spelling settled with inventory). `born <absolute path> --facts <file|->
  [--run <id>] [--at-birth] [--json]`. Facts are one JSON object in the agent file's own key
  names - `id`, `milestone`, `scope`, `branch`, `worktree` - plus `run`, and optionally `base`
  and `parent`; a member's agent file is itself a valid facts file, and `--run` supplies the
  run id it lacks. Lifecycle passes the six facts it already read on stdin; nothing is
  rediscovered. A facts object without `id` is refused unless it says
  `"role": "record-checkout"`, so a forgotten member id never turns a member into a record.
  It appends a `declared` event; `--at-birth` marks it as written at creation and is used by the
  dispatch step only.
- **Idempotent, and a birth record is never displaced.** Facts equal to a `declared` record this
  incarnation already has: nothing is appended. Different facts: one `declared` line without
  the at-birth mark, which `prov2` shows as a corroborating or disagreeing claim and never ranks
  above the at-birth record. The same different facts again: nothing.
- **What `born` refuses** (exit 1, a reason code, nothing appended): a path that is not a
  registered worktree of the repository, a facts branch the worktree is no longer on, a facts
  `worktree` whose real path is not the given path. Exit 2: unreadable or incomplete facts.
  Exit 3: the registry could not be written, with the errno. Exit 0 says `recorded` or
  `unchanged`. `--json` prints `{ result, worktree_id, reason }`, the form life1 reads.
- **Two entry points, one rule.** `map` (view2) imports the recording function; life1 spawns
  `born` through the entry, because it must not import another area's modules. Both end in the
  same append and the same idempotence check.
- **Failure at dispatch does not stop the dispatch.** The verb says why and returns non-zero; the
  worktree exists and the next `map` will observe it. Failure at the end of a run is lifecycle's
  to act on: it stops before the deletion commit.
- **The document edit.** One added item under "Dispatch bookkeeping" and one line in "The
  mandatory pattern", quoting `born <worktrees_root>/<slug> --at-birth --facts
  <record dir>/agents/<id>-<slug>.json --run <run_id>` at the skill install path like every
  other tool call in that file. The case
  extracts the quoted command from the document and runs it, so the text and the tool cannot
  drift apart.
- **The note verb** (`note`, decision `0202`). One line of text for a worktree named by path or
  id; the latest note wins; it replaces the headline and leaves the commissioner alone. If the
  decision goes the other way, drop the verb; `prov2` keeps reading the event.
- **Prompt text** (decision `0201`). Under the recommended option the excerpt is stored as
  `prov2` produced it. Under `pointer`, text derived from a prompt is removed before the append.
- **No mutation campaign.** Nothing here deletes or moves anything; the gate in `done_when` is
  the whole test.

## What was cut, and what covers the gap
- **General git hooks** (confer): first-observed recording covers worktrees made by hand or by
  an app.
- **The coordination checkout and resume re-creations**: recognised by `prov2` from the record
  itself and recorded as first observed. Stamping them would mean editing `safe-write.mjs` and
  four copies of the resume skill.
- **A carry-over event after `unpark`**: actions' own event already links the two worktrees.
- **Corrections on the page**: the note verb, if the owner wants it at all.

## Traps
- **`scan` never records.** The collectors of `prov2` are loaded by every command; this
  milestone's function is called by `map`, `born` and `note` (and by `park`, if actions agree).
  The case that proves it compares registry bytes.
- **One snapshot, no second reconstruction.** Record from the row the scan already produced.
  Reconstructing again costs a second pass over gigabytes of transcripts.
- **A scope line is free text.** It goes into one JSON string on one line; passing it as a shell
  flag is where quoting breaks, which is why `born` reads facts as JSON and has no scope flag.
- **The agent file's `worktree` may be relative.** The schema example in
  `references/field-yml-schema.md` shows one; the dispatch stamp writes an absolute path. Compare
  real paths; refuse what cannot be resolved without guessing a base.
- **Agent sandboxes mount `.git` read-only.** Where that is so, `git worktree add` itself already
  has to run outside the sandbox; the document says the verb runs the same way.
