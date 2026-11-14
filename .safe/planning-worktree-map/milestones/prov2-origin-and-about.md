---
id: prov2
slug: origin-and-about
owns:
  - skills/threadmill/bin/lib/wtmap/provenance/read/**
depends_on: [prov1, inv2, act1]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case and mutation listed under `## Gate` in this document.
out_of_scope:
  - Writing anything, anywhere - the registry is appended by prov3 and by the actions area.
  - What a worktree contains now - commits, diffstat, PR state and sizes are inventory's blocks; this milestone only borrows a PR title and a commit subject for the about fallback.
  - Deciding what counts as active, or after how many minutes or days - `liveness` reports signals and `verdict.mjs` judges them.
  - Whether a worktree is a record checkout - inv2's `record` verdict; no role is kept here.
  - Polish wording - it returns codes, proper names and excerpts; the labels are the view's.
  - Calling a model, or shortening a transcript beyond a fixed-length excerpt of a first prompt.
  - Transcripts of other agent tools, a transcript index or a cache across scans.
  - The `parked` and `interrupted` collectors and every fold over action events - act1's folds, act2's and act3's collectors.
expected_coordination:
  - prov1 - every registry read is its memoized read per repository per scan; an error there becomes the `registry` source's `error` status, never an empty history.
  - inv2 - the one fail-closed record reader (`run.json` and agent files at a revision), the record-checkout decision and the PR-list reader come from there. Its `isActive` reads the `liveness` signals and owns the `live` and `history` tags and the run-end window. Thread inv2 for the export names, the record directory names included; never reuse the readers of `ownership.mjs` or `beats-dir.mjs`, which fail open.
  - act1 - its `unparkLinks(events)` fold gives the `unpark` links the join follows; no action event is folded here.
  - inv1 - plugs in as the worktree-scope collectors `origin`, `about` and `liveness`; `ctx` supplies the identities of the scan, `ctx.memo`, `home`, `env`, the git runner and `t.skip(reason)`. The light read keeps `liveness` and skips `origin` and `about`. inv1 writes the three blocks' paragraph of `references/worktree-map.md` from the shapes sketch, sections 3-4; a deviation is a thread to the orchestrator.
  - prov3 imports the rank and incarnation functions exported here and writes the events read back here. The shapes sketch (`areas/provenance/artifacts/registry-and-provenance-shapes.md`, sections 2-5) is the contract; neither reads the other's code.
  - act3 calls the join function with the events it already read, the parked worktree's id and the moment it was parked.
  - view1 reads the blocks from the inventory only and labels against the closed lists exported here; act2 and life1 reach the liveness signals only through inv2's `isActive`.
  - life2 - this milestone's one import of a record lib, for S94's exemption row: the `liveness` collector's module imports `bin/lib/beats-dir.mjs` for its path helper only (`resolveBeatsDir`, called without the env tier or the working-directory lookup, and `BEATS_ENV_KEYS`). Send life2 that module's path relative to `bin/` and this reason by thread.
---
## Scope
You own the read side of provenance: the `origin` and `about` blocks of every worktree row, a light `liveness` collector, and an exported join function for worktrees without a row. They answer who started a worktree, what for, and whether anything writes in it now: the registry first, then agent records in git and their history, transcripts alive at birth, path nesting and the Paradev database. Every claim carries source and confidence; nothing is written.

## Why this is separate from recording
It writes nothing, so it can sit inside `scan` and land as soon as `prov1`, `inv2` and `act1` exist.
The view and the verdict need these blocks early; recording (`prov3`) is a different risk and has a
document to edit. Milestone shape and sanity gate: `skills/threadmill/SKILL.md` -> "For planners".

## Engineering choices made at planning
- **Three collectors.** `origin` (birth, commissioner, `cut_from`, claims, source statuses) and
  `about` (headline, member, plan, ask) are heavy - one pass over transcripts, git history and
  Paradev - and the light read skips them. `liveness` is light and is the only one that declares
  activity signals. Shapes and closed lists: shapes sketch, sections 3-5, without `role` (whether
  a row is a record checkout is inv2's `record` verdict; a member is a row whose `about.member`
  is set) and without the sketch's owner-written entries, which v1 does not have. The `source`
  list gains `pr-title` and `commit-subject`.
- **The `liveness` collector** declares `light` and activity signals. Per worktree, four signals,
  each `{ source, at, tag: "live" }`:
  1. the member's beat: the last line of `<id>.jsonl` in the beat tier, read as `safe-table.mjs`
     `beatTail` reads it (the line's `ts`; the file's modification time when the last line does
     not parse). The tier is that repository's own, never the caller's: `resolveBeatsDir` of
     `bin/lib/beats-dir.mjs` gets explicit `top` and `mainCloneDir` from inv1's identity of the
     member's repository (so it never looks them up from the working directory), the run's record
     that inv2's reader read as `roots`/`dirNames` with that run's id as `runId`, and an `env`
     copied from `ctx.env` without any key of its exported `BEATS_ENV_KEYS` (so a
     `SAFE_BEATS_DIR` or `LEDGER_BEATS_DIR` in the shell running `map` decides nothing;
     `CLAUDE_TMP_ROOT` stays, it moves the derived root of every repository alike). An answer
     whose `tier` is `env` throws;
  2. the member's beacon mirror, located by `mirrorPath("beacon", ...)` of
     `bin/lib/beacon-mirror.mjs` with the worktree the agent file records;
  3. the heartbeat in the member's agent file in the live record;
  4. the newest modification time among the session files in this worktree's transcript folder -
     a listing and stats, no content.
  The member id comes from the agent files of the repository's live records (those with a
  `run.json`), read once per repository per scan through inv2's reader and kept in `ctx.memo`. A
  row no agent file names has only signal 4. All four are reported; `isActive` takes the newest.
  A source that exists and cannot be read throws; an absent one is no signal.
- **The registry is the memory.** A worktree the registry already answers is not reconstructed
  again, unless a source that had failed is now readable. A second look can improve an answer and
  never weakens one.
- **One precedence table, exported.** The rank of a claim (sketch, section 5) and the incarnation
  rule below are exported functions; prov3 decides "new or better" with them. The `headline`
  order: the member's scope, the title of a plan index this branch itself changed, the
  commissioner's ask, the first prompt of the worktree's own earliest session, the title of this
  branch's PR (through inventory's PR-list reader), the subject of the newest commit this branch
  added over its base. A branch with no commit of its own has no subject fallback: the base's
  subject says nothing about this worktree. With none of these the headline is null, and the
  verdict gives the row `about-unknown` (inv2).
- **Incarnations.** Inventory's id is reused when a new worktree takes a removed one's name. A
  record applies only if the worktree was born no later than the record was written. Birth is
  the earliest of three creation times (sketch, section 5), each labelled by its source.
- **The join function, exported for act3.** Registry events in (as the caller read them through
  `prov1`), a worktree id and a moment in, the recorded `origin` and `about` out, by the same
  precedence applied to recorded events only.
- **Following the work back onto disk.** act1's `unparkLinks` gives each `unpark` `completed`
  link `parked: { op_id, worktree_id, path }` with the `ts` of that op's `park` `completed` line.
  The parked worktree's records written no later than that `ts` answer for the new worktree; the
  bound keeps out a stranger that took the parked one's name in between. A null `ts` carries
  nothing over. Nothing is written for this.
- **The transcript rule.** A session counts only if it was alive at the worktree's birth and its
  first mention of the path falls within a day and a half of it. Named before the path existed or
  within minutes of its birth: the creator, `high`. Later inside the window: a candidate, `medium`,
  shown as such. Outside: `unknown` with the birth date. Sessions whose own working directory is
  the worktree are never its commissioner; their first prompt may fill `about.ask`.
- **Agent records come from git objects, history included.** The agent files at every local
  branch tip and worktree HEAD, plus every version a commit removed or replaced in a record
  directory: one log walk per repository over the record directories' agent files and `run.json`
  (directory names from inv2's record reader, which owns that import of
  `bin/lib/record-location.mjs`; no module here imports it), every blob read through
  one `git cat-file --batch` process, deduplicated by blob, each claim bound to its commit. So a
  run that ended before this tool, and deleted its agent files, still names its members'
  worktrees, and a record checkout answers with the run id of the last commit that carried
  `run.json`. Agent JSON is parsed through inv2's reader; a blob that does not parse is reported
  in the `safe-record` source with its commit, never read as "no agent". Path AND branch match:
  `high`. Branch only: `medium`.
- **A plan title counts only from an index this branch itself changed** against its base, read at
  the exact HEAD OID.
- **Reflog is evidence, not a claimant.** The first surviving entry of the worktree's HEAD log is
  one of the three birth times. The branch log's first entry, while it still says what the branch
  was created from, fills `origin.cut_from`.
- **Paradev database, one handle per scan.** The first use opens it read-only through the SQLite
  module built into Node, reads every row the scan needs in one query and closes it; the rows stay
  in `ctx.memo`. No `sqlite3` binary. Absent module or file: `unavailable`. Unexpected schema or a
  failed read: `error`.
- **Excerpts.** At most 200 characters, whitespace collapsed, harness markup stripped; prov3 stores
  them as produced (decision 0201: excerpt).
- **Cost.** Every git call here runs once per repository, never once per worktree, through inv1's
  one runner; the transcript reader runs under `ctx.limiter`.

## Gate
Cases, on fixture repositories, synthetic transcripts, a synthetic beat tier and a synthetic
Paradev database:
- a recorded answer outranks a reconstructed one, and a later look never weakens an answer;
- a session that only listed the worktree a week later is not named its creator;
- a failed source is named in the block and never read as no trace;
- the join function returns a parked worktree's recorded answer and carries it onto the worktree
  an `unpark` event links to, but not a record written after that park's `completed` line;
- an agent file deleted by a run's last commit still names its worktree, bound to that commit,
  and a record checkout whose `run.json` was deleted answers with the run id of the last commit
  that carried it;
- the headline falls back to the PR title, then to the subject of a commit the branch added; a
  branch with no commit of its own over its base gets a null headline;
- a member that beat a minute ago but whose agent file was folded 20 minutes ago carries a live
  signal from a minute ago, and inv2's `isActive(row, policy, { runEnd: true })` answers yes;
- a transcript folder that exists but cannot be listed, and a beat file that cannot be read, each
  make `liveness` throw;
- with `SAFE_BEATS_DIR` set in `ctx.env` to repo A's beat tier (and again with
  `LEDGER_BEATS_DIR`), a member of repo B still reads its beat from B's own tier, recorded and
  derived alike, and a scan started from a working directory outside both repositories reads the
  same;
- a scan of several worktrees opens the Paradev database once and runs each git walk once per
  repository;
- nothing on disk changed.

Mutations, each run once by the building agent and listed in its handoff; each must turn a case
red (one that leaves the gate green is a finding to report):
1. an unreadable transcript folder counts as no live session;
2. `liveness` answers from the agent file's heartbeat only and ignores the beat file.

A live session's or member's worktree must not become parkable because a read failed or a source
was skipped. That is the one way this milestone can lose work.

## Traps
- **A swallowed failure reads as "no result".** The prototype's first version spawned a search
  tool that did not exist, caught the error and reported "no mention". Every source returns a
  status; `error` is never folded into "no claim".
- **Two readers here fail open.** `resolveBeatsDir` swallows an unreadable `run.json` and answers
  with the derived tier. Call it only after inv2's reader has read that `run.json`, so a record it
  would skip has already thrown. Never use `ownership.mjs` or the readers of `beats-dir.mjs` for
  the record itself.
- **A directory's own time does not move when a session appends to its file.** Stat the session
  files, not the folder.
- **The earliest mention is not the creator.** Any later session that listed worktrees names every
  path. Hence the birth window.
- **Reflog file times lie** (gc rewrites them all at once); a reflog's first ENTRY also drifts later
  as git expires old entries. Use entry timestamps, and prefer the earliest evidence.
- **Creation times are not kept everywhere.** Ignore one that is zero or that the filesystem fills
  with the change time.
- **An inherited record is not this worktree's record.** Every checkout carries `.safe/` from its
  base. Whether this worktree is a record checkout is inv2's `record` verdict, never a `.safe/`
  found in it.
- **Size.** Measured 2026-11-13 on the owner's machine: 8.2 GB of transcripts in about 3,300 files,
  131 project directories, 248 local branches in one repository. Narrow transcripts by file
  lifetime before opening any, look for the path in raw bytes before parsing a line, and do it in
  one pass for all worktrees of a scan.
- **Transcript layout** (mechanism only): one directory per working directory, named after it with
  `/` and `.` turned into `-`; an entry may be a symlink; a session is one `.jsonl` file and its
  subagents sit in a subdirectory of the session; lines carry the session id, the working
  directory and a timestamp.
- **The Paradev database is live** (write-ahead-log files sit beside it). Open it without creating
  or changing any file next to it. The app once renamed its worktree root, so a path in an old
  transcript or row may carry the former root; the alias belongs in this source.
- **Fixtures are synthetic.** No real transcript, prompt, path or database row enters the repo.
