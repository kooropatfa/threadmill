#!/usr/bin/env node
// safe-run.mjs — run a command, stamp its REAL exit code into the local beacon AND the local beat
// file, refresh the heartbeat, and exit with the same code. Never blocks on a TTY. Portable:
// macOS + Linux + Windows (pure Node — no jq, no `timeout`, no bash).
//
//   Usage:  node safe-run.mjs "<step label>" -- <command...>
//
// Why this exists (section 4c, see references/peasant-comms.md):
//   - The exit code is stamped by THIS WRAPPER, not the model — so the beacon (folded into the
//     safe via `safe-write.mjs --beacon`) reflects reality even if the model misreads a command's
//     output (defeats the "waiting on a command that already failed" hang, catalogue C1).
//   - stdin is set to 'ignore' — a hidden interactive prompt gets EOF and fails fast instead of
//     waiting forever (catalogue C3).
//   - a wall-clock timer kills a never-terminating foreground command like `tail -f` / a dev server
//     (C4) and a self-inflicted wedged tool (C11); the cap is BEACON_CMD_TIMEOUT seconds (default 900).
//     For a legitimate long op, raise BEACON_CMD_TIMEOUT and set beacon.quiet_until + expected_done_by first.
//   - the BEAT TIER (two-tier safe): one JSON line appended to <local_beats_dir>/<AGENT_ID>.jsonl
//     at command start (exit null) and at close (real exit) — local, off-git, minute-grade liveness.
//     The Threadmill's watcher reads beats; nothing here touches the default branch.
//
// Env:
//   BEACON_FILE        local beacon mirror   (default .agent-beacon.local.json)
//   HEARTBEAT_FILE     liveness file         (default .agent-heartbeat)
//   BEACON_CMD_TIMEOUT per-command cap in seconds (default 900)
//   SAFE_BEATS_DIR     local beats dir (preferred; LEDGER_BEATS_DIR fallback) — then the run
//                      record's own `local_beats_dir` (absolute paths only, searched in the
//                      coordination worktree as well as this checkout), then /tmp/claude/safe/<repo>/
//                      read-both with /tmp/claude/ledger/<repo>/ (CLAUDE_TMP_ROOT overrides
//                      /tmp/claude). One dir per RUN, never one per worktree — see beatsDir() below.
//   AGENT_ID           beat `id` field       (default "agent")
//
// Exit codes: the wrapped command's code; 124 on timeout; 2 on usage error.

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { resolveBeatsDir } from "./lib/beats-dir.mjs";

const HB = process.env.HEARTBEAT_FILE || ".agent-heartbeat";
const BEACON = process.env.BEACON_FILE || ".agent-beacon.local.json";
const TIMEOUT_S = Number(process.env.BEACON_CMD_TIMEOUT || 900);
const AGENT_ID = process.env.AGENT_ID || "agent";

const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// Beat tier: ephemeral by design — dies with the machine; durability lives in the git tier.
//
// ---- its directory: bin/lib/beats-dir.mjs, THE one derivation (decision 1603) ----
// MIGRATED, NOT COPIED — and this site carries one of the TWO INTENDED BEHAVIOUR CHANGES of that
// migration. Both are named here rather than slipped in as cleanup (decision 1603 §2,
// references/bin-architecture.md §4.3; the other is panel-metrics gaining recorded-dir honouring):
//
//   GAINED — THE WORKTREE-SIBLING SCAN. This bin looked for the run's recorded `local_beats_dir` in
//   exactly two places, `top` then the main clone, in that fixed order. It never looked in
//   <repo>-worktrees/{_safe,_ledger,_hub}, so under the 0103-A record model — where the live record
//   lives in the coordination worktree and a Peasant's own .safe/ is the copy FROZEN at its fork
//   point — a command wrapped inside a Peasant worktree could stamp its beat into a directory the
//   fleet does not read. The union order fixes that: from a linked worktree the coordination record
//   wins, from the main clone `top` still leads.
//
//   GAINED — A RELATIVE `local_beats_dir` IS NOW REJECTED instead of being resolved against this
//   process's cwd. The union requires an absolute recorded path (safe-beat's contract, and
//   safe-write's). A relative value resolved per-cwd IS the fragmentation bug in miniature: this
//   wrapper and safe-beat would write one run's beats to two directories. Rejecting it falls
//   through to the derived answer, which every bin agrees on.
//
// THE INVARIANT NEITHER CHANGE MAY MOVE: one beats dir per RUN, never one per worktree (S88). A
// writer that lands its lines where no reader looks is what made working agents classify DEAD.
//
// Cached because a wrapped command resolves twice (start + close) and the derivation spawns git;
// the lib itself is deliberately cache-free so its answer stays testable.
let _beatsDirCache;
function beatsDir() {
  if (_beatsDirCache !== undefined) return _beatsDirCache;
  return (_beatsDirCache = resolveBeatsDir().dir);
}
function appendBeat(beacon, exitCode) {
  try {
    const dir = beatsDir();
    fs.mkdirSync(dir, { recursive: true });
    const line = {
      ts: nowISO(), id: AGENT_ID, phase: beacon.phase ?? null, step: beacon.step ?? null,
      last_cmd: beacon.last_cmd ?? null, last_exit_code: exitCode,
      progress_counter: beacon.progress_counter || 0, attention: null,
    };
    fs.appendFileSync(path.join(dir, AGENT_ID + ".jsonl"), JSON.stringify(line) + "\n");
  } catch { /* telemetry must never break the command */ }
}

function readBeacon() {
  try { return JSON.parse(fs.readFileSync(BEACON, "utf8")); } catch { return {}; }
}
function writeBeacon(obj) {
  // atomic: write to a temp file then rename (rename is atomic on every OS/filesystem)
  const tmp = BEACON + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, BEACON);
}
function touchHeartbeat() {
  try { fs.writeFileSync(HB, nowISO() + "\n"); } catch { /* non-fatal */ }
}

// ---- parse args: "<label>" -- <command...> ----
const argv = process.argv.slice(2);
const sep = argv.indexOf("--");
if (sep === -1 || sep === 0 || sep === argv.length - 1) {
  console.error('safe-run: usage: safe-run.mjs "<step label>" -- <command...>');
  process.exit(2);
}
const label = argv.slice(0, sep).join(" ");
const cmd = argv[sep + 1];
const cmdArgs = argv.slice(sep + 2);
const cmdStr = [cmd, ...cmdArgs].join(" ");

// ---- step start: record step, clear exit code, capture the command, open the beat ----
{
  const b = readBeacon();
  b.step = label;
  b.last_step_started = nowISO();
  b.last_exit_code = null;
  b.last_cmd = cmdStr;
  b.last_tool = "Bash";
  writeBeacon(b);
  touchHeartbeat();
  appendBeat(b, null);                       // start beat: exit not known yet
}

// ---- run: stdin ignored (kills C3), wall-clock bounded (kills C4/C11) ----
const child = spawn(cmd, cmdArgs, { stdio: ["ignore", "inherit", "inherit"], shell: false });

// m-res-2: seed the running command's pid + this wrapper's own pid into the beacon, so the panel's
// resource sampler can attribute CPU/RAM precisely (the sampler's worktree-path match is the robust
// fallback; the pid pins the currently-running command). Cleared on finish. Telemetry only — never fatal.
try {
  const b = readBeacon();
  b.pid = process.pid;          // the safe-run wrapper (sits inside the agent's process tree)
  b.last_child_pid = child.pid; // the command currently executing
  writeBeacon(b);
} catch { /* telemetry must never break the command */ }

let timedOut = false;
const timer = setTimeout(() => {
  timedOut = true;
  child.kill("SIGTERM");
  // hard stop if it ignores SIGTERM
  setTimeout(() => { try { child.kill("SIGKILL"); } catch {} }, 3000);
}, TIMEOUT_S * 1000);

function finish(code) {
  clearTimeout(timer);
  const exitCode = timedOut ? 124 : (code == null ? 1 : code);
  const b = readBeacon();
  b.last_exit_code = exitCode;
  b.progress_counter = (b.progress_counter || 0) + 1;
  b.last_heartbeat = nowISO();
  b.last_child_pid = null;       // m-res-2: command finished — no live child to attribute now
  writeBeacon(b);
  touchHeartbeat();
  appendBeat(b, exitCode);                   // close beat: the REAL exit code, wrapper-stamped
  process.exit(exitCode);
}

child.on("error", (err) => {
  console.error("safe-run: failed to spawn:", err.message);
  finish(127);
});
child.on("close", (code, signal) => {
  if (timedOut) return finish(124);
  if (signal) return finish(1);     // killed by a signal → non-zero
  finish(code);
});
