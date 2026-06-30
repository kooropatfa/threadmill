#!/usr/bin/env node
// safe-write.mjs — the single, lock-guarded path for ALL writes to the safe (.safe/), which lives on
// a dedicated, NEVER-pushed LOCAL `safe` branch (decisions 0101/0102). Portable: macOS + Linux +
// Windows (pure Node — no jq, no flock, no bash). Closes the one race in the design: two agents on
// this machine writing the safe at the same instant. Reading the safe directly (the `_safe` worktree,
// or `git show safe:…`) is fine; every WRITE goes through here.
//
// Order: 1) ensure the `_safe` worktree exists, checked out ON the local `safe` branch — created once
// per repo with `git worktree add -B safe <path> <base>` (branched off base so it shares history),
// reused forever after (0102-A); 2) acquire a cross-OS lock (atomic mkdir, with a stale-lock TTL);
// 3) run the requested mutation, VALIDATED against the worktree's fresh state — under the lock the
// `_safe` worktree IS the `safe` branch tip, so no fetch/reset is needed (0101-B); 4) `git add` ONLY
// the named paths (never -A); commit on `safe` with the Claude co-author trailer; 5) release. There
// is NO fetch, NO reset --hard, NO push, and NO reset-and-rerun loop: the lock is the only serializer
// the always-local model needs, so the whole remote-race apparatus is gone. A mutation that no longer
// validates against fresh in-lock state still dies, not lands.
//
// Modes:
//   --stage "p1,p2,..." --edit-cmd "<shell>" --message "<msg>"
//                     general write: run <shell> in _ledger (it mutates the named paths), stage them, commit
//   --beacon [--epoch <mine>]
//                     fold the caller's local beacon mirror into agents/<id>.json — plus, in the
//                     SAME commit: the resume mirror (.agent-resume.local.json / RESUME_FILE) into
//                     agent.resume, and the holder fields of every lock this agent holds. The fold
//                     is epoch-guarded (I2): when a local epoch is known (--epoch, or `epoch` in the
//                     beacon/resume mirror) and the committed one differs, it dies EPOCH-MISMATCH
//                     (exit 4) WITHOUT committing — a zombie session must stop, not overwrite its
//                     replacement. Prints the INBOX summary after every successful fold.
//   --claim <id> --epoch <expected>
//                     in-lock incarnation CAS (I2): committed epoch must equal <expected>; bumps it
//                     +1, sets status/phase booting. Prints `CLAIMED epoch=<new>` (exit 0) or dies
//                     EPOCH-MOVED (exit 4) — two resumers cannot both become <id>.
//   --run [--takeover --predecessor <label>] [--force]
//                     fold the Traktor's local run mirror (.traktor-run.local.json / RUN_FILE) into
//                     .ledger/run.json. Requires AGENT_ID=traktor; run.json has ONE writer. A
//                     committed session_label that isn't yours → die, unless the I1 CAS takeover:
//                     committed label must equal --predecessor AND its last_monitor_pass/takeover_at
//                     must be older than T_traktor_dead (LEDGER_TRAKTOR_DEAD_MIN, default 15m) —
//                     --force (explicit user approval only) skips the deadness gate, never the
//                     label CAS. Stamps takeover_at + predecessor.
//   --acquire-lock <name> --reason "<text>" [--ttl <min>]
//                     create locks/<name>.lock.json (refused while held/suspect; expires = acquired+TTL)
//   --release-lock <name>                     released tombstone, fence preserved (only the holder)
//   --suspect-lock <name>                     claimant marks a held lock suspect (starts the grace clock;
//                     idempotent — a second call preserves the FIRST suspect_since)
//   --reclaim-lock <name> --dead-holder <id> [--grace <s>] [--force]
//                     takeover of a dead holder's lock: requires state=suspect + grace elapsed
//                     (default 300s; LEDGER_TAKEOVER_GRACE) unless --force; a fresh holder heartbeat
//                     triggers a false-alarm restore instead (state back to held, own commit)
//   --check-lock <name> [--fence <n>]         read-only via `git show` (no write-lock, no worktree):
//                     with --fence, exit 0 `HELD-BY-YOU` iff you hold it at that fence, else exit 3 `LOST`
//   --send <to> --topic <kebab 1-4 words> --message "<text>"|- [--block] [--on-behalf-of user]
//                     open a durable git thread (append when you already have an open one on the
//                     topic). <to> = an agent id, `traktor`, or `broadcast` — `user` is a SENDER
//                     (AGENT_ID=user), never an addressee; the user's lane back is escalations + the
//                     table. --block additionally sets your status/blocked_on/blocked_since in the
//                     SAME commit; it dies while you hold any lock (never block holding a lock) and
//                     for senders without an agent file (user, traktor).
//   --reply <thread-id> --message "<text>"|- [--resolve | --redirect <id> | --reopen]
//                     append to a thread you may write to (opener, addressee, redirected_to,
//                     broadcast self-claim, or traktor). Opener + --resolve also clears its own
//                     open_threads/blocked_on/blocked_since in the same commit.
//   --inbox [<id>] [--json]   read-only via `git show` (no write-lock, no worktree): open threads
//                     addressed to <id> (+ redirected), open broadcasts, own threads waiting >10m
//   --migrate-legacy  one-time rename of a legacy .agents-hub/ to .ledger/ (idempotent; git mv, so
//                     blobs — and with them lock fences — survive), plus a literal-substring sweep
//                     of .agents-hub/ -> .ledger/ inside the record's own text files
//   --migrate-ledger  one-time rename of .ledger/ to .safe/ — the same mechanism, opt-in only (never
//                     auto-runs). New runs already write .safe/ via the resolver; this migrates an
//                     existing .ledger/ run to .safe/ when the owner chooses. git mv + literal sweep.
//
// TTL expired and no Traktor around? Run /traktor-resume — there is no self-service steal mode.
//
// Env: LEDGER_REMOTE, LEDGER_BASE, LEDGER_WORKTREE (each falls back to its legacy HUB_* name),
// AGENT_ID, BEACON_FILE, RESUME_FILE, RUN_FILE, LOCK_TIMEOUT (s, default 30),
// LEDGER_LOCK_TTL_MIN (default 30), LEDGER_TAKEOVER_GRACE (s, default 300),
// LEDGER_TRAKTOR_DEAD_MIN (default 15).
// The Traktor MUST re-probe holder liveness before --reclaim-lock; this tool adds the structural
// backstops (suspect state + grace + heartbeat re-check), the liveness verdict is still the
// Traktor's (see references/ledger-protocol.md 4b).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Generic trailer on purpose — arbitrary models run this tool at runtime.
const TRAILER = "Co-Authored-By: Claude <noreply@anthropic.com>";
const die = (m, code = 1) => { console.error("safe-write: " + m); process.exit(code); };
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
  else if (k === "--suspect-lock") { opt.mode = "suspect"; opt.lock = a[++i]; }
  else if (k === "--reclaim-lock") { opt.mode = "reclaim"; opt.lock = a[++i]; }
  else if (k === "--check-lock") { opt.mode = "check"; opt.lock = a[++i]; }
  else if (k === "--migrate-legacy") { opt.mode = "migrate"; opt.migrateFrom = ".agents-hub"; opt.migrateTo = ".ledger"; }
  else if (k === "--migrate-ledger") { opt.mode = "migrate"; opt.migrateFrom = ".ledger"; opt.migrateTo = ".safe"; }
  else if (k === "--edit-cmd") opt.editCmd = a[++i];
  else if (k === "--message") opt.message = a[++i];
  else if (k === "--reason") opt.reason = a[++i];
  else if (k === "--dead-holder") opt.dead = a[++i];
  else if (k === "--ttl") opt.ttl = a[++i];
  else if (k === "--grace") opt.grace = a[++i];
  else if (k === "--fence") opt.fence = a[++i];
  else if (k === "--force") opt.force = true;
  else if (k === "--send") { opt.mode = "send"; opt.to = a[++i]; }
  else if (k === "--reply") { opt.mode = "reply"; opt.thread = a[++i]; }
  else if (k === "--inbox") { opt.mode = "inbox"; if (a[i + 1] && !a[i + 1].startsWith("--")) opt.inboxId = a[++i]; }
  else if (k === "--topic") opt.topic = a[++i];
  else if (k === "--block") opt.block = true;
  else if (k === "--on-behalf-of") opt.onBehalfOf = a[++i];
  else if (k === "--resolve") opt.resolve = true;
  else if (k === "--redirect") opt.redirect = a[++i];
  else if (k === "--reopen") opt.reopen = true;
  else if (k === "--json") opt.json = true;
  else if (k === "--run") opt.mode = "run";
  else if (k === "--claim") { opt.mode = "claim"; opt.claim = a[++i]; }
  else if (k === "--epoch") opt.epoch = a[++i];
  else if (k === "--takeover") opt.takeover = true;
  else if (k === "--predecessor") opt.predecessor = a[++i];
  else die("unknown arg: " + k);
}
if (!opt.mode) die("no mode (--stage/--beacon/--acquire-lock/--release-lock/--suspect-lock/--reclaim-lock/--check-lock/--send/--reply/--inbox/--migrate-legacy/--migrate-ledger)");
if (opt.message === "-") opt.message = fs.readFileSync(0, "utf8").replace(/\s+$/, "");  // stdin body, read once (re-runs can't re-read)

// ---- resolve remote / base / _ledger worktree ----
const callerCwd = process.cwd();
const topRes = git(["rev-parse", "--show-toplevel"], callerCwd);
if (topRes.code !== 0) die("not in a git repo");
const repoName = path.basename(topRes.out);
// The `_ledger`/`_safe` worktree lives at <main-clone>/../<repo>-worktrees/. We must derive that root
// from the MAIN CLONE, never from --show-toplevel: when the caller (an orchestrator/peasant) sits in
// a git WORKTREE, --show-toplevel is the WORKTREE path, so the old guess <worktree>-worktrees/_ledger
// did not exist and every write needing the worktree (incl. --migrate-ledger) died. `git
// --git-common-dir` returns the SHARED .git (the main clone's) from the main clone OR any worktree;
// --path-format=absolute normalizes both (without it the main-clone case can return a relative `.git`).
// On an old git that rejects the flag, fall back to resolving the path against callerCwd, then to topRes.
const commonRes = git(["rev-parse", "--path-format=absolute", "--git-common-dir"], callerCwd);
const mainCloneDir = (commonRes.code === 0 && commonRes.out)
  ? path.dirname(path.resolve(callerCwd, commonRes.out))
  : topRes.out;
const mainRepoName = path.basename(mainCloneDir);
const remote = process.env.SAFE_REMOTE || process.env.LEDGER_REMOTE || process.env.HUB_REMOTE || git(["remote"], callerCwd).out.split("\n")[0];
if (!remote) die("no git remote (set LEDGER_REMOTE)");
// Base-branch resolution. Choosing the WRONG base here is catastrophic: a Ledger write lands on
// the wrong branch (e.g. master instead of the run branch). So the base is NEVER guessed silently
// in the critical case — an unresolved/ambiguous base STOPS the write with a clear error.
//   1. LEDGER_BASE set            -> explicit operator intent; use it (and verify it doesn't
//                                    contradict run.json — a mismatch is almost always a mistake).
//   2. unset, run.json present    -> use run.json.base_branch, but ANNOUNCE it loudly on stderr
//                                    (the operator must see which branch the write targets).
//   3. unset, no run.json         -> DIE asking for LEDGER_BASE. Do NOT fall back to the remote
//                                    default branch (gh/HEAD) — that silent fallback is exactly
//                                    what made peasants clobber master on hooper-api §B.
let base = process.env.SAFE_BASE || process.env.LEDGER_BASE || process.env.HUB_BASE;
function runJsonBaseBranch() {
  const wtRootGuess = path.join(path.dirname(mainCloneDir), `${mainRepoName}-worktrees`);
  // Read-both worktree guess: prefer an existing _safe, else _ledger, else default to _safe.
  const guessWt = () => {
    for (const n of ["_safe", "_ledger"]) { const p = path.join(wtRootGuess, n); if (fs.existsSync(p)) return p; }
    return path.join(wtRootGuess, "_safe");
  };
  const safeWtGuess = process.env.SAFE_WORKTREE || process.env.LEDGER_WORKTREE || process.env.HUB_WORKTREE || guessWt();
  // Base-branch resolution is catastrophic if wrong (a wrong base_branch can land work on master).
  // Read .safe and .ledger run.json BOTH; if both carry a base_branch and they DISAGREE, that's a
  // half-migrated / stale-leftover ambiguity — refuse rather than let a stale .safe/run.json silently
  // win over the live .ledger/run.json. Otherwise prefer .safe, then .ledger, then legacy.
  const readBase = (dir) => {
    try { const b = JSON.parse(fs.readFileSync(path.join(safeWtGuess, dir, "run.json"), "utf8")).base_branch; return b || null; }
    catch { return null; }
  };
  const safeBase = readBase(".safe"), ledgerBase = readBase(".ledger");
  if (safeBase && ledgerBase && safeBase !== ledgerBase)
    die(`run.json base_branch disagrees between .safe ('${safeBase}') and .ledger ('${ledgerBase}') — `
      + `half-migrated/stale record. Resolve manually (finish the migration or remove the stale dir).`);
  return safeBase || ledgerBase || readBase(".agents-hub");
}
const runBase = runJsonBaseBranch();
if (base) {
  // Explicit LEDGER_BASE, but if a run.json exists and DISAGREES, that is a critical ambiguity —
  // do not silently honor the env over the recorded run. Stop and make the human resolve it.
  if (runBase && runBase !== base)
    die(`LEDGER_BASE='${base}' but run.json records base_branch='${runBase}' — refusing to write to a `
      + `branch the run does not own. Unset LEDGER_BASE to use the run's branch, or fix run.json.`);
} else if (runBase) {
  base = runBase;
  console.error(`safe-write: LEDGER_BASE unset — using run.json base_branch '${base}'. `
    + `(Set LEDGER_BASE='${base}' explicitly to silence this.)`);
} else {
  die("cannot determine base branch: LEDGER_BASE is unset and no run.json was found. "
    + "Refusing to guess the repo default branch (that silently clobbers the wrong branch). "
    + "Set LEDGER_BASE to the run branch explicitly.");
}

// Sender identity: AGENT_ID, falling back to the `agent-id:` line of ./.agent-session.md.
function resolveSelfId() {
  if (process.env.AGENT_ID) return process.env.AGENT_ID;
  try {
    const m = fs.readFileSync(path.join(callerCwd, ".agent-session.md"), "utf8").match(/^agent-id:\s*(\S+)/m);
    if (m) return m[1];
  } catch { /* no session file */ }
  return "";
}
const agentId = resolveSelfId();

// ---- thread helpers (shared by --send/--reply/--inbox and the post-fold INBOX summary) ----
function parseThread(text) {
  const fm = {};
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (m) {
    for (const line of m[1].split(/\r?\n/)) {
      const kv = line.match(/^([A-Za-z_]\w*):\s*(.*)$/);
      if (kv) fm[kv[1]] = kv[2].trim();
    }
  }
  let lastAuthor = null, lastAt = null;
  const heads = [...text.matchAll(/^## (\S+) @ (\S+)/gm)];
  if (heads.length) { lastAuthor = heads[heads.length - 1][1]; lastAt = heads[heads.length - 1][2]; }
  return { fm, lastAuthor, lastAt };
}

const relAge = (iso) => {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "?";
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

// Scan the inbox of <id> from thread files provided by (listFiles, readFile) — works against the
// local _ledger checkout and against `git show` alike. WAIT = my own open thread where the last
// word is still mine and nothing moved for >10 min (the escalation-ladder reminder).
function scanInbox(id, listFiles, readFile) {
  const rows = [];
  let nOpen = 0, nBcast = 0, nWait = 0;
  for (const f of listFiles()) {
    if (!f.endsWith(".md")) continue;
    let text;
    try { text = readFile(f); } catch { continue; }
    const { fm, lastAuthor } = parseThread(text);
    if (fm.status !== "open") continue;
    const tid = fm.id || f.replace(/\.md$/, "");
    if (fm.addressed_to === id || fm.redirected_to === id) {
      nOpen++;
      rows.push({ kind: "OPEN", id: tid, from: fm.opened_by, updated: fm.updated });
    } else if (fm.addressed_to === "broadcast" && fm.opened_by !== id) {
      nBcast++;
      rows.push({ kind: "BCAST", id: tid, from: fm.opened_by, updated: fm.updated });
    } else if (fm.opened_by === id && lastAuthor === id && Date.now() - Date.parse(fm.updated || "") > 600000) {
      nWait++;
      rows.push({ kind: "WAIT", id: tid, to: fm.addressed_to, updated: fm.updated });
    }
  }
  rows.sort((x, y) => Date.parse(y.updated || 0) - Date.parse(x.updated || 0));
  const summary = (nOpen + nBcast + nWait) === 0 ? "INBOX EMPTY"
    : `INBOX: ${nOpen} open addressed to you, ${nBcast} broadcast, ${nWait} of yours awaiting reply >10m`;
  return { rows, summary };
}

// ---- read-only modes: served from `git show safe:…` in the CALLER's repo ----
// The raw safe lives on the local `safe` branch (0101/0102), never a remote — so reads come from the
// local `safe` ref, no fetch. The branch is shared across every worktree of the clone, so `git show
// safe:…` resolves from any session's cwd. No write-lock, no _safe worktree needed for a read —
// safe from any session, cannot clobber a writer.
function refLedgerDirName(ref) {
  const ls = git(["ls-tree", "--name-only", ref], callerCwd);
  if (ls.code !== 0) return null;
  const names = ls.out.split("\n");
  // Read-both, write-new precedence: prefer .safe, then .ledger, then a legacy .agents-hub. SAME
  // half-migrated guard as the write resolver (resolveSafeDir): if BOTH .safe and .ledger are
  // committed, REFUSE rather than silently pick one — otherwise a read (--inbox/--check) could serve
  // from .safe while a writer on another machine still resolves .ledger (a read/write split-brain the
  // write path explicitly dies on). Read-only modes never migrate, so this always refuses.
  const hasSafe = names.includes(".safe"), hasLedger = names.includes(".ledger");
  if (hasSafe && hasLedger) die(`both .safe and .ledger committed on ${ref} (half-migrated) — resolve manually`);
  if (hasSafe) return ".safe";
  if (hasLedger) return ".ledger";
  if (names.includes(".agents-hub")) return ".agents-hub";
  return null;
}

if (opt.mode === "inbox") {
  const id = opt.inboxId || agentId;
  if (!id) die("--inbox needs an id (argument, AGENT_ID, or .agent-session.md)");
  const ref = "safe";   // local branch, never pushed (0102-A) — read directly, no fetch
  const dirName = refLedgerDirName(ref);
  if (!dirName) die(`no safe record on the local '${ref}' branch (has any write run yet?)`);
  const ls = git(["ls-tree", "--name-only", `${ref}:${dirName}/threads`], callerCwd);
  const files = ls.code === 0 ? ls.out.split("\n").filter(Boolean) : [];
  const { rows, summary } = scanInbox(id, () => files, (f) => {
    const r = git(["show", `${ref}:${dirName}/threads/${f}`], callerCwd);
    if (r.code !== 0) throw new Error("unreadable");
    return r.out;
  });
  if (opt.json) {
    console.log(JSON.stringify(rows, null, 2));
  } else {
    for (const r of rows) {
      if (r.kind === "WAIT") console.log(`WAIT  ${r.id}  to=${r.to}  updated=${relAge(r.updated)}  (yours, no reply >10m — re-broadcast or escalate?)`);
      else console.log(`${r.kind.padEnd(5)} ${r.id}  from=${r.from}  updated=${relAge(r.updated)}`);
    }
    console.log(summary);
  }
  process.exit(0);
}

if (opt.mode === "check") {
  const ref = "safe";   // local branch, never pushed (0102-A) — read directly, no fetch
  const dirName = refLedgerDirName(ref);
  if (!dirName) die(`no safe record on the local '${ref}' branch (has any write run yet?)`);
  const show = git(["show", `${ref}:${dirName}/locks/${opt.lock}.lock.json`], callerCwd);
  if (show.code !== 0) die(`lock '${opt.lock}' not found on ${ref}`);
  const cur = JSON.parse(show.out);
  if (opt.fence === undefined) {
    console.log(`${opt.lock}: state=${cur.state} holder=${cur.holder ?? "-"} fence=${cur.fence} expires=${cur.expires ?? "-"}` +
      (cur.state === "suspect" ? ` suspect_since=${cur.suspect_since} by=${cur.suspect_by}` : ""));
    process.exit(0);
  }
  // The revived-holder drill: run this with your recorded fence BEFORE any DDL or release.
  const want = Number(opt.fence);
  if (cur.holder === agentId && cur.state === "held" && Number(cur.fence) === want) {
    console.log(`HELD-BY-YOU fence=${want}`);
    process.exit(0);
  }
  console.log(`LOST (holder=${cur.holder ?? "-"} state=${cur.state} fence ${want}->${cur.fence})`);
  process.exit(3);
}

// Default coordination worktree: prefer `_safe` (new), then read-both with the existing `_ledger`,
// then the legacy `_hub` — each accepted with a warning. A brand-new worktree defaults to `_safe`.
function defaultSafeWorktree() {
  const wtRoot = path.join(path.dirname(mainCloneDir), `${mainRepoName}-worktrees`);
  const safe = path.join(wtRoot, "_safe");
  if (fs.existsSync(safe)) return safe;
  const ledger = path.join(wtRoot, "_ledger");
  if (fs.existsSync(ledger)) {
    console.error("safe-write: _ledger worktree detected — rename it to _safe when convenient");
    return ledger;
  }
  const legacy = path.join(wtRoot, "_hub");
  if (fs.existsSync(legacy)) {
    console.error("safe-write: legacy _hub worktree detected — rename it to _safe when convenient");
    return legacy;
  }
  return safe;   // new worktrees → _safe
}
const safeWt = process.env.SAFE_WORKTREE || process.env.LEDGER_WORKTREE || process.env.HUB_WORKTREE || defaultSafeWorktree();

// 0102-A: the raw safe lives on a dedicated, never-pushed LOCAL `safe` branch, and the `_safe`
// worktree is checked out ON that branch. Create it once per repo, reuse it forever after:
//   - worktree dir already there            -> reuse as-is (it's on `safe`).
//   - dir missing, `safe` branch exists     -> `git worktree add <path> safe`  (re-attach).
//   - neither                               -> `git worktree add -B safe <path> <base>`
//     branched off the base branch so it SHARES history (blob/fence preservation for any prior
//     committed record + a legacy `.ledger/ -> .safe/` git mv), then simply never pushed.
// `-B` is only ever used on the no-branch path, so it never resets an existing `safe`. Run from the
// main clone (worktree add is a clone-level op; a sibling worktree as cwd is fine). Read-only modes
// (--inbox/--check) already returned above and never reach this — they only read the `safe` ref.
//
// Cold-start race: creation runs BEFORE the .write-lock (the lock dir lives INSIDE this worktree, so
// it cannot guard the worktree's own creation). On a fresh repo, N concurrent first-writers all try
// `worktree add` at once; git serializes the ref/worktree creation itself (one winner, the rest fail
// "already exists" / "reference already exists"). That is NOT an error here — the loser just reuses
// what the winner created. "Ready" means the record dir (.safe / .ledger / .agents-hub) is actually
// checked out in the worktree, not merely that the directory exists — a racer who peeks the instant
// after the winner's `mkdir` but before its checkout must keep waiting, not proceed on an empty tree.
const worktreeHasRecord = () =>
  fs.existsSync(safeWt) &&
  [".safe", ".ledger", ".agents-hub"].some((d) => fs.existsSync(path.join(safeWt, d)));
function ensureSafeWorktree() {
  for (let attempt = 0; attempt < 10; attempt++) {
    if (worktreeHasRecord()) return;                       // ready — created+checked-out (by us or a racer)
    if (!fs.existsSync(safeWt)) {
      fs.mkdirSync(path.dirname(safeWt), { recursive: true });
      const hasBranch = git(["rev-parse", "--verify", "--quiet", "refs/heads/safe"], mainCloneDir).code === 0;
      const add = hasBranch
        ? git(["worktree", "add", safeWt, "safe"], mainCloneDir)
        : git(["worktree", "add", "-B", "safe", safeWt, base], mainCloneDir);
      if (add.code === 0 && worktreeHasRecord()) return;
      if (add.code !== 0) git(["worktree", "prune"], mainCloneDir);  // clear a half-registered entry from a lost race
    }
    spawnSync("node", ["-e", "setTimeout(()=>{},150)"]);   // brief portable backoff, then re-check readiness
  }
  if (worktreeHasRecord()) return;
  die(`could not create/populate the _safe worktree at ${safeWt} (concurrent create race did not settle)`);
}
ensureSafeWorktree();

// Read-both, write-new: prefer .safe, then .ledger, then a legacy .agents-hub (ONE warning).
// A half-migrated repo (both .safe and .ledger present) → manual resolution, same discipline as the
// older .ledger/.agents-hub both-exist guard. --migrate-* is the one mode allowed to see both (it
// re-checks fresh state under the write-lock).
function resolveSafeDir(rootAbs) {
  const hasSafe = fs.existsSync(path.join(rootAbs, ".safe"));
  const hasLedger = fs.existsSync(path.join(rootAbs, ".ledger"));
  const hasLegacy = fs.existsSync(path.join(rootAbs, ".agents-hub"));
  if (hasSafe && hasLedger) {
    if (opt.mode !== "migrate") die("both .safe and .ledger exist (half-migrated) — resolve manually");
    return ".safe";     // lock placement only; the migrate branch dies "half-migrated" on fresh state
  }
  if (hasSafe) return ".safe";
  if (hasLedger && hasLegacy) {
    if (opt.mode !== "migrate") die("both .ledger and .agents-hub exist — resolve manually");
    return ".ledger";   // lock placement only; the migrate branch dies "half-migrated" on fresh state
  }
  if (hasLedger) return ".ledger";
  if (hasLegacy) {
    if (opt.mode !== "migrate")
      console.error("safe-write: legacy .agents-hub detected — run `node bin/ledger-write.mjs --migrate-legacy`");
    return ".agents-hub";
  }
  return null;
}
const safeDirName = resolveSafeDir(safeWt);
if (!safeDirName) die(`_ledger worktree not found at ${safeWt} (no .ledger/ inside)`);

const lockTimeoutMs = Number(process.env.LOCK_TIMEOUT || 30) * 1000;
let writeLockDir = path.join(safeWt, safeDirName, ".write-lock");   // a DIRECTORY (atomic mkdir)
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

const safeDir = path.join(safeWt, safeDirName);
const agentFile = (id) => {
  const dir = path.join(safeDir, "agents");
  const hit = fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => f.startsWith(id + "-") && f.endsWith(".json")) : null;
  return hit ? path.join(dir, hit) : null;
};

// G7: stage by name, then DISTINGUISH "nothing to commit" (git diff --cached --quiet → 0, return
// false) from a real commit failure (hook, unset identity, …) which must hard-die — a silently
// dropped Ledger write is corruption.
function stageAndCommit(paths, message) {
  if (!paths.length) die("nothing to stage");
  if (!message) die("no commit message");
  const add = git(["add", ...paths], safeWt);
  if (add.code !== 0) die("git add failed: " + add.err);
  if (git(["diff", "--cached", "--quiet"], safeWt).code === 0) return false;  // genuinely nothing staged
  const ci = git(["commit", "-q", "-m", message, "-m", TRAILER], safeWt);
  if (ci.code !== 0) die("git commit failed: " + (ci.err || ci.out));
  return true;
}

// Local-branch model (0101-B): the write-lock serializes every writer on this machine and the
// `_safe` worktree is checked out ON the `safe` branch, so under the lock the working tree is at
// the branch tip by construction — there is no remote race to replay. A write is just: stage the
// named paths, commit on `safe`. Never fetch/reset/push: `safe` is local and never published.
function commitLocal(paths, message) {
  if (!stageAndCommit(paths, message)) { console.log("safe-write: nothing to commit"); return; }
}

// ---- mutations (each runs against the FRESH committed state and is safe to re-run) ----
// A mutation returns null (validated no-op, nothing to commit) or
// { paths: [...], message: "...", success?: () => void }  — success runs only after the push landed.

// Snapshot of the caller's local beacon mirror — embedded in lock files so a claimant can tell
// "a migration legitimately taking a while" from "hung" without opening the holder's agent file.
function localBeaconSnapshot() {
  const name = process.env.BEACON_FILE || ".agent-beacon.local.json";
  const src = path.isAbsolute(name) ? name : path.join(callerCwd, name);
  if (!fs.existsSync(src)) return null;
  try {
    const b = readJSON(src);
    return { phase: b.phase ?? null, step: b.step ?? null, expected_done_by: b.expected_done_by ?? null };
  } catch { return null; }
}

const lockPath = (name) => path.join(safeDir, "locks", `${name}.lock.json`);
function listLocks() {
  const dir = path.join(safeDir, "locks");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".lock.json")).map((f) => path.join(dir, f));
}

const resumeMirrorPath = () => {
  const name = process.env.RESUME_FILE || ".agent-resume.local.json";
  return path.isAbsolute(name) ? name : path.join(callerCwd, name);
};

function mutBeacon() {
  if (!agentId) die("--beacon needs AGENT_ID");
  const af = agentFile(agentId);
  if (!af) die(`agent file for ${agentId} not found in ${safeDir}/agents/`);
  const localBeaconName = process.env.BEACON_FILE || ".agent-beacon.local.json";
  const src = path.isAbsolute(localBeaconName) ? localBeaconName : path.join(callerCwd, localBeaconName);
  if (!fs.existsSync(src)) die(`local beacon ${localBeaconName} not found at ${src}`);
  const beacon = readJSON(src);
  const agent = readJSON(af);
  // D2: fold the resume mirror in the same commit (the successor's compact state).
  let resume = null;
  if (fs.existsSync(resumeMirrorPath())) {
    try { resume = readJSON(resumeMirrorPath()); } catch { die(`resume mirror ${resumeMirrorPath()} is not valid JSON`); }
  }
  // I2 epoch guard: a fold whose local epoch lags the committed one is a zombie session writing
  // over its replacement — stop WITHOUT committing. Local epoch: --epoch, else the beacon/resume
  // mirror's `epoch`. Unknown locally or uncommitted remotely → guard is skipped (pre-epoch files).
  const localEpoch = opt.epoch !== undefined ? Number(opt.epoch)
    : (beacon.epoch ?? (resume && resume.epoch) ?? null);
  if (localEpoch !== null && agent.epoch !== undefined && agent.epoch !== null && Number(agent.epoch) !== Number(localEpoch))
    die(`EPOCH-MISMATCH — committed epoch ${agent.epoch} != local ${localEpoch}; another session claimed ${agentId}. Stop and escalate, do not fold.`, 4);
  if (resume) {
    const r = { ...resume };
    delete r.epoch;                      // epoch lives top-level in the agent file
    agent.resume = r;
  }
  if (beacon.last_heartbeat) agent.last_heartbeat = beacon.last_heartbeat;
  // G10: `last_heartbeat` lives at the agent file's top level only — strip the embedded copy.
  const embedded = { ...beacon };
  delete embedded.last_heartbeat;
  delete embedded.epoch;                 // same: top-level field, not beacon payload
  agent.beacon = embedded;
  writeJSON(af, agent);
  const paths = [af];
  // G6: a fold refreshes the holder liveness fields of every lock THIS agent holds, same commit —
  // claimants judge holder liveness from the lock file without opening the agent file.
  for (const lf of listLocks()) {
    let lock;
    try { lock = readJSON(lf); } catch { continue; }
    if (lock.holder !== agentId || lock.state !== "held") continue;
    lock.holder_last_heartbeat = nowISO();
    lock.holder_beacon = { phase: embedded.phase ?? null, step: embedded.step ?? null, expected_done_by: embedded.expected_done_by ?? null };
    writeJSON(lf, lock);
    paths.push(lf);
  }
  return {
    paths, message: opt.message || `ledger(${agentId}): beacon update`,
    // The fold IS the triage cadence: after every successful fold, print the machine-made INBOX
    // summary so the agent cannot miss a waiting thread.
    success: () => console.log(localInboxSummary(agentId)),
  };
}

function localInboxSummary(id) {
  const tdir = path.join(safeDir, "threads");
  const { summary } = scanInbox(id,
    () => (fs.existsSync(tdir) ? fs.readdirSync(tdir) : []),
    (f) => fs.readFileSync(path.join(tdir, f), "utf8"));
  return summary;
}

function mutAcquire() {
  if (!agentId) die("--acquire-lock needs AGENT_ID");
  const locksDir = path.join(safeDir, "locks");
  fs.mkdirSync(locksDir, { recursive: true });
  const lf = lockPath(opt.lock);
  let fence = 0;
  if (fs.existsSync(lf)) {
    const cur = readJSON(lf);
    if (cur.state !== "released")
      die(`lock '${opt.lock}' already held by ${cur.holder} (state=${cur.state}, fence ${cur.fence}) — probe liveness or negotiate:\n` +
          `  node ~/.claude/skills/traktor/bin/ledger-write.mjs --send ${cur.holder} --topic lock-eta --message "ETA on lock '${opt.lock}'? I need it for <why>"`);
    fence = cur.fence || 0;
  }
  fence += 1;
  const t = nowISO();
  // G1: expires = acquired + TTL — the orchestrator-down backstop (never the primary detector).
  const ttlMin = Number(opt.ttl ?? process.env.SAFE_LOCK_TTL_MIN ?? process.env.LEDGER_LOCK_TTL_MIN ?? process.env.HUB_LOCK_TTL_MIN ?? 30);
  const expires = new Date(Date.now() + ttlMin * 60000).toISOString().replace(/\.\d{3}Z$/, "Z");
  // G2: holder_branch / holder_last_commit from the caller's repo — the most-trusted liveness probe
  // (`git log -1 <holder_branch>`) must have something to probe.
  const hb = git(["rev-parse", "--abbrev-ref", "HEAD"], callerCwd);
  const hc = git(["rev-parse", "--short", "HEAD"], callerCwd);
  writeJSON(lf, {
    holder: agentId, reason: opt.reason || "", acquired: t, expires, state: "held",
    holder_branch: hb.code === 0 ? hb.out : null, holder_last_commit: hc.code === 0 ? hc.out : null,
    holder_last_heartbeat: t, holder_beacon: localBeaconSnapshot(),
    fence, suspect_since: null, suspect_by: null,
    taken_over_from: null, taken_over_by: null, takeover_reason: null,
    takeover_observer: null, takeover_at: null,
  });
  return {
    paths: [lf], message: `ledger(${agentId}): acquire lock ${opt.lock} (fence ${fence})`,
    success: () => console.log(`ACQUIRED fence=${fence} expires=${expires}`),   // caller records the fence in .agent-session.md
  };
}

function mutRelease() {
  if (!agentId) die("--release-lock needs AGENT_ID");
  const lf = lockPath(opt.lock);
  if (!fs.existsSync(lf)) die(`lock '${opt.lock}' not held`);
  const cur = readJSON(lf);
  if (cur.holder !== agentId) die(`you (${agentId}) are not the holder (${cur.holder}) — refusing to release`);
  // Write a "released" tombstone that PRESERVES the fence — do NOT rm, or the fence history is lost
  // and a revived stale holder with an old fence could match a future acquire's fence. Monotonicity
  // of the fencing token must hold across the whole life of the resource.
  writeJSON(lf, { ...cur, holder: null, state: "released", holder_beacon: null, suspect_since: null, suspect_by: null });
  return { paths: [lf], message: `ledger(${agentId}): release lock ${opt.lock} (fence ${cur.fence})` };
}

// G3: the documented claimant action — mark a held lock suspect and start the grace clock. Any
// agent may do it; takeover (--reclaim-lock) is gated on this state + the grace.
function mutSuspect() {
  if (!agentId) die("--suspect-lock needs AGENT_ID");
  const lf = lockPath(opt.lock);
  if (!fs.existsSync(lf)) die(`lock '${opt.lock}' not present`);
  const cur = readJSON(lf);
  if (cur.state === "released") die(`lock '${opt.lock}' is released — nothing to suspect`);
  if (cur.holder === agentId) die(`you (${agentId}) are the holder — release it, don't suspect yourself`);
  if (cur.state === "suspect") {
    // Idempotent: the grace deadline counts from the FIRST recorded suspicion — never reset it.
    console.log(`already suspect since ${cur.suspect_since} (by ${cur.suspect_by}) — grace clock unchanged`);
    return null;
  }
  if (cur.state !== "held") die(`lock '${opt.lock}' in unexpected state '${cur.state}'`);
  cur.state = "suspect";
  cur.suspect_since = nowISO();
  cur.suspect_by = agentId;
  writeJSON(lf, cur);
  return {
    paths: [lf], message: `ledger(${agentId}): mark lock ${opt.lock} suspect (holder ${cur.holder})`,
    success: () => console.log(`SUSPECT since=${cur.suspect_since} — reclaim allowed after the grace (default 300s)`),
  };
}

function mutReclaim() {
  if (!opt.dead) die("--reclaim-lock needs --dead-holder");
  const lf = lockPath(opt.lock);
  if (!fs.existsSync(lf)) die(`lock '${opt.lock}' not present`);
  const cur = readJSON(lf);
  if (cur.holder !== opt.dead) die(`lock '${opt.lock}' holder is ${cur.holder}, not the claimed dead holder ${opt.dead} — aborting (race)`);
  const graceS = Number(opt.grace ?? process.env.SAFE_TAKEOVER_GRACE ?? process.env.LEDGER_TAKEOVER_GRACE ?? process.env.HUB_TAKEOVER_GRACE ?? 300);
  const claimant = agentId || "traktor";
  if (!opt.force) {
    // G4: structural backstops, re-validated on the freshest committed state (and re-run on every
    // push retry — a takeover that stopped validating must die, not land).
    if (cur.state !== "suspect")
      die(`reclaim requires state=suspect — run --suspect-lock ${opt.lock} first, then wait the grace (${graceS}s). ` +
          `--force only with explicit user approval (e.g. TTL long expired).`);
    const since = Date.parse(cur.suspect_since || "");
    if (!Number.isFinite(since)) die(`lock '${opt.lock}' is suspect but suspect_since is unreadable — resolve manually`);
    const elapsed = Math.floor((Date.now() - since) / 1000);
    if (elapsed < graceS) die(`grace not elapsed — suspect for ${elapsed}s of ${graceS}s (since ${cur.suspect_since})`);
    // False-alarm restore: the holder heartbeated within the grace window → it is alive. Restore
    // state=held as our own commit and abort the takeover.
    const hbAt = Date.parse(cur.holder_last_heartbeat || "");
    if (Number.isFinite(hbAt) && Date.now() - hbAt < graceS * 1000) {
      const restored = { ...cur, state: "held", suspect_since: null, suspect_by: null };
      writeJSON(lf, restored);
      return {
        paths: [lf],
        message: `ledger(${claimant}): false alarm — holder ${cur.holder} heartbeat fresh, lock ${opt.lock} restored to held`,
        success: () => die(`holder ${cur.holder} shows a fresh heartbeat — false alarm; lock '${opt.lock}' restored to held`),
      };
    }
  }
  const fence = (cur.fence || 0) + 1;
  // Structural takeover. Bump the fence and leave a "released" tombstone carrying the NEW fence
  // (not rm) so the fencing token stays monotonic and a revived holder sees fence moved past its
  // own. A claimant then acquires fresh (fence+1 again).
  writeJSON(lf, {
    ...cur, holder: null, state: "released", fence, holder_beacon: null,
    suspect_since: null, suspect_by: null,
    taken_over_from: opt.dead, taken_over_by: claimant,
    takeover_reason: opt.reason || "dead holder",                 // G5: documented field name
    takeover_observer: claimant, takeover_at: nowISO(),
  });
  return {
    paths: [lf], message: `ledger(${claimant}): reclaim lock ${opt.lock} from dead ${opt.dead} (fence ${fence})`,
    success: () => console.log(`RECLAIMED fence=${fence}`),
  };
}

// ---- messaging (durable git threads, D7) ----
const threadsDir = () => path.join(safeDir, "threads");
const fmtTs = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
};

function setFmField(text, key, value) {
  const fmMatch = text.match(/^---\r?\n[\s\S]*?\r?\n---/);
  if (!fmMatch) die("thread file has no frontmatter");
  let fm = fmMatch[0];
  const re = new RegExp(`^${key}:.*$`, "m");
  fm = re.test(fm) ? fm.replace(re, `${key}: ${value}`) : fm.replace(/\r?\n---$/, `\n${key}: ${value}\n---`);
  return text.slice(0, fmMatch.index) + fm + text.slice(fmMatch.index + fmMatch[0].length);
}
function appendSection(text, author, body) {
  if (!text.endsWith("\n")) text += "\n";
  return text + `\n## ${author} @ ${nowISO()}\n\n${body}\n`;
}
function holdsAnyLock(id) {
  for (const lf of listLocks()) {
    try {
      const lock = readJSON(lf);
      if (lock.holder === id && (lock.state === "held" || lock.state === "suspect"))
        return path.basename(lf).replace(/\.lock\.json$/, "");
    } catch { /* unreadable lock — ignore */ }
  }
  return null;
}
// Same-commit block bundle: status + blocked_on + blocked_since can never drift apart (and a
// blocked sender holding a lock is refused — "never block on a thread while holding a lock").
function applyBlockBundle(from, tid, to, paths) {
  const af = agentFile(from);
  if (!af) die(`--block needs your agent file — senders without one (user, traktor) cannot block`);
  const held = holdsAnyLock(from);
  if (held) die(`--block refused — you hold lock '${held}'; never block on a thread while holding a lock (release it first)`);
  const agent = readJSON(af);
  agent.status = to === "broadcast" ? "broadcasting_help" : "waiting_for_agent";
  agent.blocked_on = { type: "agent", ref: tid };
  agent.blocked_since = nowISO();
  writeJSON(af, agent);
  if (!paths.includes(af)) paths.push(af);
}

function mutSend() {
  const from = agentId;
  if (!from) die("--send needs a sender — set AGENT_ID or run from a worktree with .agent-session.md");
  const to = opt.to;
  if (!to) die("--send needs an addressee");
  if (to === "user") die("'user' is a sender, not an addressee — reach the user via human-escalations/ and the status table");
  if (to !== "broadcast" && to !== "traktor" && !agentFile(to)) die(`unknown addressee '${to}' — no agents/${to}-*.json (use an agent id, 'traktor', or 'broadcast')`);
  if (!opt.topic) die("--send needs --topic");
  if (!/^[a-z0-9]+(-[a-z0-9]+){0,3}$/.test(opt.topic)) die(`--topic must be 1-4 kebab words (got '${opt.topic}')`);
  if (!opt.message) die("--send needs --message (use '-' for stdin)");
  if (opt.onBehalfOf && (opt.onBehalfOf !== "user" || from !== "traktor"))
    die("--on-behalf-of user is Traktor-relay provenance only (sender must be traktor)");
  fs.mkdirSync(threadsDir(), { recursive: true });
  const paths = [];
  let tid, message;
  // An open thread of yours on this topic to the same addressee → append, don't fork the discussion.
  const existing = fs.readdirSync(threadsDir())
    .filter((f) => f.endsWith(`-${from}-asks-${to}-${opt.topic}.md`))
    .sort().reverse()
    .find((f) => {
      try { return parseThread(fs.readFileSync(path.join(threadsDir(), f), "utf8")).fm.status === "open"; }
      catch { return false; }
    });
  if (existing) {
    tid = existing.replace(/\.md$/, "");
    const tf = path.join(threadsDir(), existing);
    let text = fs.readFileSync(tf, "utf8");
    text = appendSection(text, from, opt.message);
    text = setFmField(text, "updated", nowISO());
    fs.writeFileSync(tf, text);
    paths.push(tf);
    message = `ledger(${from}): follow-up in ${tid}`;
  } else {
    tid = `${fmtTs(new Date())}-${from}-asks-${to}-${opt.topic}`;
    const tf = path.join(threadsDir(), `${tid}.md`);
    if (fs.existsSync(tf)) die(`thread ${tid} already exists (and is not open) — use --reply ${tid}`);
    const t = nowISO();
    const fmLines = [
      "---", `id: ${tid}`, `opened_by: ${from}`, `addressed_to: ${to}`, "status: open",
      `created: ${t}`, `updated: ${t}`, `tags: [${opt.topic}]`,
    ];
    if (opt.onBehalfOf) fmLines.push(`on_behalf_of: ${opt.onBehalfOf}`);
    fmLines.push("---");
    fs.writeFileSync(tf, fmLines.join("\n") + `\n\n## ${from} @ ${t}\n\n${opt.message}\n`);
    paths.push(tf);
    message = `ledger(${from}): open thread with ${to} re ${opt.topic}`;
    // Same commit: track the thread in the sender's own agent file. Senders without an agent file
    // (user, traktor) simply skip this — the thread itself is the record.
    const af = agentFile(from);
    if (af) {
      const agent = readJSON(af);
      agent.open_threads = Array.isArray(agent.open_threads) ? agent.open_threads : [];
      if (!agent.open_threads.includes(tid)) agent.open_threads.push(tid);
      writeJSON(af, agent);
      paths.push(af);
    }
  }
  if (opt.block) applyBlockBundle(from, tid, to, paths);
  return { paths, message, success: () => console.log(`SENT ${tid}`) };
}

function mutReply() {
  const from = agentId;
  if (!from) die("--reply needs a sender — set AGENT_ID or run from a worktree with .agent-session.md");
  if (!opt.message) die("--reply needs --message (use '-' for stdin)");
  if ([opt.resolve, opt.redirect, opt.reopen].filter(Boolean).length > 1) die("--resolve / --redirect / --reopen are mutually exclusive");
  const tid = opt.thread.replace(/\.md$/, "");
  const tf = path.join(threadsDir(), `${tid}.md`);
  if (!fs.existsSync(tf)) die(`thread ${tid} not found in ${threadsDir()}`);
  let text = fs.readFileSync(tf, "utf8");
  const { fm } = parseThread(text);
  // Permission set — the single-writer rule, enforced in code: opener, addressee, redirected_to,
  // broadcast self-claim, or traktor (the documented deadlock-break allowance).
  const permitted = from === fm.opened_by || fm.addressed_to === from || fm.addressed_to === "broadcast"
    || fm.redirected_to === from || from === "traktor";
  if (!permitted) die(`you (${from}) are neither opener nor addressee of ${tid} — open your own thread`);
  if (opt.reopen && from !== fm.opened_by && from !== "traktor") die(`--reopen is the opener's call (opener: ${fm.opened_by})`);
  text = appendSection(text, from, opt.message);
  text = setFmField(text, "updated", nowISO());
  if (opt.resolve) text = setFmField(text, "status", "resolved");
  if (opt.reopen) text = setFmField(text, "status", "open");
  if (opt.redirect) text = setFmField(text, "redirected_to", opt.redirect);
  fs.writeFileSync(tf, text);
  const paths = [tf];
  // The opener resolving its own thread clears the whole block bundle in the same commit.
  if (opt.resolve && from === fm.opened_by) {
    const af = agentFile(from);
    if (af) {
      const agent = readJSON(af);
      if (Array.isArray(agent.open_threads)) agent.open_threads = agent.open_threads.filter((t) => t !== tid);
      if (agent.blocked_on && agent.blocked_on.ref === tid) {
        agent.blocked_on = null;
        agent.blocked_since = null;
        agent.status = "working";
      }
      writeJSON(af, agent);
      paths.push(af);
    }
  }
  return { paths, message: `ledger(${from}): reply in ${tid}` };
}

// I2: the incarnation fence. Claiming an identity is an in-lock CAS on the committed epoch — the
// resume brief carries the epoch to claim; whoever CASes first IS the agent, the loser stops.
function mutClaim() {
  if (opt.epoch === undefined) die("--claim needs --epoch <expected>");
  const af = agentFile(opt.claim);
  if (!af) die(`agent file for ${opt.claim} not found in ${safeDir}/agents/`);
  const agent = readJSON(af);
  const committed = Number(agent.epoch ?? 0);
  if (committed !== Number(opt.epoch))
    die(`EPOCH-MOVED — committed epoch is ${committed}, you expected ${opt.epoch}; another session already claimed ${opt.claim}. Stop.`, 4);
  agent.epoch = committed + 1;
  agent.status = "booting";
  if (agent.beacon && typeof agent.beacon === "object") agent.beacon.phase = "booting";
  writeJSON(af, agent);
  return {
    paths: [af], message: `ledger(${opt.claim}): claim epoch ${agent.epoch}`,
    success: () => console.log(`CLAIMED epoch=${agent.epoch}`),   // rewrite .agent-session.md with this
  };
}

// D3: fold the Traktor's run mirror into .ledger/run.json — single writer, label-fenced, with the
// I1 CAS takeover as the ONLY way to adopt someone else's run (I4: any successor's first write).
function mutRun() {
  if (agentId !== "traktor") die("--run requires AGENT_ID=traktor (run.json has one writer)");
  const name = process.env.RUN_FILE || ".traktor-run.local.json";
  const src = path.isAbsolute(name) ? name : path.join(callerCwd, name);
  if (!fs.existsSync(src)) die(`run mirror ${name} not found at ${src}`);
  const mirror = readJSON(src);
  const myLabel = mirror.traktor && mirror.traktor.session_label;
  if (!myLabel) die("run mirror has no traktor.session_label");
  const rj = path.join(safeDir, "run.json");
  const committed = fs.existsSync(rj) ? readJSON(rj) : null;
  const committedLabel = committed && committed.traktor && committed.traktor.session_label;
  const out = { ...mirror, updated: nowISO(), traktor: { ...mirror.traktor } };
  let message = `ledger(traktor): run fold (${myLabel})`;
  if (committedLabel && committedLabel !== myLabel) {
    if (!opt.takeover)
      die(`run.json belongs to session '${committedLabel}' (you are '${myLabel}') — a live Traktor may exist. ` +
          `Takeover: --run --takeover --predecessor '${committedLabel}' (I1; verify deadness first)`);
    // I1 CAS, re-validated on the freshest committed state on every push re-run: the label must
    // still be the predecessor we observed, and the predecessor must still look dead.
    if (committedLabel !== opt.predecessor)
      die(`takeover CAS failed — committed session_label is '${committedLabel}', not your --predecessor '${opt.predecessor}' (another successor won the race?)`);
    const deadMin = Number(process.env.SAFE_THREADMILL_DEAD_MIN || process.env.SAFE_TRAKTOR_DEAD_MIN || process.env.LEDGER_TRAKTOR_DEAD_MIN || process.env.HUB_TRAKTOR_DEAD_MIN || 15);
    const freshest = Math.max(
      Date.parse((committed.traktor && committed.traktor.last_monitor_pass) || "") || 0,
      Date.parse((committed.traktor && committed.traktor.takeover_at) || "") || 0,
    );
    if (!opt.force && freshest && Date.now() - freshest < deadMin * 60000)
      die(`takeover refused — '${committedLabel}' showed activity ${Math.round((Date.now() - freshest) / 60000)}m ago ` +
          `(< T_traktor_dead ${deadMin}m). It may be alive. --force only with explicit user confirmation.`);
    out.traktor.predecessor = opt.predecessor;
    out.traktor.takeover_at = nowISO();
    message = `ledger(traktor): takeover from '${opt.predecessor}' (${myLabel})`;
  } else if (committed && committed.traktor) {
    // Normal fold: preserve takeover audit fields the mirror may not carry.
    if (out.traktor.predecessor === undefined) out.traktor.predecessor = committed.traktor.predecessor ?? null;
    if (out.traktor.takeover_at === undefined) out.traktor.takeover_at = committed.traktor.takeover_at ?? null;
  }
  writeJSON(rj, out);
  return { paths: [rj], message, success: () => console.log(opt.takeover && committedLabel && committedLabel !== myLabel ? `TOOK-OVER from ${opt.predecessor}` : `RUN-FOLDED ${myLabel}`) };
}

function runMutation() {
  if (opt.mode === "beacon") return mutBeacon();
  if (opt.mode === "acquire") return mutAcquire();
  if (opt.mode === "release") return mutRelease();
  if (opt.mode === "suspect") return mutSuspect();
  if (opt.mode === "reclaim") return mutReclaim();
  if (opt.mode === "send") return mutSend();
  if (opt.mode === "reply") return mutReply();
  if (opt.mode === "claim") return mutClaim();
  if (opt.mode === "run") return mutRun();
  die("unhandled mode: " + opt.mode);
}

await withLock(async () => {
  if (opt.mode === "stage") {
    // Local-branch model: the lock serializes writers and the `_safe` worktree is at the `safe` tip
    // by construction — no fetch/reset/push. Run the edit in-place, stage the named paths, commit.
    if (!opt.editCmd) die("--stage needs --edit-cmd");
    if (!opt.stage) die("--stage needs paths");
    const r = spawnSync(opt.editCmd, { cwd: safeWt, shell: true, stdio: "inherit", env: { ...process.env, CALLER_CWD: callerCwd } });
    if ((r.status ?? 1) !== 0) die("edit-cmd failed");
    const paths = opt.stage.split(",").map((s) => s.trim()).filter(Boolean);
    commitLocal(paths, opt.message);
    return;
  }

  if (opt.mode === "migrate") {
    // One-time directional rename, decided on the FRESH in-lock state of the local `safe` branch.
    // Direction set by the flag: --migrate-legacy (.agents-hub -> .ledger) or --migrate-ledger
    // (.ledger -> .safe). Both share this block; only the dir names differ. OPT-IN only — never
    // auto-runs, so a half-finished old run is never forced to migrate mid-flight.
    const from = opt.migrateFrom, to = opt.migrateTo; // always set by --migrate-legacy / --migrate-ledger
    const fromAbs = path.join(safeWt, from);
    const toAbs = path.join(safeWt, to);
    const hasFrom = fs.existsSync(fromAbs);
    const hasTo = fs.existsSync(toAbs);
    if (hasFrom && hasTo) die(`half-migrated — both ${to} and ${from} exist; resolve manually`);
    if (!hasFrom && hasTo) { console.log(`safe-write: already migrated (${to}/ present) — nothing to do`); return; }
    if (!hasFrom) die(`nothing to migrate — no ${from} in ${safeWt}`);

    // git mv preserves blobs — lock fences and thread history survive the rename.
    const mv = git(["mv", from, to], safeWt);
    if (mv.code !== 0) die(`git mv ${from} ${to} failed: ` + mv.err);
    // Our held write-lock directory travelled with the rename; release the right path on exit.
    writeLockDir = path.join(toAbs, ".write-lock");

    // Literal-substring sweep `<from>/` -> `<to>/` over the record's own text files.
    const fromSlash = from + "/", toSlash = to + "/";
    const changed = [];
    const sweepFile = (abs) => {
      let text;
      try { text = fs.readFileSync(abs, "utf8"); } catch { return; }
      if (!text.includes(fromSlash)) return;
      fs.writeFileSync(abs, text.split(fromSlash).join(toSlash));
      changed.push(path.relative(safeWt, abs));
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
      sweepTree(path.join(toAbs, t));
    if (changed.length) {
      const add = git(["add", ...changed], safeWt);   // stage by name — never -A
      if (add.code !== 0) die("git add failed: " + add.err);
    }

    const msg = `ledger(${agentId || "traktor"}): migrate ${from} -> ${to} (one-time rename)`;
    const ci = git(["commit", "-q", "-m", msg, "-m", TRAILER], safeWt);
    if (ci.code !== 0) die("commit failed: " + ci.err);
    // Local `safe` branch — the commit IS the durable record; never pushed.
    console.log(`MIGRATED ${from} -> ${to}${changed.length ? ` (swept ${changed.length} file(s))` : ""}`);
    console.log(`NOT done here: docs/handoffs and field.yml comments may still say ${from} — the Traktor sweeps those.`);
    return;
  }

  // The helper's own JSON mutations (--beacon, lock modes, messaging/run). Local-branch model
  // (0101-B): the `.write-lock` serializes every writer on this machine and the `_safe` worktree is
  // checked out ON `safe`, so under the lock the working tree IS the branch tip — there is no remote
  // to advance past us, hence no non-fast-forward to replay and no reset/rerun loop. The mutation
  // reads fresh state straight from that tree, validates (dies on refusal), stages by name, commits.
  const m = runMutation();                       // dies on refusal; null = validated no-op
  if (!m) return;
  if (!stageAndCommit(m.paths, m.message)) {
    console.log("safe-write: nothing to commit");
    if (m.success) m.success();
    return;
  }
  if (m.success) m.success();
});
