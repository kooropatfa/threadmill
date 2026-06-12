# Peasant comms — the three clocks, the hang catalogue, the silent-peasant decision tree

This is the heart of section 4c: how a Peasant (and its sub-peasants) makes its state legible from the
outside, and how the Traktor tells a peasant that is **legitimately taking a long time** from one that
is **actually stuck and needs a nudge**. The canonical case to defeat: *a peasant waiting for the
result of a command that already failed, which it didn't notice, so it waits forever.*

The data shapes (`beacon` inside `agents/<id>.json`, the lock fields) are in `field-yml-schema.md`.
This file is the behavior: the clocks, the exhaustive catalogue, the decision tree, and sub-peasant
aggregation.

A note that drives several decisions: **`PushNotification` has no addressee — it surfaces in the
session that calls it.** Manual mode: a peasant is its own session with its own remote-control
endpoint, so its push reaches the user's phone directly. Auto mode: a peasant is a background `Agent`
task owned by the Traktor, so a peasant's push surfaces under the Traktor, not as an independent phone
alert. This asymmetry shapes the nudge semantics (`launch-modes.md`).

---

## The three clocks

### 1. Liveness ("am I alive") — every minute, at step boundaries

Every **~1 min** the agent's own work loop writes `echo "$(date -u +%FT%TZ)" > .agent-heartbeat`
(gitignored) in its worktree: touch it at **every step boundary** and after every wakeup, targeting
≤60s between touches (`status_cadence` in `field.yml`). Never interrupt a running tool call just to
touch — a single call that legitimately runs longer than a couple of minutes is what
`quiet_until`/`expected_done_by` are for.

**Hard rule (closes catalogue C10):** the heartbeat is emitted by the agent's loop at step boundaries,
**never by a detached `while true; do touch; sleep 180; done`.** A detached toucher would keep the file
fresh while the loop is wedged, hiding every C-class hang. The heartbeat must be a side effect of the
agent making a step, so "heartbeat frozen" reliably means "loop not advancing."

No beat for `T_liveness` (default 10 min) **not covered by `quiet_until`** ⇒ presumed not-alive.
The beat cadence (~1 min) is for **live legibility**; the death threshold stays at `T_liveness` so a
single long tool call doesn't false-alarm — don't tighten one because you tightened the other. This
catches D-class and the subset of C-class where the loop itself froze (C3, C6, C7, C10, C11). It
does NOT catch C1/C2/C5 where the loop still ticks — that's clock 2's job.

### 2. Progress beacon ("what am I doing right now") — the deciding clock

A structured `beacon` object inside `agents/<id>.json` (schema + enum in `field-yml-schema.md`).
Updated **locally every step**, and published to the Ledger on a **~60-second cadence**: at the next
step boundary once ≥`status_cadence` (default 60s) has passed since the last publish, fold it with
`node bin/ledger-write.mjs --beacon` — **plus immediately on every material transition** (entering/leaving
a build, finishing a sub-task, a non-zero exit, opening/closing a thread). The fold stamps
`last_heartbeat` + the whole beacon into `agents/<id>.json`, so the Ledger view of *what every peasant is
doing right now* is at most ~1 min stale — the run is legible live, not in 10-minute archaeology.
"Still on the same step, alive" is itself signal — publish it; skip a fold only inside an announced
long op (`quiet_until` in the future) when literally nothing changed. Beacon commits are tiny and
`ledger-write.mjs` rebase-retries, so the cadence does not flood the default branch. Each fold leaves
`_ledger` freshly reset — in the same pass, glance at threads `addressed_to` you and open broadcasts
(fleet-fixes especially): the fold cadence IS your ~1-min triage cadence, at zero extra network cost. The committed beacon
may still lag local reality by up to a minute; the Traktor combines it with the heartbeat and
`last_commit` rather than trusting any one signal.

The fields and what each is *for*:
- **`phase`** — coarse lifecycle; drives the Traktor's expectation of whether commits/quiet are normal now.
- **`step`** — the human-legible "what I'm literally doing"; what the Traktor surfaces in a state report.
- **`last_tool`** / **`last_cmd`** — the last tool and (for Bash) command string; makes a hang legible
  to a human reading the report ("waiting on `npm test` which exited 1").
- **`last_exit_code`** — the crux. Integer exit status of the last shell command; `null` while in-flight.
- **`last_step_started`** — when the current `step` began; the Traktor measures "how long frozen" against this.
- **`expected_done_by`** — honest ETA for this step; overshoot makes the peasant *suspect*, not dead.
- **`quiet_until`** — suppresses dead-peasant alarms until its time; set before any A-class long op.
- **`progress_counter`** — monotonic, bumped on every forward step; the single most reliable "real work
  is happening" signal and the clean way to catch livelock (C5): heartbeat fresh + counter not advancing.
- **`subagents`** — sub-peasant rollup (section below).

#### `bin/ledger-run.mjs` — keeping `last_exit_code` honest (defeats the canonical case)

The peasant must never run a bare foreground command and then "reason about whether it worked." It
runs every shell command through a wrapper that records the exit code and completion **as a side
effect of the shell**, so the beacon reflects reality even if the model misreads the output.

The real wrapper is **`bin/ledger-run.mjs`** — a portable Node script (macOS + Linux + Windows; no
`jq`, no `timeout`, no bash). Run it as `node bin/ledger-run.mjs "<step label>" -- <command...>`. What
it does on each call: (1) writes the local beacon mirror with `step`/`last_step_started`/`last_cmd` and
clears `last_exit_code`; refreshes the heartbeat; (2) spawns the command with **stdin set to `ignore`**
and a **wall-clock timer** (`BEACON_CMD_TIMEOUT`, default 900s) that `kill`s it (SIGTERM→SIGKILL); (3)
on close, stamps the **real exit code** (124 on timeout), bumps `progress_counter`, refreshes the
heartbeat — atomic temp-file + rename so a concurrent reader never sees a half-written beacon.

What this buys, mapped to the catalogue:
1. **stdin `ignore`** turns C3 (waiting on an interactive prompt forever) into an immediate EOF/failure
   instead of a forever-wait.
2. **the wall-clock timer** bounds C4 (`tail -f`/dev-server/REPL in foreground) and self-inflicted C11 —
   the command is killed at the cap (exit 124) instead of wedging the session. Legitimate long ops
   (A1–A4) raise `BEACON_CMD_TIMEOUT` and set `quiet_until` first.
3. **The exit code is stamped by the wrapper, not the model.** Even if the model concludes "still
   running," the beacon already says `last_exit_code: 1`. The Traktor reads truth → the canonical C1
   is defeated.
4. **Pure Node** — no external tool to be missing; it runs wherever Claude Code runs.

SKILL.md rule the peasant follows: *"Run every shell command through
`node bin/ledger-run.mjs "<what this step is>" -- <cmd>`. Never run a long-running or interactive command in
the foreground; for a server/watcher use a background task, never a bare foreground call. Before any
op you expect to exceed ~3 min, set `quiet_until` + `expected_done_by` and raise `BEACON_CMD_TIMEOUT`."*
Fold the local mirror into the Ledger (`node bin/ledger-write.mjs --beacon`) on the ~60s cadence and
immediately on any material transition (clock-2 rule above).

### 3. Attention ("I need the user") — instant, event-driven

The instant a peasant enters `waiting_for_human` (or self-diagnoses an unrecoverable error): in one
motion `PushNotification` + set Ledger `status` + (Manual) set the `⏸` tab title + file a
`human-escalations/` entry if no agent can help. Never waits for a clock. Mode caveat above: in Auto
mode the peasant's push reaches the Traktor, which re-emits to the user (its Monitor over the Ledger).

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
  is on the *user*) · **B4** waiting on an upstream milestone not yet `done` (wave dep; the Traktor's
  own scheduling, not a hang) · **B5** transitive blockage (the counterparty is itself blocked) — becomes
  C-class only if the chain closes into a cycle (bridge to deadlock, `ledger-protocol.md`).

### C — Truly hung (the model/loop is stuck; the user's core target)
- **C1** waiting on the result of a command that **already failed** and wasn't noticed (the canonical
  case — `last_exit_code != 0`, `step` frozen, no commit). **This is why `last_exit_code` exists.**
- **C2** command succeeded but the model "thinks" forever about unexpected/empty output (`last_exit_code
  == 0`, `step` frozen, no commit).
- **C3** waiting on interactive input that will never come (pager, `y/n`, password, `rebase -i`, ssh
  host-key) — `ledger-run.mjs`'s stdin-`ignore` turns this into an immediate fail.
- **C4** a command that never terminates by design (`tail -f`, dev server, `watch`, REPL in foreground)
  — bounded by `ledger-run.mjs timeout`.
- **C5** retry-loop / livelock (re-running a failing command expecting a different result) — heartbeat
  fresh, `last_tool` cycling, **`progress_counter` not advancing**, no `quiet_until`.
- **C6** context exhaustion / compaction stall.
- **C7** analysis-paralysis (no tool calls, no commits, no step boundary reached).
- **C8** a sub-peasant hung and silently hung the parent (user called this out) — the parent looks
  frozen; the cause is one level down, visible only via the subagent rollup.
- **C9** deadlock between peasants (`ledger-protocol.md` → 4a) — each looks like B1/B2 individually; only
  the Traktor's global wait-for graph reveals the cycle.
- **C10** heartbeat alive but loop dead — only possible if the heartbeat were detached; **forbidden by
  the clock-1 rule**, which is why that rule is hard.
- **C11** a tool call wedged at the harness level (MCP/LSP/`gh` with no deadline) — `last_tool` set,
  never clears, no exit code.
- **C12** `flock` starvation on the Ledger itself (a dead agent never released `.write-lock`, or
  rebase-retry exhausted) — looks frozen; cause is the plumbing.

### D — Dead (process or machine gone)
- **D1** process killed (Ctrl-C / closed terminal) · **D2** machine slept / lid closed (tell-tale:
  *every* peasant's heartbeat goes stale at the same timestamp) · **D3** OOM/crash · **D4** Auto-mode
  background task ended (the Traktor sees it via `TaskOutput`/task list — no heartbeat needed) ·
  **D5** dead while holding a lock (`ledger-protocol.md` → 4b) · **D6** worktree/branch destroyed under it.

**Compact view:** A = self-terminating + announced (`quiet_until`); B = blocked on a named live ref;
C = no `quiet_until`, no advancing `phase/step`, no new commit — regardless of whether the heartbeat
ticks; D = heartbeat dead (or task handle dead in Auto).

---

## The Traktor's monitor cadence (~60s) + the status table

While the run has live peasants, monitoring is the Traktor's **default activity, on a ~60-second
cadence** (`ScheduleWakeup` ≈ 60s, matching `status_cadence`) — not something it does "when it wakes
up anyway." Each pass: `git fetch <remote> <base>`, fast-forward `_ledger`, read every `agents/*.json`,
run the decision tree below, **then render the status table** to the user. Only a more urgent
supervisory task in flight (an active deadlock break, a lock takeover, a wave launch, answering the
user, relaying an escalation) defers a pass — finish it and resume the cadence; never let the gap
stretch past a few minutes, and never sit idle without the cadence armed.

### The status table (rendered every pass)

One row per peasant, straight from the freshly-fetched Ledger — the user must see at a glance what
everyone is doing *right now*:

```
| id | status     | phase        | step (≤60 chars)                      | beat | commit | exit | blocked_on   |
|----|------------|--------------|---------------------------------------|------|--------|------|--------------|
| m1 | done ✅    | done         | PR #42 merged                          | 0:40 | 12m    | 0    | —            |
| m3 | working    | implementing | failing test for event subscription    | 0:25 | 1m     | 0    | —            |
|    |            |              | └ subagents: 2/3 done, slowest s2      |      |        |      |              |
| m4 | blocked ⏳ | blocked      | needs event shape from m3              | 0:55 | 14m    | 0    | thread → m3  |
```

`beat` = age of the last published heartbeat/fold; `commit` = age of `git log -1 <branch>`; `exit` =
`last_exit_code`. A row that trips a decision-tree rule gets the verdict appended (e.g. `← R3 nudged:
npm test exited 1`). A parent in `phase: subagents` shows its rollup as an indented one-liner. Print
the table whenever anything changed since the last one, and at least every ~5 passes even when
unchanged — the user should never wonder whether the picture is current. (The table is regenerated
from the Ledger each time; it is NOT copied into the run handoff — `handoffs.md`.)

## The Traktor's "peasant is silent" decision tree

Evaluated **in order, first match wins**, on every ~60s monitor pass + any Monitor event. Inputs per
peasant `p`: `hb` (now − committed `last_heartbeat`, plus in Auto the task handle); `beacon` fields;
`last_commit_age` from `git log -1 <p.branch>`; `p.status`/`blocked_on`; and the global wait-for graph.
Thresholds from `field.yml` `multi_agent.timeouts`.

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
    GUARD (adversarial review): R3 fires only when the non-zero is the LATEST stamp. ledger-run.mjs sets
    last_exit_code=null at the start of every new step, so a non-zero persists ONLY if the agent has not
    started a next command — exactly the C1 condition. A stale non-zero from an already-handled earlier
    step cannot trip R3 because the next ledger-run.mjs call nulled it.

R4  hb > T_liveness  AND  quiet_until not in future
    - many peasants stale at the same timestamp -> D2 (machine slept). Escalate machine-level, do NOT
      restart individuals. STOP.
    - else -> PRESUMED DEAD (D1/D3/D6 + frozen-loop C3/C6/C7/C10/C11) -> dead-peasant handler. STOP.

R5  last_commit_age < T_step_suspect  OR  progress_counter increased since last pass
    -> ALIVE AND WORKING (A3/A6, normal implementing). WAIT; remember counter/commit for next pass. STOP.

R6  p.status in {waiting_for_agent, blocked_on_lock} AND the referenced agent/lock-holder is alive:
    - run R6a DEADLOCK CHECK first.
    - no cycle -> B1/B2: block age < T_block_window -> WAIT; >= -> escalate the THREAD/LOCK (ping the
      counterparty / re-broadcast / file escalation), never restart p. STOP.
  R6a build the wait-for graph (edge p->q when p.blocked_on references a thread addressed_to q OPEN, or
      a lock whose holder is q); DFS for a cycle. Cycle -> C9 -> auto-break (ledger-protocol.md). STOP.

R7  p blocked but the referenced agent/holder is PRESUMED DEAD:
    - lock held by a dead holder -> lock-reclaim path (ledger-protocol.md 4b); do NOT wait for the TTL.
    - else re-target p's thread to a live agent or the user; file human-escalation. STOP.

R8  last_exit_code 0/null  AND  step unchanged  AND  last_commit_age in (T_step_suspect, T_step_hung)
    AND progress_counter not advancing
    -> C2/C5/C7 SUSPECT. Soft NUDGE: "status? your beacon says '<step>' since <last_step_started>,
       exit clean, no commit since. Still moving or stuck?" Record the nudge + timestamp. STOP.

R9  p was nudged a pass ago AND nothing changed (same step/counter/commit) after T_nudge_grace,
    OR step frozen > T_step_hung with no quiet and no progress
    -> C-class CONFIRMED HUNG. Treat like presumed-dead for action: Auto -> TaskStop + restart once;
       Manual -> escalate "restart window <id>". STOP.

R10 none matched -> ordinary short-lived state. WAIT to next pass.
```

**Coverage:** A1-A5,A8→R1; A3,A6→R5; A7→R5 via rollup. B1,B2→R6; B3→R2; B4→wave scheduling (not this
tree); B5→R6/R6a. C1→R3; C2,C5,C7→R8→R9; C3,C6,C10,C11(frozen loop)→R4; C4→caught earlier as a
ledger-run timeout (non-zero)→R3, backstop R4; C8→rollup + surfaces as R8/R9 on the parent; C9→R6a;
C12→frozen loop→R4 (lock-reclaim in R7 clears the root). D1,D3,D6→R4; D2→R4 same-timestamp branch;
D4→R0; D5→R7. Every catalogue entry has a leaf.

**Dead-peasant handler:** Auto → `TaskStop` + re-dispatch the same brief in the same worktree/branch
(it re-runs the Phase-0 boot ritual and resumes from branch + Ledger — nothing lost, work lives in commits
and the Ledger); dies/hangs again → `PushNotification` + `human-escalations/`, no loop-restart. Manual →
the Traktor can't resurrect (user's process) → escalate "restart window <id>". Nudge semantics per mode
are in `launch-modes.md`.

---

## Sub-peasant aggregation (catalogue C8)

A sub-peasant is a `Task`/subagent **inside** a peasant's session: not a Ledger member, no
`agents/<id>.json`. The parent peasant is the **sole** representative of everything under it.

**Sub-peasant → parent (in-session, structured):** each gets a slot id (`s1`, `s2`…); the parent
instructs it (in its brief) to run commands through the same `ledger-run.mjs` pattern writing to
`.agent-beacon.s<n>.json`, and to return a terminal line `result: ok|failed|blocked|need-parent`.
Because subagents return their result to the parent's context anyway, the parent always learns the
outcome; the per-slot beacon file is what gives the parent (and via rollup, the Traktor) liveness
**mid-flight**.

**Parent aggregation → one Ledger state.** While `phase: subagents`, the parent populates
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
it sets a per-subagent deadline and keeps emitting its own heartbeat + refreshing the rollup between
checks; a child showing a frozen non-zero exit or a frozen `progress_counter` past `T_step_hung` → the
parent applies a mini decision tree to it (nudge in-context, or abandon with partial results, recording
`worst.result: failed`). (2) Backstop: if the parent IS fully wedged by a child (its loop blocked in a
subagent call that never returns), the parent's heartbeat freezes (clock-1 rule) → the Traktor catches
it via R4, and the last committed `subagents.worst` tells the restart brief what to warn about.
