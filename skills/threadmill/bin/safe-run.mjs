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
//   BEACON_FILE        local beacon mirror   (default: AGENT_ID's own .agent-beacon.local.json, placed by
//                      bin/lib/beacon-mirror.mjs as safe-beat places it; the cwd's when AGENT_ID is unset)
//   HEARTBEAT_FILE     liveness file         (default .agent-heartbeat)
//   BEACON_CMD_TIMEOUT per-command cap in seconds (default 900)
//   SAFE_BEATS_DIR     local beats dir (preferred; LEDGER_BEATS_DIR fallback) — then the run
//                      record's own `local_beats_dir` (absolute paths only, searched in the
//                      coordination worktree as well as this checkout), then /tmp/claude/safe/<repo>/
//                      read-both with /tmp/claude/ledger/<repo>/ (CLAUDE_TMP_ROOT overrides
//                      /tmp/claude). One dir per RUN, never one per worktree — see beatsDir() below.
//   AGENT_ID           beat `id` field       (default "agent")
//
// Exit codes: the wrapped command's code; 124 on timeout; 2 on usage error. Telemetry NEVER changes
// the exit code — a beacon or a beat this process cannot write costs one loud line on stderr and
// nothing else (backlog 20260910-1700; see the block above appendBeat).

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { resolveBeatsDir, repoPathsForBeats, beatsRecordRoots } from "./lib/beats-dir.mjs";
import { resolveRecordLocation } from "./lib/record-location.mjs";
import { mirrorPath } from "./lib/beacon-mirror.mjs";

const HB = process.env.HEARTBEAT_FILE || ".agent-heartbeat";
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
let _beatPathsCache;
function beatPaths() { return (_beatPathsCache ??= repoPathsForBeats()); }
let _beatsDirCache;
function beatsDir() {
  if (_beatsDirCache !== undefined) return _beatsDirCache;
  // The paths are handed in rather than re-derived: the announcement below needs the SAME candidate
  // order the beat tier resolved from, and the two git spawns are worth making exactly once.
  return (_beatsDirCache = resolveBeatsDir(beatPaths()).dir);
}

// ---- name the record this beat tier belongs to, when it is a LEGACY one (read intent) ----------
// THE SILENT-LEGACY CLASS (backlog 20260910-0100; fc2's thread 2026-09-10-2051 §1). This bin is the
// SIXTH read-intent bin. fc2 made the other five name the legacy record they resolved and left this
// one as an S93 row carrying `loud: false` plus a written reason — the right way to ship an
// unfinished half — because `safe-run.mjs` was in nobody's `owns` that wave. It is in cb1's now.
//
// The sentence is NOT written here. It is `record-location.mjs`'s own `legacy-record` warning,
// printed verbatim with this bin's prefix, so `safe-run:` and `confer:` and the five before them
// differ in the prefix and in NOTHING ELSE — which is the only thing that makes S93b's
// "byte-identical migrate hint" assertion mean anything. Agreed with cb4 (confer.mjs) in thread
// 2026-09-10-2151 before either half landed.
//
// The candidate order is the BEAT TIER's own (`beatsRecordRoots`), so the record named is the record
// the tier would have taken its directory from — not some other copy sitting nearby.
//
// `declaration: false` is THE NARROWING, stated rather than inherited by omission, and it is
// safe-beat's reasoning turned up one notch: reading `field.yml safe.dir` costs a `field-config.mjs`
// SPAWN, and this wrapper runs around EVERY command an agent issues. What the sentence needs is what
// is ON DISK, which the probe answers for three stats.
function announceLegacyRecord() {
  for (const root of beatsRecordRoots(beatPaths())) {
    const r = resolveRecordLocation({ intent: "read", root, declaration: false });
    if (!r.ok) continue;                    // nothing here, or a conflict this bin does not adjudicate
    for (const w of r.warnings) console.error("safe-run: " + w.message);
    return;                                 // the FIRST record in the tier's own candidate order
  }
}

// ---- TELEMETRY MAY FAIL; IT MAY NOT FAIL SILENTLY (backlog 20260910-1700) ----------------------
// Under the default Bash sandbox a Peasant's worktree is outside the write allowlist, so this
// wrapper's very first `writeBeacon` threw EPERM on `.agent-beacon.local.json.tmp` — uncaught, at
// module top level, BEFORE the child was ever spawned. The wrapped command did not run, and the
// caller saw exit 1 as though it had run and failed: the exact class of confusion (catalogue C1)
// this bin exists to remove. Both writers below are now non-fatal AND loud-once.
let beatWarned = false;
function appendBeat(beacon, exitCode) {
  let target = null;
  try {
    const dir = beatsDir();
    fs.mkdirSync(dir, { recursive: true });
    const line = {
      ts: nowISO(), id: AGENT_ID, phase: beacon.phase ?? null, step: beacon.step ?? null,
      last_cmd: beacon.last_cmd ?? null, last_exit_code: exitCode,
      progress_counter: beacon.progress_counter || 0, attention: null,
    };
    target = path.join(dir, AGENT_ID + ".jsonl");
    fs.appendFileSync(target, JSON.stringify(line) + "\n");
  } catch (e) {
    // Telemetry must never break the command — but a beat that stops landing and says nothing is
    // precisely the defect. Once per process: two beats per command would double every line.
    if (beatWarned) return;
    beatWarned = true;
    console.error(`safe-run: BEAT NOT WRITTEN — ${target || "the beat tier"}: ${errWhy(e)}. The command is unaffected, `
      + "but these beats are the minute-grade liveness signal the tree reads, so while they do not land this member "
      + "has ONE honest clock instead of two. Re-run with the Bash sandbox disabled, or point SAFE_BEATS_DIR at a "
      + "writable directory.");
  }
}

const errWhy = (e) => (e && (e.code || e.message)) || "unknown error";
// When the mirror cannot be written, THIS is the authoritative copy for the rest of the process.
// Without it the close beat re-reads the unchanged file and reports the PREVIOUS command's step and
// progress counter — the beat tier would stay alive and start lying, which is worse than a warning.
// Only ever set while our own write failed (or the mirror is refused), so it can never discard
// another writer's update.
let memBeacon = null;
function readBeacon() {
  if (memBeacon) return { ...memBeacon };
  if (!BEACON) return {};                   // refused: another member's step/progress is not ours to carry
  try { return JSON.parse(fs.readFileSync(BEACON, "utf8")); } catch { return {}; }
}
/**
 * Atomic: write to a temp file then rename (rename is atomic on every OS/filesystem). When the temp
 * path is not writable, retry with the temp file in the BEAT TIER — outside the repo, outside the
 * worktree the sandbox fences, and writable by construction — so a beacon whose `.tmp` sibling alone
 * is unwritable succeeds instead of throwing. EXDEV (the tier is usually on another filesystem)
 * falls back to copy+unlink. Never throws; warns once and returns false.
 */
let beaconWarned = false;
function writeBeacon(obj) {
  if (!BEACON) { memBeacon = { ...obj }; return false; }   // refused — said once, where it was resolved
  const data = JSON.stringify(obj, null, 2);
  let last = null;
  for (const inTier of [false, true]) {
    let tmp = null;
    try {
      if (!inTier) tmp = BEACON + ".tmp";
      else {
        const d = beatsDir();
        fs.mkdirSync(d, { recursive: true });
        tmp = path.join(d, path.basename(BEACON) + "." + process.pid + ".tmp");
      }
      fs.writeFileSync(tmp, data);
      try { fs.renameSync(tmp, BEACON); }
      catch (e) {
        if (e.code !== "EXDEV") throw e;
        fs.copyFileSync(tmp, BEACON);
        fs.unlinkSync(tmp);
      }
      memBeacon = null;                     // the file is authoritative again
      return true;
    } catch (e) {
      last = e;
      if (tmp) { try { fs.unlinkSync(tmp); } catch { /* never written, or not ours to remove */ } }
    }
  }
  memBeacon = { ...obj };                   // the mirror is stale; memory carries the truth
  if (!beaconWarned) {
    beaconWarned = true;
    console.error(`safe-run: BEACON NOT WRITTEN — ${path.resolve(BEACON)}: ${errWhy(last)}. The command still runs and `
      + "still exits with its real code, but the beacon this wrapper exists to stamp (step, last_cmd, last_exit_code — "
      + "folded into the record by 'safe-write.mjs --beacon') is now stale, so the record will show the model's reading "
      + "of the command instead of the wrapper's. Re-run with the Bash sandbox disabled, or point BEACON_FILE at a "
      + "writable path.");
  }
  return false;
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

// After the usage gate, before the first write: a usage error must not pay for a record probe, and
// a legacy record must be named before the child's own output starts arriving on this stderr.
announceLegacyRecord();

// ---- WHOSE mirror (backlog 20260911-1320, the remainder of 0915) --------------------------------
// The step and exit code this wrapper stamps are AGENT_ID's, so they go into AGENT_ID's mirror, placed
// by bin/lib/beacon-mirror.mjs — the rule safe-beat writes by and the fold reads by: an explicit
// BEACON_FILE; else the worktree the record names for the id, when the cwd is outside it; else the
// cwd — REFUSED when the cwd's checkout declares another member. An in-session member's Bash cwd
// resets to the session's checkout between calls, and a mirror keyed on that bare cwd stamped the
// member's commands into the main checkout's file while its own went stale. With no AGENT_ID there is
// no id to key a redirect on, so the mirror stays the cwd's, as it always was (S2-S4). Resolved after
// the usage gate, like the probe above, over the repo paths the beat tier already derived.
const mirrorAt = process.env.AGENT_ID
  ? mirrorPath("beacon", { id: AGENT_ID, ...beatPaths() })
  : { file: path.resolve(process.env.BEACON_FILE || ".agent-beacon.local.json") };
// ORDERING IS LOAD-BEARING: readBeacon/writeBeacon (above) CLOSE OVER this const, and it cannot be
// resolved any earlier — mirrorPath needs beatPaths(), which needs the usage gate to have passed. So
// every beacon read or write must stay BELOW this line; the first one is the step-start block right
// after it. An exit/signal handler or a pre-parse probe registered above would throw a TDZ
// ReferenceError instead of writing — put any such writer after this point.
const BEACON = mirrorAt.file;               // null = refused: the command runs and its beats land; no mirror is written
if (!BEACON) console.error(`safe-run: BEACON NOT WRITTEN — ${mirrorAt.checkout} is ${mirrorAt.owner}'s checkout (its .agent-session.md) `
  + `and no record names a worktree for ${AGENT_ID}. The command still runs and its beats still land; nothing is written into `
  + `${mirrorAt.owner}'s mirror. Run from ${AGENT_ID}'s own worktree, or point BEACON_FILE at ${AGENT_ID}'s mirror.`);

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
