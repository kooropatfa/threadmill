#!/usr/bin/env node
// safe-table.mjs — render the status table v2 from the beat tier + git + .safe/ state. Pure
// read: zero safe writes, no write-lock, safe from any session (the Traktor runs it every wakeup;
// /traktor-report runs it one-shot). Portable: macOS + Linux + Windows (pure Node — no jq, no du,
// no bash; spawnSync git only).
//
//   Usage:  node safe-table.mjs [--dead] [--json]
//
//   --dead   only RED candidates, with the three-clock evidence (beat age, last-commit age,
//            heartbeat age) — the input to the takeover protocol, never a verdict by itself.
//   --json   machine-readable rows (same data the table renders).
//
// Columns: dot | id | task | pr/ms | status | help | eta ms/step | beat | commit | wt | diff |
// exit | attn | blocked_on — plus a step line per agent from its beat tail.
// Alive-dot is a DISPLAY band only (the R0–R10 decision tree in references/peasant-comms.md is the
// verdict source): RED = all three clocks stale past T_liveness; YELLOW = beat age past
// 2×status_cadence or ETA overshoot; GREEN = else; blocked-but-alive renders GREEN + [!].
//
// Thresholds come from field.yml multi_agent (status_cadence, timeouts.T_liveness,
// timeouts.T_traktor_dead) when present; defaults 60s / 10m / 15m.
// Env: SAFE_BEATS_DIR (preferred) / LEDGER_BEATS_DIR (fallback) — default /tmp/claude/safe/<repo>/,
// read-both with /tmp/claude/ledger/<repo>/ (CLAUDE_TMP_ROOT overrides /tmp/claude).
// Tolerates a missing run.json, missing beats, even a missing .safe/ — renders what exists.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
function readJSON(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } }

const a = process.argv.slice(2);
const opt = { dead: a.includes("--dead"), json: a.includes("--json") };

// ---- locate repo, Ledger, beats ----
const topRes = git(["rev-parse", "--show-toplevel"], process.cwd());
const top = topRes.code === 0 ? topRes.out : process.cwd();
const repoName = path.basename(top);

function resolveLedger() {
  // Root candidates, read-both: the repo top (committed-on-default record), then the coordination
  // worktree under <repo>-worktrees/ — `_safe` first (the new local-`safe`-branch model, where the
  // raw record lives off the default branch), then the legacy `_ledger` / `_hub` worktrees. Without
  // `_safe` here a run on f1's new write path renders as "no agents" (the record dir is never found).
  const wtRoot = path.join(path.dirname(top), `${repoName}-worktrees`);
  for (const root of [top, path.join(wtRoot, "_safe"), path.join(wtRoot, "_ledger"), path.join(wtRoot, "_hub")]) {
    for (const d of [".safe", ".ledger", ".agents-hub"]) {       // prefer .safe; .ledger + legacy still resolve
      const abs = path.join(root, d);
      if (fs.existsSync(abs)) {
        if (d === ".agents-hub") console.error("safe-table: legacy .agents-hub — run safe-write.mjs --migrate-legacy");
        return { root, dir: abs, name: d };
      }
    }
  }
  return null;
}
const led = resolveLedger();

function beatsDir() {
  // Env override, highest precedence: SAFE_BEATS_DIR preferred, LEDGER_BEATS_DIR kept as fallback.
  if (process.env.SAFE_BEATS_DIR) return process.env.SAFE_BEATS_DIR;
  if (process.env.LEDGER_BEATS_DIR) return process.env.LEDGER_BEATS_DIR;
  const root = process.platform === "win32" ? path.join(os.tmpdir(), "claude") : "/tmp/claude";
  const base = process.env.CLAUDE_TMP_ROOT || root;
  const safeDir = path.join(base, "safe", repoName);
  const ledgerDir = path.join(base, "ledger", repoName);
  // READ-BOTH: prefer /safe, but fall back to an in-flight run's /ledger dir so the table reads the
  // beats where the run actually writes (a run mid-flight under /ledger is never invisible).
  if (!fs.existsSync(safeDir) && fs.existsSync(ledgerDir)) return ledgerDir;
  return safeDir;
}
const beats = beatsDir();

// ---- thresholds (field.yml when present; documented defaults otherwise) ----
function parseDur(s) {
  const m = String(s || "").match(/^(\d+)\s*([smhd])$/);
  if (!m) return null;
  return Number(m[1]) * { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2]];
}
const thresholds = { status_cadence: 60000, T_liveness: 600000, T_traktor_dead: 900000 };
{
  const fy = path.join(top, "field.yml");
  if (fs.existsSync(fy)) {
    const text = fs.readFileSync(fy, "utf8");
    for (const key of Object.keys(thresholds)) {
      const m = text.match(new RegExp(`^\\s*${key}:\\s*(\\S+)`, "m"));
      const v = m && parseDur(m[1]);
      if (v) thresholds[key] = v;
    }
  }
}

// ---- small formatters ----
const age = (iso) => { const t = Date.parse(iso || ""); return Number.isFinite(t) ? Date.now() - t : null; };
function fmtAge(ms) {
  if (ms == null) return "—";
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
function fmtUntil(iso) {            // future "2h", overshoot "-15m"
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "—";
  const d = t - Date.now();
  return (d < 0 ? "-" : "") + fmtAge(Math.abs(d));
}
function fmtSize(b) {
  if (b == null) return "—";
  if (b < 1024) return `${b}B`;
  if (b < 1048576) return `${Math.round(b / 1024)}K`;
  if (b < 1073741824) return `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)}M`;
  return `${(b / 1073741824).toFixed(1)}G`;
}
const trunc = (s, n) => { s = String(s ?? "—"); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

// ---- per-agent telemetry ----
function beatTail(id) {
  const f = path.join(beats, `${id}.jsonl`);
  if (!fs.existsSync(f)) return null;
  try {
    const lines = fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean);
    if (!lines.length) return null;
    const tail = JSON.parse(lines[lines.length - 1]);
    tail._mtimeMs = fs.statSync(f).mtimeMs;
    return tail;
  } catch { return { ts: null, _mtimeMs: fs.statSync(f).mtimeMs }; }
}
function commitAgeMs(branch) {
  if (!branch) return null;
  const r = git(["for-each-ref", "--format=%(committerdate:unix)", `refs/heads/${branch}`, `refs/remotes/*/${branch}`], top);
  if (r.code !== 0 || !r.out) return null;
  const newest = Math.max(...r.out.split("\n").map(Number).filter(Number.isFinite));
  return Number.isFinite(newest) ? Date.now() - newest * 1000 : null;
}
function walkSize(abs) {            // du -s equivalent, portable; never follows symlinks
  let total = 0;
  const stack = [abs];
  while (stack.length) {
    const p = stack.pop();
    let entries;
    try { entries = fs.readdirSync(p, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const child = path.join(p, e.name);
      if (e.isDirectory()) stack.push(child);
      else if (e.isFile()) { try { total += fs.lstatSync(child).size; } catch { /* vanished */ } }
    }
  }
  return total;
}
function worktreeStats(wt) {
  if (!wt) return { size: null, diff: null };
  const abs = path.isAbsolute(wt) ? wt : path.resolve(top, wt);
  if (!fs.existsSync(abs)) return { size: null, diff: null };
  const size = walkSize(abs);
  let diff = null;
  for (const args of [["diff", "--shortstat"], ["diff", "--cached", "--shortstat"]]) {
    const r = git(args, abs);
    if (r.code !== 0) continue;
    diff = diff ?? 0;
    const ins = r.out.match(/(\d+) insertion/);
    const del = r.out.match(/(\d+) deletion/);
    diff += (ins ? Number(ins[1]) : 0) + (del ? Number(del[1]) : 0);
  }
  return { size, diff };
}
function openEscalationsNaming() {
  const names = new Set();
  if (!led) return names;
  const dir = path.join(led.dir, "human-escalations");
  if (!fs.existsSync(dir)) return names;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".md")) continue;
    try {
      const text = fs.readFileSync(path.join(dir, f), "utf8");
      if (/^status:\s*resolved/m.test(text)) continue;
      const m = text.match(/^agent:\s*(\S+)/m);
      if (m) names.add(m[1]);
    } catch { /* unreadable */ }
  }
  return names;
}

// ---- build rows ----
const run = led ? readJSON(path.join(led.dir, "run.json")) : null;
const escalated = openEscalationsNaming();
const agentsDir = led ? path.join(led.dir, "agents") : null;
const agentFiles = agentsDir && fs.existsSync(agentsDir)
  ? fs.readdirSync(agentsDir).filter((f) => f.endsWith(".json")).sort() : [];

const rows = [];
for (const f of agentFiles) {
  const ag = readJSON(path.join(agentsDir, f));
  if (!ag || !ag.id) continue;
  const tail = beatTail(ag.id);
  const beatAge = tail ? (age(tail.ts) ?? (Date.now() - tail._mtimeMs)) : null;
  const hbAge = age(ag.last_heartbeat);
  const cAge = commitAgeMs(ag.branch);
  const done = ag.status === "done";
  const stale = (ms) => ms == null || ms > thresholds.T_liveness;
  // Alive-dot (display band; the R-tree owns verdicts)
  let dot = "GREEN";
  if (!done && stale(beatAge) && stale(hbAge) && stale(cAge)) dot = "RED";
  else if (!done) {
    const eta = (ag.resume && ag.resume.milestone_eta) || (ag.beacon && ag.beacon.expected_done_by);
    const overshoot = eta && Date.parse(eta) < Date.now();
    if ((beatAge != null && beatAge > 2 * thresholds.status_cadence) || overshoot) dot = "YELLOW";
  }
  const help = ["waiting_for_human", "broadcasting_help"].includes(ag.status) || ag.blocked_on != null || escalated.has(ag.id);
  const { size, diff } = worktreeStats(ag.worktree);
  rows.push({
    dot, id: ag.id, milestone: ag.milestone || null,
    task: ag.current_task || ag.scope || "—",
    pr: ag.resume && ag.resume.pr ? ag.resume.pr.number : null,
    status: ag.status || "—", help,
    eta_ms: ag.resume ? ag.resume.milestone_eta : null,
    eta_step: ag.beacon ? ag.beacon.expected_done_by : null,
    beat_age_ms: beatAge, heartbeat_age_ms: hbAge, commit_age_ms: cAge,
    wt_bytes: size, diff_lines: diff,
    exit: tail && tail.last_exit_code != null ? tail.last_exit_code : (ag.beacon ? ag.beacon.last_exit_code : null),
    attn: tail && tail.attention ? tail.attention : null,
    blocked_on: ag.blocked_on ? (ag.blocked_on.ref || ag.blocked_on.type) : null,
    step: tail && tail.step ? tail.step : (ag.beacon ? ag.beacon.step : null),
    step_since: tail ? tail.ts : (ag.beacon ? ag.beacon.last_step_started : null),
    subagents: ag.beacon ? ag.beacon.subagents : null,
    branch: ag.branch || null, worktree: ag.worktree || null,
  });
}

// ---- header ----
const ledSha = led ? (git(["log", "-1", "--format=%h", "--", led.name], led.root).out || git(["log", "-1", "--format=%h"], led.root).out || "?") : "?";
const header = run
  ? `run ${run.run_id} · wave ${run.waves ? `${run.waves.current}/${run.waves.total}` : "?"} · mode ${run.launch_mode || "?"} · pass ${run.traktor && run.traktor.last_monitor_pass ? run.traktor.last_monitor_pass : "?"} · safe @ ${ledSha}`
  : `run ? · no run.json${led ? " (reconstruct: /traktor-resume)" : " (no .safe/ found)"} · safe @ ${ledSha}`;

// ---- output ----
if (opt.json) {
  console.log(JSON.stringify({ generated: nowISO(), header, thresholds, beats_dir: beats, rows }, null, 2));
  process.exit(0);
}

console.log(header);

if (opt.dead) {
  const dead = rows.filter((r) => r.dot === "RED");
  if (!dead.length) { console.log("no RED candidates — nothing looks dead"); process.exit(0); }
  for (const r of dead) {
    console.log(`${r.id}${r.milestone ? ` (${r.milestone})` : ""}: beat ${fmtAge(r.beat_age_ms)} · last commit ${fmtAge(r.commit_age_ms)} · heartbeat ${fmtAge(r.heartbeat_age_ms)} — all three clocks stale (> T_liveness ${fmtAge(thresholds.T_liveness)}) → DEAD candidate`);
    console.log(`   last step: ${r.step ?? "—"}${r.step_since ? ` @ ${r.step_since}` : ""} · branch ${r.branch ?? "—"} · worktree ${r.worktree ?? "—"}`);
    console.log(`   next: confirm via grace + task output, then /traktor-resume (never wipe the worktree)`);
  }
  process.exit(0);
}

if (!rows.length) {
  console.log("no agents in the safe" + (led ? ` (${led.dir})` : ""));
  process.exit(0);
}

const cols = [
  ["dot", (r) => ({ GREEN: "G", YELLOW: "Y", RED: "R" }[r.dot])],
  ["id", (r) => r.id],
  ["task", (r) => trunc(r.task, 32)],
  ["pr/ms", (r) => `${r.pr != null ? "#" + r.pr : "—"}/${trunc(r.milestone ?? "—", 12)}`],
  ["status", (r) => r.status],
  ["help", (r) => (r.help ? "[!]" : "—")],
  ["eta ms/step", (r) => `${fmtUntil(r.eta_ms)}/${fmtUntil(r.eta_step)}`],
  ["beat", (r) => fmtAge(r.beat_age_ms)],
  ["commit", (r) => fmtAge(r.commit_age_ms)],
  ["wt", (r) => fmtSize(r.wt_bytes)],
  ["diff", (r) => (r.diff_lines == null ? "—" : String(r.diff_lines))],
  ["exit", (r) => (r.exit == null ? "—" : String(r.exit))],
  ["attn", (r) => trunc(r.attn ?? "—", 18)],
  ["blocked_on", (r) => trunc(r.blocked_on ?? "—", 20)],
];
const cells = rows.map((r) => cols.map(([, fn]) => fn(r)));
const widths = cols.map(([name], i) => Math.max(name.length, ...cells.map((c) => c[i].length)));
const line = (parts) => "| " + parts.map((p, i) => p.padEnd(widths[i])).join(" | ") + " |";
console.log(line(cols.map(([name]) => name)));
console.log("|" + widths.map((w) => "-".repeat(w + 2)).join("|") + "|");
rows.forEach((r, i) => {
  console.log(line(cells[i]));
  const deadNote = r.dot === "RED" ? "  — dead → /traktor-resume" : "";
  console.log(`     step: ${r.step ?? "—"}${r.step_since ? ` (since ${r.step_since})` : ""}${deadNote}`);
  if (r.subagents) {
    const subs = Array.isArray(r.subagents) ? r.subagents : [r.subagents];
    console.log(`     subagents: ${subs.map((s) => (typeof s === "string" ? s : `${s.id ?? "?"}:${s.status ?? s.step ?? "?"}`)).join(" · ")}`);
  }
});
console.log(`legend: G live · Y slow (beat > 2×status_cadence ${fmtAge(2 * thresholds.status_cadence)} or ETA overshoot) · R dead-candidate (beat+commit+heartbeat all > T_liveness ${fmtAge(thresholds.T_liveness)}) — display band only, verdicts via the decision tree (references/peasant-comms.md); blocked-but-alive = G + [!] · reach: mode ${run && run.launch_mode ? run.launch_mode : "?"} (run.json) · beats: ${beats}`);
