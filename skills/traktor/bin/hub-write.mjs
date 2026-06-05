#!/usr/bin/env node
// hub-write.mjs — the single, lock-guarded path for ALL writes to .agents-hub/ on the default branch.
// Portable: macOS + Linux + Windows (pure Node — no jq, no flock, no bash). Closes the one race in the
// design: two agents pushing to the default branch at the same instant. Reading the hub directly from
// the _hub worktree is fine; every WRITE goes through here.
//
// Order: 1) acquire a cross-OS lock (atomic mkdir, with a stale-lock TTL); 2) in _hub:
// `git fetch <remote> <base> && git reset --hard <remote>/<base>` so _hub == default branch;
// 3) run the requested mutation; 4) `git add` ONLY the named paths (never -A); commit with the Claude
// co-author trailer; 5) push, on non-fast-forward fetch+rebase+push up to 5 backoff retries; 6) release.
//
// Modes:
//   --stage "p1,p2,..." --edit-cmd "<shell>" --message "<msg>"
//                     general write: run <shell> in _hub (it mutates the named paths), stage them, commit
//   --beacon          fold the caller's local beacon mirror into agents/<id>.json and commit
//   --acquire-lock <name> --reason "<text>"   create locks/<name>.lock.json (fails if held by a live holder)
//   --release-lock <name>                     delete locks/<name>.lock.json (only if you are the holder)
//   --reclaim-lock <name> --dead-holder <id>  Traktor-only takeover of a dead holder's lock (bumps fence)
//
// Env: HUB_REMOTE, HUB_BASE, HUB_WORKTREE, AGENT_ID, BEACON_FILE, LOCK_TIMEOUT (s, default 30).
// The Traktor MUST re-probe holder liveness before --reclaim-lock; this tool does the structural
// takeover + fence bump, the liveness verdict is the Traktor's (see references/hub-protocol.md 4b).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const TRAILER = "Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>";
const die = (m) => { console.error("hub-write: " + m); process.exit(1); };
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
function readJSON(f) { return JSON.parse(fs.readFileSync(f, "utf8")); }
function writeJSON(f, o) { const t = f + ".tmp"; fs.writeFileSync(t, JSON.stringify(o, null, 2)); fs.renameSync(t, f); }

// ---- args ----
const a = process.argv.slice(2);
const opt = {};
for (let i = 0; i < a.length; i++) {
  const k = a[i];
  if (k === "--beacon") opt.mode = "beacon";
  else if (k === "--stage") { opt.mode = "stage"; opt.stage = a[++i]; }
  else if (k === "--acquire-lock") { opt.mode = "acquire"; opt.lock = a[++i]; }
  else if (k === "--release-lock") { opt.mode = "release"; opt.lock = a[++i]; }
  else if (k === "--reclaim-lock") { opt.mode = "reclaim"; opt.lock = a[++i]; }
  else if (k === "--edit-cmd") opt.editCmd = a[++i];
  else if (k === "--message") opt.message = a[++i];
  else if (k === "--reason") opt.reason = a[++i];
  else if (k === "--dead-holder") opt.dead = a[++i];
  else die("unknown arg: " + k);
}
if (!opt.mode) die("no mode (--stage/--beacon/--acquire-lock/--release-lock/--reclaim-lock)");

// ---- resolve remote / base / _hub worktree ----
const callerCwd = process.cwd();
const topRes = git(["rev-parse", "--show-toplevel"], callerCwd);
if (topRes.code !== 0) die("not in a git repo");
const repoName = path.basename(topRes.out);
const remote = process.env.HUB_REMOTE || git(["remote"], callerCwd).out.split("\n")[0];
if (!remote) die("no git remote (set HUB_REMOTE)");
let base = process.env.HUB_BASE;
if (!base) {
  const sref = git(["symbolic-ref", `refs/remotes/${remote}/HEAD`], callerCwd);
  base = sref.code === 0 ? sref.out.replace(/.*\//, "") : "";
}
if (!base) die("cannot determine default branch (set HUB_BASE)");
const hubWt = process.env.HUB_WORKTREE || path.join(path.dirname(topRes.out), `${repoName}-worktrees`, "_hub");
if (!fs.existsSync(path.join(hubWt, ".agents-hub"))) die(`_hub worktree not found at ${hubWt}`);

const agentId = process.env.AGENT_ID || "";
const lockTimeoutMs = Number(process.env.LOCK_TIMEOUT || 30) * 1000;
const writeLockDir = path.join(hubWt, ".agents-hub", ".write-lock");   // a DIRECTORY (atomic mkdir)
const STALE_LOCK_MS = 120000;                                          // a lock older than 2 min is presumed orphaned

// ---- cross-OS lock via atomic mkdir (no flock dependency) ----
// We hold the lock the moment mkdir succeeds; register the cleanup on 'exit' so that EVERY exit path
// — normal return, thrown error, or die()'s process.exit() mid-section — releases it. Without this,
// a die() inside the critical section would orphan the lock (catalogue C12, flock starvation).
let lockHeld = false;
function releaseLock() { if (lockHeld) { try { fs.rmSync(writeLockDir, { recursive: true, force: true }); } catch {} lockHeld = false; } }
process.on("exit", releaseLock);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { releaseLock(); process.exit(1); });

async function withLock(fn) {
  const deadline = Date.now() + lockTimeoutMs;
  for (;;) {
    try {
      fs.mkdirSync(writeLockDir);                                      // atomic: fails if it exists
      lockHeld = true;
      fs.writeFileSync(path.join(writeLockDir, "owner"), `${process.pid} ${nowISO()}\n`);
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      // break a stale/orphaned lock
      try {
        const st = fs.statSync(writeLockDir);
        if (Date.now() - st.mtimeMs > STALE_LOCK_MS) { fs.rmSync(writeLockDir, { recursive: true, force: true }); continue; }
      } catch { /* vanished — retry */ }
      if (Date.now() > deadline) die(`could not acquire .write-lock within ${lockTimeoutMs / 1000}s`);
      await sleep(200);
    }
  }
  try { return await fn(); }
  finally { releaseLock(); }
}

const hubDir = path.join(hubWt, ".agents-hub");
const agentFile = (id) => {
  const dir = path.join(hubDir, "agents");
  const hit = fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => f.startsWith(id + "-") && f.endsWith(".json")) : null;
  return hit ? path.join(dir, hit) : null;
};

function commitAndPush(paths, message) {
  if (!paths.length) die("nothing to stage");
  if (!message) die("no commit message");
  const add = git(["add", ...paths], hubWt);
  if (add.code !== 0) die("git add failed: " + add.err);
  const ci = git(["commit", "-q", "-m", message, "-m", TRAILER], hubWt);
  if (ci.code !== 0) { console.log("hub-write: nothing to commit"); return; }
  let delay = 1000;
  for (let i = 0; i < 5; i++) {
    if (git(["push", remote, `HEAD:${base}`], hubWt).code === 0) return;
    git(["fetch", remote, base], hubWt);
    if (git(["rebase", `${remote}/${base}`], hubWt).code !== 0) git(["rebase", "--abort"], hubWt);
    spawnSync("node", ["-e", `setTimeout(()=>{},${delay})`]);  // portable sleep
    delay *= 2;
  }
  die("push failed after 5 retries — release the lock, escalate (human-escalations/)");
}

await withLock(async () => {
  // refresh _hub to the freshest default branch
  git(["fetch", remote, base], hubWt);
  if (git(["reset", "--hard", `${remote}/${base}`], hubWt).code !== 0) git(["reset", "--hard", base], hubWt);

  const locksDir = path.join(hubDir, "locks");

  if (opt.mode === "stage") {
    if (!opt.editCmd) die("--stage needs --edit-cmd");
    if (!opt.stage) die("--stage needs paths");
    const r = spawnSync(opt.editCmd, { cwd: hubWt, shell: true, stdio: "inherit", env: { ...process.env, CALLER_CWD: callerCwd } });
    if ((r.status ?? 1) !== 0) die("edit-cmd failed");
    const paths = opt.stage.split(",").map((s) => s.trim()).filter(Boolean);
    commitAndPush(paths, opt.message);

  } else if (opt.mode === "beacon") {
    if (!agentId) die("--beacon needs AGENT_ID");
    const af = agentFile(agentId);
    if (!af) die(`agent file for ${agentId} not found in ${hubDir}/agents/`);
    const localBeaconName = process.env.BEACON_FILE || ".agent-beacon.local.json";
    const src = path.isAbsolute(localBeaconName) ? localBeaconName : path.join(callerCwd, localBeaconName);
    if (!fs.existsSync(src)) die(`local beacon ${localBeaconName} not found at ${src}`);
    const beacon = readJSON(src);
    const agent = readJSON(af);
    agent.beacon = beacon;
    if (beacon.last_heartbeat) agent.last_heartbeat = beacon.last_heartbeat;
    writeJSON(af, agent);
    commitAndPush([af], opt.message || `hub(${agentId}): beacon update`);

  } else if (opt.mode === "acquire") {
    if (!agentId) die("--acquire-lock needs AGENT_ID");
    fs.mkdirSync(locksDir, { recursive: true });
    const lf = path.join(locksDir, `${opt.lock}.lock.json`);
    let fence = 0;
    if (fs.existsSync(lf)) {
      const cur = readJSON(lf);
      if (cur.state !== "released") die(`lock '${opt.lock}' already held by ${cur.holder} (state=${cur.state}) — probe liveness or wait`);
      fence = cur.fence || 0;
    }
    fence += 1;
    const t = nowISO();
    writeJSON(lf, {
      holder: agentId, reason: opt.reason || "", acquired: t, expires: null, state: "held",
      holder_branch: null, holder_last_commit: null, holder_last_heartbeat: t, holder_beacon: null,
      fence, taken_over_from: null, taken_over_by: null, taken_over_reason: null,
      takeover_observer: null, takeover_at: null,
    });
    commitAndPush([lf], `hub(${agentId}): acquire lock ${opt.lock} (fence ${fence})`);
    console.log(`ACQUIRED fence=${fence}`);   // caller records this in .agent-session.md

  } else if (opt.mode === "release") {
    if (!agentId) die("--release-lock needs AGENT_ID");
    const lf = path.join(locksDir, `${opt.lock}.lock.json`);
    if (!fs.existsSync(lf)) die(`lock '${opt.lock}' not held`);
    const cur = readJSON(lf);
    if (cur.holder !== agentId) die(`you (${agentId}) are not the holder (${cur.holder}) — refusing to release`);
    // Write a "released" tombstone that PRESERVES the fence — do NOT rm, or the fence history is lost
    // and a revived stale holder with an old fence could match a future acquire's fence. Monotonicity
    // of the fencing token must hold across the whole life of the resource.
    writeJSON(lf, { ...cur, holder: null, state: "released", holder_beacon: null });
    commitAndPush([lf], `hub(${agentId}): release lock ${opt.lock} (fence ${cur.fence})`);

  } else if (opt.mode === "reclaim") {
    if (!opt.dead) die("--reclaim-lock needs --dead-holder");
    const lf = path.join(locksDir, `${opt.lock}.lock.json`);
    if (!fs.existsSync(lf)) die(`lock '${opt.lock}' not present`);
    const cur = readJSON(lf);
    if (cur.holder !== opt.dead) die(`lock '${opt.lock}' holder is ${cur.holder}, not the claimed dead holder ${opt.dead} — aborting (race)`);
    const fence = (cur.fence || 0) + 1;
    // Structural takeover (the Traktor has already re-probed liveness). Bump the fence and leave a
    // "released" tombstone carrying the NEW fence (not rm) so the fencing token stays monotonic and a
    // revived holder sees fence moved past its own. A claimant then acquires fresh (fence+1 again).
    writeJSON(lf, {
      ...cur, holder: null, state: "released", fence, holder_beacon: null,
      taken_over_from: opt.dead, taken_over_by: "traktor", taken_over_reason: opt.reason || "dead holder",
      takeover_observer: "traktor", takeover_at: nowISO(),
    });
    commitAndPush([lf], `hub(traktor): reclaim lock ${opt.lock} from dead ${opt.dead} (fence ${fence})`);
    console.log(`RECLAIMED fence=${fence}`);
  }
});
