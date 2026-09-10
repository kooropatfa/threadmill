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
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveBeatsDir, repoPathsForBeats, beatsRecordRoots } from "./lib/beats-dir.mjs";
import { resolveRecordLocation } from "./lib/record-location.mjs";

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

// ---- the beat tier's directory: bin/lib/beats-dir.mjs, THE one derivation (decision 1603) ----
// MIGRATED, NOT COPIED. This bin used to carry the most complete of the five variants that shipped —
// env → the run's recorded `local_beats_dir` → <root>/safe/<repo> read-both with <root>/ledger/<repo>,
// requiring an ABSOLUTE recorded path and flipping the candidate order inside a linked worktree — and
// rl1 built the lib's SUPERSET out of exactly that. So this site adopts the lib's DEFAULTS and its
// behaviour is unchanged; what changed is that safe-run, safe-table and panel-metrics now agree with
// it instead of each deriving their own answer.
//
// WHY THE RECORD OUTRANKS ANYTHING DERIVED (the bug this whole derivation exists to prevent): beat
// files used to be keyed on the WRITER's cwd basename, so every worktree of one run derived a
// DIFFERENT /tmp/claude/safe/<name> and the fleet's beats scattered across half a dozen dirs — which
// is why liveness columns read "—" for agents that were working fine. `local_beats_dir` is the one
// value every copy of the record agrees on. THE INVARIANT IS ONE BEATS DIR PER RUN, NEVER ONE PER
// WORKTREE (S88 guards it): this bin, safe-run, safe-table, safe-write and panel-metrics must resolve
// the same directory from the main clone, from a Peasant worktree and from the coordination worktree.
//
// The writer honours a recorded dir even when it does not exist yet and CREATES it below; the reader
// (safe-table) requires existence, so the first beat written here is what makes every reader agree.
// `resolveBeatsDir` also reports `tier` (env | record | derived) — unused here, asserted by the
// conformance gate as proof this bin still HONOURS the record rather than silently deriving.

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

// The two git spawns are made ONCE and handed to both consumers below — `resolveBeatsDir` would
// otherwise re-derive them, and the announcement needs the same candidate order the beat tier used.
const beatPaths = repoPathsForBeats();
const dir = resolveBeatsDir(beatPaths).dir;

// ---- name the record this beat tier belongs to, when it is a LEGACY one (read intent) ----
// THE SILENT-LEGACY CLASS (audit §4.3; backlog 20260910-0100). `safe-protocol.md` names this bin
// among the five read-intent diagnostics permitted to resolve a legacy `.ledger/` record — the
// confer superseded §7.3's blanket refusal precisely so that capability survives a repair — and the
// price of the permission is LOUDNESS: it may read a legacy record, it may not do so in silence.
// S93 carried the gap as a `loud: false` row with a written reason; this closes it.
//
// The candidate order is the BEAT TIER's own (`beatsRecordRoots`), so the record named here is the
// record the tier would have taken its directory from — not some other copy that happens to sit
// nearby. `resolveBeatsDir`'s env tier can win without consulting any record at all, and the repo is
// legacy either way, so the announcement is unconditional rather than tied to which tier answered.
//
// `declaration: false` is THE NARROWING, stated rather than inherited by omission: reading
// `field.yml safe.dir` costs a `field-config.mjs` SPAWN and this bin runs at every step boundary of
// every agent in the fleet. What the sentence needs is what is ON DISK, which the probe answers for
// three stats. A declaration cannot make a legacy record stop being legacy — it can only say which
// of two records is live, and that question belongs to the bins that serve record CONTENT
// (safe-table, panel-metrics, scr-audit), not to the beat tier.
for (const root of beatsRecordRoots(beatPaths)) {
  const r = resolveRecordLocation({ intent: "read", root, declaration: false });
  if (!r.ok) continue;                    // nothing here, or a conflict this bin does not adjudicate
  for (const w of r.warnings) console.error("safe-beat: " + w.message);
  break;                                  // the FIRST record in the tier's own candidate order
}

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
