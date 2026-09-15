# Peasant comms — the three clocks, the hang catalogue, the silent-peasant decision tree

This is the heart of section 4c: how a Peasant (and its sub-peasants) makes its state legible from the
outside, and how the Threadmill tells a peasant that is **legitimately taking a long time** from one that
is **actually stuck and needs a nudge**. The canonical case to defeat: *a peasant waiting for the
result of a command that already failed, which it didn't notice, so it waits forever.*

The data shapes (the beat line in `<local_beats_dir>/<id>.jsonl`, `beacon` inside `agents/<id>.json`,
the lock fields) are in `field-yml-schema.md` — never duplicated here. This file is the behavior: the
clocks, the exhaustive catalogue, the status table, the decision tree, and sub-peasant aggregation.

A note that drives several decisions: **`PushNotification` has no addressee — it surfaces in the
session that calls it.** Manual mode: a peasant is its own session with its own remote-control
endpoint, so its push reaches the user's phone directly. Auto mode: a peasant is a background `Agent`
task owned by the Threadmill, so a peasant's push surfaces under the Threadmill, not as an independent phone
alert. This asymmetry shapes the nudge semantics (`launch-modes.md`).

---

## The three clocks

### 1. Liveness ("am I alive") — the beat tier, ≤60s at step boundaries

At **every step boundary**, targeting ≤60s between beats (`status_cadence` in `field.yml`), the
agent's **own work loop** appends one JSON line to `<local_beats_dir>/<id>.jsonl` (default
`/tmp/claude/safe/<repo-slug>/` — the `local_beats_dir` knob in `field.yml multi_agent`): as a
side effect of `bin/safe-run.mjs` for every wrapped command, or explicitly via
`bin/safe-beat.mjs <id> "<step>"` for a boundary that runs no command. Line schema in
`field-yml-schema.md` — never duplicated here. The beat file's tail timestamp (and mtime)
**supersedes the old `.agent-heartbeat` file** — one artifact fewer; "heartbeat" anywhere below
means the beat tail. Never interrupt a running tool call just to beat — a single call that
legitimately runs longer than a couple of minutes is what `quiet_until`/`expected_done_by` are for.

**Hard rule (closes catalogue C10):** the beat is emitted by the agent's loop at step boundaries,
**never by a detached `while true; do …; sleep 60; done`.** A detached toucher would keep the file
fresh while the loop is wedged, hiding every C-class hang. The beat must be a side effect of the
agent making a step, so "beats frozen" reliably means "loop not advancing."

**Dispatch-mode rule (closes the false-red gap): a Peasant dispatched as an in-session agent has
NO implicit pulse — it beats EXPLICITLY.** The clock above says "the agent's own work loop", and for
a Peasant driving its own terminal loop `safe-run.mjs` supplies that loop for free: nearly every step
is a wrapped command. It does **not** hold for a Peasant dispatched as an in-session agent (Auto
mode's `Agent` spawn), whose steps are mostly reads, reasoning and file edits that wrap no command at
all. Such a member beats only when it *happens* to shell out through `safe-run.mjs`, so a long
stretch of real work emits **no beat at all** and the clock ages while the agent works. Field record:
`safe-table.mjs` painted a working member **R** — the tree's "presumed dead or hung" class — off a
12-minute stale beat **77 seconds before that member committed exactly the work it was dispatched
for**, and the same false red recurred across all three waves of that run
(`backlog/20260910-0030-beat-clock-reads-healthy-subagent-peasants-as-dead.md`).

So the mandate sits on the **member**, not on the wrapper, and it is **the same single call in either
dispatch mode** — at every step boundary, including the boundaries that run no command:

```
node ~/.claude/skills/threadmill/bin/safe-beat.mjs <id> "<what you just did>"
```

This does not replace `safe-run.mjs`: wrapping commands stays mandatory, because that is what keeps
`last_exit_code` honest (clock 2). It is simply not a *liveness* strategy for a member that spends
most of its steps running no command. And note where the mandate has to live: **a dispatched Peasant
never reads this file — it reads its brief.** The rule is therefore only real once it is pasted into
the dispatch brief, in the paste-ready wording of `launch-modes.md` → "Dispatch bookkeeping" (c). An
orchestrator that dispatches without it has rebuilt the false red.

No beat for `T_liveness` (default 10 min) **not covered by `quiet_until`** ⇒ presumed not-alive —
**only when the commit clock agrees.** Beat staleness on its own is NOT death. **Branch-commit
recency is the second liveness input, and the tree MUST consult it before it may classify a member
dead** (R4 below): `git log -1 <p.branch>` moving inside the same window is a member proving itself
alive by doing the work, and that column was honest in every false-red case on record. A stale beat
over a fresh commit is an **under-beating** member, not a dead one — nudge-shaped, never
restart-shaped. This is the same doctrine the lock-liveness probe already applies: death is never
declared on a single clock (`safe-protocol.md` → "Detect — who, and what proves death (not
slowness)").
The beat cadence (≤60s) is for **live legibility**; the death threshold stays at `T_liveness` so a
single long tool call doesn't false-alarm — don't tighten one because you tightened the other. The
beat tier is **same-machine and ephemeral by design**: it dies with the machine, and a dead machine
means everything on it is dead anyway — durability lives in the git tier, and cross-machine
liveness — which exists only with the `safe.push` mirror ON (`safe-protocol.md` → *Where the safe
lives*) — is judged from branch commits + folds (clock 2). This clock catches D-class and the subset
of C-class where the loop itself froze (C3, C6, C7, C10, C11). It does NOT catch C1/C2/C5 where the
loop still ticks — those are caught by the beat *content* (`last_exit_code`, `progress_counter`)
and clock 2.

Two side duties ride every beat, in the same cheap shell step: glance at your local inbox
`inbox-<id>.md` in `local_beats_dir` and ack what you act on (messaging section of
`safe-protocol.md`), and check `threadmill.jsonl` age for the Threadmill-staleness protocol (below).

**Report your context fill (drives the panel's per-Peasant fill chart + the 75%/95% save baton).**
The contract has two tiers (decision 1404):

1. **Automatic — zero cost, no flag, whenever your harness exposes a figure.** A beat whose
   environment carries an off-model fill signal (env `CONTEXT_TOKENS_USED`/`CONTEXT_WINDOW`, or
   `CONTEXT_FILL`) fires a context-fill report as a non-fatal side effect (it spawns
   `panel-metrics.mjs --report`), appending one point to `<local_beats_dir>/<id>.metrics.jsonl`. A
   beat with NO such signal appends nothing: an unknown fill is the ABSENCE of a point, not a zero.
   (A no-signal report writes `context_fill: 0, estimated: true`, which decision 1404 makes UNKNOWN
   at every consumer — the dashboard renders it as "no data", `latestFill` skips it and the
   sparkline will not plot it — so a series of them reads exactly like an empty one, for a Node
   startup per beat per agent and a file that grows forever.) We do NOT guess from the transcript
   size: it grows with the whole session, so it over-states the live window and fires false
   alarms. Do NOT burn model tokens self-estimating — tier 2 below is how a real figure reaches the
   panel.

2. **Explicit — pass a REAL value whenever you hold one.** At fold boundaries — and **immediately
   whenever your fill crosses ~75% or ~95%** — report the best real signal you have (a harness
   context warning, a known window estimate) by passing **`--fill <0..1>`** (or the
   `--tokens-used <n> --tokens-remaining <n>` pair) to the metrics reporter:

   ```
   node ~/.claude/skills/threadmill/bin/panel-metrics.mjs --report --id <id> --fill <0..1>
   ```

   The 75%/95% thresholds are inert until a real value arrives — with no harness figure, tier 1
   supplies none — so your first real value is what makes them live: that is the whole alerting
   surface, and this step is not optional when a real signal exists.

When you cross ~75% (and especially ~95%), the disciplined move is **`/threadmill-scr`** (the
`threadmill-save` skill): save a resume-ready handoff to the safe → `/clear` → resume — so the next
start is cheap and lossless. The panel surfaces a save baton at those thresholds that delivers
exactly that command.

### 2. Progress beacon ("what am I doing right now") — the deciding clock

A structured `beacon` object inside `agents/<id>.json` (schema + enum in `field-yml-schema.md`).
Updated **locally every step** — the gitignored `.agent-beacon.local.json` mirror, refreshed by
`safe-run.mjs`/`safe-beat.mjs` alongside each beat — but **folded to the git safe
(`node bin/safe-write.mjs --beacon`) only at material transitions plus a slow safety fold**:

- **Material transitions — fold immediately:** status change, milestone done, blocked/unblocked,
  PR opened/merged, lock ops, a `resume`-block change (`resume.pr`, `resume.milestone_eta`,
  `next_step`), entering/leaving a build, a non-zero exit, opening/closing a thread.
- **Safety fold — every ≥10 min** (`safety_fold: 10m` in `field.yml`) while working, so the
  cross-machine view — which exists only with the `safe.push` mirror ON (`safe-protocol.md` →
  *Where the safe lives*) — is never more than ~10 min stale through a long quiet stretch.

**There is NO minute-cadence git fold.** Field-proven: publishing the beacon every ~60s is
record-branch spam — fatal where the safe rides an API that commits every write — and it buys
nothing on the same machine, where the beat tier already carries `step`/`last_exit_code`/
`progress_counter`/`attention` live. Minute-grade legibility = beat tier; durable state = git tier
(it reaches another machine only with the `safe.push` mirror ON). Never emulate the minute cadence
with record-branch commits (git or API) — which branch that is: `safe-protocol.md` → *Where the
safe lives*.

Each fold leaves `_safe` current — in the same pass, glance at threads `addressed_to`
you and open broadcasts (fleet-fixes especially): **the fold cadence is your git-thread triage
cadence** (plus the slow scan, at least every ~5 min). Your **every-beat (≤60s) triage is the local
inbox** `inbox-<id>.md` — both lanes and the full read-cadence contract are in the messaging
section of `safe-protocol.md`. The committed beacon may lag local reality by up to `safety_fold`;
the Threadmill combines it with the beat tail and `last_commit` rather than trusting any one signal.

The fields and what each is *for* (the beat line carries the live subset of the same names —
schemas for both in `field-yml-schema.md`):
- **`phase`** — coarse lifecycle; drives the Threadmill's expectation of whether commits/quiet are normal now.
- **`step`** — the human-legible "what I'm literally doing"; what the Threadmill surfaces in a state report.
- **`last_tool`** / **`last_cmd`** — the last tool and (for Bash) command string; makes a hang legible
  to a human reading the report ("waiting on `npm test` which exited 1").
- **`last_exit_code`** — the crux. Integer exit status of the last shell command; `null` while in-flight.
- **`last_step_started`** — when the current `step` began; the Threadmill measures "how long frozen" against this.
- **`expected_done_by`** — honest ETA for this step; overshoot makes the peasant *suspect*, not dead.
- **`quiet_until`** — suppresses dead-peasant alarms until its time; set before any A-class long op.
- **`progress_counter`** — monotonic, bumped on every forward step; the single most reliable "real work
  is happening" signal and the clean way to catch livelock (C5): beats fresh + counter not advancing.
- **`subagents`** — sub-peasant rollup (section below).

#### `bin/safe-run.mjs` — keeping `last_exit_code` honest (defeats the canonical case)

The peasant must never run a bare foreground command and then "reason about whether it worked." It
runs every shell command through a wrapper that records the exit code and completion **as a side
effect of the shell**, so the beacon reflects reality even if the model misreads the output.

The real wrapper is **`bin/safe-run.mjs`** — a portable Node script (macOS + Linux + Windows; no
`jq`, no `timeout`, no bash), invoked from the **skill install path**
(`~/.claude/skills/threadmill/bin/…` — never assume it exists in the project repo; the Phase-0
preflight verifies it). Run it as `node ~/.claude/skills/threadmill/bin/safe-run.mjs <id>
"<step label>" -- <command...>`. What it does on each call: (1) appends a beat line
(`step`/`last_cmd` set, `last_exit_code: null`) and refreshes the local beacon mirror with
`step`/`last_step_started`/`last_cmd`; (2) spawns the command with **stdin set to `ignore`** and a
**wall-clock timer** (`BEACON_CMD_TIMEOUT`, default 900s) that `kill`s it (SIGTERM→SIGKILL); (3) on
close, appends the completion beat stamping the **real exit code** (124 on timeout) and bumps
`progress_counter` — the beat file is append-only and the mirror is written atomic temp-file +
rename, so a concurrent reader never sees a half-written state.

What this buys, mapped to the catalogue:
1. **stdin `ignore`** turns C3 (waiting on an interactive prompt forever) into an immediate EOF/failure
   instead of a forever-wait.
2. **the wall-clock timer** bounds C4 (`tail -f`/dev-server/REPL in foreground) and self-inflicted C11 —
   the command is killed at the cap (exit 124) instead of wedging the session. Legitimate long ops
   (A1–A4) raise `BEACON_CMD_TIMEOUT` and set `quiet_until` first.
3. **The exit code is stamped by the wrapper, not the model.** Even if the model concludes "still
   running," the beat line already says `last_exit_code: 1` — and the Threadmill's watcher reads it
   live. The Threadmill reads truth → the canonical C1 is defeated.
4. **Pure Node** — no external tool to be missing; it runs wherever Claude Code runs.

SKILL.md rule the peasant follows: *"Run every shell command through
`node ~/.claude/skills/threadmill/bin/safe-run.mjs <id> "<what this step is>" -- <cmd>`. Never run a
long-running or interactive command in the foreground; for a server/watcher use a background task,
never a bare foreground call. Before any op you expect to exceed ~3 min, set `quiet_until` +
`expected_done_by` and raise `BEACON_CMD_TIMEOUT`."*
Fold the local mirror into the safe (`node bin/safe-write.mjs --beacon`) immediately on any
material transition and at least every `safety_fold` — never on a minute cadence (clock-2 rule
above).

**A wait loop must not be able to see itself.** Waiting for your own long job with
`until ! pgrep -f '<name>'; do sleep 30; done` never ends: `pgrep -f` matches the whole command line,
and the pattern is sitting in the loop's own command line, so the condition "it is gone" is never
true. Measured in a live run (2026-09-16): a dozen such loops kept sleeping for 25-38 minutes after
the gate they waited for had finished, and from the outside the lane looked busy while nothing was
running. The same run also lost a Peasant to a bare `until [ -f <marker> ]` with no cap (14.5 h),
which is the sibling failure — there the condition could not arrive, here it could not become true.

Three shapes that do work, in order of preference:
1. **Wait on the job you started**, not on a name — `run_in_background` (the harness notifies you on
   exit), or keep the PID and poll `kill -0 "$PID" 2>/dev/null`.
2. **Wait for a marker the job writes last** — `until grep -q "<step> exit=" "$LOG"; do sleep 10; done`,
   with the job appending `echo "<step> exit=$?"` when it finishes. A marker cannot match its waiter.
3. **If it must be `pgrep -f`**, break the pattern so it cannot match itself:
   `pgrep -f '[v]erify-migrations.sh'`.

Every loop gets a bounded number of attempts (`for i in $(seq 1 60)`), and a loop that hits its cap
reports a TIMEOUT rather than falling through as if the job had passed. Never `pkill -f <name>` to
clean such loops up — that is the machine-wide kill the skill forbids; kill the PIDs you recorded.

**Never wait on a process NAME - wait on the job you started.** A loop like
`until ! pgrep -f '<name>'; do sleep 30; done` ties its exit condition to whatever else on the machine
happens to carry that string in its command line, which in a multi-agent run is precisely the sibling
lanes running the same gate script, and to whatever `pgrep` can see of them at all. Measured in a live
nine-lane run (2026-09-16): a dozen such loops were still sleeping 25-38 minutes after the gate they
waited for had finished, so the lane looked busy from the outside while nothing was running - and the
agent only noticed when it went to free its ports. (The mechanism is environment-dependent: under a
sandboxed harness the same `pgrep -f` pattern can also match NOTHING - including a live process whose
arguments contain it - so a name-based wait may just as easily fall through early. Either way its
condition is not tied to your job.)

Three shapes that do work, in order of preference:
1. **Wait on the job you started** - `run_in_background` (the harness notifies you on exit), or record
   the PID and poll `kill -0 "$PID" 2>/dev/null`.
2. **Wait for a marker the job writes last** - the job ends with `echo "<step> exit=$?" >> "$LOG"`, the
   waiter runs `until grep -q "<step> exit=" "$LOG"; do sleep 10; done`. The marker belongs to one job,
   so no sibling lane can satisfy or steal it.
3. **Only if a name is unavoidable**, make it unique to your lane (your own log path, your own port,
   your own scratch dir in the pattern) - never the bare script name every lane shares.

Every loop is bounded (`for i in $(seq 1 60)`), and a loop that hits its cap reports TIMEOUT instead of
falling through as if the job had passed - the sibling failure in the same run was a bare
`until [ -f <marker> ]` with no cap that held a Peasant for 14.5 h. Cleanup kills the PIDs you
recorded; `pkill -f <name>` is the machine-wide kill this skill forbids, and in the same project it
once killed a sibling's build.

**`$TMPDIR` is not one path.** A file written under `$TMPDIR` in a sandboxed Bash call is not
necessarily the file a sandbox-disabled call reads, and the miss comes back as an empty file, not an
error — so wherever the two modes must meet (a schema, a patch, a fixture handed from one call to the
next), pin an ABSOLUTE path. One live model call has already been lost this way
(`confer-protocol.md` → the `--check-schema` guard).

### 3. Attention ("I need the user") — instant, event-driven

The instant a peasant enters `waiting_for_human` (or self-diagnoses an unrecoverable error): in one
motion `PushNotification` + set safe `status` + (Manual) set the `⏸` tab title + file a
`human-escalations/` entry if no agent can help. Never waits for a clock. Mode caveat above: in Auto
mode the peasant's push reaches the Threadmill, which re-emits to the user (its watcher over
`local_beats_dir` also catches the same event via the beat `attention` field).

---

## Exhaustive catalogue — why a peasant or sub-peasant stops making progress

The spec for what the beacon must be able to express: **if a cause can't be distinguished from
outside, the beacon is missing a field.** Four categories. Each maps to a decision-tree leaf (below).

### A — Working legitimately (DO NOT nudge)
- **A1** long build/compile · **A2** long dependency install / toolchain fetch · **A3** long generative
  step (the model producing a large diff/file/plan in one tool call) · **A4** long local test suite ·
  **A5** waiting on CI (already pushed) · **A6** large read / search / refactor across many files ·
  **A7** sub-peasant fan-out in progress · **A8** deliberate backoff / `ScheduleWakeup` gap.
  Tell-tale: `quiet_until`/`expected_done_by` in the future; `progress_counter` advances between windows.

### B — Blocked but NOT hung (escalate on a *window*, never restart)
- **B1** waiting on a thread reply from a live agent (`waiting_for_agent`) · **B2** waiting on a lock
  held by a live agent (`blocked_on_lock`) · **B3** waiting on a human (`waiting_for_human` — the clock
  is on the *user*) · **B4** waiting on an upstream milestone not yet `done` (wave dep; the Threadmill's
  own scheduling, not a hang) · **B5** transitive blockage (the counterparty is itself blocked) — becomes
  C-class only if the chain closes into a cycle (bridge to deadlock, `safe-protocol.md`).

### C — Truly hung (the model/loop is stuck; the user's core target)
- **C1** waiting on the result of a command that **already failed** and wasn't noticed (the canonical
  case — `last_exit_code != 0`, `step` frozen, no commit). **This is why `last_exit_code` exists.**
- **C2** command succeeded but the model "thinks" forever about unexpected/empty output (`last_exit_code
  == 0`, `step` frozen, no commit).
- **C3** waiting on interactive input that will never come (pager, `y/n`, password, `rebase -i`, ssh
  host-key) — `safe-run.mjs`'s stdin-`ignore` turns this into an immediate fail.
- **C4** a command that never terminates by design (`tail -f`, dev server, `watch`, REPL in foreground)
  — bounded by `safe-run.mjs timeout`.
- **C5** retry-loop / livelock (re-running a failing command expecting a different result) — beats
  fresh, `last_tool` cycling, **`progress_counter` not advancing**, no `quiet_until`.
- **C6** context exhaustion / compaction stall.
- **C7** analysis-paralysis (no tool calls, no commits, no step boundary reached).
- **C8** a sub-peasant hung and silently hung the parent (user called this out) — the parent looks
  frozen; the cause is one level down, visible only via the subagent rollup.
- **C9** deadlock between peasants (`safe-protocol.md` → 4a) — each looks like B1/B2 individually; only
  the Threadmill's global wait-for graph reveals the cycle.
- **C10** beats fresh but loop dead — only possible if the beats were emitted by a detached toucher;
  **forbidden by the clock-1 rule**, which is why that rule is hard.
- **C11** a tool call wedged at the harness level (MCP/LSP/`gh` with no deadline) — `last_tool` set,
  never clears, no exit code.
- **C12** `flock` starvation on the safe itself (a dead agent never released `.write-lock`, or
  rebase-retry exhausted) — looks frozen; cause is the plumbing.

### D — Dead (process or machine gone)
- **D1** process killed (Ctrl-C / closed terminal) · **D2** machine slept / lid closed (tell-tale:
  *every* peasant's beats go stale at the same timestamp) · **D3** OOM/crash · **D4** Auto-mode
  background task ended (the Threadmill sees it via `TaskOutput`/task list — no beat needed) ·
  **D5** dead while holding a lock (`safe-protocol.md` → 4b) · **D6** worktree/branch destroyed under it.

**Compact view:** A = self-terminating + announced (`quiet_until`); B = blocked on a named live ref;
C = no `quiet_until`, no advancing `phase/step`, no new commit — regardless of whether the beats
tick; D = beats dead **and the commit clock dead with them** (or task handle dead in Auto).

**The inverse failure — a live member misread as D.** Beats stale while the branch keeps committing
is not a catalogue entry at all: it is an under-beating in-session member (clock 1's dispatch-mode
rule). It is excluded at **R4**, by requiring both clocks to agree — never by inventing a cause for
it, and never by acting on the beat clock alone.

---

## The Threadmill's monitor — event-driven first, the table on EVERY wakeup

While the run has live peasants, monitoring is the Threadmill's **default activity** — not something it
does "when it wakes up anyway." Two wake sources, in this order of preference:

**1. Event-driven (FIRST choice): a file watcher over `local_beats_dir`.** Arm the harness
file-watch facility (e.g. `Monitor`) on the beats directory. Wake conditions: any appended beat
with `attention != null` (a peasant raising its hand — including `THREADMILL-STALE`, or the legacy
`TRAKTOR-STALE` from a pre-rebrand peasant), beat staleness
(an agent past its expected cadence band), a new `human-escalations/` entry, an inbox change. The
Threadmill is awake **≤60s after the triggering change**, at zero polling cost.

**2. Time-based (FALLBACK): periodic wakeups ≈ 60s** — only where the harness allows free timed
wakeups. **Named caveat: some harnesses reserve `ScheduleWakeup` for `/loop`**, making a 60-second
timer monitor impossible there — exactly why the watcher is first choice. The Phase-0 tooling
preflight establishes which mode this run gets; never discover it mid-run.

Every wakeup, whatever woke it:

1. **Append the Threadmill's own beat VIA `safe-beat.mjs`** — never a hand-rolled `echo >>`:

   ```
   node ~/.claude/skills/threadmill/bin/safe-beat.mjs threadmill "<step>"
   ```

   One command always feeds the beat line in `threadmill.jsonl` (Peasants judge Threadmill liveness
   from its age — staleness protocol below), and feeds `threadmill.metrics.jsonl` too on any wakeup
   whose environment carries an off-model fill figure — the same gate as a Peasant's beat (tier 1 of
   the fill contract above): the orchestrator reports its own fill exactly like a Peasant (§8.2),
   which is what feeds the dashboard's orchestrator fill meter. With no such figure nothing is
   appended, so at its own fold boundaries and threshold crossings the Threadmill passes real values
   the same way Peasants do — `panel-metrics.mjs --report --id threadmill --fill <0..1>` (tier 2 of
   the fill contract above) — or the meter stays honestly empty (decision 1404).
2. Refresh the record view per `safe-protocol.md` → Phase 0 step 4: `_safe` is already current on
   one machine, so `git fetch <remote> <base>` + fast-forward `_safe` **only when the record can
   arrive from somewhere else** (the `safe.push` mirror is ON, or another clone/machine) — at a
   **≥60s floor**, never tighter (cross-machine state only moves at fold cadence anyway). Never
   `reset --hard` `_safe`: with the mirror off its local commits ARE the record (*Where the safe
   lives*, same file).
3. Read every `agents/*.json` + every beat tail; run the decision tree below.
4. **Render the status table — every wakeup, no exceptions.** It is produced by
   `bin/safe-table.mjs`, not model work, so there is no cost argument for skipping it; the old
   "print on change + at least every ~5 passes" rule is dead. The user must never wonder whether
   the picture is current.

Only a more urgent supervisory task in flight (an active deadlock break, a lock takeover, a wave
launch, answering the user, relaying an escalation) defers a pass — finish it and resume; never sit
idle with neither watcher nor fallback armed. `run.json`'s `threadmill.last_monitor_pass` is folded at
material transitions + the safety-fold cadence, NOT per wakeup — minute-grade Threadmill liveness
lives in `threadmill.jsonl`.

### Status table v2 (rendered by `bin/safe-table.mjs`)

Run header line first:

```
run <run_id> · wave 2/3 · mode auto · pass <utc> · safe @ <sha>
```

Then one row per peasant + an indented step line under it:

```
| dot | id | task (≤32)       | pr/ms | status     | help | eta ms/step | beat | commit | wt   | diff | exit | attn | blocked_on             |
|-----|----|------------------|-------|------------|------|-------------|------|--------|------|------|------|------|------------------------|
| 🟢  | m3 | event-subscript… | #41/2 | working    |      | 16:00/15:10 | 0:25 | 1m     | 312M | 41   | 0    | —    | —                      |
|     |    |   step: failing test for event subscription (since 14:02Z) · subagents: 2/3 done, slowest s2                                |
| 🟢  | m4 | status-table-v2  | —/1   | blocked ⏳ | [!]  | 15:30/—     | 0:55 | 14m    | 298M | 0    | 0    | —    | thread → m3            |
| 🔴  | m5 | safe-tools       | #43/3 | working    |      | 16:30/—     | 12m  | 18m    | 301M | 116  | 1    | —    | dead → /threadmill-resume |
```

Column sources — everything is derivable by `safe-table.mjs` from the beat files + git + the git
tier; no model work to render:

| column | source |
|---|---|
| `dot` | decision-tree verdict class (derivation below) |
| `id` | `agents/<id>.json` |
| `task` | milestone title, truncated ≤32 chars |
| `pr/ms` | `resume.pr.number` / current milestone. PR fallback: `gh pr list --head <branch>` → shown as `#42?` + nudge the peasant to publish `resume.pr`; the fallback runs at most every ~5 renders and is cached |
| `status` | the git-tier `status` field |
| `help` | `[!]` when `status ∈ {waiting_for_human, broadcasting_help}` OR `blocked_on != null` OR an open escalation names the agent |
| `eta ms/step` | `resume.milestone_eta` / `beacon.expected_done_by` |
| `beat` | beat-tail age (`<id>.jsonl` last line ts / mtime); cross-machine rows show `—` — judge by `commit`. **Never read this column alone:** an in-session member under-beats by construction (clock 1's dispatch-mode rule), so a stale `beat` next to a fresh `commit` means under-beating, not death |
| `commit` | age of `git log -1 <branch>` — the **second liveness input**, not decoration: no verdict may classify a member dead while this is fresh (R4) |
| `wt` | worktree size (`du -s`) — runaway growth flags build artifacts / loops |
| `diff` | uncommitted diff lines in the worktree — large `diff` + old `commit` = salvage risk |
| `exit` | `last_exit_code` from the beat tail |
| `attn` | the beat `attention` reason, or `—` |
| `blocked_on` | git-tier `blocked_on`; dead rows show `dead → /threadmill-resume` |

Reach lives in the **legend**, not a column — the run's mode/remote is global, identical on every
row. The step line carries `step: <step from the beat tail> (since <ts>)`; a parent in
`phase: subagents` appends its rollup one-liner there (section below).

**Alive-dot = decision-tree verdict class.** Display only — the R0–R10 tree below is the logic; the
dot never changes it:

- 🔴 RED — R0/R4/R9: presumed dead or confirmed hung. **R4 needs `beat` AND `commit` both stale**, so a stale beat over a fresh commit never paints RED — that row is the under-beating in-session member.
- 🟡 YELLOW — R3 or R8 tripped, ETA overshoot (`resume.milestone_eta`/`expected_done_by` in the
  past), or beat age in `(2×status_cadence, T_liveness]` — a display-only suspicion band; it does
  NOT move the death threshold. A beat past `T_liveness` whose branch committed **inside** that
  window is YELLOW at most (it lands on R5 or R8): suspicion and a nudge, never a death verdict.
- 🟢 GREEN — everything else. **Blocked-but-alive = GREEN + `[!]`**, never yellow: a healthy block
  is the system working, and `[!]` already routes the attention.
- ⚪ IDLE (`I`) — **never dispatched, so never dead.** Checked BEFORE the three bands above: a
  member at the seed `status: idle` with no launch evidence — no timestamp for it in `run.json`'s
  `waves.launched`, no clock at all (beat tail, heartbeat, branch commit), no beacon past the seed
  `booting` phase — has none of the three clocks by construction, so "all three stale" is vacuously
  true of it and would paint a death on a member that never ran. It is not live either: the panel's
  run summary counts GREEN and RED only, so an undispatched member neither makes a run look alive
  nor counts as dead, and `--dead` never lists it for takeover. Any one piece of launch evidence
  moves the row onto the three bands above — a LAUNCHED member silent on every clock is still RED
  (R4 unchanged).
- A row that trips a rule still gets the verdict appended (e.g. `← R3 nudged: npm test exited 1`).

The table is regenerated each time; it is NOT copied into the run handoff (`handoffs.md`).
`/threadmill-report` renders the identical table on demand from any session.

## The Threadmill's "peasant is silent" decision tree

Evaluated **in order, first match wins**, on every wakeup (watcher event or fallback pass). Inputs
per peasant `p`: `beat_age` (now − the last line's `ts` in `<local_beats_dir>/<p>.jsonl`, falling
back to the file's mtime; cross-machine substitute: branch-commit age + last fold), plus in Auto
the task handle (`TaskList`/`TaskOutput`); `beacon`/beat fields (`step`, `last_cmd`,
`last_exit_code`, `progress_counter`, `attention`); `last_commit_age` from `git log -1 <p.branch>`
— **a first-class liveness input in its own right, not merely a cross-machine substitute for the
beat**, and the one the tree must consult before any dead verdict;
`p.status`/`blocked_on`; and the global wait-for graph. Thresholds from `field.yml`
`multi_agent.timeouts`.

```
R0  (Auto) TaskOutput/task list shows p's task exited/errored
    -> D4 PRESUMED DEAD -> dead-peasant handler. STOP.

R1  beacon.quiet_until in the future
    -> A-class (A1-A5, A8). WAIT. STOP.

R2  p.status == waiting_for_human
    -> B3. Clock is on the USER. Ensure the escalation is visible (re-push if silent > T_block_window
       and the user hasn't acted). NEVER nudge or restart p. STOP.

R3  beacon.last_exit_code != 0 (and != null)  AND  last_commit_age > T_step_suspect
    AND beacon.step unchanged (last_step_started older than T_step_suspect)
    -> C1. NUDGE NOW with evidence: "Your last command `<last_cmd>` exited <code> at
       <last_step_started>. Did you handle that failure? If you're waiting on its result, it already
       returned non-zero." STOP.
    GUARD (adversarial review): R3 fires only when the non-zero is the LATEST stamp. safe-run.mjs
    nulls last_exit_code — it appends a fresh beat with last_exit_code=null at the start of every
    step — so a non-zero persists ONLY if the agent has not started a next command — exactly the C1
    condition. A stale non-zero from an already-handled earlier step cannot trip R3 because the next
    safe-run.mjs call nulled it.

R4  beat_age > T_liveness  AND  last_commit_age > T_liveness  AND  quiet_until not in future
    - many peasants' beats stale at the same timestamp -> D2 (machine slept). Escalate machine-level,
      do NOT restart individuals. STOP.
    - else -> PRESUMED DEAD (D1/D3/D6 + frozen-loop C3/C6/C7/C10/C11) -> dead-peasant handler. STOP.
    GUARD (the false-red gap): the commit conjunct is REQUIRED, not advisory. A Peasant dispatched as
    an in-session agent under-beats by construction (clock 1's dispatch-mode rule), so beat_age alone
    reports dead in the DANGEROUS direction: restarting a healthy member or reclaiming its lock
    mid-work. Field record — a member painted R off a 12-minute stale beat committed its milestone
    work 77 seconds later. A member whose beat is stale but whose branch committed inside T_liveness
    is NOT dead: fall through to R5 (fresh commit -> alive and working) or R8 (older commit, nothing
    moving -> soft nudge, which is also the correct answer to "and you are not beating"). Death still
    requires the clocks to agree, exactly as the lock-liveness probe requires (safe-protocol.md).
    Do NOT hand-check commit times outside the tree: the whole point of naming this input is that
    the orchestrator stops doing by hand what the clocks are for.

R5  last_commit_age < T_step_suspect  OR  progress_counter increased since last pass
    -> ALIVE AND WORKING (A3/A6, normal implementing). WAIT; remember counter/commit for next pass. STOP.

R6  p.status in {waiting_for_agent, blocked_on_lock} AND the referenced agent/lock-holder is alive:
    - run R6a DEADLOCK CHECK first.
    - no cycle -> B1/B2: block age < T_block_window -> WAIT; >= -> escalate the THREAD/LOCK (ping the
      counterparty / re-broadcast / file escalation), never restart p. STOP.
  R6a build the wait-for graph (edge p->q when p.blocked_on references a thread addressed_to q OPEN, or
      a lock whose holder is q); DFS for a cycle. Cycle -> C9 -> auto-break (safe-protocol.md). STOP.

R7  p blocked but the referenced agent/holder is PRESUMED DEAD:
    - lock held by a dead holder -> lock-reclaim path (safe-protocol.md 4b); do NOT wait for the TTL.
    - else re-target p's thread to a live agent or the user; file human-escalation. STOP.

R8  last_exit_code 0/null  AND  step unchanged  AND  last_commit_age in (T_step_suspect, T_step_hung)
    AND progress_counter not advancing
    -> C2/C5/C7 SUSPECT. Soft NUDGE: "status? your beacon says '<step>' since <last_step_started>,
       exit clean, no commit since. Still moving or stuck?" Record the nudge + timestamp. STOP.

R9  p was nudged a pass ago AND nothing changed (same step/counter/commit) after T_nudge_grace,
    OR step frozen > T_step_hung with no quiet and no progress
    -> C-class CONFIRMED HUNG. Treat like presumed-dead for action: Auto -> TaskStop + restart once;
       Manual -> escalate with the /threadmill-resume paste-block (dead-peasant handler, step 6). STOP.

R10 none matched -> ordinary short-lived state. WAIT to next pass.
```

**Coverage:** A1-A5,A8→R1; A3,A6→R5; A7→R5 via rollup. B1,B2→R6; B3→R2; B4→wave scheduling (not this
tree); B5→R6/R6a. C1→R3; C2,C5,C7→R8→R9; C3,C6,C10,C11(frozen loop)→R4; C4→caught earlier as a
safe-run timeout (non-zero)→R3, backstop R4; C8→rollup + surfaces as R8/R9 on the parent; C9→R6a;
C12→frozen loop→R4 (lock-reclaim in R7 clears the root). D1,D3,D6→R4; D2→R4 same-timestamp branch;
D4→R0; D5→R7. Every catalogue entry has a leaf. The D-class leaves survive R4's second conjunct unchanged —
a killed process, an OOM and a destroyed worktree all stop *committing* too, and D2's
same-timestamp branch now reads "every beat AND every commit clock froze together."


**Dead-peasant handler — diagnose first, never wipe:**

1. **Diagnose FIRST** from the dead peasant's beat tail
   (`tail -20 <local_beats_dir>/<id>.jsonl` — what was it doing, what was the last exit code, was
   `attention` set?) plus, in Auto, `TaskOutput` of the dead handle. Know the probable cause before
   acting; it goes into the successor's brief. **Re-confirm the commit clock in the same breath** —
   `git log -1 <branch>`: a commit inside `T_liveness` means you are looking at an under-beating
   in-session member, not a corpse. Close the handler, nudge instead, and fix the brief.
2. Auto: **`TaskStop` the old handle BEFORE any re-dispatch** — even one that looks exited. A
   half-dead session resuming next to its replacement is the zombie-peasant race; the epoch fence
   refuses the zombie's folds, but don't rely on the fence to clean up after sloppy dispatch.
3. Build the successor **exclusively from commit state**: the branch's `git log`, the agent file
   (incl. its `resume` block), its `checklist.md` section. Never blind-relaunch the original brief
   as if nothing happened.
4. **Never wipe or recreate a worktree.** Work lives in commits AND the uncommitted diff; the
   successor's Phase-0 dirty-worktree step salvages it (WIP-commit or stash — never discard).
5. Re-dispatch once into the same worktree/branch (restart-once rule); it re-runs the merged
   Phase-0 boot ritual and continues. Dies/hangs again → `PushNotification` +
   `human-escalations/` — no restart loops.
6. Manual: the Threadmill can't resurrect a user-owned process → escalate with the paste-block:
   `cd <worktree> && claude`, then "type: `/threadmill-resume`". Symmetric on purpose — the same
   command revives either side.

Nudge semantics per mode are in `launch-modes.md`; the full revival runbook is `/threadmill-resume`.

**The other direction — Threadmill staleness (both sides self-heal):** every peasant beat checks
`threadmill.jsonl` age. Older than `T_threadmill_dead` (default 15m, a `field.yml multi_agent.timeouts`
knob) → the peasant appends a beat with `attention: "THREADMILL-STALE"`, fires `PushNotification`, and
files a `human-escalations/` entry — a stale Threadmill must be visible without anyone being asked.
Cross-machine peasants judge by `run.json`'s `threadmill.last_monitor_pass` instead. The returning (or
successor — `/threadmill-resume`, CAS takeover) Threadmill clears the flag and logs the cause in its
first wakeup beat.

---

## Sub-peasant aggregation (catalogue C8)

A sub-peasant is a `Task`/subagent **inside** a peasant's session: not a safe member, no
`agents/<id>.json`. The parent peasant is the **sole** representative of everything under it.

**Sub-peasant → parent (in-session, structured):** each gets a slot id (`s1`, `s2`…); the parent
instructs it (in its brief) to run commands through the same `safe-run.mjs` pattern writing to
`.agent-beacon.s<n>.json`, and to return a terminal line `result: ok|failed|blocked|need-parent`.
Because subagents return their result to the parent's context anyway, the parent always learns the
outcome; the per-slot beacon file is what gives the parent (and via rollup, the Threadmill) liveness
**mid-flight**.

**Parent aggregation → one safe state.** While `phase: subagents`, the parent populates
`beacon.subagents` and folds the worst-case child into its own beacon:

```json
"subagents": {
  "count": 3, "running": 2, "done": 1,
  "worst": { "slot": "s2", "phase": "testing", "step": "running integration suite",
             "last_exit_code": null, "last_step_started": "2026-06-05T14:30:00Z", "progress_counter": 12 },
  "rollup_progress": 31, "updated": "2026-06-05T14:33:00Z"
}
```

Rules (so the decision tree works unchanged on the parent): parent `progress_counter` = own +
`rollup_progress` (a stalled fan-out stops advancing it → R8/R9 fires on the parent); parent
`expected_done_by` = max over children; parent `quiet_until` only if **all** running children are in
announced A-class long ops; parent `step` = `"subagents: <done>/<count> done, slowest s2 — <child step>"`.

**C8 (a child hangs the parent) — two layers:** (1) the parent does NOT block unboundedly on a child —
it sets a per-subagent deadline and keeps appending its own beats + refreshing the rollup between
checks; a child showing a frozen non-zero exit or a frozen `progress_counter` past `T_step_hung` → the
parent applies a mini decision tree to it (nudge in-context, or abandon with partial results, recording
`worst.result: failed`). (2) Backstop: if the parent IS fully wedged by a child (its loop blocked in a
subagent call that never returns), the parent's beats freeze (clock-1 rule) → the Threadmill catches
it via R4, and the last committed `subagents.worst` tells the successor's brief what to warn about.

---

## Broadcast-save — the Peasant receive contract (full wire: `references/safe-protocol.md` → Broadcast-save)

When the **Threadmill goes down** it fans a save signal to every live Peasant so a restart re-enters
the whole fleet cheaply, not just the orchestrator (the orchestrator side — enumerate → fan →
bounded-block wait → no-ack fallback — is in SKILL.md → "Going down" and `safe-protocol.md`). This is
the **Peasant's half**: how you receive it, act, and ack.

A Peasant that finds a broadcast-save signal — a `save` thread `addressed_to` it, **or** an
`inbox-<id>.md` line carrying the `/threadmill-scr` command (whichever it sees first — the fast lane is
picked up at every beat ≤60s; the git thread is the durable mirror that survives a mid-broadcast
restart) — acts at its next **clean step boundary**:

1. **Run `/threadmill-scr`** (the `threadmill-save` save→`/clear`→resume move): write a resume-ready handoff
   to the safe in exactly the shape `/threadmill-resume` consumes, then `/clear`, then resume from
   `next_step`. Finishing the current atomic step first is fine — save at a clean boundary, not mid-edit.
2. **Ack both lanes** so the orchestrator's bounded-block wait (~60-90s, decision 0401) sees you saved:
   - **Fast lane:** ack the consumed inbox line with `safe-beat.mjs <id> "<step>" --ack <hash>` (records
     `ack: <hash>` in your `<id>.jsonl`) — the fast same-machine signal.
   - **Durable thread:** `safe-write.mjs --reply <save-thread> --message "saved — handoff written"
     --resolve` — the thread `resolved` is the durable ack a cross-machine / restarted observer reads.

Acking **before** `/clear` is correct: the ack is a beat/thread write, not part of the context you're
shedding. If you never ack within the window, the orchestrator records you in the broadcast record's
`unacked` set and escalates (decision 0404); on the next `/threadmill-resume` it **re-issues** the save
to you — so a missed window is best-effort-recovered, never silent loss.
