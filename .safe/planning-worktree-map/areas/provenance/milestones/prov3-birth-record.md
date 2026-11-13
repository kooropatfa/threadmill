---
id: prov3
slug: birth-record
owns:
  - skills/threadmill/bin/lib/wtmap/provenance/write/**
  - skills/threadmill/references/launch-modes.md
depends_on: [prov1, prov2, inv1]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with `0 FAIL` while running the cases under `bin/lib/wtmap/provenance/write/`, which show on a fixture repository that recording twice appends once, that a scan leaves the registry byte-identical, that the command quoted under Dispatch bookkeeping in `skills/threadmill/references/launch-modes.md`, run with its placeholders filled right after `git worktree add`, makes that row's `origin` say recorded by Threadmill at birth, and that this answer is still returned after the fixture's transcripts and agent records are deleted and after the worktree directory is removed.
out_of_scope:
  - Git hooks of any kind - deferred by the confer.
  - Stamping the coordination checkout that `safe-write.mjs` creates, or worktrees the resume skills re-create - both are picked up as first observed, and neither `safe-write.mjs` nor the resume skills and their aliases are edited.
  - The `map` command and its `--no-record` flag - view2 owns `map`, wires the call and carries the gate for the flag.
  - Any other section of `launch-modes.md`, and any edit to `SKILL.md` or `safe-protocol.md`.
  - Wrapping or replacing `git worktree add` - the mandatory dispatch pattern stays, and the verb only records.
  - Correcting a record from the page - the note is a terminal verb.
  - Suggesting or authorizing `park` or `slim` - a record is never evidence for a cleanup.
  - Rows for missing or unregistered directories - no worktree, or no repository to hold a registry.
expected_coordination:
  - prov1 - every append goes through its writer, and a thrown append is reported by repository, never swallowed.
  - prov2 - the recording snapshots the `origin` and `about` blocks it produced and relies on it to read them back. The shapes sketch (`areas/provenance/artifacts/registry-and-provenance-shapes.md`, sections 2-5) is the contract - do not read prov2's code.
  - inv1 - the two verbs reach the entry through a `command.mjs` in this prefix, and a fresh row comes from the scan function on `ctx`.
  - view2 owns `map` - it calls the recording function after the scan unless `--no-record`, lists this milestone in `depends_on` and gates the flag, so this milestone must not depend on view2.
  - life1 runs the declaring step for a finished run's worktrees BEFORE the commit that deletes `agents/*`, with the facts it read from the agent files, and adds the half sentence in `SKILL.md` Phase 2 (lifecycle thread T3 and its answer to my T5).
  - plan-actions - `park` calls the recording function for its worktree before it journals `prepared`, and `unpark` calls the carry-over function when it has brought a worktree back (my T4). If they decline, a parked worktree keeps the answer it had and a restored one starts as first observed.
  - Decision 0201 changes what text is stored and decision 0202 decides whether the note verb ships.
---
## Scope
You own the write side of provenance: one recording function the `map` command calls, and two verbs. Recording appends each worktree's answer the first time it is seen, so it outlives the transcripts, and appends nothing when nothing new is known. Threadmill's dispatch step runs the first verb right after creating a worktree and writes the rich record: run, member, milestone, scope, base, parent. The second verb is the owner's one-line note. A record never authorizes a cleanup.

## Why this is last in the area
It needs the writer (`prov1`), the blocks it snapshots (`prov2`) and the entry (`inv1`). It is the
only milestone of the area that writes, and the only one that touches a core document. Milestone
shape and sanity gate: `skills/threadmill/SKILL.md` -> "For planners".

## Engineering choices made at planning
- **When a line is appended.** When the registry holds no record for this incarnation of the
  worktree, or when the answer known now outranks every recorded one (sketch, section 5).
  Otherwise nothing: a second `map` is silent.
- **Two dates, never merged.** The line's own timestamp is when it was written; `born` travels
  inside it with its source.
- **Per repository, loudly.** A registry that cannot be written (a read-only `.git` in an agent
  sandbox, a full disk) is reported for that repository with the errno; the others go on. The
  function returns one result per repository so `map` can still write the page and choose its
  exit code.
- **The declaring verb** (working name `declare`). Threadmill states what a worktree is: run,
  member, milestone, scope, base, parent. It takes the worktree's path and the facts, either as
  flags or as the path of the member's agent file to read them from. It only records. Used in two
  places: the dispatch step, right after `git worktree add` (the line is marked as written at
  birth), and the end-of-run command, before the agent files are deleted (marked as written
  later). Run twice with the same facts it appends once. The function behind the verb is
  exported, so the end-of-run command can call it in-process.
- **Failure at dispatch does not stop the dispatch.** The verb says why and returns non-zero; the
  worktree exists and the next `map` will observe it. Failure at the end of a run is lifecycle's
  to act on: it stops before the deletion commit.
- **The carry-over function.** When `unpark` has brought a worktree back, one call appends a
  `restored` line naming the parked worktree, so its records answer for the new directory.
- **The document edit.** One added item under "Dispatch bookkeeping" and one line in "The
  mandatory pattern", quoting the command at the skill install path like every other tool call in
  that file. The case extracts the quoted command from the document and runs it, so the text and
  the tool cannot drift apart.
- **The note verb** (working name `note`, decision `0202`). One line of text for a worktree named
  by path or id; the latest note wins; it replaces the headline and leaves the commissioner
  alone. If the decision goes the other way, drop the verb; `prov2` keeps reading the event.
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
- **Corrections on the page**: the note verb, if the owner wants it at all.

## Traps
- **`scan` never records.** The collectors of `prov2` are loaded by every command; this
  milestone's function is called by `map`, `park` and the two verbs only. The case that proves it
  compares registry bytes.
- **One snapshot, no second reconstruction.** Record from the row the scan already produced.
  Reconstructing again costs a second pass over gigabytes of transcripts.
- **A scope line is free text.** It goes into one JSON string on one line; passing it as a shell
  flag is where quoting breaks, which is why the verb can read the agent file instead.
- **Agent sandboxes mount `.git` read-only.** Where that is so, `git worktree add` itself already
  has to run outside the sandbox; the document should say the verb runs the same way.
