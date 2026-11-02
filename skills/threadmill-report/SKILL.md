---
name: threadmill-report
description: Read-only status report for a Threadmill multi-agent run — renders the full Peasant status table from the safe, from any session with repo access, no live Threadmill needed. Triggers on "/threadmill-report", "/traktor-report", "/t-report", "show the peasants", "status table", "state of the orchestra", "how are the agents doing". Never writes to the safe; reviving fallen agents is the resume skill's job.
---

# /threadmill-report — read-only state of the orchestra

One-shot, read-only pass. Works from ANY session with repo access — the Threadmill may be dead, you
may be a fresh terminal, or a Peasant mid-milestone. **Zero safe writes:** never fold, never
commit, never touch `run.json`, locks, threads, or agent files. Fetch, render, print, stop.

## The pass

1. **Fetch first — but only when the record can arrive from somewhere else.** `git fetch <remote>
   <base>` (remote from `field.yml` / `SAFE_REMOTE`, default `origin`; base from `SAFE_BASE` →
   `run.json.base_branch`, **never guessed from the repo's default branch**) buys you something
   only with the `safe.push` mirror ON, or when you are reading another clone's / machine's record.
   With the mirror off — the default — nothing was ever pushed, so the local record already IS the
   freshest view and there is nothing to fetch. Where the record lives (dir · coordination branch ·
   base) is stated once, in the `threadmill` skill's
   `$THREADMILL_SKILL_ROOT/references/safe-protocol.md` → *Where the safe lives* — including its
   "Reading it — resolve a ref, never assume a branch". Resolve it with
   `safe-resolve.mjs --print dir` / `--print branch` rather than restating it here. Never report
   from a stale view: a fetch that fails (auth/offline) → read what you have anyway and state the
   staleness explicitly ("may be N min behind").
2. **Render the table.**
   ```sh
   node "$THREADMILL_SKILL_ROOT/bin/safe-table.mjs"
   ```
   Bin tools live at the **skill install path** (`$THREADMILL_SKILL_ROOT`, resolved per the `threadmill`
   skill's `$THREADMILL_SKILL_ROOT/references/agent-runtime-adapters.md` §1) — never assume they exist in the project repo.
   Any row's dot RED → run again with `--dead` and include the death-candidate list. `--json`
   exists for machine consumption. No model work to render — print what the tool emits.
3. **Print, in order:**
   - **An `INHERITED (…)` verdict, if the table prints one above the run header** — the record it
     resolved is not this checkout's run (a foreign run's record, e.g. a merged `.safe/` on the base
     branch). Print the verdict and its reason first, and never present the rows below it as this
     run's state.
   - **Run header** — `run <run_id> · wave <n>/<total> · mode <auto|manual> · pass <utc> ·
     safe @ <sha>` (from the safe's `run.json` (`.safe/run.json`); absent → say "no run.json — partial view" and
     continue from agent files).
   - **The status table** verbatim (columns: dot, id, task, pr/ms, status, help, eta ms/step,
     beat, commit, wt, diff, exit, attn, blocked_on + per-row step lines + sub-peasant rollups).
   - **Open `human-escalations/`** — one line each: timestamp, from, topic.
   - **Open threads** — one line each: from→to, topic, age, awaiting-reply flag.
   - **Tripped decision-tree verdicts** — the `← R<n> …` annotations the table appends, restated
     so the user knows which rule fired and on whom.
4. **Threadmill liveness one-liner.** Age of `threadmill.last_monitor_pass` (`run.json`) vs
   `T_threadmill_dead`; on the run's machine, also the `threadmill.jsonl` tail age in `local_beats_dir`.
   Past the threshold → say "Threadmill presumed dead — run /threadmill-resume". Do NOT resume from here.

## Quick legend (display only — the rules live in the references)

- GREEN — alive, progressing. GREEN + `[!]` — alive but blocked / asking for help.
- YELLOW — suspect band (R3/R8, ETA overshoot, or stale beat tail).
- RED — dead-class verdict (R0/R4/R9); row carries `dead → /threadmill-resume`.
- IDLE (`I`) — never dispatched: the seed `status: idle` with no launch evidence (no `waves.launched`
  timestamp, no clock, no beacon past `booting`). Never ran, so never dead — and not live either;
  `--dead` never lists it. Its first launch evidence moves it onto the three bands above.

## Edge cases

- **No safe dir (`.safe/`/`.ledger/`/`.agents-hub/`)** → say "no safe in this repo — nothing to report" and point at the `threadmill`
  skill (it bootstraps runs). Legacy `.agents-hub/` only → report from it read-only, note that the
  `threadmill` skill offers `--migrate-legacy`. Never migrate from here.
- **Invoked inside a Peasant worktree** → still report-only. Do NOT claim an identity, bump an
  epoch, fold, or continue work — reviving a fallen agent (yourself included) is
  `/threadmill-resume`'s job; point the user there.
- **Live Threadmill present** → fine. This pass is lock-free and independent; it cannot collide with
  the Threadmill's own monitor.

## Classification semantics — cite, don't re-derive

Dot colors, the three clocks (beat tail vs branch commits vs safety folds), and the R0–R10
decision tree are defined ONCE in the `threadmill` skill's `$THREADMILL_SKILL_ROOT/references/peasant-comms.md`
(clocks, table contract, decision tree) and `$THREADMILL_SKILL_ROOT/references/safe-protocol.md` (safe layout,
threads, escalations, locks). This skill cites them and duplicates nothing.
