#!/usr/bin/env node
// ledger-write.mjs — the single, lock-guarded path for ALL writes to .ledger/ on the default branch.
// Portable: macOS + Linux + Windows (pure Node — no jq, no flock, no bash). Closes the one race in the
// design: two agents pushing to the default branch at the same instant. Reading the Ledger directly
// from the _ledger worktree is fine; every WRITE goes through here.
//
// Order: 1) acquire a cross-OS lock (atomic mkdir, with a stale-lock TTL); 2) in _ledger:
// `git fetch <remote> <base> && git reset --hard <remote>/<base>` so _ledger == default branch;
// 3) run the requested mutation, VALIDATED against that fresh state; 4) `git add` ONLY the named
// paths (never -A); commit with the Claude co-author trailer; 5) push. On a non-fast-forward push
// the helper's own JSON mutations are NOT rebase-replayed: it resets to the remote and RE-RUNS the
// mutation + its validation (bounded retries) — a stale takeover or lock write that no longer
// validates against the advanced state must die, not land. Only `--stage` content merges survive
// via fetch+rebase+push. 6) release.
//
// Modes:
//   --stage "p1,p2,..." --edit-cmd "<shell>" --message "<msg>"
//                     general write: run <shell> in _ledger (it mutates the named paths), stage them, commit
//   --beacon          fold the caller's local beacon mirror into agents/<id>.json and commit
//   --acquire-lock <name> --reason "<text>"   create locks/<name>.lock.json (fails if held by a live holder)
//   --release-lock <name>                     delete locks/<name>.lock.json (only if you are the holder)
//   --reclaim-lock <name> --dead-holder <id>  Traktor-only takeover of a dead holder's lock (bumps fence)
//   --migrate-legacy  one-time rename of a legacy .agents-hub/ to .ledger/ (idempotent; git mv, so
//                     blobs — and with them lock fences — survive), plus a literal-substring sweep
//                     of .agents-hub/ -> .ledger/ inside the Ledger's own text files
//
// Env: LEDGER_REMOTE, LEDGER_BASE, LEDGER_WORKTREE (each falls back to its legacy HUB_* name),
// AGENT_ID, BEACON_FILE, LOCK_TIMEOUT (s, default 30).
// The Traktor MUST re-probe holder liveness before --reclaim-lock; this tool does the structural
// takeover + fence bump, the liveness verdict is the Traktor's (see references/ledger-protocol.md 4b).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Generic trailer on purpose — arbitrary models run this tool at runtime.
const TRAILER = "Co-Authored-By: Claude <noreply@anthropic.com>";
const die = (m, code = 1) => { console.error("ledger-write: " + m); process.exit(code); };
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
  else if (k === "--migrate-legacy") opt.mode = "migrate";
  else if (k === "--edit-cmd") opt.editCmd = a[++i];
  else if (k === "--message") opt.message = a[++i];
  else if (k === "--reason") opt.reason = a[++i];
  else if (k === "--dead-holder") opt.dead = a[++i];
  else die("unknown arg: " + k);
}
if (!opt.mode) die("no mode (--stage/--beacon/--acquire-lock/--release-lock/--reclaim-lock/--migrate-legacy)");

// ---- resolve remote / base / _ledger worktree ----
const callerCwd = process.cwd();
const topRes = git(["rev-parse", "--show-toplevel"], callerCwd);
if (topRes.code !== 0) die("not in a git repo");
const repoName = path.basename(topRes.out);
const remote = process.env.LEDGER_REMOTE || process.env.HUB_REMOTE || git(["remote"], callerCwd).out.split("\n")[0];
if (!remote) die("no git remote (set LEDGER_REMOTE)");
let base = process.env.LEDGER_BASE || process.env.HUB_BASE;
if (!base) {
  const sref = git(["symbolic-ref", `refs/remotes/${remote}/HEAD`], callerCwd);
  base = sref.code === 0 ? sref.out.replace(/.*\//, "") : "";
}
if (!base) die("cannot determine default branch (set LEDGER_BASE)");
// Default worktree: `_ledger`; a legacy `_hub` sibling is accepted with a warning.
function defaultLedgerWorktree() {
  const wtRoot = path.join(path.dirname(topRes.out), `${repoName}-worktrees`);
  const ledger = path.join(wtRoot, "_ledger");
  if (fs.existsSync(ledger)) return ledger;
  const legacy = path.join(wtRoot, "_hub");
  if (fs.existsSync(legacy)) {
    console.error("ledger-write: legacy _hub worktree detected — rename it to _ledger when convenient");
    return legacy;
  }
  return ledger;
}
const ledgerWt = process.env.LEDGER_WORKTREE || process.env.HUB_WORKTREE || defaultLedgerWorktree();

// Prefer .ledger; accept a legacy .agents-hub with ONE warning; both present → manual resolution.
// --migrate-legacy is the one mode allowed to see both (it re-checks fresh state under the write-lock).
function resolveLedgerDir(rootAbs) {
  const hasLedger = fs.existsSync(path.join(rootAbs, ".ledger"));
  const hasLegacy = fs.existsSync(path.join(rootAbs, ".agents-hub"));
  if (hasLedger && hasLegacy) {
    if (opt.mode !== "migrate") die("both .ledger and .agents-hub exist — resolve manually");
    return ".ledger";   // lock placement only; the migrate branch dies "half-migrated" on fresh state
  }
  if (hasLedger) return ".ledger";
  if (hasLegacy) {
    if (opt.mode !== "migrate")
      console.error("ledger-write: legacy .agents-hub detected — run `node bin/ledger-write.mjs --migrate-legacy`");
    return ".agents-hub";
  }
  return null;
}
const ledgerDirName = resolveLedgerDir(ledgerWt);
if (!ledgerDirName) die(`_ledger worktree not found at ${ledgerWt} (no .ledger/ inside)`);

const agentId = process.env.AGENT_ID || "";
const lockTimeoutMs = Number(process.env.LOCK_TIMEOUT || 30) * 1000;
let writeLockDir = path.join(ledgerWt, ledgerDirName, ".write-lock");   // a DIRECTORY (atomic mkdir)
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

const ledgerDir = path.join(ledgerWt, ledgerDirName);
const agentFile = (id) => {
  const dir = path.join(ledgerDir, "agents");
  const hit = fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => f.startsWith(id + "-") && f.endsWith(".json")) : null;
  return hit ? path.join(dir, hit) : null;
};

function refreshToBase() {
  git(["fetch", remote, base], ledgerWt);
  if (git(["reset", "--hard", `${remote}/${base}`], ledgerWt).code !== 0) git(["reset", "--hard", base], ledgerWt);
}

// Rebase-replay push — ONLY for --stage content merges (and the one-time migrate rename, which
// rebases cleanly onto unrelated advances). JSON mutations use the reset-and-rerun loop below (I3).
function pushWithRetry() {
  let delay = 1000;
  for (let i = 0; i < 5; i++) {
    if (git(["push", remote, `HEAD:${base}`], ledgerWt).code === 0) return;
    git(["fetch", remote, base], ledgerWt);
    if (git(["rebase", `${remote}/${base}`], ledgerWt).code !== 0) git(["rebase", "--abort"], ledgerWt);
    spawnSync("node", ["-e", `setTimeout(()=>{},${delay})`]);  // portable sleep
    delay *= 2;
  }
  die("push failed after 5 retries — release the lock, escalate (human-escalations/)");
}

// G7: stage by name, then DISTINGUISH "nothing to commit" (git diff --cached --quiet → 0, return
// false) from a real commit failure (hook, unset identity, …) which must hard-die — a silently
// dropped Ledger write is corruption.
function stageAndCommit(paths, message) {
  if (!paths.length) die("nothing to stage");
  if (!message) die("no commit message");
  const add = git(["add", ...paths], ledgerWt);
  if (add.code !== 0) die("git add failed: " + add.err);
  if (git(["diff", "--cached", "--quiet"], ledgerWt).code === 0) return false;  // genuinely nothing staged
  const ci = git(["commit", "-q", "-m", message, "-m", TRAILER], ledgerWt);
  if (ci.code !== 0) die("git commit failed: " + (ci.err || ci.out));
  return true;
}

function commitAndPush(paths, message) {
  if (!stageAndCommit(paths, message)) { console.log("ledger-write: nothing to commit"); return; }
  pushWithRetry();
}

// ---- mutations (each runs against the FRESH committed state and is safe to re-run) ----
// A mutation returns null (validated no-op, nothing to commit) or
// { paths: [...], message: "...", success?: () => void }  — success runs only after the push landed.

function mutBeacon() {
  if (!agentId) die("--beacon needs AGENT_ID");
  const af = agentFile(agentId);
  if (!af) die(`agent file for ${agentId} not found in ${ledgerDir}/agents/`);
  const localBeaconName = process.env.BEACON_FILE || ".agent-beacon.local.json";
  const src = path.isAbsolute(localBeaconName) ? localBeaconName : path.join(callerCwd, localBeaconName);
  if (!fs.existsSync(src)) die(`local beacon ${localBeaconName} not found at ${src}`);
  const beacon = readJSON(src);
  const agent = readJSON(af);
  agent.beacon = beacon;
  if (beacon.last_heartbeat) agent.last_heartbeat = beacon.last_heartbeat;
  writeJSON(af, agent);
  return { paths: [af], message: opt.message || `ledger(${agentId}): beacon update` };
}

function mutAcquire() {
  if (!agentId) die("--acquire-lock needs AGENT_ID");
  const locksDir = path.join(ledgerDir, "locks");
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
  return {
    paths: [lf], message: `ledger(${agentId}): acquire lock ${opt.lock} (fence ${fence})`,
    success: () => console.log(`ACQUIRED fence=${fence}`),   // caller records this in .agent-session.md
  };
}

function mutRelease() {
  if (!agentId) die("--release-lock needs AGENT_ID");
  const lf = path.join(ledgerDir, "locks", `${opt.lock}.lock.json`);
  if (!fs.existsSync(lf)) die(`lock '${opt.lock}' not held`);
  const cur = readJSON(lf);
  if (cur.holder !== agentId) die(`you (${agentId}) are not the holder (${cur.holder}) — refusing to release`);
  // Write a "released" tombstone that PRESERVES the fence — do NOT rm, or the fence history is lost
  // and a revived stale holder with an old fence could match a future acquire's fence. Monotonicity
  // of the fencing token must hold across the whole life of the resource.
  writeJSON(lf, { ...cur, holder: null, state: "released", holder_beacon: null });
  return { paths: [lf], message: `ledger(${agentId}): release lock ${opt.lock} (fence ${cur.fence})` };
}

function mutReclaim() {
  if (!opt.dead) die("--reclaim-lock needs --dead-holder");
  const lf = path.join(ledgerDir, "locks", `${opt.lock}.lock.json`);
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
  return {
    paths: [lf], message: `ledger(traktor): reclaim lock ${opt.lock} from dead ${opt.dead} (fence ${fence})`,
    success: () => console.log(`RECLAIMED fence=${fence}`),
  };
}

function runMutation() {
  if (opt.mode === "beacon") return mutBeacon();
  if (opt.mode === "acquire") return mutAcquire();
  if (opt.mode === "release") return mutRelease();
  if (opt.mode === "reclaim") return mutReclaim();
  die("unhandled mode: " + opt.mode);
}

await withLock(async () => {
  if (opt.mode === "stage") {
    // Content merge path: rebase-replay on a non-fast-forward push is correct here.
    refreshToBase();
    if (!opt.editCmd) die("--stage needs --edit-cmd");
    if (!opt.stage) die("--stage needs paths");
    const r = spawnSync(opt.editCmd, { cwd: ledgerWt, shell: true, stdio: "inherit", env: { ...process.env, CALLER_CWD: callerCwd } });
    if ((r.status ?? 1) !== 0) die("edit-cmd failed");
    const paths = opt.stage.split(",").map((s) => s.trim()).filter(Boolean);
    commitAndPush(paths, opt.message);
    return;
  }

  if (opt.mode === "migrate") {
    // One-time .agents-hub -> .ledger rename, decided on FRESH state (post fetch/reset) —
    // another machine may have migrated already.
    refreshToBase();
    const legacyAbs = path.join(ledgerWt, ".agents-hub");
    const newAbs = path.join(ledgerWt, ".ledger");
    const hasLegacy = fs.existsSync(legacyAbs);
    const hasNew = fs.existsSync(newAbs);
    if (hasLegacy && hasNew) die("half-migrated — both .ledger and .agents-hub exist; resolve manually");
    if (!hasLegacy && hasNew) { console.log("ledger-write: already migrated (.ledger/ present) — nothing to do"); return; }
    if (!hasLegacy) die(`nothing to migrate — no .agents-hub in ${ledgerWt}`);

    // git mv preserves blobs — lock fences and thread history survive the rename.
    const mv = git(["mv", ".agents-hub", ".ledger"], ledgerWt);
    if (mv.code !== 0) die("git mv .agents-hub .ledger failed: " + mv.err);
    // Our held write-lock directory travelled with the rename; release the right path on exit.
    writeLockDir = path.join(newAbs, ".write-lock");

    // Literal-substring sweep `.agents-hub/` -> `.ledger/` over the Ledger's own text files.
    const changed = [];
    const sweepFile = (abs) => {
      let text;
      try { text = fs.readFileSync(abs, "utf8"); } catch { return; }
      if (!text.includes(".agents-hub/")) return;
      fs.writeFileSync(abs, text.split(".agents-hub/").join(".ledger/"));
      changed.push(path.relative(ledgerWt, abs));
    };
    const sweepTree = (abs) => {
      if (!fs.existsSync(abs)) return;
      if (fs.statSync(abs).isFile()) return sweepFile(abs);
      for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
        const p = path.join(abs, e.name);
        if (e.isDirectory()) sweepTree(p);
        else if (e.isFile()) sweepFile(p);
      }
    };
    for (const t of ["threads", "human-escalations", "backlog", "checklist.md", "README.md"])
      sweepTree(path.join(newAbs, t));
    if (changed.length) {
      const add = git(["add", ...changed], ledgerWt);   // stage by name — never -A
      if (add.code !== 0) die("git add failed: " + add.err);
    }

    const msg = `ledger(${agentId || "traktor"}): migrate .agents-hub -> .ledger (one-time rename)`;
    const ci = git(["commit", "-q", "-m", msg, "-m", TRAILER], ledgerWt);
    if (ci.code !== 0) die("commit failed: " + ci.err);
    pushWithRetry();
    console.log(`MIGRATED .agents-hub -> .ledger${changed.length ? ` (swept ${changed.length} file(s))` : ""}`);
    console.log("NOT done here: docs/handoffs and field.yml comments may still say .agents-hub — the Traktor sweeps those.");
    return;
  }

  // I3: validation-preserving push retry for the helper's own JSON mutations (--beacon, lock modes,
  // and the messaging/run modes layered on top). A non-fast-forward push means the remote advanced
  // past our in-lock reset; rebase-replaying a JSON write would land a mutation whose validation ran
  // against a stale world (stale takeover, double lock). Instead: reset to the remote, RE-RUN the
  // mutation + its validation, commit, push again — bounded attempts.
  const MAX_ATTEMPTS = 5;
  let delay = 500;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    refreshToBase();
    const m = runMutation();                       // dies on refusal; null = validated no-op
    if (!m) return;
    if (!stageAndCommit(m.paths, m.message)) {
      console.log("ledger-write: nothing to commit");
      if (m.success) m.success();
      return;
    }
    if (git(["push", remote, `HEAD:${base}`], ledgerWt).code === 0) {
      if (m.success) m.success();
      return;
    }
    console.error(`ledger-write: push rejected (attempt ${attempt}/${MAX_ATTEMPTS}) — remote advanced; resetting and re-running the mutation`);
    await sleep(delay);
    delay *= 2;
  }
  die("push failed after 5 attempts (mutation re-run + re-validated each time) — escalate (human-escalations/)");
});
