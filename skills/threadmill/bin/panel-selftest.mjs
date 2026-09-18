#!/usr/bin/env node
// panel-selftest.mjs — the HTTP-level end-to-end selftest of the Threadmill Control Panel server
// (rg1, §8.1/§8.3/§2 + decisions 1001/1402). It SELF-HOSTS the sibling threadmill-panel.mjs from
// THIS checkout on an EPHEMERAL port — NEVER 4317: the machine singleton there serves MAIN-checkout
// code and exits 0 on EADDRINUSE, which would silently "pass" against stale code — and drives it
// against a hermetic fixture tree, proving end-to-end:
//
//   1. chat send under the `_safe` coordination-worktree model: POST /api/messages/send delegates
//      to safe-write --send → the thread is COMMITTED on the safe branch (asserted on the fixture's
//      bare remote) AND the fast-lane line lands in <beats>/inbox-<id>.md;
//   2. a simulated agent reply (safe-write --reply as the fixture peasant) arrives on the panel's
//      SSE stream as a `thread-update` event;
//   3. GET /api/backlog lists the fixture tickets newest-first by the filename timestamp prefix,
//      frontmatter passed through as-is;
//   4. /api/runs rows carry `inherited: true` for a fixture record whose run.json base_branch
//      mismatches its worktree's branch (and `inherited: false` for the owned `_safe`-model run);
//   5. the safe-named route alias: GET /api/safe/run serves exactly what GET /api/ledger/run serves;
//   6. the Layer-2 DEGRADED send path (no coordination worktree): direct thread write + fast-lane
//      delivery + the loud {degraded, warning} signal.
//   7. the rg4 BACKLOG TAB: the shell ships its tab + mount with the five pre-existing tabs
//      unchanged, /backlog.js is served and registered by app.js, and the module's PURE exported
//      renderers — imported here by value, no DOM — turn the real /api/backlog payload into a
//      newest-first list carrying id/title/status/type/priority, pass unknown frontmatter keys
//      through verbatim, and render the clean empty state for a run with no backlog dir.
//   8. RUN IDENTITY under TWO coordination records of ONE repo (#39 + decisions 1700/1701 — the
//      regression #39 shipped without): the fixture builds a second `_safe` worktree of the SAME
//      main clone, so the two records collapsed to one row before #39 and are two rows after it.
//      Both rows must carry distinct keys, be identified by a non-key field (run_id / record_path),
//      resolve to THEMSELVES through the run-targeting resolver, and — the half #39 alone gets
//      wrong — BOTH read state "active" with counts.working 1 off the ONE shared beat tier.
//      An ambiguous repo basename is refused with its candidates named, never resolved to an
//      arbitrary run (three writes and one delete go through that resolver).
//   9. DEGRADATION IS LOUD (decision 1703): the run-detail seam falls back from safe-table to the
//      thinner agents/*.json derivation, and the payload says so — while the healthy run's detail
//      says it did NOT. A marker that is always true (or always absent) fails one of the two.
//  10. the CONFER HOST is not hard-coded (decision 1705/1804, the behavioural gate #37 could only
//      assert as source text): a confer opened `--participants codex,claude` is served by
//      /api/confer/list with codex at participant zero, and confer.js's own speaker classification
//      — sliced out of the file the server actually serves and evaluated in bare Node — puts CODEX
//      on the main bubble and CLAUDE on a foreign accent with the "→ review" join marker.
//  11. THE DELETE TARGETS A RUN (backlog 20260909-2300, §8.2-7): driven against the SAME shared
//      beat tier the two records in 8 beat into — an archive whose target does not resolve to
//      EXACTLY one run is refused and deletes nothing (two runs, with both named; no run; or a
//      separator-bearing record_path, which the ID_TRAVERSAL guard stops); archived BY run_id — the
//      discriminator that does round-trip — it clears only that run's own
//      per-agent artifacts, leaving the shared dir, the other run's beat and the unattributable
//      files standing; and the surviving row still reads state "active" while only the archived one
//      goes dead — while an EXCLUSIVE tier still goes whole, leaving the shared one alone. Runs
//      LAST: it ends run A's liveness.
//
// Hermetic: the fixture lives in a mkdtemp scratch dir; the panel is pinned to it via
// SAFE_DISCOVERY_ROOTS (discovery) + CLAUDE_TMP_ROOT (the beat tier), and git identity/config are
// pinned via GIT_CONFIG_GLOBAL/GIT_CONFIG_NOSYSTEM — nothing on the machine is read or touched.
// The spawned server is ALWAYS killed on exit (success, failure, or signal); the scratch dir is
// removed unless --keep.
//
//   Usage: node panel-selftest.mjs [--port <n>] [--keep] [--verbose]
//   Exit:  0 = all assertions passed · 1 = a failure (the first failing assertion is printed)

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SELF_DIR = path.dirname(fileURLToPath(import.meta.url));
const PANEL_BIN = path.join(SELF_DIR, "threadmill-panel.mjs");
const SAFE_WRITE_BIN = path.join(SELF_DIR, "safe-write.mjs");
const CONFER_BIN = path.join(SELF_DIR, "confer.mjs");
const PANEL_METRICS_BIN = path.join(SELF_DIR, "panel-metrics.mjs");
const HOST = "127.0.0.1";
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// ---- args ----
const argv = process.argv.slice(2);
let FORCED_PORT = null, KEEP = false, VERBOSE = false;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--port") FORCED_PORT = Number(argv[++i]) || null;
  else if (argv[i] === "--keep") KEEP = true;
  else if (argv[i] === "--verbose") VERBOSE = true;
  else if (argv[i] === "--help" || argv[i] === "-h") {
    console.log("usage: node panel-selftest.mjs [--port <n>] [--keep] [--verbose]");
    process.exit(0);
  }
}
if (FORCED_PORT === 4317) {
  console.error("panel-selftest: refusing --port 4317 — that is the machine singleton's port; the");
  console.error("selftest must self-host THIS checkout's server on an ephemeral port (see header).");
  process.exit(1);
}

// ---- tiny harness ----
let passCount = 0;
function pass(msg) { passCount++; console.log(`PASS ${String(passCount).padStart(2)}  ${msg}`); }
function fail(msg, detail) {
  console.error(`FAIL     ${msg}`);
  if (detail !== undefined) console.error(indent(typeof detail === "string" ? detail : JSON.stringify(detail, null, 2)));
  cleanup(1);
}
function assert(cond, msg, detail) { if (!cond) fail(msg, detail); else pass(msg); }
function indent(s) { return String(s).split("\n").map((l) => "         " + l).join("\n"); }
function log(...a) { if (VERBOSE) console.error("[selftest]", ...a); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- scratch fixture ----
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "threadmill-panel-selftest-"));
const ROOT = path.join(scratch, "root");         // the ONLY discovery root the panel sees
const TMP_ROOT = path.join(scratch, "tmpclaude"); // CLAUDE_TMP_ROOT → beats live at <here>/safe/<slug>
const GITCONFIG = path.join(scratch, "gitconfig");
const REMOTE = path.join(scratch, "remote", "threadfix.git");
const MAIN = path.join(ROOT, "threadfix");                       // main clone, checked out on base-x
const SAFE_WT = path.join(ROOT, "threadfix-worktrees", "_safe"); // the coordination worktree (holds .safe/)
// The SECOND coordination record of the SAME repo (#39's missing regression). A different parent dir,
// the same `_safe` basename — because every real coordination worktree is named `_safe` — and the same
// main clone behind it, so both records re-key to MAIN and are indistinguishable in project, repo,
// branch, worktree and origin. Before #39 the second one produced no row at all.
const ALT_SAFE_WT = path.join(ROOT, "threadfix-alt-worktrees", "_safe");
const GHOST = path.join(ROOT, "ghostfix");                       // in-repo record, base_branch mismatch → INHERITED
const STUB = path.join(ROOT, "stubfix");                         // record with NO agents/ → the run-detail fallback fires
const STOP = path.join(ROOT, "stopfix");                         // an OWNED run that STOPPED with a Peasant at 96%
const BASE_BRANCH = "base-x";
const STUB_BRANCH = "stub-x";
const STOP_BRANCH = "stop-x";
// The run_id each record calls itself in run.json — the discriminator decision 1701 puts on the row.
const RUN_ID_A = "panel-selftest";
const RUN_ID_B = "panel-selftest-beta";
const CONFER_ID = "cf-host-neutral";

// Env for EVERY child (panel, safe-write, git): hermetic git config + the panel seams, with any
// ambient safe/ledger overrides scrubbed so the operator's shell can't leak into the fixture.
function childEnv(extra) {
  const env = { ...process.env, ...extra };
  // CONTEXT_* too: panel-metrics sources an estimate from them, and a harness that exports one would
  // otherwise turn the fixture's deliberate no-signal report into a real-looking number.
  for (const k of ["SAFE_BEATS_DIR", "LEDGER_BEATS_DIR", "SAFE_WORKTREE", "LEDGER_WORKTREE", "HUB_WORKTREE",
    "SAFE_BASE", "LEDGER_BASE", "HUB_BASE", "SAFE_REMOTE", "LEDGER_REMOTE", "HUB_REMOTE", "AGENT_ID",
    "BEACON_FILE", "RESUME_FILE", "RUN_FILE", "CONTEXT_FILL", "CONTEXT_TOKENS_USED", "CONTEXT_WINDOW"]) {
    if (!(extra && k in extra)) delete env[k];
  }
  env.GIT_CONFIG_GLOBAL = GITCONFIG;
  env.GIT_CONFIG_NOSYSTEM = "1";
  env.CLAUDE_TMP_ROOT = TMP_ROOT;
  env.SAFE_DISCOVERY_ROOTS = ROOT;
  // The fixture asserts the thread reaches the REMOTE's base branch, so it needs the safe.push
  // mirror; the knob is OFF unless asked for (decision 1302) and this fixture has no field.yml.
  if (!(extra && "SAFE_PUSH" in extra)) env.SAFE_PUSH = "1";
  return env;
}

function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", env: childEnv() });
  if ((r.status ?? 1) !== 0) {
    fail(`fixture git ${args.join(" ")} failed in ${cwd}`, (r.stderr || r.stdout || "").trim());
  }
  return (r.stdout || "").trim();
}
function writeFileDeep(abs, text) {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, text);
}
// A context-fill SERIES POINT, written by THIS checkout's panel-metrics.mjs — never by hand. The
// fixture used to hand-write `{context_fill: 0, estimated: true}` lines, a shape production never
// emitted (panel-metrics dropped the flag from the row), so the 1404 assertions below were green
// over a bug that hid a 96% agent's CRIT alert. Every metrics line in the fixture now comes from the
// real writer, so a row shape that drifts goes red HERE. `fill` omitted = the no-signal report.
function reportFill(beatsDir, id, ts, fill) {
  const beacon = path.join(scratch, `beacon-${id}.local.json`);  // Path 1 of --report: a local mirror
  if (!fs.existsSync(beacon)) fs.writeFileSync(beacon, "{}\n");
  const args = [PANEL_METRICS_BIN, "--report", "--id", id, "--ts", ts];
  if (fill !== undefined) args.push("--fill", String(fill));
  const r = spawnSync("node", args, { cwd: scratch, encoding: "utf8",
    env: childEnv({ SAFE_BEATS_DIR: beatsDir, BEACON_FILE: beacon }) });
  if ((r.status ?? 1) !== 0) fail(`fixture panel-metrics --report --id ${id} failed`, ((r.stderr || "") + (r.stdout || "")).trim());
}

// confer.mjs, run from the main clone so its beat-tier derivation lands in the fixture's CLAUDE_TMP_ROOT.
function conferCLI(args) {
  const r = spawnSync("node", [CONFER_BIN, ...args], { cwd: MAIN, encoding: "utf8", env: childEnv() });
  if ((r.status ?? 1) !== 0) fail(`fixture confer ${args.join(" ")} failed`, ((r.stderr || "") + (r.stdout || "")).trim());
  return (r.stdout || "").trim();
}

function buildFixture() {
  fs.writeFileSync(GITCONFIG, [
    "[user]", "\tname = Panel Selftest", "\temail = panel-selftest@threadmill.local",
    "[commit]", "\tgpgsign = false",
    "[init]", "\tdefaultBranch = main",
    "[protocol \"file\"]", "\tallow = always",
  ].join("\n") + "\n");

  // Bare "remote" + the main clone on the run's base branch (the OWNED `_safe`-model fixture).
  fs.mkdirSync(path.dirname(REMOTE), { recursive: true });
  git(["init", "--bare", REMOTE], scratch);
  fs.mkdirSync(MAIN, { recursive: true });
  git(["init", "-b", BASE_BRANCH, "."], MAIN);
  writeFileDeep(path.join(MAIN, "README.md"), "# threadfix — panel-selftest fixture\n");
  git(["add", "README.md"], MAIN);
  git(["commit", "-q", "-m", "fixture: init"], MAIN);
  git(["remote", "add", "origin", REMOTE], MAIN);
  git(["push", "-q", "-u", "origin", BASE_BRANCH], MAIN);

  // The `_safe` coordination worktree on its own local branch (mirrors the real layout: safe-write
  // fetch+resets it to origin/<base> before every write).
  git(["worktree", "add", "-q", "-b", "safe", SAFE_WT, BASE_BRANCH], MAIN);

  // The safe record: run.json + one working peasant + a pre-created threads/ dir (the SSE hub
  // fs.watches it) + two backlog tickets — committed and PUSHED to origin/<base> so safe-write's
  // fetch+reset does not wipe them.
  const safeDir = path.join(SAFE_WT, ".safe");
  writeFileDeep(path.join(safeDir, "run.json"), JSON.stringify({
    run_id: RUN_ID_A, launch_mode: "auto", base_branch: BASE_BRANCH,
    milestones_dir: ".safe/planning/milestones", updated: nowISO(),
  }, null, 2) + "\n");
  writeFileDeep(path.join(safeDir, "agents", "pz1-panel-fix.json"), JSON.stringify({
    id: "pz1", name: "pz1-panel-fix", milestone: "panel-fix", branch: "pz1/panel-fix",
    worktree: null, status: "working", epoch: 1, open_threads: [],
    beacon: { phase: "working", step: "fixture" },
  }, null, 2) + "\n");
  writeFileDeep(path.join(safeDir, "threads", ".gitkeep"), "");
  writeFileDeep(path.join(safeDir, "backlog", "20260101-0900-older-ticket.md"), [
    "---", "id: 20260101-0900-older-ticket", "title: Older fixture ticket", "status: open",
    "type: task", "priority: low", "created: 2026-01-01T09:00:00Z", "---", "",
    "# Older fixture ticket", "", "Body of the older ticket.", "",
  ].join("\n"));
  writeFileDeep(path.join(safeDir, "backlog", "20260315-1430-newer-ticket.md"), [
    "---", "id: 20260315-1430-newer-ticket", "title: Newer fixture ticket", "status: open",
    "type: task", "priority: high", "created: 2026-03-15T14:30:00Z", "---", "",
    "# Newer fixture ticket", "", "Body of the newer ticket.", "",
  ].join("\n"));
  git(["add", ".safe"], SAFE_WT);
  git(["commit", "-q", "-m", "fixture: safe record (run.json, pz1, threads/, backlog/)"], SAFE_WT);
  git(["push", "-q", "origin", `HEAD:${BASE_BRANCH}`], SAFE_WT);

  // A FRESH beat for pz1 so the run reads active/live and the SSE hub watches its threads dir
  // (the hub only watches LIVE runs — the fixture must plant this beat, per the rg1 spec).
  const beats = path.join(TMP_ROOT, "safe", "threadfix");
  writeFileDeep(path.join(beats, "pz1.jsonl"),
    JSON.stringify({ ts: nowISO(), agent: "pz1", step: "fixture: beating", exit: 0 }) + "\n");

  // rg2 §8.2/1404 — the metrics SERIES the dashboard derives fills from, plus the ORCHESTRATOR's
  // own series, which ends in a no-signal report on purpose: an ESTIMATED ZERO, which must read as
  // unknown. All of it written by the real panel-metrics (see reportFill), never by hand.
  const ago = (ms) => new Date(Date.now() - ms).toISOString().replace(/\.\d{3}Z$/, "Z");
  reportFill(beats, "pz1", ago(120000), 0.66);
  reportFill(beats, "pz1", ago(20000), 0.84);
  reportFill(beats, "threadmill", ago(30000), 0.61);
  reportFill(beats, "threadmill", ago(5000));

  // ---- THE SECOND COORDINATION RECORD of the SAME repo (§7.5 — #39's missing regression) --------
  // A second `_safe` coordination worktree of the SAME main clone, on its own branch, carrying its
  // own run.json (a different run_id) and its own working peasant. It re-keys to MAIN exactly like
  // the first, so the two rows agree on project/repo/branch/worktree/origin and disagree only on
  // key + the discriminator. Deliberately NOT committed/pushed: a record inside a coordination
  // worktree is the canonical run record BY CONSTRUCTION (0103-A), so it classifies OWNED off its
  // location and needs no branch predicate — which is also what makes this fixture cheap.
  git(["worktree", "add", "-q", "-b", "safe-beta", ALT_SAFE_WT, BASE_BRANCH], MAIN);
  const altSafeDir = path.join(ALT_SAFE_WT, ".safe");
  writeFileDeep(path.join(altSafeDir, "run.json"), JSON.stringify({
    run_id: RUN_ID_B, launch_mode: "auto", base_branch: BASE_BRANCH,
    milestones_dir: ".safe/planning/milestones", updated: nowISO(),
  }, null, 2) + "\n");
  writeFileDeep(path.join(altSafeDir, "agents", "pz2-beta-fix.json"), JSON.stringify({
    id: "pz2", name: "pz2-beta-fix", milestone: "beta-fix", branch: "pz2/beta-fix",
    worktree: null, status: "working", epoch: 1, open_threads: [],
    beacon: { phase: "working", step: "fixture" },
  }, null, 2) + "\n");
  writeFileDeep(path.join(altSafeDir, "threads", ".gitkeep"), "");
  // pz2's beat goes in the SAME slug-keyed tier as pz1's — one dir per repo is what the writers
  // actually derive when no run declares a local_beats_dir (decision 1704), so this is the real
  // shape, not a convenience. It is the whole point of the liveness assertion: the tier is shared,
  // and the second row must still read live off it.
  writeFileDeep(path.join(beats, "pz2.jsonl"),
    JSON.stringify({ ts: nowISO(), agent: "pz2", step: "fixture: beating", exit: 0 }) + "\n");

  // ---- A confer whose HOST IS NOT CLAUDE (decision 1705/1804) ------------------------------------
  // Opened through confer.mjs itself so the frontmatter, participant order and turn discipline are
  // the real ones: participant ZERO is the opener and holds the first turn token.
  conferCLI(["--open", CONFER_ID, "--subject", "host-neutral render", "--participants", "codex,claude"]);
  const turnBody = path.join(scratch, "turn-body.md");
  fs.writeFileSync(turnBody, "fixture turn body.\n");
  conferCLI(["--append", CONFER_ID, "--as", "codex", "--turn-body-file", turnBody, "--convergence", "converging"]);
  conferCLI(["--append", CONFER_ID, "--as", "claude", "--turn-body-file", turnBody, "--convergence", "converging"]);

  // The INHERITED (ghost) fixture: an in-repo .safe/ whose run.json base_branch mismatches the
  // checkout's branch — the §2 ghost class. Stale `working` agent, no fresh beats, no remote.
  fs.mkdirSync(GHOST, { recursive: true });
  git(["init", "-b", "somework", "."], GHOST);
  writeFileDeep(path.join(GHOST, "README.md"), "# ghostfix — inherited-record fixture\n");
  writeFileDeep(path.join(GHOST, ".safe", "run.json"), JSON.stringify({
    run_id: "ghost-run", launch_mode: "auto", base_branch: "elsewhere-main", updated: nowISO(),
  }, null, 2) + "\n");
  writeFileDeep(path.join(GHOST, ".safe", "agents", "zz1-old-work.json"), JSON.stringify({
    id: "zz1", name: "zz1-old-work", milestone: "old-work", branch: "zz1/old-work",
    worktree: null, status: "working", epoch: 3,
  }, null, 2) + "\n");
  git(["add", "-A"], GHOST);
  git(["commit", "-q", "-m", "fixture: carried ghost record"], GHOST);

  // ---- The DEGRADED run-detail fixture (decision 1703) -------------------------------------------
  // A record with a run.json but NO agents/ dir: safe-table --json produces no rows, so safeForRun
  // falls through to the rowsFromAgentFiles derivation. That fallback used to be indistinguishable
  // from a healthy empty answer — `r.code`/`r.stderr` were never read and no field said which
  // derivation ran. It must now announce itself, and the HEALTHY run's detail must say it did not:
  // a marker that is always true, or absent, fails one of those two assertions (§4.5).
  fs.mkdirSync(STUB, { recursive: true });
  git(["init", "-b", STUB_BRANCH, "."], STUB);
  writeFileDeep(path.join(STUB, "README.md"), "# stubfix — degraded run-detail fixture\n");
  writeFileDeep(path.join(STUB, ".safe", "run.json"), JSON.stringify({
    run_id: "stub-run", launch_mode: "auto", base_branch: STUB_BRANCH, updated: nowISO(),
  }, null, 2) + "\n");
  git(["add", "-A"], STUB);
  git(["commit", "-q", "-m", "fixture: record with no agents"], STUB);

  // ---- A STOPPED run with a Peasant at 96% (backlog 20260812-0200, the fill chain) --------------
  // The exact case the review named: sx1 reported a REAL 0.96, then got ONE `--report` without
  // `--fill` — the series ends in an estimated zero. Its `working` status has no beat behind it, so
  // the run reads state "dead" (the UI's "Stopped"): the section the dashboard collapses by default,
  // holding a run whose detail nothing would ever fetch. Owned (base_branch = its own branch).
  fs.mkdirSync(STOP, { recursive: true });
  git(["init", "-b", STOP_BRANCH, "."], STOP);
  writeFileDeep(path.join(STOP, "README.md"), "# stopfix — a stopped run with a Peasant at 96%\n");
  writeFileDeep(path.join(STOP, ".safe", "run.json"), JSON.stringify({
    run_id: "stop-run", launch_mode: "auto", base_branch: STOP_BRANCH, updated: nowISO(),
  }, null, 2) + "\n");
  writeFileDeep(path.join(STOP, ".safe", "agents", "sx1-stopped-work.json"), JSON.stringify({
    id: "sx1", name: "sx1-stopped-work", milestone: "stopped-work", branch: "sx1/stopped-work",
    worktree: null, status: "working", epoch: 1,
  }, null, 2) + "\n");
  git(["add", "-A"], STOP);
  git(["commit", "-q", "-m", "fixture: a stopped run"], STOP);
  const stopBeats = path.join(TMP_ROOT, "safe", "stopfix");      // metrics only — NO sx1.jsonl beat
  reportFill(stopBeats, "sx1", ago(60000), 0.96);
  reportFill(stopBeats, "sx1", ago(10000));
  // This run deliberately has NO orchestrator metrics series at all: the meter must settle as honest
  // "no data" rather than borrowing a reading, which is what the run-detail assertion below checks.
  // (It used to carry a pre-rename orchestrator series driving dashboard.js's read-both fallback,
  // backlog 20260911-0906. tz3 migrated the machine's last legacy series and deleted the fallback.)

  log("fixture built at", scratch);
}

// ---- HTTP helpers ----
let PORT = 0;
function request(method, pathname, body) {
  return new Promise((resolve, reject) => {
    const data = body != null ? JSON.stringify(body) : null;
    const req = http.request({
      host: HOST, port: PORT, method, path: pathname,
      headers: data ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) } : {},
    }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (c) => { text += c; });
      res.on("end", () => {
        let json = null;
        try { json = JSON.parse(text); } catch { /* non-JSON body */ }
        resolve({ status: res.statusCode, json, text });
      });
    });
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}
const GET = (p) => request("GET", p);
const POST = (p, b) => request("POST", p, b);

// ---- SSE client: collect events, resolve waiters on match ----
const sse = { req: null, events: [], waiters: [] };
function sseMatch(pred) {
  for (const ev of sse.events) if (pred(ev)) return ev;
  return null;
}
function sseWait(pred, timeoutMs, label) {
  const hit = sseMatch(pred);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timed out after ${timeoutMs}ms waiting for SSE: ${label}`)), timeoutMs);
    sse.waiters.push({ pred, resolve: (ev) => { clearTimeout(t); resolve(ev); } });
  });
}
function sseOpen() {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: HOST, port: PORT, method: "GET", path: "/api/stream" }, (res) => {
      let buf = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        buf += chunk;
        let cut;
        while ((cut = buf.indexOf("\n\n")) !== -1) {
          const block = buf.slice(0, cut);
          buf = buf.slice(cut + 2);
          let type = "message", data = null;
          for (const line of block.split("\n")) {
            if (line.startsWith("event: ")) type = line.slice(7).trim();
            else if (line.startsWith("data: ")) { try { data = JSON.parse(line.slice(6)); } catch { data = line.slice(6); } }
          }
          const ev = { type, data };
          log("SSE", type, data && data.thread_id ? `${data.thread_id} from=${data.from}` : "");
          sse.events.push(ev);
          sse.waiters = sse.waiters.filter((w) => { if (w.pred(ev)) { w.resolve(ev); return false; } return true; });
        }
      });
      resolve();
    });
    req.on("error", reject);
    req.end();
    sse.req = req;
  });
}

// ---- spawned server lifecycle ----
let panelChild = null;
let exitCode = 0;
let cleaned = false;
function cleanup(code) {
  if (cleaned) process.exit(code ?? exitCode);
  cleaned = true;
  try { if (sse.req) sse.req.destroy(); } catch { /* gone */ }
  if (panelChild && panelChild.exitCode === null) {
    try { panelChild.kill("SIGTERM"); } catch { /* gone */ }
    // Belt + braces: if SIGTERM didn't land within 3s, SIGKILL. (setTimeout unref'd so exit isn't held.)
    const t = setTimeout(() => { try { panelChild.kill("SIGKILL"); } catch { /* gone */ } }, 3000);
    t.unref();
  }
  if (!KEEP) { try { fs.rmSync(scratch, { recursive: true, force: true }); } catch { /* best-effort */ } }
  else console.error(`panel-selftest: --keep — fixture left at ${scratch}`);
  process.exit(code ?? exitCode);
}
process.on("SIGINT", () => cleanup(1));
process.on("SIGTERM", () => cleanup(1));

async function startPanel() {
  const tries = FORCED_PORT ? [FORCED_PORT] : Array.from({ length: 5 }, () => 20000 + Math.floor(Math.random() * 30000));
  for (const port of tries) {
    if (port === 4317) continue; // NEVER the machine singleton's port (see file header)
    const child = spawn("node", [PANEL_BIN, "--port", String(port)], {
      cwd: MAIN, env: childEnv(), stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "", err = "";
    child.stdout.on("data", (c) => { out += c; });
    child.stderr.on("data", (c) => { err += c; log("panel:", String(c).trim()); });
    // Readiness: /api/runs answers 200 AND the child is still ours (an EADDRINUSE reuse would have
    // printed the URL and exited 0 — that would be SOMEONE ELSE'S server, so we must retry, never
    // silently test a foreign instance).
    const deadline = Date.now() + 15000;
    let ready = false;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break; // exited (port in use / crash) → try the next port
      PORT = port;
      try {
        const r = await GET("/api/runs");
        if (r.status === 200) { ready = true; break; }
      } catch { /* not listening yet */ }
      await sleep(150);
    }
    if (ready && child.exitCode === null) {
      panelChild = child;
      child.on("exit", (code, sig) => log(`panel exited code=${code} sig=${sig}`));
      return { port, out, err };
    }
    try { child.kill("SIGKILL"); } catch { /* already gone */ }
    log(`port ${port} unusable (child exit=${child.exitCode}); retrying`, (out + err).trim());
  }
  fail("could not start the panel server on any ephemeral port");
}

// ---- the run ----
async function main() {
  console.log(`panel-selftest: self-hosting ${path.relative(process.cwd(), PANEL_BIN)} against a hermetic fixture`);
  buildFixture();

  const { port } = await startPanel();
  assert(port !== 4317 && panelChild && panelChild.exitCode === null,
    `panel self-hosted from THIS checkout on ephemeral port ${port} (not 4317), process alive`);

  // ---- /api/runs: ownership classification + honest counts ----
  const runs = await GET("/api/runs");
  assert(runs.status === 200 && Array.isArray(runs.json), "GET /api/runs answers 200 with a list");
  // SELECT BY THE DISCRIMINATOR, NEVER BY repo. `find((r) => r.repo === "threadfix")` was correct
  // only while a repo could produce exactly one row; with two coordination records it silently
  // asserts about whichever row sorted first — the same class of bug this file is here to catch.
  const fix = runs.json.find((r) => r.run_id === RUN_ID_A);
  const beta = runs.json.find((r) => r.run_id === RUN_ID_B);
  const ghost = runs.json.find((r) => r.repo === "ghostfix");
  const stub = runs.json.find((r) => r.repo === "stubfix");
  const stop = runs.json.find((r) => r.repo === "stopfix");
  assert(!!fix && !!ghost, "both fixture runs discovered (threadfix `_safe` model + ghostfix in-repo record)",
    runs.json.map((r) => r.repo));
  assert(fix.inherited === false && fix.ownership && fix.ownership.verdict === "owned",
    "the `_safe`-model record classifies OWNED (inherited: false — coordination record, decision 1001)", fix.ownership);
  assert(fix.state === "active" && fix.counts && fix.counts.working === 1,
    "the owned run reads active with 1 working peasant (fresh fixture beat credited)", fix.counts);
  assert(ghost.inherited === true && ghost.ownership && ghost.ownership.verdict === "inherited",
    "the mismatched in-repo record classifies INHERITED (inherited: true — run.json base_branch ≠ branch)", ghost.ownership);
  assert(ghost.state !== "active" && ghost.counts && ghost.counts.working === 0,
    "honest counts: the inherited record's stale `working` agent gets no beat credit (never live)", ghost.counts);
  assert(ghost.needs_you === false, "the inherited record is excluded from needs-you (decision 1402-A)");

  // THE OWNERSHIP SEAM MUST BE LIVE, not silently mirrored. classifyOwnershipUncached calls
  // safe-ownership's classify() IN-PROCESS from inside a try/catch that answers {ok:false} on any
  // throw — so when the symbol was missing entirely (ae707bb4 replaced the spawn with a call it
  // never imported) the ReferenceError was swallowed on every request and every row fell through
  // to classifyOwnershipMirror, which happens to agree on these fixtures' verdicts. That is why the
  // four assertions above stayed green over a dead seam for the whole life of the bug. `source` is
  // the ONE field that tells the shared classifier and the panel's local mirror apart, so it is the
  // only assertion here that can go red when the seam breaks again.
  assert(fix.ownership.source === "safe-ownership" && ghost.ownership.source === "safe-ownership",
    "both verdicts came from the shared safe-ownership classifier, not the panel's mirror fallback",
    { owned: fix.ownership.source, inherited: ghost.ownership.source });
  // decision 1703, the honest-negative half: a verdict that did NOT degrade says so. Paired with the
  // run-detail assertions further down (where the fallback really fires), this is what stops the
  // marker from being a constant — a field that is always true, or always missing, fails one side.
  assert(fix.ownership.degraded === false && ghost.ownership.degraded === false
    && fix.ownership.warning === null && ghost.ownership.warning === null,
    "an ownership verdict that did NOT fall back to the panel's mirror reports degraded: false",
    { owned: fix.ownership, inherited: ghost.ownership });

  // ---- TWO COORDINATION RECORDS OF ONE REPO — #39 + decisions 1700/1701 --------------------------
  // The regression §7.5 asks for and #39 shipped without. The fixture's second `_safe` worktree is a
  // second run of the SAME main clone; before #39 the discovery dedup dropped it with no trace at
  // all, and #39 alone surfaced it as a DEAD row while its peasant was beating.
  assert(!!beta && beta.repo === "threadfix" && beta.key !== fix.key,
    "two coordination records of ONE repo yield TWO /api/runs rows with distinct keys (#39)",
    runs.json.filter((r) => r.repo === "threadfix").map((r) => ({ key: r.key, run_id: r.run_id })));
  assert(fix.project === beta.project && fix.repo === beta.repo && fix.branch === beta.branch
    && fix.worktree === beta.worktree && fix.origin === beta.origin,
    "the two rows agree on project/repo/branch/worktree/origin — key alone cannot tell them apart",
    { a: { project: fix.project, branch: fix.branch, worktree: fix.worktree }, b: { project: beta.project, branch: beta.branch, worktree: beta.worktree } });
  // decision 1701 — a NON-key field identifies each row, and both are distinct.
  assert(fix.run_id === RUN_ID_A && beta.run_id === RUN_ID_B
    && typeof fix.record_path === "string" && typeof beta.record_path === "string"
    && fix.record_path !== beta.record_path,
    "each row is identified by a non-key field: its own run_id, and the record_path it lives at",
    { a: { run_id: fix.run_id, record_path: fix.record_path }, b: { run_id: beta.run_id, record_path: beta.record_path } });
  // …and that field ROUND-TRIPS through the resolver every run-targeting route funnels through:
  // ask for each run BY ITS run_id and get back a detail payload carrying that run's own key.
  // (record_path is the row's LABEL fallback, not an HTTP target: every id-bearing route runs the
  // ID_TRAVERSAL guard first, which rejects any value containing a path separator. pickRun still
  // resolves it for in-process callers — and it is what the ambiguity report below names.)
  const byRunIdA = await GET(`/api/safe/run?key=${encodeURIComponent(RUN_ID_A)}`);
  const byRunIdB = await GET(`/api/safe/run?key=${encodeURIComponent(RUN_ID_B)}`);
  assert(byRunIdA.status === 200 && byRunIdA.json.key === fix.key
    && byRunIdB.status === 200 && byRunIdB.json.key === beta.key
    && byRunIdA.json.run_id === RUN_ID_A && byRunIdB.json.run_id === RUN_ID_B,
    "each row resolves to ITSELF through the run-targeting resolver when named by its run_id",
    { a: byRunIdA.json && byRunIdA.json.key, b: byRunIdB.json && byRunIdB.json.key });
  // decision 1700 — THE half #39 alone gets wrong. Beats attached first-match-wins, so row 2 kept
  // beats_dir: null and read dead with a beat as fresh as row 1's. This assertion goes red the
  // moment first-match-wins comes back.
  assert(fix.state === "active" && fix.counts.working === 1
    && beta.state === "active" && beta.counts.working === 1,
    "BOTH rows read state active with counts.working 1 off the ONE shared beat tier (decision 1700)",
    { a: { state: fix.state, counts: fix.counts }, b: { state: beta.state, counts: beta.counts } });
  // decision 1701's teeth — the repo basename is no longer a target, and the resolver says so
  // instead of picking matches[0]. This is a WRITE path: it is the difference between a message
  // delivered to the wrong run and a refusal that names the candidates.
  const ambiguous = await POST("/api/messages/send", { repo: "threadfix", to: "pz1", topic: "e2e-ambiguous", message: "should never be delivered" });
  assert(ambiguous.status === 400 && ambiguous.json && ambiguous.json.ok === false && ambiguous.json.ambiguous === true
    && /ambiguous target 'threadfix'/.test(String(ambiguous.json.error))
    && String(ambiguous.json.error).includes(RUN_ID_A) && String(ambiguous.json.error).includes(RUN_ID_B),
    "a repo basename matching two runs is REFUSED with both candidates named, never resolved to one",
    ambiguous.json);

  // ---- SSE up BEFORE the send, so the hub seeds and watches the live run's threads dir ----
  await sseOpen();
  await sseWait((ev) => ev.type === "hello" || ev.type === "heartbeat", 5000, "hello/heartbeat");
  pass("SSE stream open (hub started, watching the live run)");

  // ---- chat send under the `_safe` worktree model ----
  const send = await POST("/api/messages/send", { repo: fix.key, to: "pz1", topic: "e2e-ping", message: "ping from panel-selftest" });
  assert(send.status === 200 && send.json && send.json.ok === true && send.json.mode === "safe-write",
    "POST /api/messages/send delegates to safe-write --send under the `_safe` model (mode: safe-write)", send.json);
  const tid = send.json.tid;
  assert(typeof tid === "string" && tid.includes("-user-asks-pz1-e2e-ping"),
    `send response carries the thread id (${tid})`, send.json);
  // Committed on the safe branch: the thread file must be ON THE REMOTE's base branch, not just local.
  const remoteTree = git(["ls-tree", "-r", BASE_BRANCH, "--name-only"], REMOTE);
  assert(remoteTree.includes(`.safe/threads/${tid}.md`),
    "the thread is COMMITTED and pushed on the safe branch (visible in the remote's tree)");
  // Fast lane: the inbox-<id>.md line next to the peasant's beats.
  const inboxFile = path.join(TMP_ROOT, "safe", "threadfix", "inbox-pz1.md");
  const inboxText = fs.existsSync(inboxFile) ? fs.readFileSync(inboxFile, "utf8") : "";
  assert(inboxText.includes(tid) && /\(hash: [0-9a-f]{8}\)/.test(inboxText),
    "the fast-lane line landed in inbox-pz1.md (thread id + ack hash)", inboxText || "(missing)");
  assert(send.json.fast_lane === "delivered", "send response reports fast_lane: delivered", send.json);

  // ---- ONE INTENT, ONE INSTRUCTION: the save baton vs --broadcast-save (backlog 20260812-0200) ----
  // The per-Peasant baton and the going-down orchestrator's --broadcast-save are the same operator
  // intent, and a Peasant can receive BOTH into one inbox file. They used to disagree there: the
  // baton went out through the CHAT fast lane, which leads with prose, bounds the body at 80 chars
  // (truncating the very command it delivers — "… run /threadmill-sc") and then tells the agent to
  // `safe-write --reply`, i.e. to ANSWER rather than to save. The wire's line leads with the command.
  // So: the baton's line must now lead with `/threadmill-scr` too, and the SECOND assertion below is
  // what keeps them from drifting apart again — both sides build the text with lib/fast-lane.mjs's
  // fastLaneCommand, and it goes red the moment safe-write's fan stops doing so.
  const baton = await POST("/api/compact", { repo: fix.key, id: "pz1" });
  assert(baton.status === 200 && baton.json && baton.json.ok === true && baton.json.fast_lane === "delivered",
    "POST /api/compact delivers the per-Peasant save baton (durable thread + fast lane)", baton.json);
  const batonLine = fs.readFileSync(inboxFile, "utf8").trim().split("\n").pop();
  assert(/^- \/threadmill-scr — /.test(batonLine) && /\(hash: [0-9a-f]{8}\)/.test(batonLine)
    && !/safe-write --reply/.test(batonLine),
    "the baton's inbox line LEADS with /threadmill-scr — never the chat wording, never a truncated command",
    batonLine);
  const wireSrc = fs.readFileSync(SAFE_WRITE_BIN, "utf8");
  assert(/fastLaneDeliver\([^)]*fastLaneCommand\("\/threadmill-scr"/.test(wireSrc),
    "…and that is the SAME line shape --broadcast-save writes in safe-write.mjs — both build it with lib/fast-lane.mjs's fastLaneCommand");

  // The thread is readable back through the API (also lets the hub's watcher seed the new file
  // before the reply, so the reply is emitted as the NEXT section — not swallowed by first-sight).
  const deadline = Date.now() + 10000;
  let threadSeen = null;
  while (Date.now() < deadline) {
    const t = await GET(`/api/thread?run=${encodeURIComponent(fix.key)}&id=${encodeURIComponent(tid)}`);
    if (t.status === 200 && t.json && Array.isArray(t.json.messages) && t.json.messages.length >= 1) { threadSeen = t.json; break; }
    await sleep(250);
  }
  assert(!!threadSeen && threadSeen.messages[0].from === "user",
    "GET /api/thread serves the sent message (from: user)");
  await sleep(700); // let the debounced hub rescan seed the new thread file's section count

  // ---- simulated agent reply → live SSE `thread-update` ----
  const reply = spawnSync("node", [SAFE_WRITE_BIN, "--reply", tid, "--message", "pong from pz1 (fixture agent)"], {
    cwd: MAIN, encoding: "utf8",
    env: childEnv({ AGENT_ID: "pz1", LEDGER_BASE: BASE_BRANCH }),
  });
  assert((reply.status ?? 1) === 0, "simulated agent reply committed via safe-write --reply (exit 0)",
    ((reply.stderr || "") + (reply.stdout || "")).trim());
  const update = await sseWait(
    (ev) => ev.type === "thread-update" && ev.data && ev.data.thread_id === tid && ev.data.from === "pz1",
    60000, `thread-update for ${tid} from pz1`,
  ).catch((e) => fail("the agent reply never arrived as a `thread-update` SSE event", e.message));
  assert(!!update && /pong from pz1/.test(update.data.message || ""),
    "the reply arrived LIVE as a `thread-update` SSE event with the message body");

  // ---- backlog list ----
  const backlog = await GET(`/api/backlog?run=${encodeURIComponent(fix.key)}`);
  assert(backlog.status === 200 && Array.isArray(backlog.json) && backlog.json.length === 2,
    "GET /api/backlog lists the fixture tickets", backlog.json);
  assert(backlog.json[0].file === "20260315-1430-newer-ticket.md" && backlog.json[1].file === "20260101-0900-older-ticket.md",
    "backlog is sorted newest-first by the filename timestamp prefix", backlog.json.map((t) => t.file));
  assert(backlog.json[0].frontmatter && backlog.json[0].frontmatter.title === "Newer fixture ticket"
    && backlog.json[0].frontmatter.priority === "high",
    "ticket frontmatter passes through as-is (title/priority verbatim)", backlog.json[0].frontmatter);

  // ---- rg4: the BACKLOG TAB (§8.3 render half, decision 1403) ----
  // The tab is client-rendered, so curl alone cannot see it. Two levels are asserted instead:
  // (a) the shell/asset level over HTTP, and (b) the module's PURE exported renderers, imported
  // straight into this process and fed the REAL /api/backlog payload above — no DOM emulation.
  const shell = await GET("/");
  assert(shell.status === 200 && /id="tab-backlog"[^>]*data-tab="backlog"/.test(shell.text) && /id="mount-backlog"/.test(shell.text)
    && ["dashboard", "chat", "config", "confer", "comments"].every((t) => shell.text.includes(`id="tab-${t}"`) && shell.text.includes(`id="mount-${t}"`)),
    "the shell ships the Backlog tab + mount, with all five pre-existing tabs unchanged");
  const conferJs = await GET("/confer.js");
  assert(conferJs.status === 200 && conferJs.text.includes("state.mainRole")
    && /entry\.participants\[0\]/.test(conferJs.text)
    && !conferJs.text.includes("the main model (Claude) discusses a plan"),
    "the Confer tab derives the main model from participant zero (Claude may be the foreign reviewer)");

  // ---- the BEHAVIOURAL confer-host gate (decision 1705 / peer decision 1804) ---------------------
  // The assertion above is about SOURCE TEXT — green about a substring, silent about behaviour, the
  // §4.5 shape. This is the behaviour: a real confer opened `--participants codex,claude` through
  // confer.mjs, served by the real /api/confer/list, fed to confer.js's OWN speaker classification.
  // The fixture recipe is plan-confer-adapter's, followed as given: participant ZERO is the opener,
  // so CODEX must take the main/protagonist bubble (MAIN_ACCENT) and CLAUDE must be a foreign-accent
  // reviewer whose join marker reads "→ review".
  //
  // bin/panel/confer.js belongs to confer-adapter and is not edited here (decision 1705), so its
  // decision functions are SLICED out of the file the server actually serves — roleName…accentFor,
  // one contiguous, DOM-free region — and evaluated in bare Node, the same trick the dashboard's
  // PURE-CORE assertions use. Failing the slice is reported as a moved anchor, never as a red rule.
  const cutFrom = conferJs.text.indexOf("function roleName(from)");
  const cutTo = conferJs.text.indexOf("function paintAccent(");
  if (cutFrom < 0 || cutTo <= cutFrom) {
    fail("could not slice confer.js's speaker classification (roleName → accentFor) — its anchors moved",
      { roleName: cutFrom, paintAccent: cutTo });
  }
  let cc = null;
  try {
    cc = new Function(conferJs.text.slice(cutFrom, cutTo)
      + "; return { roleName, isMain, isJudge, accentFor, MAIN_ACCENT };")();
  } catch (e) { fail("confer.js's speaker classification does not evaluate in bare Node", e.message); }
  const conferList = await GET("/api/confer/list");
  const entries = (conferList.json || []).filter((e) => e.confer_id === CONFER_ID);
  // One row per confer even though TWO rows of this repo now share the one beat tier the transcripts
  // live in (decision 1700's fan-out) — the confer list folds on the tier, not on the run.
  assert(conferList.status === 200 && entries.length === 1
    && entries[0].participants.join(",") === "codex,claude"
    && entries[0].last_turn && entries[0].last_turn.from === "claude",
    "/api/confer/list serves the confer ONCE, participants in frontmatter order (codex first)",
    conferList.json);
  // Exactly what confer.js's selectConfer() does with that entry, then its own accent/role rules.
  const mainRole = entries[0].participants[0] || null;
  const st = { mainRole, accents: {}, accentIdx: 0 };
  const codexPair = cc.accentFor(st, "codex");
  const claudePair = cc.accentFor(st, "claude");
  assert(mainRole === "codex"
    && cc.isMain("codex", mainRole) === true && codexPair === cc.MAIN_ACCENT
    && cc.isMain("claude", mainRole) === false && claudePair !== cc.MAIN_ACCENT,
    "a confer opened --participants codex,claude renders CODEX as the main participant and CLAUDE as a foreign-accent reviewer (its join marker therefore reads '→ review')",
    { mainRole, codex: codexPair, claude: claudePair });
  // The graceful fallback the host-neutral change deliberately kept: an OLD list entry with no
  // participants still reads claude as the host. Asserting it pins the fallback as a fallback —
  // without this, hard-coding claude again would look like a passing rule rather than a regression.
  assert(cc.isMain("claude", null) === true && cc.isMain("codex", null) === false,
    "with no participants exposed (an old API entry) the legacy claude/main/anthropic aliases still apply");
  const backlogJs = await GET("/backlog.js");
  const appJs = await GET("/app.js");
  assert(backlogJs.status === 200 && backlogJs.text.includes('panel.mount("backlog"')
    && appJs.status === 200 && /TAB_NAMES = \[[^\]]*"backlog"/.test(appJs.text) && appJs.text.includes('"/backlog.js"'),
    "/backlog.js is served and app.js registers it (TAB_NAMES + the feature-module loader)");
  // The pure half: import the served module by value (data: URL — no temp file, no DOM shim).
  const bkSrc = fs.readFileSync(path.join(SELF_DIR, "panel", "backlog.js"), "utf8");
  const bk = await import("data:text/javascript;base64," + Buffer.from(bkSrc).toString("base64"));
  const bkHTML = bk.ticketsHTML(backlog.json, { order: "newest" });
  const bkIds = [...bkHTML.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1]);
  assert(bkIds.join(",") === "20260315-1430-newer-ticket,20260101-0900-older-ticket"
    && bkHTML.includes('<span class="bk-chip bk-status" data-v="open"')
    && bkHTML.includes('<span class="bk-chip bk-type" data-v="task"')
    && bkHTML.includes('<span class="bk-chip bk-priority" data-v="high"')
    && bkHTML.includes("Newer fixture ticket")
    && bkHTML.includes('<time class="bk-when">2026-03-15 14:30</time>'),
    "the backlog tab renders the tickets newest-first with id/title/status/type/priority", bkIds);
  // Forward-compat: a key Area F adds to the contract later must render verbatim, never be dropped.
  const bkFuture = bk.ticketsHTML([{ file: "20260401-0000-future.md", ticket_id: "20260401-0000-future",
    frontmatter: { title: "Future", status: "open", severity: "sev2" }, body_preview: "" }], {});
  assert(/bk-x"><span class="bk-k">severity<\/span><span class="bk-v">sev2/.test(bkFuture),
    "an unknown frontmatter key passes through verbatim (the ticket contract can evolve)");
  // The empty state: the ghost run has a .safe/ but NO backlog dir — 200 [] is not an error.
  const bkEmpty = await GET(`/api/backlog?run=${encodeURIComponent(ghost.key)}`);
  const bkEmptyHTML = bk.ticketsHTML(bkEmpty.json, {});
  assert(bkEmpty.status === 200 && Array.isArray(bkEmpty.json) && bkEmpty.json.length === 0
    && /data-kind="empty"/.test(bkEmptyHTML) && !/bk-ticket/.test(bkEmptyHTML),
    "a missing backlog dir answers 200 [] and renders the clean empty state");

  // ---- the safe-named route alias ----
  const safeRun = await GET(`/api/safe/run?key=${encodeURIComponent(fix.key)}`);
  const ledgerRun = await GET(`/api/ledger/run?key=${encodeURIComponent(fix.key)}`);
  assert(safeRun.status === 200 && ledgerRun.status === 200 && safeRun.text === ledgerRun.text,
    "GET /api/safe/run (canonical) serves exactly what the legacy /api/ledger/run alias serves");
  assert(safeRun.json && Array.isArray(safeRun.json.rows) && safeRun.json.rows.some((r) => r.id === "pz1"),
    "the run detail carries the fixture peasant's row");

  // ---- decision 1703 — the run-detail fallback is LOUD, and only when it actually fired ----------
  // `safeForRun` substitutes rowsFromAgentFiles — a different, thinner derivation — whenever
  // safe-table cannot start, does not parse, or reports nothing, and the payload used to look
  // identical either way. The healthy run must report degraded:false and rows_source:"safe-table";
  // the stubfix record (run.json, no agents/) must report degraded:true with the reason named. A
  // marker that is always true, always false, or missing fails one of the two — which is exactly the
  // property §4.5 demands of a fallback: it has to be able to go red.
  assert(safeRun.json.degraded === false && safeRun.json.rows_source === "safe-table" && safeRun.json.warning === null,
    "the healthy run's detail rows came from safe-table and the payload says it did NOT degrade",
    { degraded: safeRun.json.degraded, rows_source: safeRun.json.rows_source, warning: safeRun.json.warning });
  assert(!!stub, "the no-agents record is discovered as its own run (stubfix)", runs.json.map((r) => r.repo));
  const stubRun = await GET(`/api/safe/run?key=${encodeURIComponent(stub.key)}`);
  assert(stubRun.status === 200 && stubRun.json.degraded === true && stubRun.json.rows_source === "agent-files"
    && typeof stubRun.json.warning === "string" && /^DEGRADED run detail — .+/.test(stubRun.json.warning),
    "a run whose rows came from the agents/*.json FALLBACK says so in its payload, with the reason",
    { degraded: stubRun.json && stubRun.json.degraded, rows_source: stubRun.json && stubRun.json.rows_source, warning: stubRun.json && stubRun.json.warning });

  // ---- Layer-2 DEGRADED send (no coordination worktree) ----
  const direct = await POST("/api/messages/send", { repo: ghost.key, to: "zz1", topic: "e2e-direct", message: "direct-mode ping" });
  assert(direct.status === 200 && direct.json && direct.json.ok === true && direct.json.mode === "direct"
    && direct.json.degraded === true && typeof direct.json.warning === "string" && /DEGRADED/.test(direct.json.warning),
    "a run with NO coordination worktree falls back to the direct write with a LOUD degraded signal", direct.json);
  const ghostThread = path.join(GHOST, ".safe", "threads", `${direct.json.tid}.md`);
  assert(fs.existsSync(ghostThread), "the degraded-mode thread file is durable on disk");
  const ghostInbox = path.join(TMP_ROOT, "safe", "ghostfix", `inbox-zz1.md`);
  assert(fs.existsSync(ghostInbox) && /\(hash: [0-9a-f]{8}\)/.test(fs.readFileSync(ghostInbox, "utf8")),
    "the degraded-mode send still delivers the fast-lane inbox line");

  // ---- rg2 §8.2/§2 — the dashboard's fill + ghost DECISION layer ----------------------------
  // dashboard.js exposes its whole decision layer as a delimited, side-effect-free PURE-CORE
  // region (no DOM, no fetch, no STR, no module state), so it is assertable straight from Node:
  // fetch the file the server actually serves, slice between the markers, evaluate. NOTE the
  // static route is /dashboard.js — serveStatic flattens panel/ (it is NOT /panel/dashboard.js).
  const dashSrc = await GET("/dashboard.js");
  assert(dashSrc.status === 200 && />>> PURE-CORE BEGIN/.test(dashSrc.text),
    "dashboard.js is served and exposes a delimited PURE-CORE region");
  const coreSrc = (dashSrc.text.match(/\/\/ >>> PURE-CORE BEGIN[\s\S]*?\n([\s\S]*?)\n\s*\/\/ <<< PURE-CORE END/) || [])[1];
  let core = null;
  try {
    core = new Function(coreSrc + "; return {ctxSev, metricsOf, fillIsUnknown, contextFillOf," +
      " resumeIsFresh, recommendFor, fillAlertModel, latestFill, splitInherited, liveCount," +
      " normalizeSeries, sectionFillRollup};")();
  } catch (e) { fail("the PURE-CORE region evaluates in bare Node (no DOM)", e.message); }
  assert(!!core && typeof core.recommendFor === "function",
    "the PURE-CORE region evaluates in bare Node and exports the fill/ghost rules");

  // decision 1404 — an ESTIMATED zero is UNKNOWN, never a confident 0%. A real 0 is honoured.
  assert(core.contextFillOf({ metrics: { context_fill: 0, estimated: true } }) === null
    && core.contextFillOf({ metrics: { context_fill: 0 } }) === 0
    && core.contextFillOf({ metrics: { context_fill: 84 } }) === 0.84,
    "1404: an estimated zero reads UNKNOWN (null), a real zero and a 0..100 percentage still read");

  // decision 1401-A — /t-scr is the default; /clear only on positive evidence; >=95% always /t-scr.
  assert(core.recommendFor(0.96, true) === "scr" && core.recommendFor(0.84, true) === "clear"
    && core.recommendFor(0.84, false) === "scr" && core.recommendFor(0.5, true) === null,
    "1401: >=95% always recommends /t-scr; 75-95% upgrades to /clear only with a fresh resume record");

  // decision 1401-A — "material beat": a bare heartbeat must not invalidate a save just written.
  const mkDetail = (updated, beats_) => ({ agent_json: { resume: { next_step: "go", updated } }, beats: beats_ });
  assert(core.resumeIsFresh(mkDetail("2026-01-01T10:00:00Z", [{ ts: "2026-01-01T10:05:00Z" }])) === true,
    "1401: a heartbeat-only beat after the save does NOT make the resume record stale");
  assert(core.resumeIsFresh(mkDetail("2026-01-01T10:00:00Z", [{ ts: "2026-01-01T10:05:00Z", step: "more work" }])) === false,
    "1401: a MATERIAL beat after the save does make it stale");
  assert(core.resumeIsFresh({ agent_json: { resume: { next_step: "", updated: "2026-01-01T10:00:00Z" } }, beats: [] }) === false
    && core.resumeIsFresh(null) === false,
    "1401: an empty/absent resume record is never 'fresh' (unknown falls back to the safe /t-scr)");

  // the run-level alert model: >=75% only, highest first, crit when any agent crossed 95%.
  const model = core.fillAlertModel([
    { id: "a", metrics: { context_fill: 0.80 } },
    { id: "b", metrics: { context_fill: 0.97 } },
    { id: "c", metrics: { context_fill: 0.10 } },
    { id: "d", metrics: { context_fill: 0, estimated: true } },
  ], () => false);
  assert(model && model.sev === "crit" && model.agents.map((x) => x.id).join(",") === "b,a",
    "the run-level alert names only agents >=75%, highest fill first, and reads CRIT past 95%", model);

  // the ORCHESTRATOR's fill: newest REAL point of <id>.metrics.jsonl, skipping estimated zeros.
  const orch = await GET(`/api/agent/beats?repo=${encodeURIComponent(fix.key)}&id=threadmill&limit=80`);
  assert(orch.status === 200 && Array.isArray(orch.json.series) && orch.json.series.length === 2,
    "GET /api/agent/beats?id=threadmill serves the ORCHESTRATOR's metrics series", orch.json);
  // THE ROW SHAPE, END TO END (backlog 20260812-0200). The no-signal report's line — written by the
  // real panel-metrics, served verbatim by the route — must still SAY it is an estimate: everything
  // decision 1404 does downstream hangs on that one flag, and the writer used to drop it.
  const orchRows = orch.json.series;
  assert(orchRows[1].context_fill === 0 && orchRows[1].estimated === true && !("estimated" in orchRows[0]),
    "a production series row keeps `estimated: true` end to end (writer → route); a real --fill row carries none",
    orchRows);
  assert(core.latestFill(orchRows) === 0.61,
    "the orchestrator meter reads 0.61 — the last REAL point, not the trailing estimated zero",
    core.latestFill(orchRows));

  // ---- THE ORCHESTRATOR METER, DRIVEN AGAINST THE LIVE SERVER -------------------------------------
  // dashboard.js probes the orchestrator's own metrics series under ONE id, `threadmill` (ORCH_ID).
  // It used to fall back to the pre-rename spelling; tz3 removed that once the machine's last legacy
  // series was migrated onto the canonical file, so what is left to pin is the meter itself:
  // ensureOrchFill is outside the PURE-CORE (it fetches), so it is SLICED out of the served file with
  // the three constants it reads and run in bare Node, its panel.fetchJSON pointed at THIS server.
  // Two runs: threadfix, whose canonical series must answer, and stopfix, which has no orchestrator
  // series at all and must settle as honest "no data" instead of borrowing a reading.
  const orchFrom = dashSrc.text.indexOf("function orchEntry(runKey)");
  const orchTo = dashSrc.text.indexOf("function resumeFreshFor(");
  const orchConsts = ["ORCH_ID", "ORCH_TTL_MS", "SERIES_LIMIT"].map((n) => (dashSrc.text.match(new RegExp(`var ${n} = [^;]*;`)) || [])[0]);
  if (orchFrom < 0 || orchTo <= orchFrom || orchConsts.some((c) => !c)) {
    fail("could not slice dashboard.js's orchestrator probe (orchEntry → ensureOrchFill, ORCH_ID/ORCH_TTL_MS/SERIES_LIMIT) — its anchors moved",
      { orchEntry: orchFrom, resumeFreshFor: orchTo, consts: orchConsts });
  }
  const landed = [];
  let orchProbe = null;
  try {
    orchProbe = new Function("panel", "patchOrchMeter", "window", coreSrc + ";\n" + orchConsts.join("\n")
      + "\nvar orchCache = Object.create(null);\n" + dashSrc.text.slice(orchFrom, orchTo)
      + "; return { ensureOrchFill, orchEntry, ORCH_ID };")(
      { fetchJSON: (p) => GET(p).then((r) => (r.status === 200 ? r.json : Promise.reject(new Error(`HTTP ${r.status} for ${p}`)))) },
      (runKey) => landed.push(String(runKey)),
      { console });
  } catch (e) { fail("dashboard.js's orchestrator probe does not evaluate in bare Node", e.message); }
  const orchOf = async (runKey) => {
    orchProbe.ensureOrchFill(runKey);
    for (let i = 0; i < 150 && !landed.includes(String(runKey)); i++) await sleep(20);
    return orchProbe.orchEntry(runKey);
  };
  assert(orchProbe.ORCH_ID === "threadmill",
    "the orchestrator meter asks exactly one id, the canonical one", orchProbe.ORCH_ID);
  const canonOrch = await orchOf(fix.key);
  assert(!!canonOrch && canonOrch.id === "threadmill" && canonOrch.fill === 0.61,
    "a run with a canonical orchestrator series is answered by `threadmill`", canonOrch);
  const noOrch = await orchOf(stop.key);
  assert(!!noOrch && noOrch.ok && noOrch.fill === null && noOrch.id === null,
    "a run with NO orchestrator series settles as honest `no data` — null fill, no id, not a borrowed reading", noOrch);

  // ---- THE CHAT TAB'S VIEWED-STATE KEY, AND ITS ONE-TIME MIGRATION (tz2) -------------------------
  // chat.js remembers, per (run, target), when the operator last VIEWED that conversation — in
  // localStorage, so the read state survives a reload (the dot that state is FOR is still seeded
  // only by live SSE updates — see chat.js's note above `hasNew`). The rebrand renamed that key
  // `traktor-chat-viewed` -> `threadmill-chat-viewed`, and a BARE rename is silently destructive:
  // every operator's read state resets and every conversation lights up unread, with nothing in any
  // log to say why. So the rename ships with migrateViewed(), and this block is what keeps it
  // honest — a rename that quietly drops the migration would otherwise pass every other assertion
  // here. Sliced out of the SERVED file (markers CHAT-VIEWED-LS) with the one helper it calls, and
  // run in bare Node against a fake Storage, because the migration is pure logic over localStorage.
  const chatSrc = await GET("/chat.js");
  assert(chatSrc.status === 200 && chatSrc.text.includes(">>> CHAT-VIEWED-LS BEGIN"),
    "GET /chat.js serves the chat tab, carrying the CHAT-VIEWED-LS region the migration lives in",
    { status: chatSrc.status });
  const lsSrc = (chatSrc.text.match(/\/\/ >>> CHAT-VIEWED-LS BEGIN[\s\S]*?\n([\s\S]*?)\n\s*\/\/ <<< CHAT-VIEWED-LS END/) || [])[1];
  const tgKeySrc = (chatSrc.text.match(/function tgKey\(runKey, to\) \{[^}]*\}/) || [])[0];
  if (!lsSrc || !tgKeySrc) fail("could not slice chat.js's CHAT-VIEWED-LS region (or its tgKey helper) — the markers moved",
    { region: !!lsSrc, tgKey: !!tgKeySrc });
  // A Storage double: same surface chat.js uses, plus a `throws` switch for the private-mode path.
  // The three members are ARROW PROPERTIES, deliberately, not object-literal shorthand methods:
  // safe-selftest's S92b audit reads `getItem(k) {` as a CALL to an unbound helper (its binder has
  // no rule for shorthand methods), so the shorthand form turns this double into a false offender.
  const fakeStorage = () => {
    const map = new Map();
    const box = { map, throws: false };
    box.getItem = (k) => { if (box.throws) throw new Error("SecurityError"); return map.has(k) ? map.get(k) : null; };
    box.setItem = (k, v) => { if (box.throws) throw new Error("QuotaExceededError"); map.set(k, String(v)); };
    box.removeItem = (k) => { if (box.throws) throw new Error("SecurityError"); map.delete(k); };
    return box;
  };
  const viewedMod = (storage) => {
    try {
      return new Function("window", tgKeySrc + "\n" + lsSrc
        + "; return { LS_KEY, LS_KEY_LEGACY, migrateViewed, loadViewed, markViewed };")({ localStorage: storage });
    } catch (e) { return fail("chat.js's CHAT-VIEWED-LS region does not evaluate in bare Node", (e && e.message) || String(e)); }
  };
  // THE FIXTURE IS KEYED THE WAY REAL PRE-RENAME STATE WAS KEYED, and that is the whole point of it.
  // Inside the blob every entry is tgKey(runKey, to) = "<runKey>\x1f<to>", and before tz2 the
  // orchestrator conversation's `to` was the LEGACY id `traktor`: the rename moved the localStorage
  // key and the target id in the SAME commit. A fixture whose composite key already reads
  // \x1fthreadmill could never have been written by the pre-rename code, so it proves the migration
  // against data that never existed and passes however broken the migration is. This block used to
  // be exactly that, which is how the entry-key defect shipped with a green suite over it.
  const TS_ORCH = "2026-09-01T10:00:00.000Z";     // the orchestrator conversation — the renamed target
  const TS_PEASANT = "2026-09-01T11:00:00.000Z";  // a Peasant id — the rename does not touch it
  const TS_BCAST = "2026-09-01T12:00:00.000Z";    // "broadcast" — the rename does not touch it either
  const TS_ODD = "2026-09-01T13:00:00.000Z";      // no \x1f separator at all — an unparseable key
  // The entries the rename must NOT touch are written ONCE and spread into both blobs: the only
  // hand-written difference between before and after is the one key that is supposed to differ,
  // which is the whole claim the fixture makes. (Two copy-pasted literals would let a later edit
  // change one and not the other, and the assertion would go quietly slack — the failure mode this
  // very block exists to close.)
  const UNTOUCHED = { "runA\u001ftz4": TS_PEASANT, "runA\u001fbroadcast": TS_BCAST, "runA": TS_ODD };
  const LEGACY_VALUE = JSON.stringify({ "runA\u001ftraktor": TS_ORCH, ...UNTOUCHED });
  const MIGRATED_VALUE = JSON.stringify({ "runA\u001fthreadmill": TS_ORCH, ...UNTOUCHED });
  // Compare blobs by CONTENT, not by byte order — the migration is not promised to preserve key
  // order. Sort on the KEY explicitly; a bare .sort() would compare "<key>,<value>" strings and be
  // right here only by accident of these fixtures carrying no commas.
  const sameBlob = (a, b) => {
    const entries = (raw) => Object.entries(JSON.parse(raw)).sort((x, y) => (x[0] < y[0] ? -1 : 1));
    return JSON.stringify(entries(a)) === JSON.stringify(entries(b));
  };

  // 1. THE CASE THAT MATTERS: only the legacy key exists. Its value is ADOPTED, not discarded, and
  //    the operator's already-read state comes back intact under the canonical key — every ENTRY of
  //    it, re-keyed to the target the panel will actually look up.
  let lsStore = fakeStorage();
  lsStore.map.set("traktor-chat-viewed", LEGACY_VALUE);
  let viewed = viewedMod(lsStore);
  assert(viewed.LS_KEY === "threadmill-chat-viewed" && viewed.LS_KEY_LEGACY === "traktor-chat-viewed",
    "chat.js reads the canonical `threadmill-chat-viewed` key and knows the legacy one by name",
    { key: viewed.LS_KEY, legacy: viewed.LS_KEY_LEGACY });
  const adopted = viewed.loadViewed();
  assert(adopted["runA\u001fthreadmill"] === TS_ORCH && !("runA\u001ftraktor" in adopted),
    "the operator's READ orchestrator conversation is still read after the upgrade — its entry is re-keyed "
    + "to the canonical target the panel looks up, and the legacy-target entry nothing would ever read is gone",
    adopted);
  assert(adopted["runA\u001ftz4"] === TS_PEASANT && adopted["runA\u001fbroadcast"] === TS_BCAST,
    "entries whose target the rename never touched (a Peasant id, `broadcast`) cross unchanged",
    adopted);
  assert(adopted["runA"] === TS_ODD && Object.keys(adopted).length === 4,
    "a key the migration cannot parse (no \\x1f separator) is CARRIED UNCHANGED, never silently dropped — "
    + "the migration loses no entry and invents none",
    adopted);
  assert(sameBlob(lsStore.map.get("threadmill-chat-viewed"), MIGRATED_VALUE) && !lsStore.map.has("traktor-chat-viewed"),
    "…and the migrated value has MOVED: it lives under the canonical key, and the legacy key is gone",
    { canonical: lsStore.map.get("threadmill-chat-viewed"), legacy_present: lsStore.map.has("traktor-chat-viewed") });

  // 1b. The canonical-key rule, one level down: within ONE blob a renamed entry must not clobber an
  //     entry already keyed with the canonical target (a Peasant literally id'd `threadmill` is the
  //     only way to get there, but overwriting it would be a silent loss). The loser is carried
  //     under its old key — unread at worst, never destroyed.
  const collideStore = fakeStorage();
  collideStore.map.set("traktor-chat-viewed", JSON.stringify({
    "runA\u001fthreadmill": TS_PEASANT, "runA\u001ftraktor": TS_ORCH,
  }));
  const collided = viewedMod(collideStore).loadViewed();
  assert(collided["runA\u001fthreadmill"] === TS_PEASANT && collided["runA\u001ftraktor"] === TS_ORCH,
    "a renamed entry never overwrites one already keyed with the canonical target — the collision is carried, not lost",
    collided);

  // 1c. A legacy value that is not JSON at all (a truncated write, a hand-edited key, another tab's
  //     junk) is MOVED verbatim rather than parsed, re-keyed or discarded: loadViewed()'s own parse
  //     guard already degrades it to {}, and deleting it would be the one outcome the migration is
  //     supposed to prevent.
  const junkStore = fakeStorage();
  junkStore.map.set("traktor-chat-viewed", "{not json at all");
  const junkViewed = viewedMod(junkStore);
  assert(JSON.stringify(junkViewed.loadViewed()) === "{}"
    && junkStore.map.get("threadmill-chat-viewed") === "{not json at all"
    && !junkStore.map.has("traktor-chat-viewed"),
    "an unparseable legacy VALUE still moves to the canonical key verbatim, and reads as {} instead of throwing",
    { canonical: junkStore.map.get("threadmill-chat-viewed") });

  // 1d. THE OPERATOR WHO IS ALREADY HALF-MIGRATED — the likeliest real population, and the one the
  //     blob-move path can never reach. The intermediate build (the rename shipped, the entry re-key
  //     not yet) MOVED the blob under the canonical key and DROPPED the legacy key, leaving entries
  //     still filed under the legacy target. For that operator there is no legacy key left to adopt,
  //     so migrateViewed() returns at its canonical-wins guard and the entries stay stranded for
  //     good. Re-keying has to run over the canonical value too, not only over an adopted one.
  const halfStore = fakeStorage();
  halfStore.map.set("threadmill-chat-viewed", JSON.stringify({
    "runAtraktor": TS_ORCH, ...UNTOUCHED,
  }));
  const halfViewed = viewedMod(halfStore).loadViewed();
  assert(halfViewed["runAthreadmill"] === TS_ORCH && !("runAtraktor" in halfViewed)
    && halfViewed["runAtz4"] === TS_PEASANT && halfViewed["runA"] === TS_ODD,
    "an operator stranded by the intermediate build is repaired too — entries already under the "
    + "canonical KEY but still on the legacy TARGET are re-keyed, with no legacy key left to adopt",
    halfViewed);
  // …and that repair is itself one-way: a second pass finds nothing left to move and rewrites nothing.
  const halfAgain = halfStore.map.get("threadmill-chat-viewed");
  viewedMod(halfStore).loadViewed();
  assert(halfStore.map.get("threadmill-chat-viewed") === halfAgain,
    "repairing the canonical blob is idempotent — a second pass over an already-repaired blob writes nothing",
    { value: halfStore.map.get("threadmill-chat-viewed") });

  // 1e. A value that IS valid JSON but is not an object map (an array, a bare number) is carried by
  //     the migration on purpose — but it must never reach a CALLER as itself. markViewed() would
  //     set a composite key on it and JSON.stringify would silently drop that key again, so the
  //     operator's read state could never be written back. loadViewed() hands out a map or nothing.
  const arrStore = fakeStorage();
  arrStore.map.set("traktor-chat-viewed", "[1,2]");
  const arrViewed = viewedMod(arrStore);
  const arrLoaded = arrViewed.loadViewed();
  assert(!Array.isArray(arrLoaded) && JSON.stringify(arrLoaded) === "{}",
    "a JSON value that is not an object map reads back as {} — never as the array itself",
    arrLoaded);
  arrViewed.markViewed("runA", "threadmill");
  assert(JSON.parse(arrStore.map.get("threadmill-chat-viewed"))["runAthreadmill"],
    "…and a viewed-state write after one lands and persists, instead of vanishing into a stringified array",
    { stored: arrStore.map.get("threadmill-chat-viewed") });

  // 2. It is a migration, not a permanent two-key read: run twice, the second call moves nothing.
  //    The second call is made ONCE and held: an assert's detail argument is evaluated eagerly, so
  //    calling migrateViewed() again inside it would both report a THIRD call's answer and mutate
  //    the very state this case is pinning — a diagnostic that lies precisely when it is needed.
  const secondCall = viewed.migrateViewed();
  assert(secondCall === false && sameBlob(lsStore.map.get("threadmill-chat-viewed"), MIGRATED_VALUE),
    "the migration is idempotent — a second call adopts nothing and leaves the migrated value alone",
    { second_call_adopted: secondCall, value: lsStore.map.get("threadmill-chat-viewed") });

  // 3. The canonical key WINS. Staler legacy state must never clobber a value already written under
  //    the new key (the operator has used the renamed panel since; that read state is the fresh one).
  lsStore = fakeStorage();
  const FRESH = JSON.stringify({ "runA\u001fthreadmill": "2026-09-12T09:00:00.000Z" });
  lsStore.map.set("threadmill-chat-viewed", FRESH);
  lsStore.map.set("traktor-chat-viewed", LEGACY_VALUE);
  viewed = viewedMod(lsStore);
  assert(JSON.stringify(viewed.loadViewed()) === FRESH && !lsStore.map.has("traktor-chat-viewed"),
    "with BOTH keys present the canonical value wins untouched, and the legacy key is still dropped",
    { value: lsStore.map.get("threadmill-chat-viewed"), legacy_present: lsStore.map.has("traktor-chat-viewed") });

  // 4. A fresh operator (neither key) gets {} and no key is invented; and markViewed writes ONLY the
  //    canonical key, so nothing re-creates the old name after the migration has run.
  lsStore = fakeStorage();
  viewed = viewedMod(lsStore);
  assert(JSON.stringify(viewed.loadViewed()) === "{}" && lsStore.map.size === 0,
    "a fresh operator with neither key reads {} and no key is written by the read itself", [...lsStore.map.keys()]);
  viewed.markViewed("runB", "threadmill");
  assert(lsStore.map.size === 1 && !!lsStore.map.get("threadmill-chat-viewed")
    && JSON.parse(lsStore.map.get("threadmill-chat-viewed"))["runB\u001fthreadmill"],
    "markViewed persists under the canonical key ONLY — the legacy name is never written again",
    [...lsStore.map.keys()]);

  // 5. Private mode / blocked storage: every path swallows the throw. An unread dot that won't
  //    persist is harmless; a chat tab that throws on render is not.
  lsStore = fakeStorage(); lsStore.throws = true;
  viewed = viewedMod(lsStore);
  let lsThrew = false;
  try { viewed.migrateViewed(); viewed.loadViewed(); viewed.markViewed("runC", "threadmill"); } catch { lsThrew = true; }
  assert(!lsThrew && JSON.stringify(viewed.loadViewed()) === "{}",
    "a localStorage that throws (private mode / blocked) degrades to empty viewed-state instead of breaking the tab");

  // THE REVIEW'S CASE: an agent at 96% that gets ONE `--report` without `--fill`. Its newest point is
  // an estimated zero, and it must still read 96% — one confident 0% and its CRIT alert disappears.
  assert(!!stop && stop.inherited === false && stop.state === "dead" && stop.counts.dead === 1,
    "the stopped fixture run is discovered OWNED and reads state dead (its Peasant has no beat)",
    stop && { state: stop.state, counts: stop.counts, inherited: stop.inherited });
  const sxRes = await GET(`/api/agent/beats?repo=${encodeURIComponent(stop.key)}&id=sx1&limit=80`);
  const sxSeries = sxRes.json && Array.isArray(sxRes.json.series) ? sxRes.json.series : [];
  const sxModel = core.fillAlertModel([{ id: "sx1" }], () => null, () => core.latestFill(sxSeries));
  assert(sxSeries.length === 2 && sxModel && sxModel.sev === "crit" && sxModel.agents.length === 1
    && sxModel.agents[0].fill === 0.96 && sxModel.agents[0].rec === "scr",
    "a 96% agent whose newest point is an estimated zero still reads 96% and keeps its CRIT alert (/t-scr)",
    { series: sxSeries, model: sxModel });
  // …and its sparkline plots the same truth: the estimated zero is dropped, never drawn as 0%.
  const sxPts = core.normalizeSeries(sxSeries);
  assert(sxPts.length === 1 && sxPts[0].fill === 0.96,
    "the sparkline drops the estimated zero: one plotted point, at 96% — no 0% 'now' dot, no fake compact",
    sxPts);

  // ---- THE ALERT HAS TO BE ABLE TO REACH THE OPERATOR (backlog 20260812-0200, the fill chain) ----
  // The run-level alert rides a run HEADER so it survives that run being collapsed. Two gaps meant
  // the review's own case — sx1, at 96%, in a STOPPED run — raised nothing anywhere on screen:
  //
  //   (a) it could not render for a run whose detail was never fetched. `runAlertModel` read
  //       `runDetailCache` and gave up when cold, on the stated principle that it "never fetches a
  //       run's rows on its own". So only a run somebody had already expanded could alert — and
  //       ACTIVE runs are the only ones expanded by default.
  //   (b) a run in a COLLAPSED SECTION has no header on screen at all, and Completed + Dead start
  //       collapsed. Both gaps hit the same run at once, which is why nothing showed.
  //
  // (a) is fixed by the alert kicking its own first-sight detail fetch (bounded: one request per
  // discovered run per session — the lazy model's per-run cost paid once rather than never), and (b)
  // by a SECTION-level rollup on the closed section's head. The rollup is a pure function, so the
  // decision half is asserted for real below; the wiring half is asserted against the served source,
  // because it lives in the DOM layer this suite deliberately does not emulate.
  const stopModel = core.fillAlertModel([{ id: "sx1" }], () => null, () => core.latestFill(sxSeries));
  const warmModel = core.fillAlertModel([{ id: "w1", metrics: { context_fill: 0.80 } }], () => true);
  assert(core.sectionFillRollup([]) === null && core.sectionFillRollup([null, null]) === null
    && core.sectionFillRollup(null) === null,
    "the section rollup is null when no run in the section has an alert — no chip, no noise");
  const rollup = core.sectionFillRollup([warmModel, null, stopModel]);
  assert(rollup && rollup.sev === "crit" && rollup.runs === 2 && rollup.agents === 2
    && rollup.top.id === "sx1" && rollup.top.fill === 0.96,
    "a collapsed section rolls up to CRIT, counting the runs and agents behind it and naming the worst",
    rollup);
  assert(core.sectionFillRollup([warmModel]).sev === "warn",
    "…and stays WARN while nothing in the section crossed 95%");
  // The wiring: the alert fetches its own rows on first sight, the closed section head renders the
  // rollup, and the rollup is in the structure signature (or the chip could never appear at all).
  // Sliced to runAlertModel's OWN body on purpose: `if (!ent) fetchRunDetail(runKey)` also appears in
  // the expanded-run builder, where it has always been correct, so a file-wide match would have been
  // green on the broken code. And the lazy model's old "read the cache, never fetch" promise must be
  // gone from the prose, or the file would document the opposite of what it does.
  const alertFn = (dashSrc.text.match(/function runAlertModel\(runKey\) \{[\s\S]*?\n  \}/) || [])[0] || "";
  assert(/fetchRunDetail\(runKey\)/.test(alertFn) && !/it never fetches a run's rows on its own/.test(dashSrc.text),
    "runAlertModel kicks its own first-sight detail fetch — a never-expanded run can raise the alert",
    alertFn || "(runAlertModel not found in the served source)");
  assert(/\(!open && rollup\) \? el\("span", \{\s*\n?\s*class: "sec-fill-alert"/.test(dashSrc.text)
    && /parts\.push\("SF:"/.test(dashSrc.text),
    "a CLOSED section's head renders the rollup chip, and the rollup is in the structure signature");

  // decision 1402-A — ghosts are split out of the live counts but never dropped.
  // Four owned rows now: threadfix's TWO coordination records (#39) plus stubfix plus stopfix;
  // ghostfix is the one inherited record. The split is by the `inherited` flag, so un-collapsing the
  // records moves the owned count, never the ghost group.
  const split = core.splitInherited(runs.json);
  assert(split.live.length === 4 && split.ghosts.length === 1 && core.liveCount(runs.json) === 4
    && split.ghosts[0].repo === "ghostfix",
    "1402: the inherited record is excluded from the live count and kept in its own ghost group",
    { live: split.live.map((r) => r.run_id || r.repo), ghosts: split.ghosts.map((r) => r.repo) });

  // ---- pn2 §8.2-8 / decisions 1701 + 1703 — TWO ROWS THAT READ AS TWO RUNS ----------------------
  // #39 produces the second row; §8.2-8 is why that is not yet the fix — the two rows agree on
  // project, repo, branch, worktree and origin, so the CARD a human reads is a duplicate of its
  // neighbour. That is not cosmetic: an indistinguishable twin is what makes `archiveOneRun` — which
  // recomputes its target from the repo BASENAME and rmSync's it — an inviting mistake.
  // dashboard.js carries both decision layers in delimited, side-effect-free regions, so both are
  // assertable straight from the served file: PURE-CORE for the rules, RUN-IDENTITY-DOM for the two
  // builders (its only free names are `el` and `STR`, injected below as doubles). No DOM, no jsdom.
  const pn2 = new Function(coreSrc + "; return {runIdentityOf, sameRunFace, identityLabelFor," +
    " recordPathLabel, ownershipDegradedOf, detailDegradedOf};")();
  assert(!!pn2 && typeof pn2.identityLabelFor === "function" && typeof pn2.detailDegradedOf === "function",
    "the PURE-CORE region also exports the run-identity + degraded rules (decisions 1701/1703)");

  // 1701 — each twin is labelled by the field that actually differs, and the two labels differ.
  // `key` is a sha256 prefix that names nothing a human recognises; `run_id` is what the run calls
  // itself in run.json and in every handoff.
  const labA = pn2.identityLabelFor(fix, runs.json);
  const labB = pn2.identityLabelFor(beta, runs.json);
  assert(labA && labB && labA.kind === "run-id" && labB.kind === "run-id"
    && labA.text === RUN_ID_A && labB.text === RUN_ID_B && labA.text !== labB.text,
    "the two coordination records of ONE repo are labelled by their own run_id, and the labels differ",
    { a: labA, b: labB });
  // A twin that has died still gets its label: the pair a human must not confuse is exactly the live
  // run and its identical-looking dead sibling, and those two render in DIFFERENT state sections.
  const deadTwin = { ...beta, state: "dead" };
  assert(!!pn2.identityLabelFor(deadTwin, [fix, deadTwin]) && !!pn2.identityLabelFor(fix, [fix, deadTwin]),
    "a twin in another state section is still labelled (the live/dead pair is the dangerous one)");
  // …and the label is not noise every card must carry: stubfix is the only row wearing its face, so
  // it renders NO chip and looks exactly as it did before this milestone.
  assert(pn2.identityLabelFor(stub, runs.json) === null,
    "a repo with ONE run renders no identity chip at all (no new noise for a case it does not have)",
    { stub_run_id: stub && stub.run_id, faces: runs.json.map((r) => [r.repo, r.branch, r.worktree].join("|")) });

  // The fallback ladder, on the REAL rows: strip run_id and record_path must still tell them apart.
  const noIdA = { ...fix, run_id: null }, noIdB = { ...beta, run_id: null };
  const rpA = pn2.identityLabelFor(noIdA, [noIdA, noIdB]), rpB = pn2.identityLabelFor(noIdB, [noIdA, noIdB]);
  assert(rpA && rpB && rpA.kind === "record-path" && rpB.kind === "record-path"
    && rpA.path === fix.record_path && rpB.path === beta.record_path && rpA.text !== rpB.text,
    "with no run_id the label falls back to record_path, and the two records' paths still differ",
    { a: rpA, b: rpB });
  // Decision 1701 rejected `coordination-worktree-basename` precisely because every real
  // coordination worktree is named `_safe`. Both fixture records prove it — same basename, and the
  // PARENT segment is what carries the difference.
  const baseOf = (p) => String(p).split("/").filter(Boolean).slice(-1)[0];
  assert(baseOf(fix.record_path) === baseOf(beta.record_path)
    && pn2.recordPathLabel("/a/b/threadfix-worktrees/_safe", 2) === "…/threadfix-worktrees/_safe",
    "…and it is the PARENT segment that discriminates: both records' basenames are the same",
    { a: fix.record_path, b: beta.record_path });
  // A beats-only row carries neither field (it has no record at all), so the key prefix is the last
  // resort — never the first.
  const bo1 = { key: "0123456789abcdef", project: "p", repo: "p", branch: null, worktree: null, run_id: null, record_path: null };
  const bo2 = { ...bo1, key: "fedcba9876543210" };
  const boLab = pn2.identityLabelFor(bo1, [bo1, bo2]);
  assert(boLab && boLab.kind === "key" && boLab.text === "0123456789ab",
    "a beats-only row (no record on disk) falls back to its key prefix — the last resort, not the first", boLab);

  // 1703 — the marker goes BOTH ways on the real payloads: quiet on the healthy run, loud on the
  // record whose rows came from the agents/*.json fallback. A marker that is always on, or always
  // missing, fails one of these two.
  assert(pn2.detailDegradedOf(safeRun.json) === null,
    "the healthy run's detail renders NO degraded note (the marker can go quiet)");
  const dm = pn2.detailDegradedOf(stubRun.json);
  assert(dm && dm.scope === "detail" && dm.rows_source === "agent-files"
    && /^DEGRADED run detail — /.test(String(dm.warning)),
    "the fallback-fed run's detail renders a degraded note naming rows_source and the server's reason", dm);
  assert(pn2.ownershipDegradedOf(fix) === null && pn2.ownershipDegradedOf(ghost) === null,
    "neither fixture row claims a degraded OWNERSHIP verdict — the shared classifier answered both");
  assert(!!pn2.ownershipDegradedOf({ ownership: { degraded: true, warning: "DEGRADED ownership verdict — classify() threw" } }),
    "…and when the classifier DOES fall back to the panel's mirror, that row carries the badge");

  // The DOM half, WITHOUT a DOM: the two builders sliced out of the file the server actually serves
  // and evaluated with `el`/`STR` injected. This is what stops the rules above from being green over
  // a card that never renders them.
  const domSrc = (dashSrc.text.match(/\/\/ >>> RUN-IDENTITY-DOM BEGIN[\s\S]*?\n([\s\S]*?)\n\s*\/\/ <<< RUN-IDENTITY-DOM END/) || [])[1];
  if (!domSrc) fail("could not slice dashboard.js's RUN-IDENTITY-DOM region — its markers moved");
  const elStub = (tag, attrs, kids) => ({ tag, attrs: attrs || {}, kids: (kids || []).filter(Boolean) });
  const strStub = {
    runIdKey: "run", runRecordKey: "rec", runKeyKey: "key",
    runIdTitle: (t, p) => `run_id ${t} at ${p}`, runRecordTitle: (p) => `record_path ${p}`,
    runKeyLabelTitle: (k) => `key ${k}`,
    degradedDetailLead: "degraded", degradedDetailSource: (s) => `rows: ${s || "unknown"}`,
    degradedDetailTitle: (w, s) => `${w} / ${s}`,
  };
  let idDom = null;
  try {
    idDom = new Function("el", "STR", domSrc + "; return { buildRunIdChip, buildDegradedNote };")(elStub, strStub);
  } catch (e) { fail("dashboard.js's RUN-IDENTITY-DOM region does not evaluate in bare Node", e.message); }
  const chip = idDom.buildRunIdChip(labB);
  const chipText = chip.kids.map((k) => k.attrs.text).join("");
  assert(String(chip.attrs.class).includes("run-idchip") && chip.attrs.dataset.kind === "run-id"
    && chipText === `run:${RUN_ID_B}` && String(chip.attrs.title).includes(beta.record_path),
    "the rendered chip carries the run's OWN name (run:<run_id>), with its record path in the tooltip",
    { text: chipText, dataset: chip.attrs.dataset, title: chip.attrs.title });
  const chipRP = idDom.buildRunIdChip(rpB);
  assert(chipRP.attrs.dataset.kind === "record-path"
    && chipRP.kids.map((k) => k.attrs.text).join("") === `rec:${rpB.text}`,
    "…and the record-path fallback renders under its own key + kind, never mislabelled as a run_id",
    chipRP.kids.map((k) => k.attrs.text));
  const note = idDom.buildDegradedNote(dm);
  assert(note.attrs.dataset.rowsSource === "agent-files"
    && note.kids.some((k) => k.attrs.text === "rows: agent-files")
    && String(note.attrs.title).includes(stubRun.json.warning),
    "the degraded note names the derivation that actually answered, with the server's reason in its tooltip",
    { dataset: note.attrs.dataset, kids: note.kids.map((k) => k.attrs.text) });

  // ---- fc4 §8.2-7 / backlog 20260909-2300 — THE DELETE TARGETS A RUN, NOT A REPO ----------------
  // The one data-loss path #39 left open. `archiveOneRun` recomputed its target from the repo
  // BASENAME (`beatsDirFor(slug)`) and `fs.rmSync(…, {recursive:true})`'d it, with `pickRun`
  // consulted only to place the archival LOG line — so with these two runs of ONE repo, archiving
  // either removed the tier BOTH were beating into. decision 1700 took away the INVITATION (the
  // second row no longer reads dead with a fresh beat) but not the deletion. This block drives the
  // real route against the real shared tier, so it goes red the moment the target is a repo again.
  // LAST in the file on purpose: it ends run A's liveness, which every assertion above depends on.
  const tier = path.join(TMP_ROOT, "safe", "threadfix");
  const tierFile = (name) => path.join(tier, name);
  const tierList = () => { try { return fs.readdirSync(tier).sort(); } catch { return ["(missing)"]; } };
  assert(fs.existsSync(tierFile("pz1.jsonl")) && fs.existsSync(tierFile("pz2.jsonl")),
    "fixture precondition: BOTH runs of one repo are beating into the same slug-keyed tier",
    { tier, entries: tierList() });

  // A basename that names two runs is not a target for a DELETE. The read side may fall through to a
  // basename; a delete must refuse the question instead of answering it by sort order.
  const ambArchive = await POST("/api/runs/archive", { repo: "threadfix" });
  assert(ambArchive.status === 400 && ambArchive.json && ambArchive.json.ambiguous === true
    && /ambiguous target 'threadfix'/.test(String(ambArchive.json.error))
    && String(ambArchive.json.error).includes(RUN_ID_A) && String(ambArchive.json.error).includes(RUN_ID_B)
    && (ambArchive.json.archived || []).length === 0
    && fs.existsSync(tierFile("pz1.jsonl")) && fs.existsSync(tierFile("pz2.jsonl")),
    "an archive whose target resolves to TWO runs is REFUSED with both named — and deletes nothing",
    { body: ambArchive.json, entries: tierList() });

  // The other half of "cannot resolve to exactly one run" is ZERO. A target naming no run is refused
  // as well — before the fix it never had to resolve at all, so the outcome depended only on whether
  // a directory of that name happened to sit in the beats root.
  const nosuch = await POST("/api/runs/archive", { repo: "no-such-run" });
  assert(nosuch.status === 400 && !!nosuch.json && (nosuch.json.archived || []).length === 0
    && fs.existsSync(tierFile("pz1.jsonl")) && fs.existsSync(tierFile("pz2.jsonl")),
    "a target that resolves to NO run is refused too — the rule is EXACTLY one, not at most one",
    { body: nosuch.json, entries: tierList() });

  // And the discriminator that round-trips through this route is `run_id`, NOT `record_path`: every
  // id-bearing route runs the ID_TRAVERSAL guard, so a value carrying a path separator is refused
  // before any resolution happens (decision 1701). That guard stays — it is the reason the delete
  // has to be resolvable from a separator-free target in the first place.
  const byPath = await POST("/api/runs/archive", { repo: beta.record_path });
  assert(byPath.status === 400 && !!byPath.json && /invalid slug/.test(String(byPath.json.error))
    && (byPath.json.archived || []).length === 0
    && fs.existsSync(tierFile("pz1.jsonl")) && fs.existsSync(tierFile("pz2.jsonl")),
    "a record_path target is refused by the ID_TRAVERSAL guard — never resolved, never served",
    { body: byPath.json, entries: tierList() });

  // Named by its own run_id (the id that round-trips through a route — `record_path` cannot, the
  // ID_TRAVERSAL guard rejects a value carrying a separator), the archive resolves to THAT run.
  const arch = await POST("/api/runs/archive", { repo: RUN_ID_A });
  const cleared = arch.json && Array.isArray(arch.json.archived) ? arch.json.archived[0] : null;
  assert(arch.status === 200 && !!cleared && cleared.run_id === RUN_ID_A && cleared.key === fix.key
    && cleared.scope === "run-files" && cleared.freed_bytes > 0 && cleared.files_deleted >= 2
    && (arch.json.errors || []).length === 0,
    "archiving BY run_id resolves to that ONE run and reports the run it cleared, not the repo",
    arch.json);
  assert(!fs.existsSync(tierFile("pz1.jsonl")) && !fs.existsSync(tierFile("pz1.metrics.jsonl"))
    && fs.existsSync(tier) && fs.existsSync(tierFile("pz2.jsonl"))
    && fs.existsSync(tierFile("threadmill.metrics.jsonl")),
    "…clearing ONLY that run's own artifacts: the shared dir, pz2's beat and the unattributable files stand",
    { entries: tierList() });

  // The assertion the old rmSync could not survive: the OTHER run is still live.
  const afterArchive = await GET("/api/runs");
  const listAfter = Array.isArray(afterArchive.json) ? afterArchive.json : [];
  const betaAfter = listAfter.find((r) => r.run_id === RUN_ID_B);
  const fixAfter = listAfter.find((r) => r.run_id === RUN_ID_A);
  assert(afterArchive.status === 200
    && !!betaAfter && betaAfter.state === "active" && betaAfter.counts.working === 1
    && !!fixAfter && fixAfter.state === "dead",
    "the SURVIVING run still reads state active off the shared tier; only the archived one went dead",
    { archived: fixAfter && { state: fixAfter.state, counts: fixAfter.counts },
      survivor: betaAfter && { state: betaAfter.state, counts: betaAfter.counts } });

  // And the COMMON case must survive the rewrite. The pre-fix route took its target from the
  // ARGUMENT; it now takes it from the resolved run's OWN row, so the ordinary archive — one run,
  // a tier nobody else beats into — has to still remove the whole directory (`scope: "tier"`), and
  // has to still be scoped to THAT run's tier: the other repo's shared dir, which pz2 is still
  // beating into, must be standing when it returns.
  const ghostTier = path.join(TMP_ROOT, "safe", ghost.repo);
  writeFileDeep(path.join(ghostTier, "zz1.jsonl"),
    JSON.stringify({ ts: nowISO(), agent: "zz1", step: "fixture: an exclusive tier", exit: 0 }) + "\n");
  const solo = await POST("/api/runs/archive", { repo: "ghost-run" });
  const soloEntry = solo.json && Array.isArray(solo.json.archived) ? solo.json.archived[0] : null;
  assert(solo.status === 200 && !!soloEntry && soloEntry.run_id === "ghost-run"
    && soloEntry.scope === "tier" && soloEntry.freed_bytes > 0
    && (solo.json.errors || []).length === 0
    && !fs.existsSync(ghostTier)
    && fs.existsSync(tierFile("pz2.jsonl")),
    "an EXCLUSIVE tier still goes whole — and taking it leaves the other repo's shared tier alone",
    { body: solo.json, ghost_tier_gone: !fs.existsSync(ghostTier), shared_entries: tierList() });

  // ---- done ----
  console.log(`\npanel-selftest: ALL ${passCount} assertions passed (port ${port}) — killing the self-hosted server`);
  cleanup(0);
}

// Global watchdog: a hung fixture (or a never-arriving SSE event beyond its own timeout) must not
// wedge the caller — the whole selftest is bounded.
const watchdog = setTimeout(() => fail("selftest watchdog: exceeded 150s"), 150000);
watchdog.unref();

main().catch((e) => fail("unhandled selftest error", (e && e.stack) || String(e)));
