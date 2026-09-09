#!/usr/bin/env node
// safe-table.mjs — render the status table v2 from the beat tier + git + .safe/ state. Pure
// read: zero safe writes, no write-lock, safe from any session (the Threadmill runs it every wakeup;
// /threadmill-report runs it one-shot; the legacy /traktor-* trigger still reaches the same skill).
// Portable: macOS + Linux + Windows (pure Node — no jq, no du,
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
// timeouts.T_threadmill_dead) when present;
// defaults 60s / 10m / 15m.
// Env: SAFE_BEATS_DIR (preferred) / LEDGER_BEATS_DIR (fallback), then the run record's own
// `local_beats_dir`, then /tmp/claude/safe/<repo>/ read-both with /tmp/claude/ledger/<repo>/
// (CLAUDE_TMP_ROOT overrides /tmp/claude). <repo> is the SHARED repo's name, so every worktree of a
// run resolves the same dir.
// Tolerates a missing run.json, missing beats, even a missing .safe/ — renders what exists.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { resolveBeatsDir } from "./lib/beats-dir.mjs";

const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
function readJSON(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } }

const a = process.argv.slice(2);
const opt = { dead: a.includes("--dead"), json: a.includes("--json") };

// ---- locate repo, safe, beats ----
// THE TABLE MUST READ THE SAME RUN FROM ANY CWD. /threadmill-resume classifies agents LIVE/DEAD
// from these rows and the resume runbook tells a Peasant to `cd` into its OWN worktree first — so a
// locate block that resolves differently there turns the documented resume path into a source of
// spurious "dead" verdicts and re-dispatches of agents that are working fine. Two things used to
// break exactly there (ticket .safe/backlog/20260811-0230-safe-table-stale-from-peasant-worktree):
//   1. `top` was tried FIRST, and a Peasant worktree carries its OWN .safe/ — the copy frozen at its
//      fork point — so the table rendered the run as of that commit and never saw the live record.
//   2. `repoName` was basename(top), i.e. the WORKTREE name, which poisoned both the
//      <repo>-worktrees/ fallback path (nonexistent, so it could never fire) and the beats dir
//      (/tmp/claude/safe/<worktree-name> — every beat and heartbeat column read "—", i.e. dead).
const topRes = git(["rev-parse", "--show-toplevel"], process.cwd());
const top = topRes.code === 0 ? topRes.out : process.cwd();
// The SHARED repo, stable from the main clone and from every linked worktree (same derivation
// safe-write.mjs uses — see its S63 regression). --path-format=absolute normalizes the main-clone
// case, which can otherwise return a relative `.git`; an old git rejecting the flag falls back.
const commonRes = git(["rev-parse", "--path-format=absolute", "--git-common-dir"], process.cwd());
const mainCloneDir = (commonRes.code === 0 && commonRes.out)
  ? path.dirname(path.resolve(process.cwd(), commonRes.out))
  : top;
const repoName = path.basename(mainCloneDir);
const realpath = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };

function recordAt(root) {
  for (const d of [".safe", ".ledger", ".agents-hub"]) {       // prefer .safe; .ledger + legacy still resolve
    const abs = path.join(root, d);
    if (fs.existsSync(abs)) return { root, dir: abs, name: d };
  }
  return null;
}
// Does this record identify `root` as one of its OWN Peasants' checkouts? Two independent signals,
// either is enough — a Peasant's copy of the record is frozen at its fork point, so the one that
// looks most obvious (agent.worktree naming this path) is often not yet written in that copy: the
// dispatch that set it happened after the fork. agent.branch is present from bootstrap, so it
// survives the freeze. Both are checked; neither is trusted alone.
function recordOwnsRootAsPeasant(rec, root) {
  const dir = path.join(rec.dir, "agents");
  if (!fs.existsSync(dir)) return false;
  const me = realpath(root);
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"], root).out;   // "HEAD" when detached
  const runJson = readJSON(path.join(rec.dir, "run.json"));
  const baseBranch = runJson && runJson.base_branch;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".json")) continue;
    const j = readJSON(path.join(dir, f));
    if (!j) continue;
    if (j.worktree && realpath(j.worktree) === me) return true;
    // The run's own base branch is never a Peasant branch, so it can never demote itself.
    if (branch && branch !== "HEAD" && branch !== baseBranch && j.branch === branch) return true;
  }
  return false;
}
function resolveSafe() {
  // Root candidates, read-both: normally the repo top (committed-on-default record) first, then the
  // coordination worktree under <repo>-worktrees/ — `_safe` first (the local-`safe`-branch model,
  // where the raw record lives off the default branch), then the legacy `_ledger` / `_hub`, then the
  // main clone. Without `_safe` here a run on f1's write path renders as "no agents".
  const wtRoot = path.join(path.dirname(mainCloneDir), `${repoName}-worktrees`);
  const coordination = ["_safe", "_ledger", "_hub"].map((n) => path.join(wtRoot, n));
  const here = recordAt(top);
  // …EXCEPT when `top` is itself a Peasant worktree of the run it is describing. Then its record is
  // the frozen fork-point copy and `top` goes LAST, so the live coordination record wins.
  const topIsPeasant = !!here && realpath(top) !== realpath(mainCloneDir) && recordOwnsRootAsPeasant(here, top);
  const order = topIsPeasant ? [...coordination, mainCloneDir, top] : [top, ...coordination, mainCloneDir];
  for (const root of order) {
    const rec = recordAt(root);
    if (!rec) continue;
    if (rec.name === ".agents-hub") console.error("safe-table: legacy .agents-hub — run safe-write.mjs --migrate-legacy");
    if (topIsPeasant && realpath(rec.root) !== realpath(top))
      console.error(`safe-table: invoked from the Peasant worktree ${top} — reading the run's live record at ${rec.dir} `
        + `(that worktree's own .safe/ is frozen at its fork point and would render live agents as dead)`);
    return rec;
  }
  return null;
}
const led = resolveSafe();
const run = led ? readJSON(path.join(led.dir, "run.json")) : null;

// ---- the beat tier's directory: bin/lib/beats-dir.mjs, THE one derivation (decision 1603) ----
// MIGRATED, NOT COPIED (references/bin-architecture.md §4.3). The table is the READER of a tier five
// other bins write, so its two narrowings are passed EXPLICITLY rather than inherited by omission —
// §4.3's rule for a site whose contract is narrower than the union's:
//
//   roots/dirNames = the record ALREADY RESOLVED above. resolveSafe() has just done the hard work of
//     picking the run's live record (and of not being fooled by a Peasant worktree's frozen copy);
//     re-running the lib's generic candidate scan here could pick a DIFFERENT record than the one
//     whose rows this table is about to render. The reader reads the run it decided to read.
//   requireExists = true. The WRITER honours a recorded dir that does not exist yet and creates it;
//     a reader pointed at a directory with no beat files in it would render every liveness column
//     "—" — the exact symptom of the fragmentation bug — where falling through to the derived answer
//     at least finds a tier. This asymmetry is deliberate and is what makes writers and readers agree
//     from the first beat onward.
//   requireAbsolute = false. Today's reader accepts whatever the record says as long as it exists;
//     tightening it here would be an unannounced behaviour change in a bin whose disposition is a
//     straight migration.
//
// `top`/`mainCloneDir` are passed in because this file resolved them already — the lib would
// otherwise re-spawn git for an answer we hold. The derived tail is byte-identical: <root>/safe/<repo>
// keyed on the SHARED repo, read-both with <root>/ledger/<repo>.
const beats = resolveBeatsDir({
  top,
  mainCloneDir,
  roots: led ? [led.root] : [],
  dirNames: led ? [led.name] : [],
  requireExists: true,
  requireAbsolute: false,
}).dir;

// ---- thresholds (field.yml when present; documented defaults otherwise) ----
function parseDur(s) {
  const m = String(s || "").match(/^(\d+)\s*([smhd])$/);
  if (!m) return null;
  return Number(m[1]) * { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2]];
}
const thresholds = { status_cadence: 60000, T_liveness: 600000, T_threadmill_dead: 900000 };
// One spelling per knob: rr5 closed the rebrand alias, so `T_threadmill_dead` is the only key
// that configures this clock. A pre-rebrand field.yml reads as absent and runs the default.
{
  // Read the field.yml that sits WITH the record we resolved, falling back to this checkout's own.
  // Same reason as the beats dir: two cwds must not classify the same run against different clocks.
  const fy = [led && path.join(led.root, "field.yml"), path.join(top, "field.yml")]
    .filter(Boolean).find((p) => fs.existsSync(p)) || path.join(top, "field.yml");
  if (fs.existsSync(fy)) {
    const text = fs.readFileSync(fy, "utf8");
    for (const key of Object.keys(thresholds)) {
      for (const spelling of [key]) {
        const m = text.match(new RegExp(`^\\s*${spelling}:\\s*(\\S+)`, "m"));
        const v = m && parseDur(m[1]);
        if (v) { thresholds[key] = v; break; }
      }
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
// ONE orchestrator key (rr5 closed the transition alias). A pre-rebrand record is NOT read through
// its legacy key — but this is the read-only reporter, so it says so in the header instead of
// printing a bare "?" that reads like a missing pass. Diagnose, never silently interpret.
const orch = run ? (run.threadmill ?? null) : null;
const legacyOnlyRun = Boolean(run && !run.threadmill && run.traktor);
const passCell = orch && orch.last_monitor_pass ? orch.last_monitor_pass
  : legacyOnlyRun ? "? (pre-rebrand run.json — migrate: safe-write.mjs --run --migrate-orch-key)"
  : "?";
const header = run
  ? `run ${run.run_id} · wave ${run.waves ? `${run.waves.current}/${run.waves.total}` : "?"} · mode ${run.launch_mode || "?"} · pass ${passCell} · safe @ ${ledSha}`
  : `run ? · no run.json${led ? " (reconstruct: /threadmill-resume)" : " (no .safe/ found)"} · safe @ ${ledSha}`;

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
    console.log(`   next: confirm via grace + task output, then /threadmill-resume (never wipe the worktree)`);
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
  const deadNote = r.dot === "RED" ? "  — dead → /threadmill-resume" : "";
  console.log(`     step: ${r.step ?? "—"}${r.step_since ? ` (since ${r.step_since})` : ""}${deadNote}`);
  if (r.subagents) {
    const subs = Array.isArray(r.subagents) ? r.subagents : [r.subagents];
    console.log(`     subagents: ${subs.map((s) => (typeof s === "string" ? s : `${s.id ?? "?"}:${s.status ?? s.step ?? "?"}`)).join(" · ")}`);
  }
});
console.log(`legend: G live · Y slow (beat > 2×status_cadence ${fmtAge(2 * thresholds.status_cadence)} or ETA overshoot) · R dead-candidate (beat+commit+heartbeat all > T_liveness ${fmtAge(thresholds.T_liveness)}) — display band only, verdicts via the decision tree (references/peasant-comms.md); blocked-but-alive = G + [!] · reach: mode ${run && run.launch_mode ? run.launch_mode : "?"} (run.json) · beats: ${beats}`);
