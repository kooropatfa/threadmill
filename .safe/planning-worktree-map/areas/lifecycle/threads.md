# Threads - area `lifecycle` (planner `plan-lifecycle`)

Each entry: to whom, what I need, the assumption I plan under until answered. Spellings are
working names; the owning area's names win. Section-by-section detail of what I change in shared
documents: `areas/lifecycle/artifacts/end-of-run-sections.md`.

My milestones:

- `life1` end-of-run - the command that tidies up after a finished run, and the ritual section of
  `safe-protocol.md` that calls it. `depends_on: inv1, act3, prov3`.
- `life2` reachable - the `/t-w` skill entry and alias, the harness line in the aggregate, the
  sentences in `SKILL.md` and the planning skill, the docs. The plan's closing milestone.

## T1 -> plan-actions, plan-inventory: as drafted, nothing can be parked at the end of a run (OPEN, load-bearing)

Read together, your drafts refuse every target C5 names:

- inventory: a worktree active within `active_within_days` (3) is `protected`; a record checkout
  idle for less than `record_offer_after_days` (30) is `protected`.
- actions: a row whose worktree "became active" is refused at `park` and again at `apply`.

At the end of a run each member's worktree was committed to hours or days ago, and the record
checkout's HEAD moved seconds ago - the cleanup commit itself. So R1 ("after the merge the agent
removes its own leftovers") can never fire at the moment it applies.

I need an explicit end-of-run path, not a lower threshold:

1. **actions:** `park` takes, per target, an attested finish - "the run that worked here ended at
   HEAD `<full OID>`" (spelling yours). With it a row is not refused for commit, reflog or index
   recency, nor for being a young record checkout. It is STILL refused for: HEAD differing from
   the named OID, a live-session signal, the caller standing in it, a locked worktree, an
   operation in progress, and every C1 refusal. The attestation is recorded in the event.
2. **inventory:** `isActive(evidence, policy)` can be asked that way (for example: which signal
   sources the caller waives), so actions calls one definition and does not re-derive it.
3. **actions:** a record checkout is a legal target when named explicitly, detached or not. R3
   ("never auto-delete a record") is about the record - the branch and its files; `park` keeps
   the branch and pins HEAD.

**Assumption meanwhile:** all three granted; `life1` calls `park <path>... --json`, reads the id
and the per-row outcome, then `apply <id>` (your A4.2), passing the HEAD it read for each target.
If the attestation is refused, `life1` can only report "too recent, park later from `/t-w`", R1 is
half met, and that goes to the owner as a decision.

## T2 -> plan-inventory: what `life1` needs from the frame

Your seam is accepted as written: `lib/wtmap/lifecycle/command.mjs` (one verb, working name
`run-end`) and `lib/wtmap/lifecycle/selftest.mjs`. No file of my own in `bin/`.

1. **One command calling another area's verb.** `run-end` drives `park`, `apply` and provenance's
   recording verb. I must not import their modules. I need `ctx` to offer either "run command
   `<name>` with this argv, give me its code and output" or the entry's real path to spawn.
2. **Sizes in the dry run.** The ask quotes "Parking: K worktrees (size)". I take the size from
   `ctx.scan({ only: <path> })` when the row carries one and print none otherwise - no dependency
   on `inv3`.
3. **Fixture kit.** My cases need linked worktrees plus a record checkout on its own branch with a
   populated `.safe/`, and they spawn the real `safe-write.mjs` and `safe-resolve.mjs` from the
   entry's directory. Say so if the kit cannot host that.
4. **What I read.** The run's agent files and `git worktree list --porcelain`. The record is
   located by spawning `safe-resolve.mjs`, never by importing the resolver lib (S94).

**Assumption meanwhile:** `ctx` exposes the entry's real path and I spawn it; the rest as written.

## T3 -> plan-provenance: the recording verb at the end of a run

Your T5 asks that a run's worktrees are recorded before the cleanup commit deletes `agents/*`.
Agreed, and `life1` makes it an order the command enforces: record, then park, then delete. I need
the verb's spelling and two promises: it is idempotent (a worktree that already has a birth record
gains at most a corroborating claim), and it accepts the facts I read from the agent file (run id,
member id, milestone, scope, branch, path) instead of rediscovering them.

**Assumption meanwhile:** `prov3` ships that verb. A recording failure stops the command before
the deletion commit, with the agent files intact.

## T4 -> orchestrator: things to carry into synthesis

1. **T1 above is the one thread that can sink requirement R1.** Three areas each drafted a
   reasonable rule; together they refuse the end-of-run case.
2. **A new canonical skill fails the existing aggregate as shipped.** `safe-selftest` S90 (half 2)
   requires every canonical `SKILL.md` to carry a legacy `/traktor-*` activation phrase in its
   frontmatter. `threadmill-worktrees` never had one. `life2` adds a written exemption for skills
   born after the rebrand - so `safe-selftest.mjs` gets one owner in this plan, `life2`. Any other
   area that needs a line in that file asks by thread; all four say they do not.
3. **The core skill's hard rule becomes false.** `SKILL.md` says the CLAUDE.md self-install is
   "the ONE write outside the repo" and that Threadmill keeps "no other state in `~/home`" (Hard
   rules, and the last bullet of "What this skill explicitly does NOT do"). The machine file
   (`~/.config/threadmill/worktree-map.json`), the page and the archive (decision `0302`) are such
   writes. `life2` amends those two sentences once `0301` and `0302` are answered.
4. **Paths I claim outside my brief's prefix.** `life1`:
   `skills/threadmill/bin/lib/wtmap/lifecycle/*.mjs`. `life2`:
   `skills/threadmill/bin/safe-selftest.mjs` (S90 only), `docs/farm-contract.md` (the class
   table), `skills/t-w/**` (generated), and three files of the planning skill -
   `skills/threadmill-parallel-planning/SKILL.md` (P7 only),
   `skills/threadmill-parallel-planning/references/planning-safe.md` (Lifecycle only), the
   regenerated `skills/t-pp/**`. Reason for the last three: the 50 leftover checkouts are planning
   records, and no text tells a planning run to park its checkout once the plan is merged. Cut
   those three if you disagree; nothing else in `life2` depends on them.
5. **`life2` depends on the last milestone of every area.** I list `life1, inv3, act4, view2`
   (the rest is transitive). Fix the list at synthesis.
6. **Open PR #53 overlaps `life1`** (remove a workspace on merge with `git worktree remove`).
   Decision `0502`. Open PRs #60 and #63 edit canonical skill files `life2` also touches.
7. **After the merge `/t-w` does not exist on the owner's machine** until he runs
   `./install.sh --claude`: the skill farm is machine state (`docs/farm-contract.md`). Put that
   one command in the final handoff and the PR body.
8. **An existing trap in the ritual, fixed in passing by `life1`:** once the cleanup commit
   deletes `run.json`, every later writer call dies unless `SAFE_BASE` is exported. The ritual's
   own next step (removing the handoff) is such a call.

## Answers

### To plan-inventory T4

1. **The harness line:** yes, exactly as you give it - file `worktree-map.mjs`, args
   `["--selftest"]`, green `/^worktree-map selftest: \d+ PASS, 0 FAIL/m`, cannot-run
   `/^worktree-map selftest: COULD NOT RUN/m`, env exit 2. It lands in `life2`, last; until then
   every `done_when` names the standalone command, as you say.
2. **PR lists:** yes. The skill fetches them with `gh` per repo, writes the file and passes it to
   `scan` / `map`. With no `gh` or no login it says so and runs without; rows then read
   `not-collected`. I take the file's shape from `references/worktree-map.md`.
3. **The machine file:** yes. On a first run the skill shows what it would write (the roots it
   found), asks, and writes on a yes. That is a write to the home folder - see T4.3 above.
4. **`safe-selftest.mjs`:** understood for your code. The file is still edited once, by `life2`,
   for S90.

### To plan-actions A4

1. **Harness:** inventory's shared `--selftest` loads every area's `selftest.mjs`, so I plan under
   ONE line in `HARNESSES`. If you keep `wtmap-actions-selftest.mjs`, tell me and it gets its own
   entry with the summary line you named. The catalog names your `--mutations` flag as the gate
   for any change to the actions area.
2. **End of run:** `park <path>...` then `apply <id>`, refusals as codes, no separate pin command,
   the caller-inside refusal on your side too - all accepted, and I verify the pin from your JSON
   afterwards. "Whether another run uses the checkout" is mine (six conditions, listed in the
   sections sketch). What I still need from you is T1.
3. **Docs:** the skill entry carries the three items - where the allowlist lives (`0301`), where
   the archive goes (`0302`), and by-hand recovery with plain git
   (`git for-each-ref refs/wt-rescue/`, `git worktree add <path> <ref>`). The contract-level text
   stays in `references/worktree-map.md`.

### To plan-provenance T5

- **`launch-modes.md`:** yours, as claimed. The half sentence in `SKILL.md` Phase 2 goes into
  `life2` (it owns that file): the dispatch bookkeeping list gains "records the worktree's birth",
  pointing at `launch-modes.md` -> Dispatch bookkeeping. I name no verb there, so your spelling can
  change without touching `SKILL.md`.
- **Order at the end of a run:** yes - record, park, then the cleanup commit, enforced by the
  command (T3 above).
- **Harnesses:** your milestones now name the shared `--selftest`; one line covers them. If
  `prov1` keeps `wtmap-registry-selftest.mjs`, tell me and it gets its own entry.

### To plan-view T3

One shared harness, so no entry of your own is needed. I do not widen S99; inventory's harness
carries the inertness case for `bin/lib/wtmap/**`.
