# Checklist — run `traktor-zero`

Base: `run/traktor-zero` (forked from `main@098b481`) · opened 2026-09-11T22:53:41Z with `safe-write --run --open`
— the first use of cs1's sanctioned opener. Predecessor `clear-the-shelf` archived as
`planning/archive/v12-clear-the-shelf` (its run.json and this checklist's predecessor restored there by
hand — see backlog `20260911-2250`).

**What this run is:** the operator reversed the area-R R5 split and asked for the old name to be
removed everywhere, including the dated records. Four milestones, two waves.

## Wave 0 — orchestrator
- [x] run opened with the new opener (archived the predecessor, closed 2 threads its members left open)
- [x] the mirror created `gh/run/traktor-zero` by itself — cs1's 1130 fix, no hand push
- [x] four milestones installed, agents seeded by `bootstrap-agents` (flow-style deps parsed — cs3's fix)
- [x] panel baseline measured BEFORE any change: panel-selftest 93/93, live boot 200, zero `traktor` in the served page
- [x] the codex farm's `traktor` shim removed (the operator's decision; every farm on this machine is now clean)

## Wave 1
### tz1 — the-typed-surface-dies
- [x] worktree + branch created by the orchestrator BEFORE the brief
- [x] milestone work complete (atomic commits, NO push) — 14 commits, one per canonical frontmatter
- [x] `done_when` verified on the collected tree — verified on the collected tree: ONE frontmatter hit left repo-wide (the TRAKTOR-META marker tz3 retires with claude-md.mjs); mirrors regenerate byte-identical (proof they came from the generator); S90 inverted and proven non-vacuous by poisoning a canonical skill AND a mirror
- [x] collected into the run branch (throwaway worktree + ff) — 74d0a51 (throwaway worktree + ff; provenance asserted)
### tz2 — the-panel-forgets-the-old-name
- [x] worktree + branch created by the orchestrator BEFORE the brief
- [x] milestone work complete (5 atomic commits, NO push)
- [x] `done_when` verified on the collected tree — panel-selftest 102/102; LIVE boot from the collected tree: `/` 200 (7473B, byte-identical to baseline), `/styles.css` 200 (51606B, smaller by exactly the removed aliases), `/app.js` `/chat.js` `/api/runs` 200; ZERO `traktor` in the served page AND in the served CSS; `--brand` unchanged
- [x] collected into the run branch — a59b0c7 (throwaway worktree + ff; provenance asserted)
### tz4 — the-dated-record-is-rewritten
- [x] worktree + branch created by the orchestrator BEFORE the brief
- [x] milestone work complete (atomic commits, NO push) — 15 commits, 30 files, all under docs/
- [x] `done_when` verified on the collected tree — verified: aggregate exit 0, S90 did not trip, HTML re-checked structurally; 530 hits → 184, every survivor listed with the command that proves it real
- [x] collected into the run branch (throwaway worktree + ff) — 28dfed9 (throwaway worktree + ff; provenance asserted)

## Wave 2
### tz3 — the-code-forgets-how-to-read-it
- [x] worktree + branch created by the orchestrator BEFORE the brief
- [x] inventory of what still speaks the old name ON DISK, reported before any deletion — inventory taken and reported BEFORE any deletion; 12 commits
- [x] one-time migration run, with its output recorded — tools/migrate-legacy-orch-artifacts.mjs — dry by default, idempotent, 10 self-test assertions; converted the one legacy beat file, the v8 archived run.json key and an untracked run mirror; recorded what it refused and why
- [x] read paths deleted; `git grep -i -a traktor -- skills/` clean but for named survivors — 6 files / 28 lines left in skills/, each enumerated with its reason (the sentence's subject IS the name, a test naming a string to assert absence, or tz2's one-time migration)
- [x] collected into the run branch (throwaway worktree + ff) — 0a9e5fa (throwaway worktree + ff; provenance asserted) — aggregate exit 0 unsandboxed + live panel boot 200

### tz7 — the-repo-says-what-it-is  (the repo's front door)
- [x] worktree + branch created by the orchestrator BEFORE the brief
- [x] milestone work complete (4 commits) — collected `af406b0`
- [x] every claim VERIFIED BY RUNNING IT: nine installer scenarios on fixture farms (install, --check clean, --check with findings, temporary-source, reconcile, --prune, the both-flags refusal, the ephemeral-source refusal exit 3), all four tools exercised, the panel booted; both real farms snapshotted before and after and byte-identical
- [x] deleted what could not be verified — incl. **four command names the README advertised that no skill ships**: `/threadmill-pp`, `/threadmill-scr`, `/threadmill-s` and the headline `/threadmill-save-clear-resume` (the SKILL.md `name:` is not the invocation — the harness registers the DIRECTORY, so it is `/threadmill-save`)
- [x] filed 20260915-1945 (field.yml's test comment names four harnesses, not five — same defect class, outside its owns)

## Wave 4 — the run repairs what its own finisher found (2026-09-16)

`/code-review high gh/main...gh/run/traktor-zero` returned 9 findings over 122 files. Seven become
backlog tickets for the next run. Two are regressions THIS run introduced and are fixed before its PR.

### tz8 — the-legacy-marker-is-still-removable
- [x] worktree + branch created by the orchestrator BEFORE the brief
- [x] the legacy managed block is DETECTED, REPLACED and REMOVED again — never written — verified BY EXECUTION against a real pre-rebrand fixture, not by reading the code
- [x] the S90 interlock moved in the same commit (survivor enumerated, docs/traktor-removal.md updated)
- [x] non-vacuity proven by deleting the restored detection and watching the case fail — SIX drills re-proven on the FINAL head, incl. an untracked stray correctly ignored at 153/153
- [x] collected into the run branch — `0c84f21`

### tz9 — the-read-state-really-survives
- [x] worktree + branch created by the orchestrator BEFORE the brief
- [x] the failing fixture written FIRST, keyed the way real legacy state was keyed
- [x] read-state actually survives, verified on a LIVE panel boot with legacy state seeded — and the boot was REDONE after migrateViewed changed; the on-screen dot stays explicitly unverified (20260916-2340), 0 of 0 is not a pass
- [ ] collected into the run branch


**The other five findings are filed, not dropped** (2026-09-16) — `20260916-1900` and `-1901`
(`collect-milestone.sh`: an orphaned-lock spin with no breaker, and a conflict reported as a moved
tip against the wrong commit), `-1902` (`fleet-watch.mjs`: non-transitions on tick 1, and a STALE
line that prints `Infinity min ago` while quoting a 10-minute-old commit — R4's conjunct violated in
the sentence that states it), `-1903` (the beat migration hoists unparseable lines to the top while
its comment promises they keep their place), `-1904` (`agent-budget.mjs` prints `NaN%` when
`--window` is last). None touches this run's purpose; all go to the next run.

**Found while dispatching this wave, filed as `20260916-1800` (high):** `safe-write --stage`
commits nothing and exits 0 when every path it is given is a NEW file — the write-lock exclude
pathspec swallows an untracked-only `git add`. Two milestone documents were silently not recorded;
the tell was `nothing to commit` on a write that had just created both files. Worked around here by
including a tracked path in the same call. **Until it is fixed, never trust `nothing to commit` from
a write whose paths are all new.**

**MY ERROR, corrected 2026-09-18 — the review range I gave every lane was wrong.** I wrote
`gh/main...gh/<branch>`. PR #56's rule is `<remote>/<base_branch>...<branch>`, and this run's
`base_branch` is `run/traktor-zero`, NOT `main`. `gh/main` is 102 commits behind the lanes' base, so
the range I prescribed spanned ~125 files of other lanes' work; tz9 had to hand-discard four findings
that were never its code. The rule was right and I misapplied it. All five live lanes were sent
`d7cf127..HEAD` — the run tip every wave-4/5 worktree forked from.

**THE CAP WAS RIGHT. 2026-09-18, ~22:40Z: all four remaining lanes died together on the session
limit**, mid-work, after running SIX concurrent Opus members against `run.json`'s recorded cap of
four. That cap was learned from three session-limit deaths in run `clear-the-shelf`; this is the
fourth, fifth, sixth and seventh. The override was the operator's and is recorded as such — but the
evidence now runs one way only, and the next run should treat four as a hard limit rather than a
suggestion. Every lane's work survived: two trees were dirty and were saved verbatim, two were
already clean, and all four remotes were in sync.

## Wave 5 — the tools this run ADDS, repaired before it ships them (2026-09-17)

All four files are `A` in `gh/main...run/traktor-zero` and absent from `main`: this run introduces
them, so their defects are this run's, exactly as tz8's and tz9's were. Operator lifted the two-lane
cap ("full parallel"); six lanes run concurrently against a recorded cap of four.

- [x] `tz10` the-collector-cannot-hang-or-lie — orphaned-lock spin + conflict misdiagnosed as a moved tip (20260916-1900, -1901)
- [x] `tz11` the-watcher-earns-the-word-stale — tick-1 non-transitions, `Infinity min ago`, R4 violated by the sentence stating it (20260916-1902)
- [x] `tz12` the-migration-keeps-the-order-it-promises — unparseable lines hoisted to the top against the comment's promise (20260916-1903)
- [x] `tz13` a-malformed-flag-refuses-instead-of-printing-nan — 14 commits, 77/77 cases, aggregate exit 0, `8cb6533`. Defect 2 was worse than ticketed (`.toISOString()` THROWS, not `Invalid Date`). Found the same shape in `--tasks`/`--session`, plus silently-discarded `--windo`/`--window=500000`/`--jsonn`/bare positionals, and `0.0M — an ESTIMATE` with nothing scanned (1404 broken on the reassuring side). Caught a prototype-chain hole **it had just introduced**. Drill reachable by no command → `20260918-0030`

**DO NOT RUN `/threadmill-resume` AGAINST THIS RECORD WHILE WAVE 4/5 IS IN FLIGHT.** Filed as
`20260917-2155` (high): lanes dispatched as plain subagents never run `safe-beat.mjs`, so the beat
tier is EMPTY, not stale, and `status` is whatever the orchestrator last wrote. A resume would read
beat=never + commit=old + status=not-done as **DEAD** and, in `launch_mode: auto`, relaunch six
agents that are already working — two sessions per id in one worktree. The epoch CAS that exists to
stop that is not run by these subagents either. The orchestrator's task notifications are the only
true liveness signal for this run.

### tz5, tz6 — CARRIED OUT of this run (operator, 2026-09-16)
- [ ] `tz5` the-fill-number-is-measured — never dispatched; milestone doc written and verified-source
- [ ] `tz6` the-run-knows-its-own-budget — never dispatched; milestone doc written and verified-source

The operator confirmed both must still be done. They move to the NEXT run rather than holding this
one open, because the name removal is not the live skill until this run merges. Their milestone docs
must be RESCUED from `planning/milestones/` before `--run --open` archives them with the rest.


**FOUR bad review ranges, and tz11 found the root cause (2026-09-18).** `gh/main...` was 102 commits
off; `d7cf127..` carried nine of my own record files; `merge-base..HEAD` resolved the RIGHT side
against the **session root's** checkout, because `HEAD` is cwd-dependent and the reviewer forks from
the session root, not the lane's worktree. tz11 ran it and got **eleven confident findings about files
it had never touched**. The working form pins both sides to refs that cannot drift:
`<merge-base sha>..gh/<lane-branch>`, with the merge-base computed against the BRANCH NAME, not
`HEAD`. The durable lesson is not a better string: **the reviewer must declare its resolved scope,
and the lane must check it against `owns` before acting.** That read-back is the only thing that
caught any of the four.

**THE GATE WAS GREEN OVER A DATA-LOSS BUG (2026-09-18).** tz14 reproduced an unpaired-fence bug in
`claude-md.mjs` that deletes the user's prose on both write paths, silently, exit 0 — and
`safe-selftest` stayed **153/153** over it, because S52c tests an orphan fence ALONE in a file where
no foreign closer exists. That is the **third vacuous fixture this run has found**, after tz9's
legacy-key blob and tz13's `0.0M` estimate. Filed `20260918-0225` (high); tz8 REOPENED to fix both
the regex and the fixture. **A green aggregate is not evidence that a shape was tested.**

## Wave 6 — the documents tz8's fix falsified (2026-09-18)

tz8 restored the pre-rebrand detection and, in doing so, made three SHIPPED documents wrong. It found
them, refused to touch them as outside its owns, and routed them out. Same rule as every wave before:
a run does not ship its own contradictions.

- [x] `tz14` the-runbook-catches-up-with-the-tool — `threadmill-uninstall/SKILL.md:59` tells users the tool "no longer detects" a pre-rebrand block and to delete the fences **by hand**; it detects and removes them again. Plus `threadmill/SKILL.md:53` and `references/safe-protocol.md:284`, which describe detection as canonical-stem-only. Carries the mirror-regeneration and S90 interlocks.


## COLLECTED 2026-09-18 — and nothing had been, until now

`tz8` `0c84f21` · `tz9` `68dbd6b` · `tz13` `18d304b` · `tz14` `a8a7159`. Aggregate on the collected
tree: **exit 0, 5/5, 121.6s**. 12 files outside `.safe/`, +1218/−130.

**The orchestrator's own miss, recorded because it nearly shipped a lie.** Three lanes were marked
`done` in the record and **none of their branches had ever been merged into the run branch**. It
surfaced only because `tz14` reported that its brief was false: I had told it tz8's work was "on this
run's branch", and it was not — it lived unmerged on tz8's branch alone. Had tz14 not merged its
declared `depends_on` itself, its worktree would have shipped the pre-tz8 tool and **every sentence it
corrected would have been false at the moment it wrote it.** Marking a lane done is not collecting it;
the two must not be allowed to drift again.


### A lane's out-of-owns report describes ITS FORK, not the run branch (2026-09-18)

`tz8` flagged `threadmill-uninstall/SKILL.md:59` as unowned **three times**. `tz14` had already fixed
it, and the fix was collected — but `tz8`'s worktree is frozen at its fork point and cannot see a
sibling's landed work. Nobody was wrong; the isolation that prevents lanes colliding also prevents
them seeing each other finish.

**The orchestrator must check the run branch before turning a routed flag into a milestone.** I nearly
opened a lane for work that was already merged.

Worth keeping for the shape of it: the run-branch version of that runbook now warns that *"deleting
one fence and stopping leaves an orphan that `--check` still reads as PRESENT"* — `tz14` documented
the exact failure mode that `tz8` independently fixed in code, neither knowing about the other.


### My own schema violation, and the fork-stale report that found it (2026-09-18)

`blocked_on` must be `null` or `{type, ref}` (`field-yml-schema.md:443`). **I wrote free text into it**
every time I parked a lane — so for the whole interval the table and panel rendered `—` where the
reason should have been. The values are gone now (cleared when lanes resumed), but the defect was
real while it existed, and it was mine.

The other half of the same report was **fork-stale**: tz10 called `status: "blocked"` illegal, reading
a schema that predates tz14's correction. **Second instance in one night** of a lane accurately
reporting its own fork as though it were the run branch. The check belongs to the orchestrator, every
time, before acting.


### tz12 collected WITHOUT a completion report (2026-09-18)

Collected as `97218ec` on evidence the orchestrator gathered directly — clean tree, local equal to
remote, the truncated-tail fixture present, its harness at `20/20 PASS`, and the aggregate green on
the collected tree. Blocking the run on a report that may never come would have been worse than
collecting with the gaps named.

**RESOLVED 2026-09-18 — the report arrived 20 hours late** (its reviewer ran that long) and closed both gaps: the reviewer used the right tree, its measurements match the lane's exactly, and four further commits followed. Collected again as `94755b7`. The two items below stood only until then:

**Two things were NOT verified at first collection:**

1. The **redone verification of its finding 1** — the one it died mid-sentence calling something that
   *"implicates the commit I made two steps ago"*. Its conclusion exists in no commit, no record, and
   no message. If that premise was true, its own change is implicated and nobody has established
   either way.
2. Whether its `/code-review` ran at all, and with what declared scope.


### The fifth vacuous check, and this one indicted the lane's own premise (2026-09-18)

`tz12`'s late reviewer deleted `keyed.sort()` outright and the harness passed **20/20, exit 0** —
after seventeen commits of fixtures written to pin precisely that sort. Every fixture happened to have
all legacy timestamps older than all canonical ones, so **concatenation alone produced the right
answer** and two labels reading *"in time order, oldest first"* passed with no time-ordering
happening. The atomic write was unpinned the same way.

Then the lane turned the lesson on itself: its **first** mutation matrix reported one mutation green,
and the cause was a wrong **mutation string**, not the code. *A mutation test can be vacuous the same
way an assertion can.*

Running total for this run: tz9's legacy-key blob · tz13's `0.0M` estimate · tz8's S52c orphan-alone
fixture · tz14's pre-flight grep · tz12's unpinned sort and its own mutation string. **Six.** Every
one caught by an adversarial pass; **none by the aggregate gate, which was green throughout.**


### tz11 — eight rounds of HARDENING, and the milestone was met in round 2 (2026-09-18)

`tz11` disclosed this unprompted, and it is the most useful sentence in its report: **its `done_when`
was met around round 2.** The captured tz9 misfire is dead, proven against a read-only copy of the
real record — tz1–tz9 produce STATUS lines and nothing else, no `Infinity`, no false STALE, the
parked pair silent. **Everything after round 2 is hardening a program that was already correct about
the thing it was sent to fix.** Worth doing; priced as hardening, not as the milestone. A future
reader must not mistake eight rounds for what this milestone required.

**Approved: at most two further rounds**, on the lane's own criterion — the last round is the last
when it produces no correctness finding **in code this lane introduced or changed**; pre-existing
defects are filed, never fixed, because fixing them is unbounded scope in a program that was already
shipping.

Why not stop it at round 8 instead: three of round 8's findings were **regressions from its own fixes
in rounds 5, 6 and 7**. Its work is still settling, and stopping mid-instability banks the regressions
along with the fixes.

**The convergence signal worth reusing.** Findings per round were 9, 6, 6, 4, 6, 5, 6, 7 — flat and
rising at the end; the lane said plainly that by count alone it had no case for stopping. What moved
was **composition**: round 8 was four findings in code the lane wrote and three in behaviours the file
has always had and it never touched. **When a reviewer starts finding the ORIGINAL program's defects
instead of the lane's, the lane has converged and the rest is a different ticket.** That is a stopping
rule with a principle under it, not a threshold chosen to justify stopping.


### ALL SEVEN LANES COLLECTED — `9fa4a05` (2026-09-18)

`tz8` (two rounds) · `tz9` · `tz10` · `tz11` · `tz12` (two rounds) · `tz13` · `tz14`. Aggregate
exit 0 after every single merge, zero conflicts across all nine collections.

**Live panel boot re-verified on the collected tree** (`e3ab493`, after six merges — the earlier tick
was on a tree six merges old): `/` `/styles.css` `/app.js` `/chat.js` `/api/runs` all 200, zero
occurrences in the served page and CSS. `chat.js` serves five, all in `tz9`'s one-time localStorage
migration — **enumerated as survivor entry 8** in `docs/traktor-removal.md`, on the reasoning that
*dropping the old key in both branches is what makes it a migration rather than a permanent second
read*. That is the same principle `tz8` reached independently for `claude-md.mjs`. Two lanes, two
files, one rule, neither aware of the other.

**tz11's formulation of what was actually broken is the run's best sentence**, and it generalises
past its own file: R4's conjunct was correct all along; what was broken is that **either input could
be fabricated**, because a missing beat file was read as `Infinity` minutes — so **absence of evidence
scored as the strongest evidence of death**. Every clock now refuses rather than guesses.


### The run finisher — 1 HIGH, 4 MEDIUM, 4 LOW, and the PR is held (2026-09-18)

`/code-review high gh/main...gh/run/traktor-zero` over 151 files. The reviewer ran the shipped
drills on a branch export rather than trusting them: `agent-budget` 77/77, `migrate-legacy-orch`
22/22.

**Almost every finding is in code THIS RUN ADDS**, so the standing rule applies and the PR waits.
tz8, tz12 and tz14 are reopened in their own files; nothing overlaps.

- **HIGH** `rekeyOrch` destroys the orchestrator block on `{legacy, canonical: null}` and reports
  success — and the follow-on is worse: the next `--run` fold then adopts the run **with no CAS at
  all**, the exact failure the dual-key window existed to prevent.
- **MEDIUM** the uninstall runbook's abort rule fires on the normalization the same document calls
  expected, so **a correct uninstall is rolled back, on every retry**.
- **MEDIUM** that runbook still warns about a bug this branch already fixed, and the ticket stayed
  open — **my omission**; closing it is what unblocks the cleanup tz14 had already written.
- **MEDIUM** one unvalidated env read in each of `safe-write` and `safe-beat`: the same bad value
  gives a takeover that should have been refused, and a death declared about something alive. This
  branch validates numbers everywhere else it touched — these two are the exception, in the two
  places where being wrong costs most.


### The eighth one, caught before it shipped, by its author (2026-09-18)

`tz14`'s FIRST attempt at repairing the abort rule read *"blank, or inside a removed fence span"*.
Run against the real-loss fixture it returned **PROCEED** — because the destructive deletion **is**
an opener-to-closer span with the user's paragraph inside it. It would have traded a false abort for
a **false all-clear**, which is the worse direction.

The shipped rule judges by four explicit classes and states outright that it is **never** decided by
*"it sat between two fences"*. Eight instances of this family now, and this is the first caught
**before shipping, by its own author, on their own work**.

**It also corrected me, and the correction mattered.** I told it `cc8a2b2` was an ancestor of the
tip. It is an ancestor of the **run's** tip — not of that lane's branch, which still carried the
untempered regex. Removing the workaround there would have shipped a runbook **silent about a
data-loss bug live in its own `claude-md.mjs`**: the exact inverse of the defect class the lane
exists to close. It merged tz8's fix, verified on the fixture, and only then deleted the warning.
That is the fork-isolation lesson — recorded twice already after tz8 and tz10 — applied by a lane,
against the orchestrator's own imprecision.

## Run end
- [x] `.safe/` prose swept by the orchestrator through safe-write (never by a member from a worktree) — `c20d574`: 273 occurrences across 86 files MEASURED first; under this run's own rule 271 were already correct (data, and bodies whose subject IS the removal). Two real hits fixed: an OPEN ticket pointing at the path tz1 renamed, and a present-tense orchestrator role in the v8 archive
- [x] aggregate selftest exit 0 + a LIVE panel boot on the run branch — 5/5 harnesses, 125.8s (safe-selftest 150/150, panel-selftest 102/102, scr-audit 61, farm-guard 43/43, panel-config PASS); live boot from the run tree: `/` 200 7473B, `/styles.css` 200 51606B, `/app.js` `/chat.js` `/api/runs` 200, ZERO `traktor` in the served page AND the served CSS
- [x] `/simplify` → `/code-review` finisher over the run's diff — 1 HIGH / 4 MEDIUM / 4 LOW, **all fixed in-run**, none filed, because almost all were in code this run adds
- [x] final handoff passes `scr-audit --fs-context` — `docs/handoffs/2026-09-28-traktor-zero-all-lanes-collected.md`
- [ ] run PR opened, definition of done stated, merged; main checkout synced

## END OF SESSION — 2026-09-28

All seven lanes collected and gated at `aee3d69`; twelve collections, aggregate exit 0 after every
one, zero conflicts. **The PR is NOT open and nothing here is the live skill.** PR body drafted at
derived from that handoff; an earlier draft was lost with a previous session scratchpad.

**The orchestrator cleaned up after itself:** this run's seven lane worktrees and `_collect` were
removed, **every branch preserved and verified an ancestor of `run/traktor-zero` first**. The fleet
watcher and the panel were stopped. Worktrees from earlier runs were left untouched — they are not
this run's to remove.

**Ten checks that could not fail** were found across seven files, every one by an adversarial pass
and none by the aggregate. That, not the name removal, is what this run is worth reading for.
