# P6 finisher, step 2: /code-review over `milestones/` (2026-11-14)

The review found 15 defects; all are accepted. Most are drift between milestones after the
`/simplify` pass. Each has a resolution and owner(s). Paths under `skills/threadmill/`.

- **C1 No `bulk` flag exists.** inv2's verdict is `{ state, reasons, offers }`; bulk controls skip
  a row whose `reasons` contain `about-unknown`. view1 and view2 key on that reason and nothing
  else. Owners: view1, view2.
- **C2 Recover cannot go through the plan frame.** act2 exports its checks as composable pieces;
  act4 uses a recover mode: identity and target from the journal's `prepared` event (not a light
  read of a half-removed directory), the action lock, the live-signal check (`isActive` live
  sources) and the C1/C2 refusals that still apply - but NOT the `interrupted-operation`,
  missing-row or `observed.head` refusals the frame raises. Same for finishing a `slim`. Gate cases
  2 and 3 run on a park interrupted after the `.git` file was removed. Owners: act2 (export), act4.
- **C3 Members parked mid-run are skipped at run end.** The run-wide `run-end` skips a member whose
  agent-file path is gone AND whose worktree id has a `park completed` event in the registry; it
  lists it as "parked earlier". A gone path without that event stops the command (exit 1, named).
  Case for both. Owner: life1.
- **C4 S94 rows for every wtmap module that imports a record lib.** life2 widens S94's import regex
  to any depth and adds one exemption row per importing module, each with its reason: inv1 core
  (name constants of `record-location.mjs` only), inv2's record reader, prov2's `liveness`
  (`beats-dir.mjs` path helper only, see C5). life2's pitfall forbids an UNLISTED import, not a
  listed one. Owners: life2 (rows), inv1/inv2/prov2 (each names its one import in
  `expected_coordination`).
- **C5 Liveness never resolves beats from the caller's environment.** prov2 computes each repo's
  beat directory from that repo's own identity (inv1's identity function: common git dir, main
  clone dir, run id) and calls `beats-dir.mjs` with an environment WITHOUT `SAFE_BEATS_DIR` and
  with explicit `top`/`mainCloneDir`, or uses its path-building helper directly - whichever the
  file allows without the env/cwd fallback. Case: `SAFE_BEATS_DIR` set for repo A does not change
  what a member of repo B reads. Owner: prov2.
- **C6 Exit 2 is only the environment.** inv1: a plug-in module that fails to load and a
  `selftest.mjs` that throws at import are FAILs (exit 1, named case line), never exit 2; exit 2 is
  reserved for no git, a too-old Node, an unreadable fixture root. The `HARNESSES` row carries
  `what` like every other row. Owner: inv1.
- **C7 Phase 2 waits for refused members.** If phase 1 refused any member for a live signal, life1
  does NOT run phase 2 (agent files and `run.json` stay); it exits 1 with "re-run `run-end` in 15
  minutes" and the names. Phase 2 runs once every member is parked, parked earlier (C3) or refused
  for a reason that waiting cannot change (then listed for the map, with that reason). The text no
  longer promises a re-run after phase 2. Owner: life1.
- **C8 The apply step applies exactly what the dry run showed.** life1 saves its phase-2 set with
  the dry-run id (exact paths, the escalation names given, via inv1's `writeStateFile`) beside
  act2's saved park rows. `--apply <id>` deletes only saved paths that still exist unchanged;
  anything new or changed is reported, not deleted. Case: a thread file that lands between dry run
  and apply survives. Owner: life1.
- **C9 `/t-w` says what runs outside the sandbox.** `map`, the first-run machine-file write,
  `plan`/`apply`, `park`/`unpark`/`slim`/`recover` and `run-end` all run outside the Bash sandbox;
  only `table` on a saved inventory and `--help` run inside. Owner: life2.
- **C10 `born` at dispatch runs after the stamp.** The mandatory pattern in `launch-modes.md` puts
  `born` after dispatch stamp (a) has written the agent file's `worktree`; `born` refuses facts
  whose `worktree` is null with a named reason. prov3's gate runs the real order, without
  pre-filled placeholders. Owner: prov3.
- **C11 view1's fixture serves view2.** The shared fixture inventory carries top-level `volumes`,
  `disk` blocks with rebuildable and discard parts and `upper_bound`, at least one row with two
  offers, and one row with `about-unknown`. Owner: view1.
- **C12 The end-of-work head is checked against the record.** act2 compares `run_end.head` with a
  commit the committed agent file records for the finished work, if the agent-file schema has one
  (check `references/` and `bin/bootstrap-agents.mjs` for the field). If it has none, the rule is:
  HEAD's committer time is not later than the record commit that marked the member finished. A
  commit made after the finish refuses `run-end-unverified`. Mutation: drop the comparison. life1
  stops filling `run_end.head` from the same light read as `observed.head`. Owners: act2, life1.
- **C13 The state-directory function is a pure leaf.** inv1 ships `stateDir(home, env)` in its own
  module importing only `node:path`/`node:os`; the inside-a-work-tree refusal happens in
  `writeStateFile` at write time, not in the lookup. view3's panel route imports only that leaf;
  a static case asserts the leaf's import list. Owners: inv1, view3.
- **C14 A stale lock can be cleared.** A lock entry records host, pid and start time. A holder on
  another host, or an EPERM answer, keeps it held (safe), but the error names the lock path and
  the exact by-hand removal after checking that no such process runs; life2's docs carry the same
  two lines. Owners: prov1, life2.
- **C15 Empty untracked directories round-trip.** The park manifest lists empty directories git
  does not ignore; verification counts them as accounted for; `unpark` recreates them. Case.
  Owner: act3.
