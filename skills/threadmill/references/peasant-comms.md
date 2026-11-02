# Peasant comms — the status clocks, the hang catalogue, the silent-peasant decision trees

How a Peasant (and its sub-peasants) makes its state legible from the outside, and how the Threadmill
tells a Peasant that is **legitimately taking a long time** from one that is **actually stuck**. The
canonical case to defeat: *a Peasant waiting for the result of a command that already failed, which
it didn't notice, so it waits forever.*

The data shapes (the beat line in `<local_beats_dir>/<id>.jsonl`, `beacon` inside `agents/<id>.json`,
the lock fields) are in `field-yml-schema.md` — never duplicated here. This file is the behavior.
Vendor-specific behaviours carry a `[cap:<name>]` tag; the capability matrix and each capability's
degraded mode are in `agent-runtime-adapters.md`. Bin paths read `$THREADMILL_SKILL_ROOT/bin/…`
(the installed skill's root, resolved once per session — never the project repo).

---

## Which machinery watches a Peasant — native-first, beats for the rest

**Durable record = Threadmill; in-session mechanics = the harness.** Which liveness and steering
machinery the Threadmill runs depends on who owns the Peasant's process and what the harness offers.

| Regime | When | Liveness | Steering | Stop |
|---|---|---|---|---|
| **Native-first** | Auto mode, the Peasant is an in-session background agent, and the harness has `[cap:background]` + `[cap:notify]` + `[cap:message]` + `[cap:task_control]` | the harness's completion / failure notifications for the task, plus the branch's commits and safe folds | the harness's messaging into the running agent (`SendMessage` on Claude Code) | task control (`TaskStop` on Claude Code) |
| **Beat-driven** | Manual mode (every Peasant is its own session), **or** Auto on a harness missing any of those four capabilities | the beat tier + commit clock + folds, judged by the full R-tree below | safe threads + the local `inbox-<id>.md` fast lane | Auto: task control where present; Manual: the user restarts the window |

Rules that hold in both regimes:

- **In native-first, the harness signals replace the inbox fast lane and the nudge rows** for
  in-session Peasants. Do not poll `inbox-<id>.md` for them and do not run R3/R8/R9 against them;
  message them and read their notifications instead.
- **Beats stay** — for Manual-mode sessions, and for the **cross-session view**: the panel,
  `/threadmill-report` from another terminal, and `/threadmill-resume` after the orchestrating
  session itself died and its notifications died with it.
- **A stale beat on an in-session agent is never acted on alone.** An in-session agent under-beats by
  construction (clock 1's dispatch-mode rule). Before any action on it you need a harness signal
  (the task ended or failed) or a stale commit clock **and** a stale fold — never the beat by itself.
- **Durable state never moves to the harness.** Folds, the `resume` block, threads, escalations and
  the handoff are written exactly as before: notifications do not survive a crash, the safe does.

---

## The three status clocks

(Not to be confused with lock **death evidence**, `safe-protocol.md` → 4b.)

### 1. Liveness ("am I alive") — the beat tier, ≤60s at step boundaries

At **every step boundary**, targeting ≤60s between beats (`status_cadence` in `field.yml`), the
agent's **own work loop** appends one JSON line to `<local_beats_dir>/<id>.jsonl` (default
`/tmp/claude/safe/<repo-slug>/` — the `local_beats_dir` knob in `field.yml multi_agent`): as a side
effect of `safe-run.mjs` for every wrapped command, or explicitly via `safe-beat.mjs <id> "<step>"`
for a boundary that runs no command. The beat file's tail timestamp (and mtime) is the heartbeat.
Never interrupt a running tool call just to beat — a single call that legitimately runs long is what
`quiet_until`/`expected_done_by` are for.

**Hard rule (closes catalogue C10):** the beat is emitted by the agent's loop at step boundaries,
**never by a detached `while true; do …; sleep 60; done`.** A detached toucher keeps the file fresh
while the loop is wedged, hiding every C-class hang.

**Dispatch-mode rule — a Peasant dispatched as an in-session agent has NO implicit pulse; it beats
EXPLICITLY.** Its steps are mostly reads, reasoning and edits that wrap no command, so `safe-run.mjs`
alone leaves long working stretches with no beat at all
(`backlog/20260910-0030-beat-clock-reads-healthy-subagent-peasants-as-dead.md`). The mandate sits
on the member, in its brief (`launch-modes.md` → "Dispatch bookkeeping" (c)), and it is the same call
in either mode:

```
node $THREADMILL_SKILL_ROOT/bin/safe-beat.mjs <id> "<what you just did>"
```

This does not replace `safe-run.mjs` — wrapping commands keeps `last_exit_code` honest (clock 2).

**Death needs two clocks.** No beat for `T_liveness` (default 10 min) not covered by `quiet_until` ⇒
presumed not-alive **only when the commit clock agrees**: `git log -1 <p.branch>` moving inside the
same window is a member proving itself alive by doing the work. A stale beat over a fresh commit is an
**under-beating** member — nudge-shaped, never restart-shaped (R4's commit conjunct below; the same
doctrine as lock death evidence in `safe-protocol.md` → "Detect — who, and what proves death (not
slowness)"). The beat cadence is for **live legibility**; the death threshold stays at `T_liveness` —
don't tighten one because you tightened the other. The beat tier is **same-machine and ephemeral by
design**; cross-machine liveness exists only with the `safe.push` mirror ON (`safe-protocol.md` →
*Where the safe lives*) and is judged from branch commits + folds.

Two side duties ride every beat in the **beat-driven** regime: glance at your local inbox
`inbox-<id>.md` in `local_beats_dir` and ack what you act on (messaging section of
`safe-protocol.md`), and check `threadmill.jsonl` age (Threadmill staleness, below). A native-first
in-session Peasant receives messages from the harness instead and skips the inbox glance.

**Context fill — the operator's view first.** How full a session's context window is shows in the
harness's own statusline and context warnings; that is where the operator looks, and Threadmill does
not re-measure it. Two optional tiers feed the panel's per-Peasant fill chart and its 75%/95% save
baton:

1. **Automatic env tier — inert unless the harness exposes a figure, and none currently does.** A
   beat whose environment carries `CONTEXT_FILL`, or the `CONTEXT_TOKENS_USED` + `CONTEXT_WINDOW`
   pair, fires a non-fatal `panel-metrics.mjs --report` and appends one point to
   `<local_beats_dir>/<id>.metrics.jsonl`. No harness exports such a variable into a tool call's
   environment today, so in practice this tier appends nothing. A beat with no signal appends
   nothing: an unknown fill is the absence of a point, not a zero. Never estimate from transcript
   size (it over-states the live window) and never burn model tokens self-estimating.
2. **Explicit `--fill` report — optional, `[cap:context_fill_signal]`.** When the harness hands the
   agent a real figure (a context warning naming a percentage, a known window estimate), pass it at
   fold boundaries and on crossing ~75% / ~95%:

   ```
   node $THREADMILL_SKILL_ROOT/bin/panel-metrics.mjs --report --id <id> --fill <0..1>
   ```

   (or `--tokens-used <n> --tokens-remaining <n>`). The thresholds are inert until a real value
   arrives, so this is the only thing that makes the panel's baton live.

Past ~75% (and especially ~95%), whatever told you so, the disciplined move is **`/threadmill-scr`**
(the `threadmill-save` skill): save a resume-ready handoff → the operator types `/clear` → resume.

### 2. Progress beacon ("what am I doing right now") — the deciding clock

A structured `beacon` object inside `agents/<id>.json` (schema + enum in `field-yml-schema.md`).
Updated **locally every step** — the gitignored `.agent-beacon.local.json` mirror, refreshed by
`safe-run.mjs`/`safe-beat.mjs` alongside each beat — but **folded to the git safe
(`node $THREADMILL_SKILL_ROOT/bin/safe-write.mjs --beacon`) only at material transitions plus a slow
safety fold**:

- **Material transitions — fold immediately:** status change, milestone done, blocked/unblocked,
  PR opened/merged, lock ops, a `resume`-block change (`resume.pr`, `resume.milestone_eta`,
  `next_step`), entering/leaving a build, a non-zero exit, opening/closing a thread.
- **Safety fold — every ≥10 min** (`safety_fold: 10m` in `field.yml`) while working.

**There is NO minute-cadence git fold.** Minute-grade legibility = beat tier; durable state = git
tier. Never emulate the minute cadence with record-branch commits (git or API).

Each fold is also your git-thread triage cadence: glance at threads `addressed_to` you and open
broadcasts (plus a slow scan at least every ~5 min). The committed beacon may lag local reality by up
to `safety_fold`; the Threadmill combines it with the beat tail and `last_commit` rather than trusting
any one signal.

The fields and what each is *for*:
- **`phase`** — coarse lifecycle; whether commits/quiet are normal now.
- **`step`** — the human-legible "what I'm literally doing".
- **`last_tool`** / **`last_cmd`** — makes a hang legible ("waiting on `npm test` which exited 1").
- **`last_exit_code`** — the crux. Integer exit status of the last shell command; `null` while in-flight.
- **`last_step_started`** — when the current `step` began; "how long frozen" is measured from here.
- **`expected_done_by`** — honest ETA for this step; overshoot makes the Peasant *suspect*, not dead.
- **`quiet_until`** — suppresses dead-peasant alarms until its time; set before any A-class long op.
- **`progress_counter`** — monotonic, bumped on every forward step; catches livelock (C5): beats
  fresh + counter not advancing.
- **`subagents`** — sub-peasant rollup (section below).

#### `safe-run.mjs` — keeping `last_exit_code` honest (defeats the canonical case)

The Peasant never runs a bare foreground command and then "reasons about whether it worked." It runs
every shell command through a portable Node wrapper (macOS + Linux + Windows; no `jq`, no `timeout`,
no bash) that records the exit code **as a side effect of the shell**. The agent id comes from the
`AGENT_ID` environment variable; the step label is everything before `--`:

```
AGENT_ID=<id> node $THREADMILL_SKILL_ROOT/bin/safe-run.mjs "<step>" -- <cmd>
```

Each call: (1) appends a beat line (`step`/`last_cmd` set, `last_exit_code: null`) and refreshes the
local beacon mirror; (2) spawns the command with **stdin set to `ignore`** and a **wall-clock timer**
(`BEACON_CMD_TIMEOUT`, default 900s) that kills it (SIGTERM→SIGKILL); (3) on close, appends the
completion beat with the **real exit code** (124 on timeout) and bumps `progress_counter`.

What this buys, mapped to the catalogue:
1. **stdin `ignore`** turns C3 (an interactive prompt) into an immediate failure, not a forever-wait.
2. **The wall-clock timer** bounds C4 (`tail -f`/dev-server/REPL in foreground) and self-inflicted
   C11. Legitimate long ops (A1–A4) raise `BEACON_CMD_TIMEOUT` and set `quiet_until` first.
3. **The exit code is stamped by the wrapper, not the model** — the canonical C1 is defeated.

The rule a Peasant follows: *run every shell command through
`AGENT_ID=<id> node $THREADMILL_SKILL_ROOT/bin/safe-run.mjs "<step>" -- <cmd>`. Never run a
long-running or interactive command in the foreground; for a server/watcher use a background task.
Before any op you expect to exceed ~3 min, set `quiet_until` + `expected_done_by` and raise
`BEACON_CMD_TIMEOUT`.* Fold the local mirror on every material transition and at least every
`safety_fold`.

**`$TMPDIR` is not one path.** A file written under `$TMPDIR` in a sandboxed Bash call is not
necessarily the file a sandbox-disabled call reads, and the miss comes back as an empty file, not an
error — wherever the two modes must meet, pin an ABSOLUTE path (`confer-protocol.md` → the
`--check-schema` guard).

### 3. Attention ("I need the user") — instant, event-driven

The instant a Peasant enters `waiting_for_human` (or self-diagnoses an unrecoverable error), in one
motion: set safe `status` + file a `human-escalations/` entry if no agent can help + raise it. A
Manual-mode Peasant raises it itself (`PushNotification` `[cap:push]`, plus the `⏸` tab title). An
in-session Peasant's push or message surfaces in the Threadmill's session, not on the phone, so the
Threadmill re-emits it to the user. Never waits for a clock.

---

## Exhaustive catalogue — why a Peasant or sub-peasant stops making progress

The spec for what the beacon must be able to express: **if a cause can't be distinguished from
outside, the beacon is missing a field.** Four categories; each maps to a decision-tree leaf.

### A — Working legitimately (DO NOT nudge)
- **A1** long build/compile · **A2** long dependency install / toolchain fetch · **A3** long generative
  step · **A4** long local test suite · **A5** waiting on CI (already pushed) · **A6** large read /
  search / refactor · **A7** sub-peasant fan-out in progress · **A8** deliberate backoff / timed
  wakeup gap (`[cap:timed_wakeup]`).
  Tell-tale: `quiet_until`/`expected_done_by` in the future; `progress_counter` advances between windows.

### B — Blocked but NOT hung (escalate on a *window*, never restart)
- **B1** waiting on a thread reply from a live agent (`waiting_for_agent`) · **B2** waiting on a lock
  held by a live agent (`blocked_on_lock`) · **B3** waiting on a human (`waiting_for_human`) · **B4**
  waiting on an upstream milestone not yet `done` (wave dep) · **B5** transitive blockage — becomes
  C-class only if the chain closes into a cycle (deadlock, `safe-protocol.md`).

### C — Truly hung (the model/loop is stuck)
- **C1** waiting on the result of a command that **already failed** and wasn't noticed
  (`last_exit_code != 0`, `step` frozen, no commit). **This is why `last_exit_code` exists.**
- **C2** command succeeded but the model "thinks" forever about unexpected/empty output.
- **C3** waiting on interactive input that will never come — `safe-run.mjs`'s stdin-`ignore` fails it.
- **C4** a command that never terminates by design — bounded by the `safe-run.mjs` timer.
- **C5** retry-loop / livelock — beats fresh, `last_tool` cycling, **`progress_counter` not advancing**.
- **C6** context exhaustion / compaction stall.
- **C7** analysis-paralysis (no tool calls, no commits, no step boundary reached).
- **C8** a sub-peasant hung and silently hung the parent — visible only via the subagent rollup.
- **C9** deadlock between Peasants — only the Threadmill's global wait-for graph reveals the cycle.
- **C10** beats fresh but loop dead — only possible with a detached toucher, **forbidden by clock 1**.
- **C11** a tool call wedged at the harness level (MCP/LSP/`gh` with no deadline).
- **C12** `flock` starvation on the safe itself (a dead agent never released `.write-lock`).

### D — Dead (process or machine gone)
- **D1** process killed · **D2** machine slept (every Peasant's beats go stale at the same timestamp)
  · **D3** OOM/crash · **D4** an in-session background task ended (the harness reports it,
  `[cap:notify]` / `[cap:task_control]` — no beat needed) · **D5** dead while holding a lock
  (`safe-protocol.md` → 4b) · **D6** worktree/branch destroyed under it.

**Compact view:** A = self-terminating + announced; B = blocked on a named live ref; C = no
`quiet_until`, no advancing step, no new commit — whether or not the beats tick; D = the task handle
dead (in-session), or beats dead **and the commit clock dead with them**.

**The inverse failure — a live member misread as D.** Beats stale while the branch keeps committing is
an under-beating in-session member, not a catalogue entry. It is excluded by requiring both clocks to
agree (native-first rule above; R4 below) — never by acting on the beat clock alone.

---

## The Threadmill's monitor — event-driven first, the table on EVERY wakeup

While the run has live Peasants, monitoring is the Threadmill's **default activity**. Wake sources,
in order of preference:

1. **Harness notifications (native-first).** With `[cap:notify]`, an in-session Peasant's completion
   or failure wakes the Threadmill at zero polling cost, and a Peasant's message arrives the same way.
2. **A file watcher over `local_beats_dir`** (`[cap:file_watch]`, e.g. `Monitor`). Wake conditions:
   a beat with `attention != null` (including `THREADMILL-STALE`), beat staleness past the cadence
   band, a new `human-escalations/` entry, an inbox change. This is the first choice for Manual-mode
   Peasants and for anything the harness does not notify.
3. **Timed wakeups ≈ 60s (fallback)** — only where the harness allows free timed wakeups
   (`[cap:timed_wakeup]`; some reserve them for `/loop`). The Phase-0 tooling preflight establishes
   which sources this run gets; never discover it mid-run.

Every wakeup, whatever woke it:

1. **Append the Threadmill's own beat VIA `safe-beat.mjs`** — never a hand-rolled `echo >>`:

   ```
   node $THREADMILL_SKILL_ROOT/bin/safe-beat.mjs threadmill "<step>"
   ```

   It feeds `threadmill.jsonl`, from whose age Peasants judge Threadmill liveness (below). The
   orchestrator reports its own context fill exactly like a Peasant (both tiers above).
2. Refresh the record view per `safe-protocol.md` → Phase 0 step 4: `_safe` is already current on one
   machine; `git fetch` + fast-forward `_safe` **only when the record can arrive from somewhere else**
   (the `safe.push` mirror is ON, or another clone/machine), at a **≥60s floor**. Never `reset --hard`
   `_safe`: with the mirror off its local commits ARE the record.
3. Read every `agents/*.json` + every beat tail; run the decision tree for each Peasant's regime.
4. **Render the status table — every wakeup, no exceptions.** It is produced by `safe-table.mjs`, not
   model work, so there is no cost argument for skipping it.

Only a more urgent supervisory task in flight (a deadlock break, a lock takeover, a wave launch,
answering the user, relaying an escalation) defers a pass. `run.json`'s
`threadmill.last_monitor_pass` is folded at material transitions + the safety-fold cadence, NOT per
wakeup.

### Status table v2 (rendered by `safe-table.mjs`)

Run header line first:

```
run <run_id> · wave 2/3 · mode auto · pass <utc> · safe @ <sha>
```

Then one row per Peasant + an indented step line under it:

```
| dot | id | task (≤32)       | pr/ms | status     | help | eta ms/step | beat | commit | wt   | diff | exit | attn | blocked_on             |
|-----|----|------------------|-------|------------|------|-------------|------|--------|------|------|------|------|------------------------|
| 🟢  | m3 | event-subscript… | #41/2 | working    |      | 16:00/15:10 | 0:25 | 1m     | 312M | 41   | 0    | —    | —                      |
|     |    |   step: failing test for event subscription (since 14:02Z) · subagents: 2/3 done, slowest s2                                |
| 🟢  | m4 | status-table-v2  | —/1   | blocked ⏳ | [!]  | 15:30/—     | 0:55 | 14m    | 298M | 0    | 0    | —    | thread → m3            |
| 🔴  | m5 | safe-tools       | #43/3 | working    |      | 16:30/—     | 12m  | 18m    | 301M | 116  | 1    | —    | dead → /threadmill-resume |
```

Column sources — everything is derivable by `safe-table.mjs` from the beat files + git + the git tier:

| column | source |
|---|---|
| `dot` | decision-tree verdict class (derivation below) |
| `id` | `agents/<id>.json` |
| `task` | milestone title, truncated ≤32 chars |
| `pr/ms` | `resume.pr.number` / current milestone. PR fallback: `gh pr list --head <branch>` → shown as `#42?` + nudge the Peasant to publish `resume.pr`; the fallback runs at most every ~5 renders and is cached |
| `status` | the git-tier `status` field |
| `help` | `[!]` when `status ∈ {waiting_for_human, broadcasting_help}` OR `blocked_on != null` OR an open escalation names the agent |
| `eta ms/step` | `resume.milestone_eta` / `beacon.expected_done_by` |
| `beat` | beat-tail age; cross-machine rows show `—` — judge by `commit`. **Never read this column alone:** an in-session member under-beats by construction, so a stale `beat` next to a fresh `commit` means under-beating, not death |
| `commit` | age of `git log -1 <branch>` — the **second liveness input**: no verdict may classify a member dead while this is fresh (R4) |
| `wt` | worktree size (`du -s`) — runaway growth flags build artifacts / loops |
| `diff` | uncommitted diff lines in the worktree — large `diff` + old `commit` = salvage risk |
| `exit` | `last_exit_code` from the beat tail |
| `attn` | the beat `attention` reason, or `—` |
| `blocked_on` | git-tier `blocked_on`; dead rows show `dead → /threadmill-resume` |

Reach lives in the **legend**, not a column. The step line carries `step: <step> (since <ts>)`; a
parent in `phase: subagents` appends its rollup one-liner there.

**Alive-dot = decision-tree verdict class.** Display only — the trees below are the logic. The table
reads the durable record and the beat tier, never the harness, so it is the same picture from any
session; for a native-first in-session Peasant the harness's own task status outranks the dot.

- 🔴 RED — R0/R4/R9: presumed dead or confirmed hung. **R4 needs `beat` AND `commit` both stale**, so
  a stale beat over a fresh commit never paints RED.
- 🟡 YELLOW — R3 or R8 tripped, ETA overshoot, or beat age in `(2×status_cadence, T_liveness]` — a
  display-only suspicion band. A beat past `T_liveness` whose branch committed **inside** that window
  is YELLOW at most.
- 🟢 GREEN — everything else. **Blocked-but-alive = GREEN + `[!]`**, never yellow.
- ⚪ IDLE (`I`) — **never dispatched, so never dead.** Checked BEFORE the bands above: a member at
  the seed `status: idle` with no launch evidence (no `waves.launched` timestamp, no clock at all, no
  beacon past `booting`). It neither makes a run look alive nor counts as dead, and `--dead` never
  lists it. Any one piece of launch evidence moves the row onto the bands above.
- A row that trips a rule still gets the verdict appended (e.g. `← R3 nudged: npm test exited 1`).

The table is NOT copied into the run handoff. `/threadmill-report` renders the identical table on
demand from any session.

## The "Peasant is silent" decision tree — native-first (in-session Peasants)

For an in-session Peasant on a harness with `[cap:background]` + `[cap:notify]` + `[cap:message]` +
`[cap:task_control]`. Evaluated in order, first match wins, on every harness notification and every
monitor pass. Thresholds from `field.yml multi_agent.timeouts`. Every re-dispatch below carries the
model plan (the milestone's `model:`/`effort:` wins) — `launch-modes.md` → Dispatch bookkeeping.

```
N1  the harness reports p's task COMPLETED
    -> collect: read its final report, verify the commits on its branch and its `status: done`
       fold (launch-modes.md -> "Collecting a milestone"). Report but no commits/fold -> treat as
       N2 with the report as the diagnosis. STOP.

N2  the harness reports p's task FAILED / errored / killed
    -> D4. Dead-peasant handler (below): diagnose from the task output, the beat tail and
       `git log -1 <branch>`, then re-dispatch once into the same worktree. STOP.

N3  p asked for something (a message to the Threadmill, beat `attention`, `status:
    waiting_for_human`, an escalation naming p)
    -> answer it, or relay it to the user [cap:push]. NEVER nudge or restart p. STOP.

N4  p is blocked on another agent or a lock (`blocked_on`)
    -> exactly R6 / R6a / R7 below (deadlock check; lock reclaim if the holder's task ended). STOP.

N5  the task is running AND (a non-zero `last_exit_code` frozen > T_step_suspect, OR no commit, no
    fold and no `progress_counter` advance for > T_step_hung) AND quiet_until not in the future
    AND p has NOT yet been messaged for this evidence (no recorded message since its last commit,
    fold or counter advance)
    -> message p [cap:message] with the evidence verbatim ("your last command `<cmd>` exited <code>
       at <ts>; are you waiting on it?" / "no commit or fold since <ts>; still moving?"). A stale
       beat is NEVER evidence on its own here. Record the message + timestamp. STOP.
    (Once recorded, N5 no longer matches: inside T_nudge_grace nothing matches -> WAIT; after it,
    N6 decides. Any commit, fold or counter advance clears the record.)

N6  p was messaged at least T_nudge_grace ago and nothing changed since (no reply, no commit, no
    fold, same counter)
    -> stop the task [cap:task_control], then re-dispatch the resume brief once into the same
       worktree/branch (restart-once). Dies or hangs again -> escalate to the user. STOP.

otherwise -> WAIT for the next notification.
```

The catalogue maps here too: D4 → N2; A-class and C-class wait for N5's evidence; B → N3/N4; C9 →
R6a via N4. A crashed **orchestrating** session takes its notifications with it — the successor
(`/threadmill-resume`) judges every in-session Peasant from the durable record and the beat tier with
the beat-driven tree below until it has re-dispatched them under its own session.

## The "Peasant is silent" decision tree — beat-driven (Manual mode, cross-session, degraded Auto)

For Manual-mode Peasants, for the cross-session view (a resume, a report from another terminal), and
for Auto mode on a harness lacking any of the four native-first capabilities. This is the full R-tree
(`safe-table.mjs` derives its dot from it). Evaluated **in order, first match wins**. Inputs per
Peasant `p`: `beat_age` (now − the last line's `ts` in `<local_beats_dir>/<p>.jsonl`, falling back to
the file's mtime; cross-machine substitute: branch-commit age + last fold), plus in degraded Auto the
task handle (`[cap:task_control]`); `beacon`/beat fields (`step`, `last_cmd`, `last_exit_code`,
`progress_counter`, `attention`); `last_commit_age` from `git log -1 <p.branch>` — **a first-class
liveness input, consulted before any dead verdict**; `p.status`/`blocked_on`; and the global wait-for
graph. Thresholds from `field.yml multi_agent.timeouts`.

```
R0  (Auto, task control present) the task handle shows p's task exited/errored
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
    GUARD: R3 fires only when the non-zero is the LATEST stamp. safe-run.mjs appends a fresh beat with
    last_exit_code=null at the start of every step, so a non-zero persists ONLY if the agent has not
    started a next command — exactly the C1 condition.

R4  beat_age > T_liveness  AND  last_commit_age > T_liveness  AND  quiet_until not in future
    - many Peasants' beats stale at the same timestamp -> D2 (machine slept). Escalate machine-level,
      do NOT restart individuals. STOP.
    - else -> PRESUMED DEAD (D1/D3/D6 + frozen-loop C3/C6/C7/C10/C11) -> dead-peasant handler. STOP.
    GUARD: the commit conjunct is REQUIRED, not advisory. An in-session member under-beats by
    construction, so beat_age alone reports dead in the DANGEROUS direction (restarting a healthy
    member, reclaiming its lock mid-work). A stale beat over a commit inside T_liveness falls through
    to R5 (alive and working) or R8 (soft nudge). Do NOT hand-check commit times outside the tree.

R5  last_commit_age < T_step_suspect  OR  progress_counter increased since last pass
    -> ALIVE AND WORKING. WAIT; remember counter/commit for next pass. STOP.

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
    -> C-class CONFIRMED HUNG. Treat like presumed-dead: Auto -> stop the task [cap:task_control] +
       restart once; Manual -> escalate with the /threadmill-resume paste-block. STOP.

R10 none matched -> ordinary short-lived state. WAIT to next pass.
```

**Coverage:** A1-A5,A8→R1; A3,A6→R5; A7→R5 via rollup. B1,B2→R6; B3→R2; B4→wave scheduling;
B5→R6/R6a. C1→R3; C2,C5,C7→R8→R9; C3,C6,C10,C11→R4; C4→a safe-run timeout (non-zero)→R3, backstop
R4; C8→rollup, surfacing as R8/R9 on the parent; C9→R6a; C12→R4 (lock-reclaim in R7 clears the
root). D1,D3,D6→R4; D2→R4 same-timestamp branch; D4→R0; D5→R7. Every catalogue entry has a leaf.

**Dead-peasant handler — diagnose first, never wipe (both trees):**

1. **Diagnose FIRST** from the beat tail (`tail -20 <local_beats_dir>/<id>.jsonl`) plus, in Auto, the
   task's output. Know the probable cause before acting; it goes into the successor's brief.
   **Re-confirm the commit clock in the same breath** — a commit inside `T_liveness` means an
   under-beating member, not a corpse: close the handler and message or nudge instead.
2. Auto: **stop the old task BEFORE any re-dispatch** (`[cap:task_control]`) — even one that looks
   exited. A half-dead session next to its replacement is the zombie race; the epoch fence refuses
   the zombie's folds, but don't rely on it to clean up after sloppy dispatch.
3. Build the successor **exclusively from commit state**: the branch's `git log`, the agent file
   (incl. its `resume` block), its `checklist.md` section. Never blind-relaunch the original brief.
4. **Never wipe or recreate a worktree.** The successor's Phase-0 dirty-worktree step salvages the
   uncommitted diff (WIP-commit — never discard).
5. Re-dispatch once into the same worktree/branch (restart-once). Dies/hangs again → raise it to the
   user (`[cap:push]`) + `human-escalations/` — no restart loops.
6. Manual: the Threadmill can't resurrect a user-owned process → escalate with the paste-block
   `cd <worktree> && claude`, then "type: `/threadmill-resume`".

Nudge mechanics per mode are in `launch-modes.md`; the full revival runbook is `/threadmill-resume`.

**The other direction — Threadmill staleness (both sides self-heal):** every beat-driven Peasant beat
checks `threadmill.jsonl` age. Older than `T_threadmill_dead` (default 15m) → the Peasant appends a
beat with `attention: "THREADMILL-STALE"`, raises it (`[cap:push]`), and files a `human-escalations/`
entry. Cross-machine Peasants judge by `run.json`'s `threadmill.last_monitor_pass` instead. (An
in-session Peasant dies with its orchestrating session, so it has no staleness to report.) The
returning or successor Threadmill clears the flag and logs the cause in its first wakeup beat.

---

## Sub-peasant aggregation (catalogue C8)

A sub-peasant is a subagent **inside** a Peasant's session: not a safe member, no `agents/<id>.json`.
The parent Peasant is the **sole** representative of everything under it.

**Sub-peasant → parent (in-session, structured):** each gets a slot id (`s1`, `s2`…); the parent
instructs it (in its brief) to run commands through the same `safe-run.mjs` pattern writing to
`.agent-beacon.s<n>.json`, and to return a terminal line `result: ok|failed|blocked|need-parent`.
Where the harness notifies the parent of a child's completion (`[cap:notify]`), that notification is
the parent's first signal; the per-slot beacon file gives liveness **mid-flight**.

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

Rules (so the decision trees work unchanged on the parent): parent `progress_counter` = own +
`rollup_progress`; parent `expected_done_by` = max over children; parent `quiet_until` only if **all**
running children are in announced A-class long ops; parent `step` =
`"subagents: <done>/<count> done, slowest s2 — <child step>"`.

**C8 (a child hangs the parent) — two layers:** (1) the parent does NOT block unboundedly on a child —
it sets a per-subagent deadline and keeps beating + refreshing the rollup between checks; a child with
a frozen non-zero exit or a frozen `progress_counter` past `T_step_hung` gets a nudge in-context, or is
abandoned with partial results (`worst.result: failed`). (2) Backstop: if the parent IS fully wedged by
a child, its beats and commits freeze → the Threadmill catches it (N5/N6, or R4), and the last
committed `subagents.worst` tells the successor's brief what to warn about.

---

## Broadcast-save — the Peasant receive contract (full wire: `references/safe-protocol.md` → Broadcast-save)

When the **Threadmill goes down** it fans a save signal to every live Peasant so a restart re-enters
the whole fleet cheaply (the orchestrator side is in `safe-protocol.md`). This is the **Peasant's
half**.

A Peasant that receives a broadcast-save signal — a `save` thread `addressed_to` it, a harness
message carrying the `/threadmill-scr` command (native-first, `[cap:message]`), or, beat-driven, an
`inbox-<id>.md` line carrying it — acts at its next **clean step boundary**:

1. **Run `/threadmill-scr`**: write a resume-ready handoff to the safe in exactly the shape
   `/threadmill-resume` consumes, then the `/clear` step, then resume from `next_step`. Finish the
   current atomic step first — save at a clean boundary, not mid-edit.
2. **Ack** so the orchestrator's bounded-block wait (~60-90s) sees you saved:
   - **Live ack:** native-first — reply to the message (`[cap:message]`); beat-driven — ack the
     consumed inbox line with `safe-beat.mjs <id> "<step>" --ack <hash>` (records `ack: <hash>` in
     your `<id>.jsonl`).
   - **Durable thread (always):** `safe-write.mjs --reply <save-thread> --message "saved — handoff
     written" --resolve` — the thread `resolved` is the ack a cross-machine or restarted observer
     reads.

Acking **before** the `/clear` is correct: the ack is a message/beat/thread write, not part of the
context you're shedding. Never ack within the window and the orchestrator records you in the broadcast
record's `unacked` set and escalates; the next `/threadmill-resume` **re-issues** the save to you.
