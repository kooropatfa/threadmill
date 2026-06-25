#!/usr/bin/env node
// panel-metrics.mjs — record an agent's CONTEXT FILL (and optional token metrics) into its beacon,
// so the Control Panel dashboard (m4) can render it and enforce the compact thresholds
// (75% baton at context_fill >= 0.75, 95% forced-compact banner at >= 0.95). Standalone, dependency
// -free (Node stdlib only — node:fs, node:path, node:os, node:child_process; NO npm). Portable:
// macOS + Linux + Windows. The agent calls this in its beat loop next to ledger-beat.mjs.
//
//   Usage:
//     node panel-metrics.mjs --report [--fill <0..1>] [--tokens-used <n>] [--tokens-remaining <n>]
//                            [--compaction-window <isoStart..isoEnd>] [--id <agent-id>]
//     node panel-metrics.mjs --get [--id <agent-id>]
//
// --report writes/merges a `metrics` object
//     { context_fill, tokens_used?, tokens_remaining?, compaction_window?, reported_at, estimated? }
//   into the agent's LOCAL BEACON MIRROR (BEACON_FILE, default .agent-beacon.local.json, in the
//   caller's cwd). The existing `ledger-write.mjs --beacon` fold copies the whole mirror — minus
//   last_heartbeat/epoch — into agents/<id>.json under `beacon`, so the merged `metrics` rides along
//   to `beacon.metrics` at the next material transition. ledger-table.mjs --json then surfaces it.
//   This is the PUBLIC beacon channel — we touch NO production bin (ledger-run/-write/-beat).
//
//   Fallback: if no local beacon mirror exists in the caller's cwd AND --id resolves to a committed
//   agent file in the Ledger, we write `beacon.metrics` directly into agents/<id>.json (the agent is
//   the sole writer of its own file), atomically (temp-file + rename). This is reported on stderr so
//   the path taken is never silent.
//
// --get prints the current metrics JSON (or `null`): local mirror first, then the committed agent
//   file's beacon.metrics — so it works whether or not a fold has happened yet.
//
// context_fill is the headline: a float 0..1. When --fill is omitted we ESTIMATE it (see estimateFill)
// and mark the metrics `estimated: true` — an MVP heuristic to be replaced when an exact token
// counter exists. The metrics object is intentionally small and forward-compatible (extra keys allowed).
//
// Env: BEACON_FILE (default .agent-beacon.local.json), AGENT_ID, LEDGER_BEATS_DIR (honored for
//   parity with the other bins, though this tool does not write the beat tier).
//
// Exit codes: 0 ok; 2 usage error; 1 other error (always with a stderr message).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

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
  else if (k === "--fill") opt.fill = a[++i];
  else if (k === "--tokens-used") opt.tokensUsed = a[++i];
  else if (k === "--tokens-remaining") opt.tokensRemaining = a[++i];
  else if (k === "--compaction-window") opt.compactionWindow = a[++i];
  else if (k === "--id") opt.id = a[++i];
  else die("unknown arg: " + k, 2);
}
if (!opt.mode) die("no mode — use --report or --get", 2);

const agentId = opt.id || process.env.AGENT_ID || null;

// ---- local beacon mirror (the public write channel; same convention as ledger-run/-beat) ----
const BEACON = process.env.BEACON_FILE || ".agent-beacon.local.json";
const beaconAbs = path.isAbsolute(BEACON) ? BEACON : path.join(process.cwd(), BEACON);
function readBeaconMirror() {
  try { return JSON.parse(fs.readFileSync(beaconAbs, "utf8")); } catch { return null; }
}
function writeBeaconMirror(obj) {                       // atomic temp-file + rename
  const tmp = beaconAbs + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, beaconAbs);
}

// ---- Ledger discovery (copied from ledger-table.mjs — keep the idiom identical) ----
function resolveLedger() {
  const topRes = git(["rev-parse", "--show-toplevel"], process.cwd());
  const top = topRes.code === 0 ? topRes.out : process.cwd();
  const repoName = path.basename(top);
  for (const root of [
    top,
    path.join(path.dirname(top), `${repoName}-worktrees`, "_ledger"),
    path.join(path.dirname(top), `${repoName}-worktrees`, "_hub"),
  ]) {
    for (const d of [".ledger", ".agents-hub"]) {
      const abs = path.join(root, d);
      if (fs.existsSync(abs)) return { root, dir: abs, name: d };
    }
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
  return { fill: 0, estimated: true };          // conservative placeholder, clearly marked estimated
}

// ---- --get ----
if (opt.mode === "get") {
  // local mirror first (freshest, pre-fold), then the committed agent file's beacon.metrics
  const mirror = readBeaconMirror();
  if (mirror && mirror.metrics != null) { console.log(JSON.stringify(mirror.metrics, null, 2)); process.exit(0); }
  const led = resolveLedger();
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

  const metrics = { context_fill: contextFill, reported_at: nowISO() };
  if (tokensUsed !== undefined) metrics.tokens_used = tokensUsed;
  if (tokensRemaining !== undefined) metrics.tokens_remaining = tokensRemaining;
  if (opt.compactionWindow !== undefined) metrics.compaction_window = opt.compactionWindow;
  if (estimated) metrics.estimated = true;       // omit when an explicit --fill was given

  // Path 1 (preferred): merge into the local beacon mirror; the existing --beacon fold publishes it.
  if (fs.existsSync(beaconAbs)) {
    const beacon = readBeaconMirror() || {};
    beacon.metrics = { ...(beacon.metrics && typeof beacon.metrics === "object" ? beacon.metrics : {}), ...metrics };
    writeBeaconMirror(beacon);
    console.error(`panel-metrics: wrote metrics to local beacon mirror ${beaconAbs} `
      + `(context_fill=${contextFill}${estimated ? " est" : ""}) — next \`ledger-write.mjs --beacon\` fold publishes it to beacon.metrics`);
    console.log(JSON.stringify(metrics, null, 2));
    process.exit(0);
  }

  // Path 2 (fallback): no local mirror — write beacon.metrics directly into the agent's own file
  // (the agent is its sole writer), atomically. Requires an id that resolves to a committed agent file.
  const led = resolveLedger();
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
