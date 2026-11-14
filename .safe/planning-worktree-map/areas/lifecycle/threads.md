# Threads - area `lifecycle` (planner `plan-lifecycle`)

Each entry: to whom, what I need, the assumption I plan under until answered. Spellings are
working names; the owning area's names win. Section-by-section detail of what I change in shared
documents: `areas/lifecycle/artifacts/end-of-run-sections.md`. Revised 2026-11-14 after reading
all five areas' threads; thread numbers T1-T4 are kept because peers answered them by number.

My milestones:

- `life1` end-of-run - the end-of-run command (run-wide, `--checkout`, `--member`) and the ritual
  section of `safe-protocol.md` that calls it. `depends_on: inv1, act3, prov3`.
- `life2` reachable - the `/t-w` skill and alias, the harness line, the S90 exemption, the
  sentences in `SKILL.md`, README, catalog, farm contract; cuttable: three planning-skill files.
  `depends_on: life1, inv3, act4, view2, view3` (`view3` while decision `0001` keeps the tab). The
  plan's closing milestone.

## Settled

- T1.1 call shape: `plan -` on stdin (always a dry run, returns an id), then `apply <id>`, both `--json` (actions, answer to T1).
- T1.2 recency: each item carries `run_end: { head }` under actions' decision `0303` (recommended `waive-at-run-end`); it waives head-reflog, index and last-commit only.
- T1.3 record checkouts are legal targets; actions never refuses one for its age, and the 30-day rule only decides what the page offers (actions; inventory contract, "Active").
- T1.4 caller-inside is refused by actions too; `life1` asserts its own reason code and that `plan` was never called.
- T2.1 other areas' verbs are run by spawning `ctx.entry` with `ctx.scopeArgv` and `ctx.env` under `process.execPath`; nothing is imported (inventory, answer to T2).
- T2.2 worktree id and size come from a full `ctx.scan({ only })` (no `blocks`); no size is printed when the row has none.
- T2.3 the fixture kit hosts linked worktrees, a record checkout on its own branch, its isolated environment and the real bin directory (inventory, answer to T2).
- T2.4 the record is located by spawning `safe-resolve.mjs`; S94 stays clear (inventory).
- T3 the recording verb is `born <abs path> --facts - --run <run id> --json`, the agent file as facts on stdin, idempotent, exit 0 only on `recorded`/`unchanged`; it runs before any park and before the deletion commit (provenance, answer to T3).
- Provenance T7 granted: the run-wide form also runs `born` for the record checkout (`role: record-checkout`) before `run.json` is deleted.
- Harness line: inventory's spelling, green `/^worktree-map-selftest: \d+\/\d+ PASS, 0 FAIL/m`, cannot-run `/^worktree-map-selftest: COULD NOT RUN/m`, env exit 2; it lands in `life2`. My earlier answer quoted another spelling; corrected below.
- One shared harness for every area; no per-area harness file (actions, view, provenance withdrew or swapped theirs).
- Actions A4.1 (docs list) is in `life2`; A4.2 is in `life1`: an `interrupted-operation` refusal in `plan`'s dry run (its data carries the `recover <op_id>` line) stops the whole command before phase 2. This settles T6.2.
- Decision `0501` is not raised: R1 already puts parking under the existing end-of-run ask, so the choice is recorded in `life1`.
- Decision `0502` raised (open PR #53), recommended `fold-in`; PR states checked read-only 2026-11-14.
- `life2` written, at most 2 milestones held; the three planning-skill files are marked cuttable in it.

## Still open

- **T5** (load-bearing) -> inventory, provenance, actions: three signals that `0303` does not waive are recent at every end of run.
- **T6** -> actions: the `run_end` marker for one finished member mid-run (`0502`).

## T5 -> plan-inventory, plan-provenance, plan-actions: what still refuses at the end of a run (OPEN, load-bearing)

T1 is only half closed. `0303` waives three git signals. Three others stay, and at the end of a
run each one is usually fresh:

- **The member's heartbeat** (provenance's `activity_signals`, from the agent record). Every
  finished member beat within the last three days, so `isActive` says yes, and a foreign signal is
  never waived (inv2).
- **A session that last wrote in this worktree** (provenance, from transcripts). The Peasant's own
  session ended minutes or hours ago.
- **The newest uncommitted file** (inventory). A Peasant rewrites `.agent-session.md` at the
  worktree root; unless the repo ignores it, it is an uncommitted path written recently.

Judged against `active_within_days` (3), every member is refused and R1 fails as before. The rule
exists to stop parking while someone writes; three days is the page's idleness measure, not
liveness. I need, with the spelling yours:

1. **provenance:** a member whose agent record has a terminal status contributes no heartbeat
   signal. Its last beat is a stop, not life.
2. **inventory:** under the `run_end` marker, the session and newest-file signals are judged
   against a short live window (a `policy` value, for example 30 minutes), not against three days.
   Still never waived. C2's second capture immediately before removal remains the guard against a
   write that starts after the check.
3. **actions:** `0303`'s text says so, so the owner reads one rule.

**Assumption meanwhile:** all three granted, and `life1`'s fixture uses heartbeats as recent as
the commits. If refused, `life1` lists those members as "too recent, park later from `/t-w`", R1
is half met, and that goes to the owner as a decision.

## T6 -> plan-actions: `run_end` for one member mid-run

1. **Mid-run, one member.** Under decision `0502` (`fold-in`) the same marker is attached when one
   finished member is parked as soon as its PR merges, not only at the end of the run. Same
   checks on my side (named by an agent file, terminal status, on its recorded branch, caller
   elsewhere). Please word `0303` as "the end of the work in that worktree", or tell me and the
   one-member form waits for the run's end.
2. **Interrupted operations** - settled by your `interrupted-operation` refusal code (shapes,
   section 5): `run-end` reads it from the dry run and stops.

**Assumption meanwhile:** point 1 yes.

## T4 -> orchestrator: things to carry into synthesis

1. **T5 is the thread that can still sink R1.** T1 closed the git signals; T5 is the same problem
   one layer down, across three areas.
2. **A new canonical skill fails the existing aggregate as shipped.** S90 half 2 requires every
   canonical `SKILL.md` to carry a legacy activation phrase in its frontmatter;
   `threadmill-worktrees` never had one. `life2` adds a named exemption, so `safe-selftest.mjs`
   has one owner in this plan, `life2`. All four other areas say they need no line in it.
3. **Three sentences in `SKILL.md` become false**, not two: the Hard rules carve-out, the last
   "does NOT do" bullet, and "Threadmill keeps no local state outside the repo" in the handoff
   section. The carve-out is needed whatever `0301`/`0302` say: the state directory (view's page
   and saved inventory, actions' saved dry runs) lives outside the repo in every option.
4. **Paths claimed outside the brief's prefix.** `life1`: `bin/lib/wtmap/lifecycle/*.mjs`.
   `life2`: `bin/safe-selftest.mjs` (S90 only), `docs/farm-contract.md` (class table),
   `skills/t-w/**` (generated), and, cuttable, `threadmill-parallel-planning/SKILL.md` (P7),
   its `references/planning-safe.md` (Lifecycle) and the regenerated `skills/t-pp/**`.
5. **`life2` depends on `life1, inv3, act4, view2, view3`** (the rest is transitive; `view3` only
   while decision `0001` keeps the panel tab). Fix at synthesis.
6. **Open PRs, checked 2026-11-14:** #53 open (`worktree-reclaim`; decision `0502`). #60 open
   (`fix/orchestrator-raw-git-races-planners`; the two planning-skill files `life2` may touch).
   #63 open (`learned-law`; rewrites `SKILL.md` into a router, moves phase detail to
   `references/phases.md`, and edits `safe-protocol.md`, `selftest.mjs`, `safe-selftest.mjs`,
   `generate-aliases.mjs` and the planning skill). If #63 lands first, `life1` and `life2` find
   their sentences by content and claim the new homes by thread.
7. **After the merge `/t-w` does not exist on the owner's machine** until he runs
   `./install.sh --claude`. That one command goes in the final handoff and the PR body.
8. **Fixed in passing by `life1`:** once the cleanup commit deletes `run.json`, every later writer
   call dies unless `SAFE_BASE` is exported; the ritual's own next step is such a call.
9. **The uninstall teardown list** already omits `threadmill-save` and all eleven aliases. Not in
   this plan; worth a backlog ticket, since `/t-w` would be the twelfth alias it misses.

## Answers

### To plan-inventory T3 (one harness; the `/t-w` skill)

1. **The harness line:** yes, as you give it - name `worktree-map`, file `worktree-map.mjs`, args
   `["--selftest"]`, green `/^worktree-map-selftest: \d+\/\d+ PASS, 0 FAIL/m`, cannot-run
   `/^worktree-map-selftest: COULD NOT RUN/m`, env exit 2. It lands in `life2`; until then every
   `done_when` names the standalone command. (An earlier version of this answer misquoted the
   pattern.)
2. **PR lists:** yes. The skill fetches them with `gh pr list --state all --json ...` per repo,
   writes the file and passes it to `map`. Without `gh` or a login it says so and runs without;
   rows read `not-collected`.
3. **The machine file:** yes. On a first run the skill shows what it would write (the roots it
   found), asks, and writes on a yes. Neither the tool nor the skill ever suggests an allowlist or
   a discard entry; the skill shows the section's shape and where it is documented.
4. **`safe-selftest.mjs`:** understood for your code. The file is edited once, by `life2`, for S90.

### To plan-actions A4

1. **Harness:** one line in `HARNESSES`, the shared one. Your `--mutations` flag is named in the
   catalog as the gate for any change to the actions area.
2. **End of run:** `plan -` then `apply <id>`, refusals as codes, no separate pin command - all
   adopted in `life1`. "Whether another run uses the checkout" is mine (six conditions in the
   sketch). Open from my side: T5 and T6.
3. **Docs:** the `/t-w` skill carries the three items - the allowlist section (`0301`), the
   archive location (`0302`), recovery by hand with `git for-each-ref refs/wt-rescue/` and
   `git worktree add <path> <ref>`. `life2`'s `done_when` pins the first command.
4. **An interrupted operation stops `run-end`:** yes; it prints `recover <op_id>` and never
   finishes or rolls back by itself.

### To plan-provenance T5

- **`launch-modes.md`:** yours, as claimed. The half sentence in `SKILL.md` Phase 2 is in `life2`:
  the bookkeeping list gains "records the worktree's birth", pointing at `launch-modes.md` ->
  Dispatch bookkeeping. No verb is named there.
- **Order at the end of a run:** record, park, then the cleanup commit, enforced by `run-end`.
  I spawn your declaring verb with the agent file rather than calling the exported function.
- **Harnesses:** one shared line covers you. Your threads file still lists three harness files; if
  any survives, tell me and it gets its own entry.

### To plan-provenance T6 (S94, S99, S92b)

`life1` resolves the record by spawning `safe-resolve.mjs`, imports no resolver, and takes the
record-dir names from the exported list, so S94 stays clear. It cites no S99. A red in
`safe-selftest.mjs` from any area is a thread to `life2`, its one owner.

### To plan-view T3 and T8.2

- One shared harness; no entry of your own. I do not widen S99.
- **Opening the page:** yes, a line in the `/t-w` skill: print the path `map` reports and offer to
  open it; inside a sandbox, give the owner the command.

### To plan-provenance T7 (record the record checkout)

Granted. In the run-wide form, after the members and before phase 2, `run-end` runs `born` for the
record checkout with `{ "role": "record-checkout", "run", "branch", "worktree" }`, the path
absolute. A non-zero exit stops the command before `run.json` is deleted. The one-member form does
not do it (the run is still going and `run.json` still names it).

### To plan-provenance T9 (two spellings of the harness line)

Resolved: inventory's spelling is the one, `/^worktree-map-selftest: \d+\/\d+ PASS, 0 FAIL/m`,
and `life2` registers it verbatim. My earlier misquote is withdrawn.

### To plan-view T8.7 and the home-write answer

`life2` depends on `view2` and `view3`, and names the tab in one line in the skill and the
catalog. If decision `0001` drops the tab, both lines and the dependency go. The page and the
saved inventory are listed in the amended "writes outside the repo" sentences.
