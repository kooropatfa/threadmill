---
id: prov2
slug: origin-and-about
owns:
  - skills/threadmill/bin/lib/wtmap/provenance/read/**
depends_on: [prov1, inv1]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with `0 FAIL` while running the cases under `bin/lib/wtmap/provenance/read/`, which show on fixture repositories, synthetic transcripts and a synthetic Paradev database that a recorded answer outranks a reconstructed one, that a session which only listed the worktree a week later is not named its creator, that a failed source is named in the block and never read as no trace, and that nothing on disk changed - and exits 1 when an unreadable transcript directory is made to count as no live session.
out_of_scope:
  - Writing anything, anywhere - the registry is appended by prov3 and by the actions area.
  - What a worktree contains now - commits, diffstat, PR and sizes are inventory's blocks, and collectors do not read each other.
  - Deciding what counts as active, or after how many days - this milestone reports signals and `verdict.mjs` judges them.
  - Polish wording - it returns codes, proper names and excerpts, and the labels are the view's.
  - Calling a model, or shortening a transcript beyond a fixed-length excerpt of a first prompt.
  - Agent records deleted in a branch's history, transcripts of other agent tools, a transcript index or cache - all cut from v1.
  - The `parked` list and reading action events - this milestone only exports the function that returns the recorded answer for a worktree id.
  - Editing `safe-selftest.mjs` or `references/worktree-map.md`.
expected_coordination:
  - prov1 - every registry read goes through its reader, and a raise there becomes the `registry` source's `error` status, never an empty history.
  - inv1 - plugs in as worktree-scope collectors under the reserved keys `origin` and `about`. Thread it (my T2) for the full list of worktree identities in a scan, a per-scan memo, overridable locations of the transcript directory and the Paradev database, and a named skip for a case that cannot run on this Node.
  - inv2 reads `origin.activity_signals` and nothing else from these blocks - a thrown collector is what makes that row `unknown`.
  - plan-view reads both blocks from the inventory only (my answer to its T4). The exported lists of kinds, sources, confidences and reason codes are what its gate checks labels against.
  - prov3 writes the events this milestone reads back. The shapes sketch (`areas/provenance/artifacts/registry-and-provenance-shapes.md`, sections 2-5) is the contract - do not read prov3's code.
  - Whoever ships the `parked` collector (open between plan-actions and plan-inventory, view thread T6) joins a parked entry to its recorded answer through the one function exported here - this milestone does not ship that collector.
  - The paragraph describing both blocks for `references/worktree-map.md` goes to inv1 through a thread.
---
## Scope
You own the read side of provenance: the collectors behind the `origin` and `about` blocks of every worktree row. They answer who started it and what for, preferring what the registry holds and otherwise reconstructing from agent records in git, session transcripts alive at the worktree's birth, path nesting and the Paradev database. Every claim carries source and confidence; unknown carries the birth date and a reason. They report live-session signals for the verdict and write nothing.

## Why this is separate from recording
It writes nothing, so it can sit inside `scan` and land as soon as `prov1` and `inv1` exist. The
view and the verdict need these blocks early; recording (`prov3`) is a different risk and has a
document to edit. Milestone shape and sanity gate: `skills/threadmill/SKILL.md` -> "For planners".

## Engineering choices made at planning
- **Two blocks, one computation.** `origin` (birth, commissioner, claims, source statuses,
  activity signals) and `about` (headline, note, member, plan, ask). Shapes, the closed lists and
  the precedence table are in the shapes sketch, sections 3-5. One precedence table, in one place.
- **The registry is the memory.** A worktree the registry already answers is not reconstructed
  again, unless a source that had failed is now readable. A second look can improve an answer
  and never weakens one.
- **Incarnations.** Inventory's id is reused when a new worktree takes a removed one's name. A
  record applies only if the worktree was born no later than the record was written; a
  `restored` event carries a parked worktree's records over to the directory `unpark` brought
  back. Birth is the earliest of three creation times (sketch, section 5), each labelled by its
  source.
- **One function for rows that no longer exist.** Events in, a worktree id and a moment in, the
  recorded `origin` and `about` out. A parked entry has no row, so whoever lists parked
  worktrees joins through this instead of reading provenance events itself.
- **The transcript rule.** A session counts only if it was alive at the worktree's birth and its
  first mention of the path falls within a day and a half of it. Named before the path existed or
  within minutes of its birth: the creator, `high`. Later inside the window: a candidate,
  `medium`, shown as such. Outside: `unknown` with the birth date. Sessions whose own working
  directory is the worktree are never its commissioner; their first prompt may fill `about.ask`.
- **Agent records come from git objects**, reachable from local branch tips and worktree HEADs,
  deduplicated by blob - so a parked record checkout still answers. Path AND branch match:
  `high`. Branch only: `medium`. A record checkout answers for itself with the run id found at
  its HEAD.
- **A plan title counts only from an index this branch itself changed** against its base, read
  at the exact HEAD OID (contract C4's spirit: bound to revisions, not to the working files).
- **Reflog is evidence, not a claimant.** The first surviving entry of the worktree's HEAD log is
  one of the three birth times. The branch log's first entry, while it still says what the
  branch was created from, fills `origin.cut_from`. Neither names who started the worktree.
- **Liveness is the one safety-relevant output.** The last write of a session rooted in the
  worktree (file times only, no content) and a member's last heartbeat from its agent record. If
  the transcript directory exists but cannot be listed, the `origin` collector throws. That is
  the single mutation in `done_when`: a live session's worktree must not become offerable because
  a read failed.
- **Paradev database.** Read through the SQLite module built into Node, when the running Node
  has it. No `sqlite3` binary. Absent module, absent file: `unavailable`. Unexpected schema or a
  failed read: `error`.
- **Excerpts.** At most 200 characters, whitespace collapsed, harness markup stripped. Whether
  they are kept after the transcript is gone is decision `0201`.

## Traps
- **A swallowed failure reads as "no result".** The prototype's first version spawned a search
  tool that did not exist, caught the error and reported "no mention". Every source returns a
  status; `error` is never folded into "no claim".
- **The earliest mention is not the creator.** Any later session that listed worktrees names
  every path. Hence the birth window.
- **Reflog file times lie** (gc rewrites them all at once); a reflog's first ENTRY also drifts
  later as git expires old entries. Use entry timestamps, and prefer the earliest evidence.
- **Creation times are not kept everywhere.** Ignore one that is zero or that the filesystem
  fills with the change time.
- **Size.** Measured 2026-11-13 on the owner's machine: 8.2 GB of transcripts in about 3,300
  files, 131 project directories, 248 local branches in one repository. Narrow transcripts by
  file lifetime before opening any, look for the path in raw bytes before parsing a line, do it
  in one pass for all worktrees of a scan, and ask git about all refs at once.
- **Transcript layout** (mechanism only): one directory per working directory, named after it
  with `/` and `.` turned into `-`; an entry may be a symlink; a session is one `.jsonl` file and
  its subagents sit in a subdirectory of the session; lines carry the session id, the working
  directory and a timestamp.
- **The Paradev database is live** (write-ahead-log files sit beside it). Open it without
  creating or changing any file next to it. The app once renamed its worktree root, so a path in
  an old transcript or row may carry the former root; the alias belongs in this source.
- **An inherited record is not this worktree's record.** Every checkout carries `.safe/` from
  its base. Whether a record found in a checkout is its own is the existing classifier's
  question (`bin/lib/ownership.mjs`, decision 1001) - never re-derive those rules.
- **S94 in `safe-selftest.mjs`** walks `bin/**` and fails on a file that spells the three
  record-directory names as literals or names a record resolver. Import the exported name list
  from `bin/lib/record-location.mjs`; call no resolver. That file is in nobody's `owns`.
- **Fixtures are synthetic.** No real transcript, prompt, path or database row enters the repo.
