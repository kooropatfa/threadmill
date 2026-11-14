#!/usr/bin/env node
// safe-write.mjs — the single, lock-guarded path for ALL writes to the safe (.safe/, legacy
// .ledger/). Portable: macOS + Linux + Windows (pure Node — no jq, no flock, no bash). Reading the
// safe directly (the `_safe` coordination worktree, or `git show <ref>:…`) is fine; every WRITE
// goes through here.
//
// LOCAL-FIRST SUBSTRATE + OPTIONAL REMOTE MIRROR (decisions 0101-B/0102-A + 1302/1303/1304; design:
// docs/rfcs/2026-07-11-safe-push-design.md). The git tier is written on a dedicated LOCAL branch
// (`safe`) through the `_safe` worktree, forked from the run's base branch. A run NEVER blocks on
// the network. `safe.push` is one opt-in boolean that adds a MIRROR step after each successful
// local commit; it defaults OFF (absent block or key = off), and multi-machine runs REQUIRE it on.
//
// Order: 1) ensure the coordination worktree exists (created once per repo with
// `git worktree add -B safe <path> <base>`, race-safe, reused forever after); 2) acquire a cross-OS
// lock (atomic mkdir, with a stale-lock TTL); 3) run the requested mutation, VALIDATED against that
// worktree's fresh in-lock state — no fetch, no reset: under the lock the worktree IS the record's
// tip; 4) `git add` ONLY the named paths (never -A); commit with an optional runtime-supplied
// trailer — THE LOCAL COMMIT IS TRUTH AND LANDS FIRST; 5) with `safe.push` ON only, the MIRROR
// phase: fetch (15s timeout); if behind, reconcile against the fetched remote HEAD — JSON CAS
// mutations are RE-RUN (transform AND validation) against it while single-writer content is carried
// over, `--stage`/`--migrate` content is rebase-replayed — then plain push, never `--force`;
// 6) release. Network failures in the mirror are SOFT (exit 0 + a grep-able one-line marker on
// stderr, retried by the NEXT write); local commit/lock/validation failures stay HARD; a mutation
// that no longer validates against the fetched remote HEAD is a COORDINATION loss and dies.
// Markers: MIRROR-PENDING (unreachable/budget), MIRROR-BEHIND (contention), MIRROR-DIVERGED
// (operator attention), PROVISIONAL (cross-machine-critical op confirmed locally only).
//
// Modes:
//   --stage "p1,p2,..." --edit-cmd "<shell>" --message "<msg>"
//                     general write: run <shell> in _safe (it mutates the named paths), stage them, commit
//                     A path may be as coarse as the whole record dir, but NO path — coarse or
//                     explicit — can stage this writer's own `<SAFE>/.write-lock/` (backlog
//                     20260909-2200; see the block beside withLock()).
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
//                     fold the orchestrator's local run mirror (.threadmill-run.local.json, or
//                     RUN_FILE) into .safe/run.json. Requires AGENT_ID=threadmill — run.json has
//                     ONE writer. A committed session_label that isn't yours → die, unless the I1
//                     CAS takeover: the committed label must equal --predecessor AND its
//                     last_monitor_pass/takeover_at must be older than T_threadmill_dead.
//                     --force (explicit user approval only) skips the deadness gate, never the
//                     label CAS. Stamps takeover_at + predecessor.
//   --run --migrate-orch-key
//                     one-time, idempotent migration of a PRE-REBRAND .safe/run.json: renames its
//                     `traktor:` orchestrator block to `threadmill:` in place (values, session
//                     label and takeover audit untouched), or drops the dead alias when both keys
//                     are present. This is the command the legacy-record hard error names. Needs no
//                     run mirror; after it, the normal --run fold proceeds.
//   --run --open <run_id>            (SAFE_BASE REQUIRED — the new run branch)
//                     open a new run in a REUSED record (backlog 20260911-1120). Needs
//                     AGENT_ID=threadmill. Refuses while any agents/*.json is non-terminal, over
//                     uncommitted record edits, and (like every write) in a mid-merge worktree.
//                     Archives the predecessor blob-preserving into
//                     planning/archive/v<N>-<prev_run_id>/{milestones,record/agents}/, writes a fresh
//                     run.json (run_id + base_branch + the record/machine fields; counts and waves
//                     stay the later --run fold's), and resolves every still-open thread one of the
//                     archived run's members opened, with one appended `closed with run <prev>`
//                     line (backlog 20260911-0615) — one commit. Prints `RUN-OPENED <id> on <base>`
//                     (naming any thread it closed), or `RUN-ALREADY-OPEN` when re-run on the run it
//                     already opened.
//   --acquire-lock <name> --reason "<text>" [--ttl <min>]
//                     create locks/<name>.lock.json (refused while held/suspect; expires = acquired+TTL)
//   --release-lock <name>                     released tombstone, fence preserved (only the holder)
//   --suspect-lock <name>                     claimant marks a held lock suspect (starts the grace clock;
//                     idempotent — a second call preserves the FIRST suspect_since)
//   --reclaim-lock <name> --dead-holder <id> [--grace <s>] [--force]
//                     takeover of a dead holder's lock: requires state=suspect + grace elapsed
//                     (default 300s; SAFE_TAKEOVER_GRACE) unless --force; a fresh holder heartbeat
//                     triggers a false-alarm restore instead (state back to held, own commit)
//   --check-lock <name> [--fence <n>]         read-only via `git show` (no write-lock, no worktree):
//                     with --fence, exit 0 `HELD-BY-YOU` iff you hold it at that fence, else exit 3 `LOST`
//   --send <to> --topic <kebab 1-4 words> --message "<text>"|- [--block] [--on-behalf-of user]
//                     open a durable git thread (append when you already have an open one on the
//                     topic). <to> = an agent id, `threadmill`, or `broadcast` — `user` is a SENDER
//                     (AGENT_ID=user), never an addressee; the user's lane back is escalations + the
//                     table. --block additionally sets your status/blocked_on/blocked_since in the
//                     SAME commit; it dies while you hold any lock (never block holding a lock) and
//                     for senders without an agent file (user, threadmill).
//   --reply <thread-id> --message "<text>"|- [--resolve | --redirect <id> | --reopen]
//                     append to a thread you may write to (opener, addressee, redirected_to,
//                     broadcast self-claim, or threadmill). Opener + --resolve also clears its own
//                     open_threads/blocked_on/blocked_since in the same commit. Prints ONE receipt
//                     naming the effect and the thread — REPLIED / RESOLVED / REOPENED /
//                     `REDIRECTED <tid> -> <id>`, plus `(unblocked)` when the block bundle cleared
//                     (backlog 20260808-0600: this path used to land in the record and print
//                     nothing at all).
//   --inbox [<id>] [--json]   read-only via `git show` (no write-lock, no worktree): open threads
//                     addressed to <id> (+ redirected), open broadcasts, own threads waiting >10m
//   --broadcast-save [--targets "id1,id2,…"] [--liveness-min <m>] [--message "<text>"|-]
//                     one-shot: the orchestrator (AGENT_ID=threadmill) going down fans the save signal
//                     (/threadmill-scr) to every LIVE Peasant over all three existing transports — no
//                     new transport. LIVE (decision 0403) = beat-fresh (newest of <id>.jsonl
//                     last-line ts / mtime under T_liveness, --liveness-min, default 10) AND status
//                     not terminal (done/merged/abandoned/idle) AND has an agent file + a beat file
//                     (excludes ephemeral subagents — they have neither — and the orchestrator
//                     itself). --targets overrides enumeration (still filtered to non-terminal with
//                     a beat file). Transports (decision 0402, fast-lane-plus-attention): (a) the
//                     local fast lane — appends one `- <cmd> (hash: <h>)` line to
//                     local_beats_dir/inbox-<id>.md (polled+acked every beat ≤60s); (b) the beat
//                     attention/file-watcher wake — the inbox write is what the watcher-backed poll
//                     trips ≤60s; (c) a durable per-id git thread mirror (generalizes apiCompact's
//                     single-id sendThread to N ids) — one open thread per target on topic `save`
//                     carrying the same command, so a Peasant that restarts mid-broadcast still finds
//                     it. Records the broadcast in broadcast-save/<ts>.json (target ids, thread ids,
//                     ack=false) in ONE git commit. Prints `BROADCAST-SAVE <record-id>
//                     targets=<id,…>` for the caller's bounded-block wait (0401) and resume re-issue
//                     of unacked ids (0404). The bounded-block wait + ack-poll + timeout-record loop
//                     is the CALLER's (f5's SKILL.md going-down instruction); this wire is the
//                     one-shot fan + the durable record it polls.
//   --migrate-legacy  THE canonical one-command migration: renames whichever legacy record dir is
//                     present (.ledger/ or .agents-hub/) to .safe/ — idempotent; git mv, so blobs
//                     (and with them lock fences) survive — plus a literal-substring sweep of
//                     <legacy>/ -> .safe/ inside the record's own text files. This is the exact
//                     command the resolver's hard errors print, so it MUST land on .safe/ in ONE
//                     run from EITHER legacy state; that is why the source dir is auto-detected
//                     rather than fixed by the flag (decision 1204).
//   --migrate-ledger  retained compat alias for the .ledger/ -> .safe/ direction (functional-compat
//                     allowlist, same class as the LEDGER_* env reads). Never advertised in prose —
//                     prefer --migrate-legacy everywhere.
//
// TTL expired and no orchestrator around? Run /threadmill-resume — there is no self-service steal mode.
//
// MOVING THE COORDINATION WORKTREE `_ledger` -> `_safe`: the git RE-REGISTRATION RITUAL.
// (Documented here because this tool is what dies when the ritual is skipped; rr4 executes it
// machine-side, once per repo, as part of the .ledger/ -> .safe/ migration.)
// A plain `mv` leaves git's two links still spelling `_ledger`: the worktree's own `.git` file
// points at <main-clone>/.git/worktrees/_ledger, and that admin dir's `gitdir` file points back at
// the OLD path. The moved tree still works by luck — until the next `git worktree prune`, which
// sees a `gitdir` naming a vanished path and DELETES the registration; from that moment every git
// command inside the moved worktree answers `fatal: not a git repository`, so every safe write
// through it dies. Verified on git 2.45.2:
//     $ mv <repo>-worktrees/_ledger <repo>-worktrees/_safe
//     $ git -C <main-clone> worktree prune -v
//     Removing worktrees/_ledger: gitdir file points to non-existent location
//     $ git -C <repo>-worktrees/_safe rev-parse --abbrev-ref HEAD
//     fatal: not a git repository: <main-clone>/.git/worktrees/_ledger
// The ritual, in order — REPAIR BEFORE PRUNE, never the other way round:
//     git -C <main-clone> worktree move <old> <new>      # preferred: moves AND re-registers
//   or, when the tree is already moved (or `move` refuses — locked worktree, submodules):
//     mv <repo>-worktrees/_ledger <repo>-worktrees/_safe
//     git -C <main-clone> worktree repair <repo>-worktrees/_safe    # rewrites the gitdir link
//     git -C <repo>-worktrees/_safe rev-parse --abbrev-ref HEAD     # verify: prints the branch
//     git -C <main-clone> worktree list                             # verify: shows the NEW path
// `worktree repair` (git >= 2.30) is idempotent and takes the NEW path. It does NOT rename the
// admin directory — `.git/worktrees/_ledger` keeps that name forever and it is COSMETIC ONLY;
// renaming it by hand breaks the very link `repair` just fixed. This tool already read-boths the
// worktree NAME (`_safe`, then `_ledger`, then legacy `_hub`), so a repo mid-ritual keeps writing.
//
// ORCHESTRATOR IDENTITY: ONE NAME. The traktor→threadmill transition window (confer
// .safe/confer/2026-08-06-2324-area-r-rebrand-approach.md ruling R0; decision 1503) opened a set of
// mechanical aliases so a resume could cross the rename; rr5 CLOSED it, the run that was itself the
// last legacy-key consumer having ended. What that means here, each following rd2a's hard-error
// pattern (decision 1204) — a legacy spelling is diagnosed by name, never silently interpreted:
//   - AGENT_ID: `threadmill` is the orchestrator. `AGENT_ID=traktor` is REFUSED, with a hint naming
//     the canonical spelling (--run, --broadcast-save; see rejectLegacyOrch).
//   - run.json: ONE `threadmill:` block, written by one writer in one commit. A record carrying
//     ONLY the pre-rebrand `traktor:` key is not read — it hard-errors and names the one-command
//     migration (`--run --migrate-orch-key`, implemented below, which rewrites the key in place).
//     A record carrying BOTH keys reads canonical; the next fold drops the dead alias, so the
//     legacy key can never linger as a second, drifting truth.
//   - the run mirror: ONE filename, `.threadmill-run.local.json`. The legacy mirror name is neither
//     read nor gitignored. RUN_FILE still outranks the filename (the documented override).
// The `/traktor-*` TRIGGER PHRASES are untouched by all of this and stay forever (confer R5).
//
// Env: SAFE_REMOTE, SAFE_BASE, SAFE_WORKTREE, SAFE_PUSH (1|0|true|false — outranks the override
// file and field.yml `safe.push`), AGENT_ID, BEACON_FILE, RESUME_FILE, RUN_FILE, LOCK_TIMEOUT
// (s, default 30), SAFE_LOCK_TTL_MIN (default 30), SAFE_TAKEOVER_GRACE (s, default 300),
// SAFE_TRAKTOR_DEAD_MIN (default 15), THREADMILL_COMMIT_TRAILER (optional).
// (Each SAFE_* name also has an older spelling that is still read as a silent fallback for
// environments that still export it; the SAFE_* name always wins. Use the SAFE_* names.)
// The Threadmill MUST re-probe holder liveness before --reclaim-lock; this tool adds the structural
// backstops (suspect state + grace + heartbeat re-check), the liveness verdict is still the
// Threadmill's (see references/safe-protocol.md 4b).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// Decision 1001 makes safe-ownership.mjs the SINGLE source of the OWNED/INHERITED predicate; this
// file is its third consumer (decision 1004). The verdict crosses as an IMPORT, not a spawn: the
// guard runs on EVERY write, a per-write node spawn is real latency, and importing the module runs
// no CLI, in any call shape (its entrypoint guard asks the runtime, not argv[1]). (rb2's note:
// NEVER read the classifier's default exit status as the verdict — `--exit-code` is opt-in
// precisely because 0 means "classified", not "owned". Importing `classify` sidesteps that seam
// entirely.)
import { classify } from "./safe-ownership.mjs";
// THE record location and coordination branch, from ONE implementation (rl1's inert `bin/lib`
// helper; decision 1601). This bin used to carry TWO of its own and they contradicted each other:
// `resolveSafeDir` (write; `resolveWriteRecordDirName` since cs8) hard-errors on a legacy-only repo
// while `refSafeDirName` (read-a-ref) served `.ledger` from that identical repo at exit 0, silently
// (audit §8.1-5 — this file is the third offender in the class, not the correct third
// implementation). The lib never terminates the process and never writes to a stream: it ANSWERS,
// and every `die()` and every warning below is still this bin's own text, with this bin's own
// `safe-write: ` prefix.
import {
  resolveRecordLocation, resolveCoordinationBranch, readDeclaration,
  probeRecordDirs, probeRecordDirName, LEGACY_RECORD_DIRS, MIGRATE_HINT, CANONICAL_RECORD_DIR,
} from "./lib/record-location.mjs";
// THE beat tier's directory, from the same lib `safe-beat`/`safe-run`/`safe-table`/`confer` use
// (decision 1603): this bin carried the fifth copy of the ladder, and the one thing that must never
// differ between a writer and the readers is where the fast lane is. See `beatsDir()` below for the
// options this bin's narrower contract pins explicitly.
import { resolveBeatsDir } from "./lib/beats-dir.mjs";
// THE `.agent-session.md` identity parse (backlog 20260812-0100) — one regex, three askers.
import { resolveAgentId } from "./lib/session-id.mjs";
// THE fast-lane wire — line shape + ack hash — shared with the panel and panel-metrics (backlog 20260911-0900).
import { appendFastLane, fastLaneCommand } from "./lib/fast-lane.mjs";
// WHICH checkout a member's local mirrors live in — the resolution safe-beat writes by (backlog 20260911-0915).
import { mirrorPath } from "./lib/beacon-mirror.mjs";

const BIN_DIR = path.dirname(fileURLToPath(import.meta.url));
const TRAILER = (process.env.THREADMILL_COMMIT_TRAILER || "").trim();
const HELPER_INVOCATION = `${JSON.stringify(process.execPath)} ${JSON.stringify(path.resolve(process.argv[1]))}`;
// A FATAL IS ALWAYS NON-ZERO — structurally, not by the discipline of every call site.
// On 2026-07-14 a refused takeover printed its error and the process still exited 0; the caller (a
// runbook step, a shell `&&` chain, an orchestrator dispatch) read success and carried on past a
// refusal. The exit status is this tool's only machine-readable verdict, so `die` normalizes it:
// anything that is not a usable failure status — 0, undefined, NaN, a non-integer, out of range —
// becomes 1. `process.exitCode` is set as well as passed, so the status survives even if some later
// 'exit' listener re-enters the exit path. Selftest S86 drives every fatal path and asserts this.
const die = (m, code = 1) => {
  console.error("safe-write: " + m);
  const c = Number.isInteger(code) && code > 0 && code < 256 ? code : 1;
  process.exitCode = c;
  process.exit(c);
};
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function git(args, cwd, opts = {}) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", ...opts });
  return {
    code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim(),
    timedOut: !!(r.error && (r.error.code === "ETIMEDOUT" || r.signal)),
  };
}
function readJSON(f) { return JSON.parse(fs.readFileSync(f, "utf8")); }
function writeJSON(f, o) { const t = f + ".tmp"; fs.writeFileSync(t, JSON.stringify(o, null, 2)); fs.renameSync(t, f); }
function commitArgs(message) {
  const args = ["commit", "-q", "-m", message];
  if (TRAILER) args.push("-m", TRAILER);
  return args;
}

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
  // migrateFrom=null means "auto-detect the legacy dir" — see the migrate block. Both flags land
  // on .safe/ so the hard error's printed hint works verbatim from either legacy state (1204).
  else if (k === "--migrate-legacy") { opt.mode = "migrate"; opt.migrateFrom = null; opt.migrateTo = ".safe"; }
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
  else if (k === "--broadcast-save") opt.mode = "broadcast-save";
  else if (k === "--targets") opt.targets = a[++i];
  else if (k === "--liveness-min") opt.livenessMin = a[++i];
  else if (k === "--topic") opt.topic = a[++i];
  else if (k === "--block") opt.block = true;
  else if (k === "--on-behalf-of") opt.onBehalfOf = a[++i];
  else if (k === "--resolve") opt.resolve = true;
  else if (k === "--redirect") opt.redirect = a[++i];
  else if (k === "--reopen") opt.reopen = true;
  else if (k === "--json") opt.json = true;
  else if (k === "--run") opt.mode = "run";
  // The run OPENER (backlog 20260911-1120) — a sub-mode of --run, because run.json has one writer.
  // It takes the new run's id; the new BASE comes from SAFE_BASE, this bin's single base tier (see
  // the module header: argv carries modes, not location overrides), and --open is the one write
  // where that env var is the only possible source of the answer.
  else if (k === "--open") opt.open = a[++i];
  else if (k === "--claim") { opt.mode = "claim"; opt.claim = a[++i]; }
  else if (k === "--epoch") opt.epoch = a[++i];
  else if (k === "--takeover") opt.takeover = true;
  else if (k === "--predecessor") opt.predecessor = a[++i];
  else if (k === "--migrate-orch-key") opt.migrateOrchKey = true;
  else die("unknown arg: " + k);
}
if (!opt.mode) die("no mode (--stage/--beacon/--acquire-lock/--release-lock/--suspect-lock/--reclaim-lock/--check-lock/--send/--reply/--inbox/--broadcast-save/--migrate-legacy/--migrate-ledger)");
if (opt.message === "-") opt.message = fs.readFileSync(0, "utf8").replace(/\s+$/, "");  // stdin body, read once (re-runs can't re-read)

// ---- resolve remote / base / _ledger worktree ----
const callerCwd = process.cwd();
const topRes = git(["rev-parse", "--show-toplevel"], callerCwd);
if (topRes.code !== 0) die("not in a git repo");
// NOTE: there is deliberately no `repoName = basename(topRes.out)` here any more. That name is the
// WORKTREE's, not the repo's, and every place that once used it (the beat tier) fragmented per
// worktree. `mainRepoName` below is the one repo identity this tool has.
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
if (!remote) die("no git remote (set SAFE_REMOTE)");
// Base-branch resolution. Choosing the WRONG base here is catastrophic: a safe write lands on
// the wrong branch (e.g. master instead of the run branch). So the base is NEVER guessed silently
// in the critical case — an unresolved/ambiguous base STOPS the write with a clear error.
//   1. SAFE_BASE set              -> explicit operator intent; use it (and verify it doesn't
//                                    contradict run.json — a mismatch is almost always a mistake).
//   2. unset, run.json present    -> use run.json.base_branch, but ANNOUNCE it loudly on stderr
//                                    (the operator must see which branch the write targets).
//   3. unset, no run.json         -> DIE asking for SAFE_BASE. Do NOT fall back to the remote
//                                    default branch (gh/HEAD) — that silent fallback is exactly
//                                    what made peasants clobber master on hooper-api §B.
const explicitBase = process.env.SAFE_BASE || process.env.LEDGER_BASE || process.env.HUB_BASE || null;
let base = explicitBase;

// Default coordination worktree: prefer `_safe` (new), then read-both with the existing `_ledger`,
// then the legacy `_hub` — each accepted with a warning. A brand-new worktree defaults to `_safe`.
// Resolved BEFORE the base, because the base may come from the run.json that lives inside it (and
// because decision 1004's disambiguation has to classify that very record).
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
// Whether the operator NAMED the root. A named root is their own statement about where the record
// lives; the default one is ours, so only the default is checked against the coordination branch
// (see refuseParkedWorktree beside ensureSafeWorktree).
const safeWtFromEnv = !!(process.env.SAFE_WORKTREE || process.env.LEDGER_WORKTREE || process.env.HUB_WORKTREE);

// ── The repo's DECLARATION, and the coordination branch (decision 1601's ladder) ─────────────────
// `field.yml` `safe.dir` / `safe.branch`: a repo STATES where its record lives and which branch
// holds it, instead of every session remembering to export the answer. Read through the SAME
// `field-config.mjs --get` spawn seam `pushEnabled()` already uses for `safe.push` (exit 3 =
// absent) — a second YAML parser here is exactly the drift the lib exists to end. Read at most
// ONCE per process, and only when something actually asks for the record location.
//
// Declaration ≠ assertion: a declared `.safe` in a repo that carries only `.ledger/` is a CONFLICT,
// not a fallback. Absent declaration = today's behaviour, byte for byte.
let _declaration;
function declaration() {
  if (_declaration) return _declaration;
  const d = readDeclaration({ cwd: callerCwd, binDir: BIN_DIR });
  // Unreadable ⇒ treated as absent, but never SILENTLY: a resolver must not become the reason a
  // repo cannot be written to, and it must not swallow the fact that it ignored a declaration.
  for (const e of d.errors || [])
    console.error(`safe-write: field.yml ${e.key} could not be read (${e.message}) — treating it as absent`);
  return (_declaration = { dir: d.dir, branch: d.branch, errors: [] });
}

// The git-tier coordination branch. Default "safe"; a KNOB, never a constant, because a repo that
// already carries `safe/<slug>` branches CANNOT create `refs/heads/safe` — git will not hold a ref
// that is both a file and a directory (see ensureSafeWorktree below, and #41). The ladder, highest
// first: SAFE_BRANCH (env, #41's knob — it survives, it is not replaced) → `field.yml safe.branch`
// (the declaration tier) → `safe`. Tier 1 (a `--branch` flag) belongs to `safe-resolve.mjs`; this
// bin's argv carries modes, not location overrides.
let _coordination;
function coordination() {
  if (_coordination) return _coordination;
  const c = resolveCoordinationBranch({ env: process.env, declaration: declaration() });
  return (_coordination = { ...c, source: { cli: "--branch", env: "SAFE_BRANCH", declaration: "field.yml safe.branch", default: "the default" }[c.tier] });
}

// The committed run.json's base_branch, plus WHERE it was read from (decision 1004 needs the record
// root to classify it).
function runJsonInfo() {
  // Base-branch resolution is catastrophic if wrong (a wrong base_branch can land work on master).
  // Read .safe and .ledger run.json BOTH; if both carry a base_branch and they DISAGREE, that's a
  // half-migrated / stale-leftover ambiguity — refuse rather than let a stale .safe/run.json silently
  // win over the live .ledger/run.json. Otherwise prefer .safe, then .ledger, then legacy.
  const readBase = (dir) => {
    try { const b = JSON.parse(fs.readFileSync(path.join(safeWt, dir, "run.json"), "utf8")).base_branch; return b || null; }
    catch { return null; }
  };
  const safeBase = readBase(".safe"), ledgerBase = readBase(".ledger");
  if (safeBase && ledgerBase && safeBase !== ledgerBase)
    die(`run.json base_branch disagrees between .safe ('${safeBase}') and .ledger ('${ledgerBase}') — `
      + `half-migrated/stale record. Resolve manually (finish the migration or remove the stale dir).`);
  for (const [d, b] of [[".safe", safeBase], [".ledger", ledgerBase], [".agents-hub", readBase(".agents-hub")]])
    if (b) return { base: b, root: path.join(safeWt, d) };
  return { base: null, root: null };
}
const runInfo = runJsonInfo();
const runBase = runInfo.base;
// The run opener, asked here because the base gate below is the first thing that has to know about
// it (backlog 20260911-1120). `opt.mode` is already parsed; nothing else about --open is validated
// yet — that happens in the mutation, under the lock.
const opening = opt.mode === "run" && !!opt.open;
if (base) {
  // Explicit SAFE_BASE, but a run.json exists and DISAGREES. Decision 1004 (PR #27
  // fix 2, RFC docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md): that disagreement has
  // TWO very different causes and they must not share one verdict.
  //   - the record is OURS and the operator typed the wrong base   → critical ambiguity, still dies
  //   - the record was CARRIED HERE by a fork/branch that moved on → the foreign, possibly DONE run
  //     used to hold the write path hostage (the familyhub repro: safe-write was unusable for a
  //     legitimate new run until the operator bypassed it by hand). The explicit env now WINS.
  // Who decides which? Not us — rb2's classifier (decision 1001), the single source. An INHERITED
  // verdict is exactly "different base_branch/run_id, or DONE, and no agent/session predicate ties
  // it to this checkout"; note the coordination-record exemption keeps a LIVE `_safe` record OWNED,
  // so the die below still protects every real run.
  if (runBase && runBase !== base) {
    // THE ONE WRITE THAT OPENS A RUN (backlog 20260911-1120). The exemption above is gated on the
    // classifier's INHERITED verdict — and a record living in `_safe` is OWNED by construction
    // (`coordination-record`, 0103-A) whatever its run's STATE. So the rule that protects a live run
    // also pinned a FINISHED one: an explicit SAFE_BASE could never win, `--run` could not fix
    // run.json (this gate runs at module load, before any mode), and unsetting SAFE_BASE would mirror
    // the new run's commits onto the finished run's remote branch. Every new run in a reused `_safe`
    // therefore opened BY HAND — this run's own ac311d9 carries that as its justification.
    //
    // `--run --open` IS that hand-written commit, sanctioned. Here the explicit base is not a
    // disagreement to adjudicate: displacing the recorded base is the entire operation. Nothing is
    // waved through — the refusals that protect a live run (a non-terminal agent, a mid-operation
    // worktree, uncommitted record edits) live inside the write-lock, where they read the FRESH
    // state; a module-load gate cannot, and must not pretend to.
    if (opening) {
      console.error(`safe-write: --open '${opt.open}' — the record at ${runInfo.root} still records `
        + `base_branch='${runBase}'; the opener DISPLACES it (archives the predecessor, re-points run.json `
        + `to '${base}'). The refusals that protect a live run run under the write-lock.`);
    } else {
      let v = null;
      try { v = classify({ safeRoot: runInfo.root, cwd: safeWt }); } catch { /* classifier unavailable → keep the die */ }
      if (v && v.verdict === "inherited") {
        console.error(`safe-write: run.json at ${runInfo.root} records base_branch='${runBase}' but classifies `
          + `INHERITED (${v.matched_predicate}) — an explicit base wins over a carried record. `
          + `Writing to '${base}'. (${v.reason})`);
      } else {
        die(`SAFE_BASE='${base}' but run.json records base_branch='${runBase}' — refusing to write to a `
          + `branch the run does not own. Unset SAFE_BASE to use the run's branch, or fix run.json.`
          // The hint cannot name ORCH: this gate runs at module load, before that const is
          // evaluated (reading it here would be a TDZ ReferenceError instead of a diagnosis).
          + `\n  (Opening a NEW run in this reused record? SAFE_BASE='${base}' … --run --open <run_id> `
          + `archives the finished run and re-points run.json — the orchestrator's call, refused while any agent is live.)`);
      }
    }
  }
} else if (runBase) {
  base = runBase;
  console.error(`safe-write: SAFE_BASE unset — using run.json base_branch '${base}'. `
    + `(Set SAFE_BASE='${base}' explicitly to silence this.)`);
} else {
  die("cannot determine base branch: SAFE_BASE is unset and no run.json was found. "
    + "Refusing to guess the repo default branch (that silently clobbers the wrong branch). "
    + "Set SAFE_BASE to the run branch explicitly.");
}
// The opener is the ONE write whose base cannot come from the record it is displacing. Falling back
// to run.json's `base_branch` there would open the new run on the FINISHED run's branch and — with
// the mirror on — push its commits onto that branch as a clean fast-forward, which is precisely the
// silent dead end ticket 20260911-1120 documents. So --open demands the base be typed.
if (opening && !explicitBase)
  die(`--open '${opt.open}' needs an explicit SAFE_BASE naming the NEW run branch. `
    + `Falling back to run.json's base_branch would open the run on the very branch it replaces`
    + (runBase ? ` ('${runBase}')` : "") + `.`);

// Sender identity: AGENT_ID, falling back to the `agent-id:` line of ./.agent-session.md — the
// ladder now lives in `bin/lib/session-id.mjs`, the ONE parse of that file (backlog 20260812-0100).
// The `""` sentinel stays HERE and is not the lib's: `agentId` is interpolated into commit messages
// (`safe(${agentId || ORCH})`), so "nobody" has to be a string, while `scr-audit` needs `null` to
// die on. A lib that forced one spelling on both would be a behaviour change wearing consolidation.
function resolveSelfId() {
  return resolveAgentId({ cwd: callerCwd }) ?? "";
}
const agentId = resolveSelfId();

// ---- orchestrator identity (rr5: the transition alias is GONE) --------------------------------
// ONE identity, ONE spelling. rr0 opened a dual-key window so a rename could not half-land
// mid-fleet; rr5 closes it, because the window's only purpose was to keep THIS run resumable
// while it renamed itself. What replaces the alias is a hard error naming the canonical form and
// the one-command migration — the same pattern rd2a used for the legacy record dir (decision
// 1204): a silent fallback hides a half-migrated fleet, a loud one gets fixed in a minute.
// The `/traktor-*` TRIGGER PHRASES are a different thing entirely and stay forever (confer R5) —
// they are recognised, never advertised. Removing a mechanical shim is not removing a trigger.
const ORCH = "threadmill";
const ORCH_LEGACY = "traktor";   // recognised ONLY to produce the hard error below
const isOrchestrator = (id) => id === ORCH;
// A legacy spelling is no longer an identity — it is a diagnosable mistake.
const rejectLegacyOrch = (id, what) => {
  if (id === ORCH_LEGACY) {
    die(`AGENT_ID=${ORCH_LEGACY} is no longer accepted for ${what} — use AGENT_ID=${ORCH}.\n` +
        `  The transition alias closed with the rebrand; the trigger phrases (/${ORCH_LEGACY}-*) still work.`);
  }
};
// The orchestrator block of a run.json / run mirror. A record carrying ONLY the legacy key is a
// pre-rebrand record: refuse it loudly and name the fix rather than reading it and pretending.
//
// THE REFUSAL NAMES THE FILE IT IS DIAGNOSING (backlog 20260812-0200). `orchBlock` is asked of TWO
// files — the committed `<safe>/run.json` and the orchestrator's machine-local run MIRROR — and it
// used to call both "this run.json" and hand both the same one-command fix. For the mirror that fix
// was a DEAD END: `--migrate-orch-key` rewrote the committed record only, so an operator whose
// mirror carried the legacy key pasted the command, read `ALREADY-MIGRATED` (the record was fine all
// along), re-ran `--run`, and hit the identical refusal — forever, with nothing in the message
// pointing at the file that actually needed changing. The remedy now matches the diagnosis on both
// sides, and `--migrate-orch-key` re-keys the mirror too, so the ONE command the error names can
// always fix what the error found.
const orchBlock = (o, source = "run.json") => {
  if (!o || typeof o !== "object") return null;
  if (o[ORCH]) return o[ORCH];
  if (o[ORCH_LEGACY]) {
    die(`${source} carries only the pre-rebrand '${ORCH_LEGACY}:' key.\n` +
        `  migrate it (one command, rewrites the key in place — record and run mirror both):\n` +
        `    AGENT_ID=${ORCH} node ${process.argv[1]} --run --migrate-orch-key`);
  }
  return null;
};
// Run mirror filename — one name; the legacy mirror is neither read nor gitignored.
const RUN_MIRROR = ".threadmill-run.local.json";
// WHERE the run mirror is. Resolved in ONE place because two modes now consult it: `--run` folds it
// (and dies when it is absent — an orchestrator folding without a mirror is a mistake) and
// `--run --migrate-orch-key` re-keys it when it is there (absent is simply nothing to re-key).
// RUN_FILE outranks the canonical name, exactly as the fold has always read it. Returns the resolved
// path plus `exists` and the NAME the operator used, so each caller phrases its own absence.
function runMirrorLocation() {
  const abs = (n) => (path.isAbsolute(n) ? n : path.join(callerCwd, n));
  const named = process.env.RUN_FILE || RUN_MIRROR;
  const file = abs(named);
  return { path: file, named, exists: fs.existsSync(file), explicit: !!process.env.RUN_FILE };
}

// ---- beat tier (the local fast lane) — resolved EXACTLY as safe-beat.mjs does so the inbox/beat
// paths line up; this is the off-git half of the broadcast (decision 0402). Same env precedence and
// same read-both /safe ⇄ /ledger fallback, so a broadcast lands in the dir the Peasants actually poll.
// It is also where the mirror's machine-local override + status files live (rf1's toggle contract):
// beat-tier = ephemeral by design, and the durable setting is field.yml.
// ONE derivation, `bin/lib/beats-dir.mjs` (decision 1603). This bin used to carry the fifth
// hand-written copy of the ladder — `env → the run's recorded dir → derived` — and the copies had
// already diverged in the candidate ROOTS they search. The lib ships the union behind an options
// object precisely so an adopting bin keeps its narrower contract EXPLICITLY rather than by
// omission, and the three options below are this bin's contract, unchanged and now visible:
//
//   roots      [dirname(runInfo.root)]         only the record THIS bin already resolved may answer
//   dirNames   [basename(runInfo.root)]        …and only under the dir name it resolved it as
//   requireAbsolute  (the lib default, true)   a relative recorded dir is not an answer
//
// Narrow on purpose: `safe-beat`'s wider scan of `<repo>-worktrees/{_safe,_ledger,_hub}` would hand
// this writer a record it did not resolve, and `resolveWriteRecordDirName`/`runJsonInfo` have already
// decided which record this write belongs to. With no record at all (`runInfo.root === null`) the
// roots list is EMPTY — the lib then skips the record tier and derives, byte-for-byte the old
// `recordedBeatsDir() → null` path.
//
// THE RUN'S ANSWER OUTRANKS ANYTHING DERIVED (rr1). Getting this dir wrong is not cosmetic here: it
// is where `--broadcast-save` reads beat ages to decide who is LIVE (wrong dir ⇒ every Peasant looks
// like "no-beat-file" and the save signal fans at nobody) and where the fast-lane `inbox-<id>.md`
// lines land (wrong dir ⇒ messages no Peasant ever polls). Both have to resolve to the SAME
// directory the Peasants' own beats use — which is the whole argument for importing the lib rather
// than maintaining a sixth copy of its ladder.
//
// `mainCloneDir` is passed in so the derived tier keys on the SHARED repo (the main clone's name,
// via --git-common-dir) exactly as before, and so the lib never re-spawns git to re-derive what this
// bin resolved at startup.
// NOT cached, because the copy it replaces was not: the derived tier's read-both probes the disk on
// every call, and a run whose `/safe` dir appears mid-process must be seen. There is no git spawn to
// amortise here — `top` and `mainCloneDir` are handed in.
function beatsDir() {
  return resolveBeatsDir({
    cwd: callerCwd,
    top: topRes.out,
    mainCloneDir,
    roots: runInfo.root ? [path.dirname(runInfo.root)] : [],
    dirNames: runInfo.root ? [path.basename(runInfo.root)] : [],
  }).dir;
}

// ════════════════════════════════════════════════════════════════════════════════════════════
// safe.push — the knob (decision 1302; design: docs/rfcs/2026-07-11-safe-push-design.md).
// Design CONSTANTS, deliberately not knobs in v1 — one place, so rb5 can pin them observationally.
const MAX_PUSH_ATTEMPTS = 5;      // fetch → reconcile → push cycles per write
const PUSH_BACKOFF_MS = 500;      // ×2 per rejected attempt: 500/1000/2000/4000 (~7.5s worst case)
const FETCH_TIMEOUT_MS = 15000;   // per fetch attempt — a hung network must never hang the write loop
const MIRROR_BUDGET_MS = 60000;   // wall-clock cap on ONE write's entire mirror phase
// Cross-machine-critical modes: same fail-SOFT exit, but a soft outcome prints PROVISIONAL because
// the fence they establish is same-machine-only until the commit is confirmed on the remote.
const CROSS_MACHINE_CRITICAL = new Set(["acquire", "reclaim", "claim", "run"]);

const pushOverrideFile = () => path.join(beatsDir(), "safe-push.override.json");
const pushStatusFile = () => path.join(beatsDir(), "safe-push.status.json");

// Malformed value → warn on every write and treat as FALSE: fail closed to no-network, never to an
// accidental push. (YAML 1.1 on/off normalize to the same booleans, so selftest fixtures may use them.)
function coerceBool(v, source) {
  if (v === true || v === false) return v;
  const s = String(v).trim().toLowerCase();
  if (s === "1" || s === "true" || s === "yes" || s === "on") return true;
  if (s === "0" || s === "false" || s === "no" || s === "off" || s === "" || s === "null") return false;
  console.error(`safe-write: malformed safe.push value '${v}' from ${source} — treating as false (fail closed to no-network)`);
  return false;
}

// Effective value, evaluated PER WRITE (no cross-write caching, so a toggle takes effect on the very
// next write): SAFE_PUSH env → the panel's machine-local override file → field.yml `safe.push` →
// absent = false. Memoized within this one process only.
let _pushEnabled;
function pushEnabled() {
  if (_pushEnabled !== undefined) return _pushEnabled;
  if (process.env.SAFE_PUSH !== undefined && process.env.SAFE_PUSH !== "")
    return (_pushEnabled = coerceBool(process.env.SAFE_PUSH, "SAFE_PUSH"));
  try {
    const o = JSON.parse(fs.readFileSync(pushOverrideFile(), "utf8"));
    if (o && o.push !== undefined && o.push !== null)
      return (_pushEnabled = coerceBool(o.push, `the runtime override ${pushOverrideFile()}`));
  } catch { /* no override file — fall through to field.yml */ }
  // field.yml through the canonical reader (FIELD_YML env, repo-root resolution, comment handling) —
  // the same spawn seam bootstrap-agents.mjs uses. A second regex parser here is exactly the drift
  // that helper exists to end. Exit 3 = no field.yml or no such key ⇒ absent ⇒ OFF.
  const r = spawnSync(process.execPath, [path.join(BIN_DIR, "field-config.mjs"), "--get", "safe.push"],
    { cwd: callerCwd, encoding: "utf8" });
  if (r.status === 3) return (_pushEnabled = false);
  if (r.status !== 0) {
    console.error(`safe-write: field-config --get safe.push failed (${((r.stderr || "").trim()) || `exit ${r.status}`}) — treating safe.push as false`);
    return (_pushEnabled = false);
  }
  return (_pushEnabled = coerceBool((r.stdout || "").trim(), "field.yml safe.push"));
}

// The panel renders its mirror chip from THIS file only and never inspects git itself (rf1's toggle
// contract). Beat-tier ⇒ best-effort: a failure here must never fail a write.
function writeMirrorStatus(state, detail, { pendingCommits = 0, success = false } = {}) {
  try {
    const f = pushStatusFile();
    let prev = {};
    try { prev = JSON.parse(fs.readFileSync(f, "utf8")); } catch { /* first write */ }
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const now = nowISO();
    const tmp = f + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify({
      state,
      last_attempt: state === "off" ? (prev.last_attempt ?? null) : now,
      last_success: success ? now : (prev.last_success ?? null),
      pending_commits: pendingCommits,
      detail,
    }, null, 2));
    fs.renameSync(tmp, f);
  } catch { /* off-git, best effort */ }
}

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
// local _safe checkout and against `git show` alike. WAIT = my own open thread where the last
// word is still mine and nothing moved for >10 min (the escalation-ladder reminder).
//
// A MEMBER'S TRIAGE STAYS INSIDE ITS RUN (backlog 20260911-0930; safe-protocol.md → *Forking off a
// run branch*, the triage rule). `agentNames` is the CURRENT record's agents/ listing. When <id> is a
// member of it, a row whose thread was opened by anyone but a member, the orchestrator or `user` —
// the open threads of runs archived before the run opener closed them — is counted on the summary,
// never listed: its run is over, its opener is gone, and no one may edit its file to close it. A
// reader that is not a member (the orchestrator, which can still close them; a planner) sees it all.
function scanInbox(id, listFiles, readFile, agentNames = []) {
  const rows = [];
  // Read-both: asking for either orchestrator spelling opens the SAME lane, so a thread opened
  // against the legacy name is never invisible to a canonically-named successor (and vice versa).
  const me = new Set([id]);
  const mine = (v) => v !== undefined && v !== null && me.has(v);
  const isMember = (v) => typeof v === "string" && v !== "" && agentNames.some((f) => f.startsWith(v + "-") && f.endsWith(".json"));
  const scoped = isMember(id);
  const fromThisRun = (by) => isMember(by) || isOrchestrator(by) || by === "user";
  let nOpen = 0, nBcast = 0, nWait = 0, nOutside = 0;
  for (const f of listFiles()) {
    if (!f.endsWith(".md")) continue;
    let text;
    try { text = readFile(f); } catch { continue; }
    const { fm, lastAuthor } = parseThread(text);
    if (fm.status !== "open") continue;
    const tid = fm.id || f.replace(/\.md$/, "");
    let row = null;
    if (mine(fm.addressed_to) || mine(fm.redirected_to)) {
      row = { kind: "OPEN", id: tid, from: fm.opened_by, updated: fm.updated };
    } else if (fm.addressed_to === "broadcast" && !mine(fm.opened_by)) {
      row = { kind: "BCAST", id: tid, from: fm.opened_by, updated: fm.updated };
    } else if (mine(fm.opened_by) && mine(lastAuthor) && Date.now() - Date.parse(fm.updated || "") > 600000) {
      row = { kind: "WAIT", id: tid, to: fm.addressed_to, updated: fm.updated };
    }
    if (!row) continue;
    if (scoped && !fromThisRun(fm.opened_by)) { nOutside++; continue; }
    if (row.kind === "OPEN") nOpen++; else if (row.kind === "BCAST") nBcast++; else nWait++;
    rows.push(row);
  }
  rows.sort((x, y) => Date.parse(y.updated || 0) - Date.parse(x.updated || 0));
  const outside = nOutside ? ` (${nOutside} open from outside this run — not shown)` : "";
  const summary = (nOpen + nBcast + nWait) === 0 ? `INBOX EMPTY${outside}`
    : `INBOX: ${nOpen} open addressed to you, ${nBcast} broadcast, ${nWait} of yours awaiting reply >10m${outside}`;
  return { rows, summary };
}

// ---- read-only modes: served from `git show <ref>:…` in the CALLER's repo ----
// No write-lock, no coordination worktree needed — safe from any session, cannot clobber a writer.
//
// WHICH ref? Local-first says the record's truth is the coordination worktree's own HEAD (the local
// `safe` branch — which may also be detached, so we take the SHA, not the branch name). With the
// mirror ON we additionally take ONE bounded soft fetch and prefer `<remote>/<base>` when it is at
// least as fresh, so a lock lost to another machine's takeover is detectable from the losing machine
// (rf1: "read modes freshen"); a failed fetch just reads local. The worktree's HEAD is only usable
// when its objects live in THIS caller's object store — a caller that is a SEPARATE CLONE (CI, a
// second machine, the selftest fixture) falls through to the remote/branch refs.
function refResolves(ref) {
  const ls = git(["ls-tree", "--name-only", ref], callerCwd);
  if (ls.code !== 0) return false;
  const names = ls.out.split("\n");
  return names.includes(".safe") || names.includes(".ledger") || names.includes(".agents-hub");
}

// The candidate list is ORDERED, and as of cb6 the order is itself a ruling. The coordination
// worktree's HEAD / the remote base first, then the coordination BRANCH, then the base branch —
// with three differences from the original: the branch is the knob (#41), never the literal "safe";
// the winner is returned WITH the label of where it came from, so the caller can name the ref it
// actually read instead of leaving the answer invisible; and a base-derived ref that has DIVERGED
// from a NAMED coordination branch is demoted BELOW that branch instead of quietly outranking it.
//
// WHY THE DEMOTION — decision 1604's open half, settled (backlog 20260910-0120). rl5 proved by
// fixture that a read which falls back past the coordination branch does not serve a stale copy of
// the same record: it serves a DIFFERENT record. The coordination branch is where writes land; the
// base carries them only when the `safe.push` mirror is on. So `<remote>/<base>` winning over a
// branch this session explicitly named is not "slightly behind" — it is another branch's answer to
// the question that was asked, and the thread/lock the writers are committing to is never seen.
//
// Three options existed. REFUSING loses: `--inbox` on a fresh clone legitimately has only the base
// ref, and a read that cannot answer is worse than one that answers with a caveat (1604 rejected
// `assume-worst-case` for exactly this reason). SERVE-AND-SHOUT alone loses too — rl2's stderr
// warning is kept below, but it cannot be the whole answer, because `--check --fence` is the
// revived-holder drill run BEFORE a release or a DDL: answering that from a ref the writers are not
// committing to, and relying on a human to read stderr in time, is not a lock check. So the ruling
// is PREFER THE NAMED BRANCH, and keep the shout for the fallbacks that legitimately remain.
//
// The demotion is deliberately narrow, and it is the SAME ancestry test the wt/remote pair already
// uses below. A base-derived ref that CONTAINS the coordination branch is strictly fresher, not
// divergent — that is the mirror doing its job, and rf1 ("read modes freshen", so a lock lost to
// another machine's takeover is detectable from the losing machine) depends on it, so it still
// wins. Only a ref that has actually FORKED is demoted. Three further limits:
//   · only when the branch was NAMED (env or declaration). Under the default tier nobody asserted
//     anything, and a record committed on the base with no coordination branch is a supported
//     layout — demoting there would change the answer on every ordinary fold.
//   · only when the named branch actually CARRIES a record. Otherwise there is nothing to prefer,
//     and the base answers as before — loudly, via announceRead.
//   · the coordination WORKTREE's own HEAD is never demoted. It is the record's local truth rather
//     than a base-derived ref, and re-ranking it would be the write path's ladder, which is settled.
function resolveReadRef() {
  const coord = coordination();
  const coordBranch = coord.branch;
  if (pushEnabled()) git(["fetch", remote, base], callerCwd, { timeout: FETCH_TIMEOUT_MS });
  const remoteRef = git(["rev-parse", "--verify", "--quiet", `${remote}/${base}`], callerCwd).code === 0
    ? `${remote}/${base}` : null;
  let localSha = null;
  if (fs.existsSync(safeWt)) {
    const h = git(["rev-parse", "HEAD"], safeWt);
    if (h.code === 0 && h.out && git(["cat-file", "-e", `${h.out}^{commit}`], callerCwd).code === 0) localSha = h.out;
  }
  const wt = { ref: localSha, via: `the coordination worktree's HEAD` };
  const rem = { ref: remoteRef, via: `the remote base '${remote}/${base}'`, baseDerived: true };
  const cands = [];
  if (localSha && remoteRef && git(["merge-base", "--is-ancestor", localSha, remoteRef], callerCwd).code === 0)
    cands.push(rem, wt);                    // remote carries everything local has (and maybe more)
  else { if (localSha) cands.push(wt); if (remoteRef) cands.push(rem); }
  const branchCand = { ref: coordBranch, via: `the coordination branch '${coordBranch}'` };
  cands.push(branchCand, { ref: base, via: `the base branch '${base}'`, baseDerived: true });

  let ordered = cands;
  if (coord.tier !== "default" && refResolves(coordBranch)) {
    const forked = cands.filter((c) => c.baseDerived && c.ref
      && git(["merge-base", "--is-ancestor", coordBranch, c.ref], callerCwd).code !== 0);
    if (forked.length) {
      branchCand.declined = forked;         // so announceRead can name what was demoted, and why
      ordered = [...cands.filter((c) => !forked.includes(c)), ...forked];
    }
  }
  for (const c of ordered) if (refResolves(c.ref)) return c;
  return null;
}

// The read side is no longer SILENT. Two defects, both verified, both in THIS bin (decision 1604):
//   · `--inbox` on a legacy-only repo printed INBOX EMPTY and exited 0, served from `.ledger` —
//     while the write path of the same bin hard-errors on that identical repo (audit §8.1-5).
//   · two `--inbox` runs differing only in SAFE_BRANCH exited 0 with byte-identical output and
//     NEITHER named its ref, so a read answered from the base branch while writers commit to the
//     coordination branch looked exactly like a read that got what it asked for.
// A read MAY resolve a legacy or fallback record — five bins depend on read-both behaviour and the
// intent-scoped rule permits it — but it must SAY SO. Loudness only, and stderr only: the rows, the
// summary and `--json` all still go to stdout untouched, so no consumer's parse changes.
function announceRead(read, dirName) {
  const c = coordination();
  console.error(`safe-write: reading ${dirName}/ from ${read.via} ('${read.ref}')`);
  // Only when the branch was NAMED (env or the repo's own declaration). Under the default nobody
  // asserted anything: a record committed on the base branch with no `safe` branch in the repo is a
  // supported layout, and warning about it would fire on every fold. Compare COMMITS, not candidate
  // labels — the worktree HEAD and the remote base are the same content as the branch when it is
  // checked out or mirrored, and calling that a fallback would be a lie.
  if (c.tier !== "default") {
    const coordSha = git(["rev-parse", "--verify", "--quiet", c.branch], callerCwd);
    const readSha = git(["rev-parse", "--verify", "--quiet", read.ref], callerCwd);
    const same = coordSha.code === 0 && readSha.code === 0 && coordSha.out === readSha.out;
    // cb6 widens "the same content" to "CONTAINS it". A ref the coordination branch is an ancestor
    // of holds every record the branch holds and possibly more — the mirror running ahead, which is
    // exactly what rf1 asks a read to prefer. Calling that a fallback is the same lie as calling an
    // identical SHA one, and a warning that fires on every mirrored read is a warning nobody is
    // still reading on the day it means something. Genuine fallbacks — the branch is absent, or it
    // exists and carries no record — keep the message they have always had.
    const ahead = !same && coordSha.code === 0 && readSha.code === 0
      && git(["merge-base", "--is-ancestor", c.branch, read.ref], callerCwd).code === 0;
    if (!same && !ahead)
      console.error(`safe-write: coordination branch '${c.branch}' (${c.source}) `
        + `${coordSha.code === 0 ? "does not carry this read" : "does not exist in this repo"}`
        + ` — fell back to ${read.via} ('${read.ref}')`);
  }
  // cb6: the demotion, said out loud. When a base-derived ref was passed over because it FORKED
  // from the named branch, the read is now the right one — but the fork itself is news: it means the
  // mirror is not carrying this run's writes, and a reader who assumed it was should hear so. Same
  // channel as everything above (stderr only; rows, summary and --json are untouched on stdout).
  if (read.declined && read.declined.length)
    console.error(`safe-write: ${read.declined.map((d) => d.via).join(" and ")} `
      + `${read.declined.length > 1 ? "have" : "has"} DIVERGED from the coordination branch `
      + `'${c.branch}' (${c.source}) — read the branch, because that is where writes land. `
      + `The base-derived record is not an older copy of this one, it is a different one`
      + `${pushEnabled() ? "" : "; the safe.push mirror is off, so nothing ever copies them across"}.`);
  if (LEGACY_RECORD_DIRS.includes(dirName))
    console.error(`safe-write: fell back to the legacy ${dirName}/ record on '${read.ref}' — the safe toolchain writes only .safe/.\n`
      + `  migrate it (one command; git mv, so lock fences and thread history survive):\n`
      + `    ${MIGRATE_HINT}`);
}

function refSafeDirName(ref) {
  const ls = git(["ls-tree", "--name-only", ref], callerCwd);
  if (ls.code !== 0) return null;
  const names = new Set(ls.out.split("\n"));
  // Read-both, write-new precedence: prefer .safe, then .ledger, then a legacy .agents-hub — the
  // SAME rule as the write resolver, now from the same lib instead of a second copy that had
  // already drifted from it. A git ref is not a filesystem root, so this calls the lib's die-free
  // PREDICATES with an `io` that answers from the ref's tree listing rather than the disk, and
  // phrases the refusal itself — a message shaped around a directory could not name the ref.
  const probe = probeRecordDirs("", { io: { exists: (p) => names.has(path.basename(p)), isDir: () => true } });
  const probed = probeRecordDirName(probe);
  // REFUSE a half-migrated ref rather than silently picking one: a read (--inbox/--check) could
  // otherwise serve from .safe while a writer on another machine still resolves .ledger — the
  // read/write split-brain the write path explicitly dies on. Read-only modes never migrate, so
  // this always refuses. (The `.ledger`+`.agents-hub` pair now refuses too, exactly as the write
  // resolver has always done: this function's own comment claimed the guard was the SAME one, and
  // as of this change it is.)
  if (probed.conflictCode === "half-migrated")
    die(`both ${probed.pair[0]} and ${probed.pair[1]} committed on ${ref} (half-migrated) — resolve manually`);
  return probed.dir;
}

if (opt.mode === "inbox") {
  const id = opt.inboxId || agentId;
  if (!id) die("--inbox needs an id (argument, AGENT_ID, or .agent-session.md)");
  const read = resolveReadRef();
  if (!read) die(`no safe record found to read (looked at ${safeWt}'s HEAD, '${remote}/${base}', '${coordination().branch}' and '${base}')`);
  const ref = read.ref;
  const dirName = refSafeDirName(ref);
  if (!dirName) die(`no safe record on ${ref}`);
  announceRead(read, dirName);
  const ls = git(["ls-tree", "--name-only", `${ref}:${dirName}/threads`], callerCwd);
  const files = ls.code === 0 ? ls.out.split("\n").filter(Boolean) : [];
  const la = git(["ls-tree", "--name-only", `${ref}:${dirName}/agents`], callerCwd);
  const { rows, summary } = scanInbox(id, () => files, (f) => {
    const r = git(["show", `${ref}:${dirName}/threads/${f}`], callerCwd);
    if (r.code !== 0) throw new Error("unreadable");
    return r.out;
  }, la.code === 0 ? la.out.split("\n").filter(Boolean) : []);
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
  const read = resolveReadRef();
  if (!read) die(`no safe record found to read (looked at ${safeWt}'s HEAD, '${remote}/${base}', '${coordination().branch}' and '${base}')`);
  const ref = read.ref;
  const dirName = refSafeDirName(ref);
  if (!dirName) die(`no safe record on ${ref}`);
  announceRead(read, dirName);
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

// 0102-A: the raw safe lives on a dedicated LOCAL `safe` branch, and the coordination worktree is
// checked out ON that branch. Create it once per repo, reuse it forever after:
//   - worktree dir already carries a record   -> reuse as-is (whatever ref it is on — including a
//     detached HEAD, which a running orchestrator's `_safe` legitimately is).
//   - dir missing, `safe` branch exists       -> `git worktree add <path> safe`  (re-attach).
//   - neither                                 -> `git worktree add -B safe <path> <base>`
//     branched off the base branch so it SHARES history (blob/fence preservation for any prior
//     committed record + a legacy `.ledger/ -> .safe/` git mv), then simply never pushed unless the
//     safe.push mirror is on.
// `-B` is only ever used on the no-branch path, so it never resets an existing `safe`. Run from the
// main clone (worktree add is a clone-level op; a sibling worktree as cwd is fine). Read-only modes
// (--inbox/--check) already returned above and never reach this — they only read a ref.
//
// Cold-start race (cb902e7): creation runs BEFORE the .write-lock (the lock dir lives INSIDE this
// worktree, so it cannot guard the worktree's own creation). On a fresh repo, N concurrent
// first-writers all try `worktree add` at once; git serializes the ref/worktree creation itself (one
// winner, the rest fail "already exists" / "reference already exists"). That is NOT an error here —
// the loser just reuses what the winner created. "Ready" means the record dir (.safe / .ledger /
// .agents-hub) is actually CHECKED OUT in the worktree, not merely that the directory exists — a
// racer who peeks the instant after the winner's `mkdir` but before its checkout must keep waiting,
// not proceed on an empty tree.
const worktreeHasRecord = () =>
  fs.existsSync(safeWt) &&
  [".safe", ".ledger", ".agents-hub"].some((d) => fs.existsSync(path.join(safeWt, d)));
// ── Two states the readiness test above could not tell from a race ──────────────────────────────
// docs/bugs/2026-11-14-first-write-dies-as-a-race-and-a-parked-worktree-takes-the-write.md
//
// 1. A COMPLETE CHECKOUT WITH NO RECORD IS THE FIRST WRITE. "Ready" meant "a record dir is checked
//    out", which is false for every record on its first day: a base branch that carries no record
//    (a new repo, or one that gitignores the record dir on its feature branches) yields a worktree
//    that is fully checked out and empty of it. The loop then waited ten times for a racer that did
//    not exist and died blaming one. Completeness is measured on git's own files, so a racer who
//    peeks mid-checkout still waits: `worktree add` writes HEAD first and the index last, under
//    index.lock.
const realOf = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
//    A record is STARTED only in a linked worktree — one made for the purpose by `git worktree
//    add`, ours or the operator's. A repository of its own in the same place (a clone, a feature
//    checkout the env points at by mistake) is still refused: starting a record there is the
//    feature-branch leak the write guard exists to stop, and S84 pins that refusal.
// Returns "linked" | "primary" for a COMPLETE checkout rooted at safeWt, null for anything else.
function worktreeCheckedOut() {
  if (!fs.existsSync(safeWt)) return null;
  const top = git(["rev-parse", "--show-toplevel"], safeWt);
  // A plain directory inside some other checkout answers with the OUTER root: not ours.
  if (top.code !== 0 || realOf(top.out) !== realOf(safeWt)) return null;
  const gd = git(["rev-parse", "--absolute-git-dir"], safeWt);
  const common = git(["rev-parse", "--git-common-dir"], safeWt);
  if (gd.code !== 0 || common.code !== 0) return null;
  const complete = fs.existsSync(path.join(gd.out, "index")) && !fs.existsSync(path.join(gd.out, "index.lock"))
    && git(["rev-parse", "--verify", "--quiet", "HEAD"], safeWt).code === 0;
  if (!complete) return null;
  return realOf(gd.out) === realOf(path.resolve(safeWt, common.out)) ? "primary" : "linked";
}
function worktreeBranch() {
  const on = git(["symbolic-ref", "--short", "-q", "HEAD"], safeWt);
  return on.code === 0 ? on.out : "";          // "" = detached or unreadable: nothing to compare
}
function startRecord() {
  const dir = declaration().dir || CANONICAL_RECORD_DIR;
  fs.mkdirSync(path.join(safeWt, dir), { recursive: true });
  const on = worktreeBranch();
  console.error(`safe-write: no record on ${on ? `'${on}'` : "this checkout"} yet — starting one at ${path.join(safeWt, dir)}`);
}
// 2. THE DEFAULT WORKTREE CAN BE PARKED ON ANOTHER RECORD'S BRANCH. `_safe` is reused across runs,
//    and nothing compared the branch it sits on with the branch this call resolved: with a record
//    present the loop answered "ready" and the write landed on whatever was checked out — exit 0, on
//    a branch nobody asked for. When the caller NAMED the branch (env or field.yml) that is a wrong
//    write and is refused. When nothing was named the old behaviour stands, said out loud, because
//    repos exist whose `_safe` sits on a branch they never declared. Two layouts are legitimate and
//    pass silently: the worktree on the coordination branch, and the record-on-base layout.
function refuseParkedWorktree() {
  if (safeWtFromEnv || path.basename(safeWt) !== "_safe") return;   // legacy _ledger/_hub predate the branch model
  const have = worktreeBranch();
  if (!have) return;
  const { branch: want, tier, source } = coordination();
  if (have === want || have === base) return;
  const where = `the coordination worktree ${safeWt} is checked out on '${have}', and this call resolved the coordination branch '${want}' (${source})`;
  if (tier === "default") {
    console.error(`safe-write: ${where} — writing to '${have}'. Declare it once so no session has to guess:\n`
      + `  field.yml →  safe:\n                 branch: ${have}`);
    return;
  }
  die(`${where}.\n`
    + `  Writing here would put this record on '${have}' — a branch you did not name, and possibly another run's record.\n`
    + `  Nothing was written. Ways out:\n`
    + `    1. give this record its own worktree: SAFE_WORKTREE=${path.join(path.dirname(safeWt), "_safe_<slug>")}\n`
    + `       (created on '${want}' the first time it is used), or\n`
    + `    2. if '${have}' IS the record you mean, name it: SAFE_BRANCH=${have}, or field.yml safe.branch: ${have}`);
}
function ensureSafeWorktree() {
  const { branch: SAFE_BRANCH, source: branchSource } = coordination();
  // The last git failure, so a PERMANENT error can be reported as itself instead of being
  // retried ten times and then blamed on a race that never happened.
  let lastErr = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    if (worktreeHasRecord()) { refuseParkedWorktree(); return; }   // ready — created+checked-out (by us or a racer)
    if (worktreeCheckedOut() === "linked") { refuseParkedWorktree(); startRecord(); return; }   // complete, and no record yet: the first write
    if (!fs.existsSync(safeWt)) {
      fs.mkdirSync(path.dirname(safeWt), { recursive: true });
      const hasBranch = git(["rev-parse", "--verify", "--quiet", `refs/heads/${SAFE_BRANCH}`], mainCloneDir).code === 0;
      const add = hasBranch
        ? git(["worktree", "add", safeWt, SAFE_BRANCH], mainCloneDir)
        : git(["worktree", "add", "-B", SAFE_BRANCH, safeWt, base], mainCloneDir);
      if (add.code === 0 && worktreeHasRecord()) return;
      if (add.code === 0 && worktreeCheckedOut() === "linked") { startRecord(); return; }   // we created it; its base carries no record
      if (add.code !== 0) {
        lastErr = add.err;
        // A REF-NAME COLLISION IS DETERMINISTIC, so retrying is pointless and reporting it as
        // a race hides the cause. Git cannot hold refs/heads/<b> and refs/heads/<b>/... at the
        // same time — one is a file, the other a directory of the same name — so a repo that
        // already has `<b>/<slug>` branches can NEVER create `<b>`. Die here, with git's own
        // words and the ways out — which now include recording the name once in field.yml
        // instead of exporting it in every session that ever touches this repo.
        if (/cannot lock ref|; cannot create|not a valid branch name/i.test(add.err)) {
          die(
            `cannot create the coordination branch '${SAFE_BRANCH}' (${branchSource}) — git refused the ref.\n` +
            `  git said: ${add.err}\n` +
            `  This is NOT a race; retrying will not help. The usual cause is that branches\n` +
            `  named '${SAFE_BRANCH}/<something>' already exist, so git cannot also hold\n` +
            `  'refs/heads/${SAFE_BRANCH}' — a ref cannot be both a file and a directory.\n` +
            `  Three ways out:\n` +
            `    1. rename those branches out of that namespace, or\n` +
            `    2. point this repo at a free name for one command with SAFE_BRANCH=<name>, e.g.\n` +
            `       SAFE_BRANCH=safe-record, or\n` +
            `    3. record it once, for every session, in this repo's field.yml:\n` +
            `         safe:\n` +
            `           branch: safe-record\n` +
            `       (hand-edit for now — 'field-config.mjs --set' does not create absent keys)`
          );
        }
        git(["worktree", "prune"], mainCloneDir);  // clear a half-registered entry from a lost race
      }
    }
    spawnSync(process.execPath, ["-e", "setTimeout(()=>{},150)"]);   // brief portable backoff, then re-check readiness
  }
  if (worktreeHasRecord()) { refuseParkedWorktree(); return; }
  const state = worktreeCheckedOut();
  if (state === "linked") { refuseParkedWorktree(); startRecord(); return; }
  // What is actually there, instead of a race nobody observed. A real race leaves a path that
  // exists and is still being checked out; anything else is a state to repair, not to retry.
  const top = fs.existsSync(safeWt) ? git(["rev-parse", "--show-toplevel"], safeWt) : null;
  const found = !top ? "the path does not exist and git could not create it"
    : top.code !== 0 || realOf(top.out) !== realOf(safeWt) ? "the path exists and is not a git checkout"
    : state === "primary" ? "the path is a repository of its own that carries no record — a record is started only "
        + "in a linked worktree made for it (git worktree add), never in a clone or a feature checkout"
    : "the path is a git checkout that never finished checking out (no index, or index.lock is held)";
  die(
    `could not create/populate the coordination worktree at ${safeWt}: ${found}.` +
    `\n  If another process is creating it right now, re-run; otherwise repair or remove that path.` +
    (lastErr ? `\n  last git error: ${lastErr}` : "")
  );
}
ensureSafeWorktree();

// Read-both, write-new: prefer .safe, then .ledger, then a legacy .agents-hub (ONE warning).
// A half-migrated repo (both .safe and .ledger present) → manual resolution, same discipline as the
// older .ledger/.agents-hub both-exist guard. --migrate-* is the one mode allowed to see both (it
// re-checks fresh state under the write-lock).
// The one-command migration every hard error below prints VERBATIM. It has to work exactly as
// pasted from a legacy-only checkout, which is why --migrate-legacy auto-detects .ledger/ vs
// .agents-hub/ and always lands on .safe/ (decision 1204 — "the printed hint must be a real,
// working one-command migration to .safe"). It is now imported from the lib rather than declared
// here: two copies of a string that MUST stay byte-identical across bins is the drift itself.

// The write-side resolver, now one call into the lib. The rule (read-both precedence, the
// half-migrated refusals, the legacy-only hard error and its verbatim hint) lives in exactly one
// place; the intent decides what a state MEANS, and this bin still owns every word it prints.
// `--migrate-*` is the one mode allowed to resolve a legacy or half-migrated record — it is the
// escape hatch and must be able to read the dir it is about to rename.
//
// WHY IT IS NO LONGER CALLED `resolveSafeDir` (backlog 20260812-0100, "one definition each").
// The name was carried by TWO functions — this one and `safe-ownership.mjs`'s export — and the
// ticket filed them as a duplicated definition. They are not: rl1's `resolveRecordLocation`
// (decision 1601) IS the one definition, and both of these are ~20-line INTENT-SCOPED LOUDNESS
// WRAPPERS over it. They cannot be collapsed into one another, and the differences are the reason:
//
//   this one              intent write|migrate · cwd = callerCwd    · `safe-write: ` · + the
//                         existsSync post-condition below · dies on every non-`absent` error
//   safe-ownership.mjs    intent read          · cwd = the checkout · `safe-ownership: ` · no
//                         post-condition · its own half-migrated sentences, which an operator reads
//
// Nor may the printing move INTO the lib: `bin-architecture.md` §2 rule 2 — a lib may not terminate
// its host — is exactly why `record-location.mjs` returns warnings and errors as DATA. So what the
// ticket really found is a NAME shared by two intents, which is how a future reader (or agent) comes
// to believe one of them is redundant and deletes it. The fix is therefore the name: this one is
// LOCAL, has a single call site, is exported nowhere and imported by nobody, so it takes the
// intent-bearing name and leaves exactly one `resolveSafeDir` in the tree — the public export.
function resolveWriteRecordDirName(rootAbs) {
  const r = resolveRecordLocation({
    intent: opt.mode === "migrate" ? "migrate" : "write",
    root: rootAbs,              // this bin keeps its OWN root derivation (safeWt), byte for byte
    cwd: callerCwd,
    declaration: declaration(),
  });
  for (const w of r.warnings) console.error(`safe-write: ${w.message}`);
  // "Nothing on disk at all" is phrased by the CALLER — the lib says so on purpose, because each
  // bin's wording for it differs and reproducing them is what keeps adoption behaviour-preserving.
  if (!r.ok && r.error.code === "absent") return null;
  if (!r.ok) die(r.error.message);
  // POST-CONDITION, not a second copy of the ladder: a write must never be pointed at a record dir
  // that is not there. THE LIB NOW REFUSES THAT STATE ITSELF — this is the belt to that pair of
  // braces, not a live-bug workaround. The state in question: SAFE_WORKTREE names the root AND
  // `field.yml safe.dir` declares a dir the disk does not carry. `resolveRecordLocation` used to
  // promote `tier` to `env` and then derive `overridden` from the PROMOTED tier, switching off its
  // own declaration-conflict check and returning the declared dir as if it existed. Decision 1505
  // fixed it in the lib (`dirTier` is captured BEFORE the promotion), so that repo now answers
  // `declaration-conflict` with the migrate hint and S98's leg observes the LIB's error rather than
  // this guard's. Kept because it is one existsSync on a write path and the symptom if the pair
  // ever comes apart again is an unhandled ENOENT from `mkdir` deep inside withLock — a stack trace
  // instead of this bin's error. Unreachable with no declaration (the probe can only return a dir
  // it found), so it costs today's behaviour nothing.
  if (!fs.existsSync(path.join(rootAbs, r.dir)))
    die(`resolved record dir ${r.dir} does not exist under ${rootAbs} (present: ${r.present.join(", ") || "none"})`
      + ` — refusing to write into a record that is not there.\n`
      + `  correct field.yml safe.dir, or move the record to ${r.dir}.`);
  return r.dir;
}
const safeDirName = resolveWriteRecordDirName(safeWt);
if (!safeDirName) die(`coordination worktree not found at ${safeWt} (no .safe/ inside)`);

// ════════════════════════════════════════════════════════════════════════════════════════════
// WRITE-SIDE LEAK GUARD (decision 1004 / PR #27 fix 1, RFC
// docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md) — the symmetric counterpart to the
// resume-time READ guard. The safe is intentionally git-tracked, so a record committed on a run
// branch rides onto every branch forked from it. Until now that policy was "stated in comments but
// enforced by nothing on the write side": nothing stopped a run from committing <SAFE> from a
// checkout that merely INHERITED the record. Ask the normative classifier (decision 1001) who owns
// the record sitting in the checkout we are about to commit, and refuse an INHERITED one with the
// classifier's own `cd_hint`, printed VERBATIM so the operator can paste it.
//
// This never fires for a real coordination worktree (`_safe`/`_ledger`/`_hub` → rule 2, canonical
// by construction) nor for a fresh record (rule 0 → unclassified); it fires exactly for the ghost
// class: a record carried into some other checkout whose branch moved on.
//
// ONE exemption, and it is what keeps fix 2 from being dead code: the operator may CLAIM an
// inherited record for this checkout by naming the base explicitly, and the RFC's own wording for
// that unblock is "an explicit LEDGER_BASE (matching the current branch)". So when SAFE_BASE /
// LEDGER_BASE is set AND equals the branch this checkout is actually on, the guard stands down with
// a loud warning instead of refusing — the operator is starting a legitimate run here, and their
// next move (correcting run.json) now sticks because local-first never checks out over it.
{
  let v = null;
  try { v = classify({ safeRoot: path.join(safeWt, safeDirName), cwd: safeWt }); }
  catch (e) { console.error(`safe-write: ownership classifier unavailable (${e.message}) — proceeding without the leak guard`); }
  if (v && v.verdict === "inherited") {
    if (explicitBase && v.current_branch && explicitBase === v.current_branch) {
      console.error(`safe-write: the record in ${safeWt} classifies INHERITED (${v.matched_predicate}) but an explicit `
        + `base '${explicitBase}' names this checkout's own branch — claiming it for this run. `
        + `Fix ${safeDirName}/run.json (base_branch/run_id) so the record stops reading as a carried ghost.`);
    } else {
      die(`refusing to write: the safe record in ${safeWt} is INHERITED, not owned by this checkout — ${v.reason}\n`
        + `  → ${v.cd_hint || "resolve manually"}\n`
        + `  (write-side leak guard, decision 1004; the read-side counterpart is /threadmill-resume's base-branch guard.\n`
        + `   Starting a NEW run from this checkout? Set SAFE_BASE to this checkout's own branch.)`);
    }
  }
}

const lockTimeoutMs = Number(process.env.LOCK_TIMEOUT || 30) * 1000;
let writeLockDir = path.join(safeWt, safeDirName, ".write-lock");   // a DIRECTORY (atomic mkdir)
const STALE_LOCK_MS = 120000;                                          // a lock older than 2 min is presumed orphaned

// ---- cross-OS lock via atomic mkdir (no flock dependency) ----
// We hold the lock the moment mkdir succeeds; register the cleanup on 'exit' so that EVERY exit path
// — normal return, thrown error, or die()'s process.exit() mid-section — releases it. Without this,
// a die() inside the critical section would orphan the lock (catalogue C12, flock starvation).
let lockHeld = false;
function releaseLock() { if (lockHeld) { try { fs.rmSync(writeLockDir, { recursive: true, force: true }); } catch {} lockHeld = false; } }
// ORDERING IS LOAD-BEARING. Node fires exit listeners in registration order, so the worktree
// rollback must be registered BEFORE the lock release — otherwise a writer dying mid-mutation
// releases the lock and only then reconciles the worktree, unlocked, and reverts the file the
// next writer has just legitimately written. `rollbackUncommitted` is defined further down; the
// thunk defers the lookup to call time (hoisting gives us the binding, not the value).
process.on("exit", () => rollbackUncommitted());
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

// ---- THE MERGE WINDOW: a worktree mid-operation is not a record anyone may write into ----------
// Backlog 20260911-0010. The orchestrator used to collect a member by running `git merge` INSIDE the
// coordination worktree — the one worktree every live agent's write commits through. The write-lock
// serialises WRITERS; it knows nothing of a merge somebody started outside it. And a write in that
// window is not merely "a commit that lands inside the merge": `stageAndCommit` opens with a bare
// `git reset`, and git's reset DELETES MERGE_HEAD and collapses every unmerged entry — so the write
// exits 0 while silently aborting the merge it walked into, leaving conflict markers in the tree as an
// ordinary modification and the member's branch no longer a parent of anything. Verified on git 2.45.
// Nothing about the old design prevented it; on close-the-books four writers were live across such
// a window and it was luck that none of them wrote.
//
// So every write mode asks this FIRST, inside the lock, before any git state is touched (the mirror
// catch-up, an edit-cmd, a mutation, the reset): is this worktree in the middle of something? The
// answer comes from git itself — per-worktree refs through `rev-parse` and `--git-path`, never a
// hard-coded `.git/MERGE_HEAD`, because in a linked worktree (which `_safe` is) that file lives in the
// main clone's `.git/worktrees/<name>/`. Unmerged index entries count on their own: a conflicted
// `stash pop` leaves exactly those and no *_HEAD at all. The refusal is ONE line with a grep-able
// marker (MID-MERGE, whatever the operation), and it hands the fix to whoever owns the operation —
// never to the writer, who must not abort someone else's merge to get its own write through.
const MID_OPERATIONS = [
  // [the ref git leaves, what it means, the command family that finishes or aborts it]
  ["MERGE_HEAD", "a merge", "merge"],
  ["CHERRY_PICK_HEAD", "a cherry-pick", "cherry-pick"],
  ["REVERT_HEAD", "a revert", "revert"],
  ["REBASE_HEAD", "a rebase", "rebase"],
];
function midOperation() {
  const unmerged = [...new Set(git(["ls-files", "--unmerged"], safeWt).out.split("\n")
    .filter(Boolean).map((l) => l.slice(l.indexOf("\t") + 1)))];
  let op = null;
  for (const [ref, what, cmd] of MID_OPERATIONS) {
    const r = git(["rev-parse", "-q", "--verify", ref], safeWt);
    if (r.code === 0 && r.out) { op = { what, cmd, marker: `${ref} ${r.out.slice(0, 7)}` }; break; }
  }
  // A rebase between stops (or an `am`) carries its state dir without always carrying REBASE_HEAD.
  if (!op) for (const d of ["rebase-merge", "rebase-apply"]) {
    const p = git(["rev-parse", "--git-path", d], safeWt).out;
    if (p && fs.existsSync(path.resolve(safeWt, p))) { op = { what: "a rebase", cmd: "rebase", marker: d }; break; }
  }
  if (!op && !unmerged.length) return null;
  const shown = unmerged.slice(0, 3).join(", ") + (unmerged.length > 3 ? `, +${unmerged.length - 3} more` : "");
  const paths = unmerged.length ? `${unmerged.length} unmerged path${unmerged.length > 1 ? "s" : ""}: ${shown}` : "";
  const wt = JSON.stringify(safeWt);
  if (op) return {
    state: `is in the middle of ${op.what} (${op.marker}${paths ? `; ${paths}` : ""})`,
    fix: `finish it (git -C ${wt} ${op.cmd} --continue) or abort it (git -C ${wt} ${op.cmd} --abort)`,
  };
  return {
    state: `has ${paths} and no merge, cherry-pick, revert or rebase in progress (a conflicted stash pop or checkout -m leaves exactly this)`,
    fix: `resolve them (git -C ${wt} add <path>) or restore them (git -C ${wt} checkout HEAD -- <path>)`,
  };
}
function refuseMidOperation() {
  const m = midOperation();
  if (!m) return;
  die(`MID-MERGE — refusing to write: the coordination worktree ${safeWt} ${m.state}. `
    + `A commit now would land inside that operation, and this writer's own reset would silently abort it. `
    + `Nothing was written. It is not this writer's to resolve: whoever started it must ${m.fix}, then retry — `
    + `and collect in a throwaway worktree, never inside this one (references/launch-modes.md → Collecting a milestone; backlog 20260911-0010).`);
}

// ---- THE HELD LOCK IS NOT RECORD CONTENT, WHATEVER THE CALLER NAMED --------------------------
// Backlog 20260909-2200-write-lock-committed-by-broad-stage. We hold `<SAFE>/.write-lock/` for the
// whole write, so a directory-wide stage — `--stage ".safe"`, the coarse path an orchestrator
// moving many files at once reaches for — captures the LIVE lock and commits it. It happened:
// commit 4b0ddff froze `32973 2026-09-09T21:23:45Z` into version control. Two things then go wrong
// and only the second is cosmetic:
//   1. A CHECKOUT INHERITS A HELD LOCK. Anyone on that commit gets a lock owned by a PID that may
//      not exist on their machine. withLock() above recovers a lock left behind by a dead PROCESS,
//      and its 2-minute mtime test is the wrong instrument for one git just wrote: the mtime is the
//      checkout's, so a fresh clone waits out LOCK_TIMEOUT and dies for no reason.
//   2. EVERY WRITER DIRTIES THE TREE. The release on exit shows up as ` D <SAFE>/.write-lock/owner`
//      in an otherwise clean worktree — noise that trains agents to ignore `git status`.
// `.gitignore` carries `.safe/.write-lock/` now and that is the repo's half of the fix. This is the
// toolchain's half, and it is the half that generalises: an ignore rule names ONE record dir, so a
// repo whose record is `.ledger/` or a `field.yml safe.dir` is not covered by it, a clone that
// never landed the rule is not covered by it, and one `git add -f` walks through it. So the refusal
// lives HERE, beside the mkdir that creates the thing, and it travels with `writeLockDir` — which
// `--migrate` reassigns after the rename.
//
// Repo-relative, forward-slashed, for `git` and for the messages. null iff the lock somehow sits
// outside the coordination worktree, in which case no stage under it can reach the lock anyway.
function writeLockRel() {
  const rel = path.relative(safeWt, writeLockDir).split(path.sep).join("/");
  return rel && !rel.startsWith("..") ? rel : null;
}
// Path identity, not string prefix: `.safe/.write-lock`, `./.safe/.write-lock/owner` and the
// absolute form are one answer, and `.safe/.write-lock-backup` is not a hit.
function underWriteLock(p) {
  const abs = path.resolve(safeWt, p);
  return abs === writeLockDir || abs.startsWith(writeLockDir + path.sep);
}
// A caller who NAMES the lock is refused and told why — there is no legitimate write of it.
function refuseWriteLockPaths(paths) {
  const named = paths.filter(underWriteLock);
  if (!named.length) return;
  const rel = writeLockRel() || writeLockDir;
  die(`refusing to stage ${named.join(", ")}: that is ${rel}, this process's own live write-lock — `
    + `runtime state, never record content.\n`
    + `  Its whole meaning is "someone is writing RIGHT NOW"; committed, it asserts that forever, and `
    + `a checkout of that commit inherits a lock held by PID ${process.pid} on a machine that may not `
    + `have it (backlog 20260909-2200 — it happened, in 4b0ddff).\n`
    + `  → stage the record content you mean instead. A lock ALREADY tracked from such a commit is a `
    + `one-time repair, not a write: \`git rm --cached ${rel}/owner\` plus the .gitignore rule.`);
}
// A coarse stage is legitimate — it just must not sweep the lock in. `:(exclude)` narrows EVERY
// positive pathspec of the same `git add`, so one appended magic path covers whatever was listed.
function writeLockExclude() {
  const rel = writeLockRel();
  return rel ? [`:(exclude)${rel}`] : [];
}
// Belt to that brace, and the post-condition the fixture watches: re-read the INDEX and drop
// anything under the lock that reached it anyway (a git too old for the pathspec magic, an add from
// some other code path, a lock tracked in HEAD). Unstaging rather than dying — the write itself is
// legitimate; only this one path is not.
function unstageWriteLock() {
  const staged = git(["diff", "--cached", "--name-only"], safeWt).out.split("\n").filter(Boolean);
  const hits = staged.filter(underWriteLock);
  if (!hits.length) return;
  const rs = git(["reset", "-q", "--", ...hits], safeWt);
  if (rs.code !== 0) die(`refusing to commit a held write-lock: ${hits.join(", ")} reached the index and `
    + `could not be unstaged (${rs.err || "git reset failed"}) — backlog 20260909-2200.`);
  console.error(`safe-write: dropped ${hits.join(", ")} from the commit — a held write-lock is never `
    + `record content (backlog 20260909-2200)`);
}

const safeDir = path.join(safeWt, safeDirName);
const agentFile = (id) => {
  const dir = path.join(safeDir, "agents");
  const hit = fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => f.startsWith(id + "-") && f.endsWith(".json")) : null;
  return hit ? path.join(dir, hit) : null;
};

// G7: stage by name, then DISTINGUISH "nothing to commit" (git diff --cached --quiet → 0, return
// false) from a real commit failure (hook, unset identity, …) which must hard-die — a silently
// dropped safe write is corruption.
// A record path that an ignore rule covers cannot be tracked, and `git add` says so in git's words
// only ("The following paths are ignored…"), which names neither the rule nor the repair. Repos
// that keep the record out of their feature branches with a `.safe/` rule hit this on the very
// first write. Refused here, by name, rather than forced: `add -f` on a coarse stage would walk
// through every OTHER ignore rule under the record too. Tracked files are never "ignored", so this
// costs nothing once the record exists.
function refuseIgnoredRecordPaths(paths) {
  const hit = git(["check-ignore", "-v", "--", ...paths], safeWt);
  if (hit.code !== 0 || !hit.out) return;                 // 1 = none ignored; 128 = not our call to make
  const first = hit.out.split("\n")[0];                   // <source>:<line>:<pattern>\t<path>
  const [rule, p] = first.split("\t");
  const on = worktreeBranch();
  die(`refusing to stage ${p || paths[0]}: an ignore rule covers it${on ? ` on '${on}'` : ""}, so git will not track the record here.\n`
    + `  rule: ${rule}\n`
    + `  The record must be TRACKED on its coordination branch, and only there. One-time repair, on this branch only:\n`
    + `    delete that rule from the file named above inside ${safeWt}, then\n`
    + `    git -C ${safeWt} commit -m "the record is tracked on its coordination branch" -- <that file>\n`
    + `  Leave the rule on your other branches — it is what keeps the record out of them.`);
}
function stageAndCommit(paths, message) {
  if (!paths.length) die("nothing to stage");
  if (!message) die("no commit message");
  refuseWriteLockPaths(paths);      // the lock is never content — see the block beside withLock()
  refuseIgnoredRecordPaths(paths);
  // Commit ONLY the named paths. `git commit` without pathspecs commits the WHOLE INDEX, so
  // anything another code path left staged rides along — and one does: a reconcile whose re-run
  // die()s leaves the paths it restored with `git checkout <ref> -- p` sitting in the index, and
  // rollbackUncommitted early-returns once the local commit landed. The next writer would then
  // commit stale copies of OTHER agents' files, breaking the "stage only what this call names,
  // never -A" invariant this bin states in its header. Resetting first makes the invariant true
  // by construction instead of by everyone-else's-good-behaviour.
  git(["reset", "-q"], safeWt);
  const add = git(["add", ...paths, ...writeLockExclude()], safeWt);
  if (add.code !== 0) die("git add failed: " + add.err);
  unstageWriteLock();                          // BEFORE the emptiness test: a stage whose only
                                               // content was the lock is "nothing to commit", not a
                                               // commit of the lock.
  if (git(["diff", "--cached", "--quiet"], safeWt).code === 0) return false;  // genuinely nothing staged
  const ci = git(commitArgs(message), safeWt);
  if (ci.code !== 0) die("git commit failed: " + (ci.err || ci.out));
  localCommitted = true;                                                     // truth landed — never roll back
  return true;
}

// ════════════════════════════════════════════════════════════════════════════════════════════
// THE MIRROR (safe.push) — docs/rfcs/2026-07-11-safe-push-design.md. Runs strictly AFTER a
// successful local commit and can never un-commit, rewrite, or block it.
// ════════════════════════════════════════════════════════════════════════════════════════════
const remoteRef = () => `${remote}/${base}`;
const headSha = () => git(["rev-parse", "HEAD"], safeWt).out;
const remoteRefExists = () => git(["rev-parse", "--verify", "--quiet", remoteRef()], safeWt).code === 0;
// A fetch of `<remote> <base>` fails the SAME way (exit 128) whether the remote is down or merely
// lacks that branch — and the second is the state of EVERY new run branch until its first push
// (backlog 20260911-1130). Reading both as "unreachable" meant the mirror never created the branch,
// retried the identical fetch on every write, and blamed the network while `git push` would have
// said `[new branch]`. ls-remote answers the question the fetch cannot: exit 2 is git's documented
// "reachable, no such ref" (--exit-code), 0 is "it is there", anything else is the network.
// Deliberately NOT the local tracking ref: `<remote>/<base>` can outlive a branch deleted upstream.
function remoteBranchState() {
  const r = git(["ls-remote", "--exit-code", remote, `refs/heads/${base}`], safeWt, { timeout: FETCH_TIMEOUT_MS });
  if (r.timedOut) return "unreachable";
  return r.code === 0 ? "present" : r.code === 2 ? "absent" : "unreachable";
}
// "Behind" is a POSITIVE determination available only from a SUCCESSFUL fetch: the remote carries
// commits our local record lacks. A failed/timed-out fetch is UNKNOWN, never "behind" (rf1).
const remoteIsAhead = () => remoteRefExists() && git(["merge-base", "--is-ancestor", remoteRef(), "HEAD"], safeWt).code !== 0;
const localOnlyCount = () => {
  if (!remoteRefExists()) return 0;
  const r = git(["rev-list", "--count", `${remoteRef()}..HEAD`], safeWt);
  return r.code === 0 ? (Number(r.out) || 0) : 0;
};
// TRACKED files under the record dir that differ from HEAD (worktree or index). Untracked paths are
// deliberately NOT counted: `reset --hard` leaves them alone, and our own held `<SAFE>/.write-lock`
// is an untracked directory by construction — counting it would make every write look dirty.
function trackedModified() {
  const a = git(["diff", "--name-only", "--", safeDirName], safeWt);
  const b = git(["diff", "--cached", "--name-only", "--", safeDirName], safeWt);
  return new Set([...a.out.split("\n"), ...b.out.split("\n")].filter(Boolean));
}

// ---- all-or-nothing local phase ---------------------------------------------------------------
// The old remote-backed path opened every write with `fetch + reset --hard`, which silently swept up
// whatever a PREVIOUS write left behind when it died between "mutation wrote the file" and "commit"
// (a `--send --block` refused because the sender holds a lock, a failing `--edit-cmd`, …). Local-first
// has no such sweep, so that debris would persist and — worse — the NEXT mutation would read it as
// committed state. So the local phase rolls itself back instead: anything WE modified and did not
// commit is restored from HEAD on every exit path, including die()'s process.exit mid-mutation.
// Modifications that were already there when we took the lock are the OPERATOR's and are never
// touched (decision 1004: a corrected run.json must stick).
let preWriteDirty = null;      // Set of tracked paths already modified when we took the lock
let localCommitted = false;    // once true the commit is truth and nothing rolls back
function rollbackUncommitted() {
  if (localCommitted || preWriteDirty === null) return;
  for (const p of trackedModified()) {
    if (preWriteDirty.has(p)) continue;
    git(["checkout", "HEAD", "--", p], safeWt);            // per-path: a pathspec absent from HEAD must not abort the rest
  }
}
// The rollback MUST run while we still hold the write-lock. Node fires exit listeners in
// REGISTRATION order, and releaseLock is registered earlier (see the note beside it), so
// registering this one here would release the lock first and then reconcile the worktree
// unlocked: a writer that died mid-mutation would recompute trackedModified() while the next
// writer — polling every 200ms — had already acquired the lock and written its own agent file,
// and would `git checkout HEAD --` that file as "modified and not mine". The victim's
// stageAndCommit then finds nothing staged, prints "nothing to commit" and exits 0. A silently
// dropped write is exactly the corruption the G7 note above exists to prevent, so the ordering
// is load-bearing: rollback is wired at the same place the lock is taken, not here.

// Uncommitted OPERATOR edits under the record dir, sampled once before the mutation runs. Decision
// 1004's "an operator-corrected run.json must actually stick": the old write path checked out the
// run branch and restored the committed foreign copy over the correction. Local-first never resets
// at all, and the two places the mirror would (catch-up, reconcile) stand down while these exist.
const recordDirty = () => !!(preWriteDirty && preWriteDirty.size > 0);

// Multi-writer JSON never gets blind-replayed onto a diverged remote — its invariants (fence values,
// epoch CAS, session label) are re-checked by RE-RUNNING the mutation against the fetched remote
// HEAD. Everything else in the record is single-writer state this machine owns, and is carried over.
function isMultiWriter(p) {
  if (p.startsWith(`${safeDirName}/locks/`)) return true;
  if (p === `${safeDirName}/run.json`) return opt.mode === "run";  // --run re-validates it itself (I1 CAS)
  return false;
}

// Reconcile for JSON CAS mutations — the I3 reset-and-rerun rule, generalized to a local backlog.
// NEVER a textual replay: a rebased JSON mutation would land state whose validation ran against a
// stale world (stale takeover, double lock). Returns null on success, or a soft-failure descriptor.
function reconcileJson(rerun, localTip, ownPaths) {
  const mb = git(["merge-base", localTip, remoteRef()], safeWt).out;
  const changed = mb
    ? git(["diff", "--name-only", mb, localTip], safeWt).out.split("\n").filter(Boolean)
    : [];
  const subjects = mb ? git(["log", "--format=%s", `${mb}..${localTip}`], safeWt).out.split("\n").filter(Boolean) : [];
  if (git(["reset", "--hard", remoteRef()], safeWt).code !== 0)
    return { marker: "MIRROR-DIVERGED", state: "diverged", detail: `could not reset the record to ${remoteRef()}` };
  // Invariant 1: single-writer state this machine owns is preserved EXACTLY across the reconcile —
  // EXCEPT the paths this very write produced, which the re-run below regenerates from scratch.
  // Restoring those would be a textual replay wearing a state-carry disguise: `--send` would find
  // its own restored thread file and APPEND a second copy of the message to it.
  const restored = [];
  for (const p of changed) {
    if (isMultiWriter(p)) continue;
    if (ownPaths.has(p)) continue;                                                 // the re-run owns it
    if (git(["cat-file", "-e", `${localTip}:${p}`], safeWt).code !== 0) continue;   // deleted locally — keep remote's
    if (git(["checkout", localTip, "--", p], safeWt).code === 0) restored.push(p);
  }
  const m = rerun();                       // dies HARD on a coordination refusal (EPOCH-MOVED / LOST / takeover)
  const paths = [...(m ? m.paths : []), ...restored];
  if (!paths.length) return { ok: true, m };                                        // validated no-op
  // Invariant 5: the common online case mirrors 1:1; a real backlog is consolidated with an audit
  // breadcrumb enumerating the folded local commit subjects.
  let message = m ? m.message : `safe(${agentId || ORCH}): mirror reconcile against ${remoteRef()}`;
  if (subjects.length > 1) message += "\n\nfolded local commits:\n" + subjects.map((s) => `- ${s}`).join("\n");
  stageAndCommit(paths, message);          // false (nothing changed vs the remote) is fine — push is then a no-op
  return { ok: true, m };
}

// Reconcile for plain-content stages — textual replay IS correct here, so rebase the local-only
// commits onto the fetched remote HEAD. An unresolvable conflict aborts and soft-fails.
function reconcileContent() {
  if (git(["rebase", remoteRef()], safeWt).code !== 0) {
    git(["rebase", "--abort"], safeWt);
    return { marker: "MIRROR-DIVERGED", state: "diverged",
      detail: "content rebase conflict — local record intact; mirror needs operator reconciliation" };
  }
  return { ok: true };
}

// ---- catch-up BEFORE the mutation (mirror ON only) ------------------------------------------
// With the mirror on, the remote run branch is shared state: another machine's folds, and a
// promoted milestone merge, reach it without ever passing through this machine. Validating a
// coordination mutation against a knowingly-stale local snapshot would produce spurious HARD
// refusals (a grace clock that already elapsed remotely, a lock already released there) — the
// mutation would die before the mirror phase ever got the chance to re-run it against the truth.
// So: one bounded SOFT fetch, and a FAST-FORWARD only. Never `reset --hard`: a local backlog
// (accumulated during an outage, or after the knob was flipped on) is the mirror reconcile's job,
// not something to silently discard. A failed fetch just proceeds on local state — that is the
// local-first guarantee. With the mirror OFF this never runs: no fetch, ever.
function catchUpBeforeWrite() {
  if (!pushEnabled()) return;
  if (git(["fetch", remote, base], safeWt, { timeout: FETCH_TIMEOUT_MS }).code !== 0) return;   // UNKNOWN → stay local
  if (!remoteIsAhead()) return;
  if (localOnlyCount() > 0) return;                       // backlog present → the reconcile owns it
  if (recordDirty()) {                                    // decision 1004: never reset over an operator's edit
    console.error(`safe-write: uncommitted changes under ${safeDirName} — writing against the local record (mirror catch-up skipped)`);
    return;
  }
  git(["reset", "--hard", remoteRef()], safeWt);          // pure fast-forward: nothing local is lost
}

// Returns the (possibly re-run) mutation whose `success` the caller should report.
async function mirrorPhase(kind, rerun, m0) {
  if (!pushEnabled()) {
    writeMirrorStatus("off", "safe.push is off — the safe is local-only (no remote mirror, no network)");
    return m0;
  }
  const t0 = Date.now();
  let localTip = headSha();
  let m = m0;
  // Record-relative paths this write itself produced (mutation paths arrive absolute).
  //
  // A RE-RUN PRODUCES ITS OWN PATHS, AND THEY JOIN THIS SET (backlog 20260812-0200). The set was
  // computed ONCE, from `m0`, and the attempt loop below can reconcile MORE THAN ONCE — every push
  // rejection re-fetches, and a remote that advanced again re-enters `reconcileJson`. On that second
  // reconcile the paths the FIRST re-run produced were not in `ownPaths`, so the restore loop
  // treated them as single-writer state to carry across the reset and `git checkout`-ed them back.
  // The re-run then found its own restored file and appended to it: a `--send`/`--reply` message
  // duplicated inside a durable thread, which is a record defect no later write can see, let alone
  // repair. Refreshing the set is what makes "the re-run regenerates them from scratch" true for
  // every re-run rather than only the first.
  //
  // UNION, never replacement. A path from an earlier attempt that no longer exists locally simply
  // never appears in `changed` again, so carrying it is inert; dropping it would re-open exactly the
  // window above for the shape where a re-run's path set SHRINKS. This is also what keeps cs1's
  // `--run --open` pin true through a second reconcile: the opener's archive paths stay owned, so
  // the re-run archives nothing twice (S102-cs1 leg 4).
  const ownPathsOf = (mu) => (mu ? mu.paths : []).map((p) => path.relative(safeWt, path.resolve(safeWt, p)));
  const ownPaths = new Set(ownPathsOf(m0));
  const restoreLocal = () => { if (localTip && headSha() !== localTip) git(["reset", "--hard", localTip], safeWt); };
  const soft = (marker, state, detail) => {
    restoreLocal();
    console.error(`safe-write: ${marker}: ${detail}`);
    writeMirrorStatus(state, `${marker}: ${detail}`, { pendingCommits: localOnlyCount() });
    // Same exit, extra marker: the fence such a mode establishes is same-machine-only until the
    // commit is confirmed on the remote (rf1 — no exception to the fail-SOFT shape).
    if (CROSS_MACHINE_CRITICAL.has(opt.mode))
      console.error("safe-write: PROVISIONAL (local-only — cross-machine fence NOT established)");
    return m;
  };

  let delay = PUSH_BACKOFF_MS;
  for (let attempt = 1; attempt <= MAX_PUSH_ATTEMPTS; attempt++) {
    if (Date.now() - t0 > MIRROR_BUDGET_MS)
      return soft("MIRROR-PENDING", "pending", `mirror budget (${MIRROR_BUDGET_MS / 1000}s) exhausted — committed locally; retrying on next write`);
    const f = git(["fetch", remote, base], safeWt, { timeout: FETCH_TIMEOUT_MS });
    // ABSENT is not UNREACHABLE: a run branch the remote has never seen is created by this push
    // (plain push, never --force — a ref that does not exist cannot be overwritten). Nothing to
    // reconcile against, so the reconcile is skipped along with the stale tracking ref it would read.
    const absent = f.code !== 0 && !f.timedOut && remoteBranchState() === "absent";
    if (f.code !== 0 && !absent)
      return soft("MIRROR-PENDING", "pending", `mirror unreachable — committed locally; retrying on next write${f.timedOut ? ` (fetch timed out after ${FETCH_TIMEOUT_MS / 1000}s)` : ""}`);
    if (!absent && remoteIsAhead()) {
      if (recordDirty())
        return soft("MIRROR-DIVERGED", "diverged",
          `uncommitted changes under ${safeDirName} in ${safeWt} — refusing to reset over them; local record intact`);
      const r = kind === "content" ? reconcileContent() : reconcileJson(rerun, localTip, ownPaths);
      if (!r.ok) return soft(r.marker, r.state, r.detail);
      if (r.m) { m = r.m; for (const p of ownPathsOf(r.m)) ownPaths.add(p); }   // the re-run's paths are OURS now
      localTip = headSha();
    }
    // The create push names the FULL ref: `HEAD:<base>` cannot tell git whether a destination that
    // does not exist yet is a branch or a tag when HEAD is detached, which a coordination worktree
    // legitimately may be.
    if (git(["push", remote, absent ? `HEAD:refs/heads/${base}` : `HEAD:${base}`], safeWt).code === 0) {
      writeMirrorStatus("in-sync", absent ? `created ${remoteRef()} — the remote did not carry this branch yet (first push)` : `mirrored to ${remoteRef()}`, { success: true });
      return m;
    }
    console.error(`safe-write: push rejected (attempt ${attempt}/${MAX_PUSH_ATTEMPTS}) — remote advanced; re-fetching and reconciling`);
    if (attempt < MAX_PUSH_ATTEMPTS) { await sleep(delay); delay *= 2; }
  }
  return soft("MIRROR-BEHIND", "pending",
    `push contention unresolved after ${MAX_PUSH_ATTEMPTS} attempts — committed locally; the next write retries`);
}

// ---- mutations (each runs against the FRESH committed state and is safe to re-run) ----
// A mutation returns null (validated no-op, nothing to commit) or
// { paths: [...], message: "...", success?: () => void }  — success runs only after the push landed.

// <agentId>'s local mirrors (.agent-beacon.local.json / .agent-resume.local.json) live in ITS checkout,
// resolved exactly as safe-beat writes them (bin/lib/beacon-mirror.mjs): an explicit BEACON_FILE /
// RESUME_FILE; else, when this runs from outside the worktree <agentId>'s agent file records, that
// worktree; else the cwd. A reader left on the bare cwd would fold the session's main-checkout mirror
// as <agentId>'s the moment the beat stopped writing there. Pass `worktree` when the agent file is in hand.
function localMirror(kind, worktree) {
  if (worktree === undefined) {
    const af = agentId ? agentFile(agentId) : null;
    try { worktree = af ? (readJSON(af).worktree ?? null) : null; } catch { worktree = null; }
  }
  return mirrorPath(kind, { id: agentId, cwd: callerCwd, worktree });
}

// Snapshot of the caller's local beacon mirror — embedded in lock files so a claimant can tell
// "a migration legitimately taking a while" from "hung" without opening the holder's agent file.
function localBeaconSnapshot() {
  const src = localMirror("beacon").file;
  if (!src || !fs.existsSync(src)) return null;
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

function mutBeacon() {
  if (!agentId) die("--beacon needs AGENT_ID");
  const af = agentFile(agentId);
  if (!af) die(`agent file for ${agentId} not found in ${safeDir}/agents/`);
  const agent = readJSON(af);
  const beaconAt = localMirror("beacon", agent.worktree ?? null);
  if (!beaconAt.file) die(`--beacon: ${beaconAt.checkout} is ${beaconAt.owner}'s checkout (its .agent-session.md) and the record names `
    + `no worktree for ${agentId} — refusing to fold ${beaconAt.owner}'s mirror as ${agentId}'s. Run from ${agentId}'s own worktree, or set BEACON_FILE.`);
  const src = beaconAt.file;
  if (!fs.existsSync(src)) die(`local beacon ${path.basename(src)} not found at ${src}`);
  const beacon = readJSON(src);
  // D2: fold the resume mirror in the same commit (the successor's compact state).
  const resumeAt = localMirror("resume", agent.worktree ?? null).file;
  let resume = null;
  if (resumeAt && fs.existsSync(resumeAt)) {
    try { resume = readJSON(resumeAt); } catch { die(`resume mirror ${resumeAt} is not valid JSON`); }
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
  // rc3: keep top-level `status` consistent with the folded beacon phase. The status table, the
  // wave gate and the panel's SSE liveness gate all key on `agent.status`; `beacon.phase` alone is
  // invisible to them, so a fold to phase "done" that left status at "booting" made every
  // collected Peasant read as booting/dead. Only ever ADVANCE out of a boot/dispatch status —
  // never clobber a deliberate blocked/waiting status set by --send or the ready-gate.
  const ADVANCEABLE = new Set(["booting", "dispatched", "idle", "working", null, undefined]);
  if (embedded.phase === "done" && ADVANCEABLE.has(agent.status)) agent.status = "done";
  else if (embedded.phase && embedded.phase !== "done" && (agent.status === "booting" || agent.status === "dispatched")) agent.status = "working";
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
    paths, message: opt.message || `safe(${agentId}): beacon update`,
    // The fold IS the triage cadence: after every successful fold, print the machine-made INBOX
    // summary so the agent cannot miss a waiting thread.
    success: () => console.log(localInboxSummary(agentId)),
  };
}

function localInboxSummary(id) {
  const tdir = path.join(safeDir, "threads");
  const adir = path.join(safeDir, "agents");
  const { summary } = scanInbox(id,
    () => (fs.existsSync(tdir) ? fs.readdirSync(tdir) : []),
    (f) => fs.readFileSync(path.join(tdir, f), "utf8"),
    fs.existsSync(adir) ? fs.readdirSync(adir) : []);
  return summary;
}

// Beat freshness for decision 0403's liveness gate: newest of the <id>.jsonl last-line ts and the
// file mtime (a truncated/garbled tail must not fake staleness — same rule as safe-beat --check-threadmill).
// Returns { hasBeat, ageMs }. hasBeat=false ⇒ no beat file ⇒ never beat ⇒ ephemeral subagent / dead.
function beatAge(dir, id) {
  const bf = path.join(dir, `${id}.jsonl`);
  if (!fs.existsSync(bf)) return { hasBeat: false, ageMs: Infinity };
  let lastTs = 0;
  try {
    const lines = fs.readFileSync(bf, "utf8").trim().split("\n").filter(Boolean);
    if (lines.length) lastTs = Date.parse(JSON.parse(lines[lines.length - 1]).ts) || 0;
  } catch { /* unreadable tail — fall back to mtime */ }
  let mtime = 0;
  try { mtime = fs.statSync(bf).mtimeMs; } catch { /* vanished */ }
  return { hasBeat: true, ageMs: Date.now() - Math.max(lastTs, mtime) };
}

// Append ONE fast-lane line to local_beats_dir/inbox-<id>.md — the one wire, bin/lib/fast-lane.mjs
// (`- <text> (hash: <h>)`, acked by that hash; selftest S29). Off-git, best-effort: the git-thread
// mirror is the durable record, so a beat-dir write failure must NOT fail the broadcast. Returns the
// hash (or null if it couldn't write).
function fastLaneDeliver(dir, id, text) {
  const r = appendFastLane(dir, id, text);
  return r.ok ? r.hash : null;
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
          `  ${HELPER_INVOCATION} --send ${cur.holder} --topic lock-eta --message "ETA on lock '${opt.lock}'? I need it for <why>"`);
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
    paths: [lf], message: `safe(${agentId}): acquire lock ${opt.lock} (fence ${fence})`,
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
  return { paths: [lf], message: `safe(${agentId}): release lock ${opt.lock} (fence ${cur.fence})` };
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
    paths: [lf], message: `safe(${agentId}): mark lock ${opt.lock} suspect (holder ${cur.holder})`,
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
  const claimant = agentId || ORCH;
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
        message: `safe(${claimant}): false alarm — holder ${cur.holder} heartbeat fresh, lock ${opt.lock} restored to held`,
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
    paths: [lf], message: `safe(${claimant}): reclaim lock ${opt.lock} from dead ${opt.dead} (fence ${fence})`,
    success: () => console.log(`RECLAIMED fence=${fence}`),
  };
}

// ---- messaging (durable git threads, D7) ----
const threadsDir = () => path.join(safeDir, "threads");
const fmtTs = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
};

// Mint a filename stem that does not collide with an existing file in `dir`. `fmtTs` is minute-
// granular, so a same-minute re-issue (e.g. a 0404 /threadmill-resume re-fan, or a repeated --send on
// the same topic) recomputes an identical stem; without this guard fs.writeFileSync would CLOBBER the
// earlier file (a resolved save thread, a prior broadcast record). Append -2, -3, … on collision.
// One owner for the idiom that used to be pasted at each call site.
function uniqueStem(dir, stem, ext) {
  let id = stem;
  for (let n = 2; fs.existsSync(path.join(dir, id + ext)); n++) id = `${stem}-${n}`;
  return id;
}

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
  if (!af) die(`--block needs your agent file — senders without one (user, the orchestrator) cannot block`);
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
  if (to !== "broadcast" && !isOrchestrator(to) && !agentFile(to)) die(`unknown addressee '${to}' — no agents/${to}-*.json (use an agent id, '${ORCH}', or 'broadcast')`);
  if (!opt.topic) die("--send needs --topic");
  if (!/^[a-z0-9]+(-[a-z0-9]+){0,3}$/.test(opt.topic)) die(`--topic must be 1-4 kebab words (got '${opt.topic}')`);
  if (!opt.message) die("--send needs --message (use '-' for stdin)");
  if (opt.onBehalfOf && (opt.onBehalfOf !== "user" || !isOrchestrator(from)))
    die(`--on-behalf-of user is orchestrator-relay provenance only (sender must be ${ORCH})`);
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
    message = `safe(${from}): follow-up in ${tid}`;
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
    message = `safe(${from}): open thread with ${to} re ${opt.topic}`;
    // Same commit: track the thread in the sender's own agent file. Senders without an agent file
    // (user, threadmill) simply skip this — the thread itself is the record.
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
  // broadcast self-claim, or the orchestrator (the documented deadlock-break allowance).
  const addressedToMe = fm.addressed_to === from;
  const permitted = from === fm.opened_by || addressedToMe || fm.addressed_to === "broadcast"
    || fm.redirected_to === from || isOrchestrator(from);
  if (!permitted) die(`you (${from}) are neither opener nor addressee of ${tid} — open your own thread`);
  if (opt.reopen && from !== fm.opened_by && !isOrchestrator(from)) die(`--reopen is the opener's call (opener: ${fm.opened_by})`);
  text = appendSection(text, from, opt.message);
  text = setFmField(text, "updated", nowISO());
  if (opt.resolve) text = setFmField(text, "status", "resolved");
  if (opt.reopen) text = setFmField(text, "status", "open");
  if (opt.redirect) text = setFmField(text, "redirected_to", opt.redirect);
  fs.writeFileSync(tf, text);
  const paths = [tf];
  let unblocked = false;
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
        unblocked = true;
      }
      writeJSON(af, agent);
      paths.push(af);
    }
  }
  // THE RECEIPT (backlog 20260808-0600). `--send` has printed `SENT <tid>` since it existed; this
  // path returned no `success` handler at all, so a reply — and a resolve, a redirect, a reopen —
  // landed in the record while the caller's terminal stayed EMPTY. Silence is the one output a
  // coordination command must never produce: the caller cannot distinguish "committed" from
  // "swallowed" without opening the thread file, and an agent that cannot tell writes it twice.
  // One line, the shape `SENT` already established (MARKER + thread id), naming the EFFECT rather
  // than the mode: --resolve/--redirect/--reopen each imply the reply that carries them, so a
  // second REPLIED line would be noise, and the state change is the part the caller must see. The
  // block-bundle clear is appended when it fired, because it changed the caller's OWN status.
  const marker = opt.resolve ? "RESOLVED" : opt.reopen ? "REOPENED" : opt.redirect ? "REDIRECTED" : "REPLIED";
  const detail = (opt.redirect ? ` -> ${opt.redirect}` : "") + (unblocked ? " (unblocked)" : "");
  return {
    paths, message: `safe(${from}): reply in ${tid}`,
    success: () => console.log(`${marker} ${tid}${detail}`),
  };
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
    paths: [af], message: `safe(${opt.claim}): claim epoch ${agent.epoch}`,
    success: () => console.log(`CLAIMED epoch=${agent.epoch}`),   // rewrite .agent-session.md with this
  };
}

// `--run --migrate-orch-key` — the ONE command the pre-rebrand-record hard error names, and the
// only reason that error is a diagnosis rather than a dead end (decision 1204's pattern: refuse
// loudly, then hand over a migration that actually runs). It renames the committed run.json's
// orchestrator block from the legacy key to the canonical one IN PLACE: same values, same session
// label, same takeover audit trail, so the very next `--run` fold sees a record it owns and the run
// carries on. It needs no run mirror — an operator meeting the error has a record, not a session —
// but it RE-KEYS ONE when it finds one (see below).
// Idempotent by construction: already-canonical is a no-op, and a record carrying BOTH keys keeps
// the canonical block and drops the dead alias (the canonical one has always been the truth).
//
// IT ALSO FIXES THE RUN MIRROR (backlog 20260812-0200). `orchBlock` refuses the legacy key in the
// committed record AND in the orchestrator's machine-local mirror, and both refusals name this one
// command — but it only ever rewrote the record. A legacy MIRROR beside a perfectly canonical
// record therefore produced a closed loop: the refusal named this command, this command printed
// `ALREADY-MIGRATED` and committed nothing, and the next `--run` read the same mirror and died
// identically. So the same re-key now runs over both files. The mirror is machine-local and
// untracked, so it is NOT a mutation path: it is written before the mutation is returned and
// reported in the success line, and a run with no mirror is simply unchanged.
//
// The re-key itself is ONE function over both files, because the two must not drift: a mirror
// re-keyed by a different rule from the record is the split-brain the dual-key era existed to
// prevent. Key ORDER is preserved — the legacy slot becomes the canonical one where it already sat,
// so the migration reads as a rename in the diff rather than a rewrite of the whole record.
function rekeyOrchBlock(obj) {
  const hasCanonical = Boolean(obj[ORCH]);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === ORCH_LEGACY) { if (!hasCanonical) out[ORCH] = v; }   // rename in place…
    else out[k] = v;                                               // …or drop, canonical already set
  }
  if (hasCanonical) out[ORCH] = obj[ORCH];
  out.updated = nowISO();
  return {
    out,
    what: hasCanonical
      ? `dropped the dead '${ORCH_LEGACY}:' alias (canonical block kept)`
      : `renamed '${ORCH_LEGACY}:' -> '${ORCH}:'`,
  };
}

function mutMigrateOrchKey() {
  const rj = path.join(safeDir, "run.json");
  if (!fs.existsSync(rj)) die(`no ${safeDirName}/run.json to migrate`);
  const record = readJSON(rj);                      // raw — orchBlock() would die on the very shape
  if (!record || typeof record !== "object") die(`${safeDirName}/run.json is not a JSON object`);

  // The mirror half, resolved first so the "nothing to do" verdict below can account for it. A
  // mirror that is absent, unreadable or not an object is nothing to re-key — never a reason this
  // escape hatch fails, because the record half may still be exactly what the operator came for.
  const loc = runMirrorLocation();
  const mirror = loc.exists ? readJSON(loc.path) : null;
  const mirrorLegacy = !!(mirror && typeof mirror === "object" && mirror[ORCH_LEGACY]);
  let mirrorWhat = null;
  if (mirrorLegacy) {
    const r = rekeyOrchBlock(mirror);
    writeJSON(loc.path, r.out);
    mirrorWhat = `${loc.named}: ${r.what}`;
  }

  const hasCanonical = Boolean(record[ORCH]);
  const hasLegacy = Boolean(record[ORCH_LEGACY]);
  if (!hasLegacy) {
    // The record needs nothing. That is ALREADY-MIGRATED only when the mirror needed nothing
    // either — otherwise this run just fixed the file the refusal was really about, and saying
    // "already migrated" is what sent the operator round the loop in the first place.
    if (mirrorWhat) {
      console.log(`MIGRATED the run mirror's orchestrator key — ${mirrorWhat}`);
      console.log(`${safeDirName}/run.json already carried '${ORCH}:' — nothing to commit. Re-run your normal --run fold now.`);
      return null;                                  // validated no-op on the RECORD: no commit, exit 0
    }
    if (!hasCanonical) die(`${safeDirName}/run.json has no orchestrator block under either name — nothing to migrate`);
    console.log(`ALREADY-MIGRATED — ${safeDirName}/run.json already carries '${ORCH}:' and no '${ORCH_LEGACY}:' key`
      + (loc.exists ? ` (and ${loc.named} carries no '${ORCH_LEGACY}:' key either)` : ""));
    return null;                                    // validated no-op: no commit, exit 0
  }
  const { out, what } = rekeyOrchBlock(record);
  writeJSON(rj, out);
  return {
    paths: [rj], message: `safe(${agentId}): migrate run.json orchestrator key (${ORCH_LEGACY} -> ${ORCH})`,
    success: () => {
      console.log(`MIGRATED run.json orchestrator key — ${what}`);
      if (mirrorWhat) console.log(`MIGRATED the run mirror's orchestrator key — ${mirrorWhat}`);
      console.log(`Session label unchanged ('${out[ORCH] && out[ORCH].session_label}') — re-run your normal --run fold now.`);
    },
  };
}

// D3: fold the Threadmill's run mirror into .safe/run.json — single writer, label-fenced, with the
// I1 CAS takeover as the ONLY way to adopt someone else's run (I4: any successor's first write).
function mutRun() {
  if (!isOrchestrator(agentId)) {
    rejectLegacyOrch(agentId, "--run");
    die(`--run requires AGENT_ID=${ORCH} — run.json has one writer`);
  }
  if (opt.migrateOrchKey) return mutMigrateOrchKey();
  if (opt.open) return mutRunOpen();            // the opener writes run.json from scratch — no mirror to fold
  // Where the mirror is: RUN_FILE outranks the canonical name. Both absences keep their own
  // sentence — an explicitly named file that is not there is a different mistake from no mirror.
  const loc = runMirrorLocation();
  if (!loc.exists) {
    if (loc.explicit) die(`run mirror ${loc.named} not found at ${loc.path}`);
    die(`run mirror not found in ${callerCwd} — looked for ${RUN_MIRROR}`);
  }
  const src = loc.path;
  const mirror = readJSON(src);
  // Named as the MIRROR, not as "run.json": this refusal's one-command fix has to point the operator
  // at the file that actually carries the legacy key (backlog 20260812-0200).
  const mine = orchBlock(mirror, `the run mirror ${loc.named}`);
  const myLabel = mine && mine.session_label;
  if (!myLabel) die(`run mirror has no ${ORCH}.session_label`);
  const rj = path.join(safeDir, "run.json");
  const committed = fs.existsSync(rj) ? readJSON(rj) : null;
  const committedBlock = orchBlock(committed, `${safeDirName}/run.json`);
  const committedLabel = committedBlock && committedBlock.session_label;
  // EVERY spelling present in the committed record, not just the preferred one. Preferring
  // `threadmill:` on read is right, but a single-key read is NOT enough to fence a takeover: a
  // writer from the other era (or a partial hand-edit) can move one key and leave the other, and a
  // successor that consults only its favourite key would then take over a run another session still
  // owns under the spelling IT reads. The ownership question is therefore asked of ALL keys, and a
  // record whose keys disagree is treated as owned-by-someone — the conservative answer.
  const committedLabels = [...new Set(
    [ORCH].map((k) => committed && committed[k] && committed[k].session_label).filter(Boolean),
  )];
  const isMine = committedLabels.length === 1 && committedLabels[0] === myLabel;
  // Dual-key write: the SAME block under both spellings, one writer, one commit. `self` is the
  // single object every mutation below touches; both keys are stamped from it at the end, so they
  // can never drift apart (that drift is the split-brain the alias exists to prevent).
  const self = { ...mine };
  const out = { ...mirror, updated: nowISO() };
  let message = `safe(${agentId}): run fold (${myLabel})`;
  if (committedLabels.length && !isMine) {
    const owner = committedLabels.length > 1 ? committedLabels.map((l) => `'${l}'`).join(" / ") : `'${committedLabels[0]}'`;
    if (!opt.takeover)
      die(`run.json belongs to session ${owner} (you are '${myLabel}') — a live orchestrator may exist. ` +
          `Takeover: --run --takeover --predecessor '${committedLabel}' (I1; verify deadness first)`);
    // I1 CAS, re-validated on the freshest committed state on every push re-run: EVERY committed
    // spelling must still name the predecessor we observed, and the predecessor must still look
    // dead. (`.every` on a split record can never pass — which is the point.)
    if (!committedLabels.every((l) => l === opt.predecessor))
      die(`takeover CAS failed — committed session_label is ${owner}, not your --predecessor '${opt.predecessor}' (another successor won the race?)`);
    const deadMin = Number(process.env.SAFE_THREADMILL_DEAD_MIN || process.env.SAFE_TRAKTOR_DEAD_MIN || process.env.LEDGER_TRAKTOR_DEAD_MIN || process.env.HUB_TRAKTOR_DEAD_MIN || 15);
    const freshest = Math.max(
      Date.parse(committedBlock.last_monitor_pass || "") || 0,
      Date.parse(committedBlock.takeover_at || "") || 0,
    );
    if (!opt.force && freshest && Date.now() - freshest < deadMin * 60000)
      die(`takeover refused — '${committedLabel}' showed activity ${Math.round((Date.now() - freshest) / 60000)}m ago ` +
          `(< T_threadmill_dead ${deadMin}m). It may be alive. --force only with explicit user confirmation.`);
    self.predecessor = opt.predecessor;
    self.takeover_at = nowISO();
    message = `safe(${agentId}): takeover from '${opt.predecessor}' (${myLabel})`;
  } else if (committedBlock) {
    // Normal fold: preserve takeover audit fields the mirror may not carry.
    if (self.predecessor === undefined) self.predecessor = committedBlock.predecessor ?? null;
    if (self.takeover_at === undefined) self.takeover_at = committedBlock.takeover_at ?? null;
  }
  // The dual key, stamped last so both spellings carry byte-identical values in this one commit.
  // rr5 deletes the alias line below and nothing else in this function.
  out[ORCH] = self;
  writeJSON(rj, out);
  const tookOver = opt.takeover && committedLabels.length > 0 && !isMine;
  return { paths: [rj], message, success: () => console.log(tookOver ? `TOOK-OVER from ${opt.predecessor}` : `RUN-FOLDED ${myLabel}`) };
}

// ---- --run --open: THE ONE WRITE THAT STARTS A RUN (backlog 20260911-1120) --------------------
// `_safe` is REUSED across runs — that is its design, not an accident — and until this mode there was
// no sanctioned way to say so. The base gate up top (see the long note there) kept a FINISHED run's
// `base_branch` authoritative, so every new run in a reused record had to be opened by a hand-made
// commit; four of this repo's runs opened that way, the last one (ac311d9) filing the ticket this
// mode closes. What the hand did, in order, is what this does — and the order is the safety:
//
//   refuse if a member might still be live  →  refuse over uncommitted record edits  →  archive the
//   predecessor blob-preserving  →  close the threads its members left open  →  write the new
//   run.json  →  ONE commit.
//
// Two properties make it safe to hand to a machine. It runs inside the write-lock like every other
// write, so `refuseMidOperation()` has already refused a `_safe` in the middle of a merge before this
// function is entered (MID-MERGE, 20260911-0010) — collection and opening cannot interleave. And it
// asks the record, not the operator, whether the previous run is over: a single non-terminal
// `agents/*.json` refuses the whole thing. A run is never displaced while anybody may still be
// writing through this worktree.
//
// Deliberately NOT here: milestone counts, waves, launch mode, the orchestrator session block. Those
// describe a run that has not been planned yet, and the orchestrator's own `--run` fold owns them —
// the opener's job is the two fields the base gate reads (`run_id`, `base_branch`), so that from its
// commit onward that gate is satisfied by construction for every other write.
const ARCHIVE_SUBDIR = ["planning", "archive"];
// The archive generation. The names are `v<N>-<run_id>` and N is the RECORD's own counter, read off
// the directory rather than stored anywhere — so the opener cannot disagree with what is on disk
// (this repo stands at v8..v11 from four hand-made archives; the next opener writes v12).
function nextArchiveVersion(rootAbs) {
  let max = 0;
  if (fs.existsSync(rootAbs))
    for (const e of fs.readdirSync(rootAbs)) {
      const m = /^v(\d+)-/.exec(e);
      if (m) max = Math.max(max, Number(m[1]));
    }
  return max + 1;
}
// Record- and machine-level facts the next run inherits verbatim. Everything else in run.json
// describes the run that just ENDED (counts, waves, the notes, the orchestrator session block, a
// `parked` stanza) and is archived with it: carrying a predecessor's `parked` block or wave map into
// a run it does not describe is worse than carrying nothing.
const RUN_CARRY_FIELDS = ["milestones_dir", "source_of_truth", "remote", "worktrees_root", "local_beats_dir"];

function mutRunOpen() {
  const runId = String(opt.open).trim();
  if (!runId) die("--open needs a run id");
  // The id becomes a DIRECTORY NAME under planning/archive/ on the next open, so it is screened the
  // same way --broadcast-save screens the target ids it puts into filenames.
  if (!/^[A-Za-z0-9._-]+$/.test(runId) || runId === "." || runId === "..")
    die(`--open: invalid run id '${runId}' (must match [A-Za-z0-9._-], no path separators — it becomes an archive directory name)`);
  const rj = path.join(safeDir, "run.json");
  const committed = fs.existsSync(rj) ? readJSON(rj) : null;
  const prevRunId = committed && committed.run_id ? String(committed.run_id) : null;

  // Idempotent, and that matters more here than anywhere: this mode is CROSS_MACHINE_CRITICAL, so a
  // soft mirror failure re-runs it against the fetched remote. Re-opening the run that is already
  // open must be a validated no-op, never a second archive pass over the run it has just opened.
  if (prevRunId && prevRunId === runId) {
    if (committed.base_branch !== base)
      die(`run.json already records run_id '${runId}' on base_branch '${committed.base_branch}', not '${base}' — `
        + `refusing to re-point a run that is already open. Fix run.json by hand, or open a different run id.`);
    console.log(`RUN-ALREADY-OPEN ${runId} on ${base}`);
    return null;
  }

  // (1) A LIVE RUN IS NEVER DISPLACED. "Terminal" is the protocol's one definition of an agent that
  // holds nothing live (TERMINAL_STATUS, decision 0403) — reused here rather than restated, because a
  // second list of statuses is a second truth about who is alive.
  // Read once, BEFORE step (3) moves these files: step (3b) needs the same list to know whose threads
  // belong to the run being archived.
  const members = listAgents();
  const nonTerminal = members.filter((x) => !TERMINAL_STATUS.has(x.status));
  if (nonTerminal.length) {
    const plural = nonTerminal.length > 1;
    die(`refusing to open run '${runId}': ${nonTerminal.length} agent file${plural ? "s" : ""} in `
      + `${safeDirName}/agents/ ${plural ? "are" : "is"} NOT terminal — `
      + `${nonTerminal.map((x) => `${x.id}(${x.status ?? "no status"})`).join(", ")}. `
      + `A run with a live member is never displaced: finish, abandon or resume `
      + `${prevRunId ? `run '${prevRunId}'` : "the current run"} first (/threadmill-resume classifies them).`);
  }

  // (2) …and never over uncommitted record edits. The archive is a `git mv` of the operator's own
  // files, and a modification that rides along inside a rename is invisible in the diff that reviews
  // it. Same refusal the mirror already makes for the same reason (decision 1004's `recordDirty`).
  if (recordDirty()) {
    const shown = [...preWriteDirty].slice(0, 5).join(", ");
    die(`refusing to open run '${runId}': uncommitted changes under ${safeDirName} in ${safeWt} `
      + `(${shown}${preWriteDirty.size > 5 ? `, +${preWriteDirty.size - 5} more` : ""}) — commit or discard them first; `
      + `the opener MOVES these files.`);
  }

  // (3) Archive the predecessor. `git mv` preserves the blob, which is the fork-time ritual's own
  // mechanic and exactly what ac311d9 did by hand: planning/milestones/*.md and agents/*.json into
  // planning/archive/v<N>-<prev_run_id>/{milestones,record/agents}/. NOTHING is deleted and the
  // renames stay visible in history. Everything else under the record — threads, backlog, locks,
  // human-escalations, docs, the checklist — is CONTINUOUS across runs and deliberately stays put.
  const paths = [];
  let archiveRel = null;
  if (prevRunId) {
    const archiveRootAbs = path.join(safeDir, ...ARCHIVE_SUBDIR);
    const destAbs = path.join(archiveRootAbs, `v${nextArchiveVersion(archiveRootAbs)}-${prevRunId}`);
    archiveRel = path.relative(safeWt, destAbs);
    if (fs.existsSync(destAbs))
      die(`archive ${archiveRel} already exists — a previous open landed half-way, or two runs share an id. Resolve by hand.`);
    // `milestones_dir` is a DECLARED location (the record states it), so it is read, not assumed.
    const msAbs = path.resolve(safeWt, committed.milestones_dir || `${safeDirName}/planning/milestones`);
    const groups = [
      [msAbs, path.join(destAbs, "milestones"), (f) => f.endsWith(".md")],
      [path.join(safeDir, "agents"), path.join(destAbs, "record", "agents"), (f) => f.endsWith(".json")],
    ];
    const byHand = [], mvFailed = [];
    for (const [srcDir, dstDir, keep] of groups) {
      if (!fs.existsSync(srcDir)) continue;
      for (const f of fs.readdirSync(srcDir).sort()) {
        if (!keep(f)) continue;
        const from = path.join(srcDir, f), to = path.join(dstDir, f);
        if (!fs.statSync(from).isFile()) continue;
        fs.mkdirSync(dstDir, { recursive: true });
        // `git mv` REFUSES an untracked source, and a record file git has never seen is exactly the
        // population a half-tracked record produces (ticket 20260811-0300). Such a file is moved
        // plainly and REPORTED — never skipped: leaving half of a run's milestones behind while the
        // run.json says they were archived is the one outcome worse than a noisy move.
        // Staged BY NAME, never -A: both ends of a `git mv` (the delete and the add), but only the NEW
        // end when the old name was never tracked — it no longer exists, and `git add` of such a path
        // is a fatal pathspec error that would kill the open with the file already moved.
        // The old end is dropped on the EVIDENCE, not on the assumption: this branch fires on ANY
        // `git mv` failure, and a tracked source can fail it too (an index.lock race, EPERM on the
        // destination). Committing that add WITHOUT its paired delete would leave the old path in
        // HEAD and gone from disk — after which `recordDirty()` refuses every write to the record.
        // `git ls-files` reads the INDEX, so it still answers after the rename either way.
        const relFrom = path.relative(safeWt, from);
        if (git(["mv", relFrom, path.relative(safeWt, to)], safeWt).code !== 0) {
          const wasTracked = git(["ls-files", "--error-unmatch", "--", relFrom], safeWt).code === 0;
          try { fs.renameSync(from, to); }
          catch (e) { die(`could not archive ${relFrom}: ${e.message} — NOTHING was committed`); }
          (wasTracked ? mvFailed : byHand).push(relFrom);
          if (wasTracked) paths.push(from);      // the delete is real and MUST ride along
          paths.push(to);
        } else paths.push(from, to);
      }
    }
    if (byHand.length)
      console.error(`safe-write: moved on disk, untracked so no blob to preserve: ${byHand.join(", ")}`);
    // A TRACKED source that `git mv` refused is abnormal, not a half-tracked record — say so on its
    // own line. Both ends are staged, so the commit is still whole; the rename detection is what was
    // lost, and that is a readability cost, not a correctness one.
    if (mvFailed.length)
      console.error(`safe-write: 'git mv' failed on TRACKED ${mvFailed.join(", ")} — moved on disk and BOTH ends staged, `
        + `so the archive commit is whole, but git may read it as a delete + an add rather than a rename`);
  }

  // (3b) …AND ITS CONVERSATIONS ARE CLOSED WITH IT (backlog 20260911-0615, option a). `threads/` stays
  // put — it is continuous, like backlog/ — but keeping the file is not keeping it OPEN: fifteen
  // threads of archived runs still read `status: open`, eleven of them broadcast, so every member of
  // every later run re-read and dismissed them in Phase 0 step 7 on every boot. A thread belongs to
  // the run being archived when its `opened_by` is one of that run's members — the agent files read
  // above, before the move. Anyone else's (an older run's member, the orchestrator, the user) is not
  // this run's to close. Each gets `status: resolved` and ONE appended line naming the run, exactly
  // what the orchestrator's own `--reply --resolve` would write; every message already in it stays
  // verbatim and the file stays where it is.
  //
  // THE ownPaths CONTRACT (cs8, thread 2026-09-11-0829): every path this re-runnable mutation writes
  // goes into its returned `paths`. The mirror reconcile carries any changed path it was NOT told
  // about across its reset as this machine's single-writer state — and a thread is not single-writer:
  // a reply another machine pushed mid-race would be overwritten by our restored copy. Listed, the
  // re-run re-derives the thread from the remote's version instead (S117-cs12 drives that race).
  const closed = [];
  if (prevRunId && fs.existsSync(threadsDir())) {
    const memberIds = new Set(members.map((x) => x.id));
    for (const f of fs.readdirSync(threadsDir()).sort()) {
      if (!f.endsWith(".md")) continue;
      const tf = path.join(threadsDir(), f);
      let text;
      try { text = fs.readFileSync(tf, "utf8"); } catch { continue; }
      const { fm } = parseThread(text);
      if (fm.status !== "open" || !memberIds.has(fm.opened_by)) continue;
      text = appendSection(text, agentId, `closed with run ${prevRunId} — archived as ${archiveRel} when run ${runId} opened; --reopen it if it still needs an answer`);
      text = setFmField(text, "updated", nowISO());
      text = setFmField(text, "status", "resolved");
      fs.writeFileSync(tf, text);
      paths.push(tf);
      closed.push(f.replace(/\.md$/, ""));
    }
  }

  // (4) The new run.json. `run_id` + `base_branch` are what the base gate reads on every subsequent
  // write, so this file is what makes the rest of the run ordinary.
  const out = { run_id: runId, base_branch: base };
  for (const k of RUN_CARRY_FIELDS) if (committed && committed[k] !== undefined) out[k] = committed[k];
  if (prevRunId) {
    // Keep the chain a human can read, and do not let it grow a second "; records archived under …"
    // clause on every open: the prior chain is everything before that clause, minus a trailing "this".
    const prior = String(committed.predecessor_runs || "").split(";")[0].replace(/\s*->\s*this\s*$/, "").trim();
    out.predecessor_runs = `${prior ? `${prior} -> ` : ""}${prevRunId} (archived as ${archiveRel})`;
  }
  out.opened = nowISO();
  out.updated = nowISO();
  writeJSON(rj, out);
  paths.push(rj);
  const note = prevRunId ? ` — archive ${prevRunId} to ${archiveRel}` : "";
  const plural = closed.length > 1 ? "s" : "";
  const closedNote = closed.length ? `; closed ${closed.length} open thread${plural} its members opened: ${closed.join(", ")}` : "";
  return {
    paths, message: `safe(${agentId}): open run ${runId} on ${base}${note}`
      + (closed.length ? `, close ${closed.length} thread${plural} it left open` : ""),
    success: () => console.log(`RUN-OPENED ${runId} on ${base}`
      + (prevRunId ? ` (archived ${prevRunId} -> ${archiveRel}${closedNote})` : " (fresh record — nothing to archive)")),
  };
}

// ---- broadcast-save (m-bs2) — the one-shot fan + durable record the going-down orchestrator runs.
// Terminal statuses excluded from "live" (decision 0403): an agent in one of these holds no live
// unsaved context worth shedding. `idle` is pre-start (never began) → also excluded.
const TERMINAL_STATUS = new Set(["done", "merged", "abandoned", "idle"]);
const SAVE_COMMAND =
  "Orchestrator going down — run /threadmill-scr now (at your next clean step boundary): it saves a " +
  "resume-ready handoff to the safe (exactly what /threadmill-resume reads), then /clear, then " +
  "resumes from next_step. Ack this inbox line, and resolve the `save` thread when your handoff is " +
  "written so the orchestrator's bounded-block wait sees you saved.";

// Read every agents/<id>.json off the FRESH safe state, return [{id, file, status}]. The id is the
// `id` field (falls back to the filename prefix), the sole truth the rest of the protocol keys on.
function listAgents() {
  const dir = path.join(safeDir, "agents");
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".json")) continue;
    let j;
    try { j = readJSON(path.join(dir, f)); } catch { continue; }
    const id = j.id || f.replace(/-.*$/, "").replace(/\.json$/, "");
    out.push({ id, file: path.join(dir, f), status: j.status ?? null });
  }
  return out;
}

// Open (or follow up on) ONE durable git thread from the orchestrator to `<to>` on topic `save`,
// carrying `body`. This is the generalization of apiCompact's single-id sendThread → N ids:
// mutBroadcastSave calls it once per live Peasant in the SAME write-lock/commit. Mirrors mutSend's
// thread-file shape exactly (same id grammar, same frontmatter, same append-to-open-thread
// idempotency) so a Peasant — and a future Threadmill — reads it identically. The orchestrator has
// no agent file, so no open_threads tracking (the thread itself is the record), exactly as mutSend
// already handles agent-file-less senders. Returns the thread id; pushes the touched file onto
// `paths`.
// DUAL-KEY: an ALREADY-OPEN save thread is matched under EITHER orchestrator spelling — a successor
// that renamed itself mid-run must follow up in the predecessor's thread, not fork a second one
// that the Peasant never sees. New threads are minted under the caller's own id.
function openSaveThread(to, body, paths) {
  fs.mkdirSync(threadsDir(), { recursive: true });
  const from = ORCH;
  const openStem = `-${ORCH}-asks-${to}-save.md`;
  const existing = fs.readdirSync(threadsDir())
    .filter((f) => f.endsWith(openStem))
    .sort().reverse()
    .find((f) => {
      try { return parseThread(fs.readFileSync(path.join(threadsDir(), f), "utf8")).fm.status === "open"; }
      catch { return false; }
    });
  if (existing) {
    const tid = existing.replace(/\.md$/, "");
    const tf = path.join(threadsDir(), existing);
    let text = fs.readFileSync(tf, "utf8");
    text = appendSection(text, from, body);
    text = setFmField(text, "updated", nowISO());
    fs.writeFileSync(tf, text);
    paths.push(tf);
    return tid;
  }
  // No OPEN save thread → open a fresh one, with a tid that won't clobber an already-resolved
  // same-minute thread (see uniqueStem).
  const tid = uniqueStem(threadsDir(), `${fmtTs(new Date())}-${from}-asks-${to}-save`, ".md");
  const tf = path.join(threadsDir(), `${tid}.md`);
  const t = nowISO();
  const fmLines = [
    "---", `id: ${tid}`, `opened_by: ${from}`, `addressed_to: ${to}`, "status: open",
    `created: ${t}`, `updated: ${t}`, "tags: [save]", "---",
  ];
  fs.writeFileSync(tf, fmLines.join("\n") + `\n\n## ${from} @ ${t}\n\n${body}\n`);
  paths.push(tf);
  return tid;
}

function mutBroadcastSave() {
  // ONE broadcaster: the orchestrator that is going down. Same single-writer discipline as --run.
  if (!isOrchestrator(agentId)) {
    rejectLegacyOrch(agentId, "--broadcast-save");
    die(`--broadcast-save requires AGENT_ID=${ORCH} — only the going-down orchestrator fans the save signal`);
  }
  const body = opt.message || SAVE_COMMAND;
  // livenessMin: validate the parse. A present-but-non-numeric --liveness-min (e.g. the next flag
  // swallowed as its value) makes Number() NaN, and `ageMs > NaN` is always false — silently
  // DISABLING the staleness gate so long-dead peasants pass as live. `?? 10` does not help (the value
  // is present, just non-numeric). Fall back to 10 on any non-finite / negative parse.
  const livenessRaw = opt.livenessMin ?? process.env.SAFE_LIVENESS_MIN ?? process.env.LEDGER_LIVENESS_MIN ?? 10;
  let livenessMin = Number(livenessRaw);
  if (!Number.isFinite(livenessMin) || livenessMin < 0) {
    console.error(`safe-write: invalid --liveness-min '${livenessRaw}' — using default 10`);
    livenessMin = 10;
  }
  const bdir = beatsDir();

  // Candidate set: --targets (explicit) else every agent in the safe. Either way, filter to LIVE
  // (decision 0403): non-terminal status AND beat-fresh AND has a beat file (the beat file is what an
  // ephemeral in-session subagent never has — that's the structural exclusion; subagents return work
  // via the parent's commits). The orchestrator itself is never a target.
  const all = listAgents();
  const byId = new Map(all.map((x) => [x.id, x]));
  let candidates;
  if (opt.targets) {
    // Validate each id BEFORE it reaches a thread/inbox filename. The panel sanitizes its forwarded
    // ids, but the direct CLI path (the SKILL.md going-down instruction) does not — an id containing
    // a path separator or `..` would let openSaveThread/fastLaneDeliver writeFileSync OUTSIDE
    // .safe/threads. Agent ids are safe slugs ([A-Za-z0-9._-]); reject anything else loudly.
    candidates = opt.targets.split(",").map((s) => s.trim()).filter(Boolean)
      .map((id) => {
        if (!/^[A-Za-z0-9._-]+$/.test(id) || id === "." || id === "..")
          die(`--broadcast-save: invalid target id '${id}' (must match [A-Za-z0-9._-], no path separators)`);
        return byId.get(id) || { id, file: null, status: null };
      });
  } else {
    candidates = all;
  }
  const skipped = [];
  const live = [];
  for (const c of candidates) {
    if (isOrchestrator(c.id) || c.id === "user") continue;   // never fan the signal at yourself
    if (TERMINAL_STATUS.has(c.status)) { skipped.push(`${c.id}(status=${c.status})`); continue; }
    const { hasBeat, ageMs } = beatAge(bdir, c.id);
    if (!hasBeat) { skipped.push(`${c.id}(no-beat-file)`); continue; }   // ephemeral subagent / never started
    if (ageMs > livenessMin * 60000) { skipped.push(`${c.id}(beat ${Math.round(ageMs / 60000)}m>${livenessMin}m)`); continue; }
    live.push(c);
  }

  // No live Peasant → nothing to fan. Validated no-op (return null, like mutSuspect's idempotent
  // case) so the loop commits nothing — the orchestrator can clear immediately; no one to wait for.
  if (!live.length) {
    console.log(`BROADCAST-SAVE no live Peasants${skipped.length ? ` (skipped: ${skipped.join(", ")})` : ""} — nothing to fan`);
    return null;
  }

  const paths = [];
  // Per target, in one commit: (a) durable git thread (the N-id sendThread), then (b) the off-git
  // fast-lane line whose hash we record. Fast lane is best-effort — the thread is the durable record.
  // recordId must be unique so a same-minute re-issue (0404 resume re-fan) doesn't overwrite the prior
  // broadcast-save/<id>.json and lose the first fan's target/ack state (see uniqueStem).
  const recDir = path.join(safeDir, "broadcast-save");
  const recordId = uniqueStem(recDir, `${fmtTs(new Date())}-broadcast-save`, ".json");
  const targets = [];
  for (const c of live) {
    const thread = openSaveThread(c.id, body, paths);
    const inboxHash = fastLaneDeliver(bdir, c.id, fastLaneCommand("/threadmill-scr", body));
    targets.push({
      id: c.id, thread, inbox_hash: inboxHash,
      fast_lane: inboxHash ? "delivered" : "unavailable",
      acked: false, ack_at: null,
    });
  }

  // The durable broadcast record (decision 0404): the set of ids the orchestrator fanned to, each
  // with its thread + inbox hash, all acked=false at fan time. The caller's bounded-block wait flips
  // `acked` as acks arrive (a Peasant's beat `ack: <hash>` and/or its `--reply --resolve` of the save
  // thread); on timeout it records the still-unacked ids + escalates so /threadmill-resume re-issues.
  fs.mkdirSync(recDir, { recursive: true });
  const recFile = path.join(recDir, `${recordId}.json`);
  writeJSON(recFile, {
    schema_version: 1, id: recordId, opened_by: agentId,
    created: nowISO(), liveness_min: livenessMin,
    status: "fanned",                         // fanned | all-acked | timed-out (caller updates)
    command: "/threadmill-scr",
    targets, skipped,
    unacked: targets.map((t) => t.id),        // caller narrows as acks land; resume re-issues this set
  });
  paths.push(recFile);

  const ids = live.map((c) => c.id).join(",");
  return {
    paths, message: `safe(${agentId}): broadcast-save fan to ${live.length} live Peasant(s) [${ids}]`,
    success: () => {
      console.log(`BROADCAST-SAVE ${recordId} targets=${ids}`);
      if (skipped.length) console.log(`  skipped: ${skipped.join(", ")}`);
      console.log(`  record: ${path.join(safeDirName, "broadcast-save", recordId + ".json")} — poll acks within the bounded window (0401), then record unacked for /threadmill-resume (0404)`);
    },
  };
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
  if (opt.mode === "broadcast-save") return mutBroadcastSave();
  die("unhandled mode: " + opt.mode);
}

await withLock(async () => {
  refuseMidOperation();                   // FIRST: nothing below may touch a worktree mid-merge (20260911-0010)
  preWriteDirty = trackedModified();      // whatever is dirty NOW is the operator's, not ours
  catchUpBeforeWrite();
  if (opt.mode === "stage") {
    // Local-first: the lock serializes every writer on this machine and the coordination worktree is
    // at the record's tip by construction — no fetch, no reset. Run the edit in place, stage the
    // named paths, commit. Content is rebase-replayed in the mirror (textual replay IS correct here).
    if (!opt.editCmd) die("--stage needs --edit-cmd");
    if (!opt.stage) die("--stage needs paths");
    // Paths are parsed and screened BEFORE the edit-cmd runs: a refusal that fires after an
    // arbitrary shell command has already touched the tree leaves debris behind (rollback restores
    // tracked modifications, never files the edit-cmd created). stageAndCommit screens again — one
    // helper, two call sites, because it is the commit that must be incapable of it.
    const paths = opt.stage.split(",").map((s) => s.trim()).filter(Boolean);
    refuseWriteLockPaths(paths);
    const r = spawnSync(opt.editCmd, { cwd: safeWt, shell: true, stdio: "inherit", env: { ...process.env, CALLER_CWD: callerCwd } });
    if ((r.status ?? 1) !== 0) die("edit-cmd failed");
    if (!stageAndCommit(paths, opt.message)) { console.log("safe-write: nothing to commit"); return; }
    await mirrorPhase("content", null, null);
    return;
  }

  if (opt.mode === "migrate") {
    // One-time rename to .safe/, decided on the FRESH in-lock state of the local record. Both
    // flags target .safe/; only the SOURCE differs. --migrate-ledger pins .ledger/ (retained compat
    // alias), while --migrate-legacy auto-detects whichever legacy dir is actually present, so the
    // hint the resolver prints migrates a .ledger/ repo AND an .agents-hub/ repo in one paste
    // (decision 1204). OPT-IN only — never auto-runs, so a half-finished old run is never forced
    // to migrate mid-flight.
    const to = opt.migrateTo;
    let from = opt.migrateFrom;
    if (!from) {
      const hasL = fs.existsSync(path.join(safeWt, ".ledger"));
      const hasH = fs.existsSync(path.join(safeWt, ".agents-hub"));
      if (hasL && hasH) die("half-migrated — both .ledger and .agents-hub exist; resolve manually");
      from = hasL ? ".ledger" : hasH ? ".agents-hub" : null;
      if (!from) {
        if (fs.existsSync(path.join(safeWt, to))) {
          console.log(`safe-write: already migrated (${to}/ present) — nothing to do`);
          return;
        }
        die(`nothing to migrate — no legacy .ledger/ or .agents-hub/ in ${safeWt}`);
      }
    }
    const fromAbs = path.join(safeWt, from);
    const toAbs = path.join(safeWt, to);
    const hasFrom = fs.existsSync(fromAbs);
    const hasTo = fs.existsSync(toAbs);
    if (hasFrom && hasTo) die(`half-migrated — both ${to} and ${from} exist; resolve manually`);
    if (!hasFrom && hasTo) { console.log(`safe-write: already migrated (${to}/ present) — nothing to do`); return; }
    if (!hasFrom) die(`nothing to migrate — no ${from} in ${safeWt}`);

    // git mv preserves blobs — lock fences and thread history survive the rename. But it REFUSES a
    // source with nothing tracked under it ("fatal: source directory is empty"), and an untracked
    // legacy record is exactly the population this migration targets: the hard error added by rd2a
    // hands the user this command, so it must work on a record git has never seen. When nothing is
    // tracked there is no index entry to preserve, so a plain rename is the correct equivalent.
    // OUR HELD WRITE-LOCK TRAVELS WITH THE RENAME, AND SO MUST THE PATH WE RELEASE (backlog
    // 20260812-0200). `writeLockDir` was re-pointed at `toAbs` only AFTER the whole move — the
    // `git mv`, the belt-and-braces rescue sweep, and the refusal that fires when the source dir
    // survives. Every `die()` in between therefore ran `releaseLock()` against the PRE-MOVE path,
    // which `rmSync(..., {force: true})` deletes silently and successfully because it is already
    // gone — while the real lock directory sat at the new path with nobody left to remove it. The
    // record then stayed locked until the 120s stale breaker, on the one command whose entire job is
    // to un-wedge a half-migrated repo. `process.exit()` does not run `finally`, so this cannot be
    // wrapped: it has to be re-pointed BEFORE the next `die()`, from what is actually on disk.
    //
    // Idempotent and one-way by construction: it only ever switches to the moved path, and only once
    // that path exists, so calling it after a FAILED move (where the lock never left `fromAbs`)
    // changes nothing. Called again after the rescue sweep, which may be what moves the lock.
    const repointWriteLock = () => {
      const moved = path.join(toAbs, ".write-lock");
      if (fs.existsSync(moved)) writeLockDir = moved;
    };
    const tracked = git(["ls-files", "--", from], safeWt);
    if (tracked.code === 0 && !tracked.out.trim()) {
      let renameErr = null;
      try { fs.renameSync(fromAbs, toAbs); }
      catch (e) { renameErr = e.message; }
      repointWriteLock();
      if (renameErr !== null) die(`rename ${from} -> ${to} failed (untracked record): ` + renameErr);
      console.log(`safe-write: ${from}/ was untracked — renamed on disk (no index entry to move)`);
    } else {
      const mv = git(["mv", from, to], safeWt);
      repointWriteLock();                 // a git that moved entry-by-entry may have taken the lock with it
      if (mv.code !== 0) die(`git mv ${from} ${to} failed: ` + mv.err);
      // BELT AND BRACES on the mixed tracked+untracked record (ticket
      // 20260811-0300-migrate-orphans-untracked-files-in-a-partly-tracked-record). `git mv <dir>`
      // renames the whole DIRECTORY, so untracked files under it travel too — verified, and pinned
      // by S79. But "the source dir is gone" is the invariant the whole migration rests on: if it
      // ever does not hold (a git that moves entry-by-entry, a partial rename), the repo lands in
      // the half-migrated state this command exists to END, and the next threadmill call there
      // hard-errors. So: sweep whatever is left, then REFUSE TO COMMIT unless the source is gone.
      if (fs.existsSync(fromAbs)) {
        const stranded = [];
        const rescue = (srcDir, dstDir) => {
          for (const e of fs.readdirSync(srcDir, { withFileTypes: true })) {
            const s = path.join(srcDir, e.name), d = path.join(dstDir, e.name);
            if (e.isDirectory() && fs.existsSync(d)) { rescue(s, d); continue; }
            try { fs.mkdirSync(dstDir, { recursive: true }); fs.renameSync(s, d); }
            catch (err) { stranded.push(`${path.relative(fromAbs, s)} (${err.message})`); }
          }
          try { fs.rmdirSync(srcDir); } catch { /* not empty → reported below */ }
        };
        rescue(fromAbs, toAbs);
        repointWriteLock();               // the sweep is what moves the lock when `git mv` stranded it
        if (fs.existsSync(fromAbs))
          die(`migration incomplete — ${from}/ still exists after the move` +
              (stranded.length ? `; could not move: ${stranded.join(", ")}` : "") +
              `. NOTHING was committed; resolve by hand rather than leaving the repo half-migrated.`);
        console.log(`safe-write: ${from}/ held files git mv left behind — moved them, ${from}/ is gone`);
      }
    }
    // ONE derivation (above), called once more here: past the refusal, `fromAbs` is provably gone,
    // so this is the belt to the braces rather than a second answer to the same question.
    repointWriteLock();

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

    const msg = `safe(${agentId || ORCH}): migrate ${from} -> ${to} (one-time rename)`;
    // This commit is INDEX-WIDE (the rename `git mv` staged), so the lock reaches it by a different
    // door than `--stage`: on a repo whose lock is tracked from a 4b0ddff-shaped commit, `git mv`
    // stages `<from>/.write-lock/owner` -> `<to>/.write-lock/owner` and carries the frozen PID
    // across the migration. Dropping the new path leaves the old one's DELETION staged, which is
    // the repair. The migrate path may not DIE on this — it is the escape hatch.
    unstageWriteLock();
    const ci = git(commitArgs(msg), safeWt);
    if (ci.code !== 0) die("commit failed: " + ci.err);
    localCommitted = true;                 // the rename landed — never roll it back
    await mirrorPhase("content", null, null);
    console.log(`MIGRATED ${from} -> ${to}${changed.length ? ` (swept ${changed.length} file(s))` : ""}`);
    console.log(`NOT done here: docs/handoffs and field.yml comments may still say ${from} — the Threadmill sweeps those.`);
    return;
  }

  // The helper's own JSON mutations (--beacon, lock modes, messaging/run). Local-first: under the
  // lock the coordination worktree IS the record's tip, so the mutation reads fresh state straight
  // from that tree, validates (dies on refusal), stages by name, and commits. THAT COMMIT IS TRUTH
  // AND IT LANDS FIRST — the mirror phase below can never un-commit or block it.
  const m0 = runMutation();                        // dies on refusal; null = validated no-op
  if (!m0) return;
  if (!stageAndCommit(m0.paths, m0.message)) {
    console.log("safe-write: nothing to commit");
    if (m0.success) m0.success();
    return;
  }
  // I3, retargeted from "the substrate" to "the optional sync layer": when the mirror finds the
  // remote ahead it does NOT rebase-replay a JSON write (that would land a mutation whose validation
  // ran against a stale world — a stale takeover, a double lock). It resets to the fetched remote
  // HEAD, RE-RUNS the mutation + its validation there, and pushes; a refusal on the re-run is a
  // coordination loss and dies. `success` is reported from whichever run actually landed.
  const m = await mirrorPhase("json", runMutation, m0);
  if (m && m.success) m.success();
});
