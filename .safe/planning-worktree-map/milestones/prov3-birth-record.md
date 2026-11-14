---
id: prov3
slug: birth-record
owns:
  - skills/threadmill/bin/lib/wtmap/provenance/write/**
  - skills/threadmill/references/launch-modes.md
depends_on: [prov2]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case listed under `## Gate` in this document.
out_of_scope:
  - Git hooks of any kind - deferred by the confer.
  - Stamping the coordination checkout that `safe-write.mjs` creates, or worktrees the resume skills re-create - both are picked up as first observed, and neither `safe-write.mjs` nor the resume skills and their aliases are edited.
  - Recording at the end of a run - prov2 reads the agent files a run deleted from the record's history, so the end-of-run command records nothing.
  - The `map` command and its `--no-record` flag - view2 owns `map`, wires the call and gates the flag.
  - Any other section of `launch-modes.md`, and any edit to `SKILL.md` or `safe-protocol.md`.
  - Wrapping or replacing `git worktree add` - the mandatory dispatch pattern stays, and the verb only records.
  - Carrying records over after `unpark` - prov2 follows the link in actions' own `unpark` event.
  - Correcting a record, from the page or the terminal.
  - Suggesting or authorizing `park` or `slim` - a record is never evidence for a cleanup.
expected_coordination:
  - prov2 - the recording snapshots the `origin` and `about` blocks prov2 produced, and decides "new or better" with prov2's exported rank and incarnation functions, never a copy of them. The shapes sketch (`areas/provenance/artifacts/registry-and-provenance-shapes.md`, sections 2-5) is the contract; do not read prov2's code.
  - prov1 - every append goes through its writer and every registry read through its memoized read; a thrown append is reported by repository, never swallowed.
  - inv1 - the verb `born` reaches the entry through `provenance/write/command.mjs`; the row `born` checks comes from a light `ctx.scan({ only })`.
  - view2 owns `map` - it imports the recording function, calls it after a scan unless `--no-record` (never for a saved inventory file) and gates the flag. This milestone must not depend on view2.
  - act3 - `apply` of a `park` calls the recording function on a full row of that worktree before it journals `prepared`; a failure refuses that row `record-failed`. Publish the function's name in the handoff; act3 never reads this code.
  - life2 adds the half sentence in `SKILL.md` Phase 2 that points at the dispatch item written here.
---
## Scope
You own the write side of provenance: the one recording function that `map` and `park` call, and the verb `born` that the dispatch step runs once its stamp names the worktree. Recording appends a worktree's answer the first time it is seen, or when a better one appears, so it outlives the transcripts. `born` records what Threadmill knows at birth - run, member, milestone, scope, branch, path - idempotently, one worktree or many per call. A record never authorizes cleanup.

## Why this is last in the area
It needs the writer (`prov1`), and the blocks it snapshots and the rank it compares by (`prov2`).
It is the only milestone of the area that writes, and the only one that touches a core document.
Milestone shape and sanity gate: `skills/threadmill/SKILL.md` -> "For planners".

## Engineering choices made at planning
- **When the recording appends.** When the registry holds no record for this incarnation of the
  worktree, or when the answer known now outranks every recorded one - both judged by prov2's
  exported functions. Otherwise nothing: a second `map` is silent. A row whose `origin` is an
  error is skipped and counted. A row without `origin` and `about` (a light read has neither) is
  refused with a code, never reconstructed here.
- **Two dates, never merged.** The line's own timestamp is when it was written; `born` travels
  inside it with its source.
- **Per repository, loudly.** A registry that cannot be written (a read-only `.git` in an agent
  sandbox, a full disk) is reported for that repository with the errno; the others go on. The
  function returns one result per repository so `map` can still write the page and choose its
  exit code.
- **The `born` verb.** `born [<absolute path>] --facts <file|-> [--run <id>] [--at-birth] [--json]`.
  A file holds one JSON object in the agent file's own key names - `id`, `milestone`, `scope`,
  `branch`, `worktree` - plus `run`, and optionally `base` and `parent`; a member's agent file is
  itself a valid facts file, `--run` supplies the run id it lacks, and the path names the
  worktree. `-` reads JSON lines, one compact facts object per worktree, each naming its absolute
  `worktree`; every accepted object goes into ONE append with one sync. An object without `id` is
  refused. Each accepted object appends a `declared` event (the facts, no role); `--at-birth`
  marks it as written at creation and is used by the dispatch step only.
- **Idempotent, and a birth record is never displaced.** Facts equal to a `declared` record this
  incarnation already has: nothing is appended. Different facts: one `declared` line without the
  at-birth mark, which prov2 shows as a corroborating or disagreeing claim and never ranks above
  the at-birth record. The same different facts again: nothing.
- **What `born` refuses.** Per object, with a reason code and nothing appended for it: a path that
  is not a registered worktree of the repository, a facts branch the worktree is no longer on, a
  facts `worktree` that is null (`worktree-not-stamped`: dispatch stamp (a) has not run yet), a
  facts `worktree` whose real path is not the given path, an object without `id`; the other
  objects still go in, and the exit is 1. Exit 2: unreadable or incomplete facts - one malformed
  line refuses the whole input and nothing is appended. Exit 3: the registry could not be
  written, with the errno. Exit 0: every object `recorded` or `unchanged`. `--json` prints one
  `{ result, worktree_id, reason }` per object.
- **Two entry points, one rule.** `map` (view2) and `park` (act3) import the recording function;
  the dispatch step runs `born`. All end in the same append and the same idempotence check.
- **Failure at dispatch does not stop the dispatch.** The verb says why and returns non-zero; the
  worktree exists and the next `map` will observe it.
- **The document edit.** One added item under "Dispatch bookkeeping", placed after (a), and one
  line in "The mandatory pattern" after `git worktree add`, both saying the order: `git worktree
  add`, then dispatch stamp (a) writes the agent file's `worktree`, then `born
  <worktrees_root>/<slug> --at-birth --facts <record dir>/agents/<id>-<slug>.json --run <run_id>`
  (quoted at the skill install path like every other tool call in that file), then the launch.
  One sentence adds that a wave may pipe its members' facts, once their stamps are written, as
  JSON lines into a single `born --at-birth --facts -`. The case extracts the quoted lines from
  the document and runs them in that order, so the text and the tool cannot drift apart.
- **Prompt text.** The excerpt is stored as prov2 produced it, at most 200 characters, in the
  owner-only registry (decision 0201: excerpt).
- **No mutation campaign.** Nothing here deletes or moves anything; the cases under `## Gate` are
  the whole test.

## Gate
Cases, on a fixture repository:
- a scan leaves the registry byte-identical;
- recording a scanned inventory twice appends once; a row whose `origin` is an error is skipped
  and counted; a row from a light read is refused with its code;
- `born` run twice with one member's agent file as its facts appends one line, and with changed
  facts at most one more that leaves the birth record the answer;
- `born --facts -` with three JSON lines appends three lines through one append and one sync,
  counted through prov1's `io`; one malformed line appends nothing and exits 2;
- each refusal (not a registered worktree, a branch the worktree is no longer on, a null facts
  `worktree` as `worktree-not-stamped`, a facts `worktree` whose real path differs, an object
  without `id`) appends nothing for that object while a valid object in the same input is
  appended;
- an unwritable registry makes `born` exit 3 with the errno, and the recording function report it
  for that repository while another repository is recorded;
- the real dispatch order, with no pre-filled agent file: the member's agent file as
  `bin/bootstrap-agents.mjs` writes it (`worktree: null`), then the lines quoted in
  `skills/threadmill/references/launch-modes.md` in the document's order - `git worktree add`,
  stamp (a) committed through `safe-write.mjs` as the document prescribes, the quoted `born` with
  only the run's own values substituted - makes that row's `origin` say recorded by Threadmill at
  birth, and keeps that answer after the fixture's transcripts are deleted, its agent files are
  removed by a commit and the worktree directory is removed;
- the same quoted `born` run between `git worktree add` and stamp (a) refuses
  `worktree-not-stamped`, exits 1 and appends nothing; run again after the stamp, it records.

## What was cut, and what covers the gap
- **General git hooks** (confer): first-observed recording covers worktrees made by hand or by an
  app.
- **The coordination checkout and resume re-creations**: recognised by prov2 from the record
  itself and recorded as first observed.
- **Recording at the end of a run**: prov2 reads the deleted agent files from the record's
  history, bound to their commits.
- **A carry-over event after `unpark`**: actions' own event already links the two worktrees.
- **Corrections from the owner**: not in v1.

## Traps
- **`scan` never records.** The collectors of prov2 are loaded by every command; this milestone's
  function is called by `map`, `born` and `park` only. The case that proves it compares registry
  bytes.
- **One snapshot, no second reconstruction.** Record from the row the scan already produced.
  Reconstructing again costs a second pass over gigabytes of transcripts.
- **A scope line is free text.** It goes into one JSON string on one line; passing it as a shell
  flag is where quoting breaks, which is why `born` reads facts as JSON and has no scope flag.
- **Bootstrap writes `worktree: null`.** Until dispatch stamp (a) the agent file names no
  worktree, so a `born` placed before the stamp would record a member without a path. Hence the
  order in the document and the refusal; a fixture with `worktree` already filled hides both.
- **The agent file's `worktree` may be relative.** The schema example in
  `references/field-yml-schema.md` shows one; the dispatch stamp writes an absolute path. Compare
  real paths; refuse what cannot be resolved without guessing a base.
- **Agent sandboxes mount `.git` read-only.** Where that is so, `git worktree add` itself already
  has to run outside the sandbox; the document says the verb runs the same way.
