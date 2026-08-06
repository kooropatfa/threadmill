#!/usr/bin/env node
// safe-beat.mjs — append ONE beat line to the local beat tier and refresh the local beacon
// mirror. The cheap, off-git heartbeat an agent emits at every step boundary (target ≤60s while
// working). Portable: macOS + Linux + Windows (pure Node — no jq, no bash). Never touches git.
//
//   Usage:
//     node safe-beat.mjs <id> "<step>" [--phase <p>] [--cmd "<c>" --exit <N>] [--attention "<reason>"]
//     node safe-beat.mjs <id> "<step>" --ack <line-hash>     ack a local inbox-<id>.md line
//     node safe-beat.mjs <id> --check-traktor                Traktor-staleness probe (exit 5 = stale)
//
// Beat line (one JSON object per line, append-only):
//   {ts, id, phase, step, last_cmd, last_exit_code, progress_counter, attention}
//   plus "ack": "<line-hash>" when --ack — the durable record that an inbox line was read.
//
// --check-traktor: reads traktor.jsonl in the beats dir; when its newest beat is older than
// T_traktor_dead (SAFE_THREADMILL_DEAD_MIN, falling back to SAFE_TRAKTOR_DEAD_MIN /
// LEDGER_TRAKTOR_DEAD_MIN, default 15m) it appends an `attention: "THREADMILL-STALE"`
// beat and exits 5 — the caller escalates (PushNotification + human-escalations/, see
// references/peasant-comms.md). A missing traktor.jsonl means no local Traktor beats on THIS
// machine — cross-machine Traktor liveness is judged from .ledger/run.json instead (exit 0).
//
// Env: SAFE_BEATS_DIR (preferred) / LEDGER_BEATS_DIR (fallback) — default /tmp/claude/safe/<repo>/,
// read-both with /tmp/claude/ledger/<repo>/; BEACON_FILE (default .agent-beacon.local.json),
// AGENT_ID (fallback when <id> omitted), SAFE_THREADMILL_DEAD_MIN (preferred) /
// SAFE_TRAKTOR_DEAD_MIN / LEDGER_TRAKTOR_DEAD_MIN (default 15). CLAUDE_TMP_ROOT overrides /tmp/claude.
//
// Exit codes: 0 ok; 2 usage; 5 THREADMILL-STALE.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BIN = path.dirname(fileURLToPath(import.meta.url));
const die = (m, code = 2) => { console.error("safe-beat: " + m); process.exit(code); };
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

function beatsDir() {
  // Env override, highest precedence: SAFE_BEATS_DIR preferred, LEDGER_BEATS_DIR kept as fallback
  // (a live process's env may still carry the old name).
  if (process.env.SAFE_BEATS_DIR) return process.env.SAFE_BEATS_DIR;
  if (process.env.LEDGER_BEATS_DIR) return process.env.LEDGER_BEATS_DIR;
  const top = spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
  const repo = path.basename(((top.stdout || "").trim()) || process.cwd());
  const root = process.platform === "win32" ? path.join(os.tmpdir(), "claude") : "/tmp/claude";
  const base = process.env.CLAUDE_TMP_ROOT || root;
  const safeDir = path.join(base, "safe", repo);
  const ledgerDir = path.join(base, "ledger", repo);
  // READ-BOTH: an in-flight run already writing under <root>/ledger/<repo> keeps appending THERE so it
  // is never orphaned mid-flight; only when no /safe and no /ledger exists do new runs write /safe.
  if (!fs.existsSync(safeDir) && fs.existsSync(ledgerDir)) return ledgerDir;
  return safeDir;
}

// ---- args: <id> ["<step>"] + flags ----
const a = process.argv.slice(2);
const pos = [];
const opt = {};
for (let i = 0; i < a.length; i++) {
  const k = a[i];
  if (k === "--phase") opt.phase = a[++i];
  else if (k === "--cmd") opt.cmd = a[++i];
  else if (k === "--exit") opt.exit = Number(a[++i]);
  else if (k === "--attention") opt.attention = a[++i];
  else if (k === "--ack") opt.ack = a[++i];
  else if (k === "--check-traktor") opt.checkTraktor = true;
  else if (k === "--report-fill") { /* no-op alias, kept for backward compat: the context-fill report fires on EVERY beat (see below); real values go via panel-metrics.mjs --report --fill (decision 1404) */ }
  else if (k.startsWith("--")) die("unknown arg: " + k);
  else pos.push(k);
}
const id = pos[0] || process.env.AGENT_ID;
if (!id) die('usage: safe-beat.mjs <id> "<step>" [--phase p] [--cmd c --exit N] [--attention r] [--ack hash] | <id> --check-traktor');
const step = pos[1] ?? null;
if (!opt.checkTraktor && step === null) die("a beat needs a step label (what are you doing right now?)");

const dir = beatsDir();
fs.mkdirSync(dir, { recursive: true });

// refresh the local beacon mirror (atomic temp-file + rename) so mirror and beats never drift
const BEACON = process.env.BEACON_FILE || ".agent-beacon.local.json";
function readBeacon() {
  try { return JSON.parse(fs.readFileSync(BEACON, "utf8")); } catch { return {}; }
}
function writeBeacon(obj) {
  const tmp = BEACON + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, BEACON);
}
function appendBeat(beatId, fields) {
  const b = readBeacon();
  const line = {
    ts: nowISO(), id: beatId,
    phase: fields.phase ?? b.phase ?? null,
    step: fields.step ?? b.step ?? null,
    last_cmd: fields.last_cmd ?? null,
    last_exit_code: fields.last_exit_code ?? null,
    progress_counter: b.progress_counter || 0,
    attention: fields.attention ?? null,
  };
  if (fields.ack) line.ack = fields.ack;
  fs.appendFileSync(path.join(dir, beatId + ".jsonl"), JSON.stringify(line) + "\n");
  return b;
}

// ---- --check-traktor: the peasant-side half of mutual staleness detection ----
if (opt.checkTraktor) {
  const tf = path.join(dir, "traktor.jsonl");
  if (!fs.existsSync(tf)) {
    console.log("no traktor.jsonl on this machine — judge orchestrator liveness from .ledger/run.json");
    process.exit(0);
  }
  // newest of: last beat line's ts, file mtime (a truncated/garbled tail must not fake staleness)
  let lastTs = 0;
  try {
    const lines = fs.readFileSync(tf, "utf8").trim().split("\n");
    lastTs = Date.parse(JSON.parse(lines[lines.length - 1]).ts) || 0;
  } catch { /* unreadable tail — fall back to mtime */ }
  const mtime = fs.statSync(tf).mtimeMs;
  const ageMs = Date.now() - Math.max(lastTs, mtime);
  const deadMin = Number(process.env.SAFE_THREADMILL_DEAD_MIN || process.env.SAFE_TRAKTOR_DEAD_MIN || process.env.LEDGER_TRAKTOR_DEAD_MIN || 15);
  if (ageMs <= deadMin * 60000) {
    console.log(`orchestrator beats fresh (${Math.round(ageMs / 1000)}s old, T_orchestrator_dead ${deadMin}m)`);
    process.exit(0);
  }
  appendBeat(id, { step: step ?? "orchestrator staleness check", attention: "THREADMILL-STALE" });
  console.error(`safe-beat: THREADMILL-STALE — traktor.jsonl is ${Math.round(ageMs / 60000)}m old (> ${deadMin}m). ` +
    "Escalate: PushNotification + human-escalations/ entry.");
  process.exit(5);
}

// ---- normal beat (and inbox ack) ----
{
  const b = readBeacon();
  b.step = step;
  if (opt.phase !== undefined) b.phase = opt.phase;
  if (opt.cmd !== undefined) b.last_cmd = opt.cmd;
  if (opt.exit !== undefined) b.last_exit_code = opt.exit;
  b.last_heartbeat = nowISO();
  writeBeacon(b);
}
appendBeat(id, {
  step, phase: opt.phase, last_cmd: opt.cmd ?? null,
  last_exit_code: opt.exit ?? null, attention: opt.attention ?? null,
  ack: opt.ack,
});

// Fire an off-model context-fill report on EVERY beat so the panel's series grows automatically on
// the beat loop (was opt-in behind --report-fill, which peasants never passed → series stayed []).
// Off-model, no git, no network + non-fatal — the heartbeat must still exit 0 even if this fails or
// panel-metrics.mjs is missing. (--report-fill is now a no-op alias, kept for backward compat.)
// Without a real signal this reports an honest "unknown" (context_fill 0, estimated) — agents with
// a real figure pass it via `panel-metrics.mjs --report --id <id> --fill <0..1>` at fold
// boundaries / ~75%/~95% crossings (decision 1404; contract: references/peasant-comms.md).
try {
  spawnSync(process.execPath,
    [path.join(BIN, "panel-metrics.mjs"), "--report", "--id", id],
    { stdio: "ignore", env: process.env });
} catch { /* non-fatal */ }
