#!/usr/bin/env node
// ledger-run.mjs — run a command, stamp its REAL exit code into the local beacon, refresh the
// heartbeat, and exit with the same code. Never blocks on a TTY. Portable: macOS + Linux + Windows
// (pure Node — no jq, no `timeout`, no bash).
//
//   Usage:  node ledger-run.mjs "<step label>" -- <command...>
//
// Why this exists (section 4c, see references/peasant-comms.md):
//   - The exit code is stamped by THIS WRAPPER, not the model — so the beacon (folded into the
//     Ledger via `ledger-write.mjs --beacon`) reflects reality even if the model misreads a command's
//     output (defeats the "waiting on a command that already failed" hang, catalogue C1).
//   - stdin is set to 'ignore' — a hidden interactive prompt gets EOF and fails fast instead of
//     waiting forever (catalogue C3).
//   - a wall-clock timer kills a never-terminating foreground command like `tail -f` / a dev server
//     (C4) and a self-inflicted wedged tool (C11); the cap is BEACON_CMD_TIMEOUT seconds (default 900).
//     For a legitimate long op, raise BEACON_CMD_TIMEOUT and set beacon.quiet_until + expected_done_by first.
//
// Env:
//   BEACON_FILE        local beacon mirror   (default .agent-beacon.local.json)
//   HEARTBEAT_FILE     liveness file         (default .agent-heartbeat)
//   BEACON_CMD_TIMEOUT per-command cap in seconds (default 900)
//
// Exit codes: the wrapped command's code; 124 on timeout; 2 on usage error.

import { spawn } from "node:child_process";
import fs from "node:fs";

const HB = process.env.HEARTBEAT_FILE || ".agent-heartbeat";
const BEACON = process.env.BEACON_FILE || ".agent-beacon.local.json";
const TIMEOUT_S = Number(process.env.BEACON_CMD_TIMEOUT || 900);

const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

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
  console.error('ledger-run: usage: ledger-run.mjs "<step label>" -- <command...>');
  process.exit(2);
}
const label = argv.slice(0, sep).join(" ");
const cmd = argv[sep + 1];
const cmdArgs = argv.slice(sep + 2);
const cmdStr = [cmd, ...cmdArgs].join(" ");

// ---- step start: record step, clear exit code, capture the command ----
{
  const b = readBeacon();
  b.step = label;
  b.last_step_started = nowISO();
  b.last_exit_code = null;
  b.last_cmd = cmdStr;
  b.last_tool = "Bash";
  writeBeacon(b);
  touchHeartbeat();
}

// ---- run: stdin ignored (kills C3), wall-clock bounded (kills C4/C11) ----
const child = spawn(cmd, cmdArgs, { stdio: ["ignore", "inherit", "inherit"], shell: false });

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
  writeBeacon(b);
  touchHeartbeat();
  process.exit(exitCode);
}

child.on("error", (err) => {
  console.error("ledger-run: failed to spawn:", err.message);
  finish(127);
});
child.on("close", (code, signal) => {
  if (timedOut) return finish(124);
  if (signal) return finish(1);     // killed by a signal → non-zero
  finish(code);
});
