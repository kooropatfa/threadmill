#!/usr/bin/env node
// panel-metrics.mjs — record an agent's CONTEXT FILL (and optional token metrics) into its beacon,
// so the Control Panel dashboard (m4) can render it and enforce the compact thresholds
// (75% baton at context_fill >= 0.75, 95% forced-compact banner at >= 0.95). Standalone, dependency
// -free (Node stdlib only — node:fs, node:path, node:child_process — plus the inert bin/lib helpers
// this repo's own bin-architecture rule shares through; NO npm). Portable:
// macOS + Linux + Windows. The agent calls this in its beat loop next to safe-beat.mjs.
//
//   Usage:
//     node panel-metrics.mjs --report [--fill <0..1>] [--tokens-used <n>] [--tokens-remaining <n>]
//                            [--compaction-window <isoStart..isoEnd>] [--id <agent-id>] [--ts <iso>]
//     node panel-metrics.mjs --get [--id <agent-id>]
//     node panel-metrics.mjs --series [--id <agent-id>] [--since <iso>] [--limit <n>]
//
// --report writes/merges a `metrics` object
//     { context_fill, tokens_used?, tokens_remaining?, compaction_window?, reported_at, estimated? }
//   into the agent's LOCAL BEACON MIRROR (BEACON_FILE, default .agent-beacon.local.json, in the
//   caller's cwd). The existing `safe-write.mjs --beacon` fold copies the whole mirror — minus
//   last_heartbeat/epoch — into agents/<id>.json under `beacon`, so the merged `metrics` rides along
//   to `beacon.metrics` at the next material transition. safe-table.mjs --json then surfaces it.
//   This is the PUBLIC beacon channel — we touch NO production bin (safe-run/-write/-beat).
//
//   TIME SERIES (additive): --report ALSO appends one line to an append-only series file
//   <beats_dir>/<id>.metrics.jsonl — each line a single JSON object
//     { ts, context_fill, tokens_used?, tokens_remaining?, estimated?, nudge? }
//   (ts = ISO now, or --ts <iso> for testing; `nudge` = the fast-lane hash of the context-fill
//   auto-nudge this point fired, present only on that point — see THE CONTEXT-FILL AUTO-NUDGE).
//   `estimated: true` rides the ROW under exactly the
//   rule the metrics object uses — present iff the value did not come from an explicit --fill,
//   omitted otherwise — because the series is what the dashboard actually derives an agent's fill
//   from. A row without it is a REAL value, so an estimated zero that lost its flag here renders as
//   a confident 0% and clears a CRIT alert (decision 1404: an estimated zero is UNKNOWN).
//   This file is owned ENTIRELY by this metrics path —
//   it lives parallel to the beat tier (<id>.jsonl) but is NEVER read by safe-table.mjs or any
//   foreign bin, so adding fields here can collide with nothing. The dashboard reads it for a
//   per-agent context_fill sparkline; the beacon-mirror write above still carries the single LATEST
//   value for the current-value meter + the 75/95 thresholds. <beats_dir> resolves through
//   bin/lib/beats-dir.mjs — the SAME derivation the other bins use, not an idiom resembling it
//   (SAFE_BEATS_DIR / LEDGER_BEATS_DIR, then the run's recorded local_beats_dir, else
//   /tmp/claude/safe/<repo> read-both with /tmp/claude/ledger/<repo>).
//
// --series prints the series as a JSON array [{ts, context_fill, ...}] (oldest→newest), optionally
//   filtered to entries with ts >= --since and trimmed to the last --limit. A missing series file
//   prints []. Handy for testing and for the server to shell out to.
//
//   Fallback: if no local beacon mirror exists where <id>'s mirror lives (bin/lib/beacon-mirror.mjs —
//   <id>'s recorded worktree when run from outside it; the cwd otherwise) AND --id resolves to a committed
//   agent file in the safe, we write `beacon.metrics` directly into agents/<id>.json (the agent is
//   the sole writer of its own file), atomically (temp-file + rename). This is reported on stderr so
//   the path taken is never silent.
//
// --get prints the current metrics JSON (or `null`): local mirror first, then the committed agent
//   file's beacon.metrics — so it works whether or not a fold has happened yet.
//
// context_fill is the headline: a float 0..1. When --fill is omitted we ESTIMATE it (see estimateFill)
// and mark the metrics object AND the series row `estimated: true` — an MVP heuristic to be replaced when an exact token
// counter exists. The metrics object is intentionally small and forward-compatible (extra keys allowed).
//
// THE CONTEXT-FILL AUTO-NUDGE (spec §8.4; backlog 20260711-0200) — DEFAULT OFF. With field.yml
//   `multi_agent.context_fill_nudge: true`, a --report whose fill is REAL (an explicit --fill) and
//   at/over the §8.2 alert threshold appends ONE line to <beats_dir>/inbox-<id>.md — the fast lane
//   every Peasant already polls and acks — then latches until the fill really drops below the
//   threshold or that line is acked (`safe-beat.mjs <id> "<step>" --ack <hash>`). An ESTIMATED fill
//   never fires and never re-arms it. Knob off or absent: nothing is written. Mechanics and the
//   reasons behind them: the block above maybeNudge() below.
//
// Env: BEACON_FILE (default: <id>'s own .agent-beacon.local.json, placed by bin/lib/beacon-mirror.mjs;
//   the cwd's when no id is named), AGENT_ID, SAFE_BEATS_DIR (preferred) /
//   LEDGER_BEATS_DIR (fallback) — then the run record's own `local_beats_dir`, then
//   /tmp/claude/safe/<repo>/ (read-both with /tmp/claude/ledger/<repo>/; CLAUDE_TMP_ROOT overrides
//   /tmp/claude) — where the <id>.metrics.jsonl series file is written/read; full parity with
//   safe-beat.mjs/safe-table.mjs, though this tool does NOT write the beat tier — its one write
//   there is the opt-in auto-nudge's fast-lane line). FIELD_YML reaches the nudge knob through
//   field-config.mjs (the canonical reader), exactly as it reaches every other bin-read knob.
//
// Exit codes: 0 ok; 2 usage error; 1 other error (always with a stderr message).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveBeatsDir, repoPathsForBeats } from "./lib/beats-dir.mjs";
import { mirrorPath } from "./lib/beacon-mirror.mjs";
import { appendFastLane, fastLaneCommand } from "./lib/fast-lane.mjs";
import {
  resolveRecordLocation, readDeclaration, probeRecordDirs, COORDINATION_WORKTREE_NAMES, MIGRATE_HINT,
} from "./lib/record-location.mjs";

// realpath, because the siblings this bin reads (field-config.mjs, panel/dashboard.js) are resolved
// from its OWN directory, and an invocation through the skill farm's symlink must land beside the
// real file rather than inside the farm.
const BIN_DIR = path.dirname(fs.realpathSync(fileURLToPath(import.meta.url)));
const die = (m, code = 1) => { console.error("panel-metrics: " + m); process.exit(code); };
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}

// ---- args ----
const a = process.argv.slice(2);
const opt = {};
for (let i = 0; i < a.length; i++) {
  const k = a[i];
  if (k === "--report") opt.mode = "report";
  else if (k === "--get") opt.mode = "get";
  else if (k === "--series") opt.mode = "series";
  else if (k === "--fill") opt.fill = a[++i];
  else if (k === "--tokens-used") opt.tokensUsed = a[++i];
  else if (k === "--tokens-remaining") opt.tokensRemaining = a[++i];
  else if (k === "--compaction-window") opt.compactionWindow = a[++i];
  else if (k === "--id") opt.id = a[++i];
  else if (k === "--ts") opt.ts = a[++i];
  else if (k === "--since") opt.since = a[++i];
  else if (k === "--limit") opt.limit = a[++i];
  else die("unknown arg: " + k, 2);
}
if (!opt.mode) die("no mode — use --report, --get, or --series", 2);

const agentId = opt.id || process.env.AGENT_ID || null;

// ---- local beacon mirror: <id>'s, in <id>'s own checkout (bin/lib/beacon-mirror.mjs) ----
// safe-beat's per-beat child is TOLD the file (BEACON_FILE), so that path costs no lookup. A DIRECT
// --report/--get — what SKILL.md has members run at fold boundaries — resolved it against the bare cwd,
// and from the session's main checkout merged the member's metrics into THAT checkout's mirror
// (backlog 20260911-1320). It now asks the lib safe-beat, safe-run and the fold ask. With no id there
// is nothing to key a redirect on, so the cwd answers as it always did; --series never reads a mirror.
const BEACON = process.env.BEACON_FILE || ".agent-beacon.local.json";
const mirrorAt = process.env.BEACON_FILE || !agentId || opt.mode === "series"
  ? { file: path.resolve(BEACON) }
  : mirrorPath("beacon", { id: agentId, ...repoPathsForBeats() });
const beaconAbs = mirrorAt.file;                        // null = refused: the cwd's checkout declares another member
function readBeaconMirror() {
  if (!beaconAbs) return null;
  try { return JSON.parse(fs.readFileSync(beaconAbs, "utf8")); } catch { return null; }
}
function writeBeaconMirror(obj) {                       // atomic temp-file + rename
  const tmp = beaconAbs + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, beaconAbs);
}

// ---- beats dir + append-only metrics series (parallel to the beat tier; owned solely by this path) ----
// bin/lib/beats-dir.mjs, THE one derivation (decision 1603). MIGRATED, NOT COPIED — and this site
// carries the second of the migration's TWO INTENDED BEHAVIOUR CHANGES, named here rather than
// slipped in as cleanup (references/bin-architecture.md §4.3; the other is safe-run gaining the
// worktree-sibling scan):
//
//   GAINED — RECORDED-DIR HONOURING. This bin honoured NO recorded dir at all: env, then a directory
//   derived from the shared repo name. Every other bin in the tier reads the run's own
//   `local_beats_dir` first. The gap was invisible for the per-beat path — safe-beat spawns this bin
//   with SAFE_BEATS_DIR passed EXPLICITLY (safe-beat.mjs's note above that call), and env still wins
//   outright — but NOT for a direct invocation: `--report`/`--series` run by an agent or by the panel
//   server derived their own answer, so on a run whose record names a dir the sparkline was written
//   to, or read from, a directory beside the one holding that run's beats. It now resolves through
//   the same ladder as safe-beat: env → the run's recorded dir (absolute, coordination worktree
//   included) → <root>/safe/<repo> read-both with <root>/ledger/<repo>.
//
//   The series file is <beats_dir>/<id>.metrics.jsonl and lives BESIDE <id>.jsonl by design, so
//   "which dir" has exactly one correct answer per run — the same one the beat tier uses. THE
//   INVARIANT: one beats dir per RUN, never one per worktree (S88, whose child-process assertion
//   already covers the spawned path).
//
// Cached because --report resolves it twice (append + series file name) and the derivation spawns
// git; the lib itself is deliberately cache-free so its answer stays testable.
let _beatsDirCache;
function beatsDir() {
  if (_beatsDirCache !== undefined) return _beatsDirCache;
  return (_beatsDirCache = resolveBeatsDir().dir);
}
// The series file for a given id: <beats_dir>/<id>.metrics.jsonl (NOT <id>.jsonl — that's the beat tier).
function seriesFile(id) { return path.join(beatsDir(), `${id}.metrics.jsonl`); }

// Append ONE JSON object as a \n-terminated line. Append mode (O_APPEND) keeps it atomic-ish for the
// small single-line writes we do. Creates the dir/file if missing. Never throws — failures go to stderr.
function appendSeries(id, row) {
  try {
    const dir = beatsDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(seriesFile(id), JSON.stringify(row) + "\n");
    return true;
  } catch (e) {
    console.error(`panel-metrics: could not append series line for id='${id}': ${e && e.message ? e.message : e}`);
    return false;
  }
}
// A JSONL file as an array of parsed lines (oldest→newest). Missing/unreadable file → []. Blank or
// unparseable lines — a partial tail line, a corrupt one — are skipped, never fatal.
function readJsonl(file) {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch { return []; }
  const rows = [];
  for (const line of text.split("\n")) {
    const s = line.trim();
    if (!s) continue;
    try { rows.push(JSON.parse(s)); } catch { /* skip a partial/corrupt line */ }
  }
  return rows;
}
// Read the series (readJsonl), filtered to ts >= since, then trimmed to the last <limit>.
function readSeries(id, { since, limit } = {}) {
  let rows = readJsonl(seriesFile(id));
  if (since) rows = rows.filter((r) => r && typeof r.ts === "string" && r.ts >= since);
  if (limit != null && Number.isFinite(limit)) {
    if (limit === 0) rows = [];
    else if (limit > 0) rows = rows.slice(-limit);
  }
  return rows;
}

// ---- safe discovery: bin/lib/record-location.mjs at READ intent (decision 1601's ladder) ----
// THIS WAS THE SEVENTH COPY of the record-dir rule, and its own comment said so — "copied from
// safe-table.mjs — keep the idiom identical" is the drift the lib exists to end, written down as an
// instruction. Two consequences, both closed here: it honoured no `field.yml safe.dir` declaration,
// and it resolved a legacy `.ledger/` record and read an agent file out of it in SILENCE. That is
// the gap S93 recorded as a `loud: false` row and backlog 20260910-0100 filed against all five
// read-intent bins. Unlike `safe-beat`'s beat-tier probe this site serves record CONTENT — the
// agent file below — so it is a read-intent site in the full sense and it reads the declaration.
//
// THE CANDIDATE ORDER IS UNCHANGED, byte for byte: this checkout's top first, then the coordination
// worktree — `_safe` (which now HOLDS the record: f1 + decision 0103-A), then read-both with the
// legacy `_ledger` / `_hub`. Under the dedicated-branch model the Peasant's own committed agent file
// lives in `_safe/.safe/agents/`, not in its feature worktree. The main clone is NOT a candidate
// here and is deliberately not added: widening the search is not this milestone's change.
//
// LOUDNESS IS THE CALLER'S HALF of the intent contract (safe-protocol.md): the lib is inert by
// contract and hands back `warnings` as DATA, so this bin prints them with its own prefix.
let _declaration;
function resolveSafe() {
  const cwd = process.cwd();
  const topRes = git(["rev-parse", "--show-toplevel"], cwd);
  const top = topRes.code === 0 ? topRes.out : cwd;
  const repoName = path.basename(top);
  const wtRoot = path.join(path.dirname(top), `${repoName}-worktrees`);
  if (_declaration === undefined) _declaration = readDeclaration({ cwd });
  for (const root of [top, ...COORDINATION_WORKTREE_NAMES.map((n) => path.join(wtRoot, n))]) {
    const r = resolveRecordLocation({ intent: "read", root, cwd, declaration: _declaration });
    if (r.ok) {
      for (const w of r.warnings) console.error(`panel-metrics: ${w.message}`);
      return { root: r.root, dir: r.path, name: r.dir };
    }
    if (r.error.code === "absent") continue;                     // nothing here — try the next root
    // The one state a `read` intent refuses: a half-migrated root with nothing selecting between the
    // two records. This is a read-only metrics surface, so going blank on it would lose the agent
    // file it is about to read — today's loop would simply have picked `.safe`. So it names the
    // conflict and keeps that same read-both preference, exactly safe-table's disposition.
    console.error(`panel-metrics: ${r.error.message}`);
    const present = probeRecordDirs(root).present;
    if (!present.length) continue;
    console.error(`panel-metrics: reading ${present[0]}/ at ${root} anyway — this is a read-only metrics surface.\n`
      + `  declare which one is live (field.yml safe.dir), or migrate: ${MIGRATE_HINT}`);
    return { root, dir: path.join(root, present[0]), name: present[0] };
  }
  return null;
}
// the committed agent file: agents/<id>-*.json (same matching the other bins use)
function findAgentFile(led, id) {
  if (!led || !id) return null;
  const dir = path.join(led.dir, "agents");
  if (!fs.existsSync(dir)) return null;
  const hit = fs.readdirSync(dir).find((f) => f.startsWith(id + "-") && f.endsWith(".json"));
  return hit ? path.join(dir, hit) : null;
}
function readJSON(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } }
function writeJSONAtomic(f, o) {
  const tmp = f + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(o, null, 2));
  fs.renameSync(tmp, f);
}

// ---- context_fill estimation (MVP heuristic) ----
// An exact counter does not exist yet (the model API token count isn't exposed to a bin). We prefer,
// in order: (1) an explicit --fill; (2) tokens_used/tokens_remaining when BOTH are given
// (used / (used + remaining)); (3) an env the harness MAY expose — CONTEXT_FILL (0..1) or a
// CONTEXT_TOKENS_USED / CONTEXT_WINDOW pair; (4) a conservative placeholder of 0. Whenever the value
// is NOT an explicit --fill we mark `estimated: true` so the dashboard can flag it. Refine this when a
// real token counter lands — callers SHOULD pass --fill from their own measurement until then.
function clamp01(n) { return Math.min(1, Math.max(0, n)); }
function estimateFill(tokensUsed, tokensRemaining) {
  if (tokensUsed != null && tokensRemaining != null && tokensUsed + tokensRemaining > 0)
    return { fill: clamp01(tokensUsed / (tokensUsed + tokensRemaining)), estimated: true };
  const envFill = Number(process.env.CONTEXT_FILL);
  if (Number.isFinite(envFill)) return { fill: clamp01(envFill), estimated: true };
  const used = Number(process.env.CONTEXT_TOKENS_USED);
  const win = Number(process.env.CONTEXT_WINDOW);
  if (Number.isFinite(used) && Number.isFinite(win) && win > 0)
    return { fill: clamp01(used / win), estimated: true };
  // No reliable off-model source → an honest 0 placeholder (marked estimated). We deliberately do NOT
  // estimate from the session transcript's file SIZE: the transcript grows monotonically with the
  // WHOLE session (including content already compacted out of the live window), so size/4 over-states
  // fill and saturates near 100% on long sessions — firing false 75/95% save alarms. Better to report
  // "unknown" (0, estimated) than a confidently-wrong number. Callers with a real figure pass --fill /
  // --tokens-used+--tokens-remaining, or the harness exposes CONTEXT_FILL / CONTEXT_TOKENS_USED+WINDOW.
  return { fill: 0, estimated: true };
}

// ════════════════════════════════════════════════════════════════════════════════════════════════
// THE CONTEXT-FILL AUTO-NUDGE — one fast-lane line per crossing, DEFAULT OFF (cs9; backlog
// 20260711-0200, spec §8.4). Deferred twice as "optional, easy to make noisy, adds no durability",
// so every rule below is a rule about NOISE.
//
// WHAT. With field.yml `multi_agent.context_fill_nudge: true`, a --report whose fill is REAL and
// at/over the §8.2 alert threshold appends ONE line to <beats_dir>/inbox-<id>.md, in the form cs7
// unified for the save baton and --broadcast-save — the command FIRST, then the reason, bounded at
// 80 characters so the bound can never eat the command, then the ack hash:
//     - /threadmill-scr — auto-nudge: context fill 82% ≥ 75%; save a resume-ready handoff, … (hash: 1a2b3c4d)
// The command is decision 1401-A's recommendation: /threadmill-scr, upgraded to /clear only when
// the agent's COMMITTED resume record is at least as new as its last material beat and the fill is
// under the 95% cliff. The id is all it keys on, so Peasants and the orchestrator (id `threadmill`,
// fast lane inbox-threadmill.md) are equally eligible.
//
// ONE CROSSING = ONE NUDGE, and the latch is not a new file. It is the `nudge: <hash>` field on the
// series point that fired it — the state lives beside the data it is derived from, in a file this
// path already owns outright. Walking the series newest-first over REAL points only:
//   · a point below the threshold   → the fill dropped since the last nudge → ARMED;
//   · the newest point with a nudge → ARMED iff that hash was acked in <id>.jsonl, else LATCHED;
//   · neither, to the first point    → ARMED (the first crossing this series has seen).
// So re-arming costs no write at all: a real drop or an ack is simply what the next walk finds.
//
// AN ESTIMATE NEVER COUNTS — not to fire, not to re-arm. Decision 1404 makes an estimated zero
// UNKNOWN, and cs7's fill chain marks every figure that did not come from an explicit --fill as an
// estimate (the env CONTEXT_FILL / CONTEXT_TOKENS_USED+CONTEXT_WINDOW source and the token pair
// included); a nudge built on an estimate is a false alarm with a command attached. It is also what
// keeps the per-beat path free: safe-beat only ever spawns this bin with an env-sourced figure, so
// that spawn returns before it reads a config, a record or a beat file.
//
// ONE DEFINITION OF §8.2. The threshold, the unknown rule, resume freshness and the recommendation
// are the dashboard's PURE-CORE (bin/panel/dashboard.js) — a region built to be evaluated from bare
// Node, sliced and evaluated here exactly as panel-selftest does. A second copy of 0.75 in this bin
// would be free to drift from the meter the operator is looking at. A core that cannot be loaded
// means NO nudge and one loud line: guessing a threshold is the one thing this must never do.
//
// NO NEW TRANSPORT, NO GIT WRITE. The append is bin/lib/fast-lane.mjs — the one definition of the
// `- <text> (hash: <h>)` line and its ack hash that safe-write's --broadcast-save and the panel write
// through too; the record is read (resume freshness), never written.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const NUDGE_KNOB = "multi_agent.context_fill_nudge";
const pct = (f) => `${Math.round(f * 100)}%`;

// The dashboard's PURE-CORE, evaluated in bare Node. Returns {core} or {error}; never throws. Called at
// most once per process (maybeNudge runs once per report), so nothing here is cached.
function loadFillCore() {
  const f = path.join(BIN_DIR, "panel", "dashboard.js");
  let src;
  try { src = fs.readFileSync(f, "utf8"); }
  catch (e) { return { error: `cannot read ${f} (${e.code || e.message})` }; }
  const m = src.match(/\/\/ >>> PURE-CORE BEGIN[\s\S]*?\n([\s\S]*?)\n\s*\/\/ <<< PURE-CORE END/);
  if (!m) return { error: `${f} carries no PURE-CORE region` };
  try {
    const core = new Function(m[1] + "; return { BATON_AT: BATON_AT, contextFillOf: contextFillOf," +
      " resumeIsFresh: resumeIsFresh, recommendFor: recommendFor };")();
    if (typeof core.BATON_AT !== "number" || typeof core.contextFillOf !== "function"
        || typeof core.resumeIsFresh !== "function" || typeof core.recommendFor !== "function")
      return { error: `${f}'s PURE-CORE no longer exports BATON_AT/contextFillOf/resumeIsFresh/recommendFor` };
    return { core };
  } catch (e) { return { error: `${f}'s PURE-CORE does not evaluate in bare Node (${e.message})` }; }
}

// The knob, through the canonical field.yml reader (FIELD_YML, repo-root resolution, comments) — the
// seam safe-write's pushEnabled() uses for safe.push. Exit 3 = no field.yml or no such line = OFF.
// Anything unreadable or malformed also reads OFF: failing closed here means writing nothing. Asked at
// most once per process, on one of maybeNudge's two exclusive branches.
function nudgeKnobOn() {
  const r = spawnSync(process.execPath, [path.join(BIN_DIR, "field-config.mjs"), "--get", NUDGE_KNOB], { encoding: "utf8" });
  if (r.error || (r.status !== 0 && r.status !== 3)) {
    console.error(`panel-metrics: field-config --get ${NUDGE_KNOB} failed (${r.error ? r.error.message : ((r.stderr || "").trim() || `exit ${r.status}`)}) — treating the nudge as off`);
    return false;
  }
  if (r.status === 3) return false;
  const v = (r.stdout || "").trim();
  const s = v.toLowerCase();
  if (s === "true" || s === "1" || s === "yes" || s === "on") return true;
  if (s === "false" || s === "0" || s === "no" || s === "off" || s === "" || s === "null") return false;
  console.error(`panel-metrics: malformed ${NUDGE_KNOB} value '${v}' in field.yml — treating it as false (nothing is written)`);
  return false;
}

// A REAL fill for the latch: estimated → null (it never counts), else the core's own reading, which
// already applies 1404 and tolerates a 0..100 percentage.
function realFillOf(core, p) {
  if (!p || typeof p !== "object" || p.estimated === true) return null;
  return core.contextFillOf({ metrics: p });
}

// The agent's beat lines + the set of hashes it has acked (safe-beat.mjs --ack <h> → "ack": "<h>").
function readBeatLines(id) {
  const beats = readJsonl(path.join(beatsDir(), `${id}.jsonl`)).filter((b) => b && typeof b === "object");
  const acks = new Set(beats.map((b) => b.ack).filter((h) => typeof h === "string" && h));
  return { beats, acks };
}

// The latch, derived — see ONE CROSSING = ONE NUDGE above. `rows` is the series BEFORE this report.
function nudgeLatch(core, rows, threshold, acks) {
  for (let i = rows.length - 1; i >= 0; i--) {
    const f = realFillOf(core, rows[i]);
    if (f == null) continue;
    if (f < threshold) return { armed: true, why: `crossed: the last real fill was below ${pct(threshold)}` };
    const h = rows[i].nudge;
    if (typeof h === "string" && h) {
      return acks.has(h) ? { armed: true, why: `re-armed: nudge ${h} was acked` } : { armed: false, prior: h };
    }
  }
  return { armed: true, why: "the first real crossing in this series" };
}

// The line's text, in the unified form (lib/fast-lane.mjs): command first, then the bounded reason.
const nudgeCommand = (rec) => (rec === "clear" ? "/clear" : "/threadmill-scr");
function nudgeText(rec, fill, threshold) {
  const why = rec === "clear"
    ? `auto-nudge: context fill ${pct(fill)} ≥ ${pct(threshold)}; resume record fresh, a bare /clear is safe`
    : `auto-nudge: context fill ${pct(fill)} ≥ ${pct(threshold)}; save a resume-ready handoff, /clear, resume`;
  return fastLaneCommand(nudgeCommand(rec), why);
}

// Decide, and deliver at most one line. Returns the delivered hash (→ the series point's `nudge`) or
// null. Called only for a REAL fill with an id. Cheapest check first: the core is a file read, the
// knob is one spawn, and the record read spawns git and field-config again — so a report under the
// threshold spawns nothing, and a latched one never reads the record.
function maybeNudge(id, fill) {
  if (/[\\/]|\.\./.test(id)) return null;                     // an inbox name is ONE path segment
  const loaded = loadFillCore();
  if (loaded.error) {
    if (nudgeKnobOn()) console.error(`panel-metrics: context-fill nudge SKIPPED — ${loaded.error}. No threshold is guessed; `
      + "restore bin/panel/dashboard.js (its PURE-CORE region is the one definition of §8.2) and the nudge resumes.");
    return null;
  }
  const { core } = loaded;
  const threshold = core.BATON_AT;
  if (!(fill >= threshold)) return null;
  if (!nudgeKnobOn()) return null;                            // the default: silent, and nothing written
  const { beats, acks } = readBeatLines(id);
  const latch = nudgeLatch(core, readSeries(id), threshold, acks);
  if (!latch.armed) {
    console.error(`panel-metrics: context fill ${pct(fill)} ≥ ${pct(threshold)} — nudge ${latch.prior} in inbox-${id}.md is still `
      + `unacked, so none is re-sent (one nudge per crossing; ack it, or a real fill below ${pct(threshold)}, re-arms it)`);
    return null;
  }
  // Decision 1401-A's evidence is the COMMITTED record, as the panel reads it: a resume the agent has
  // not folded yet is not in the safe, and a bare /clear would lose it. No agent file (the
  // orchestrator's case) → nothing proves freshness → /threadmill-scr, the always-safe command.
  const af = findAgentFile(resolveSafe(), id);
  const fresh = core.resumeIsFresh({ agent_json: af ? readJSON(af) : null, beats });
  const rec = core.recommendFor(fill, fresh);
  const sent = appendFastLane(beatsDir(), id, nudgeText(rec, fill, threshold));   // {ok, target, hash} | {ok:false, target, error}
  if (!sent.ok) {
    console.error(`panel-metrics: context-fill nudge NOT delivered — ${sent.target}: ${sent.error}. Nothing is latched, `
      + `so the next real report at/over ${pct(threshold)} retries.`);
    return null;
  }
  console.error(`panel-metrics: context-fill nudge → ${sent.target} (${nudgeCommand(rec)}; ${latch.why}) — `
    + `ack it on your next beat: safe-beat.mjs ${id} "<step>" --ack ${sent.hash}`);
  return sent.hash;
}

// ---- --get ----
if (opt.mode === "get") {
  // local mirror first (freshest, pre-fold), then the committed agent file's beacon.metrics
  // A REFUSED mirror (readBeaconMirror() -> null) falls through to the agent file SILENTLY, and that
  // is the choice: --get is a READ. The refusal --report and safe-run print announces a WRITE that did
  // not happen — the one thing the caller would otherwise believe. Here the caller gets an answer
  // about <id> either way, from the record instead of a mirror, which is the correct source when the
  // cwd is not <id>'s checkout. A line per read would be noise on the tier-2 path SKILL.md has
  // members run at every fold boundary.
  const mirror = readBeaconMirror();
  if (mirror && mirror.metrics != null) { console.log(JSON.stringify(mirror.metrics, null, 2)); process.exit(0); }
  const led = resolveSafe();
  const af = findAgentFile(led, agentId);
  if (af) {
    const ag = readJSON(af);
    const m = ag && ag.beacon && ag.beacon.metrics != null ? ag.beacon.metrics : null;
    console.log(JSON.stringify(m, null, 2));
    process.exit(0);
  }
  console.log("null");
  process.exit(0);
}

// ---- --series (read the append-only time series) ----
if (opt.mode === "series") {
  if (!agentId) die("--series needs an id — pass --id <id> or set AGENT_ID", 2);
  let limit;
  if (opt.limit !== undefined) {
    limit = Number(opt.limit);
    if (!Number.isFinite(limit) || limit < 0) die(`--limit must be a non-negative number (got '${opt.limit}')`, 2);
  }
  const rows = readSeries(agentId, { since: opt.since, limit });  // tolerates a missing file → []
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
}

// ---- --report ----
{
  const num = (v, name) => {
    if (v === undefined) return undefined;
    const n = Number(v);
    if (!Number.isFinite(n)) die(`${name} must be a number (got '${v}')`, 2);
    return n;
  };
  const tokensUsed = num(opt.tokensUsed, "--tokens-used");
  const tokensRemaining = num(opt.tokensRemaining, "--tokens-remaining");

  let contextFill, estimated;
  if (opt.fill !== undefined) {
    const f = num(opt.fill, "--fill");
    if (f < 0 || f > 1) die(`--fill must be in 0..1 (got ${f})`, 2);
    contextFill = f;
    estimated = false;
  } else {
    const est = estimateFill(tokensUsed, tokensRemaining);
    contextFill = est.fill;
    estimated = est.estimated;
  }

  const ts = opt.ts !== undefined ? opt.ts : nowISO();

  const metrics = { context_fill: contextFill, reported_at: ts };
  if (tokensUsed !== undefined) metrics.tokens_used = tokensUsed;
  if (tokensRemaining !== undefined) metrics.tokens_remaining = tokensRemaining;
  if (opt.compactionWindow !== undefined) metrics.compaction_window = opt.compactionWindow;
  if (estimated) metrics.estimated = true;       // omit when an explicit --fill was given

  // ADDITIVE: append one line to the per-agent time series <beats_dir>/<id>.metrics.jsonl. This is
  // independent of the beacon-mirror write below — it gives the dashboard a context_fill sparkline.
  // Keyed by id, so it needs one; if there's no id we skip it (note on stderr) and still write the beacon.
  // The row carries `estimated` by the same rule as `metrics` above (see the TIME SERIES note).
  if (agentId) {
    const row = { ts, context_fill: contextFill };
    if (tokensUsed !== undefined) row.tokens_used = tokensUsed;
    if (tokensRemaining !== undefined) row.tokens_remaining = tokensRemaining;
    if (estimated) row.estimated = true;
    // THE AUTO-NUDGE (default off; see maybeNudge). Only a REAL fill is ever considered, and the
    // inbox line goes out BEFORE this point is appended: a point that carries a hash for a line that
    // never landed would latch a nudge nobody received, with nothing left to ack.
    if (!estimated) {
      const nudge = maybeNudge(agentId, contextFill);
      if (nudge) row.nudge = nudge;
    }
    if (appendSeries(agentId, row))
      console.error(`panel-metrics: appended series line to ${seriesFile(agentId)} (ts=${ts} context_fill=${contextFill}${estimated ? " est" : ""})`);
  } else {
    console.error("panel-metrics: no id (set AGENT_ID/--id) — skipped the <id>.metrics.jsonl series append; beacon mirror unaffected");
  }

  // REFUSED: the cwd's checkout declares another member and no record places <id>'s own. Nothing is
  // merged into that member's mirror, on one line, and the series point above stands — it is the
  // reading the dashboard draws. This does NOT fall through to Path 2 (writing the agent file
  // directly): whether a refused mirror may is a separate decision (backlog 20260911-1320).
  if (!beaconAbs) {
    console.error(`panel-metrics: BEACON NOT WRITTEN — ${mirrorAt.checkout} is ${mirrorAt.owner}'s checkout (its .agent-session.md) `
      + `and no record names a worktree for ${agentId}; nothing was merged into ${mirrorAt.owner}'s mirror (the series point is `
      + `unaffected). Report from ${agentId}'s own worktree, or point BEACON_FILE at ${agentId}'s mirror.`);
    console.log(JSON.stringify(metrics, null, 2));
    process.exit(0);
  }

  // Path 1 (preferred): merge into the local beacon mirror; the existing --beacon fold publishes it.
  if (fs.existsSync(beaconAbs)) {
    const beacon = readBeaconMirror() || {};
    beacon.metrics = { ...(beacon.metrics && typeof beacon.metrics === "object" ? beacon.metrics : {}), ...metrics };
    writeBeaconMirror(beacon);
    console.error(`panel-metrics: wrote metrics to local beacon mirror ${beaconAbs} `
      + `(context_fill=${contextFill}${estimated ? " est" : ""}) — next \`safe-write.mjs --beacon\` fold publishes it to beacon.metrics`);
    console.log(JSON.stringify(metrics, null, 2));
    process.exit(0);
  }

  // Path 2 (fallback): no local mirror — write beacon.metrics directly into the agent's own file
  // (the agent is its sole writer), atomically. Requires an id that resolves to a committed agent file.
  const led = resolveSafe();
  const af = findAgentFile(led, agentId);
  if (af) {
    const ag = readJSON(af);
    if (!ag) die(`agent file ${af} is not valid JSON`);
    if (!ag.beacon || typeof ag.beacon !== "object") ag.beacon = {};
    ag.beacon.metrics = { ...(ag.beacon.metrics && typeof ag.beacon.metrics === "object" ? ag.beacon.metrics : {}), ...metrics };
    writeJSONAtomic(af, ag);
    console.error(`panel-metrics: no local beacon mirror at ${beaconAbs} — wrote beacon.metrics directly into ${af} `
      + `(context_fill=${contextFill}${estimated ? " est" : ""})`);
    console.log(JSON.stringify(metrics, null, 2));
    process.exit(0);
  }

  die(`no local beacon mirror at ${beaconAbs} and no committed agent file found for id='${agentId || "(unset)"}' `
    + `(set AGENT_ID/--id, or run from a worktree that has a ${BEACON})`);
}
