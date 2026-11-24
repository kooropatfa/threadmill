---
confer_id: "2026-11-13-2200-worktree-map-approach"
source_of_truth: ""
commit_granularity: per-file
---
# Planning - worktree map: see, explain, park and rescue every worktree on the machine

## Resume here (a fresh session, any model)

Nothing below needs the chat that produced it.

1. You are resuming PLANNING (`/t-pp`), not execution. `/t-r` finds no `run.json` in this record
   and answers "unclassified" - expected, not an error.
2. Work from `/Users/m/projects/threadmill`, NOT from familyhub (where the first session happened
   to start). Never switch branches in that main checkout: `~/.claude/skills/threadmill` is a
   symlink into it, so its working tree IS the installed skill.
3. Write to this record only through the writer, outside the Bash sandbox, and always name a
   DIRECTORY in `--stage` (a single new file is silently dropped on git 2.45):

   ```sh
   cd /Users/m/projects/threadmill && \
   SAFE_WORKTREE=/Users/m/projects/threadmill-worktrees/worktree-map/_safe \
   SAFE_BRANCH=safe/worktree-map-planning SAFE_BASE=safe/worktree-map-planning AGENT_ID=planner \
   node skills/threadmill/bin/safe-write.mjs --stage ".safe/planning-worktree-map" \
     --edit-cmd "cp -R '<staging dir>/.' .safe/planning-worktree-map/" --message "planning(planner): ..."
   ```

   `SAFE_BASE=main` would mirror the record onto `gh/main` (`safe.push` is on in this repo).
4. Next actions, in order:
   a. DONE 2026-11-14: `0001` confirmed `both`.
   b. DONE 2026-11-14: all five planners re-dispatched and finished (15 drafts). A planner that
      needs re-running: give it a fresh staging directory, stage it into the record yourself
      (planners run sandboxed and cannot write here), general-purpose agents only.
   c. DONE: `actions` has act1-act4, `lifecycle` life1-life2, `view` view1-view3.
   d. DONE 2026-11-14 (all four answers = recommended). The original step read: Batch review with the owner: `/simplify` the decision set, run `/copy-panel` over the
      questions, then ask in plain Polish about what he will see, not about code.
   e. DONE 2026-11-14: `milestones/` synthesized, gate PASS, finisher `/simplify` + `/code-review`
      applied. Re-run the gate after any edit:
      `node artifacts/synth-tools/gate.mjs <threadmill>/skills/threadmill/bin/bootstrap-agents.mjs milestones`
      (from this subtree; it lifts the real parser, it never runs bootstrap).
   f. NEXT, only on the owner's go: execution (Regime 3). Load `threadmill`, branch the run off
      `kooropatfa/threadmill` `main`, then
      `node skills/threadmill/bin/bootstrap-agents.mjs .safe/planning-worktree-map/milestones`.
      Before that: check open PR #63 (rewrites `SKILL.md`, `safe-protocol.md`, the selftests) -
      merge order decides where life1/life2 find their sentences. Checkpoint the owner after the
      stage-1 milestones (see `synthesis.md`).

## STATUS
- Last updated: 2026-11-14 00:30 UTC by planner (second session, Opus 5.5)
- Record: branch `safe/worktree-map-planning` (mirrored to `gh`), worktree
  `threadmill-worktrees/worktree-map/_safe`, subtree `.safe/planning-worktree-map/`.
- Phase: P1 intake DONE. P1.5 confer DONE. P2 decomposed. P3 DONE (15 drafts). **P5 DONE** - the
  decision set went through `/simplify` (4 reviewers) and `/copy-panel`, 8 questions became 4, the
  owner answered all 4 with the recommended option (2026-11-14 01:14 UTC). **P6 SYNTHESIZED** - 15
  final milestones in `milestones/`, 7 waves, sanity gate PASS; details in `synthesis.md`.
  **P6 finisher DONE**: `/simplify` (F1-F33, `finisher-simplify.md`) and `/code-review` (C1-C15,
  `finisher-code-review.md`) applied; sanity gate and parser lint PASS. **PLAN IS SAFE-READY.**
  P7 handoff is printed, NOT run: the owner asked for planning only (2026-11-14). Execution starts
  only on his go.
- Estimate (final, 2026-11-14): about 23 agent hours for the milestones plus 2-3 for orchestration
  (range 22-29); critical path about 12.5 h, two to three calendar days. The owner was first told
  9-11 h; it more than doubled (view3, act4, the record in-use check, beat-tier liveness, batched
  git, fixes from review, seven mutation campaigns priced honestly). Delivery: one PR, with an
  owner checkpoint after the stage-1 (read-only map) milestones and before stage 2 merges.
- Orchestrator rulings (2026-11-14, close the matching threads; synthesis applies them):
  1. `parked` and `interrupted` are actions' collectors (`act2`, `act3`) at REPO scope
     (`repos[].parked`, `repos[].interrupted`); the view flattens across repos.
  2. One "rebuildable" predicate (`act1`); `inv3` calls it.
  3. Live window at run end (lifecycle T5): under the `run_end` marker the session, heartbeat and
     recent-uncommitted-file signals still refuse, but only if newer than 15 minutes. `isActive`
     takes that window as a parameter; it never waives a live signal outright.
  4. `run_end` also covers one member parked mid-run (decision 0502, lifecycle T6).
  5. The selftest summary line is inventory's spelling; `life2` copies it verbatim.
  6. The state directory is one exported function of home and environment (view T9), so the panel
     route can find the saved inventory outside the CLI.
- Confer: **CONSENSUS** after 5 turns (`2026-11-13-2200-worktree-map-approach`, codex gpt-6.1-sol,
  high). Record: `.safe/confer/2026-11-13-2200-worktree-map-approach.md`. Contracts C1-C5 there are
  binding. Transcript: `artifacts/confer-2026-11-13-transcript.md`.
- Areas (all drafted, reconciled against each other's threads; open leftovers are covered by the
  orchestrator rulings above):
  - `inventory` ✅ `inv1` frame, `inv2` evidence, `inv3` disk (calls `act1`)
  - `provenance` ✅ `prov1` registry, `prov2` origin-and-about, `prov3` birth-record (verb `born`)
  - `actions` ✅ `act1` rules-and-shapes, `act2` frame-and-slim, `act3` park-and-unpark, `act4` recover
  - `view` ✅ `view1` reading + terminal table, `view2` the page, `view3` the panel tab
  - `lifecycle` ✅ `life1` end-of-run, `life2` reachable (skill, docs, gates)
- Decisions: 9 raised (+0301 not raised), 1 confirmed, 8 to-confirm (index at the bottom).
- Target: PR to `kooropatfa/threadmill` (owner, 2026-11-13). Base branch `main`.
- Estimate given to the owner: 9-11 hours of agent time, two calendar days, about 30-45 minutes of
  his own; proposed in two stages - the read-only map first, the actions second.
- Degradation, stated: planners run sandboxed and cannot write into this worktree, so they write
  to a staging directory and the orchestrator stages each area. Cross-area questions go through
  `areas/<area>/threads.md`, not `--send`.
- Next step: see "Resume here", step 4.

## Outside this plan (state of the machine, 2026-11-14)
- Free disk 60.6 GB (was 1.1 GB at its worst). One approved cleanup ran in `hooper-api` only.
- NOTHING was removed in familyhub. 37 directories (15 GB) there are clean and parkable, 9 hold
  uncommitted changes, 4 hold files outside git. The owner was asked to review the map and paste
  a plan; he had not.
- The prototype page, its screenshots, the scan data and these drafts are also kept locally,
  outside any repo, in `~/Archiwum-worktree/mapa-worktree-2026-11-14/` (private data: session
  prompts and paths - do not commit it).

## The goal (distilled intent)

Owner (Marek, PL, 2026-11-13), in his words: he sets up a lot of worktrees and gets lost in them.
He wants a comfortable interface that shows **what is in which worktree, the state of its work,
which agent or parent worktree commissioned it, and how not to lose it** - plus a tool that
recovers work that got lost or wrecked along the way. "Do not overwork it", but the foundation
must be thought through properly, because it has to grow into something bigger, more convenient
or smarter. Added later: the first-order problem is that **the disk is full**.

Success, as he will judge it: he opens one page, understands in seconds what each worktree is
about and who started it, ticks what should go, and nothing he cared about disappears.

## Measured facts (2026-11-13, this machine)

- Disk 460 GB, 6.3 GB free at the start of the session, 1.1 GB an hour later.
- Worktrees on the machine: about 125 GB. `hooper-api` 234 worktrees / 72.5 GB,
  `familyhub` 91 worktrees / 51.3 GB. Seven repos are registered in Paradev.
- `hooper-api`: 64.5 GB of the 72.5 GB was rebuildable (`.terraform/providers` 43.0 GB, logs
  8.4 GB, `tmp/cache` 2.9 GB, coverage 0.6 GB in idle worktrees).
- `familyhub`: 50 of 91 worktrees are safe-record checkouts (`_safe_*`, `<slug>/_safe`), 18.5 GB.
  Each is a FULL checkout (0.35-0.9 GB) that only ever needs `.safe/`. 31 are older than a month
  (11.9 GB); of those 5 are dirty, 15 exist only locally, 13 hold files outside git.
- 22 directories under the worktree roots are not registered with git at all; 248 local branches;
  3 stashes.
- Provenance is recoverable for about half: 44 of 91 (familyhub) and 156 of 234 (hooper-api) map
  to the session that created them. The rest predate transcript retention (about six weeks).

## Owner decisions so far (all 2026-11-13)

1. **View:** a generated static HTML page, plus a terminal table. The page deletes nothing; it
   builds a plan the owner copies out.
2. **Home and reach:** the Threadmill repo, machine-wide, every repo. PR to `kooropatfa/threadmill`.
3. **Disk first:** a one-off cleanup was approved against a concrete list and executed - 475
   rebuildable, git-ignored paths in 127 idle `hooper-api` worktrees, 54.9 GB, free space
   5.5 -> 60.6 GB, tracked state unchanged in 127 of 127. Journal:
   `~/Archiwum-worktree/ODCHUDZANIE-2026-11-13.jsonl`. This is the precedent for `slim`.
4. **Confer:** yes, `gpt-6.1-sol`, `high`.
5. **Requirement R1:** after a run is merged to the base branch, the agent removes its own
   leftovers from the safe. That is part of cleanup, i.e. of the end-of-run ritual.
6. **Requirement R2:** for worktrees untouched for weeks he wants to see **what they are about**
   before anything is proposed for removal. "About" is a first-class field, not a tooltip.
7. **Requirement R3:** old safe records (a month and more) - he first said delete, then "or not",
   then "show how much space they take". So: report size by age, never auto-delete a record.

## The foundation proposed (what the confer reviews)

1. **Work is not a directory.** Commits live in the shared `.git` and cost almost nothing; the
   checkout costs 0.4-3 GB. A directory may go whenever everything in it is durable elsewhere.
   `park` = make it durable, remove the directory, keep the branch, write a registry entry;
   `unpark` recreates it. `slim` = delete only what a tool rebuilds.
2. **The scanner only reads and collects evidence.** A verdict is derived from evidence and always
   carries its reasons. No certainty = keep. An unreadable source is an error, never "empty".
3. **Provenance: reconstruct the past, record the future.** Backward from the safe record, the
   Paradev database, session transcripts and reflogs, each with a stated confidence. Forward: a
   birth certificate written when a worktree is created, stored outside the worktree so it
   survives removal.
4. **Destructive steps are staged and journaled.** Snapshot uncommitted work to a rescue ref,
   archive files git cannot rebuild, then remove. Dry-run by default. A path must be registered,
   inside its worktree, git-ignored and on the rebuildable list, or the whole run stops.
5. **One JSON inventory is the contract.** The terminal table, the page, the Threadmill panel and
   a later, smarter agent all read the same file. Verdict logic lives in the tool, not in a view.

## What the spike proved, and the traps it hit

A throwaway prototype was run on the real 325 worktrees (`artifacts/spike/`, with its README).
It produced the inventory, the per-worktree "about", the page, and the approved cleanup. Traps,
each of which cost a wrong result before it was caught:

- **A swallowed tool error read as "no result".** `rg` is a shell function in the agent shell,
  so a spawned `rg` is ENOENT; the catch turned that into "no mention" and provenance silently
  fell back to a wrong answer. Same class as the 2026-11-03 incident where an empty filter let
  `git worktree remove` delete ignored secrets. Rule: zero external binaries beyond `git`, and a
  failed probe is a hard stop.
- **Reflog file mtime lies.** `gc` rewrote every `logs/HEAD` at once, so all 325 worktrees looked
  active. Read the last reflog entry's own timestamp.
- **"Merged" by ancestry is wrong here.** PRs land by squash and rebase. The content test
  `tree(merge-tree(base, HEAD)) == tree(base)` plus the PR state answers it; `git cherry` only
  covers rebases. A branch merged and later deliberately removed on base still looks unique.
- **Earliest transcript mention is not the creator.** Any later session that ran
  `git worktree list` mentions every path. Only a session alive at the worktree's birth, naming it
  within about a day and a half, counts. Otherwise say "unknown", with the birth date.
- **A plan index can be inherited.** Every checkout carries `.safe/planning/index.md` from `main`.
  Only an index this branch itself changed describes this worktree.
- **`safe.push` mirrors to `<remote>/<SAFE_BASE>`.** With `SAFE_BASE=main` a planning write would
  push to `main`. The record branch must be its own base.
- **`du` over-counts APFS clones**, so reclaim estimates for cloned `node_modules` are upper bounds.
- **`.terraform`:** only `providers/` is safely disposable; the backend pointer and workspace
  choice stay.

## Hard constraints

- Zero dependencies, Node stdlib only, like every other bin in this repo. `git` is the only
  external binary.
- `scan` is strictly read-only. `map` writes the page and appends observation metadata to the
  registry; `map --no-record` suppresses that. Every mutation of a worktree is explicit, dry-run
  first, journaled before it deletes, fail-closed. (Wording amended by the confer.)
- Never touch an active worktree (recent HEAD movement, index change or live session), the main
  checkout, or the current session's worktree. One owner-approved exception (decision 0002,
  2026-11-14): the end-of-work command may park a folder the run's committed agent file names as
  finished, when HEAD is exactly the commit the work ended on; there "active" means a session,
  agent or uncommitted file written in the last 15 minutes. The page can never use it.
- Never push, delete a branch, or delete a safe record without an explicit owner action.
- Works on any repo and any worktree root; no familyhub or hooper-api specifics in code.
- The page is a local file. Session prompts and private paths must not leave the machine.

## Non-goals for v1

- No action buttons in the panel tab (decision 0001: the tab is read-only, last saved map, the
  same "Kopiuj plan"). The tab itself IS in v1 (`view3`).
- No owner-written notes on worktrees (decision 0202, backlog).
- No automatic merging or combining of work across worktrees. v1 shows overlap; a human decides.
- No LLM calls inside the tool. The page offers a copyable "what is in there?" question instead.
- No background daemon and no scheduled cleanup.
- No cleanup of non-worktree disk hogs (`~/Library`, `~/.local/share/mise`, Downloads).

## Confer outcome (binding)

The six questions that stood here were settled; the answers are contracts **C1-C5** in
`.safe/confer/2026-11-13-2200-worktree-map-approach.md`. In one line each:

- **C1** `park` pins HEAD, the index and the working files as three separate things under
  `refs/wt-rescue/...`; v1 refuses nested repos, submodules, LFS, unmerged indexes, operations in
  progress.
- **C2** verification walks the real filesystem and accounts for every entry; `prepared` is durable
  in the journal before anything is removed; interrupted operations are listed and recoverable.
- **C3** `slim` deletes only owner-allowlisted roots that are git-ignored AND have no tracked
  descendants; a log glob is an explicit discard policy, never built in.
- **C4** evidence is bound to exact revisions and stays explanatory; no branch deletion in v1.
- **C5** end of run: run-owned records go through the writer inside the existing cleanup boundary,
  run-owned worktrees are parked, the shared coordination checkout only when nobody else uses it.

Cut from v1 by agreement: general git hooks, branch deletion, sparse record worktrees.

## Areas

- `inventory` - discovery, facts bound to revisions, the JSON contract, the verdict function, the
  CLI entry. Owns `bin/worktree-map.mjs`, `bin/lib/wtmap/inventory/**`, `bin/lib/wtmap/verdict.mjs`,
  `references/worktree-map.md`. Planner `plan-inventory`, decisions 01xx.
- `provenance` - backward reconstruction with confidence, the first-observed registry, Threadmill's
  own birth record. Owns `bin/lib/wtmap/provenance/**`, `bin/lib/wtmap/registry.mjs`. Planner
  `plan-provenance`, decisions 02xx.
- `actions` - `park`, `unpark`, `slim`, the journal (C1, C2, C3). Owns `bin/lib/wtmap/actions/**`.
  Planner `plan-actions`, decisions 03xx.
- `view` - the generated page and the terminal table. Owns `bin/lib/wtmap/view/**`. Planner
  `plan-view`, decisions 04xx.
- `lifecycle` - end-of-run cleanup (R1, C5), the `/t-w` skill entry, docs, selftest aggregate.
  Owns the end-of-run sections of `SKILL.md` and `references/safe-protocol.md`,
  `skills/threadmill-worktrees/**`, the alias entry, `bin/selftest.mjs` registration. Planner
  `plan-lifecycle`, decisions 05xx.

(All paths under `skills/threadmill/` unless stated.)

## Open cross-area threads
- Every area has a `threads.md` with questions to its peers and the assumption it planned under.
  The planners were stopped before answering each other fully - read all five before re-dispatch.

## Decisions index
All settled 2026-11-14. Owner-confirmed:
- 0001 panel tab next to the page - **both** -> `view3`
- 0002 when a finished member's folder goes (merges 0303 + 0502) - **per-member**: right after its
  PR lands, mid-run included, unless something wrote there in the last 15 minutes
- 0101 old safe-record folders tickable on the map - **offer-old** (30 quiet days AND no run uses it)
- 0201 keep the first 200 characters of the starting prompt - **excerpt**
- 0402 parked worktrees on the page - **section** (the interrupted-operation notice is always shown)
Settled by the orchestrator (engineering, stated to the owner):
- 0301 allowlist location - machine file (`act1`), not raised
- 0302 archive of untracked files - home folder; generic default in code, `/t-w` offers
  `~/Archiwum-worktree` on this machine; copies stay until the owner deletes them
- 0401 "Kopiuj plan" - a command that only dry-runs; a second command acts
- 0202 owner's own note on a worktree - backlog, out of v1 (`note: null` kept in the format)
- 0303, 0502 - superseded by 0002; option "merge #53 as is" dropped as unsafe
Owner action DONE: the owner closed PR #53 on 2026-11-24 with a pointer to this plan. Its field
report is kept (owner, 2026-11-18): a byte copy from #53's head `f39f192` sits in
`artifacts/pr53/`, and `life2` lands it at `docs/bugs/2026-09-15-worktrees-fill-the-disk.md` in the
map's PR, whose body says "Supersedes #53".
