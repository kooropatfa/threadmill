#!/usr/bin/env node
// safe-beat.mjs — append ONE beat line to the local beat tier and refresh the local beacon
// mirror. The cheap, off-git heartbeat an agent emits at every step boundary (target ≤60s while
// working). Portable: macOS + Linux + Windows (pure Node — no jq, no bash). Never touches git.
//
//   Usage:
//     node safe-beat.mjs <id> "<step>" [--phase <p>] [--cmd "<c>" --exit <N>] [--attention "<reason>"]
//     node safe-beat.mjs <id> "<step>" --ack <line-hash>     ack a local inbox-<id>.md line
//     node safe-beat.mjs <id> --check-threadmill             orchestrator-staleness probe (exit 5 = stale)
//
// Beat line (one JSON object per line, append-only):
//   {ts, id, phase, step, last_cmd, last_exit_code, progress_counter, attention}
//   plus "ack": "<line-hash>" when --ack — the durable record that an inbox line was read.
//
// ORCHESTRATOR BEAT IDENTITY (rr1, the traktor→threadmill rename): the orchestrator's own beat file
// is `threadmill.jsonl`. It is WRITTEN under that name whichever spelling the caller passes
// (`safe-beat.mjs traktor …` and `safe-beat.mjs threadmill …` are one identity, one file), and BOTH
// names are READ — a run that was already appending to `traktor.jsonl` when the rename landed keeps
// its history counted for staleness instead of looking suddenly dead. rr5 drops the legacy half.
//
// --check-threadmill: reads threadmill.jsonl AND the legacy traktor.jsonl in the beats dir and takes
// the NEWEST signal across both; when that is older than T_threadmill_dead
// (SAFE_THREADMILL_DEAD_MIN, falling back to SAFE_TRAKTOR_DEAD_MIN / LEDGER_TRAKTOR_DEAD_MIN,
// default 15m) it appends an `attention: "THREADMILL-STALE"` beat and exits 5 — the caller escalates
// (PushNotification + human-escalations/, see references/peasant-comms.md). Neither file present
// means no local orchestrator beats on THIS machine — cross-machine orchestrator liveness is judged
// from .safe/run.json instead (exit 0).
//
// Env: SAFE_BEATS_DIR (preferred) / LEDGER_BEATS_DIR (fallback) — then the run record's own
// `local_beats_dir`, then /tmp/claude/safe/<repo>/ read-both with /tmp/claude/ledger/<repo>/;
// BEACON_FILE (default .agent-beacon.local.json), AGENT_ID (fallback when <id> omitted),
// SAFE_THREADMILL_DEAD_MIN (preferred) / SAFE_TRAKTOR_DEAD_MIN (default 15). CLAUDE_TMP_ROOT
// overrides /tmp/claude.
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

// ---- orchestrator identity (see the ORCHESTRATOR BEAT IDENTITY note in the header) ----
const ORCH = "threadmill";
const ORCH_LEGACY = "traktor";
const isOrchestrator = (x) => x === ORCH || x === ORCH_LEGACY;
// The beat FILE an id writes to. Every orchestrator spelling collapses onto one canonical file, so
// two sessions using different spellings can never split the orchestrator's liveness clock in two.
const beatFile = (dir, beatId) => path.join(dir, (isOrchestrator(beatId) ? ORCH : beatId) + ".jsonl");

function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: (r.stdout || "").trim() };
}
function readJSON(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } }
const realpath = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };

// The run record's own answer to "where does this fleet beat?", read from the first record that
// names one. THIS IS THE WRITER HALF of the fix rr0 made on the reader side (safe-table.mjs:120-137):
// the beat tier had fragmented because the directory was keyed on the WRITER's cwd basename, so
// every worktree of one run derived a DIFFERENT /tmp/claude/safe/<name> and the fleet's beats
// scattered across half a dozen dirs — which is why liveness columns read "—" for agents that were
// working fine. `local_beats_dir` is the one value every copy of the record agrees on.
// Candidate order mirrors safe-table's: from a linked worktree the coordination record wins (a
// Peasant's own .safe/ is the copy frozen at its fork point), from the main clone `top` leads.
function recordedBeatsDir(top, mainCloneDir) {
  const repoName = path.basename(mainCloneDir);
  const wtRoot = path.join(path.dirname(mainCloneDir), `${repoName}-worktrees`);
  const coordination = ["_safe", "_ledger", "_hub"].map((n) => path.join(wtRoot, n));
  const inMainClone = realpath(top) === realpath(mainCloneDir);
  const order = inMainClone ? [top, ...coordination, mainCloneDir] : [...coordination, mainCloneDir, top];
  for (const root of order) {
    for (const d of [".safe", ".ledger", ".agents-hub"]) {
      const j = readJSON(path.join(root, d, "run.json"));
      const v = j && j.local_beats_dir;
      if (typeof v === "string" && v && path.isAbsolute(v)) return v;
    }
  }
  return null;
}

function beatsDir() {
  // Env override, highest precedence: SAFE_BEATS_DIR preferred, LEDGER_BEATS_DIR kept as fallback
  // (a live process's env may still carry the old name).
  if (process.env.SAFE_BEATS_DIR) return process.env.SAFE_BEATS_DIR;
  if (process.env.LEDGER_BEATS_DIR) return process.env.LEDGER_BEATS_DIR;
  const cwd = process.cwd();
  const topRes = git(["rev-parse", "--show-toplevel"], cwd);
  const top = topRes.code === 0 && topRes.out ? topRes.out : cwd;
  // The SHARED repo, stable from the main clone AND from every linked worktree — the same
  // derivation safe-write/safe-table use. basename(--show-toplevel) is the WORKTREE name and is
  // exactly what fragmented the tier; --path-format=absolute normalizes the main-clone case, and an
  // old git that rejects the flag falls back to the toplevel.
  const commonRes = git(["rev-parse", "--path-format=absolute", "--git-common-dir"], cwd);
  const mainCloneDir = (commonRes.code === 0 && commonRes.out)
    ? path.dirname(path.resolve(cwd, commonRes.out))
    : top;
  // The run's recorded dir outranks anything derived from first principles. The writer honours it
  // even when it does not exist yet and CREATES it below — the reader requires existence, so the
  // first beat written here is what makes every reader agree.
  const recorded = recordedBeatsDir(top, mainCloneDir);
  if (recorded) return recorded;
  const repo = path.basename(mainCloneDir);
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
  // and a warning on every beat would be pure spam. rr5 deletes the alias, not the flag.
  else if (k === "--check-threadmill") opt.checkOrch = true;
  else if (k === "--report-fill") { /* no-op alias, kept for backward compat: the context-fill report fires on EVERY beat (see below); real values go via panel-metrics.mjs --report --fill (decision 1404) */ }
  else if (k.startsWith("--")) die("unknown arg: " + k);
  else pos.push(k);
}
const id = pos[0] || process.env.AGENT_ID;
if (!id) die('usage: safe-beat.mjs <id> "<step>" [--phase p] [--cmd c --exit N] [--attention r] [--ack hash] | <id> --check-threadmill');
const step = pos[1] ?? null;
if (!opt.checkOrch && step === null) die("a beat needs a step label (what are you doing right now?)");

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
    // One identity per line as well as per file: an orchestrator beat says `threadmill` whichever
    // spelling invoked it, so nothing downstream has to know there were ever two names.
    ts: nowISO(), id: isOrchestrator(beatId) ? ORCH : beatId,
    phase: fields.phase ?? b.phase ?? null,
    step: fields.step ?? b.step ?? null,
    last_cmd: fields.last_cmd ?? null,
    last_exit_code: fields.last_exit_code ?? null,
    progress_counter: b.progress_counter || 0,
    attention: fields.attention ?? null,
  };
  if (fields.ack) line.ack = fields.ack;
  fs.appendFileSync(beatFile(dir, beatId), JSON.stringify(line) + "\n");
  return b;
}

// ---- --check-threadmill: the peasant-side half of mutual staleness detection ----
if (opt.checkOrch) {
  // READ-BOTH across the rename: the newest signal in EITHER file is the orchestrator's clock. A run
  // whose history starts in traktor.jsonl and continues in threadmill.jsonl must never read as
  // stale just because the rename landed between two of its beats.
  const files = [ORCH, ORCH_LEGACY]
    .map((n) => path.join(dir, n + ".jsonl"))
    .filter((f) => fs.existsSync(f));
  if (!files.length) {
    console.log(`no ${ORCH}.jsonl (nor legacy ${ORCH_LEGACY}.jsonl) on this machine — judge orchestrator liveness from .safe/run.json`);
    process.exit(0);
  }
  // newest of: last beat line's ts, file mtime (a truncated/garbled tail must not fake staleness)
  let newest = 0;
  for (const tf of files) {
    let lastTs = 0;
    try {
      const lines = fs.readFileSync(tf, "utf8").trim().split("\n");
      lastTs = Date.parse(JSON.parse(lines[lines.length - 1]).ts) || 0;
    } catch { /* unreadable tail — fall back to mtime */ }
    newest = Math.max(newest, lastTs, fs.statSync(tf).mtimeMs);
  }
  const ageMs = Date.now() - newest;
  const deadMin = Number(process.env.SAFE_THREADMILL_DEAD_MIN || process.env.SAFE_TRAKTOR_DEAD_MIN || process.env.LEDGER_TRAKTOR_DEAD_MIN || 15);
  if (ageMs <= deadMin * 60000) {
    console.log(`orchestrator beats fresh (${Math.round(ageMs / 1000)}s old, T_threadmill_dead ${deadMin}m)`);
    process.exit(0);
  }
  appendBeat(id, { step: step ?? "orchestrator staleness check", attention: "THREADMILL-STALE" });
  console.error(`safe-beat: THREADMILL-STALE — ${files.map((f) => path.basename(f)).join(" + ")} newest beat is ` +
    `${Math.round(ageMs / 60000)}m old (> ${deadMin}m). Escalate: PushNotification + human-escalations/ entry.`);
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
// SAFE_BEATS_DIR is passed EXPLICITLY, not inherited: panel-metrics.mjs resolves its own beats dir
// from `basename(git rev-parse --show-toplevel)` — the cwd-keyed derivation that fragmented this
// tier in the first place — so a metrics series written from a Peasant worktree would land in a
// different directory than the beat line we just appended, and the panel would read a live agent's
// fill meter as empty. The parent has already done the resolution; the child is told the answer.
// Only spawn when a REAL fill signal exists. Without one, panel-metrics reports
// `{context_fill: 0, estimated: true}` — which the dashboard explicitly renders as "no data" — so
// the unconditional spawn paid a full Node startup per beat per agent (~14k/day at fleet size) to
// append a zero that the render layer then discards, and to grow an unpruned series file. An agent
// holding a real measurement still reports it directly per references/peasant-comms.md.
const hasFillSignal = process.env.CONTEXT_FILL
  || (process.env.CONTEXT_TOKENS_USED && process.env.CONTEXT_WINDOW);
if (hasFillSignal) {
  try {
    spawnSync(process.execPath,
      [path.join(BIN, "panel-metrics.mjs"), "--report", "--id", id],
      { stdio: "ignore", env: { ...process.env, SAFE_BEATS_DIR: dir } });
  } catch { /* non-fatal */ }
}
