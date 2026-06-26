#!/usr/bin/env node
// traktor-panel.mjs — the Traktor Control Panel server (milestone m1). A dependency-free
// (Node stdlib only) localhost HTTP + SSE server that is a MACHINE SINGLETON and an AGGREGATOR
// of every Traktor run on this machine. It owns the panel's process + the conventions every
// other slice (the shell, the YAML config CLI, the tab modules) plugs into.
//
// Binds 127.0.0.1:4317 (--port <n> overrides). On EADDRINUSE it does NOT start a second server —
// it prints the existing URL and exits 0 (a second client just opens the same URL).
//
// It serves the shell + named assets from the sibling panel/ dir (read from disk, never crashing
// on a missing asset — a placeholder shell is served for / when panel/index.html is absent), and
// defines the COMPLETE /api/* route table up front so no downstream tab ever edits this bin. Data
// comes from shelling out to the EXISTING bins (ledger-table.mjs, confer.mjs, ledger-write.mjs,
// panel-config.mjs) — this server reimplements none of them.
//
// Discovery is a pluggable AGGREGATOR (see discoverRuns) scanning the beats-dir root
// (/tmp/claude/ledger/* on macOS/Linux, %TEMP%\claude\ledger\* on Windows; LEDGER_BEATS_DIR
// overrides to a single run's beats). Each subdirectory slug = a repo with a run. The resolver is
// the seam reserved for future remote / shared-repo aggregation — MVP scans only the local machine.
//
//   Usage: node traktor-panel.mjs [--port <n>]
//
//   Routes (the acceptance set; every /api/* returns valid JSON, empty-but-valid when no data):
//     GET  /                         the shell (panel/index.html, or an inline placeholder)
//     GET  /<name>.js|.css|.html      a named static asset from panel/
//     GET  /api/stream                SSE — heartbeat (~3s) + beat + confer events for all runs
//     GET  /api/ledger                multi-run snapshot [{repo, run, rows[]}]
//     GET  /api/confer/list           active confers across runs
//     GET  /api/confer/transcript?id= confer .md transcript on demand
//     GET  /api/config/get?path=      wraps panel-config.mjs --get
//     POST /api/config/set            wraps panel-config.mjs --set (body {path,value})
//     GET  /api/config/schema         wraps panel-config.mjs --schema
//     GET  /api/comments?plan=        durable on-disk comment store (read)
//     POST /api/comments              durable on-disk comment store (append/update)
//     POST /api/messages/send         wraps ledger-write.mjs --send (body {to,topic,message})
//     GET  /api/plan                  plan + decisions + confer verdict + latest approval
//     POST /api/plan/approve          durable plan approve/reject (marker + Traktor thread)
//     GET  /api/agent/beats?repo=&id=&since=&limit=  per-agent context_fill metrics series
//     POST /api/compact               wraps ledger-write.mjs --send <id> --topic compact (body {id,repo?})
//     POST /api/runs/archive          delete a dead run's /tmp beats dir (body {repo} | {repos:[…]})
//
//   Env: LEDGER_BEATS_DIR (override the scan to a single run's beats).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
    console.log("usage: traktor-panel.mjs [--port <n>]");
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
    path.join(os.homedir(), ".claude", "skills", "traktor", "bin", file),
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

// ================================================================================================
// discoverRuns() — THE AGGREGATOR SEAM.
// ------------------------------------------------------------------------------------------------
// This is the single pluggable resolver the whole panel funnels run-discovery through. Today it
// scans only the LOCAL machine's beats-dir root; every subdirectory slug is taken to be a repo with
// a run. This function is deliberately isolated so a future version can fan out to remote / shared
// git repos (a multi-machine aggregator) WITHOUT any route below having to change — they all consume
// the list of {repo, ledger_path, beats_dir, run_json_path} it returns.
//
// LEDGER_BEATS_DIR (when set) pins us to a SINGLE run's beats dir (the same override the other bins
// honor); otherwise we scan path.join(<tmp>/claude, "ledger") for all slugs. Missing root → [].
// ================================================================================================
function beatsRoot() {
  const root = process.platform === "win32" ? path.join(os.tmpdir(), "claude") : "/tmp/claude";
  return path.join(root, "ledger");
}

// Resolve a run's .ledger/ dir from its repo slug, mirroring the other bins' worktree convention
// (sibling <repo>-worktrees/_ledger checkout, else the repo root). Best-effort: a null ledger_path
// is fine — routes tolerate it. We never require the repo to be present on disk to list the run.
function resolveLedgerPath(slug) {
  const home = os.homedir();
  const guesses = [
    path.join(home, "projects", slug, ".ledger"),
    path.join(home, "projects", `${slug}-worktrees`, "_ledger", ".ledger"),
    path.join(home, slug, ".ledger"),
  ];
  for (const g of guesses) {
    try { if (fs.existsSync(g)) return g; } catch { /* unreadable — skip */ }
  }
  return null;
}

function discoverRuns() {
  // Single-run pin via the shared override env.
  if (process.env.LEDGER_BEATS_DIR) {
    const beats_dir = process.env.LEDGER_BEATS_DIR;
    const repo = path.basename(beats_dir.replace(/[\\/]+$/, "")) || "run";
    return [{
      repo,
      beats_dir,
      ledger_path: resolveLedgerPath(repo),
      run_json_path: resolveLedgerPath(repo) ? path.join(resolveLedgerPath(repo), "run.json") : null,
    }];
  }
  const root = beatsRoot();
  let entries;
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return []; }
  const runs = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const slug = e.name;
    const beats_dir = path.join(root, slug);
    const ledger_path = resolveLedgerPath(slug);
    runs.push({
      repo: slug,
      beats_dir,
      ledger_path,
      run_json_path: ledger_path ? path.join(ledger_path, "run.json") : null,
    });
  }
  return runs;
}

// ---- run targeting -----------------------------------------------------------------------------
// The slug of the repo the SERVER itself was launched in (via `git rev-parse`), so that with no
// explicit ?repo= / body.repo we default to "the run for the repo I'm running in" rather than an
// alphabetical first. Cached (the server's cwd doesn't change). Null when not in a git repo.
let _selfRepoSlug;
function selfRepoSlug() {
  if (_selfRepoSlug !== undefined) return _selfRepoSlug;
  try {
    const r = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: process.cwd(), encoding: "utf8" });
    _selfRepoSlug = (r.status ?? 1) === 0 && r.stdout.trim() ? path.basename(r.stdout.trim()) : null;
  } catch { _selfRepoSlug = null; }
  return _selfRepoSlug;
}

// THE single run selector every run-targeting route funnels through. Precedence:
//   1. an explicit `repo` slug (from ?repo= or the JSON body) → that exact run, or null if unknown
//   2. no repo given → the run whose slug matches the server's OWN cwd repo, if discovered
//   3. else → the first discovered run that has a .ledger/ on disk
//   4. else → the first discovered run (may have no .ledger/)
function pickRun(repo) {
  const runs = discoverRuns();
  if (repo) return runs.find((r) => r.repo === repo) || null;
  const self = selfRepoSlug();
  if (self) {
    const mine = runs.find((r) => r.repo === self);
    if (mine) return mine;
  }
  return runs.find((r) => r.ledger_path) || runs[0] || null;
}

// Resolve a run's base branch (the field ledger-write.mjs needs as LEDGER_BASE), falling back
// through a chain so a run WITHOUT a run.json (e.g. the `traktor` run, any Auto-in-session run)
// still resolves a usable base instead of dead-ending at 400:
//   1. the run's run.json base_branch (the original, authoritative source — kept first);
//   2. env LEDGER_BASE, when set;
//   3. the run's repo's actual default branch, detected via git in the repo dir
//      (path.dirname(run.ledger_path)): origin/HEAD's short name, else the current branch;
//   4. final fallback "main".
// Returns null ONLY when every source fails (no run.json/base, no env, AND no on-disk git repo) —
// rare, and the only case the callers still surface as the structured base-branch error.
function gitDefaultBranch(repoDir) {
  if (!repoDir) return null;
  // Prefer the remote's default branch (origin/HEAD → e.g. "origin/main"); strip the remote prefix.
  try {
    const r = spawnSync("git", ["-C", repoDir, "symbolic-ref", "--short", "refs/remotes/origin/HEAD"], { encoding: "utf8" });
    if ((r.status ?? 1) === 0) {
      const ref = (r.stdout || "").trim();
      if (ref) return ref.replace(/^origin\//, "");
    }
  } catch { /* git unavailable / not a repo — try the current branch next */ }
  // Else the repo's currently checked-out branch.
  try {
    const r = spawnSync("git", ["-C", repoDir, "rev-parse", "--abbrev-ref", "HEAD"], { encoding: "utf8" });
    if ((r.status ?? 1) === 0) {
      const ref = (r.stdout || "").trim();
      if (ref && ref !== "HEAD") return ref; // detached HEAD reports "HEAD" — not a usable branch name
    }
  } catch { /* not a git repo */ }
  return null;
}
function resolveBase(run) {
  // 1. run.json's base branch (authoritative when present).
  if (run && run.run_json_path) {
    const rj = readJSON(run.run_json_path);
    if (rj) {
      const fromRunJson = rj.base_branch || (rj.traktor && rj.traktor.base_branch) || null;
      if (fromRunJson) return fromRunJson;
    }
  }
  // 2. env LEDGER_BASE.
  if (process.env.LEDGER_BASE && process.env.LEDGER_BASE.trim()) return process.env.LEDGER_BASE.trim();
  // 3. the repo's actual default branch (detected from the run's repo dir, when on disk).
  const repoDir = run && run.ledger_path ? path.dirname(run.ledger_path) : null;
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
  <h1>Traktor Control Panel</h1>
  <p>The server is up. The UI shell (<code>panel/index.html</code>) has not been built yet — milestone m2 owns it.</p>
  <p>Live API endpoints:</p>
  <ul>
    <li><a href="/api/ledger">/api/ledger</a> — multi-run snapshot</li>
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
// /api/ledger — multi-run snapshot. For each discovered run, shell out to ledger-table.mjs --json
// with LEDGER_BEATS_DIR pinned to that run's beats dir (and cwd at the repo when known so git/
// .ledger discovery works). Returns [{repo, run, rows[], …active-vs-archive fields}].
//
// Alongside the original {repo, run, rows} we add the fields the dashboard uses to split runs into
// "active" (shown by default) vs "archive" (collapsed):
//   stale                 — true when the run looks dead: it has NO live/working agent (no GREEN
//                           dot, no working status) AND its freshest beat is older than the run's
//                           own T_traktor_dead threshold (else DEFAULT_STALE_MS). A run with zero
//                           rows counts as stale.
//   freshest_beat_age_ms  — MIN beat_age_ms across the run's rows (the most-recently-active agent),
//                           or null when no row carries a numeric beat_age_ms.
//   agent_count           — number of rows.
//   live_count            — rows whose dot is GREEN.
//   dead_count            — rows whose dot is RED.
// Everything is null-tolerant (rows may lack dot / status / beat_age_ms).
// ================================================================================================
const DEFAULT_STALE_MS = 30 * 60 * 1000; // 30 min — fallback when the run reports no T_traktor_dead.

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
  const deadMs = (thresholds && typeof thresholds.T_traktor_dead === "number" && thresholds.T_traktor_dead > 0)
    ? thresholds.T_traktor_dead
    : DEFAULT_STALE_MS;
  // Stale = no live/working agent AND (no rows, or the freshest beat is older than the dead threshold).
  const beatsOld = freshest_beat_age_ms === null || freshest_beat_age_ms > deadMs;
  const stale = !hasLive && beatsOld;
  return { stale, freshest_beat_age_ms, agent_count, live_count, dead_count };
}

function apiLedger(res) {
  const out = [];
  for (const run of discoverRuns()) {
    const cwd = run.ledger_path ? path.dirname(run.ledger_path) : process.cwd();
    const r = runBin("ledger-table", ["--json"], { cwd, env: { LEDGER_BEATS_DIR: run.beats_dir } });
    let parsed = null;
    if (r.ok) { try { parsed = JSON.parse(r.stdout); } catch { parsed = null; } }
    const rows = parsed && Array.isArray(parsed.rows) ? parsed.rows : [];
    const thresholds = parsed ? parsed.thresholds : null;
    const summary = runStaleSummary(rows, thresholds);
    out.push({
      repo: run.repo,
      run: parsed ? { header: parsed.header, generated: parsed.generated, beats_dir: parsed.beats_dir, thresholds: parsed.thresholds } : { header: null, beats_dir: run.beats_dir },
      rows,
      ...summary,
    });
  }
  sendJSON(res, 200, out);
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
function apiConferList(res) {
  const out = [];
  for (const run of discoverRuns()) {
    const cdir = path.join(run.beats_dir, "confer");
    for (const f of safeReadDir(cdir)) {
      if (!f.endsWith(".jsonl")) continue;
      const conferId = f.replace(/\.jsonl$/, "");
      const turns = readTurns(path.join(cdir, f));
      const last = turns.length ? turns[turns.length - 1] : null;
      out.push({
        repo: run.repo,
        confer_id: conferId,
        participants: conferParticipants(run.beats_dir, conferId),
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
function apiConfigGet(res, query) {
  if (!binPath("panel-config")) return configMissing(res);
  const p = query.get("path");
  if (!p) return sendJSON(res, 400, { error: "missing ?path" });
  const r = runBin("panel-config", ["--get", p]);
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
  const r = runBin("panel-config", ["--set", body.path, value]);
  if (r.missing) return configMissing(res);
  sendJSON(res, r.ok ? 200 : 500, { ok: r.ok, code: r.code, stdout: r.stdout.trim(), stderr: r.stderr.trim() });
}
function apiConfigSchema(res) {
  if (!binPath("panel-config")) return configMissing(res);
  const r = runBin("panel-config", ["--schema"]);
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
  let ledgerPath = run && run.ledger_path;
  // When the repo isn't discoverable on disk, fall back to a local .ledger next to ourselves so the
  // store is still durable rather than lost.
  if (!ledgerPath) {
    const local = path.join(SELF_DIR, "..", "..", "..", ".ledger");
    ledgerPath = local;
  }
  const dir = path.join(ledgerPath, "planning", "comments");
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
// sendThread — open (or follow up on) a durable Ledger thread AS THE USER. Two layers, in order:
//   1) If a real `_ledger` worktree exists (the canonical multi-agent layout), delegate to
//      ledger-write.mjs --send — full behaviour (cross-OS write-lock, fetch+reset, agent-file
//      open_threads tracking). Nothing that already works changes.
//   2) Otherwise (a run whose .ledger/ lives in the repo itself, e.g. an Auto in-session run with
//      no _ledger worktree — exactly why /api/messages/send used to 400), write the thread file
//      DIRECTLY into <ledger_path>/threads/, in the SAME format ledger-write uses, so a future
//      Traktor reads it identically. Append to an open same-topic thread if one exists, else open a
//      new one. Atomic-ish (tmp+rename). No git push here — the file is the durable record on disk;
//      it travels with the repo when the .ledger/ is next committed.
// Returns {ok, mode, repo, tid, ...} or {ok:false, error}.
// ================================================================================================
function ledgerWorktreeExists(run) {
  // ledger-write resolves its worktree at <repoParent>/<repoName>-worktrees/_ledger with .ledger/
  // (or LEDGER_WORKTREE). Mirror that probe so we only delegate when --send can actually work.
  try {
    if (process.env.LEDGER_WORKTREE) {
      return fs.existsSync(path.join(process.env.LEDGER_WORKTREE, ".ledger")) ||
             fs.existsSync(path.join(process.env.LEDGER_WORKTREE, ".agents-hub"));
    }
    if (!run || !run.ledger_path) return false;
    const repoRoot = path.dirname(run.ledger_path);
    const wt = path.join(path.dirname(repoRoot), `${path.basename(repoRoot)}-worktrees`, "_ledger");
    return fs.existsSync(path.join(wt, ".ledger")) || fs.existsSync(path.join(wt, ".agents-hub"));
  } catch { return false; }
}

function tsForThreadId() {
  // ledger-write's fmtTs → compact ISO without separators, e.g. 20260626T051203Z. Match it loosely.
  return nowISO().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

function directWriteThread(run, to, topic, message) {
  const threadsDir = path.join(run.ledger_path, "threads");
  fs.mkdirSync(threadsDir, { recursive: true });
  const t = nowISO();
  // Follow up on an open thread on the same (from=user, to, topic), like ledger-write does.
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

function sendThread(repo, to, topic, message) {
  const run = pickRun(repo);
  if (!run) return { ok: false, error: repo ? `unknown repo '${repo}'` : "no run discovered on this machine" };
  if (!run.ledger_path) return { ok: false, error: `run '${run.repo}' has no .ledger/ on disk` };
  // Layer 1: a real _ledger worktree → delegate to ledger-write (unchanged full behaviour).
  if (ledgerWorktreeExists(run)) {
    const base = resolveBase(run);
    const r = runBin("ledger-write", [
      "--send", to, "--topic", topic, "--message", message, "--on-behalf-of", "user",
    ], { cwd: path.dirname(run.ledger_path), env: { AGENT_ID: "user", LEDGER_BASE: base || "main" } });
    if (r.missing) return { ok: false, error: "ledger-write.mjs not found" };
    return { ok: r.ok, mode: "ledger-write", repo: run.repo, base: base || "main",
             code: r.code, stdout: (r.stdout || "").trim(), stderr: (r.stderr || "").trim() };
  }
  // Layer 2: direct durable write into .ledger/threads/ (works for any layout).
  try {
    const out = directWriteThread(run, to, topic, message);
    return { ok: true, mode: "direct", repo: run.repo, ...out };
  } catch (e) {
    return { ok: false, error: `could not write thread: ${String(e && e.message || e)}` };
  }
}

// ================================================================================================
// /api/messages/send — open/append a durable Ledger thread AS THE USER. Body {to, topic, message, repo?}.
// Works for every run layout (delegates to ledger-write when a _ledger worktree exists, else writes
// the thread file directly into .ledger/threads/). AGENT_ID/on-behalf-of = user.
// ================================================================================================
async function apiMessagesSend(req, res) {
  const body = parseJSONBody(await readBody(req));
  if (!body) return sendJSON(res, 400, { error: "invalid JSON body" });
  const { to, topic, message, repo } = body;
  if (!to || !topic || !message) return sendJSON(res, 400, { error: "body needs {to, topic, message}" });
  const r = sendThread(repo, to, topic, message);
  sendJSON(res, r.ok ? 200 : (r.error ? 400 : 500), r);
}

// ================================================================================================
// /api/compact — send an agent a compact-when-ready signal (wraps ledger-write.mjs --send <id>
// --topic compact). Body {id, repo?}.
// ================================================================================================
const COMPACT_MESSAGE =
  "compact-when-ready: dump to Ledger + handoff + compact at the next clean step boundary, " +
  "then tell the user the continuation command";
async function apiCompact(req, res) {
  const body = parseJSONBody(await readBody(req));
  if (!body) return sendJSON(res, 400, { error: "invalid JSON body" });
  const { id, repo } = body;
  if (!id) return sendJSON(res, 400, { error: "body needs {id}" });
  const r = sendThread(repo, id, "compact", COMPACT_MESSAGE);
  sendJSON(res, r.ok ? 200 : (r.error ? 400 : 500), r);
}

// ================================================================================================
// /api/runs/archive — archive (clear) a dead run by DELETING its ephemeral /tmp beats directory
// (<beats_dir> == /tmp/claude/ledger/<slug>/). Body {repo:<slug>} or {repos:[<slug>,…]} for batch.
// Returns {archived:[{repo, freed_bytes}], errors:[{repo, error}]}.
//
// This is the ONE genuinely destructive op in the whole server — it removes a directory tree — so it
// is guarded by TWO independent layers before any fs op runs:
//   1. SLUG SANITIZE  — the slug is a single path component; reject anything with / \ or .. (the same
//      ID_TRAVERSAL guard the other id-bearing routes use). 400 on an invalid slug.
//   2. UNDER-BEATS-ROOT — resolve the run's beats_dir and require it to live strictly UNDER
//      beatsRoot() (/tmp/claude/ledger). A dir resolving outside the root is refused, never deleted.
// We delete ONLY the /tmp beats tier (the ephemeral beat files). We NEVER touch the repo's .ledger/
// git dir — that is durable git state. A best-effort archival line is appended to
// <ledger_path>/archived-runs.jsonl when that ledger dir exists + is writable (a log-write failure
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

// Archive a single slug. Returns {repo, freed_bytes} on success, or {repo, error, status?} on
// failure (status carries an HTTP code for the single-slug path; batch ignores it).
function archiveOneRun(slug) {
  if (typeof slug !== "string" || !slug || ID_TRAVERSAL.test(slug)) {
    return { repo: slug ?? null, error: "invalid slug", status: 400 };
  }
  // LAYER 2: resolve the run, then prove its beats_dir is strictly under the beats root before any
  // delete. We don't trust pickRun's path blindly — recompute the canonical root + child and check.
  const run = pickRun(slug);
  const beatsDir = run ? run.beats_dir : path.join(beatsRoot(), slug);
  const root = path.resolve(beatsRoot());
  const resolved = path.resolve(beatsDir);
  const rootPrefix = root.endsWith(path.sep) ? root : root + path.sep;
  if (resolved !== root && !resolved.startsWith(rootPrefix)) {
    return { repo: slug, error: "beats dir escapes beats root — refusing to delete", status: 400 };
  }
  if (resolved === root) {
    return { repo: slug, error: "refusing to delete the beats root itself", status: 400 };
  }
  // Missing dir → treat as already-archived; report as an error entry, never throw.
  let existed = false;
  try { existed = fs.existsSync(resolved); } catch { existed = false; }
  if (!existed) return { repo: slug, error: "beats dir not found (already archived?)" };

  const freed = dirSizeBytes(resolved);
  try {
    fs.rmSync(resolved, { recursive: true, force: true });
  } catch (e) {
    return { repo: slug, error: `delete failed: ${String(e && e.message || e)}`, status: 500 };
  }
  // Best-effort archival log into the DURABLE .ledger (never the thing we just deleted). Failures
  // here must not fail the request — the archive itself already succeeded.
  if (run && run.ledger_path) {
    try {
      const line = JSON.stringify({ ts: nowISO(), event: "run-archived", repo: slug, freed_bytes: freed, beats_dir: resolved }) + "\n";
      fs.appendFileSync(path.join(run.ledger_path, "archived-runs.jsonl"), line);
    } catch { /* log-only — swallow */ }
  }
  return { repo: slug, freed_bytes: freed };
}

async function apiRunsArchive(req, res) {
  const body = parseJSONBody(await readBody(req));
  if (!body || typeof body !== "object") return sendJSON(res, 400, { error: "invalid JSON body" });
  // Accept {repo} (single) or {repos:[…]} (batch). Normalize to a list.
  let slugs = [];
  if (Array.isArray(body.repos)) slugs = body.repos;
  else if (body.repo != null) slugs = [body.repo];
  if (!slugs.length) return sendJSON(res, 400, { error: "body needs {repo} or {repos:[…]}" });

  // Single-slug shape: if the lone slug is structurally invalid, fail the whole request with 400
  // (the destructive route should be loud about a bad target rather than silently 200-ing).
  if (slugs.length === 1) {
    const r = archiveOneRun(slugs[0]);
    if (r.error && r.status === 400) return sendJSON(res, 400, { error: r.error, repo: r.repo, archived: [], errors: [{ repo: r.repo, error: r.error }] });
    if (r.error) return sendJSON(res, 200, { archived: [], errors: [{ repo: r.repo, error: r.error }] });
    return sendJSON(res, 200, { archived: [{ repo: r.repo, freed_bytes: r.freed_bytes }], errors: [] });
  }

  // Batch: process each independently; structurally-bad slugs land in `errors`, not a global 400.
  const archived = [], errors = [];
  for (const slug of slugs) {
    const r = archiveOneRun(slug);
    if (r.error) errors.push({ repo: r.repo, error: r.error });
    else archived.push({ repo: r.repo, freed_bytes: r.freed_bytes });
  }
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
function conferVerdictFromLedger(ledgerPath) {
  const cdir = path.join(ledgerPath, "confer");
  for (const f of safeReadDir(cdir)) {
    if (!f.endsWith(".md")) continue;
    let text = "";
    try { text = fs.readFileSync(path.join(cdir, f), "utf8"); } catch { continue; }
    const status = (text.match(/^status:\s*(\S+)/m) || [])[1] || null;
    const conferId = (text.match(/^confer_id:\s*(\S+)/m) || [])[1] || f.replace(/\.md$/, "");
    return { verdict: status, confer_id: conferId };
  }
  return {};
}
function apiPlan(res, query) {
  const run = pickRun(query.get("repo"));
  const result = { milestones: [], decisions: [], confer: {}, repo: run ? run.repo : null,
                   approval: latestApproval(run) };
  if (run && run.ledger_path) {
    const planning = path.join(run.ledger_path, "planning");
    result.milestones = readMdDir(path.join(planning, "milestones"));
    result.decisions = readMdDir(path.join(planning, "decisions"));
    result.confer = conferVerdictFromLedger(run.ledger_path);
  }
  sendJSON(res, 200, result);
}

// Read the most recent durable plan-approval marker for a run (or null). Lets the UI show
// "plan approved <when> — awaiting a Traktor to execute" on reload, across sessions.
function latestApproval(run) {
  try {
    if (!run || !run.ledger_path) return null;
    const dir = path.join(run.ledger_path, "planning", "approvals");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
    if (!files.length) return null;
    return readJSON(path.join(dir, files[files.length - 1])) || null;
  } catch { return null; }
}

// ================================================================================================
// POST /api/plan/approve — the human's "approve this plan & execute" decision, made DURABLE. Body
// {repo?, decision?:"approve"|"reject", note?}. This does NOT itself launch agents (the panel is a
// signal layer, by design — actually running the plan needs a live Traktor). It records the
// decision two ways so a Traktor — live now or started later — picks it up deterministically:
//   1) a durable marker .ledger/planning/approvals/<ts>-plan.json {decision, note, by, at}
//   2) an open Ledger thread to "traktor" (via sendThread) carrying the decision + note, so it
//      shows in --inbox and the conversation record.
// Returns {ok, decision, repo, marker, thread, next} where `next` tells the UI what happens now.
// ================================================================================================
async function apiPlanApprove(req, res) {
  const body = parseJSONBody(await readBody(req)) || {};
  const decision = body.decision === "reject" ? "reject" : "approve";
  const note = typeof body.note === "string" ? body.note : "";
  const run = pickRun(body.repo);
  if (!run) return sendJSON(res, 400, { ok: false, error: body.repo ? `unknown repo '${body.repo}'` : "no run discovered on this machine" });
  if (!run.ledger_path) return sendJSON(res, 400, { ok: false, error: `run '${run.repo}' has no .ledger/ on disk` });

  const at = nowISO();
  // 1) durable marker
  let marker = null;
  try {
    const dir = path.join(run.ledger_path, "planning", "approvals");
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
  // 2) Ledger thread to the Traktor (best-effort — the marker is the source of truth)
  const msg = (decision === "approve"
    ? "PLAN APPROVED — execute. The user approved the plan; a Traktor should bootstrap the milestones and launch the peasants by wave."
    : "PLAN REJECTED — do not execute yet.") + (note ? `\n\nNote: ${note}` : "");
  const thread = sendThread(run.repo, "traktor", "plan-approval", msg);

  sendJSON(res, 200, {
    ok: true, decision, repo: run.repo, at, marker,
    thread: thread.ok ? { mode: thread.mode, tid: thread.tid || null } : { error: thread.error },
    next: decision === "approve"
      ? "Plan approved and recorded durably. A live Traktor will pick this up and start execution; if none is running, start one (it reads .ledger/planning/approvals/ + its inbox on boot) and it will execute from here."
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
  // No matching run → empty-but-valid series (never throw; tolerate unknown/absent runs).
  if (!run) return sendJSON(res, 200, { id, repo: repo || null, series: [] });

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
// /api/stream — SSE. Heartbeat every ~3s, plus tail new beat lines (per run, per *.jsonl) and
// confer .jsonl lines, pushed as events. fs.watch on each beats_dir + confer dir where available,
// with a periodic poll as the universal fallback (fs.watch is unreliable across platforms).
// Event shape: `event: <type>\ndata: <json>\n\n`, types heartbeat | beat | confer.
// ================================================================================================
function apiStream(req, res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(`event: hello\ndata: ${JSON.stringify({ ts: nowISO(), server: "traktor-panel" })}\n\n`);

  // Track byte offsets per file so we only emit lines appended after we started watching.
  const offsets = new Map();      // absFile -> bytes already emitted
  const watchers = [];
  let closed = false;

  function fileType(absFile) {
    return absFile.includes(`${path.sep}confer${path.sep}`) && absFile.endsWith(".jsonl") ? "confer" : "beat";
  }
  function emit(type, data) {
    if (closed) return;
    try { res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`); } catch { /* client gone */ }
  }
  // Read whatever has been appended to a *.jsonl since our last offset and emit one event per line.
  function drain(absFile, repo, isInitial) {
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
      emit(type, { repo, file: path.basename(absFile), ...parsed });
    }
  }

  // Seed offsets for everything currently present, then watch + poll. Re-resolve runs on each poll
  // so a run that appears after the stream opened is picked up.
  function scanAndDrain(seedOnly) {
    for (const run of discoverRuns()) {
      const files = [];
      for (const f of safeReadDir(run.beats_dir)) if (f.endsWith(".jsonl")) files.push(path.join(run.beats_dir, f));
      const cdir = path.join(run.beats_dir, "confer");
      for (const f of safeReadDir(cdir)) if (f.endsWith(".jsonl")) files.push(path.join(cdir, f));
      for (const abs of files) {
        if (seedOnly && !offsets.has(abs)) { offsets.set(abs, (() => { try { return fs.statSync(abs).size; } catch { return 0; } })()); continue; }
        drain(abs, run.repo, false);
      }
      // Best-effort fs.watch on the dirs (deduped); the poll below is the real guarantee.
      for (const dir of [run.beats_dir, cdir]) {
        if (watchers.some((w) => w._dir === dir)) continue;
        try {
          const w = fs.watch(dir, () => { if (!closed) scanAndDrain(false); });
          w._dir = dir;
          w.on("error", () => {});
          watchers.push(w);
        } catch { /* dir may not exist yet — the poll re-tries */ }
      }
    }
  }
  scanAndDrain(true);

  const heartbeat = setInterval(() => emit("heartbeat", { ts: nowISO() }), 3000);
  const poll = setInterval(() => scanAndDrain(false), 1500);
  // Fire one heartbeat almost immediately so a client (and our verification) sees an event fast.
  const firstHb = setTimeout(() => emit("heartbeat", { ts: nowISO() }), 200);

  function cleanup() {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    clearInterval(poll);
    clearTimeout(firstHb);
    for (const w of watchers) { try { w.close(); } catch {} }
    STREAMS.delete(cleanup);   // drop our entry so STREAMS does not grow without bound
  }
  req.on("close", cleanup);
  res.on("close", cleanup);
  STREAMS.add(cleanup);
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
    if (p === "/api/ledger" && method === "GET") return apiLedger(res);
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

// ---- server lifecycle --------------------------------------------------------------------------
const server = http.createServer(handle);

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    // Machine singleton: a server is already running. Do NOT start a second one — print the
    // existing URL so the next client just joins it, and exit cleanly.
    console.log(`http://${HOST}:${PORT}`);
    console.error(`traktor-panel: port ${PORT} already in use — an instance is already running; reusing it.`);
    process.exit(0);
  }
  console.error("traktor-panel: server error:", e && e.message || e);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`http://${HOST}:${PORT}`);
  console.error(`traktor-panel: serving ${PANEL_DIR} · aggregating ${beatsRoot()} · ${discoverRuns().length} run(s) discovered`);
});

function shutdown() {
  for (const cleanup of STREAMS) { try { cleanup(); } catch {} }
  try { server.close(); } catch {}
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
