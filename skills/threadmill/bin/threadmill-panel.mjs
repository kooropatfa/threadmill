#!/usr/bin/env node
// threadmill-panel.mjs — the Threadmill Control Panel server (milestone m1). A dependency-free
// (Node stdlib only) localhost HTTP + SSE server that is a MACHINE SINGLETON and an AGGREGATOR
// of every Threadmill run on this machine. It owns the panel's process + the conventions every
// other slice (the shell, the YAML config CLI, the tab modules) plugs into.
//
// Binds 127.0.0.1:4317 (--port <n> overrides). On EADDRINUSE it does NOT start a second server —
// it prints the existing URL and exits 0 (a second client just opens the same URL).
//
// It serves the shell + named assets from the sibling panel/ dir (read from disk, never crashing
// on a missing asset — a placeholder shell is served for / when panel/index.html is absent), and
// defines the COMPLETE /api/* route table up front so no downstream tab ever edits this bin. Data
// comes from shelling out to the EXISTING bins (safe-table.mjs, confer.mjs, safe-write.mjs,
// panel-config.mjs) — this server reimplements none of them.
//
// Discovery is a pluggable AGGREGATOR (see discoverRuns) scanning a set of ROOTS for `.ledger/`
// dirs (default ~/projects + ~/.superset/worktrees, extendable via the panel.discovery_roots config
// knob). Each `.ledger/` dir == ONE run, keyed by a stable hash of its absolute worktree path (so
// many worktrees of one repo never collapse). Legacy /tmp/claude/ledger beat dirs with no matching
// `.ledger/` are still surfaced, tagged origin:"beats-only" (the Archive lane). LEDGER_BEATS_DIR
// overrides to a single run's beats. The resolver is the seam reserved for future remote /
// shared-repo aggregation — MVP scans only the local machine.
//
//   Usage: node threadmill-panel.mjs [--port <n>]
//
//   Routes (the acceptance set; every /api/* returns valid JSON, empty-but-valid when no data):
//     GET  /                         the shell (panel/index.html, or an inline placeholder)
//     GET  /<name>.js|.css|.html      a named static asset from panel/
//     GET  /api/stream                SSE — heartbeat (~3s) + beat + confer events for all runs
//     GET  /api/runs                  FAST light list — one header/run (state+counts, NO safe-table; ~3s TTL cache)
//                                     each row also carries `inherited` + `ownership` (decision 1001/1402: the
//                                     panel-side OWNED/INHERITED classification of the run's safe record)
//     GET  /api/safe/run?key=         ONE run's full rows (the lazy detail, one safe-table spawn) — the
//                                     safe-named CANONICAL route; new client code uses this name
//     GET  /api/ledger/run?key=       legacy compat alias for /api/safe/run (functional allowlist, rd2a)
//     GET  /api/backlog?run=          read-only backlog list — <SAFE>/backlog/*.md, frontmatter passed
//                                     through as-is, newest-first by the filename timestamp prefix (§8.3)
//     GET  /api/ledger                multi-run snapshot [{repo, run, rows[]}] — DEPRECATED hot path (spawns 1×/run)
//     GET  /api/config/dump           whole field.yml as JSON in one call (kills ~50 config/get)
//     GET  /api/confer/list           active confers across runs
//     GET  /api/confer/transcript?id= confer .md transcript on demand
//     GET  /api/config/get?path=      wraps panel-config.mjs --get
//     POST /api/config/set            wraps panel-config.mjs --set (body {path,value})
//     GET  /api/config/schema         wraps panel-config.mjs --schema
//     GET  /api/comments?plan=        durable on-disk comment store (read)
//     POST /api/comments              durable on-disk comment store (append/update)
//     POST /api/messages/send         wraps safe-write.mjs --send (body {to,topic,message})
//     GET  /api/plan                  plan + decisions + confer verdict + latest approval
//     POST /api/plan/approve          durable plan approve/reject (marker + Threadmill thread)
//     GET  /api/agent/beats?repo=&id=&since=&limit=  per-agent context_fill metrics series
//     GET  /api/agent/detail?run=&id= read-only deep view of one agent (agent.json + beats tail +
//                                     last cmd + threads + inbox), resolved via the run's stable key
//     POST /api/compact               save baton — per-Peasant (body {id,repo?}, a `compact` thread)
//                                     OR fleet-wide (body {fleet:true|all:true|id:"*"}[,targets,
//                                     liveness_min]) firing safe-write --broadcast-save to all live
//     POST /api/runs/archive          delete ONE resolved run's /tmp beat tier — its own dir when
//                                     exclusive, else just its own agents' beat files (body
//                                     {repo:<key|run_id|unambiguous basename>} | {repos:[…]})
//
//   Env: SAFE_BEATS_DIR / legacy LEDGER_BEATS_DIR (override the scan to a single run's beats);
//        SAFE_DISCOVERY_ROOTS (hermetic-test seam: replace ALL discovery roots, path.delimiter-separated);
//        CLAUDE_TMP_ROOT (hermetic-test seam: relocate the /tmp/claude beat tier).

import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
// The ownership classifier, IN-PROCESS. ae707bb4 replaced the per-run safe-ownership spawn with
// this call but never imported the function, and the call sits inside a try/catch that answers
// {ok:false} — so the ReferenceError was swallowed on every request and the seam silently fell
// through to classifyOwnershipMirror forever. safe-write.mjs imports the same symbol.
import { classify as ownershipClassify } from "./safe-ownership.mjs";
// The `.agent-session.md` identity parse, from its ONE definition (backlog 20260911-0720). The
// ownership mirror below hand-wrote a fourth copy of it — the one the wave-0 triage never counted,
// because a raw NUL byte in this file hid it from every grep (20260911-0730). bin/lib is inert at
// import (safe-selftest S99), so the panel's standalone start is unaffected.
import { sessionAgentId } from "./lib/session-id.mjs";

const SELF_DIR = path.dirname(fileURLToPath(import.meta.url));
const PANEL_DIR = path.join(SELF_DIR, "panel");
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// ---- args ----
const argv = process.argv.slice(2);
let PORT = 4317;
const HOST = "127.0.0.1";
for (let i = 0; i < argv.length; i++) {
  const k = argv[i];
  if (k === "--port") PORT = Number(argv[++i]) || PORT;
  else if (k === "--help" || k === "-h") {
    console.log("usage: threadmill-panel.mjs [--port <n>]");
    process.exit(0);
  }
}

// ---- locate the existing bins ----------------------------------------------------------------
// Prefer the bin sitting next to ourselves (we may be invoked from within the repo); fall back to
// the installed skill dir. Returns null when neither has the bin (callers degrade gracefully).
function binPath(name) {
  const file = name.endsWith(".mjs") ? name : `${name}.mjs`;
  const candidates = [
    path.join(SELF_DIR, file),
    path.join(os.homedir(), ".claude", "skills", "threadmill", "bin", file),
    // (rr5: the legacy `~/.claude/skills/traktor/bin` farm entry is gone with the symlinks it probed)
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

// Run an existing bin with `node <bin> <args>` in a given cwd (and/or with LEDGER_BEATS_DIR set).
// Never throws — returns {ok, code, stdout, stderr, missing} so every route can degrade to JSON.
function runBin(name, args, { cwd, env } = {}) {
  const bin = binPath(name);
  if (!bin) return { ok: false, missing: true, code: 127, stdout: "", stderr: `${name} not found` };
  try {
    const r = spawnSync("node", [bin, ...args], {
      cwd: cwd || process.cwd(),
      encoding: "utf8",
      env: { ...process.env, ...(env || {}) },
      maxBuffer: 32 * 1024 * 1024,
    });
    return { ok: (r.status ?? 1) === 0, missing: false, code: r.status ?? 1, stdout: r.stdout || "", stderr: r.stderr || "" };
  } catch (e) {
    return { ok: false, missing: false, code: 1, stdout: "", stderr: String(e && e.message || e) };
  }
}

// ASYNC twin of runBin (the v6 performance fix). Same contract — resolves to {ok, code, stdout,
// stderr, missing} and NEVER rejects — but built on child_process.spawn so it does NOT block the
// Node event loop. spawnSync stalls every concurrent SSE poll / header read / config request behind
// one ~0.2s safe-table spawn; awaiting THIS in the request handlers lets those interleave instead.
// Shares binPath with the sync runBin and mirrors its cwd/env handling. The 32 MiB cap stands in for
// spawnSync's maxBuffer: once collected stdout+stderr crosses it we stop appending and kill the child
// (the child can't blow up the server's heap). Used by the request handlers ONLY — discovery-internal
// calls (resolveRemoteName, extraDiscoveryRoots) stay on the sync runBin (see discoverRuns memo note).
const MAX_OUTPUT_BYTES = 32 * 1024 * 1024;
function runBinAsync(name, args, { cwd, env } = {}) {
  const bin = binPath(name);
  if (!bin) return Promise.resolve({ ok: false, missing: true, code: 127, stdout: "", stderr: `${name} not found` });
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn("node", [bin, ...args], {
        cwd: cwd || process.cwd(),
        env: { ...process.env, ...(env || {}) },
      });
    } catch (e) {
      resolve({ ok: false, missing: false, code: 1, stdout: "", stderr: String(e && e.message || e) });
      return;
    }
    let stdout = "", stderr = "", outBytes = 0, errBytes = 0, capped = false, settled = false;
    const done = (code) => {
      if (settled) return;
      settled = true;
      resolve({ ok: (code ?? 1) === 0 && !capped, missing: false, code: code ?? 1, stdout, stderr });
    };
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (c) => {
      if (capped) return;
      outBytes += Buffer.byteLength(c, "utf8");
      if (outBytes > MAX_OUTPUT_BYTES) { capped = true; stderr += "\n[output capped at 32MiB]"; try { child.kill(); } catch { /* gone */ } return; }
      stdout += c;
    });
    child.stderr.on("data", (c) => {
      if (capped) return;
      errBytes += Buffer.byteLength(c, "utf8");
      if (errBytes > MAX_OUTPUT_BYTES) { capped = true; stderr += "\n[output capped at 32MiB]"; try { child.kill(); } catch { /* gone */ } return; }
      stderr += c;
    });
    // Never reject — a spawn error (ENOENT etc.) resolves to the same failure shape spawnSync's catch did.
    child.on("error", (e) => { if (!settled) { settled = true; resolve({ ok: false, missing: false, code: 1, stdout, stderr: stderr || String(e && e.message || e) }); } });
    child.on("close", (code) => done(code));
  });
}

// ================================================================================================
// discoverRuns() — THE AGGREGATOR SEAM.
// ------------------------------------------------------------------------------------------------
// This is the single pluggable resolver the whole panel funnels run-discovery through. It scans a
// set of ROOTS for `.ledger/` dirs (the durable, git-backed source of truth — a run can live with a
// `.ledger/` and NO /tmp beats and NO run.json, e.g. an idle/finished run or a fresh worktree), and
// keys each by a stable hash of its absolute worktree path so the dozens of worktrees of one repo
// (4 familyhub worktrees, superset worktrees with no remote) never collapse into a single row.
//
// It ALSO surfaces legacy /tmp/claude/ledger beat dirs that have NO matching `.ledger/` as
// origin:"beats-only" rows (the Archive lane) so an old run is never silently dropped, and matches a
// /tmp beats dir to a `.ledger/` run by repo-basename to attach `beats_dir` (liveness) when present.
//
// This function is deliberately isolated so a future version can fan out to remote / shared git
// repos (a multi-machine aggregator) WITHOUT any route below having to change — they all consume the
// list of {key, repo, branch, worktree, safe_path, beats_dir?, run_json_path?, origin} it returns.
//
// LEDGER_BEATS_DIR (when set) pins us to a SINGLE run's beats dir (the same override the other bins
// honor) as a fast path. Discovery is bounded (depth-capped, skips node_modules/.git/etc.) and
// cheap — at ~30 runs each git probe is sub-ms and the result is not memoized (cwd-stable callers
// already cache where it matters).
// ================================================================================================
// The base /tmp/claude dir (CLAUDE_TMP_ROOT overrides it, for hermetic tests). The beat tier lives
// under <base>/safe (new, preferred) and <base>/ledger (legacy, read-both during the rename).
function beatsBase() {
  const root = process.platform === "win32" ? path.join(os.tmpdir(), "claude") : "/tmp/claude";
  return process.env.CLAUDE_TMP_ROOT || root;
}
// READ-BOTH: the new /safe root is primary; the legacy /ledger root is still scanned so in-flight
// runs that write under /ledger stay visible. Returns [safeRoot, ledgerRoot].
function beatsRoots() {
  return [path.join(beatsBase(), "safe"), path.join(beatsBase(), "ledger")];
}
// Back-compat single-root accessor: the PRIMARY (new) beats root. Kept for the log line + any caller
// that only needs the canonical root name.
function beatsRoot() {
  return path.join(beatsBase(), "safe");
}
// Resolve ONE run-slug's beats dir read-both: prefer <base>/safe/<slug>, else fall back to an
// in-flight run's <base>/ledger/<slug> (mirrors the writers' beatsDir() so the panel reads exactly
// where the run writes). Returns the /safe path when neither exists (the canonical new location).
function beatsDirFor(slug) {
  const [safeRoot, ledgerRoot] = beatsRoots();
  const safeDir = path.join(safeRoot, slug);
  const ledgerDir = path.join(ledgerRoot, slug);
  if (!fs.existsSync(safeDir) && fs.existsSync(ledgerDir)) return ledgerDir;
  return safeDir;
}

// The stable, globally-unique id for a run: first 12 hex of sha256(absolute worktree path). The only
// id that distinguishes the many worktrees of one repo (and superset worktrees with no git remote).
function runKey(worktreeAbs, discriminator = "") {
  // The key must be UNIQUE PER RUN, not per worktree. A coordination record is re-keyed to its
  // feature worktree for display (0103-A), and every coordination worktree of one repo resolves to
  // the SAME main clone — so keying on the worktree alone collapses N concurrent runs of a repo into
  // one and the discovery dedup silently drops all but the first. The discriminator (the record's
  // own path, or its run_id) keeps identity readable and the key distinct.
  const seed = discriminator ? `${path.resolve(worktreeAbs)}\u0000${discriminator}` : path.resolve(worktreeAbs);
  return crypto.createHash("sha256").update(seed).digest("hex").slice(0, 12);
}

// Default discovery roots (the panel.discovery_roots knob can extend them). `~` expands to homedir.
function defaultDiscoveryRoots() {
  const home = os.homedir();
  return [path.join(home, "projects"), path.join(home, ".superset", "worktrees")];
}

// Read extra discovery roots from the panel.discovery_roots config knob, ONCE (it is a panel-level
// setting, not per-run). Best-effort via panel-config.mjs --get in the server's own cwd; a missing
// knob / missing CLI / null value → no extras (never blocks discovery). Cached for the process.
let _extraRoots;
function extraDiscoveryRoots() {
  if (_extraRoots !== undefined) return _extraRoots;
  _extraRoots = [];
  try {
    const r = runBin("panel-config", ["--get", "panel.discovery_roots"]);
    if (r.ok && r.stdout && r.stdout.trim()) {
      const val = JSON.parse(r.stdout);
      if (Array.isArray(val)) {
        _extraRoots = val.filter((x) => typeof x === "string" && x.trim())
          .map((x) => x.startsWith("~") ? path.join(os.homedir(), x.slice(1)) : x);
      }
    }
  } catch { /* knob absent / unparseable — built-in default only */ }
  return _extraRoots;
}

// Bounded recursive scan of one root for `.ledger/` dirs. Depth-capped (≈5 levels — enough to reach
// <root>/<repo>-worktrees/<slug>/.ledger), skips heavy/irrelevant dirs, and tolerates unreadable
// dirs. Every readdir is wrapped — an EACCES on one subtree never aborts the whole scan.
const DISCOVERY_SKIP = new Set([
  "node_modules", ".git", ".next", "dist", "build", "out", "vendor", "target",
  ".cache", ".venv", "DerivedData", "Pods", ".gradle", ".terraform",
]);
const DISCOVERY_MAX_DEPTH = 5;
function scanLedgerDirs(root, depth, acc) {
  if (depth > DISCOVERY_MAX_DEPTH) return;
  let ents;
  try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch { return; }
  const dirs = new Set();
  for (const e of ents) if (e.isDirectory()) dirs.add(e.name);
  // The Sejf's own COORDINATION worktree — `<project>-worktrees/_safe` (legacy `_ledger`/`_hub`) — now
  // HOLDS THE RECORD (decision 0103-A): under the dedicated-branch model (f1) the raw safe lives on a
  // never-pushed local `safe` branch checked out in `_safe`, so the run's OWN feature worktree no longer
  // contains a `.safe/`. The old code SKIPPED this dir as a phantom run; that skip now FLIPS — the
  // `.safe/` inside `_safe` IS where we read the record. The phantom-run problem it guarded against (a
  // bare "familyhub > _safe · 9 peasants" row) is instead solved downstream in safeRunRecord, which
  // re-keys this record to its FEATURE run (the main clone, via `--git-common-dir`) and NEVER surfaces
  // `_safe` itself as a run. So we no longer return early here: we collect the record exactly like any
  // other worktree, then keep recursing (a coordination worktree has no child runs, but the walk is cheap
  // and the SKIP/dotdir filters below already bound it).
  // Read-both, PREFER .safe: discover the new .safe/ and the legacy .ledger/ so old + new runs both
  // surface through the transition. A worktree with BOTH is half-migrated — push ONLY .safe (the
  // per-run resolver + writers prefer it), so the panel doesn't bind a run to the stale .ledger/ (both
  // dirs share the same runKey = hash of this parent, and the discovery dedup keeps the first pushed).
  if (dirs.has(".safe")) acc.push(path.join(root, ".safe"));
  else if (dirs.has(".ledger")) acc.push(path.join(root, ".ledger"));
  for (const name of dirs) {
    if (name === ".safe" || name === ".ledger") continue; // handled above (preferred one pushed)
    if (DISCOVERY_SKIP.has(name)) continue;
    if (name.startsWith(".")) continue; // skip other dotdirs
    try { scanLedgerDirs(path.join(root, name), depth + 1, acc); } catch { /* unreadable subtree */ }
  }
}

// git helper for discovery — returns the trimmed stdout of a successful `git -C <dir> …`, else null.
// Never throws; tolerates a non-repo / missing git.
function gitOut(dir, args) {
  try {
    const r = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8" });
    if ((r.status ?? 1) === 0) { const s = (r.stdout || "").trim(); return s || null; }
  } catch { /* git unavailable / not a repo */ }
  return null;
}

// The PROJECT (repo) a worktree belongs to — the canonical name the UI shows, distinct from the
// branch/worktree. For a linked worktree, `git rev-parse --show-toplevel` returns the WORKTREE path
// (e.g. .../finalize-payments-process), NOT the project — so we must look past it. Order:
//   1) the remote URL basename (familyhub, hooper-api, ejajowanie) — the true project name;
//   2) the git-common-dir's parent basename (the main repo's dir, e.g. .../familyhub/.git → familyhub);
//   3) the path segment before a `*-worktrees/` or `worktrees/` ancestor;
//   4) the worktree basename (last resort).
// A worktree's PROJECT name is derived from up to ~4 git/panel-config spawns and is immutable for a
// fixed worktree path (the remote, the git-common-dir, the worktrees/ ancestor don't change under a
// path). At ~28 runs these spawns are ~half of discovery's cold cost, so cache them for the process
// lifetime keyed on the absolute worktree path. (Discovery's own ~3s TTL memo handles within-window
// reuse; this persistent cache also pays off across memo expiries and one-off pickRun calls.)
const _projectNameCache = new Map();
function projectName(worktree) {
  if (!worktree) return null;
  const ck = path.resolve(worktree);
  if (_projectNameCache.has(ck)) return _projectNameCache.get(ck);
  const name = projectNameUncached(worktree);
  _projectNameCache.set(ck, name);
  return name;
}
function projectNameUncached(worktree) {
  if (!worktree) return null;
  // 1) remote URL basename
  const remote = resolveRemoteName(worktree);
  const url = remote && gitOut(worktree, ["remote", "get-url", remote]);
  if (url) {
    const m = url.replace(/\.git$/, "").match(/([^/:]+?)\/?$/);
    if (m && m[1]) return m[1];
  }
  // 2) git-common-dir → the main repo's .git lives in the project dir
  const common = gitOut(worktree, ["rev-parse", "--git-common-dir"]);
  if (common) {
    // common is e.g. /Users/m/projects/familyhub/.git → project dir is its parent
    const abs = path.isAbsolute(common) ? common : path.resolve(worktree, common);
    const projDir = path.basename(path.dirname(abs.replace(/\/\.git\/?$/, "/.git")));
    if (projDir && projDir !== ".git") return projDir;
  }
  // 3) path segment before a worktrees/ ancestor (…/familyhub/<wt>, …/familyhub/<wt>-worktrees/_ledger)
  const seg = worktree.match(/\/([^/]+)\/[^/]+-worktrees\/[^/]+\/?$/) || worktree.match(/\/([^/]+)\/[^/]+\/?$/);
  if (seg && seg[1] && seg[1] !== "worktrees") return seg[1];
  // 4) last resort
  return path.basename(worktree) || null;
}

// The coordination-worktree basenames whose `.safe/`/`.ledger/` is the RECORD, not a run with work:
// `_safe` (new), legacy `_ledger`, legacy `_hub`.
const COORD_WORKTREE_BASES = new Set(["_safe", "_ledger", "_hub"]);

// When a record is discovered inside a coordination worktree (`<project>-worktrees/_safe`), the run it
// belongs to is NOT that worktree — it is the FEATURE run whose work lives in the main clone checked
// out on run.json's base_branch (decision 0103-A: "attached to the run keyed by run.json's feature
// worktree/branch — never surface `_safe` itself as a run"). The main clone is the parent of the SHARED
// git dir (`git --git-common-dir` from `_safe` → `<main-clone>/.git`), which is the same shared `.git`
// every worktree of the repo points at. Returns the absolute feature-worktree path, or null when it
// can't be resolved (caller then falls back to treating the worktree path as-is). `_safe` sits at
// `<main-clone>/../<repo>-worktrees/_safe`, so the common-dir's CONTAINING dir IS that main clone — the
// one worktree that carries the run's base_branch.
function featureWorktreeForCoordRecord(coordWorktree) {
  const common = gitOut(coordWorktree, ["rev-parse", "--path-format=absolute", "--git-common-dir"])
    || gitOut(coordWorktree, ["rev-parse", "--git-common-dir"]);
  if (!common) return null;
  let abs = path.isAbsolute(common) ? common : path.resolve(coordWorktree, common);
  abs = abs.replace(/\/+$/, ""); // trim trailing slash
  // common-dir is the SHARED git dir `<main-clone>/.git` → the main clone is the directory CONTAINING
  // it (dirname). Tolerate a value that doesn't end in `.git` (already a dir path) by using it as-is.
  const mainClone = /\/\.git$/.test(abs) ? path.dirname(abs) : abs;
  if (!mainClone || path.resolve(mainClone) === path.resolve(coordWorktree)) return null;
  return mainClone;
}

// Build a run record from a discovered `.ledger/` path. worktree = its parent dir; project (the repo
// name) + branch via git (best-effort, sane fallbacks); key = hash of the absolute worktree path.
// COORDINATION-WORKTREE RE-KEY (0103-A): when `safePath` lives inside a `_safe`/`_ledger`/`_hub`
// worktree, the record IS there but the run's DISPLAY IDENTITY (worktree/branch/project) comes from
// the FEATURE worktree — resolved as the MAIN CLONE via `--git-common-dir`, NOT via run.json's
// base_branch (an earlier comment here claimed base_branch and was wrong) — so the dashboard
// attaches the record to the real run and never shows a phantom `_safe` row. `safe_path` still points
// at where the record actually lives (the `_safe` worktree's checked-out dir).
function safeRunRecord(safePath) {
  let worktree = path.dirname(safePath);
  // Re-key a record found in a coordination worktree to its feature run (the main clone).
  let coordOrigin = null;
  if (COORD_WORKTREE_BASES.has(path.basename(worktree))) {
    const feature = featureWorktreeForCoordRecord(worktree);
    if (feature) {
      coordOrigin = path.dirname(safePath); // where the record actually lives — the key's discriminator
      worktree = feature; // identity now derives from the feature worktree; safe_path stays put
    }
  }
  const toplevel = gitOut(worktree, ["rev-parse", "--show-toplevel"]);
  const project = projectName(worktree); // the real repo/project name (familyhub, hooper-api, …)
  const repo = path.basename(toplevel || worktree) || "run"; // worktree-ish slug, kept for back-compat keys
  let branch = gitOut(worktree, ["rev-parse", "--abbrev-ref", "HEAD"]);
  if (branch === "HEAD" || !branch) branch = null; // detached / non-repo → no usable branch name
  const run_json = path.join(safePath, "run.json");
  let run_json_path = null;
  try { if (fs.existsSync(run_json)) run_json_path = run_json; } catch { /* unreadable */ }
  // RUN IDENTITY (decision 1701) + the run's OWN beat tier (decision 1700), both read from the same
  // one-shot parse of run.json. Before this, the panel read run.json for nothing but its existence:
  // `run_id` had zero occurrences in this file, and `local_beats_dir` — the per-run escape hatch that
  // safe-table.mjs:130, safe-beat.mjs:79, safe-run.mjs:58 and safe-write.mjs:427 all honour — had
  // zero as well, making the panel the only reader in the toolchain that ignored it. Never throws:
  // an absent/unreadable/garbage run.json leaves both null (the row still renders, keyed and located).
  let run_id = null, local_beats_dir = null;
  if (run_json_path) {
    try {
      const rj = JSON.parse(fs.readFileSync(run_json_path, "utf8"));
      if (rj && typeof rj.run_id === "string" && rj.run_id.trim()) run_id = rj.run_id.trim();
      if (rj && typeof rj.local_beats_dir === "string" && rj.local_beats_dir.trim()) local_beats_dir = rj.local_beats_dir.trim();
    } catch { /* unreadable / not JSON — identity falls back to record_path */ }
  }
  return {
    key: runKey(worktree, coordOrigin || ""),
    project,
    repo,
    branch,
    worktree,
    // DISCRIMINATOR (decision 1701). After #39 two coordination records of one repo produce two rows
    // whose project/repo/branch/worktree/origin are IDENTICAL — only `key` differs, and a 12-hex
    // prefix names nothing a human recognises. `run_id` is the name the run already calls itself in
    // run.json and in every handoff; `record_path` is the dir the record actually lives in, always
    // present and always distinct (it is also #39's key seed), so the fallback never fails.
    run_id,
    record_path: path.dirname(safePath),
    safe_path: safePath,
    run_json_path,
    local_beats_dir,   // the run's own beat tier, when it declares one (precedence over the shared dir)
    beats_dir: null,   // attached below — local_beats_dir first, else the repo-keyed shared tier
    origin: "safe",
  };
}

// TTL memo for the whole discovery pass. Discovery is the real cost once safe-table is off the hot
// path: the bounded disk walk (~0.5s at ~28 runs) + ~4 `git` spawns per run in projectName/
// safeRunRecord, and it BLOCKS the event loop (spawnSync). What it returns — which .ledger/ dirs
// exist, their keys/project/branch/beats attachment — is STRUCTURAL and changes only when a run is
// created/removed (rare relative to dashboard interaction), so we memoize it for ~15s. A brand-new run
// surfaces within 15s; in exchange every pickRun / SSE poll / lazy-detail call and the /api/runs list
// build hit a sub-ms warm memo instead of re-walking the disk. The VOLATILE per-run data — agent
// statuses/counts (/api/runs) and full rows (/api/ledger/run) — is NOT cached here: those routes read
// agents/*.json (and safe-table) live off the cached structural list, so state stays fresh on its
// own shorter cadence (RUNS_TTL_MS = 3s). Keyed on the LEDGER_BEATS_DIR override (the one input that
// changes the shape); a single pin re-derives cheaply. Callers treat the list as immutable (apiSafeSnapshot /
// computeRunsList map it to fresh objects; the LEDGER_BEATS_DIR fast path returns its own fresh record).
const DISCOVER_TTL_MS = 30000; // m-push-2: widened 15s→30s to match the hub's 30s backstop (the rare re-scan that catches new/resurrected runs); the live fs.watch carries real-time changes between refreshes
let _discoverMemo = null; // { at:<ms>, key:<string>, runs:[…] }
function discoverRuns() {
  const memoKey = process.env.SAFE_BEATS_DIR || process.env.LEDGER_BEATS_DIR || "";
  const now = Date.now();
  if (_discoverMemo && _discoverMemo.key === memoKey && now - _discoverMemo.at <= DISCOVER_TTL_MS) {
    return _discoverMemo.runs;
  }
  const runs = discoverRunsUncached();
  _discoverMemo = { at: now, key: memoKey, runs };
  return runs;
}

function discoverRunsUncached() {
  // FAST PATH: a single-run pin via the shared override env (used by single-ticket sessions).
  // SAFE_BEATS_DIR preferred, LEDGER_BEATS_DIR kept as fallback (the same precedence the bins use).
  if (process.env.SAFE_BEATS_DIR || process.env.LEDGER_BEATS_DIR) {
    const beats_dir = process.env.SAFE_BEATS_DIR || process.env.LEDGER_BEATS_DIR;
    // Prefer a real .safe/ (then legacy .ledger/) next to the pinned beats' repo so we still get
    // key/branch/worktree (read-both, .safe wins).
    const self = process.cwd();
    const safePath = (() => {
      try {
        const top = gitOut(self, ["rev-parse", "--show-toplevel"]) || self;
        for (const d of [".safe", ".ledger"]) {
          const lp = path.join(top, d);
          if (fs.existsSync(lp)) return lp;
        }
        return null;
      } catch { return null; }
    })();
    if (safePath) {
      const rec = safeRunRecord(safePath);
      rec.beats_dir = beats_dir;
      rec.origin = "safe";
      return [rec];
    }
    const repo = path.basename(beats_dir.replace(/[\\/]+$/, "")) || "run";
    return [{
      key: runKey(beats_dir), repo, branch: null, worktree: null,
      run_id: null, record_path: null, local_beats_dir: null, // no record → nothing to be identified by
      beats_dir, safe_path: null, run_json_path: null, origin: "beats-only",
    }];
  }

  // 1) Scan every root for `.safe/`/`.ledger/` dirs → one run per dir.
  // SAFE_DISCOVERY_ROOTS (hermetic-test seam, same idea as CLAUDE_TMP_ROOT): when set, it REPLACES
  // both the built-in defaults and the panel.discovery_roots config extras, so the selftest can pin
  // discovery to a scratch fixture tree without seeing (or heating on) the machine's real runs.
  const rootsOverride = process.env.SAFE_DISCOVERY_ROOTS;
  const roots = rootsOverride
    ? rootsOverride.split(path.delimiter).map((s) => s.trim()).filter(Boolean)
    : [...defaultDiscoveryRoots(), ...extraDiscoveryRoots()];
  const ledgerDirs = [];
  for (const root of roots) scanLedgerDirs(root, 0, ledgerDirs);
  const runs = [];
  const seenKeys = new Set();
  for (const lp of ledgerDirs) {
    const rec = safeRunRecord(lp);
    if (seenKeys.has(rec.key)) continue; // a root listed twice / overlapping roots
    seenKeys.add(rec.key);
    runs.push(rec);
  }

  // 2a) BEAT TIER, PRECEDENCE 1 (decision 1700): the run record's OWN `local_beats_dir`. This is the
  //     precedence every other reader in the toolchain already applies (safe-table.mjs:130,
  //     safe-beat.mjs:79, safe-run.mjs:58, safe-write.mjs:427) and the panel was the only one
  //     ignoring it. A run that declares its own tier is never subject to the repo-basename guess
  //     below — which is also the ONE per-run answer available when two runs of a repo would
  //     otherwise share (and interleave in) a single slug-keyed dir (decision 1704, deferred).
  for (const r of runs) {
    if (r.origin !== "safe" || r.beats_dir || !r.local_beats_dir) continue;
    try { if (fs.statSync(r.local_beats_dir).isDirectory()) r.beats_dir = r.local_beats_dir; } catch { /* declared but absent — fall through to the shared tier */ }
  }

  // 2b) Attach /tmp beats dirs to safe runs by repo-basename (liveness), and keep the orphans
  //    (no matching .safe/.ledger/) as legacy origin:"beats-only" rows (the Archive lane).
  //    READ-BOTH: scan BOTH the new <base>/safe and the legacy <base>/ledger roots, merge, and dedup
  //    by slug (prefer safe) so a run present under EITHER root surfaces exactly once.
  //    EVERY MATCHING ROW, NOT THE FIRST (decision 1700). This used to be
  //    `runs.find((r) => … && !r.beats_dir)` — first-match-wins — which was harmless only while a
  //    repo could produce exactly one row. Since #39 un-collapsed the records, rows 2..N of a repo
  //    kept `beats_dir: null`, and a null beats_dir is load-bearing: no beat credit in scanAgents
  //    (so every `working` agent tallies DEAD), no needs-you, no SSE watch or tail, no confer list,
  //    no metrics, no inbox. A live run therefore rendered as a dead one — and a dead row invites
  //    POST /api/runs/archive, which USED TO delete the beat tier by slug, i.e. the tier the OTHER,
  //    live run was still writing (backlog 20260909-2300, closed: the route now resolves ONE run and
  //    scopes a shared tier to that run's own beat files). Fanning the shared tier out to every safe
  //    row of the repo is the only option under which a live run of a multi-run repo reads live.
  const seenSlugs = new Set();
  for (const beatsRootDir of beatsRoots()) {
    let beatEntries;
    try { beatEntries = fs.readdirSync(beatsRootDir, { withFileTypes: true }); } catch { beatEntries = []; }
    for (const e of beatEntries) {
      if (!e.isDirectory()) continue;
      const slug = e.name;
      if (seenSlugs.has(slug)) continue;   // already handled from the preferred (safe) root
      seenSlugs.add(slug);
      const beats_dir = beatsDirFor(slug);  // read-both: the /safe dir wins, else this /ledger one
      // Attach to EVERY safe run of this repo that has no beats yet (a run that declared its own
      // local_beats_dir in 2a keeps it — the record's answer outranks the repo-basename guess).
      const matches = runs.filter((r) => r.origin === "safe" && r.repo === slug);
      if (matches.length) {
        for (const m of matches) if (!m.beats_dir) m.beats_dir = beats_dir;
        continue; // attached to at least one run → not an orphan
      }
      // Orphan beats dir → legacy run.
      runs.push({
        key: runKey(beats_dir), repo: slug, branch: null, worktree: null,
        run_id: null, record_path: null, local_beats_dir: null, // no record → nothing to be identified by
        beats_dir, safe_path: null, run_json_path: null, origin: "beats-only",
      });
    }
  }
  return runs;
}

// ---- run targeting -----------------------------------------------------------------------------
// The absolute worktree path of the repo the SERVER itself was launched in (via `git rev-parse`), so
// that with no explicit ?repo= / run key we default to "the run for the repo I'm running in" rather
// than an alphabetical first. Cached (the server's cwd doesn't change). Null when not in a git repo.
let _selfWorktree;
function selfWorktree() {
  if (_selfWorktree !== undefined) return _selfWorktree;
  _selfWorktree = gitOut(process.cwd(), ["rev-parse", "--show-toplevel"]); // trimmed-or-null, never throws
  return _selfWorktree;
}
// Back-compat: the repo BASENAME of the server's own worktree (some callers still reason in slugs).
function selfRepoSlug() {
  const wt = selfWorktree();
  return wt ? path.basename(wt) : null;
}

// Two paths naming the same place. Uses the same realpath-then-resolve canonicalization the confer
// join already relies on (canonPath, declared below — function declarations hoist), so a record_path
// given as `/tmp/x` still matches one discovered as `/private/tmp/x` on macOS.
function samePath(a, b) {
  const ca = canonPath(a), cb = canonPath(b);
  return !!ca && !!cb && ca === cb;
}

// AMBIGUITY REPORT (decision 1701). A repo basename that matches more than one run is not a target —
// it is a question. `pickRun` refuses it rather than picking `matches[0]`, and records WHY here so
// the route that asked can say something better than "unknown repo": three writes (sendThread,
// broadcastSave, apiPlanApprove) and one delete (archiveOneRun) resolve through this selector, and a
// silent arbitrary pick sends a message to, or archives, whichever run happened to sort first.
// Keyed by the argument, and every fresh resolution of that argument supersedes its own last
// verdict — so a report never outlives the ambiguity that produced it. Bounded by the number of
// distinct ?repo= values the server is ever asked for.
const _pickAmbiguity = new Map(); // keyOrRepo -> { at, candidates:[{key, run_id, record_path, branch}] }
const _pickAmbiguityWarned = new Set(); // one stderr line per argument, not one per request
function pickAmbiguityFor(keyOrRepo) { return (keyOrRepo && _pickAmbiguity.get(keyOrRepo)) || null; }
// The error body every `!run` site can hand back: precise when the target was ambiguous, the old
// "unknown repo" when it genuinely is not discovered.
function noRunError(keyOrRepo) {
  const amb = pickAmbiguityFor(keyOrRepo);
  if (amb) {
    return `ambiguous target '${keyOrRepo}' — ${amb.candidates.length} runs of that repo are discovered; `
      + `name one by run_id, record_path or key: ${amb.candidates.map((c) => c.run_id || c.record_path || c.key).join(", ")}`;
  }
  return keyOrRepo ? `unknown repo '${keyOrRepo}'` : "no run discovered on this machine";
}

// THE single run selector every run-targeting route funnels through. `keyOrRepo` resolves by, in
// order: the stable run `key` (the globally-unique id — prefer it), then the run's own `run_id`,
// then its `record_path`, then a `repo` basename. With nothing given we default to the run whose
// worktree IS the server's own cwd, then the first run with a .ledger/, then the first run at all.
//   1. an explicit key (hash) → that exact run, or null if unknown
//   2. an explicit run_id (decision 1701) → the run that calls ITSELF that, in run.json
//   3. an explicit record_path (decision 1701) → the run whose record lives at that path
//   4. an explicit repo basename → that repo's run (preferring one whose worktree matches our cwd),
//      and REFUSED as ambiguous when more than one run of that repo is discovered
//   5. no arg → the run whose worktree matches the server's OWN cwd, if discovered
//   6. else → the first discovered run that has a .ledger/ on disk
//   7. else → the first discovered run (may have no .ledger/)
//
// Why 2-4 exist: before #39 a repo produced exactly one row, so a basename WAS a run and
// `matches[0]` was the only match. After it, two coordination records of one repo yield two rows
// whose project/repo/branch/worktree/origin are identical — a basename no longer names a run, and
// `matches[0]` silently resolved to an arbitrary one at 14 route call sites. The discriminator the
// row now carries is what makes the basename case answerable, and where it cannot be answered the
// selector says so instead of guessing.
function pickRun(keyOrRepo) {
  const runs = discoverRuns();
  if (keyOrRepo) {
    _pickAmbiguity.delete(keyOrRepo); // a fresh resolution supersedes any earlier verdict
    const byKey = runs.find((r) => r.key === keyOrRepo);
    if (byKey) return byKey;
    // The run's own name for itself (run.json `run_id`) — the label a human reads in every handoff.
    const byRunId = runs.filter((r) => r.run_id === keyOrRepo);
    if (byRunId.length === 1) return byRunId[0];
    // The record's own location — always present on a `safe` row and always distinct. Only an
    // ABSOLUTE path is treated as one: a bare basename must never be resolved against the server's
    // own cwd, and this branch is reachable in-process only anyway (every id-bearing route runs the
    // ID_TRAVERSAL guard first, which rejects a value carrying a path separator).
    if (path.isAbsolute(keyOrRepo)) {
      const byRecord = runs.filter((r) => r.record_path && samePath(r.record_path, keyOrRepo));
      if (byRecord.length === 1) return byRecord[0];
    }
    // Fall back to repo basename. Our own cwd narrows the matches — but only when it narrows them
    // to ONE. Before #39 that preference was a real tie-break; after it, every row of a repo carries
    // the SAME (re-keyed) worktree, so "prefer the row whose worktree is my cwd" silently selected
    // the first of N identical candidates — the arbitrary pick, one level further in.
    const all = runs.filter((r) => r.repo === keyOrRepo);
    const selfWt = selfWorktree();
    const mine = selfWt ? all.filter((r) => r.worktree && samePath(r.worktree, selfWt)) : [];
    const matches = mine.length ? mine : all;
    if (matches.length) {
      if (matches.length === 1) return matches[0];
      // More than one run of this repo and nothing to choose between them: REPORT, never pick.
      // A run_id collision (byRunId.length > 1) lands here too — same class, same refusal.
      const candidates = matches.map((r) => ({ key: r.key, run_id: r.run_id ?? null, record_path: r.record_path ?? null, branch: r.branch ?? null }));
      _pickAmbiguity.set(keyOrRepo, { at: Date.now(), candidates });
      if (!_pickAmbiguityWarned.has(keyOrRepo)) {
        _pickAmbiguityWarned.add(keyOrRepo);
        console.error(`threadmill-panel: AMBIGUOUS run target '${keyOrRepo}' — ${candidates.length} runs of this repo are discovered `
          + `(${candidates.map((c) => c.run_id || c.record_path || c.key).join(" | ")}); refusing to pick one. `
          + `Pass ?repo=<run_id|record_path|key>.`);
      }
      return null;
    }
    return null;
  }
  const selfWt = selfWorktree();
  if (selfWt) {
    const mine = runs.find((r) => r.worktree && path.resolve(r.worktree) === path.resolve(selfWt));
    if (mine) return mine;
  }
  return runs.find((r) => r.safe_path) || runs[0] || null;
}

// Resolve a run's base branch (the field safe-write.mjs needs as LEDGER_BASE), falling back
// through a chain so a run WITHOUT a run.json (e.g. the `threadmill` run, any Auto-in-session run)
// still resolves a usable base instead of dead-ending at 400:
//   1. the run's run.json base_branch (the original, authoritative source — kept first);
//   2. env LEDGER_BASE, when set;
//   3. the run's repo's actual default branch, detected via git in the run's worktree: the resolved
//      remote's <remote>/HEAD short name (R7 — remote is a setting, not hardcoded), else current branch;
//   4. final fallback "main".
// Returns null ONLY when every source fails (no run.json/base, no env, AND no on-disk git repo) —
// rare, and the only case the callers still surface as the structured base-branch error.
// R7 — the git remote is a SETTING, never hardcoded "origin". A repo can name its remote `gh`, `bb`,
// etc. (verified: every familyhub/superset worktree uses `gh`). Resolve the remote NAME for a repo,
// in order: the project.remote config knob (panel-config.mjs --get, run in the repo dir, or field.yml
// when the CLI is absent) → the repo's single configured remote (first `git remote` line) → "origin".
function resolveRemoteName(repoDir) {
  if (!repoDir) return "origin";
  // 1) project.remote via panel-config (run in the repo so it reads THAT repo's field.yml).
  try {
    const r = runBin("panel-config", ["--get", "project.remote"], { cwd: repoDir });
    if (r.ok && r.stdout && r.stdout.trim()) {
      const val = JSON.parse(r.stdout);
      if (typeof val === "string" && val.trim()) return val.trim();
    }
  } catch { /* knob/CLI absent — try field.yml directly */ }
  // 2) field.yml directly (no panel-config CLI), under project: remote: <name>.
  try {
    const fy = path.join(repoDir, "field.yml");
    if (fs.existsSync(fy)) {
      const text = fs.readFileSync(fy, "utf8");
      const m = text.match(/^\s*remote:\s*["']?([A-Za-z0-9._-]+)["']?\s*$/m);
      if (m && m[1] && m[1] !== "null") return m[1];
    }
  } catch { /* unreadable — fall through */ }
  // 3) the repo's single configured remote (first line of `git remote`).
  const remotes = gitOut(repoDir, ["remote"]);
  if (remotes) { const first = remotes.split("\n")[0].trim(); if (first) return first; }
  // 4) final fallback.
  return "origin";
}

function gitDefaultBranch(repoDir) {
  if (!repoDir) return null;
  const remote = resolveRemoteName(repoDir);
  // Prefer the remote's default branch (<remote>/HEAD → e.g. "gh/main"); strip the remote prefix.
  const head = gitOut(repoDir, ["symbolic-ref", "--short", `refs/remotes/${remote}/HEAD`]);
  if (head) return head.replace(new RegExp(`^${remote}/`), "");
  // Else the repo's currently checked-out branch (detached HEAD reports "HEAD" — not a usable name).
  const ref = gitOut(repoDir, ["rev-parse", "--abbrev-ref", "HEAD"]);
  return ref && ref !== "HEAD" ? ref : null;
}
function resolveBase(run) {
  // 1. run.json's base branch (authoritative when present).
  if (run && run.run_json_path) {
    const rj = readJSON(run.run_json_path);
    if (rj) {
      // ONE key (rr5 closed the transition alias): the orchestrator block is `threadmill:`. A
      // pre-rebrand record is not read here — safe-write names the one-command migration for it.
      const rjOrch = rj.threadmill || null;
      const fromRunJson = rj.base_branch || (rjOrch && rjOrch.base_branch) || null;
      if (fromRunJson) return fromRunJson;
    }
  }
  // 2. env LEDGER_BASE.
  if (process.env.LEDGER_BASE && process.env.LEDGER_BASE.trim()) return process.env.LEDGER_BASE.trim();
  // 3. the repo's actual default branch (detected from the run's worktree, when on disk). The
  //    remote name is resolved as a SETTING inside gitDefaultBranch (R7) — never hardcoded "origin".
  const repoDir = run ? (run.worktree || (run.safe_path ? path.dirname(run.safe_path) : null)) : null;
  const fromGit = gitDefaultBranch(repoDir);
  if (fromGit) return fromGit;
  // 4. final fallback.
  return "main";
}

// ---- small helpers -----------------------------------------------------------------------------
function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
}
function safeReadDir(dir) {
  try { return fs.readdirSync(dir); } catch { return []; }
}
function readTurns(jsonlFile) {
  try {
    return fs.readFileSync(jsonlFile, "utf8").trim().split("\n").filter(Boolean)
      .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".map": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

const PLACEHOLDER_HTML = `<!-- placeholder shell — panel/index.html not built yet (m2 owns it) -->
<main style="font:14px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;max-width:42rem;margin:3rem auto;padding:0 1rem;color:#ddd;background:#111">
  <h1>Threadmill Control Panel</h1>
  <p>The server is up. The UI shell (<code>panel/index.html</code>) has not been built yet — milestone m2 owns it.</p>
  <p>Live API endpoints:</p>
  <ul>
    <li><a href="/api/runs">/api/runs</a> — light run list (state + counts; safe-table-free)</li>
    <li><a href="/api/confer/list">/api/confer/list</a> — active confers</li>
    <li><a href="/api/plan">/api/plan</a> — plan + decisions</li>
    <li><a href="/api/stream">/api/stream</a> — SSE event stream</li>
  </ul>
</main>`;

// ---- HTTP response helpers ---------------------------------------------------------------------
function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}
function sendText(res, status, type, body) {
  res.writeHead(status, {
    "Content-Type": type,
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}
function notFound(res, what) {
  sendJSON(res, 404, { error: "not found", what: what || null });
}

async function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(new Error("body too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
function parseJSONBody(text) {
  if (!text || !text.trim()) return {};
  try { return JSON.parse(text); } catch { return null; }
}

// ================================================================================================
// Static asset serving — from the sibling panel/ dir, read from disk. Never crashes on a missing
// asset: / falls back to an inline placeholder; any other missing asset is a small 404 JSON body.
// ================================================================================================
function serveStatic(req, res, pathname) {
  if (pathname === "/" || pathname === "/index.html") {
    const idx = path.join(PANEL_DIR, "index.html");
    let html;
    try { html = fs.readFileSync(idx, "utf8"); } catch { html = PLACEHOLDER_HTML; }
    return sendText(res, 200, CONTENT_TYPES[".html"], html);
  }
  // Serve flat files directly under panel/, plus locally-vendored fonts under the single fonts/
  // subdir (panel/fonts/<file>.woff2). Block traversal and any deeper nesting.
  const name = pathname.replace(/^\/+/, "");
  if (name.includes("\\") || name.includes("..")) return notFound(res, pathname);
  const isFont = /^fonts\/[A-Za-z0-9._-]+$/.test(name); // exactly one fonts/ level, safe charset
  if (name.includes("/") && !isFont) return notFound(res, pathname);
  const ext = path.extname(name).toLowerCase();
  if (!CONTENT_TYPES[ext]) return notFound(res, pathname);
  const abs = path.join(PANEL_DIR, name);
  let buf;
  try { buf = fs.readFileSync(abs); } catch { return notFound(res, pathname); }
  res.writeHead(200, { "Content-Type": CONTENT_TYPES[ext], "Content-Length": buf.length, "Cache-Control": "no-store" });
  res.end(buf);
}

// ================================================================================================
// /api/ledger — multi-run snapshot. For each discovered run, shell out to safe-table.mjs --json
// with cwd = run.worktree (so it resolves THAT run's .ledger/ and reads its agents/*.json — works
// even with zero /tmp beats) and LEDGER_BEATS_DIR pinned to the run's beats dir when one exists.
// Returns [{key, repo, branch, worktree, origin, run, rows[], …active-vs-archive fields}].
//
// BEATLESS FALLBACK: a run can have a `.ledger/agents/*.json` but no run.json and no /tmp beats (an
// idle/finished run, a fresh worktree). If safe-table yields no rows, we read agents/*.json
// directly into the same row keys so the run still shows its agents (beat_age_ms:null).
//
// Alongside {key, repo, branch, worktree, origin, run, rows} we add the fields the dashboard uses to
// split runs into "active" (shown by default) vs "archive" (collapsed):
//   stale                 — true when the run looks dead: it has NO live/working agent (no GREEN
//                           dot, no working status) AND its freshest beat is older than the run's
//                           own T_threadmill_dead threshold
//                           read; else DEFAULT_STALE_MS). A run with zero rows counts as stale.
//   freshest_beat_age_ms  — MIN beat_age_ms across the run's rows (the most-recently-active agent),
//                           or null when no row carries a numeric beat_age_ms.
//   agent_count           — number of rows.
//   live_count            — rows whose dot is GREEN.
//   dead_count            — rows whose dot is RED.
// Everything is null-tolerant (rows may lack dot / status / beat_age_ms).
// ================================================================================================
const DEFAULT_STALE_MS = 30 * 60 * 1000; // 30 min — fallback when the run reports no dead-threshold.

// Compute the active-vs-archive summary for one run's rows + thresholds. Pure + null-tolerant so it
// is trivially testable and never throws on a malformed table.
function runStaleSummary(rows, thresholds) {
  const list = Array.isArray(rows) ? rows : [];
  const agent_count = list.length;
  let live_count = 0, dead_count = 0;
  let freshest_beat_age_ms = null;
  let hasLive = false;
  for (const row of list) {
    if (!row || typeof row !== "object") continue;
    const dot = typeof row.dot === "string" ? row.dot.toUpperCase() : null;
    if (dot === "GREEN") live_count++;
    else if (dot === "RED") dead_count++;
    const status = typeof row.status === "string" ? row.status.toLowerCase() : "";
    // A run is "alive" if any agent is GREEN, or is in a non-idle working-ish state.
    if (dot === "GREEN" || /work|run|active|build|busy/.test(status)) hasLive = true;
    const age = typeof row.beat_age_ms === "number" && Number.isFinite(row.beat_age_ms) ? row.beat_age_ms : null;
    if (age != null && (freshest_beat_age_ms === null || age < freshest_beat_age_ms)) freshest_beat_age_ms = age;
  }
  // READ-BOTH on the threshold key, canonical first. safe-table.mjs emits this block, and rr1
  // renamed what it emits to T_threadmill_dead — a canonical-only reader here silently fell back to
  // DEFAULT_STALE_MS (30m) and archived runs on the wrong clock, with nothing failing. The legacy
  // spelling stays readable for a cached/older table; rr5 drops it.
  const dead = [thresholds && thresholds.T_threadmill_dead]
    .find((v) => typeof v === "number" && v > 0);
  const deadMs = dead === undefined ? DEFAULT_STALE_MS : dead;
  // Stale = no live/working agent AND (no rows, or the freshest beat is older than the dead threshold).
  const beatsOld = freshest_beat_age_ms === null || freshest_beat_age_ms > deadMs;
  const stale = !hasLive && beatsOld;
  return { stale, freshest_beat_age_ms, agent_count, live_count, dead_count };
}

// (m-res-2 pid collection is now folded into scanAgents() below — one pass produces both the status
// tally and the resource-attribution pids, carried on the cached run record. No separate re-read.)

// Read a run's .ledger/agents/*.json directly into safe-table-shaped rows. The BEATLESS fallback:
// used when safe-table.mjs yields no rows but agent files exist (no run.json, no /tmp beats). We
// surface only the fields we can know statically — beat_age_ms is null (no beats to age).
function rowsFromAgentFiles(safePath) {
  if (!safePath) return [];
  const agentsDir = path.join(safePath, "agents");
  const rows = [];
  for (const f of safeReadDir(agentsDir)) {
    if (!f.endsWith(".json")) continue;
    const ag = readJSON(path.join(agentsDir, f));
    if (!ag || !ag.id) continue;
    rows.push({
      dot: null,
      id: ag.id,
      milestone: ag.milestone || null,
      task: ag.current_task || ag.scope || "—",
      status: ag.status || "—",
      branch: ag.branch || null,
      worktree: ag.worktree || null,
      blocked_on: ag.blocked_on ? (ag.blocked_on.ref || ag.blocked_on.type) : null,
      // m-tree-1: a parent's light-trace sub-peasants live in beacon.subagents (beat tier, not a
      // git file per sub-peasant) — surface them so the chat tree can show + address them.
      subagents: ag.beacon ? ag.beacon.subagents : null,
      beat_age_ms: null,
    });
  }
  rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return rows;
}

// ================================================================================================
// /api/runs — THE FAST light list (the v5 performance fix). One light header per discovered run,
// computed WITHOUT spawning safe-table even once. Where the old /api/ledger spawned safe-table
// ~28× (one per run, ~0.19s each, serially, BLOCKING the event loop → 6.3s and a 58s page), this
// reads each run's .ledger/agents/*.json statuses DIRECTLY (cheap fs reads) and tallies them.
//
// Per-run shape: { key, project, branch, worktree, origin, state, counts:{working,done,dead,total} }.
//
// Status → bucket (per agent): working|blocked|pr_open → working; done|merged → done; else
// (idle, or any RED/stale/unknown) → dead.
// Run-level state (FINAL): active if working>0; else completed if ALL agents are done/merged
// (done===total && total>0); else dead (mixed/idle/abandoned, incl. zero-agent / beats-only runs).
//
// TTL-cached for ~3s (RUNS_TTL_MS) so the header counters + every SSE-driven re-read don't re-scan
// the disk on every request. The cache is whole-list (keyed on nothing) and invalidated by age.
// ================================================================================================
const RUNS_TTL_MS = 3000;
let _runsCache = null; // { at:<ms>, list:[…] }

// ================================================================================================
// m-res-1 — RESOURCE SAMPLER (the anti-heat way). The user wants to SEE resources (CPU/RAM/disk) per
// run + per agent + the whole machine + how heavy the dashboard ITSELF is — but sampling must not
// itself become a heat source. So: ONE shared, TTL-cached sample, computed lazily on /api/resources
// (request-driven, never a background timer — nothing samples when no one asks). Within the TTL the
// cached snapshot is returned with ZERO work. Machine + panel-self come from Node stdlib for free
// (os.loadavg / process.cpuUsage / process.memoryUsage — no spawn). Per-process CPU/RSS comes from a
// SINGLE `ps -axo pid,ppid,rss,%cpu,%mem,command` snapshot per tick (one cheap spawn covering all
// processes), grouped to a run by matching its worktree path in the process command. Disk is the
// slowest, so it's sampled on its own longer cadence and cached separately.
// ================================================================================================
const RES_TTL_MS = 6000;        // resource snapshot freshness (machine + per-process)
const RES_DISK_TTL_MS = 60000;  // disk is expensive (tree walk) → much slower cadence
let _resCache = null;           // { at, snapshot }
let _resDiskCache = new Map();  // runKey -> { at, bytes }
let _lastCpu = null;            // process.cpuUsage() baseline for the panel-self CPU% diff
let _lastCpuAt = 0;

// portable directory size for the sampler (du -s equivalent; never follows symlinks). Distinct from
// the existing recursive dirSizeBytes() — this is iterative + soft-capped so a giant worktree can't
// stall the resource sampler (it reports a partial size rather than walking forever).
function dirSizeCapped(absDir, cap = 200000) {
  let total = 0, seen = 0;
  const stack = [absDir];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (++seen > cap) return total; // soft cap: stop walking an enormous tree (report partial)
      const child = path.join(dir, e.name);
      if (e.isDirectory()) stack.push(child);
      else if (e.isFile()) { try { total += fs.lstatSync(child).size; } catch { /* vanished */ } }
    }
  }
  return total;
}

// ONE ps snapshot → array of {pid, ppid, rss_kb, cpu, mem, cmd}. One cheap spawn covering ALL procs.
function psSnapshot() {
  try {
    const r = spawnSync("ps", ["-axo", "pid=,ppid=,rss=,%cpu=,%mem=,command="], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024, timeout: 4000 });
    if (r.status !== 0 || !r.stdout) return [];
    return r.stdout.split("\n").map((line) => {
      const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+(.*)$/);
      if (!m) return null;
      return { pid: +m[1], ppid: +m[2], rss_kb: +m[3], cpu: +m[4], mem: +m[5], cmd: m[6] };
    }).filter(Boolean);
  } catch { return []; }
}

// A full `ps` command line → a short, readable label for the top-procs list. Takes the program's
// basename (last path segment of argv[0]); for interpreted runtimes (node/python/ruby) it appends the
// script's basename so "node …/threadmill-panel.mjs" reads as "node threadmill-panel.mjs", not just "node".
function procLabel(cmd) {
  if (!cmd) return "?";
  const parts = cmd.trim().split(/\s+/);
  const base = (parts[0].split("/").pop() || parts[0]).slice(0, 24);
  // Interpreted runtimes FIRST (before the .app heuristic): "node /x/Foo.app/run.mjs" should read as
  // "node run.mjs", not be mislabeled "Foo" by an incidental .app/ in the script path.
  if (/^(node|python\d?|ruby|deno|bun)$/.test(base) && parts[1]) {
    const script = parts[1].split("/").pop();
    if (script && !script.startsWith("-")) return (base + " " + script).slice(0, 32);
  }
  // macOS app bundles carry spaces in the path (".../Google Chrome.app/.../Google Chrome Helper") — the
  // whitespace split above mistakes the app name for argv0+args, so recover the .app bundle name when
  // argv0 wasn't a known runtime: "Google Chrome Helper" reads as "Google Chrome", not "Google".
  const app = cmd.match(/\/([^/]+)\.app\//);
  if (app) return app[1].slice(0, 32);
  return base;
}

// Build the resource snapshot. CRITICAL split (bugfix): only the EXPENSIVE part — the per-run `ps`
// grouping + disk walk — is cached by RES_TTL_MS. The CHEAP, MOMENT-IN-TIME signals (machine loadavg,
// the panel's own rss/cpu, the LIVE sse_clients/hub_active/uptime) are recomputed on EVERY call, free
// from stdlib + the hub. Caching those was a bug: sse_clients/hub_active froze for 6s, so the panel
// looked dead/stuck and the cooling proof ("clients drop to 0 → hub idles") couldn't be observed.
function sampleResources() {
  const now = Date.now();

  // --- machine (stdlib, free, ALWAYS fresh) — loadavg is the honest signal; freemem is misleading on
  // macOS (counts cache as used) so it's informational only; lean on loadavg + load%. ---
  const cores = os.cpus().length || 1;
  const [l1, l5, l15] = os.loadavg();
  const load_pct = Math.round((l1 / cores) * 100);
  const machine = {
    cores,
    loadavg: { one: round2(l1), five: round2(l5), fifteen: round2(l15) },
    load_pct,                                         // >100 = more than one core busy
    mem_total: os.totalmem(),
    mem_free: os.freemem(),                          // informational (see note above)
    // top_procs filled below from the SAME cached `ps` snapshot the per-run grouping uses (m-ui-3) —
    // never its own spawn.
    top_procs: [],
  };

  // --- panel-self (stdlib + hub, free, ALWAYS fresh) — the dashboard's OWN cost + LIVE client count
  // so the user sees how heavy the panel is and watches the hub idle cold when the last client leaves. ---
  const cpuNow = process.cpuUsage();
  let panelCpuPct = null;
  if (_lastCpu) {
    const elapsedUs = (now - _lastCpuAt) * 1000;
    const usedUs = (cpuNow.user - _lastCpu.user) + (cpuNow.system - _lastCpu.system);
    if (elapsedUs > 0) panelCpuPct = Math.round((usedUs / elapsedUs) * 100);
  }
  _lastCpu = cpuNow; _lastCpuAt = now;
  const mem = process.memoryUsage();
  const panel_self = {
    rss: mem.rss,
    heap_used: mem.heapUsed,
    cpu_pct: panelCpuPct,                            // null on the very first sample (no baseline yet)
    sse_clients: STREAM_HUB.clients.size,            // LIVE — never cached
    watchers: STREAM_HUB.watchers.length,            // LIVE
    hub_active: !!STREAM_HUB.heartbeat,              // LIVE — false = backend idle (frontend on-demand)
    uptime_s: Math.round(process.uptime()),          // LIVE
  };

  // --- per-run CPU/RSS/disk — the EXPENSIVE part (one ps spawn + disk walk). THIS is what's cached. ---
  let runs, top_procs;
  if (_resCache && now - _resCache.at <= RES_TTL_MS) {
    runs = _resCache.runs;                           // reuse the cached expensive grouping
    top_procs = _resCache.top_procs || [];           // and the cached heaviest-procs list (m-ui-3)
  } else {
    // m-heat-4: if NOTHING is live, skip the `ps` spawn ENTIRELY — a fully-dead field samples zero
    // processes. Only spawn ps when there's at least one live run to attribute. (When the machine is
    // BUSY but nothing of ours is live, we still take ONE snapshot for top_procs so the user can see
    // what's eating it — the cost is the same single spawn either way.)
    const live = liveRunKeys();
    const procs = (live.size || load_pct >= 60) ? psSnapshot() : [];   // one ps snapshot, when live OR hot
    // ppid → [child pids] index, so we can walk an agent's whole process SUBTREE from a seeded pid.
    const byPid = new Map(), childrenOf = new Map();
    for (const p of procs) {
      byPid.set(p.pid, p);
      if (!childrenOf.has(p.ppid)) childrenOf.set(p.ppid, []);
      childrenOf.get(p.ppid).push(p.pid);
    }
    function subtreePids(rootPid, acc) {
      if (rootPid == null || acc.has(rootPid) || !byPid.has(rootPid)) return acc;
      acc.add(rootPid);
      for (const c of (childrenOf.get(rootPid) || [])) subtreePids(c, acc);
      return acc;
    }
    // m-heat-4: only LIVE runs get the expensive per-run work (ps-subtree attribution + worktree-
    // substring scan + the disk walk). A dead/completed run is SHOWN but not ground: it emits a cheap
    // null-resource row (the UI still renders it, just with "—" for cpu/rss/disk — it isn't burning
    // anything, so reporting zero is honest). This is the lever: cost tracks the LIVE count, not all 22.
    // (`live` is computed above, before the ps spawn.)
    // Iterate the SHARED cached run list (not discoverRuns() again): it already carries each run's
    // state, branch, worktree, project AND its agent_pids — collected in scanAgents' single pass — so
    // the sampler never re-reads the agent JSONs the run list already parsed this cycle.
    runs = [];
    for (const run of runsListCached()) {
      const wt = run.worktree;
      if (!live.has(run.key)) {
        // dead/completed → no ps grouping, no disk walk. Reuse a cached disk number if we still have a
        // fresh one (cheap), else null. Nothing is computed for it this cycle.
        const dc = _resDiskCache.get(run.key);
        const disk = (dc && now - dc.at <= RES_DISK_TTL_MS) ? dc.bytes : null;
        runs.push({ key: run.key, project: run.project || run.repo, branch: run.branch || null, cpu_pct: null, rss: null, proc_count: 0, disk_bytes: disk });
        continue;
      }
      let cpu = 0, rss_kb = 0, proc_count = 0;
      // PRECISE attribution: the run's agent pids (beacon.pid/last_child_pid, seeded by safe-run,
      // m-res-2) come straight off the cached record — walk each one's ps SUBTREE and sum.
      // WORKTREE-SUBSTRING is the labeled FALLBACK for procs the pid-walk misses (or runs with no
      // seeded pid yet). The union is deduped by pid so a process counted by both paths is counted once.
      const counted = new Set();
      const agentPids = run.agent_pids || [];
      for (const apid of agentPids) for (const pid of subtreePids(apid, new Set())) {
        if (counted.has(pid)) continue; counted.add(pid);
        const p = byPid.get(pid); if (p) { cpu += p.cpu; rss_kb += p.rss_kb; proc_count++; }
      }
      if (wt) {
        for (const p of procs) {
          if (counted.has(p.pid)) continue;
          if (p.cmd && p.cmd.indexOf(wt) !== -1) { counted.add(p.pid); cpu += p.cpu; rss_kb += p.rss_kb; proc_count++; }
        }
      }
      let disk = null;
      const dc = _resDiskCache.get(run.key);
      if (dc && now - dc.at <= RES_DISK_TTL_MS) disk = dc.bytes;
      else if (wt) { try { disk = dirSizeCapped(wt); _resDiskCache.set(run.key, { at: now, bytes: disk }); } catch { disk = null; } }
      runs.push({
        key: run.key, project: run.project || run.repo, branch: run.branch || null,
        cpu_pct: round2(cpu), rss: rss_kb * 1024, proc_count, disk_bytes: disk,
      });
    }
    // m-ui-3: the heaviest few processes by %cpu from the SAME snapshot — a short, plain-words list
    // ("node 142% · Chrome 88%") so the user SEES what's eating the machine, not just the load number.
    // cmd is trimmed to a basename-ish label; self (the ps call) and idle kernel rows fall out naturally.
    top_procs = procs
      .filter((p) => p.cpu >= 5)
      .sort((a, b) => b.cpu - a.cpu)
      .slice(0, 4)
      .map((p) => ({ cmd: procLabel(p.cmd), cpu: Math.round(p.cpu) }));
    _resCache = { at: now, runs, top_procs };
  }
  machine.top_procs = top_procs;

  return { ts: nowISO(), machine, panel_self, runs };
}
function round2(n) { return Math.round(n * 100) / 100; }

function apiResources(res) {
  sendJSON(res, 200, sampleResources());
}

// An agent's status:"working" only means it's ALIVE if it is still beating. A run whose agents are
// stamped "working" in `.ledger/agents/<id>.json` but whose beats are a week old is dead, not active —
// the status field never expires on its own. Freshness signal: the mtime of the agent's beat file
// `<beats_dir>/<id>.jsonl` (the same coldness clock lastBeatIfRecent uses), within DEFAULT_STALE_MS.
// A null beats_dir (e.g. a /tmp wipe after reboot) means NO fresh beats → no agent is fresh, so a
// status:"working" run is NOT active-by-default. Returns false on any unreadable / absent / old file.
function agentBeatFresh(beatsDir, id) {
  if (!beatsDir || !id) return false;
  try {
    const st = fs.statSync(path.join(beatsDir, `${id}.jsonl`));
    return Date.now() - st.mtimeMs <= DEFAULT_STALE_MS;
  } catch { return false; }
}

// Tally a run's agents/*.json statuses into {working, done, dead, total} WITHOUT building full rows
// or spawning safe-table. Cheap fs reads only. A run with no .ledger/agents dir → all-zero tally.
// ONE pass over a run's agents/*.json producing BOTH the status tally AND the resource-attribution
// pids — so the run list and the resource sampler never read+parse the same files twice in a cycle
// (the doubled I/O was a /simplify finding, squarely on the heat-fix hot path). `done` stays INCLUSIVE
// of merged (the run-state machine treats them together); `merged` is tracked separately so the
// dead-run safety classifier (m-ui-2) can tell "work landed in main" from "finished but maybe
// unmerged". `done` always ≥ `merged`. pids = the beacon.pid (safe-run wrapper) + last_child_pid
// (currently-executing command) the sampler walks for precise per-run CPU/RSS (m-res-2).
// `beatsDir` (from the run record) gates the working tally: a working-ish status only counts toward
// `working` when that agent has a FRESH beat (agentBeatFresh) — a stale status:"working" with no
// recent beat counts as `dead`, so a week-old run no longer masquerades as active.
function scanAgents(safePath, beatsDir = null) {
  const counts = { working: 0, done: 0, merged: 0, dead: 0, total: 0 };
  const pidSet = new Set();
  if (safePath) {
    const agentsDir = path.join(safePath, "agents");
    for (const f of safeReadDir(agentsDir)) {
      if (!f.endsWith(".json")) continue;
      const ag = readJSON(path.join(agentsDir, f));
      if (!ag || !ag.id) continue;
      counts.total++;
      const status = typeof ag.status === "string" ? ag.status.toLowerCase() : "";
      if (status === "working" || status === "blocked" || status === "pr_open") {
        // A working-ish status is only "working" if the agent is still beating. No fresh beat
        // (stale beat file, or a null/wiped beats_dir) → the status is stale → count it dead.
        if (agentBeatFresh(beatsDir, ag.id)) counts.working++;
        else counts.dead++;
      }
      else if (status === "done" || status === "merged") { counts.done++; if (status === "merged") counts.merged++; }
      else counts.dead++; // idle / abandoned / RED / stale / unknown
      const b = ag.beacon;
      if (b) { if (Number.isInteger(b.pid)) pidSet.add(b.pid); if (Number.isInteger(b.last_child_pid)) pidSet.add(b.last_child_pid); }
    }
  }
  return { counts, pids: [...pidSet] };
}

// Run-level state from a status tally (FINAL definitions, see header):
//   active    — working > 0
//   completed — ALL agents done/merged (done === total && total > 0)
//   dead      — mixed / idle / abandoned, incl. zero-agent (beats-only) runs
function runStateFromCounts(counts) {
  if (counts.working > 0) return "active";
  if (counts.total > 0 && counts.done === counts.total) return "completed";
  return "dead";
}

// ================================================================================================
// OWNED / INHERITED — the panel half of the LOCKED ownership classifier (decision 1001, §2). The
// panel is an OUTSIDE OBSERVER: it only MARKS records at the render boundary (decision 1402-A —
// badge + demote, never hide; archival fires ONLY in bootstrap, Area B). The normative rules are
// decision 1001's, adapted for the observer position:
//   - W (the checkout under classification) is the run's FEATURE worktree — the discovered record's
//     re-keyed identity (run.worktree), NOT the panel's own cwd. 1001's "classifying process's cwd"
//     becomes realpath(W) here (the panel classifies many runs from one process).
//   - A record living INSIDE a coordination worktree (`_safe`/`_ledger`/`_hub`) is the project's
//     canonical run record BY CONSTRUCTION (decision 0103-A: the safe moved OUT of the feature
//     worktree) — never a fork-carried ghost, so it classifies OWNED without the branch predicates.
//     The ghost class §2 came from is a record committed IN a repo checkout whose branch moved on.
//   - The rest is 1001 verbatim: OWNED iff (1) current branch === run.json.base_branch (detached
//     HEAD ⇒ false), or (2) some agents/*.json has branch === current branch OR a non-null worktree
//     whose realpath === realpath(W), or (3) W/.agent-session.md names an agent-id with an agent
//     file in the record. No run.json ⇒ UNCLASSIFIED (fresh — never a ghost). Unreadable run.json /
//     missing base_branch ⇒ INHERITED-unreadable. Otherwise INHERITED.
// SEAM (decision 1001 "shared-bin"): Area B's rb2 ships the ONE normative implementation as
// skills/threadmill/bin/safe-ownership.mjs (CLI --json). When that bin exists we CALL it and trust
// its verdict; the local mirror below is the fallback until rb2 lands (and on any bin failure), so
// the panel never drifts from the published rules — it consumes them.
// Cached per run key for ~30s (classification is structural: it changes on branch switch / record
// change, not per request) so the 3s runs-list cadence never re-spawns git or re-reads agents.
// ================================================================================================
const OWNERSHIP_TTL_MS = 30000;
const _ownershipCache = new Map(); // run.key -> { at:<ms>, verdict:{…} }

function classifyOwnership(run) {
  const now = Date.now();
  const hit = _ownershipCache.get(run.key);
  if (hit && now - hit.at <= OWNERSHIP_TTL_MS) return hit.verdict;
  const verdict = classifyOwnershipUncached(run);
  _ownershipCache.set(run.key, { at: now, verdict });
  return verdict;
}

// DEGRADATION IS LOUD (decision 1703). The panel has exactly two seams that answer plausibly from a
// path nobody chose — the ownership classifier and the run-detail rows — and both used to say
// nothing at all when they took it. Each now carries the SAME `{degraded, warning}` pair the Layer-2
// send path already ships (and panel-selftest already asserts), plus one stderr line. Deduped by
// (site, subject, reason): the ownership cache re-fills every 30s and the detail cache every 2.5s,
// so an undeduped warning would be a log flood rather than a signal.
const _degradedWarned = new Set();
function warnDegraded(site, subject, why) {
  const k = `${site}|${subject}|${why}`;
  if (_degradedWarned.has(k)) return;
  _degradedWarned.add(k);
  console.error(`threadmill-panel: DEGRADED ${site} for ${subject} — ${why}`);
}

function classifyOwnershipUncached(run) {
  // Seam first: Area B's shared module is the single normative source. Call it IN-PROCESS — it
  // exports classify() for exactly this. The spawn this replaced ran once per run on /api/runs,
  // and because the whole cache is filled in one pass every entry expires together: at fleet size
  // that is N serial blocking spawns every 30s on the event loop, stalling SSE heartbeats and
  // queueing concurrent requests — the stall this file was rewritten to remove.
  // Why the shared classifier did not answer, when it was asked and did not. Null on the happy path
  // AND for a beats-only row (which has no record to classify — the mirror is the answer there, not
  // a fallback, so marking it degraded would cry wolf).
  let degradedWhy = null;
  if (run && run.safe_path) {
    const r = (() => {
      try { return { ok: true, stdout: JSON.stringify(ownershipClassify({ safeRoot: run.safe_path, cwd: run.worktree || path.dirname(run.safe_path) })) }; }
      catch (e) { return { ok: false, stdout: "", error: String((e && e.message) || e) }; }
    })();
    if (r.ok) {
      try {
        const v = JSON.parse(r.stdout);
        if (v && typeof v.verdict === "string") {
          const vd = v.verdict.toLowerCase();
          return {
            verdict: vd,
            inherited: vd === "inherited",
            reason: v.reason ?? null,
            matched_predicate: v.matched_predicate ?? null,
            base_branch: v.base_branch ?? null,
            current_branch: v.current_branch ?? null,
            source: "safe-ownership",
            degraded: false,
            warning: null,
          };
        }
        degradedWhy = "safe-ownership classify() returned no verdict";
      } catch (e) { degradedWhy = `safe-ownership answer did not parse: ${String((e && e.message) || e)}`; }
    } else {
      // THE §3.1 FAILURE, made audible. `catch { return {ok:false} }` used to discard this error
      // entirely, which is how a ReferenceError (the symbol was never imported) was swallowed on
      // every request for the whole life of that bug while four assertions stayed green over it.
      degradedWhy = `safe-ownership classify() threw: ${r.error}`;
    }
    warnDegraded("ownership", run.record_path || run.safe_path, degradedWhy);
  }
  return classifyOwnershipMirror(run, degradedWhy);
}

function classifyOwnershipMirror(run, degradedWhy = null) {
  const out = {
    source: "panel-mirror",
    // decision 1703: a verdict from the mirror when the shared classifier WAS asked and failed is a
    // degraded answer and says so; the mirror serving a beats-only row is not.
    degraded: !!degradedWhy,
    warning: degradedWhy ? `DEGRADED ownership verdict — ${degradedWhy}; answered from the panel's local mirror of decision 1001, which can drift from the shared classifier` : null,
    matched_predicate: null, base_branch: null, current_branch: run && run.branch || null,
  };
  if (!run || !run.safe_path) {
    return { ...out, verdict: "unclassified", inherited: false, reason: "beats-only row — no safe record to classify" };
  }
  // Coordination-worktree record (`_safe`/`_ledger`/`_hub`): the canonical record home, never a ghost.
  const recordHome = path.basename(path.dirname(run.safe_path));
  const isCoordRecord = COORD_WORKTREE_BASES.has(recordHome);
  if (!run.run_json_path) {
    // 1001: no run.json ⇒ UNCLASSIFIED/fresh — the panel shows no ghost.
    return { ...out, verdict: "unclassified", inherited: false, reason: "no run.json in the record (fresh/idle) — never a ghost" };
  }
  const rj = readJSON(run.run_json_path);
  const baseBranch = (rj && typeof rj.base_branch === "string" && rj.base_branch) || null;
  if (!rj || !baseBranch) {
    // 1001 edge ruling: unreadable run.json / missing base_branch ⇒ the panel marks INHERITED-unreadable.
    return { ...out, verdict: "inherited", inherited: true, reason: "run.json unreadable or missing base_branch (INHERITED-unreadable)" };
  }
  out.base_branch = baseBranch;
  if (isCoordRecord) {
    return { ...out, verdict: "owned", inherited: false, matched_predicate: "coordination-record",
      reason: `record lives in the '${recordHome}' coordination worktree — the canonical safe home (0103-A), not a carried ghost` };
  }
  const current = out.current_branch; // discovery already nulls a detached HEAD (predicate 1 ⇒ false)
  // Predicate 1: exact string equality with run.json.base_branch.
  if (current && current === baseBranch) {
    return { ...out, verdict: "owned", inherited: false, matched_predicate: "base-branch",
      reason: `worktree branch '${current}' === run.json base_branch` };
  }
  // Predicates 2 + 3 read the record's agents/*.json once.
  const wtCanon = canonPath(run.worktree);
  // Rule 5's parse is the lib's: null for a missing file AND for a file without the line — the
  // two cases the try/catch this replaced covered — so the mirror cannot drift from the other askers.
  const sessionId = sessionAgentId(run.worktree);
  let sessionHasAgentFile = false;
  const agentsDir = path.join(run.safe_path, "agents");
  for (const f of safeReadDir(agentsDir)) {
    if (!f.endsWith(".json")) continue;
    const ag = readJSON(path.join(agentsDir, f));
    if (!ag) continue;
    if (current && typeof ag.branch === "string" && ag.branch === current) {
      return { ...out, verdict: "owned", inherited: false, matched_predicate: "agent-branch",
        reason: `agent '${ag.id || f}' branch matches worktree branch '${current}'` };
    }
    if (ag.worktree && wtCanon && canonPath(ag.worktree) === wtCanon) {
      return { ...out, verdict: "owned", inherited: false, matched_predicate: "agent-worktree",
        reason: `agent '${ag.id || f}' worktree realpath matches this checkout` };
    }
    if (sessionId && ag.id === sessionId) sessionHasAgentFile = true;
  }
  if (sessionId && sessionHasAgentFile) {
    return { ...out, verdict: "owned", inherited: false, matched_predicate: "agent-session",
      reason: `.agent-session.md agent-id '${sessionId}' has an agent file in the record` };
  }
  return { ...out, verdict: "inherited", inherited: true,
    reason: `run.json base_branch '${baseBranch}' does not match this worktree's branch '${current ?? "(detached/none)"}' and no agent/session predicate matched` };
}

function computeRunsList() {
  const out = [];
  for (const run of discoverRuns()) {
    // Decision 1001/1402 — classify the record OWNED/INHERITED at the panel boundary (read-only).
    const ownership = classifyOwnership(run);
    const inherited = !!ownership.inherited;
    // HONEST COUNTS for an inherited (ghost) record: its beats dir — attached by repo-basename —
    // belongs to the project's OWNED run, so a ghost must not borrow those fresh beats to count its
    // stale `working` statuses as live. Classify its agents with NO beat credit (they tally dead),
    // so a ghost never reads state:"active", never enters liveRunKeys(), and the SSE hub never
    // watches or grinds it. The row itself stays visible (1402-A: badge + demote, never hide).
    const { counts, pids } = scanAgents(run.safe_path, inherited ? null : run.beats_dir);
    out.push({
      key: run.key,
      project: run.project || run.repo, // real project name (familyhub, hooper-api, …); beats-only → slug
      repo: run.repo,
      branch: run.branch,
      worktree: run.worktree,
      // THE DISCRIMINATOR (decision 1701; pn2 renders it). project/repo/branch/worktree/origin are
      // identical for every run of one repo, so these two are the only fields that tell two rows
      // apart in anything a human reads. `run_id` is what the run calls itself in run.json (null
      // when the record has none); `record_path` is where its record actually lives — always
      // present on a `safe` row, always distinct, so the label never has nothing to fall back to.
      run_id: run.run_id ?? null,
      record_path: run.record_path ?? null,
      origin: run.origin,
      state: runStateFromCounts(counts),
      counts,
      inherited,            // decision 1402: rg2 renders the INHERITED badge + demote off this flag
      ownership,            // {verdict, reason, matched_predicate, base_branch, current_branch, source}
      agent_pids: pids,     // for the resource sampler — collected in the SAME pass (no re-read)
    });
  }
  return out;
}

// m-ux-needsyou-server: a cheap per-run "needs you" signal, derived from each Peasant's LAST beat
// line. A run needs a human when any Peasant's freshest beat either carries an `attention` field
// (e.g. THREADMILL-STALE / "blocked: …" / NEED-USER) OR its `step` text reads as "waiting on a human"
// (awaiting sign-off, blocked, needs your review/input/call). The reason is the attention string
// when present, else the matched step text (trimmed short for a badge).
//
// COST: this is UI-only metadata, so it runs LAZILY off /api/runs (alongside classifyDeadRuns) and
// NEVER inside the shared run-list memo the hot loops read — see apiRuns. Per beat file we reuse the
// drainDeadAttention recipe: one statSync, and a content read ONLY when the file's mtime is recent
// (NEEDS_YOU_MAX_AGE_MS). So a COLD dead run costs one statSync per Peasant and zero content reads;
// a live run costs one last-line read per Peasant and nothing more. We read the LAST line of the
// jsonl tail only — not the whole series.
// ONE cold-file threshold shared by every "read the last recent beat" path (needs_you + dead
// attention): a beat file untouched longer than this is cold — skipped after a single statSync, no
// content read. (/simplify: was two identical constants NEEDS_YOU_MAX_AGE_MS + DEAD_ATTN_MAX_AGE_MS.)
const BEAT_COLD_MS = 10 * 60 * 1000;
// Tight, INTENT-bearing phrases only — not any occurrence of "need"/"blocked"/"await" (those match
// ordinary working steps like "awaiting CI", "unblocked the build", "needed deps", firing false
// needs_you on healthy live runs). We want "the run is waiting ON THE HUMAN": explicit sign-off /
// approval / your-call asks, or a beat that announced it is blocked-on / waiting-for the user.
const WAITING_STEP_RE = /sign-?off|awaiting (?:the )?(?:user|human|your|approval|review|decision)|waiting (?:for|on) (?:the )?(?:user|human|you|your|approval|review)|needs? (?:the )?(?:user|human|your|a human)|your (?:call|input|review|decision|sign-?off|go-?ahead)|blocked on (?:the )?(?:user|human|you)|need(?:s)? (?:human|your) (?:input|review|decision|sign-?off)/i;
const BEAT_TAIL_BYTES = 16 * 1024; // read only the last ~16KB of a jsonl — cost is O(1) in file size

// Read just the LAST JSON beat line of one <id>.jsonl, gated on recent mtime so a cold file costs a
// single statSync and no content read. A warm file is read as a BOUNDED TAIL (the last BEAT_TAIL_BYTES
// only) — so a long-running Peasant's huge beat log costs the same as a short one (/simplify: was a
// whole-file readFileSync). Returns the parsed last beat, or null (cold / empty / absent / unreadable).
function lastBeatIfRecent(absJsonl, maxAgeMs = BEAT_COLD_MS) {
  let st; try { st = fs.statSync(absJsonl); } catch { return null; }
  if (Date.now() - st.mtimeMs > maxAgeMs) return null; // cold → no content read at all
  // Read the last BEAT_TAIL_BYTES only — cost is O(1) in beat-log size. Use the actual bytesRead (a
  // concurrent truncation can short-read) and slice to it, so we never decode uninitialized buffer tail.
  let text, truncated;
  try {
    const start = Math.max(0, st.size - BEAT_TAIL_BYTES);
    truncated = start > 0; // we did NOT read from byte 0 → the first partial line is intentionally dropped
    const want = st.size - start;
    if (want <= 0) return null;             // empty file
    const fd = fs.openSync(absJsonl, "r");
    let got;
    try { const buf = Buffer.allocUnsafe(want); got = fs.readSync(fd, buf, 0, want, start); text = buf.toString("utf8", 0, got); }
    finally { fs.closeSync(fd); }
  } catch { return null; }
  const nl = text.trimEnd();
  const cut = nl.lastIndexOf("\n");
  if (cut < 0 && truncated) {
    // No newline in the tail AND we started mid-file → the final beat line is itself > BEAT_TAIL_BYTES,
    // so the tail is a fragment. Rare (a huge single beat). Fall back to a full read to get the real
    // last line rather than dropping the (possibly attention-bearing) signal.
    try { const full = fs.readFileSync(absJsonl, "utf8").trimEnd(); const c = full.lastIndexOf("\n"); const ll = (c >= 0 ? full.slice(c + 1) : full).trim(); return ll ? JSON.parse(ll) : null; }
    catch { return null; }
  }
  const lastLine = (cut >= 0 ? nl.slice(cut + 1) : nl).trim();
  if (!lastLine) return null;
  try { return JSON.parse(lastLine); } catch { return null; }
}

// Derive { needs_you, needs_you_reason } for one run from its Peasants' last beats. beats_dir comes
// from the discovered run record (the run-list entry deliberately doesn't carry it). A .ledger-only
// run with no /tmp beats has no beats to read → never needs_you on this signal.
function computeNeedsYou(beatsDir) {
  if (!beatsDir) return { needs_you: false, needs_you_reason: null };
  for (const f of safeReadDir(beatsDir)) {
    if (!f.endsWith(".jsonl")) continue;
    const last = lastBeatIfRecent(path.join(beatsDir, f));
    if (!last) continue; // cold or unreadable — costs only the statSync inside lastBeatIfRecent
    if (last.attention) {
      return { needs_you: true, needs_you_reason: shortReason(String(last.attention)) };
    }
    if (typeof last.step === "string" && WAITING_STEP_RE.test(last.step)) {
      return { needs_you: true, needs_you_reason: shortReason(last.step) };
    }
  }
  return { needs_you: false, needs_you_reason: null };
}
function shortReason(s) {
  const t = s.trim().replace(/\s+/g, " ");
  return t.length > 80 ? t.slice(0, 77) + "…" : t;
}

// m-ui-2: tag every DEAD run "safe" or "attention" so "clear all dead" can default to clearing only
// what's safe and warn before touching the rest. A dead run is SAFE when its work is not at risk:
//   - it has a MERGED agent (work already landed in the base branch), OR
//   - a LIVE run continues it on the SAME branch/worktree (the dead entry is just an old trace —
//     a run = a worktree/branch, so the same project can show a dead AND an active run; here the
//     active one carries the work forward).
// Otherwise it NEEDS ATTENTION: abandoned mid-work, continued nowhere, possibly holding uncommitted
// work. Clearing only ever removes the /tmp beats — never .ledger/git/worktree — so even an
// "attention" run stays resurrectable; the flag just decides what's ticked by default in the UI.
// Base/shared branch names are NOT evidence that a dead run is "continued" — many unrelated runs sit on
// main/master, so a branch-name match against one of these is meaningless (a false "safe" that would
// pre-tick the run for clearing). For these we fall back to the unambiguous worktree match only.
const SHARED_BRANCHES = new Set(["main", "master", "develop", "trunk"]);
function classifyDeadRuns(runs) {
  const liveBranches = new Set(), liveWorktrees = new Set();
  for (const r of runs) {
    if (r.state !== "active") continue;
    if (r.branch) liveBranches.add(r.branch);
    if (r.worktree) liveWorktrees.add(r.worktree);
  }
  for (const r of runs) {
    if (r.state !== "dead") continue;
    // worktree match is unambiguous (one run per worktree); branch match counts only for a NON-shared
    // (feature) branch, so a dead run abandoned on main/master is never falsely tagged "continued".
    const branchContinued = !!(r.branch && !SHARED_BRANCHES.has(r.branch) && liveBranches.has(r.branch));
    const worktreeContinued = !!(r.worktree && liveWorktrees.has(r.worktree));
    const continuedByLive = branchContinued || worktreeContinued;
    const hasMerged = (r.counts && r.counts.merged > 0);
    // m-ux-needsyou-server: refine the dead reason into waiting|finished|continued|abandoned.
    //   waiting   — the run still needs a human (needs_you: a fresh THREADMILL-STALE / "awaiting sign-off"
    //               beat that outlived the run). Tested FIRST and overrides finished/continued: a human
    //               request must NOT be masked just because one agent merged or a sibling continues the
    //               branch — clearing such a run would silently swallow the ask. ATTENTION.
    //   finished  — a MERGED agent landed the work. (A done-but-unmerged run is state "completed", not
    //               "dead", so it never reaches here — `finished` means merged.) SAFE.
    //   continued — a LIVE run carries the same feature branch/worktree forward. SAFE.
    //   abandoned — none of the above; dropped mid-work, no successor, no human signal. ATTENTION.
    if (r.needs_you) { r.dead_class = "attention"; r.dead_reason = "waiting"; }
    else if (hasMerged) { r.dead_class = "safe"; r.dead_reason = "finished"; }
    else if (continuedByLive) { r.dead_class = "safe"; r.dead_reason = "continued"; }
    else { r.dead_class = "attention"; r.dead_reason = "abandoned"; }
  }
}

// The light run list, computed at most once per RUNS_TTL_MS and SHARED by /api/runs + every hot loop
// (the resource sampler, the SSE hub) via liveRunKeys() below — so they all read ONE cheap snapshot
// instead of each re-scanning all runs. This memo is the single seam that makes "process only live
// runs" free: the gate costs nothing the run-list didn't already compute.
function runsListCached() {
  const now = Date.now();
  if (!_runsCache || now - _runsCache.at > RUNS_TTL_MS) {
    _runsCache = { at: now, list: computeRunsList() };
  }
  return _runsCache.list;
}

function apiRuns(res) {
  // The dead-run safe/attention tags (m-ui-2) and the needs_you signal (m-ux-needsyou-server) feed
  // ONLY this client-facing list — the live-run gate and the resource sampler that share
  // runsListCached() never read them. So compute here, lazily, not inside the shared memo (a
  // /simplify finding: don't make the hottest path recompute UI-only metadata). Idempotent + cached:
  // tag the memo's list once per TTL, keyed on the cache timestamp.
  const list = runsListCached();
  if (_runsCache && _runsCache.deadClassifiedAt !== _runsCache.at) {
    // needs_you FIRST: classifyDeadRuns reads r.needs_you to mark a dead run "waiting". beats_dir
    // isn't on the run-list entry (it stays /tmp-private), so map it from the cached discoverRuns().
    // SKIP completed runs (every agent done/merged — they can't be "waiting on you"), so the only
    // beat reads are for live + dead runs, and the mtime gate inside computeNeedsYou drops cold ones
    // to a single statSync. A finished field's a no-op read avoided. (/simplify: don't read all runs.)
    const beatsByKey = new Map(discoverRuns().map((r) => [r.key, r.beats_dir]));
    for (const r of list) {
      if (r.state === "completed") { r.needs_you = false; r.needs_you_reason = null; continue; }
      // Decision 1402-A: INHERITED records are excluded from the needs-you logic — the beats their
      // slug matches belong to the project's OWNED run, so a ghost must never raise a human flag.
      if (r.inherited) { r.needs_you = false; r.needs_you_reason = null; continue; }
      const ny = computeNeedsYou(beatsByKey.get(r.key));
      r.needs_you = ny.needs_you;
      r.needs_you_reason = ny.needs_you_reason;
    }
    classifyDeadRuns(list);
    _runsCache.deadClassifiedAt = _runsCache.at;
  }
  sendJSON(res, 200, list);
}

// m-heat-3: the LIVE-run gate. The whole v8 heat fix hangs on this — the expensive per-cycle work
// (fs.watch handles, disk walks, ps attribution, per-cycle agent-JSON re-reads) must run for LIVE
// runs only; dead/completed runs are SHOWN (from the cached list) but never ground. "Live" = a run
// with a working/blocked agent (state==="active"). Completed and dead runs are NOT live — neither is
// doing work, so neither needs watching or sampling. Returns a Set of run.key, free off the shared
// _runsCache memo (zero extra disk reads within the TTL). A dead→live transition (e.g. a run
// resurrected via /threadmill-resume starts a working agent) re-enters the live set on the next refresh.
function liveRunKeys() {
  const live = new Set();
  for (const r of runsListCached()) if (r.state === "active") live.add(r.key);
  return live;
}

// ================================================================================================
// /api/ledger/run?key=<key> — ONE run's full rows (the lazy detail the dashboard fetches when a run
// is EXPANDED). Resolves the run via the key-first pickRun, runs the SINGLE safe-table --json spawn
// for THAT run (cwd = its worktree, LEDGER_BEATS_DIR when beats exist) with the beatless
// rowsFromAgentFiles fallback, and returns the SAME shape one element of /api/ledger carries:
// { key, project, branch, worktree, origin, run, rows, …summary }. ~0.19s — one spawn, not 28.
// SECURITY: the key is a path-resolution component to pickRun → ID_TRAVERSAL-guarded (400).
// ================================================================================================
async function safeForRun(run) {
  const cwd = run.worktree || (run.safe_path ? path.dirname(run.safe_path) : (run.beats_dir || process.cwd()));
  const env = run.beats_dir ? { SAFE_BEATS_DIR: run.beats_dir } : {};
  const r = await runBinAsync("safe-table", ["--json"], { cwd, env });
  let parsed = null;
  // DEGRADATION IS LOUD (decision 1703). `rowsFromAgentFiles` is a DIFFERENT, thinner derivation of
  // the same rows, and the three ways we end up on it are not the same event: safe-table could not
  // start, its answer did not parse, or it genuinely reported nothing. All three used to produce an
  // identical, unmarked payload — `r.code` and `r.stderr` were never read — so "there are no rows"
  // was indistinguishable from "the row source could not run". Name the reason and mark the payload.
  let degradedWhy = null;
  if (r.ok) {
    try { parsed = JSON.parse(r.stdout); }
    catch (e) { parsed = null; degradedWhy = `safe-table --json output did not parse: ${String((e && e.message) || e)}`; }
  } else {
    degradedWhy = r.missing
      ? "safe-table bin not found next to the panel"
      : `safe-table --json exited ${r.code}${r.stderr ? `: ${r.stderr.trim().split("\n").slice(-1)[0]}` : ""}`;
  }
  let rows = parsed && Array.isArray(parsed.rows) ? parsed.rows : [];
  let rows_source = "safe-table";
  if (!rows.length && run.safe_path) {
    if (!degradedWhy) degradedWhy = "safe-table --json returned zero rows";
    rows = rowsFromAgentFiles(run.safe_path);
    rows_source = "agent-files";
    warnDegraded("run-detail", run.record_path || run.safe_path, degradedWhy);
  } else if (degradedWhy) {
    // safe-table failed AND there is no record to fall back to (a beats-only row): still mark it —
    // an empty row list from a spawn that never ran is not evidence that the run has no agents.
    rows_source = "none";
    warnDegraded("run-detail", run.record_path || run.worktree || run.repo, degradedWhy);
  }
  const thresholds = parsed ? parsed.thresholds : null;
  const summary = runStaleSummary(rows, thresholds);
  return {
    key: run.key,
    project: run.project || run.repo,
    repo: run.repo,
    branch: run.branch,
    worktree: run.worktree,
    run_id: run.run_id ?? null,          // decision 1701 — the detail payload names the run too
    record_path: run.record_path ?? null,
    origin: run.origin,
    // decision 1703, in the shape the Layer-2 degraded send path already uses here.
    degraded: !!degradedWhy,
    warning: degradedWhy ? `DEGRADED run detail — ${degradedWhy}; rows came from ${rows_source === "agent-files" ? "the thinner agents/*.json derivation" : "nowhere"}` : null,
    rows_source,
    run: parsed ? { header: parsed.header, generated: parsed.generated, beats_dir: parsed.beats_dir, thresholds: parsed.thresholds } : { header: null, beats_dir: run.beats_dir || null },
    rows,
    ...summary,
  };
}
// m-flk-4: a short per-run TTL cache over the detail (one safe-table spawn). The client already
// throttles its refetch to RUN_DETAIL_TTL_MS=6s, but this also collapses concurrent reads (drawer +
// table) and any sub-6s manual reload into ONE spawn, mirroring the _runsCache idiom. Keyed by run
// key; an in-flight fetch is shared so two near-simultaneous requests never double-spawn.
const RUN_DETAIL_TTL_MS = 2500;
const _runDetailCache = new Map(); // key -> { at:<ms>, body } ; while loading: { at, promise }
async function apiSafeRun(res, query) {
  const key = query.get("key");
  if (!key) return sendJSON(res, 400, { error: "missing ?key" });
  if (ID_TRAVERSAL.test(key)) return sendJSON(res, 400, { error: "invalid key" });
  const run = pickRun(key);
  if (!run) return sendJSON(res, 404, { error: "unknown run", key });
  const now = Date.now();
  const hit = _runDetailCache.get(key);
  if (hit && hit.body && now - hit.at <= RUN_DETAIL_TTL_MS) return sendJSON(res, 200, hit.body);
  if (hit && hit.promise) return sendJSON(res, 200, await hit.promise); // a fetch is already in flight — share it
  const entry = { at: now, promise: safeForRun(run) };
  _runDetailCache.set(key, entry);
  let body;
  try { body = await entry.promise; }
  catch (e) { _runDetailCache.delete(key); throw e; }
  _runDetailCache.set(key, { at: Date.now(), body });
  sendJSON(res, 200, body);
}

// ================================================================================================
// m-b2 — Chat command-center READ routes. The chat tab needs to LIST a run's threads and READ one
// thread's messages. Threads are the durable .ledger/threads/*.md record (written by safe-write
// --send/--reply and directWriteThread); these routes are READ-ONLY (sending stays on the existing
// POST /api/messages/send). Runs resolve via the same pickRun() + ID_TRAVERSAL guard as every other
// id-bearing route. The chat module renders these as the per-target conversation bubbles (m-b3).
//
//   GET /api/threads?run=<key>            → [{thread_id, addressed_to, opened_by, status, updated,
//                                            last_from, preview}]  (one entry per thread file)
//   GET /api/thread?run=<key>&id=<tid>    → {thread_id, frontmatter:{…}, messages:[{from, ts, message}]}
// ================================================================================================

// Parse a thread .md (the format directWriteThread / safe-write write): YAML-ish frontmatter between
// the first two '---', then append-only `## <author> @ <ts>` sections. Returns {fm, messages}.
function parseThreadDoc(text) {
  const fm = {};
  let body = text;
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (m) {
    body = m[2];
    m[1].split("\n").forEach((line) => {
      const kv = line.match(/^([a-z_]+):\s*(.*)$/);
      if (kv) fm[kv[1]] = kv[2].trim();
    });
  }
  const messages = [];
  // Walk the `## <author> @ <ts>` section headers in order; each message is the text from the end of
  // one header up to the start of the next (or end of body).
  const re = /^##\s+(.+?)\s+@\s+(\S+)\s*$/gm;
  const heads = [];
  let match;
  while ((match = re.exec(body))) heads.push({ from: match[1].trim(), ts: match[2].trim(), bodyStart: re.lastIndex, headStart: match.index });
  for (let i = 0; i < heads.length; i++) {
    const end = i + 1 < heads.length ? heads[i + 1].headStart : body.length;
    const msg = body.slice(heads[i].bodyStart, end).replace(/^\n+/, "").replace(/\n+$/, "");
    messages.push({ from: heads[i].from, ts: heads[i].ts, message: msg });
  }
  return { fm, messages };
}

function threadsDirForRun(run) {
  if (!run || !run.safe_path) return null;
  const dir = path.join(run.safe_path, "threads");
  return fs.existsSync(dir) ? dir : null;
}

function apiThreads(res, query) {
  const key = query.get("run");
  if (!key) return sendJSON(res, 400, { error: "missing ?run" });
  if (ID_TRAVERSAL.test(key)) return sendJSON(res, 400, { error: "invalid run" });
  const run = pickRun(key);
  if (!run) return sendJSON(res, 404, { error: "unknown run", run: key });
  const dir = threadsDirForRun(run);
  if (!dir) return sendJSON(res, 200, []); // no threads yet — empty, not an error
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")); } catch { files = []; }
  const list = files.map((f) => {
    let parsed = { fm: {}, messages: [] };
    try { parsed = parseThreadDoc(fs.readFileSync(path.join(dir, f), "utf8")); } catch { /* skip unreadable */ }
    const last = parsed.messages[parsed.messages.length - 1] || null;
    return {
      thread_id: f.replace(/\.md$/, ""),
      addressed_to: parsed.fm.addressed_to || null,
      opened_by: parsed.fm.opened_by || null,
      status: parsed.fm.status || null,
      updated: parsed.fm.updated || null,
      last_from: last ? last.from : null,
      preview: last ? last.message.slice(0, 140) : "",
    };
  }).sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || "")));
  sendJSON(res, 200, list);
}

function apiThread(res, query) {
  const key = query.get("run");
  const id = query.get("id");
  if (!key || !id) return sendJSON(res, 400, { error: "missing ?run or ?id" });
  if (ID_TRAVERSAL.test(key) || ID_TRAVERSAL.test(id)) return sendJSON(res, 400, { error: "invalid run or id" });
  const run = pickRun(key);
  if (!run) return sendJSON(res, 404, { error: "unknown run", run: key });
  const dir = threadsDirForRun(run);
  if (!dir) return sendJSON(res, 404, { error: "no threads for run", run: key });
  const file = path.join(dir, id + ".md");
  if (!fs.existsSync(file)) return sendJSON(res, 404, { error: "unknown thread", id });
  let parsed;
  try { parsed = parseThreadDoc(fs.readFileSync(file, "utf8")); }
  catch (e) { return sendJSON(res, 500, { error: "unreadable thread", detail: String(e && e.message || e) }); }
  sendJSON(res, 200, { thread_id: id, frontmatter: parsed.fm, messages: parsed.messages });
}

// ================================================================================================
// GET /api/backlog?run=<key|repo> — the read-only backlog list (§8.3's API half). Serves the run's
// durable backlog tickets from <SAFE>/backlog/*.md. The ticket FORMAT is Area F's contract
// (references/backlog.md, §7.3): filenames are `YYYYMMDD-HHMM-slug.md` and the frontmatter keys are
// theirs to define — this route passes the frontmatter through AS-IS (raw `key: value` strings, no
// interpretation) so the contract can evolve without a panel change. Sorted NEWEST-FIRST by the
// filename's timestamp prefix (files without a parseable prefix sort after, by name); the raw
// `file` rides along so the backlog tab (rg4) can re-sort as it likes.
// Shape: [{file, ticket_id, frontmatter:{…}, body_preview}] — empty-but-valid ([]) when the run has
// no backlog dir; 404 only for an explicitly named unknown run.
// ================================================================================================
function parseFrontmatterRaw(text) {
  // Generic `---` block → raw string map. Deliberately does NOT parse YAML types: passthrough only.
  const fm = {};
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fm, body: text };
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (kv) fm[kv[1]] = kv[2].trim();
  }
  return { fm, body: m[2] || "" };
}
const BACKLOG_TS_PREFIX = /^(\d{8}-\d{4})/; // Area F's filename contract: YYYYMMDD-HHMM-slug.md
function apiBacklog(res, query) {
  const key = query.get("run") || query.get("repo");
  if (key && ID_TRAVERSAL.test(key)) return sendJSON(res, 400, { error: "invalid run" });
  const run = pickRun(key);
  if (!run) return key ? sendJSON(res, 404, { error: "unknown run", run: key }) : sendJSON(res, 200, []);
  if (!run.safe_path) return sendJSON(res, 200, []); // beats-only run — no durable record, no backlog
  const dir = path.join(run.safe_path, "backlog");
  const out = [];
  for (const f of safeReadDir(dir)) {
    if (!f.endsWith(".md")) continue;
    let text = "";
    try { text = fs.readFileSync(path.join(dir, f), "utf8"); } catch { continue; } // unreadable → skip, never throw
    const { fm, body } = parseFrontmatterRaw(text);
    out.push({
      file: f,
      ticket_id: f.replace(/\.md$/, ""),
      frontmatter: fm,                                      // Area F's keys, passed through as-is
      body_preview: body.trim().replace(/\s+/g, " ").slice(0, 200),
    });
  }
  out.sort((a, b) => {
    const ta = (a.file.match(BACKLOG_TS_PREFIX) || [])[1] || "";
    const tb = (b.file.match(BACKLOG_TS_PREFIX) || [])[1] || "";
    if (ta !== tb) return tb.localeCompare(ta);            // newest timestamp prefix first
    return b.file.localeCompare(a.file);                   // stable fallback: filename desc
  });
  sendJSON(res, 200, out);
}

// ================================================================================================
// /api/config/dump — the whole field.yml as JSON, in ONE call (kills the ~50 /api/config/get
// requests the config UI used to fire). Wraps `panel-config --dump --json`, run in the relevant repo
// (?repo=<key|slug> selects the run via pickRun; else the server's own cwd repo). Tolerates the CLI's
// absence with a clean 503, like the other /api/config/* routes.
// ================================================================================================
async function apiConfigDump(res, query) {
  if (!binPath("panel-config")) return configMissing(res);
  const repo = query.get("repo");
  if (repo && ID_TRAVERSAL.test(repo)) return sendJSON(res, 400, { error: "invalid repo" });
  const run = pickRun(repo);
  // cwd = the run's repo so panel-config reads THAT repo's field.yml; else the server's own cwd.
  const cwd = (run && (run.worktree || (run.safe_path ? path.dirname(run.safe_path) : null))) || process.cwd();
  const r = await runBinAsync("panel-config", ["--dump", "--json"], { cwd });
  if (r.missing) return configMissing(res);
  if (!r.ok) return sendJSON(res, 500, { error: "panel-config failed", code: r.code, stderr: r.stderr.trim() });
  let config = r.stdout;
  try { config = JSON.parse(r.stdout); } catch { /* pass through raw */ }
  sendJSON(res, 200, typeof config === "string" ? { config } : config);
}

// ================================================================================================
// /api/ledger — RETIRED (v8 m-heat-2). This full multi-run snapshot spawned ONE safe-table child
// process PER RUN on every call (Promise.all(discoverRuns().map(safeForRun))) — at 22 runs that was
// 22 spawns every ~3s from the header poll, the panel's single worst heat source AND the "100 LIVE"
// counter-inconsistency source. The header now reads the cheap /api/runs list (run-state counts); the
// dashboard + chat use /api/runs + the lazy /api/ledger/run?key= (one run on expand). Nothing needs the
// full snapshot anymore. We return 410 Gone (not 404) so any stale client gets a clear signal instead of
// silently re-summoning the spawn bomb. The per-run helper safeForRun stays — /api/ledger/run uses it.
// ================================================================================================
function apiSafeSnapshot(res) {
  sendJSON(res, 410, { error: "gone", detail: "/api/ledger (full snapshot) is retired — it spawned a safe-table per run. Use /api/runs (light list) + /api/ledger/run?key=<key> (one run, lazy)." });
}

// ================================================================================================
// /api/confer/list — active confers across runs. Scan each run's <beats_dir>/confer/*.jsonl and
// fold to {repo, confer_id, participants, last_turn}.
// ================================================================================================
function conferParticipants(beatsDir, conferId) {
  // Read the .md frontmatter inline list (cheap; no confer.mjs needed for a list view).
  const md = path.join(beatsDir, "confer", `${conferId}.md`);
  try {
    const text = fs.readFileSync(md, "utf8");
    const m = text.match(/^participants:\s*\[(.*)\]\s*$/m);
    if (m) return m[1].split(",").map((x) => x.trim()).filter(Boolean);
  } catch { /* no .md — fall through */ }
  return [];
}
// U4 — read the confer .md frontmatter fields the list gate needs: the `plan:` back-link (the plan
// this confer reviews, decision 0402: "" / absent ⇒ in-progress-no-plan ⇒ null) and `status:` (open
// | consensus | escalated). Both live in the confer's transcript frontmatter. `--open` seeds the
// frontmatter but NOT `plan:` — that field is populated later when the plan⇄confer back-link is
// written, so `plan:` reads null (⇒ "no plan yet") until then. `--judge` flips `status:` to
// `consensus` on CONSENSUS. Graceful: no .md ⇒ {plan:null, status:null}, never a throw
// (planning-safe.md decision 0203).
function conferRecordFields(beatsDir, conferId) {
  const md = path.join(beatsDir, "confer", `${conferId}.md`);
  try {
    const text = fs.readFileSync(md, "utf8");
    // Horizontal-whitespace only ([^\S\n]) — a bare `plan:` (empty value) must capture "" on its own
    // line, NOT swallow the newline and grab the next frontmatter key. Same guard on the status read.
    const planRaw = (text.match(/^plan:[^\S\n]*(.*)$/m) || [])[1];
    const plan = planRaw != null ? planRaw.trim().replace(/^["']|["']$/g, "") : "";
    const status = ((text.match(/^status:\s*(\S+)/m) || [])[1] || "").toLowerCase();
    return { plan: plan || null, status: status || null };
  } catch { return { plan: null, status: null }; }
}
// U4 — collect the set of confer gids that this run's PLANS point back at. f2's join key
// (planning-safe.md): a plan's `index.md` frontmatter carries `confer_id: <gid>` (scalar; "" when
// solo). A milestone file may also carry one. We glob the run's planning tier and gather every
// non-empty `confer_id`. review_ready then tests membership: a plan links back to a confer iff that
// confer's own gid is in this set (plan.confer_id === confer.confer_id). Graceful: no planning dir ⇒
// empty set ⇒ nothing is review_ready by the link half (correct — no plan claims the confer).
function planConferBacklinks(run) {
  const links = new Set();
  if (!run || !run.safe_path) return links;
  const planning = path.join(run.safe_path, "planning");
  const files = [path.join(planning, "index.md")];
  for (const f of safeReadDir(path.join(planning, "milestones"))) {
    if (f.endsWith(".md")) files.push(path.join(planning, "milestones", f));
  }
  for (const file of files) {
    let text = "";
    try { text = fs.readFileSync(file, "utf8"); } catch { continue; }
    // Horizontal-whitespace only — a solo plan's `confer_id: ""` (or bare `confer_id:`) must read as
    // empty on its own line, never cross into the next key. Empty ⇒ skipped by the `if (gid)` guard.
    const m = text.match(/^confer_id:[^\S\n]*(.*)$/m);
    if (!m) continue;
    const gid = m[1].trim().replace(/^["']|["']$/g, "");
    if (gid) links.add(gid);
  }
  return links;
}
function apiConferList(res) {
  const out = [];
  // Two runs of one repo share one slug-keyed beat tier (decision 1704, deferred) and — since
  // decision 1700 fanned the tier out to every row rather than the first — both now carry the same
  // `beats_dir`. The confer transcripts under it are ONE set of files, so fold on (tier, confer_id)
  // and list each confer once; without this the un-collapsed rows would duplicate every confer.
  const seenConfers = new Set();
  for (const run of discoverRuns()) {
    if (!run.beats_dir) continue; // a .ledger-only run with no /tmp beats has no confer transcripts
    const cdir = path.join(run.beats_dir, "confer");
    // f2's plan → confer join, computed once per run: which confer gids do this run's plans claim?
    const backlinks = planConferBacklinks(run);
    for (const f of safeReadDir(cdir)) {
      if (!f.endsWith(".jsonl")) continue;
      const conferId = f.replace(/\.jsonl$/, "");
      const fold = `${cdir}\u0000${conferId}`;
      if (seenConfers.has(fold)) continue; // same transcript, already listed for another row of this repo
      seenConfers.add(fold);
      const turns = readTurns(path.join(cdir, f));
      const last = turns.length ? turns[turns.length - 1] : null;
      // (a) the plan back-link, straight from the confer record's `plan:` field (null when absent).
      const { plan, status } = conferRecordFields(run.beats_dir, conferId);
      // (b) review_ready — COMPUTED fresh each list build (decision 0401: panel is the single source
      // of truth, the badge can't lie). TRUE iff BOTH hold:
      //   1. a plan links back to THIS confer: this confer's gid ∈ the run's plan confer_id set
      //      (f2 join: plan.confer_id === confer.confer_id).
      //   2. this confer reached CONSENSUS: reuse the judge's own signal — the confer .md `status:`
      //      flipped to `consensus`, OR the last turn is a judge line with attention CONSENSUS. We
      //      REUSE that verdict; we never re-judge here.
      const planLinksBack = backlinks.has(conferId);
      const isConsensus = status === "consensus"
        || (last && last.from === "judge" && String(last.attention).toUpperCase() === "CONSENSUS");
      // Coerce to a real boolean: `planLinksBack && isConsensus` is `null` when isConsensus is null
      // (status open, no judge turn). The API contract is true/false, never null (decision 0401).
      const review_ready = Boolean(planLinksBack && isConsensus);
      out.push({
        repo: run.repo,
        confer_id: conferId,
        participants: conferParticipants(run.beats_dir, conferId),
        plan: plan, // decision 0402: null ⇒ in-progress-no-plan; a gid ⇒ the reviewed plan
        review_ready, // decision 0401: panel-computed (plan-links-back AND confer-consensus)
        last_turn: last ? { ts: last.ts ?? null, from: last.from ?? null, turn: last.turn ?? null, convergence: last.convergence ?? null, attention: last.attention ?? null } : null,
      });
    }
  }
  sendJSON(res, 200, out);
}

// /api/confer/transcript?id=<id>[&repo=<slug>] — return the matching run's <beats_dir>/confer/<id>.md
// text. With ?repo= we look only in that run; otherwise we scan all runs (the id is unique enough).
function apiConferTranscript(res, query) {
  const id = query.get("id");
  if (!id) return sendJSON(res, 400, { error: "missing ?id" });
  if (/[\\/]|\.\./.test(id)) return sendJSON(res, 400, { error: "invalid id" });
  const repo = query.get("repo");
  const runs = repo ? [pickRun(repo)].filter(Boolean) : discoverRuns();
  if (repo && !runs.length) return sendJSON(res, 404, { error: "unknown repo", repo });
  for (const run of runs) {
    if (!run.beats_dir) continue; // no /tmp beats → no confer transcript dir for this run
    const md = path.join(run.beats_dir, "confer", `${id}.md`);
    let text;
    try { text = fs.readFileSync(md, "utf8"); } catch { continue; }
    return sendText(res, 200, "text/markdown; charset=utf-8", text);
  }
  return sendJSON(res, 404, { error: "confer transcript not found", id });
}

// ================================================================================================
// /api/config/* — wrap the sibling panel-config.mjs CLI (built by m3, in parallel). Tolerate its
// absence: 503 with a clear JSON error instead of crashing.
// ================================================================================================
function configMissing(res) {
  sendJSON(res, 503, { error: "panel-config.mjs not built yet" });
}
async function apiConfigGet(res, query) {
  if (!binPath("panel-config")) return configMissing(res);
  const p = query.get("path");
  if (!p) return sendJSON(res, 400, { error: "missing ?path" });
  const r = await runBinAsync("panel-config", ["--get", p]);
  if (r.missing) return configMissing(res);
  if (!r.ok) return sendJSON(res, 500, { error: "panel-config failed", code: r.code, stderr: r.stderr.trim() });
  let value = r.stdout;
  try { value = JSON.parse(r.stdout); } catch { value = r.stdout.replace(/\n$/, ""); }
  sendJSON(res, 200, { path: p, value });
}
async function apiConfigSet(req, res) {
  if (!binPath("panel-config")) return configMissing(res);
  const body = parseJSONBody(await readBody(req));
  if (!body) return sendJSON(res, 400, { error: "invalid JSON body" });
  if (!body.path) return sendJSON(res, 400, { error: "body needs {path,value}" });
  const value = typeof body.value === "string" ? body.value : JSON.stringify(body.value);
  const r = await runBinAsync("panel-config", ["--set", body.path, value]);
  if (r.missing) return configMissing(res);
  sendJSON(res, r.ok ? 200 : 500, { ok: r.ok, code: r.code, stdout: r.stdout.trim(), stderr: r.stderr.trim() });
}
async function apiConfigSchema(res) {
  if (!binPath("panel-config")) return configMissing(res);
  const r = await runBinAsync("panel-config", ["--schema"]);
  if (r.missing) return configMissing(res);
  if (!r.ok) return sendJSON(res, 500, { error: "panel-config failed", code: r.code, stderr: r.stderr.trim() });
  let schema = r.stdout;
  try { schema = JSON.parse(r.stdout); } catch { /* pass through raw */ }
  sendJSON(res, 200, typeof schema === "string" ? { schema } : schema);
}

// ================================================================================================
// /api/comments — a durable on-disk comment store. Comments for a plan live as a JSON array under
// the relevant run's repo: .ledger/planning/comments/<plan>.comments.json. Reading returns the
// array (empty when none); writing appends-or-updates by id and persists. (Anchoring/UI is m6's
// job — we just store + serve the array durably.)
// ================================================================================================
function commentsFileForPlan(plan, repo) {
  // Reject path-traversal in the plan slug (same rule serveStatic enforces).
  if (typeof plan !== "string" || !plan || plan.includes("/") || plan.includes("\\") || plan.includes("..")) {
    return { invalid: true };
  }
  // Run selection goes through the shared resolver: explicit repo → that run; else the server's
  // own cwd repo; else first run with a .ledger/.
  const run = pickRun(repo);
  let safePath = run && run.safe_path;
  // When the repo isn't discoverable on disk, fall back to a local .ledger next to ourselves so the
  // store is still durable rather than lost.
  if (!safePath) {
    const local = path.join(SELF_DIR, "..", "..", "..", ".ledger");
    safePath = local;
  }
  const dir = path.join(safePath, "planning", "comments");
  return { dir, file: path.join(dir, `${plan}.comments.json`) };
}
function apiCommentsGet(res, query) {
  const plan = query.get("plan");
  if (!plan) return sendJSON(res, 400, { error: "missing ?plan" });
  const f = commentsFileForPlan(plan, query.get("repo"));
  if (f.invalid) return sendJSON(res, 400, { error: "invalid plan" });
  const arr = readJSON(f.file);
  sendJSON(res, 200, Array.isArray(arr) ? arr : []);
}
async function apiCommentsPost(req, res) {
  const body = parseJSONBody(await readBody(req));
  if (!body || typeof body !== "object") return sendJSON(res, 400, { error: "invalid JSON body" });
  const plan = body.plan || body.plan_id;
  if (!plan) return sendJSON(res, 400, { error: "comment needs a plan/plan_id" });
  const f = commentsFileForPlan(plan, body.repo);
  if (f.invalid) return sendJSON(res, 400, { error: "invalid plan" });
  const { dir, file } = f;
  let arr = readJSON(file);
  if (!Array.isArray(arr)) arr = [];
  const comment = { ...body };
  if (!comment.id) comment.id = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  if (!comment.created) comment.created = nowISO();
  comment.updated = nowISO();
  const idx = arr.findIndex((c) => c && c.id === comment.id);
  if (idx >= 0) arr[idx] = { ...arr[idx], ...comment };
  else arr.push(comment);
  try {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(arr, null, 2));
    fs.renameSync(tmp, file);
  } catch (e) {
    return sendJSON(res, 500, { error: "could not persist comment", detail: String(e && e.message || e) });
  }
  sendJSON(res, 200, { ok: true, id: comment.id, count: arr.length, comment });
}


// ================================================================================================
// sendThread — open (or follow up on) a durable safe thread AS THE USER. Two layers, in order:
//   1) If a real coordination worktree exists (`_safe`, legacy `_ledger`/`_hub` — the canonical
//      multi-agent layout), delegate to safe-write --send — full behaviour (cross-OS write-lock,
//      fetch+reset, committed safe-branch thread). The panel then appends the fast-lane inbox line
//      itself (--send has no fast lane of its own; only --broadcast-save delivers one), so a chat
//      message reaches BOTH tiers: the durable git thread and the ≤60s-polled inbox-<id>.md.
//   2) Otherwise (a run whose .safe/ lives in the repo itself, e.g. an Auto in-session run with no
//      coordination worktree — exactly why /api/messages/send used to 400), write the thread file
//      DIRECTLY into <safe_path>/threads/, in the SAME format safe-write uses, so a future
//      Threadmill reads it identically — and deliver the fast-lane inbox line here too. This is
//      DEGRADED MODE: the thread is durable on disk but NOT committed to the safe branch, so the
//      response says so LOUDLY ({degraded:true, warning}) instead of silently looking equivalent.
// Returns {ok, mode, repo, tid, fast_lane, ...} or {ok:false, error}.
// ================================================================================================
function safeWorktreeExists(run) {
  // safe-write resolves its coordination worktree at <mainClone>/../<repoName>-worktrees/, probing
  // `_safe` first, then legacy `_ledger`/`_hub` (or SAFE_WORKTREE/LEDGER_WORKTREE). Mirror that
  // probe so we only delegate when --send can actually work.
  // Read-both: a coordination worktree counts if it holds .safe/ OR a legacy .ledger/ / .agents-hub/.
  // (Two probe bugs fixed here, §8.1: (a) only `_ledger` was probed, so the CURRENT `_safe` layout
  // always fell through to the uncommitted Layer-2 local write and the message never reached the
  // branch the peasants read; (b) the probe derived the repo root from dirname(safe_path) — for a
  // record LIVING IN `_safe` that is the coordination worktree itself, yielding a garbage sibling
  // path like `…/_safe-worktrees/_ledger`. A record already inside a coordination worktree IS the
  // proof the worktree exists.)
  const hasRecordDir = (dir) => fs.existsSync(path.join(dir, ".safe")) ||
    fs.existsSync(path.join(dir, ".ledger")) || fs.existsSync(path.join(dir, ".agents-hub"));
  try {
    const envWt = process.env.SAFE_WORKTREE || process.env.LEDGER_WORKTREE;
    if (envWt) return hasRecordDir(envWt);
    if (!run || !run.safe_path) return false;
    const recordHome = path.dirname(run.safe_path);
    if (COORD_WORKTREE_BASES.has(path.basename(recordHome))) return true; // the record IS in _safe/_ledger/_hub
    // In-repo record: probe the sibling coordination worktrees next to the run's feature worktree.
    const repoRoot = run.worktree || recordHome;
    const wtRoot = path.join(path.dirname(repoRoot), `${path.basename(repoRoot)}-worktrees`);
    for (const name of ["_safe", "_ledger", "_hub"]) {
      if (hasRecordDir(path.join(wtRoot, name))) return true;
    }
    return false;
  } catch { return false; }
}

// Panel-side fast-lane delivery — the EXACT line shape safe-write's fastLaneDeliver writes and the
// Peasant already polls + acks (`- <text> (hash: <h>)`, appended to <beats>/inbox-<id>.md). Kept in
// lockstep with safe-write.mjs (same FNV-1a hash recipe); best-effort — the git thread is the
// durable record, so a beat-dir write failure degrades to fast_lane:"unavailable", never an error.
function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
function panelFastLaneDeliver(run, to, text) {
  if (!to || to === "broadcast") return null; // fan-out is the broadcast wire's job, not one inbox file
  try {
    const dir = run.beats_dir || beatsDirFor(run.repo); // same slug recipe the writers use
    fs.mkdirSync(dir, { recursive: true });
    const h = fnv1a(`${to}:${text}:${nowISO()}`);
    fs.appendFileSync(path.join(dir, `inbox-${to}.md`), `- ${text} (hash: ${h})\n`);
    return h;
  } catch { return null; }
}

function tsForThreadId() {
  // safe-write's fmtTs → compact ISO without separators, e.g. 20260626T051203Z. Match it loosely.
  return nowISO().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

function directWriteThread(run, to, topic, message) {
  // SECURITY: `to` and `topic` become filename components (`-user-asks-<to>-<topic>.md`), so they
  // must be safe single tokens — never path separators or `..` (else an arbitrary-file write escapes
  // threadsDir). Mirror safe-write's own validation: `to` is a single id, `topic` is 1-4 kebab words.
  if (/[\\/]|\.\./.test(String(to))) throw new Error("invalid 'to'");
  if (!/^[a-z0-9]+(-[a-z0-9]+){0,3}$/.test(String(topic))) throw new Error("invalid 'topic' (1-4 kebab words)");
  const threadsDir = path.join(run.safe_path, "threads");
  fs.mkdirSync(threadsDir, { recursive: true });
  const t = nowISO();
  // Follow up on an open thread on the same (from=user, to, topic), like safe-write does.
  let existing = null;
  try {
    existing = fs.readdirSync(threadsDir)
      .filter((f) => f.endsWith(`-user-asks-${to}-${topic}.md`))
      .sort().reverse()
      .find((f) => /^status:\s*open\s*$/m.test(fs.readFileSync(path.join(threadsDir, f), "utf8")));
  } catch { /* none */ }
  let tid, file, text;
  if (existing) {
    tid = existing.replace(/\.md$/, "");
    file = path.join(threadsDir, existing);
    text = fs.readFileSync(file, "utf8").replace(/^updated:.*$/m, `updated: ${t}`)
      + `\n## user @ ${t}\n\n${message}\n`;
  } else {
    tid = `${tsForThreadId()}-user-asks-${to}-${topic}`;
    file = path.join(threadsDir, `${tid}.md`);
    text = ["---", `id: ${tid}`, "opened_by: user", `addressed_to: ${to}`, "status: open",
      `created: ${t}`, `updated: ${t}`, `tags: [${topic}]`, "on_behalf_of: user", "---", "",
      `## user @ ${t}`, "", message, ""].join("\n");
  }
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
  return { tid, file: path.basename(file), followed_up: !!existing };
}

// The fast-lane nudge text for one chat message: tells the agent WHICH thread awaits and how to
// answer (the agent replies with safe-write --reply so the answer lands back in the git thread the
// panel streams). Bounded — the full message body lives in the thread, not the inbox line.
function chatFastLaneText(tid, message) {
  const head = String(message).replace(/\s+/g, " ").slice(0, 80);
  return `user message in thread ${tid}: "${head}" — reply: safe-write --reply ${tid}`;
}

// ONE INTENT, ONE INSTRUCTION (backlog 20260812-0200). The save baton is NOT a chat message, and
// chatFastLaneText was wrong for it in two ways at once: it led with prose, and its 80-char bound
// truncated the very command it was delivering ("… run /threadmill-sc"), then told the Peasant to
// `safe-write --reply` — i.e. to ANSWER a message rather than to save. Meanwhile --broadcast-save's
// own fast lane writes `/threadmill-scr — <body…>`. A Peasant that got both read two contradictory
// instructions for one operator intent in one inbox file. So the baton writes the SAME line shape as
// the wire: the command FIRST, where neither the eye nor the bound can lose it, then the reason.
// safe-write is the reference (it is the going-down orchestrator's path, and cs1's file this wave) —
// this side moves to match it, never the reverse.
function saveFastLaneText(message) {
  return `/threadmill-scr — ${String(message).slice(0, 80)}`;
}

// `fastLaneText(tid, message)` overrides the inbox line for callers whose intent is not "a human
// wrote to you" — the save baton is the one such caller. Defaults to the chat wording.
async function sendThread(repo, to, topic, message, fastLaneText = chatFastLaneText) {
  const run = pickRun(repo);
  // A WRITE. Decision 1701: an ambiguous repo basename is refused with the candidates named, not
  // resolved to whichever run sorted first — a message delivered to the wrong run is not recoverable.
  if (!run) return { ok: false, error: noRunError(repo), ambiguous: !!pickAmbiguityFor(repo), candidates: (pickAmbiguityFor(repo) || {}).candidates || null };
  if (!run.safe_path) return { ok: false, error: `run '${run.repo}' has no .safe/ on disk` };
  // Layer 1: a real coordination worktree (`_safe`/legacy) → delegate to safe-write --send (the
  // committed safe-branch thread), then append the fast-lane inbox line ourselves (--send has none).
  if (safeWorktreeExists(run)) {
    const base = resolveBase(run);
    // AGENT_ID=user is the sender identity (opened_by: user in the thread frontmatter). NOTE: no
    // --on-behalf-of here — that flag is Threadmill-relay provenance ONLY (safe-write dies unless
    // the sender is the orchestrator); passing it with AGENT_ID=user made EVERY panel Layer-1 send fail (§8.1).
    const env = { AGENT_ID: "user", LEDGER_BASE: base || "main" };
    // Forward this run's beats dir so any beat-tier resolution inside safe-write matches the slug
    // the peasants actually beat under (same class of bug as broadcastSave — see its comment).
    if (run.beats_dir) env.SAFE_BEATS_DIR = run.beats_dir;
    // cwd = the FEATURE worktree: safe-write derives repo/worktree names from the caller's repo via
    // git-common-dir, and dirname(safe_path) can be the `_safe` worktree itself (wrong slug basename).
    const cwd = run.worktree || path.dirname(run.safe_path);
    const r = await runBinAsync("safe-write", [
      "--send", to, "--topic", topic, "--message", message,
    ], { cwd, env });
    if (r.missing) return { ok: false, error: "safe-write.mjs not found" };
    const stdout = (r.stdout || "").trim();
    // safe-write prints `SENT <tid>` on success — carry the tid so the client and the fast lane know
    // exactly which thread this message landed in.
    const tid = (stdout.match(/^SENT\s+(\S+)/m) || [])[1] || null;
    const result = { ok: r.ok, mode: "safe-write", repo: run.repo, base: base || "main", tid,
                     code: r.code, stdout, stderr: (r.stderr || "").trim() };
    if (r.ok) {
      const hash = panelFastLaneDeliver(run, to, fastLaneText(tid || `(topic ${topic})`, message));
      result.inbox_hash = hash;
      result.fast_lane = hash ? "delivered" : "unavailable";
    }
    return result;
  }
  // Layer 2 (DEGRADED): direct durable write into <safe_path>/threads/ (works for any layout), plus
  // the same fast-lane inbox delivery. Loud about what it is NOT: the thread is on disk but not
  // committed to the safe branch — an agent reading the safe from git will not see it until someone
  // commits the record.
  try {
    const out = directWriteThread(run, to, topic, message);
    const hash = panelFastLaneDeliver(run, to, fastLaneText(out.tid, message));
    const warning = `DEGRADED chat send: no coordination worktree (_safe/_ledger) found for '${run.repo}' — ` +
      `the thread was written locally to ${path.join(path.basename(run.safe_path), "threads", out.file)} but NOT ` +
      `committed to the safe branch; fast-lane inbox ${hash ? "delivered" : "UNAVAILABLE"}. ` +
      `An agent reading the safe from git will not see this message until the record is committed.`;
    console.error(`threadmill-panel: ${warning}`);
    return { ok: true, mode: "direct", degraded: true, warning, repo: run.repo, ...out,
             inbox_hash: hash, fast_lane: hash ? "delivered" : "unavailable" };
  } catch (e) {
    return { ok: false, error: `could not write thread: ${String(e && e.message || e)}` };
  }
}

// ================================================================================================
// /api/messages/send — open/append a durable safe thread AS THE USER. Body {to, topic, message, repo?}.
// Works for every run layout (delegates to safe-write --send when a coordination worktree exists,
// else writes the thread file directly into <safe_path>/threads/ in DEGRADED mode — see sendThread).
// Sender identity: AGENT_ID=user. Response carries {tid, fast_lane, degraded?, warning?}.
// ================================================================================================
async function apiMessagesSend(req, res) {
  const body = parseJSONBody(await readBody(req));
  if (!body) return sendJSON(res, 400, { error: "invalid JSON body" });
  const { to, topic, message, repo } = body;
  if (!to || !topic || !message) return sendJSON(res, 400, { error: "body needs {to, topic, message}" });
  // SECURITY: to/topic become thread-filename components — reject traversal / bad topic at the boundary
  // (clean 400 instead of a 500-via-catch from directWriteThread's sink guard).
  if (/[\\/]|\.\./.test(to)) return sendJSON(res, 400, { error: "invalid 'to'" });
  if (!/^[a-z0-9]+(-[a-z0-9]+){0,3}$/.test(topic)) return sendJSON(res, 400, { error: "invalid 'topic' (1-4 kebab words)" });
  const r = await sendThread(repo, to, topic, message);
  sendJSON(res, r.ok ? 200 : (r.error ? 400 : 500), r);
}

// ================================================================================================
// /api/compact — DELIVER the /threadmill-scr command to a Peasant (the save baton). Two shapes:
//
//   PER-PEASANT (unchanged): body {id, repo?} → one durable `compact` thread to <id> via sendThread.
//   FLEET-WIDE  (m-bs3):     body {fleet:true | all:true | id:"*"|"broadcast"}[, repo?, targets?,
//                            liveness_min?] → fire the going-down orchestrator's --broadcast-save wire
//                            (f8/m-bs2), which fans the SAME save signal to EVERY live Peasant over the
//                            three transports (durable per-id `save` git thread = this baton generalized
//                            to N ids, the inbox fast lane, the file-watcher attention wake) in one
//                            commit and records broadcast-save/<ts>.json. `targets` (array or csv) pins
//                            an explicit set (still filtered to live by the wire); `liveness_min`
//                            overrides the freshness window.
//
// m-ctx-baton: this is no longer a soft "compact-when-ready" nudge — it delivers the exact command, the
// one path, so each Peasant runs the save→/clear→resume contract at its next clean step boundary.
// ================================================================================================
// Kept deliberately parallel to safe-write.mjs's SAVE_COMMAND (the --broadcast-save body): same
// command, same three steps, same order, differing only in the TRIGGER each one reports (this one is
// the operator pressing the baton at a fill threshold; that one is the orchestrator going down).
const COMPACT_MESSAGE =
  "Your context is filling up — run /threadmill-scr now (at your next clean step boundary): it saves " +
  "a resume-ready handoff to the safe (exactly what /threadmill-resume reads), then /clear, then " +
  "resumes from next_step. Do it the way Threadmill prescribes so the next start is cheap and lossless.";

// Is this /api/compact body a FLEET request (fan to all live Peasants) rather than a single Peasant?
// The reserved id-sentinels that mean "fan to the whole fleet" (kept for ergonomics alongside the
// {fleet:true} boolean). One data list, no duplicated vocabulary. NOTE (backlog L5): overloading
// body.id with these words makes an agent literally named 'all'/'fleet'/'broadcast' untargetable
// individually — the deeper fix (a dedicated fleet channel, no reserved ids) is deferred there.
const FLEET_ID_WORDS = new Set(["*", "broadcast", "all", "fleet"]);
function isFleetCompact(body) {
  return body.fleet === true || body.all === true || body.broadcast === true || FLEET_ID_WORDS.has(body.id);
}

// Fire f8's --broadcast-save wire for the resolved run. Returns a structured result (never throws).
// Degrades gracefully: a safe-write/safe-write that predates the wire ("no mode"/"unknown") surfaces
// a clear error instead of a 500, and a missing bin is reported as such.
async function broadcastSave(repo, { targets, livenessMin } = {}) {
  const run = pickRun(repo);
  // A WRITE (decision 1701) — see sendThread. Ambiguity is reported, never guessed through.
  if (!run) return { ok: false, error: noRunError(repo), ambiguous: !!pickAmbiguityFor(repo), candidates: (pickAmbiguityFor(repo) || {}).candidates || null };
  if (!run.safe_path) return { ok: false, error: `run '${run.repo}' has no .safe/ on disk` };
  const base = resolveBase(run) || "main";
  const args = ["--broadcast-save"];
  if (targets != null) {
    // Accept an array or a csv string; sanitize to safe single tokens (ids become thread filename
    // components inside the wire — reject traversal / separators at the boundary).
    const list = (Array.isArray(targets) ? targets : String(targets).split(","))
      .map((t) => String(t).trim()).filter(Boolean);
    for (const t of list) if (/[\\/]|\.\./.test(t)) return { ok: false, error: `invalid target '${t}'` };
    if (list.length) args.push("--targets", list.join(","));
  }
  if (livenessMin != null && String(livenessMin).trim() && /^\d+$/.test(String(livenessMin).trim())) {
    args.push("--liveness-min", String(livenessMin).trim());
  }
  // The wire resolves its `_safe`/`_ledger` worktree from the caller's repo via git-common-dir, so run
  // it in the feature worktree (re-keyed safe_path → its parent both resolve the same shared .git).
  // AGENT_ID=threadmill is REQUIRED by the wire — only the going-down orchestrator fans the save signal.
  //
  // CRITICAL: forward this run's beats dir as SAFE_BEATS_DIR. The wire enumerates LIVE peasants by
  // reading <beats>/<id>.jsonl, and its own beatsDir() otherwise falls back to a slug derived from
  // the caller's git-toplevel basename — which is the (re-keyed) MAIN CLONE here, NOT the slug the
  // peasants actually beat under. Without this, beatAge() finds no beat file for any peasant, every
  // one is skipped as "no-beat-file", and the fleet save fans to NOBODY while the orchestrator clears.
  // run.beats_dir is the exact dir discovery attached for this run; safeForRun forwards it the same way.
  const cwd = run.worktree || path.dirname(run.safe_path);
  const env = { AGENT_ID: "threadmill", LEDGER_BASE: base };
  if (run.beats_dir) env.SAFE_BEATS_DIR = run.beats_dir;
  const r = await runBinAsync("safe-write", args, { cwd, env });
  if (r.missing) return { ok: false, error: "safe-write.mjs not found" };
  const out = (r.stdout || "").trim();
  const line = out.split("\n").map((s) => s.trim()).find((s) => s.startsWith("BROADCAST-SAVE")) || "";
  const m = line.match(/^BROADCAST-SAVE\s+(\S+)\s+targets=(.*)$/);
  const result = {
    ok: r.ok, mode: "broadcast-save", repo: run.repo, base, code: r.code,
    stdout: out, stderr: (r.stderr || "").trim(),
  };
  if (m) { result.record_id = m[1]; result.targets = m[2] ? m[2].split(",").filter(Boolean) : []; }
  else if (/no live Peasants/.test(line)) { result.record_id = null; result.targets = []; result.no_live = true; }
  // A non-zero exit with no recognizable BROADCAST-SAVE line is most likely an older wire (the mode
  // doesn't exist) — make that legible rather than a bare 500.
  if (!r.ok && !m && !result.no_live) {
    result.error = result.stderr || "broadcast-save failed (the installed safe-write may predate --broadcast-save)";
  }
  return result;
}

async function apiCompact(req, res) {
  const body = parseJSONBody(await readBody(req));
  if (!body) return sendJSON(res, 400, { error: "invalid JSON body" });
  const { id, repo } = body;
  // FLEET-WIDE: fan the save signal to every live Peasant via the broadcast-save wire.
  if (isFleetCompact(body)) {
    const r = await broadcastSave(repo, { targets: body.targets, livenessMin: body.liveness_min });
    return sendJSON(res, r.ok ? 200 : (r.error ? 400 : 500), r);
  }
  // PER-PEASANT: the single-id baton (unchanged).
  if (!id) return sendJSON(res, 400, { error: "body needs {id} (or {fleet:true} for all live Peasants)" });
  // SECURITY: id is passed as the thread `to` (a filename component) — reject traversal. (topic is the
  // hardcoded "compact", already safe.)
  if (/[\\/]|\.\./.test(id)) return sendJSON(res, 400, { error: "invalid id" });
  const r = await sendThread(repo, id, "compact", COMPACT_MESSAGE, (_tid, msg) => saveFastLaneText(msg));
  sendJSON(res, r.ok ? 200 : (r.error ? 400 : 500), r);
}

// ================================================================================================
// /api/runs/archive — archive (clear) ONE RUN's ephemeral /tmp beat tier. Body {repo:<target>} or
// {repos:[<target>,…]} for batch, where a target is anything the ONE run selector resolves: a run
// `key`, the run's own `run_id`, or a repo basename that names exactly ONE run.
// Returns {archived:[{repo, run_id, key, scope, freed_bytes}], errors:[{repo, error}]}.
//
// This is the ONE genuinely destructive op in the whole server — it removes files — so it is guarded
// by THREE independent layers before any fs op runs:
//   1. TARGET SANITIZE — the target is a single path component; reject anything with / \ or .. (the
//      same ID_TRAVERSAL guard the other id-bearing routes use). 400 on an invalid target. (This is
//      also why `record_path` is not a usable HTTP target here even though pickRun accepts one
//      in-process: the guard rejects every value carrying a path separator. `run_id` round-trips.)
//   2. RESOLVE THE RUN, NEVER THE REPO (backlog 20260909-2300). The delete target is the RESOLVED
//      RUN's own tier — `run.beats_dir`: the `local_beats_dir` its record declares, else the
//      repo-keyed shared one — and NOT `beatsDirFor(<argument>)`. It used to be the latter: the
//      target was recomputed from the repo BASENAME and pickRun was consulted only to place the LOG
//      line, so with two runs of one repo, archiving either rmSync'd the tier BOTH were beating
//      into. A target that resolves to more than one run is a QUESTION, not a target: for a delete
//      it is refused (400, candidates named), never answered by sort order.
//   3. UNDER-BEATS-ROOT — the tier must resolve strictly UNDER a beats root (/tmp/claude/safe, or
//      the legacy /tmp/claude/ledger). A dir resolving outside is refused, never deleted — INCLUDING
//      one a run declared for itself: a record's own field is a hint, not a licence to rm a path.
//
// SHARED TIER → SCOPED DELETE. Until the tier is keyed per run (decision 1704, deferred in backlog
// 20260910-0100) N runs of one repo share ONE slug-keyed dir, so that dir is no single run's to
// remove. When any OTHER discovered run is beating into it we delete only the per-agent artifacts
// THIS run's record accounts for (`<id>.jsonl`, `<id>.metrics.jsonl`, `inbox-<id>.md` for each of its
// own agents, minus any id a sharer also claims) and leave the directory — and every other run's
// beats — standing. When the tier is exclusive (the common case: one run of a repo, and every run
// that declares its own `local_beats_dir`) the whole dir goes, exactly as before.
//
// We delete ONLY the /tmp beats tier (the ephemeral beat files). We NEVER touch the repo's .safe/
// git dir — that is durable git state. A best-effort archival line is appended to
// <safe_path>/archived-runs.jsonl when that safe dir exists + is writable (a log-write failure
// never fails the request). A missing/already-gone beats dir is reported in `errors`, never a 500.
// ================================================================================================

// Best-effort recursive sum of file sizes under a dir (the bytes we'll free). Never throws.
function dirSizeBytes(dir) {
  let total = 0;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return 0; }
  for (const e of entries) {
    const abs = path.join(dir, e.name);
    try {
      if (e.isDirectory()) total += dirSizeBytes(abs);
      else { const st = fs.statSync(abs); total += st.size; }
    } catch { /* unreadable entry — skip */ }
  }
  return total;
}

// The per-agent artifacts a beat tier holds, and the agent id each one belongs to: `<id>.jsonl` (the
// beat log), `<id>.metrics.jsonl` (its context-fill series) and `inbox-<id>.md` (the fast lane).
// Everything else a tier can hold is run-agnostic (confer/, safe-push.override.json,
// safe-push.status.json), so nothing else is ATTRIBUTABLE to a run — and a scoped delete, which may
// only remove what it can attribute, leaves all of it alone. Returns null for an unattributable name.
function beatArtifactAgentId(name) {
  if (name.startsWith("inbox-") && name.endsWith(".md")) return name.slice(6, -3) || null;
  if (name.endsWith(".metrics.jsonl")) return name.slice(0, -14) || null;
  if (name.endsWith(".jsonl")) return name.slice(0, -6) || null;
  return null;
}

// The agent ids ONE run's record accounts for (its `agents/*.json`). The record is the only thing
// that makes a SHARED tier divisible: the dir's name is a repo basename and says nothing about which
// run wrote which file, while each record names its own agents. Ids are ID_TRAVERSAL-screened because
// they are about to be joined onto a delete path.
function runAgentIds(run) {
  const ids = new Set();
  if (!run || !run.safe_path) return ids;
  const dir = path.join(run.safe_path, "agents");
  for (const f of safeReadDir(dir)) {
    if (!f.endsWith(".json")) continue;
    const ag = readJSON(path.join(dir, f));
    const id = ag && typeof ag.id === "string" ? ag.id.trim() : "";
    if (id && !ID_TRAVERSAL.test(id)) ids.add(id);
  }
  return ids;
}

// Archive a single target. Returns {repo, run_id, key, scope, freed_bytes} on success, or
// {repo, error, status?} on failure (status carries an HTTP code for the single-target path; batch
// ignores it and reports the error entry). `scope` is "tier" when the whole directory went, or
// "run-files" when the tier is shared and only this run's own artifacts were cleared.
function archiveOneRun(target) {
  if (typeof target !== "string" || !target || ID_TRAVERSAL.test(target)) {
    return { repo: target ?? null, error: "invalid slug", status: 400 };
  }
  // LAYER 2: the RUN, not the repo. A delete has to name exactly one run, so the ambiguity pickRun
  // reports is fatal here rather than cosmetic — refuse with the candidates named (the same body the
  // three write routes hand back) instead of deleting whichever run happened to sort first.
  const run = pickRun(target);
  if (!run) {
    const amb = pickAmbiguityFor(target);
    return {
      repo: target, error: noRunError(target), status: 400,
      ambiguous: !!amb, candidates: (amb && amb.candidates) || null,
    };
  }
  const repo = run.repo || target;
  // The resolved run's OWN tier: its declared local_beats_dir (attached as beats_dir in discovery,
  // precedence 1), else the repo-keyed shared dir read-both (prefer /safe, fall back to the legacy
  // /ledger dir). LAYER 3 then proves it lives strictly under a beats root — we don't trust a stored
  // or declared path blindly, whoever named it.
  const beatsDir = run.beats_dir || run.local_beats_dir || beatsDirFor(repo);
  const resolved = path.resolve(beatsDir);
  let underARoot = false;
  for (const r of beatsRoots()) {
    const root = path.resolve(r);
    const rootPrefix = root.endsWith(path.sep) ? root : root + path.sep;
    if (resolved === root) {
      return { repo, error: "refusing to delete the beats root itself", status: 400 };
    }
    if (resolved.startsWith(rootPrefix)) underARoot = true;
  }
  if (!underARoot) {
    return { repo, error: "beats dir escapes beats root — refusing to delete", status: 400 };
  }
  // Missing dir → treat as already-archived; report as an error entry, never throw.
  let existed = false;
  try { existed = fs.existsSync(resolved); } catch { existed = false; }
  if (!existed) return { repo, error: "beats dir not found (already archived?)" };

  // WHO ELSE IS BEATING INTO THIS EXACT DIR? Under the repo-keyed default every run of one repo is,
  // so the tier is shared and only this run's own artifacts may go. Compared by canonicalized path
  // (realpath-then-resolve), so /tmp vs /private/tmp is one dir, not two.
  const sharers = discoverRuns().filter((r) => r.key !== run.key && r.beats_dir && samePath(r.beats_dir, resolved));
  let freed = 0, files_deleted = null, scope = "tier";
  if (!sharers.length) {
    freed = dirSizeBytes(resolved);
    try {
      fs.rmSync(resolved, { recursive: true, force: true });
    } catch (e) {
      return { repo, error: `delete failed: ${String(e && e.message || e)}`, status: 500 };
    }
  } else {
    scope = "run-files";
    // An id a sharer ALSO claims is not attributable to this run (two records naming one agent id is
    // the same class of question as an ambiguous target) — so it stays.
    const theirs = new Set();
    for (const s of sharers) for (const id of runAgentIds(s)) theirs.add(id);
    const mine = new Set([...runAgentIds(run)].filter((id) => !theirs.has(id)));
    const names = safeReadDir(resolved).filter((n) => {
      const id = beatArtifactAgentId(n);
      return !!id && mine.has(id);
    });
    if (!names.length) {
      return {
        repo, status: 409, shared: true,
        error: `beat tier ${resolved} is shared with ${sharers.length} other run(s) `
          + `(${sharers.map((s) => s.run_id || s.record_path || s.key).join(", ")}) and no file in it is `
          + `attributable to this run alone — refusing to delete another run's beats`,
      };
    }
    files_deleted = 0;
    for (const n of names) {
      const abs = path.join(resolved, n);
      try {
        const st = fs.statSync(abs);
        if (!st.isFile()) continue;          // only ever the flat per-agent artifacts, never a subtree
        fs.rmSync(abs, { force: true });
        freed += st.size;
        files_deleted++;
      } catch { /* raced or unreadable — skip it; freed_bytes reports what actually went */ }
    }
  }
  // Best-effort archival log into the DURABLE .safe (never the thing we just deleted). Failures
  // here must not fail the request — the archive itself already succeeded.
  if (run.safe_path) {
    try {
      const line = JSON.stringify({
        ts: nowISO(), event: "run-archived", repo, run_id: run.run_id ?? null, key: run.key,
        scope, freed_bytes: freed, files_deleted, beats_dir: resolved,
      }) + "\n";
      fs.appendFileSync(path.join(run.safe_path, "archived-runs.jsonl"), line);
    } catch { /* log-only — swallow */ }
  }
  return { repo, run_id: run.run_id ?? null, key: run.key, scope, files_deleted, freed_bytes: freed };
}

async function apiRunsArchive(req, res) {
  const body = parseJSONBody(await readBody(req));
  if (!body || typeof body !== "object") return sendJSON(res, 400, { error: "invalid JSON body" });
  // This route is mutating (it deletes a beats dir), so drop the discovery + /api/runs caches up front:
  // a follow-up /api/runs must reflect the archive immediately rather than wait out the 15s/3s TTLs.
  _discoverMemo = null;
  _runsCache = null;
  // Accept {repo} (single) or {repos:[…]} (batch). Normalize to a list.
  let slugs = [];
  if (Array.isArray(body.repos)) slugs = body.repos;
  else if (body.repo != null) slugs = [body.repo];
  if (!slugs.length) return sendJSON(res, 400, { error: "body needs {repo} or {repos:[…]}" });

  // The success entry every shape returns: the run it actually resolved, not just the argument.
  const entry = (r) => ({ repo: r.repo, run_id: r.run_id ?? null, key: r.key ?? null, scope: r.scope, files_deleted: r.files_deleted ?? null, freed_bytes: r.freed_bytes });
  // Single-target shape: a REFUSAL carries its own HTTP status (400 invalid/unknown/ambiguous, 409 a
  // shared tier with nothing attributable, 500 a failed delete) — the destructive route is loud
  // about a target it would not serve rather than silently 200-ing. Only the idempotent
  // already-archived case (no status) stays a 200 with the reason in `errors`.
  if (slugs.length === 1) {
    const r = archiveOneRun(slugs[0]);
    _discoverMemo = null; _runsCache = null;   // the tier changed on disk — the next /api/runs must re-scan
    if (r.error && r.status) {
      return sendJSON(res, r.status, {
        error: r.error, repo: r.repo, ambiguous: !!r.ambiguous, candidates: r.candidates || null,
        shared: !!r.shared, archived: [], errors: [{ repo: r.repo, error: r.error }],
      });
    }
    if (r.error) return sendJSON(res, 200, { archived: [], errors: [{ repo: r.repo, error: r.error }] });
    return sendJSON(res, 200, { archived: [entry(r)], errors: [] });
  }

  // Batch: process each independently; a refused target lands in `errors`, not a global non-2xx.
  const archived = [], errors = [];
  for (const slug of slugs) {
    const r = archiveOneRun(slug);
    if (r.error) errors.push({ repo: r.repo, error: r.error });
    else archived.push(entry(r));
  }
  _discoverMemo = null; _runsCache = null;     // as above, once for the whole batch
  sendJSON(res, 200, { archived, errors });
}

// ================================================================================================
// /api/plan — read plan + decisions from the relevant run's .ledger/planning/ (milestones/*.md,
// decisions/*.md) and any confer verdict from .ledger/confer/. Returns
// {milestones:[...], decisions:[...], confer:{verdict?, confer_id?}}.
// ================================================================================================
function readMdDir(dir) {
  const out = [];
  for (const f of safeReadDir(dir)) {
    if (!f.endsWith(".md")) continue;
    let text = "";
    try { text = fs.readFileSync(path.join(dir, f), "utf8"); } catch { /* unreadable */ }
    out.push({ name: f, text });
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}
// Resolve THIS plan's own confer verdict — scoped to the run, never an arbitrary first .md.
//
// Confers physically live in TWO places: a confer's live back-and-forth sits in the off-git beat
// tier (<beats_dir>/confer/<id>.md|.jsonl), and only the staged verdict copy lands in the durable
// <safe_path>/confer/<id>.md. The old code returned the FIRST .md in <safe_path>/confer/ with
// no scoping at all — so a plan could surface (and the client's single-item auto-select then opened)
// a confer that belongs to a COMPLETELY DIFFERENT run/project. The fix: only ever consider confers
// that belong to THIS run, and among those pick deterministically (newest by mtime).
//
// Belonging is decided by the confer .md frontmatter `repo_root:` — it names the repo the confer was
// opened in. We accept a confer iff its repo_root resolves to this run's worktree (or the parent of
// its safe_path). We scan both the durable safe confer dir and the run's own beats confer dir;
// confers from OTHER runs' dirs are never reachable here because we only read this run's two dirs AND
// re-check repo_root. Returns {verdict?, confer_id?} for the chosen confer, or {} when this run has
// none — which is the correct answer (no spurious cross-project link).
// Canonicalize a path for comparison: realpath (follows symlinks like macOS /tmp→/private/tmp, so
// a confer's repo_root recorded as the canonical path still matches a run worktree kept as the
// symlinked path) and fall back to a plain resolve when the path doesn't exist on disk.
function canonPath(p) {
  if (!p) return null;
  try { return fs.realpathSync(p); } catch { /* not on disk */ }
  try { return path.resolve(p); } catch { return null; }
}
function conferVerdictForRun(run) {
  if (!run) return {};
  const ownRoots = new Set();
  for (const p of [run.worktree, run.safe_path && path.dirname(run.safe_path)]) {
    const c = canonPath(p);
    if (c) ownRoots.add(c);
  }
  const dirs = [];
  if (run.safe_path) dirs.push(path.join(run.safe_path, "confer"));
  if (run.beats_dir) dirs.push(path.join(run.beats_dir, "confer"));

  const seen = new Set(); // de-dupe the same confer id staged into both tiers
  const candidates = [];
  for (const cdir of dirs) {
    for (const f of safeReadDir(cdir)) {
      if (!f.endsWith(".md")) continue;
      const full = path.join(cdir, f);
      let text = "";
      try { text = fs.readFileSync(full, "utf8"); } catch { continue; }
      const status = (text.match(/^status:\s*(\S+)/m) || [])[1] || null;
      const conferId = (text.match(/^confer_id:\s*(\S+)/m) || [])[1] || f.replace(/\.md$/, "");
      const repoRoot = (text.match(/^repo_root:\s*(\S+)/m) || [])[1] || null;
      // Scope to THIS run: if the confer names a repo_root, it must resolve to one of the run's own
      // roots. A confer with NO repo_root is only trusted when it lives in the run's OWN safe dir
      // (the durable, run-local tier) — never when found loose in a shared beats dir.
      let belongs = false;
      if (repoRoot) {
        const c = canonPath(repoRoot);
        belongs = c != null && ownRoots.has(c);
      } else {
        belongs = run.safe_path != null && cdir.startsWith(path.join(run.safe_path, "confer"));
      }
      if (!belongs) continue;
      if (seen.has(conferId)) continue;
      seen.add(conferId);
      let mtime = 0;
      try { mtime = fs.statSync(full).mtimeMs; } catch { /* keep 0 */ }
      candidates.push({ verdict: status, confer_id: conferId, mtime });
    }
  }
  if (!candidates.length) return {};
  candidates.sort((a, b) => b.mtime - a.mtime); // deterministic: newest first
  const pick = candidates[0];
  return { verdict: pick.verdict, confer_id: pick.confer_id };
}
function apiPlan(res, query) {
  const run = pickRun(query.get("repo"));
  const result = { milestones: [], decisions: [], confer: {}, repo: run ? run.repo : null,
                   approval: latestApproval(run) };
  if (run && run.safe_path) {
    const planning = path.join(run.safe_path, "planning");
    result.milestones = readMdDir(path.join(planning, "milestones"));
    result.decisions = readMdDir(path.join(planning, "decisions"));
    result.confer = conferVerdictForRun(run);
  }
  sendJSON(res, 200, result);
}

// Read the most recent durable plan-approval marker for a run (or null). Lets the UI show
// "plan approved <when> — awaiting a Threadmill to execute" on reload, across sessions.
function latestApproval(run) {
  try {
    if (!run || !run.safe_path) return null;
    const dir = path.join(run.safe_path, "planning", "approvals");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
    if (!files.length) return null;
    return readJSON(path.join(dir, files[files.length - 1])) || null;
  } catch { return null; }
}

// ================================================================================================
// POST /api/plan/approve — the human's "approve this plan & execute" decision, made DURABLE. Body
// {repo?, decision?:"approve"|"reject", note?}. This does NOT itself launch agents (the panel is a
// signal layer, by design — actually running the plan needs a live Threadmill). It records the
// decision two ways so a Threadmill — live now or started later — picks it up deterministically:
//   1) a durable marker .ledger/planning/approvals/<ts>-plan.json {decision, note, by, at}
//   2) an open safe thread to "threadmill" (via sendThread) carrying the decision + note, so it
//      shows in --inbox and the conversation record.
// Returns {ok, decision, repo, marker, thread, next} where `next` tells the UI what happens now.
// ================================================================================================
async function apiPlanApprove(req, res) {
  const body = parseJSONBody(await readBody(req)) || {};
  const decision = body.decision === "reject" ? "reject" : "approve";
  const note = typeof body.note === "string" ? body.note : "";
  const run = pickRun(body.repo);
  // A WRITE (decision 1701) — approving a plan on an arbitrarily-chosen run of the repo is worse
  // than refusing, so an ambiguous basename comes back 400 with the candidates named.
  if (!run) return sendJSON(res, 400, { ok: false, error: noRunError(body.repo), ambiguous: !!pickAmbiguityFor(body.repo), candidates: (pickAmbiguityFor(body.repo) || {}).candidates || null });
  if (!run.safe_path) return sendJSON(res, 400, { ok: false, error: `run '${run.repo}' has no .safe/ on disk` });

  const at = nowISO();
  // 1) durable marker
  let marker = null;
  try {
    const dir = path.join(run.safe_path, "planning", "approvals");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${tsForThreadId()}-plan.json`);
    const rec = { decision, note, by: "user", at, attention: "PLAN-APPROVED-EXECUTE" };
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(rec, null, 2));
    fs.renameSync(tmp, file);
    marker = path.basename(file);
  } catch (e) {
    return sendJSON(res, 500, { ok: false, error: `could not write approval marker: ${String(e && e.message || e)}` });
  }
  // 2) safe thread to the Threadmill (best-effort — the marker is the source of truth)
  const msg = (decision === "approve"
    ? "PLAN APPROVED — execute. The user approved the plan; a Threadmill should bootstrap the milestones and launch the peasants by wave."
    : "PLAN REJECTED — do not execute yet.") + (note ? `\n\nNote: ${note}` : "");
  const thread = await sendThread(run.repo, "threadmill", "plan-approval", msg);

  sendJSON(res, 200, {
    ok: true, decision, repo: run.repo, at, marker,
    thread: thread.ok ? { mode: thread.mode, tid: thread.tid || null } : { error: thread.error },
    next: decision === "approve"
      ? "Plan approved and recorded durably. A live Threadmill will pick this up and start execution; if none is running, start one (it reads .ledger/planning/approvals/ + its inbox on boot) and it will execute from here."
      : "Rejection recorded. No execution will start.",
  });
}

// ================================================================================================
// /api/agent/beats?repo=<slug>&id=<agent-id>&since=<iso>&limit=<n> — the per-agent metrics
// time-series for a context_fill chart. Selects the run via the shared pickRun(repo) resolver
// (honor ?repo=, else the server's own cwd repo) and reads <beats_dir>/<id>.metrics.jsonl, one JSON
// point per line ({ts, context_fill, tokens_used?, tokens_remaining?}). Lines that don't parse are
// skipped defensively. With ?since= (ISO, inclusive) only points at/after it are kept; with ?limit=
// only the last <n> are returned. Always chronological. Missing series file → {series:[]} (200,
// never throws). SECURITY: id + repo are filename/path components, so both are rejected (400) if
// they contain / \ or .. — the same guard the other id-bearing routes use.
// Returns {id, repo, series:[{ts, context_fill, ...}]}.
// ================================================================================================
const ID_TRAVERSAL = /[\\/]|\.\./;
function apiAgentBeats(res, query) {
  const id = query.get("id");
  if (!id) return sendJSON(res, 400, { error: "missing ?id" });
  if (ID_TRAVERSAL.test(id)) return sendJSON(res, 400, { error: "invalid id" });
  const repo = query.get("repo");
  if (repo && ID_TRAVERSAL.test(repo)) return sendJSON(res, 400, { error: "invalid repo" });

  const run = pickRun(repo);
  // No matching run, or a .ledger-only run with no /tmp beats → empty-but-valid series (never throw).
  if (!run || !run.beats_dir) return sendJSON(res, 200, { id, repo: repo || null, series: [] });

  let series = readTurns(path.join(run.beats_dir, `${id}.metrics.jsonl`));

  const since = query.get("since");
  if (since) series = series.filter((p) => p && p.ts != null && String(p.ts) >= since);

  const limit = Number(query.get("limit"));
  if (Number.isFinite(limit) && limit > 0 && series.length > limit) {
    series = series.slice(series.length - limit);
  }

  sendJSON(res, 200, { id, repo: run.repo, series });
}

// ================================================================================================
// /api/agent/detail?run=<key>&id=<agent> — a READ-ONLY deep view of one agent, for the drill-in
// drawer. Resolves the run via pickRun(run) (the stable run key, or a repo basename), then folds
// everything we know about that agent statically:
//   { ok, run:<key>, repo, branch, worktree, id,
//     agent_json:<full .ledger/agents/<id>.json or null>,
//     beats:[<recent tail of <beats_dir>/<id>.jsonl>],
//     last_cmd:{cmd, exit, ts} | null   (from the freshest beat carrying a last_cmd),
//     threads:[{id, subject, last_ts}]  (threads in .ledger/threads/ naming this agent),
//     inbox:[{file, ts?, …}] }          (the local fast-lane inbox-<id>.md, best-effort) .
// SECURITY: BOTH `run` and `id` are path components → rejected (400) on / \ or .. (ID_TRAVERSAL).
// Empty-but-valid when the agent/run/files are absent; never throws.
// ================================================================================================
// Resolve an agent's .ledger/agents/*.json by its id. Agent files are named <id>-<milestone>.json
// (NOT <id>.json), so we try the exact <id>.json fast path first, then scan the dir and match the
// file whose parsed `id` equals the requested id (the same resolution safe-table.mjs uses).
function readAgentJson(safePath, id) {
  if (!safePath) return null;
  const agentsDir = path.join(safePath, "agents");
  const exact = readJSON(path.join(agentsDir, `${id}.json`));
  if (exact && exact.id === id) return exact;
  for (const f of safeReadDir(agentsDir)) {
    if (!f.endsWith(".json")) continue;
    const ag = readJSON(path.join(agentsDir, f));
    if (ag && ag.id === id) return ag;
  }
  return null;
}
function agentBeatsTail(beatsDir, id, limit = 40) {
  if (!beatsDir) return [];
  const series = readTurns(path.join(beatsDir, `${id}.jsonl`));
  return series.length > limit ? series.slice(series.length - limit) : series;
}
function lastCmdFromBeats(beats) {
  // Walk newest→oldest; the freshest beat that carries a non-null last_cmd wins.
  for (let i = beats.length - 1; i >= 0; i--) {
    const b = beats[i];
    if (b && b.last_cmd != null) {
      return { cmd: b.last_cmd, exit: b.last_exit_code != null ? b.last_exit_code : null, ts: b.ts ?? null };
    }
  }
  return null;
}
function threadsForAgent(safePath, id) {
  const out = [];
  if (!safePath) return out;
  const dir = path.join(safePath, "threads");
  for (const f of safeReadDir(dir)) {
    if (!f.endsWith(".md")) continue;
    let text = "";
    try { text = fs.readFileSync(path.join(dir, f), "utf8"); } catch { continue; }
    const opener = (text.match(/^opened_by:\s*(\S+)/m) || [])[1] || null;
    const to = (text.match(/^addressed_to:\s*(\S+)/m) || [])[1] || null;
    // Only threads this agent is party to (opener or addressee), plus a loose name match in the id.
    if (opener !== id && to !== id && !f.includes(`-${id}-`) && !f.includes(`-${id}.`)) continue;
    const tid = (text.match(/^id:\s*(\S+)/m) || [])[1] || f.replace(/\.md$/, "");
    const subject = (text.match(/^tags:\s*\[(.*)\]/m) || [])[1] || null;
    const last_ts = (text.match(/^updated:\s*(\S+)/m) || [])[1] || (text.match(/^created:\s*(\S+)/m) || [])[1] || null;
    out.push({ id: tid, subject: subject ? subject.trim() : null, last_ts, status: (text.match(/^status:\s*(\S+)/m) || [])[1] || null });
  }
  out.sort((a, b) => String(b.last_ts || "").localeCompare(String(a.last_ts || "")));
  return out;
}
function inboxForAgent(run, id) {
  // The local fast-lane inbox lives as inbox-<id>.md next to the beats; also tolerate a durable
  // .ledger/inbox/ if a run keeps one. Best-effort, JSONL or markdown — we just surface what's there.
  const out = [];
  const candidates = [];
  if (run.beats_dir) candidates.push(path.join(run.beats_dir, `inbox-${id}.md`));
  if (run.safe_path) candidates.push(path.join(run.safe_path, "inbox", `${id}.md`), path.join(run.safe_path, "inbox", `inbox-${id}.md`));
  for (const f of candidates) {
    let text;
    try { text = fs.readFileSync(f, "utf8"); } catch { continue; }
    const ts = (text.match(/^updated:\s*(\S+)/m) || text.match(/@\s*(\S+)/) || [])[1] || null;
    out.push({ file: path.basename(f), ts, text });
  }
  return out;
}
function apiAgentDetail(res, query) {
  const id = query.get("id");
  if (!id) return sendJSON(res, 400, { error: "missing ?id" });
  if (ID_TRAVERSAL.test(id)) return sendJSON(res, 400, { error: "invalid id" });
  const runKeyArg = query.get("run");
  if (runKeyArg && ID_TRAVERSAL.test(runKeyArg)) return sendJSON(res, 400, { error: "invalid run" });

  const run = pickRun(runKeyArg);
  // No matching run → empty-but-valid (never throw; tolerate unknown/absent runs).
  if (!run) {
    return sendJSON(res, 200, { ok: true, run: runKeyArg || null, repo: null, branch: null, worktree: null,
      id, agent_json: null, beats: [], last_cmd: null, threads: [], inbox: [] });
  }
  const agent_json = readAgentJson(run.safe_path, id);
  const beats = agentBeatsTail(run.beats_dir, id);
  sendJSON(res, 200, {
    ok: true,
    run: run.key,
    repo: run.repo,
    branch: run.branch,
    worktree: run.worktree,
    id,
    agent_json: agent_json || null,
    beats,
    last_cmd: lastCmdFromBeats(beats),
    threads: threadsForAgent(run.safe_path, id),
    inbox: inboxForAgent(run, id),
  });
}

// ================================================================================================
// /api/stream — SSE. Heartbeat every ~3s, plus tail new beat lines (per run, per *.jsonl) and
// confer .jsonl lines, pushed as events. fs.watch on each beats_dir + confer dir where available,
// with a periodic poll as the universal fallback (fs.watch is unreliable across platforms).
// Event shape: `event: <type>\ndata: <json>\n\n`, types heartbeat | beat | confer.
// ================================================================================================
// ================================================================================================
// m-opt-1 — ONE machine-wide shared tailer/sampler, NOT one per SSE connection. The old apiStream
// created a private offsets map + watcher set + 1.5s poll + 3s heartbeat FOR EVERY browser tab, so K
// tabs did K× the file I/O, K× discoverRuns(), K× fs.watch (the multiplicative heat that cooked the
// MacBook). Now: a single STREAM_HUB owns the offsets/watchers/timers and fans every event out to a
// Set of connected clients. The hub starts on the FIRST client and FULLY STOPS (clears timers, closes
// watchers) when the LAST client disconnects — so with no browser open, the backend does ZERO periodic
// work (the frontend is on-demand; the panel server idles cold). This is the core cooling change.
// ================================================================================================
const STREAM_HUB = {
  clients: new Set(),           // Set<(type,data)=>void> — one writer per connected SSE response
  offsets: new Map(),           // absFile -> bytes already emitted (append-only .jsonl beats/confer)
  threadCounts: new Map(),      // absFile -> # of thread sections already emitted (thread .md is rewritten whole)
  watchers: [],                 // fs.watch handles (shared)
  heartbeat: null, poll: null,  // the single shared timers
  rescanQueued: false,          // debounce: coalesce a burst of fs.watch callbacks into one rescan
  deadAttn: new Map(),          // run.key -> last attention reason already emitted for a DEAD run (dedup)
};

function hubEmit(type, data) {
  const payload = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const write of STREAM_HUB.clients) { try { write(payload); } catch { /* client gone; its close handler prunes it */ } }
}

// Debounced rescan: many fs.watch callbacks (and the safety poll) funnel here; we run the actual scan
// at most once per ~250ms so a flurry of file writes is one pass, not N. This + the single safety poll
// replaces the old per-connection 1.5s poll that fired in lockstep with redundant fs.watch callbacks.
function hubRescan() {
  if (STREAM_HUB.rescanQueued) return;
  STREAM_HUB.rescanQueued = true;
  setTimeout(() => { STREAM_HUB.rescanQueued = false; try { hubScanAndDrain(false); } catch { /* keep the hub alive */ } }, 250);
}

function hubStart() {
  if (STREAM_HUB.heartbeat) return; // already running
  hubScanAndDrain(true);            // seed offsets without emitting history
  // m-push-2: with m-heat-5 the hub now watches only LIVE runs (a handful of fs.watch handles), so on
  // macOS fs.watch is RELIABLE again — it carries the real-time signal. That lets the safety re-scan be
  // RARE (30s) instead of every 8s: it's a pure backstop for a dropped fs.watch callback + the way a
  // newly-live (or resurrected) run picks up its watcher. Heartbeat stays a tiny 5s emit (drives the
  // client's liveness indicator + adaptive refresh). DISCOVER_TTL is widened to ~30s to match, so the
  // backstop's discoverRuns() actually re-scans rather than hitting a stale memo. Idle field with no
  // live run = the backstop finds nothing to watch and does ~zero work; with no client the hub is OFF.
  STREAM_HUB.heartbeat = setInterval(() => hubEmit("heartbeat", { ts: nowISO() }), 5000);
  STREAM_HUB.poll = setInterval(() => hubScanAndDrain(false), 30000);
}

function hubStop() {
  if (STREAM_HUB.heartbeat) { clearInterval(STREAM_HUB.heartbeat); STREAM_HUB.heartbeat = null; }
  if (STREAM_HUB.poll) { clearInterval(STREAM_HUB.poll); STREAM_HUB.poll = null; }
  for (const w of STREAM_HUB.watchers) { try { w.close(); } catch {} }
  STREAM_HUB.watchers = [];
  STREAM_HUB.offsets.clear();      // next start re-seeds (no stale offsets across an idle gap)
  STREAM_HUB.threadCounts.clear(); // same for thread section counts
  STREAM_HUB.deadAttn.clear();     // re-announce a dead run's pending attention to a fresh session
  STREAM_HUB.rescanQueued = false;
}

function fileType(absFile) {
  return absFile.includes(`${path.sep}confer${path.sep}`) && absFile.endsWith(".jsonl") ? "confer" : "beat";
}

function apiStream(req, res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(`event: hello\ndata: ${JSON.stringify({ ts: nowISO(), server: "threadmill-panel" })}\n\n`);

  // This connection is just a writer registered with the shared hub. All scanning/watching is the
  // hub's job (shared across every client), so a second/third tab adds a writer, NOT another scan loop.
  let closed = false;
  const write = (payload) => { if (!closed) { try { res.write(payload); } catch { /* gone */ } } };
  STREAM_HUB.clients.add(write);
  if (STREAM_HUB.clients.size === 1) hubStart(); // first client → wake the hub (frontend on-demand)
  // a near-immediate heartbeat just for this client (so it/our verification sees an event fast)
  const firstHb = setTimeout(() => write(`event: heartbeat\ndata: ${JSON.stringify({ ts: nowISO() })}\n\n`), 200);

  function cleanup() {
    if (closed) return;
    closed = true;
    clearTimeout(firstHb);
    STREAM_HUB.clients.delete(write);
    if (STREAM_HUB.clients.size === 0) hubStop(); // last client left → hub sleeps (zero periodic work)
    STREAMS.delete(cleanup);
  }
  req.on("close", cleanup);
  res.on("close", cleanup);
  STREAMS.add(cleanup);
}

// ---- the shared tailer internals (operate on STREAM_HUB, emit via hubEmit to all clients) ----------
// Read whatever has been appended to a *.jsonl since our last offset and emit one event per line.
function hubDrain(absFile, repo) {
  const offsets = STREAM_HUB.offsets;
  let stat;
  try { stat = fs.statSync(absFile); } catch { return; }
  const prev = offsets.get(absFile);
  if (prev === undefined) {
    // First sight: record the current size WITHOUT emitting history (we only stream new lines).
    offsets.set(absFile, stat.size);
    return;
  }
  if (stat.size <= prev) { offsets.set(absFile, stat.size); return; }
  let chunk = "";
  try {
    const fd = fs.openSync(absFile, "r");
    const buf = Buffer.alloc(stat.size - prev);
    fs.readSync(fd, buf, 0, buf.length, prev);
    fs.closeSync(fd);
    chunk = buf.toString("utf8");
  } catch { return; }
  const nl = chunk.lastIndexOf("\n");
  if (nl === -1) return;                 // only a partial line so far — leave offset at prev, re-read next poll
  const complete = chunk.slice(0, nl + 1);
  offsets.set(absFile, prev + Buffer.byteLength(complete, "utf8"));
  const type = fileType(absFile);
  for (const line of complete.split("\n")) {
    if (!line.trim()) continue;
    let parsed; try { parsed = JSON.parse(line); } catch { parsed = { raw: line }; }
    hubEmit(type, { repo, file: path.basename(absFile), ...parsed });
    // m-push-4: the beat protocol already carries an `attention` field (peasant-comms.md — set the
    // instant a peasant needs the human / hits a state). It was never surfaced to the panel. Emit a
    // dedicated `attention` SSE event so the client reacts IMMEDIATELY (light the ⚑/banner) instead of
    // waiting for the debounced /api/runs refetch. Additive — the normal `beat` event above is unchanged.
    if (type === "beat" && parsed && parsed.attention) {
      hubEmit("attention", { repo, file: path.basename(absFile), id: parsed.id || null, attention: parsed.attention, ts: parsed.ts || null });
    }
  }
}

// m-b4 (fixed): a thread .md grows by appended `## <from> @ <ts>` sections — BUT the file is REWRITTEN
// WHOLE on every reply (directWriteThread / safe-write rewrite the doc + mutate the `updated:`
// frontmatter), so byte-offset tailing (used for append-only .jsonl beats) is WRONG here: a frontmatter
// length change shifts every offset → duplicate/truncated/missed sections. Instead we track the COUNT
// of sections already emitted per thread file: on a change, parse the WHOLE file and emit only the
// sections beyond that count. Robust to full rewrites and frontmatter mutation. `runKey` lets the
// client match the event to the open conversation.
function parseThreadSections(text) {
  const re = /^##\s+(.+?)\s+@\s+(\S+)\s*$/gm;
  const heads = [];
  let m;
  while ((m = re.exec(text))) heads.push({ from: m[1].trim(), ts: m[2].trim(), bodyStart: re.lastIndex, headStart: m.index });
  return heads.map((h, i) => ({
    from: h.from, ts: h.ts,
    message: text.slice(h.bodyStart, i + 1 < heads.length ? heads[i + 1].headStart : text.length).replace(/^\n+/, "").replace(/\n+$/, ""),
  }));
}
function hubDrainThread(absFile, runKey, repo) {
  const counts = STREAM_HUB.threadCounts;
  let text;
  try { text = fs.readFileSync(absFile, "utf8"); } catch { return; }
  const sections = parseThreadSections(text);
  const prev = counts.get(absFile);
  if (prev === undefined) { counts.set(absFile, sections.length); return; } // first sight → seed, no history
  if (sections.length <= prev) { counts.set(absFile, sections.length); return; } // no new (or rewrite shrank it)
  const threadId = path.basename(absFile).replace(/\.md$/, "");
  for (let i = prev; i < sections.length; i++) {
    const s = sections[i];
    hubEmit("thread-update", { run: runKey, repo, thread_id: threadId, from: s.from, ts: s.ts, message: s.message });
  }
  counts.set(absFile, sections.length);
}

// Seed offsets for everything currently present, then watch + poll. Re-resolve runs each pass so a run
// A DEAD run is never watched or drained (the heat lever) — but its peasants may have appended a final
// `attention` beat (THREADMILL-STALE: "the threadmill died, a human is needed") right as the run went dead, so
// the instant-attention SSE (m-push-4) would otherwise MISS exactly the case it exists for. This closes
// that gap WITHOUT re-introducing dead-run grinding: it only looks at a beat file whose mtime is RECENT
// (a long-cold dead run is skipped with one cheap statSync, no content read), reads just that file's
// tail, and emits the attention ONCE per (run, reason) via the STREAM_HUB.deadAttn dedup map — so a
// repeated THREADMILL-STALE on every rescan fires a single event, not a stream. seedOnly only records the
// current reason without emitting (no history replay on hub start). Runs on the rare 30s backstop only.
function drainDeadAttention(run, seedOnly) {
  if (!run.beats_dir) return; // attention lives in the /tmp beat tier; a .ledger-only run has none here
  let reason = null;
  for (const f of safeReadDir(run.beats_dir)) {
    if (!f.endsWith(".jsonl")) continue;
    // shared last-recent-beat reader (statSync gate + bounded tail) — same path computeNeedsYou uses
    const last = lastBeatIfRecent(path.join(run.beats_dir, f));
    if (last && last.attention) { reason = last.attention; break; } // first recent agent with attention wins
  }
  const prev = STREAM_HUB.deadAttn.get(run.key);
  if (!reason) { if (prev !== undefined) STREAM_HUB.deadAttn.delete(run.key); return; } // cleared → re-armable
  if (seedOnly || prev === reason) { STREAM_HUB.deadAttn.set(run.key, reason); return; } // dedup / seed
  STREAM_HUB.deadAttn.set(run.key, reason);
  hubEmit("attention", { repo: run.repo, run: run.key, id: null, attention: reason, ts: null, dead: true });
}

// that appears after the hub started is picked up. fs.watch callbacks funnel through hubRescan (debounced).
function hubScanAndDrain(seedOnly) {
  const offsets = STREAM_HUB.offsets;
  // m-heat-5: watch + drain only LIVE runs. The old code put fs.watch on beats+confer+threads for ALL
  // discovered runs (~66 handles at 22 runs) — most on dead runs that emit nothing. Dead runs get NO
  // watcher and NO drain now; their chat history still loads lazily via /api/thread on click, and a
  // dead→live run (resurrected, a working agent appears) picks up its watcher on the next pass. With
  // the live set small, fs.watch is reliable (a handful of handles) — which lets the safety poll be rare.
  const live = liveRunKeys();

  // PRUNE first: close any watcher whose dir no longer belongs to a LIVE run. Without this, a run that
  // was live (so it got beats/confer/threads fs.watch handles) and then died kept its handles open for
  // the hub's whole lifetime — every fs event in that dead run's dir still fired hubRescan, and the
  // watcher count grew unbounded across live→dead→live churn. Both defeat the heat lever ("dead runs do
  // zero work") and the "few handles → fs.watch reliable" premise behind the rare safety poll. We
  // rebuild the set of dirs the live runs legitimately need this pass, then drop the rest.
  const liveDirs = new Set();
  for (const run of discoverRuns()) {
    if (!live.has(run.key)) continue;
    if (run.safe_path) liveDirs.add(path.join(run.safe_path, "threads"));
    if (run.beats_dir) { liveDirs.add(run.beats_dir); liveDirs.add(path.join(run.beats_dir, "confer")); }
  }
  STREAM_HUB.watchers = STREAM_HUB.watchers.filter((w) => {
    if (liveDirs.has(w._dir)) return true;
    try { w.close(); } catch {}
    return false;
  });
  const watchers = STREAM_HUB.watchers; // rebind AFTER the prune (the line above replaced the array)

  for (const run of discoverRuns()) {
    if (!live.has(run.key)) {
      // dead/completed → not watched, not drained (the heat lever). The ONE cheap exception: surface a
      // recent THREADMILL-STALE/attention beat once, so a stalled run that needs a human still lights up.
      try { drainDeadAttention(run, seedOnly); } catch { /* never let one run break the pass */ }
      continue;
    }
    // m-b4: thread watching works for ANY run with a .ledger/ (no /tmp beats needed) — the durable
    // record is the threads dir, so chat live-append works for .ledger-only runs too.
    if (run.safe_path) {
      const tdir = path.join(run.safe_path, "threads");
      for (const f of safeReadDir(tdir)) {
        if (!f.endsWith(".md")) continue;
        // hubDrainThread self-seeds its section COUNT on first sight (emits no history), so we always
        // call it — on seedOnly the first call just records the count; later calls emit only new sections.
        hubDrainThread(path.join(tdir, f), run.key, run.repo);
      }
      if (!watchers.some((w) => w._dir === tdir)) {
        try { const w = fs.watch(tdir, hubRescan); w._dir = tdir; w.on("error", () => {}); watchers.push(w); }
        catch { /* threads dir may not exist yet — the safety poll re-tries */ }
      }
    }
    if (!run.beats_dir) continue; // the beat/confer tailer only follows /tmp beat files; a .ledger-only run has none
    const files = [];
    for (const f of safeReadDir(run.beats_dir)) if (f.endsWith(".jsonl")) files.push(path.join(run.beats_dir, f));
    const cdir = path.join(run.beats_dir, "confer");
    for (const f of safeReadDir(cdir)) if (f.endsWith(".jsonl")) files.push(path.join(cdir, f));
    for (const abs of files) {
      if (seedOnly && !offsets.has(abs)) { offsets.set(abs, (() => { try { return fs.statSync(abs).size; } catch { return 0; } })()); continue; }
      hubDrain(abs, run.repo);
    }
    // Best-effort fs.watch on the dirs (deduped, shared across all clients); the slow safety poll backstops it.
    for (const dir of [run.beats_dir, cdir]) {
      if (watchers.some((w) => w._dir === dir)) continue;
      try {
        const w = fs.watch(dir, hubRescan);
        w._dir = dir;
        w.on("error", () => {});
        watchers.push(w);
      } catch { /* dir may not exist yet — the safety poll re-tries */ }
    }
  }
}

// ---- request router ----------------------------------------------------------------------------
const STREAMS = new Set();   // active SSE cleanup fns, closed on shutdown

async function handle(req, res) {
  let url;
  try { url = new URL(req.url, `http://${HOST}:${PORT}`); } catch { return notFound(res, req.url); }
  const p = url.pathname;
  const q = url.searchParams;
  const method = req.method || "GET";

  try {
    // ---- API routes ----
    if (p === "/api/stream" && method === "GET") return apiStream(req, res);
    if (p === "/api/runs" && method === "GET") return apiRuns(res);
    if (p === "/api/resources" && method === "GET") return apiResources(res);
    // /api/safe/run is primary; /api/ledger/run is kept as a read-both alias (same handler) for the
    // rename transition — an in-flight panel JS calling the old path still works.
    if ((p === "/api/safe/run" || p === "/api/ledger/run") && method === "GET") return apiSafeRun(res, q);
    if (p === "/api/threads" && method === "GET") return apiThreads(res, q);
    if (p === "/api/thread" && method === "GET") return apiThread(res, q);
    if (p === "/api/backlog" && method === "GET") return apiBacklog(res, q);
    if (p === "/api/ledger" && method === "GET") return apiSafeSnapshot(res);
    if (p === "/api/config/dump" && method === "GET") return apiConfigDump(res, q);
    if (p === "/api/confer/list" && method === "GET") return apiConferList(res);
    if (p === "/api/confer/transcript" && method === "GET") return apiConferTranscript(res, q);
    if (p === "/api/config/get" && method === "GET") return apiConfigGet(res, q);
    if (p === "/api/config/set" && method === "POST") return apiConfigSet(req, res);
    if (p === "/api/config/schema" && method === "GET") return apiConfigSchema(res);
    if (p === "/api/comments" && method === "GET") return apiCommentsGet(res, q);
    if (p === "/api/comments" && method === "POST") return apiCommentsPost(req, res);
    if (p === "/api/messages/send" && method === "POST") return apiMessagesSend(req, res);
    if (p === "/api/plan" && method === "GET") return apiPlan(res, q);
    if (p === "/api/plan/approve" && method === "POST") return apiPlanApprove(req, res);
    if (p === "/api/agent/beats" && method === "GET") return apiAgentBeats(res, q);
    if (p === "/api/agent/detail" && method === "GET") return apiAgentDetail(res, q);
    if (p === "/api/compact" && method === "POST") return apiCompact(req, res);
    if (p === "/api/runs/archive" && method === "POST") return apiRunsArchive(req, res);
    if (p.startsWith("/api/")) return notFound(res, p);

    // ---- static ----
    if (method === "GET" || method === "HEAD") return serveStatic(req, res, p);
    return sendJSON(res, 405, { error: "method not allowed", method, path: p });
  } catch (e) {
    // Never let a route throw the process down.
    try { sendJSON(res, 500, { error: "internal", detail: String(e && e.message || e) }); } catch { /* headers sent */ }
  }
}

// ---- test surface ------------------------------------------------------------------------------
// --print-runs: compute the run list (computeRunsList → scanAgents → runStateFromCounts) and print it
// as JSON, then exit WITHOUT booting the HTTP server. Lets the selftest drive the run-state classifier
// hermetically (pin LEDGER_BEATS_DIR + cwd at a scratch repo) — no server, no port, no race.
if (argv.includes("--print-runs")) {
  // exit ONLY in the write callback: process.exit() drops unflushed stdout past the 64KiB pipe
  // buffer, truncating the JSON once the run list (post-classifier) outgrew it (S59 regression).
  process.stdout.write(JSON.stringify(computeRunsList()) + "\n", () => process.exit(0));
  await new Promise(() => {}); // park until the flush-callback exits — never boot the server below
}

// ---- server lifecycle --------------------------------------------------------------------------
const server = http.createServer(handle);

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    // Machine singleton: a server is already running. Do NOT start a second one — print the
    // existing URL so the next client just joins it, and exit cleanly.
    console.log(`http://${HOST}:${PORT}`);
    console.error(`threadmill-panel: port ${PORT} already in use — an instance is already running; reusing it.`);
    process.exit(0);
  }
  console.error("threadmill-panel: server error:", e && e.message || e);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`http://${HOST}:${PORT}`);
  console.error(`threadmill-panel: serving ${PANEL_DIR} · aggregating ${beatsRoot()} · ${discoverRuns().length} run(s) discovered`);
});

function shutdown() {
  for (const cleanup of STREAMS) { try { cleanup(); } catch {} }
  try { server.close(); } catch {}
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
