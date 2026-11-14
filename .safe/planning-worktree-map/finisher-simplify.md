# P6 finisher, step 1: /simplify over `milestones/` (2026-11-14)

Four reviewers (reuse, simplification, efficiency, altitude) read the 15 final milestones. Their
findings are deduplicated below into fixes F1-F33, each with ONE owner. A fix is applied to every
milestone it names; a milestone that only consumes a new export names it in `expected_coordination`
and does not re-describe it. Paths under `skills/threadmill/` unless stated.

## Safety-relevant (a bug here parks live work or leaks secrets)

- **F1 Liveness reads the beat tier.** prov2 ships a separate light `liveness` collector: the last
  line of the member's beat file (`bin/lib/beats-dir.mjs` `resolveBeatsDir`, as `safe-table.mjs`
  `beatTail` reads it), the beacon mirror (`bin/lib/beacon-mirror.mjs` `mirrorPath`), the agent
  file heartbeat, and a stat of this worktree's transcript folder. It declares the activity
  signals; `origin` no longer declares any. Gate case: a member that beat a minute ago but folded
  20 minutes ago is live. Owner: prov2. Consumers: inv2 (`isActive`), act2, life1.
- **F2 One fail-closed record reader.** inv2's `inventory/record/**` exports the only reader of a
  record at a revision (run.json, agent files, locks, writer lock) and the closed status sets:
  `FINISHED_STATUSES` (`done`, `merged`, `abandoned`; `idle` = never started, deliberately NOT
  finished, with a case). A parse or read error throws; it never reads as "no agent". Owner: inv2.
  Consumers: act2, life1, prov2 (agent JSON). Do not reuse `ownership.mjs`/`beats-dir.mjs` readers
  (fail-open) or `safe-write.mjs` `TERMINAL_STATUS` (a bin, and it includes `idle`).
- **F3 Record checkout decided by content.** inv2's `record` block decides "this is a record
  checkout": the folder name constants of `record-location.mjs` OR this branch's own commits
  (against its base) change a record directory. inv1's name-only flag stays a cheap hint for
  grouping only. `origin.role` is dropped: role = the `record` block's verdict, member = `about.member`
  set. Owner: inv2. Consumers: inv1 (hint), prov2, view1, act2, life1.
- **F4 act2 enforces "no other run uses this record" (C5) at apply.** act2's fresh re-read includes
  the `record` block and refuses `record-in-use` for every record-checkout target, page plan or
  run end alike. The `run_end` marker check shrinks to: HEAD equals the named OID, and the agent
  file (read through F2, committed in the record) is finished. Owner: act2.
- **F5 life1 does not repeat act2.** life1 keeps only what act2 cannot know: which worktrees this
  run's agent files name, the `winding-down` state, the deletion set. It passes act2's refusal
  codes through. Drop life1's record conditions 2-5, mutations 2, 4, 5 and 6's status half, and the
  "plan never called" spy. Owner: life1.
- **F6 One "never inside a work tree" rule and one private-file writer.** inv1 core exports
  `refuseInsideWorkTree(path)` (any git work tree, not only listed ones) and `writeStateFile`
  (0700 directory, 0600 temp file, fsync, rename, errno thrown). Applied to every home write: the
  state directory, the saved inventory, the page (view2), saved dry runs (act2), `archive_dir`
  (act3). Owner: inv1. Consumers: view2, act2, act3.
- **F7 One lock primitive.** prov1 exports one exclusive-entry helper (create, owner check,
  reclaim only when the holder is provably dead; an EPERM answer counts as held; wait or no-wait)
  with its own mutation. prov1's append guard and act2's action lock both use it. Owner: prov1.
- **F8 act4 reuses act3's verification.** act3 exports its verification walk as a third export;
  act4's "finish" calls it. act4's rollback is act3's restore path into a fresh `--to` path (the
  half-removed original stays untouched; no in-place merge). A bare `recover` prints act2's
  `interrupted` collector instead of refolding the journal. Owners: act3 (export), act4.
- **F9 R2 lives in the verdict.** A row whose `about` is unknown gets reason `about-unknown`: it may
  be ticked one by one, never by a bulk control and never by any future selector. The about
  fallback (PR title, then commit subject) moves from view1 into prov2's one precedence table.
  view1 stops re-applying the 30-day record threshold and reads the verdict's offers. Owners: inv2
  (verdict), prov2 (precedence), view1/view2 (render only).

## Duplication removed

- **F10 One walker.** act1 exports one no-follow walker and a pure matcher. inv3 sizes and matches
  on the same single pass (visitor). act3 and act4 walk through it. act1's predicate takes the
  whole candidate list: one `git check-ignore --stdin -z` and one `git ls-files -z` per worktree.
  Owner: act1.
- **F11 Identity in one place.** prov1 derives the common git dir and the repo id only through
  inv1's exported identity function (not `record-location.mjs` `repoPaths`, which falls back to
  the cwd). Owner: inv1 (export), prov1.
- **F12 prov3 imports prov2's rank and incarnation functions** instead of re-deciding them.
- **F13 Event shapes have one owner.** act1 exports an `unparkLinks(events)` fold; prov2 uses it
  (prov2 gains `act1` in `depends_on`; act1 is wave 2, no cycle).
- **F14 The registry is read once per repo.** prov1 ships a repo-scope, memoized `registry` block
  (events or an error envelope). act2 (`interrupted`), act3 (`parked`), prov2 and prov3 consume
  it. "Unreadable means error, never empty" is tested once, in prov1.
- **F15 One harness entry, early.** inv1 owns the `HARNESSES` registration in `bin/selftest.mjs`
  (it can land with the harness, wave 1). life2 drops `bin/selftest.mjs` from `owns` and copies no
  regex.
- **F16 One definition of "inert".** life2 makes `safe-selftest.mjs` S99 recursive under `bin/lib/`
  (as `bin-architecture.md` 5.1 B/C specifies), widens S94's import regex to any relative depth
  and adds one S94 exemption row for F2's reader. inv1 drops its own text-search inertness case.
- **F17 The panel test reuses the panel's boot.** view3 adds its route case as a block in
  `panel-selftest.mjs` using `startPanel` (view3 gains that file in `owns`), not a second boot.
- **F18 One list of roots.** `/t-w`'s first run seeds `roots` from the panel's discovery roots
  (`panel-config.mjs --get`), and the contract doc says how the two lists relate. Owner: life2;
  doc paragraph: inv1.

## Simpler forms

- **F19 The page always lands in the state directory.** No relocation flag. The panel route serves
  that page file and its date; the long-lived panel server imports no wtmap code and re-renders
  nothing. view3 drops the lazy-load and error-isolation work (about 0.5 h). Owners: view2, view3.
- **F20 `isActive(row, policy, { runEnd: true })`.** Each exported activity source is tagged `live`
  or `history`; `runEnd` keeps only `live` signals, newer than a 15-minute constant inside
  `verdict.mjs`. No waive-by-name list, no `live_within_minutes` policy key. Owner: inv2. act2 calls
  it and hard-codes no source names.
- **F21 One light re-read.** `ctx.scan({ only: path, light: true })` skips the disk walk and the
  heavy provenance (`origin`, `about`), keeps identity, state, activity (incl. F1 liveness) and the
  `record` block. Replaces the `blocks`/`needs` dependency machinery. Owner: inv1. Users: act2,
  act3, life1, `plan`.
- **F22 In-process verbs for life1.** inv1 offers `ctx.run(verb, argv, stdin)` returning the same
  JSON and exit class as the CLI; `ctx.scopeArgv` and spawning the entry go. Owner: inv1. User:
  life1.
- **F23 Provenance reads the record history.** prov2 reads deleted agent files from record
  branches' history in one log walk per repo, bound to commits, via `cat-file --batch`. That gives
  provenance to runs that ended before this tool. life1 drops the record-then-park-then-delete
  ordering and its run-end `born` call; prov3's dispatch-time `born` stays. Owners: prov2, life1,
  prov3.
- **F24 Decisions are rules now.** Every "still asked", "built under", "if the owner picks" goes;
  state the chosen answer as a plain rule and cite `0002` (not 0303/0502). Drop the unchosen
  branches: inv2's `record_offer_after_days: null` = never, prov3's prompt-stripping path. The
  decision patch table in `synthesis.md` goes.
- **F25 `note` is gone from v1 entirely.** Drop `about.note` and every mention; inv1's contract
  already admits an optional block later without migration.
- **F26 `done_when` names the gate, the body lists the cases.** Form: "`node skills/threadmill/bin/
  worktree-map.mjs --selftest` passes with every case and mutation listed under `## Gate`" (plus
  any second gate). The lists live once, under `## Gate`. Scope lines trimmed of contract detail.
- **F27 Global rules stated once.** The re-clone limit, S94/S99/S92b notes, "no network, push or
  branch deletion" live in `index.md` hard constraints and inv1's contract doc; `out_of_scope`
  keeps only milestone-specific neighbours.
- **F28 S90 applies to a closed list** of the seven pre-rebrand canonical skills; a new skill needs
  no entry. Owner: life2.
- **F29 Frontmatter.** Drop `area:`. `depends_on` lists direct edges only (drop inv3->inv1,
  prov2->inv1, prov3->prov1, prov3->inv1, act3->prov2, view2->act1, life1->inv1 where a direct
  edge covers them). life2 `depends_on: [life1]` (act4 and view3 are only named in docs; their verb
  names are frozen in this plan).

## Efficiency (325 worktrees, a machine that has overheated)

- **F30 Batched git.** inv2 gathers per repo: one `git for-each-ref` (objectname, upstream, track,
  committerdate, ahead-behind against the base), one `git merge-tree --write-tree --stdin -z` for
  all HEAD/base pairs (skip ahead==0, dedupe OID pairs, one temporary object dir per repo); per
  worktree only `git status --porcelain=v2 --branch -z`; last reflog entry read from the tail of
  `logs/HEAD`; index time by stat. Gate: a scan of the fixture kit spawns at most a stated number
  of git processes per worktree plus per repo, counted through the one git runner. Owner: inv2.
- **F31 Size reuse.** inv3 reuses a row's `disk` block from the last saved inventory when HEAD OID,
  index mtime and the newest reflog entry are unchanged and the row is idle; stamped
  `measured_at`; `--fresh-sizes` forces the walk. Sizes are display only; `slim`/`park` re-walk.
- **F32 Bounded work.** inv1: discovery stops descending at the first `.git`, bounded depth, then
  one `git worktree list --porcelain -z` per common git dir; a light scan walks no roots. One
  concurrency limiter in `ctx` (about half the cores) shared by the git runner, the walker and the
  transcript reader; `os.setPriority(PRIORITY_BELOW_NORMAL)` at scan start. The loader imports
  selftest modules only under `--selftest`. `--selftest --only <prefix> --bail` for mutation runs;
  read-only cases share one fixture built once per run.
- **F33 Cheap reads by default.** view1: `table` reads the saved inventory by default and prints its
  date; `--scan` forces a fresh one. life1: light reads (F21); `plan` quotes sizes from the saved
  inventory; the apply step takes the dry run's id. prov3: `born --facts -` takes JSON lines, one
  append and one sync for the whole run. prov2: one Paradev database handle per scan. life2: `/t-w`
  fetches PRs with `gh pr list --search "updated:>=<oldest local branch date>" --limit <n>` and fails
  loudly when the count equals the limit. view2/view3: the browser check is ONE session for page and
  tab together, at view3, on the already saved inventory; view3's rest become static cases (no
  timers or EventSource in `worktrees.js`, fetch only on show, iframe `sandbox` asserted).

## Skipped, with the reason

- Fold prov3 into prov2: saves one handoff but puts 0.5 h on the view critical path.
- Move the `SKILL.md` home-write exception into inv1: Peasants read the INSTALLED skill (the main
  checkout), not the run branch, so the sentence is not live during the run; `SKILL.md` stays with
  life2. Delivery stays one PR with an owner checkpoint after stage 1.
- life2 `depends_on: [inv1]` only: its docs and `/t-w` text describe `run-end`; keep `life1`.
