#!/usr/bin/env node
// confer.mjs — the beat-tier helper for a cross-model design discussion ("confer"). Two or more
// AI CLIs (the orchestrating agent + one or more foreign models) exchange turns in a
// threaded conversation until they reach CONSENSUS on the best solution, with a deterministic
// productivity judge that detects looping and forces "summarize and decide".
//
// Portable: macOS + Linux + Windows (pure Node — no jq, no bash). **NEVER touches git.** The rapid
// back-and-forth lives entirely in the off-git beat tier (under local_beats_dir/confer/); only the
// distilled OUTCOME is folded to the durable git tier, once, by `safe-write.mjs --stage`
// (rendered by `--render-record` here). This is the iron two-tier rule (references/safe-protocol.md):
// minute-grade chatter = beat tier; durable, transferable state = git tier.
//
//   Files (all under <local_beats_dir>/confer/):
//     <confer-id>.md      human-readable transcript (append-only) — what a foreign CLI reads + appends
//     <confer-id>.jsonl   machine turn-log (append-only) — the signal lane the watcher greps
//     <confer-id>.lock    atomic-mkdir turn-token guard (a LOCAL file lock, never a git lock)
//
//   Modes:
//     --open <id> --subject <p> [--subject <p>…] --participants a,b[,c] [--models a=…,b=…]
//                 [--reasoning <effort>] --mode auto|manual --repo-root <abs> [--moderator <role>]
//         create the .md + .jsonl headers; turn_token starts at the opener (first participant).
//         --reasoning records the foreign model's effort the Auto loop replays (blank = CLI default).
//     --list-models [--cli codex|claude|agy] [--json]
//         print the foreign CLI's available models. Codex reads ~/.codex/models_cache.json;
//         Claude exposes version-stable aliases; agy shells out to `agy models`. No <id> needed.
//     --emit-schema
//         print the fixed reply JSON Schema (the Auto-mode --output-schema contract). The single
//         source of truth for the {convergence,resolved,unresolved,prose} shape. No <id> needed.
//     --check-schema [<file>]
//         FAIL CLOSED before spending a foreign call: assert the schema file is present, non-empty,
//         valid JSON and actually the reply contract. Defaults to <local_beats_dir>/confer/
//         confer-schema.json. `claude --json-schema` takes the schema TEXT, so `"$(cat <bad path>)"`
//         passes an EMPTY string and the call runs UNSCHEMA'D — exit 0, no structured_output, paid
//         for. Run this ahead of every spawn. Exit 2 on any of the four failures. No <id> needed.
//     --extract-reply --cli claude --reply-file <file> [--record <id> [--as <role>]]
//         normalize and validate a foreign CLI response. Claude Code's --output-format json wraps
//         the validated reply under structured_output; this extracts that object and rejects API
//         errors or missing/invalid structured output. Strips trailing tag-like scaffolding the
//         foreign model leaked into `prose` (schema-valid is not clean). Reads the model that
//         ACTUALLY ran out of the envelope and prints it on stderr; with --record it stamps that
//         into the confer's `models_ran` frontmatter, keeping the requested alias beside it when
//         they differ (`--model haiku` really runs claude-sonnet-5). No <id> needed.
//     --append <id> --as <role> --turn-body-file <f>
//                 --convergence converging|stuck|diverging --resolved true|false
//                 [--unresolved a,b] [--pass] [--next <role>] [--attention <reason>]
//         take the lock; append the turn block to .md + a signal line to .jsonl; flip turn_token
//         (round-robin, or explicit --next); rewrite frontmatter updated/turn_token; release.
//     --wait <id> --as <role> [--timeout <s>] [--poll <s>]
//         block until the last .jsonl line has next==<role> (or attention!=null), or timeout.
//         exit 0 = your turn (prints the new turn); 4 = timeout; 5 = foreign side silent too long.
//     --sync <id>
//         Manual reconciler: for any END-TURN block in .md with no matching .jsonl line, append the
//         signal line and flip turn_token. Idempotent (dedup by body hash).
//     --judge <id> [--json]
//         run the consensus + loop heuristics; print CONTINUE | CONSENSUS | LOOPING | ESCALATE and
//         (on LOOPING) the summarize-and-decide directive. Appends an attention line on a verdict.
//     --render-record <id>
//         read the off-git transcript; emit the condensed durable record to stdout (the body
//         `safe-write.mjs --stage --edit-cmd` redirects into .safe/confer/<id>.md).
//     --status <id> [--json]
//         one-line state (turns, status, whose turn, unresolved count) for a human / the table.
//
//   Env: SAFE_BEATS_DIR (preferred) / LEDGER_BEATS_DIR (fallback) — default /tmp/claude/safe/<repo>/,
//   read-both with /tmp/claude/ledger/<repo>/ (CLAUDE_TMP_ROOT overrides /tmp/claude); AGENT_ID (--as).
//   Tunable knobs resolve env CONFER_* → field.yml multi_agent.confer.<key> → default:
//   CONFER_LOOP_WINDOW/loop_window (6), CONFER_LOOP_SIMILARITY/loop_similarity (0.8),
//   CONFER_LOOP_GRACE/loop_grace (2), CONFER_WAIT_TIMEOUT/wait_timeout (s, 1800),
//   CONFER_FOREIGN_SILENT/foreign_timeout (s, 600), CONFER_POLL/poll (s, 3).
//
//   Exit codes: 0 ok / your-turn / verdict-printed; 2 usage; 3 not-found; 4 wait-timeout;
//   5 foreign-silent.

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BEATS_ENV_KEYS, repoPathsForBeats, resolveBeatsDir } from "./lib/beats-dir.mjs";
import { resolveRecordLocation } from "./lib/record-location.mjs";

const die = (m, code = 2) => { console.error("confer: " + m); process.exit(code); };
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// WHERE THIS FLEET BEATS — imported, not copied. There is ONE derivation of the beat tier's
// location and it lives in `bin/lib/beats-dir.mjs` (decision 1603). #43 landed a LOCAL
// `recordedBeatsDirFor` here because `bin/lib` did not exist yet; that copy was recorded as a
// NAMED, EXPIRING exception (`references/bin-architecture.md` §3.4, §4.6) with the port owed. This
// is the port. An executable bin may import a side-effect-free `bin/lib` helper — `beats-dir.mjs`
// is inert by contract: nothing in it exits, writes, mutates the environment, or touches the
// filesystem at import time, so `confer.mjs` stays a standalone entrypoint reachable through the
// ~/.claude/skills symlink farm.
//
// THE CONTRACT STAYS NARROW, AND SAYS SO. The lib ships the SUPERSET of the five derivations that
// shipped, behind an options object precisely so an adopting bin keeps a narrower contract
// EXPLICITLY rather than by omission. Taking the lib's DEFAULT would hand confer two behaviours it
// has never had — `safe-beat`'s `<repo>-worktrees/{_safe,_ledger,_hub}` scan and its
// absolute-path requirement — which is a behaviour change to be gated on its own, not smuggled in
// as a port. confer keeps exactly what it had: the run's recorded dir read from `[top, mainClone]`
// only, and any non-empty string accepted. Same shape `safe-run` declares.
let _beatsDirCache = null;
function beatsDir() {
  if (_beatsDirCache) return _beatsDirCache;
  // The SPELLINGS of the env override come from the lib too (SAFE_BEATS_DIR preferred,
  // LEDGER_BEATS_DIR kept as fallback), so a bin that silently honours only one of them cannot
  // drift back in. What moved is only WHEN the two `git rev-parse` spawns happen: they used to sit
  // behind the env short-circuit, and now precede it, because the announcement below is
  // unconditional and needs the roots. The cost is bounded by the cache — `beatsDir()` resolves
  // ONCE per process, so a `--wait` poll loop and a multi-turn `--append` still pay for the spawns
  // exactly once, and every path that reaches them is already about to stat a conference dir or
  // spawn a foreign CLI.
  const { top, mainCloneDir } = repoPathsForBeats();
  const roots = [top, mainCloneDir];   // confer's contract: no worktree-sibling scan (see above)

  // ---- name the record this conference dir belongs to, when it is a LEGACY one (read intent) ----
  // THE SILENT-LEGACY CLASS (audit §4.3; backlog 20260910-0100). `safe-protocol.md` names this bin
  // among the read-intent diagnostics permitted to resolve a legacy `.ledger/` record, and the price
  // of the permission is LOUDNESS: it may read a legacy record, it may not do so in silence. S93
  // carried the gap as confer's `loud: false` row; this closes the last one.
  //
  // THE SENTENCE IS THE LIB'S, NOT THIS BIN'S — agreed with `cb1` (thread 2026-09-10-2151), who
  // lands the same announcement in `safe-run.mjs`. Both bins print `resolveRecordLocation`'s own
  // `legacy-record` warning verbatim behind their own name, so the two outputs differ ONLY in the
  // prefix and neither can drift a hand-written copy of decision 1204's migrate hint out of sync.
  //
  // THE CANDIDATE ORDER IS CONFER'S OWN — `[top, mainCloneDir]`, the same narrow contract the block
  // above declares, and deliberately NOT `beatsRecordRoots`. safe-beat announces over the union
  // order because that is the order ITS tier searched; borrowing it here would name a record the
  // conference-dir tier never consulted, which trades the old silence for a new untruth.
  //
  // UNCONDITIONAL ON WHICH TIER ANSWERED, for safe-beat's reason: the env tier can win without
  // consulting a record at all, and the repo is legacy either way. The sentence is about the repo
  // the operator is standing in, not about the arithmetic that produced a directory.
  //
  // `declaration: false` is THE NARROWING, stated rather than inherited by omission. Reading
  // `field.yml safe.dir` costs a `field-config.mjs` SPAWN, and a declaration cannot make a legacy
  // record stop being legacy — it can only say which of two records is live, a question that
  // belongs to the bins serving record CONTENT (safe-table, panel-metrics, scr-audit), not to a bin
  // locating an off-git conference transcript.
  for (const root of roots) {
    const r = resolveRecordLocation({ intent: "read", root, declaration: false });
    if (!r.ok) continue;                    // nothing here, or a conflict this bin does not adjudicate
    for (const w of r.warnings) console.error("confer: " + w.message);
    break;                                  // the FIRST record in this bin's own candidate order
  }

  for (const k of BEATS_ENV_KEYS) if (process.env[k]) return (_beatsDirCache = process.env[k]);
  return (_beatsDirCache = resolveBeatsDir({
    top, mainCloneDir,
    roots,
    requireAbsolute: false,       // …and any non-empty recorded string, exactly as before
  }).dir);
}
const conferDir = () => path.join(beatsDir(), "confer");
const mdPath = (id) => path.join(conferDir(), id + ".md");
const jsonlPath = (id) => path.join(conferDir(), id + ".jsonl");
const lockPath = (id) => path.join(conferDir(), id + ".lock");

function writeAtomic(file, text) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
const bodyHash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 8);
const splitList = (s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []);

// Mint a globally-unique group id `<slug>-<6hex>` for a confer's subject. The slug is the subject
// slugified to [a-z0-9-] (empty subject → "confer"); the 6hex is the first 6 hex chars of a random
// UUID (crypto is already imported above — reuse it). U2/U3 import this to link a plan ⇄ confer, so
// it is the SINGLE source of truth for the id shape (decision 0103) and MUST match
// ^[a-z0-9-]+-[0-9a-f]{6}$ (decision 0101 6hex). Exported below.
export function mintGroupId(subject) {
  const slug = String(subject ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")   // spaces/punct → hyphens
    .replace(/-+/g, "-")           // collapse repeats
    .replace(/^-+|-+$/g, "");      // trim leading/trailing hyphens
  const base = slug || "confer";
  const hex = crypto.randomUUID().replace(/-/g, "").slice(0, 6);
  return `${base}-${hex}`;
}

// ---- per-confer local lock: the same atomic-mkdir discipline safe-write.mjs uses, but LOCAL ----
const LOCK_TIMEOUT_MS = 30000;
const STALE_LOCK_MS = 120000;
async function withLock(id, fn) {
  const ldir = lockPath(id);
  let held = false;
  const release = () => { if (held) { try { fs.rmSync(ldir, { recursive: true, force: true }); } catch {} held = false; } };
  process.on("exit", release);
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  for (;;) {
    try { fs.mkdirSync(ldir); held = true; break; }
    catch (e) {
      if (e.code !== "EEXIST") throw e;
      try { const st = fs.statSync(ldir); if (Date.now() - st.mtimeMs > STALE_LOCK_MS) { fs.rmSync(ldir, { recursive: true, force: true }); continue; } } catch {}
      if (Date.now() > deadline) die(`could not acquire confer lock for ${id} within ${LOCK_TIMEOUT_MS / 1000}s`);
      await sleep(200);
    }
  }
  try { return await fn(); } finally { release(); }
}

// ---- frontmatter (a minimal, dependency-free YAML-ish reader/writer for our own files) ----
// We only ever read/rewrite scalar lines and a couple of inline lists — never arbitrary YAML.
function parseDoc(id) {
  const file = mdPath(id);
  if (!fs.existsSync(file)) die(`confer ${id} not found at ${file}`, 3);
  const raw = fs.readFileSync(file, "utf8");
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) die(`confer ${id}: missing frontmatter`, 3);
  // callers read scalars via fmGet(doc.fmBlock, key) — no need to pre-parse into an object
  return { file, raw, fmBlock: m[0], body: raw.slice(m[0].length) };
}
function fmGet(fmBlock, key) {
  const m = fmBlock.match(new RegExp(`^${key}:\\s*(.*)$`, "m"));
  return m ? m[1].trim() : null;
}
function fmSetMany(fmBlock, kv) {
  let out = fmBlock;
  for (const [k, v] of Object.entries(kv)) {
    const re = new RegExp(`^(${k}:).*$`, "m");
    if (re.test(out)) out = out.replace(re, `$1 ${v}`);
    else out = out.replace(/\n---\n?$/, `\n${k}: ${v}\n---\n`);
  }
  return out;
}
const parseInlineList = (s) => {
  if (!s) return [];
  const inner = s.replace(/^\[/, "").replace(/\]$/, "").trim();
  return inner ? inner.split(",").map((x) => x.trim()).filter(Boolean) : [];
};
const fmtInlineList = (arr) => "[" + arr.join(", ") + "]";

// ---- jsonl turn-log ----
function readTurns(id) {
  const file = jsonlPath(id);
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean)
    .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}
function appendTurnLine(id, obj) {
  fs.appendFileSync(jsonlPath(id), JSON.stringify(obj) + "\n");
}

// Fold turns to the latest turn per side and the union of their still-open items — the shared
// "where does the discussion stand" computation used by consensus (--judge), --render, and --status.
// Judge attention lines (from: "judge") are never participant turns, so they are always excluded.
function liveState(turns) {
  const latest = new Map();
  for (const t of turns) if (t.from !== "judge") latest.set(t.from, t);  // last write per side wins
  const sides = [...latest.values()];
  const open = new Set();
  for (const t of sides) for (const u of (t.unresolved || [])) open.add(u);
  return { sides, open };
}

// round-robin successor over participants, skipping anyone who has `pass`ed in the current round
function nextRole(participants, current, passedThisRound) {
  const n = participants.length;
  const idx = participants.indexOf(current);
  for (let step = 1; step <= n; step++) {
    const cand = participants[(idx + step) % n];
    if (!passedThisRound.has(cand)) return cand;
  }
  return participants[(idx + 1) % n]; // everyone passed — fall through to the immediate next
}

// The REAL per-round pass-set: a participant is "passed" if its most recent participant turn was
// pass:true. The next non-pass turn from anyone reopens the discussion, so we only look at each
// side's LATEST turn — a stale older pass doesn't keep skipping them once they've spoken again.
// (cmdAppend used to pass an always-empty set, making the documented skip a no-op.)
function passersThisRound(turns, participants) {
  const passed = new Set();
  const latest = new Map();
  for (const t of turns) if (t.from !== "judge" && participants.includes(t.from)) latest.set(t.from, t);
  for (const [who, t] of latest) if (t.pass === true) passed.add(who);
  return passed;
}

// ---- args ----
// `opt` is filled by parseArgs() only when this module is run as the CLI entrypoint (see main()
// at the bottom). Importers (f2/f3 pulling in mintGroupId) get a bare object and trigger NO arg
// parsing, NO die(), NO process work — the whole CLI block is behind an entrypoint guard.
const opt = { subject: [] };
function parseArgs() {
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) {
  const k = a[i];
  if (k === "--open") { opt.mode = "open"; opt.id = a[++i]; }
  else if (k === "--append") { opt.mode = "append"; opt.id = a[++i]; }
  else if (k === "--wait") { opt.mode = "wait"; opt.id = a[++i]; }
  else if (k === "--sync") { opt.mode = "sync"; opt.id = a[++i]; }
  else if (k === "--judge") { opt.mode = "judge"; opt.id = a[++i]; }
  else if (k === "--render-record") { opt.mode = "render"; opt.id = a[++i]; }
  else if (k === "--status") { opt.mode = "status"; opt.id = a[++i]; }
  else if (k === "--list-models") opt.mode = "listModels";   // no <id> — read a foreign CLI's models
  else if (k === "--extract-reply") opt.mode = "extractReply"; // no <id> — normalize a CLI response
  else if (k === "--cli") opt.cli = a[++i];                   // which CLI (codex|claude|agy)
  else if (k === "--reply-file") opt.replyFile = a[++i];
  // --extract-reply --record <confer-id>: stamp the model the envelope says actually ran into that
  // confer's frontmatter (`models_ran`), under the same lock every other frontmatter write takes.
  else if (k === "--record") opt.record = a[++i];
  else if (k === "--emit-schema") opt.mode = "emitSchema";   // no <id> — print the fixed reply JSON Schema
  // no <id> — assert the schema file BEFORE a foreign call is spent; the path is optional and
  // defaults to the canonical <local_beats_dir>/confer/confer-schema.json the runbook writes.
  else if (k === "--check-schema") { opt.mode = "checkSchema"; if (a[i + 1] && !a[i + 1].startsWith("-")) opt.schemaFile = a[++i]; }
  else if (k === "--subject") opt.subject.push(a[++i]);
  else if (k === "--participants") opt.participants = splitList(a[++i]);
  else if (k === "--models") opt.models = a[++i];
  else if (k === "--reasoning") opt.reasoning = a[++i];   // foreign-model reasoning effort (e.g. codex -c model_reasoning_effort=)
  else if (k === "--mode") opt.confMode = a[++i];
  else if (k === "--repo-root") opt.repoRoot = a[++i];
  else if (k === "--moderator") opt.moderator = a[++i];
  else if (k === "--as") opt.as = a[++i];
  else if (k === "--turn-body-file") opt.bodyFile = a[++i];
  else if (k === "--convergence") opt.convergence = a[++i];
  else if (k === "--resolved") opt.resolved = a[++i] === "true";
  else if (k === "--unresolved") opt.unresolved = splitList(a[++i]);
  else if (k === "--pass") opt.pass = true;
  else if (k === "--next") opt.next = a[++i];
  else if (k === "--attention") opt.attention = a[++i];
  else if (k === "--timeout") opt.timeout = Number(a[++i]);
  else if (k === "--poll") opt.poll = Number(a[++i]);
  else if (k === "--json") opt.json = true;
  else die("unknown arg: " + k);
}
if (!opt.mode) die("no mode (--open/--append/--wait/--sync/--judge/--render-record/--status/--list-models/--extract-reply/--emit-schema/--check-schema)");
if (!opt.id && !["listModels", "extractReply", "emitSchema", "checkSchema"].includes(opt.mode)) die(`${opt.mode} needs a <confer-id>`);
// Validate the confer-id BEFORE it reaches any path.join (mdPath/jsonlPath/lockPath own the
// filesystem layout). The id is minted by the agent from a free-text subject-slug, so a `/` or `..`
// could otherwise write outside the confer/ subtree (`--open ../escape`) or crash with a raw ENOENT
// (`--open /abs/path`). A strict slug charset closes both: safe chars only, no traversal.
// `--record <id>` reaches the very same path.join (recordRanModel → parseDoc → mdPath), so it is
// held to the same charset — a guard that covered only one of the two id-shaped arguments would be
// a guard with a hole in it.
for (const [flag, v] of [["confer-id", opt.id], ["--record", opt.record]]) {
  if (v && (!/^[A-Za-z0-9._-]+$/.test(v) || v.includes("..")))
    die(`invalid ${flag} "${v}" — use only [A-Za-z0-9._-] and no "..". (the id is a filename, not a path)`);
}
}

// Knob resolution: env CONFER_* (highest) → field.yml multi_agent.confer.<key> → literal default.
// Reading field.yml directly matches the repo convention (safe-table.mjs reads it the same way),
// so the documented field.yml knobs are actually honored — not a silent no-op.
const fieldYmlConfer = (() => {
  try {
    const top = (spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout || "").trim() || process.cwd();
    const fy = path.join(top, "field.yml");
    if (!fs.existsSync(fy)) return {};
    const text = fs.readFileSync(fy, "utf8");
    const block = text.match(/^\s*confer:\s*$([\s\S]*?)(?=^\s{0,2}\S|\Z)/m);  // the multi_agent.confer: sub-block
    const scope = block ? block[1] : text;
    const get = (key) => { const m = scope.match(new RegExp(`^\\s*${key}:\\s*(\\S+)`, "m")); return m ? m[1] : null; };
    return { get };
  } catch { return {}; }
})();
function knobNum(envName, fyKey, def) {
  const e = process.env[envName];
  if (e !== undefined && e !== "" && Number.isFinite(Number(e))) return Number(e);
  const f = fieldYmlConfer.get && fieldYmlConfer.get(fyKey);
  if (f != null) { const n = Number(String(f).replace(/s$/, "")); if (Number.isFinite(n)) return n; }  // tolerate "300s"
  return def;
}
const LOOP_WINDOW = knobNum("CONFER_LOOP_WINDOW", "loop_window", 6);
const LOOP_SIMILARITY = knobNum("CONFER_LOOP_SIMILARITY", "loop_similarity", 0.8);
const LOOP_GRACE = knobNum("CONFER_LOOP_GRACE", "loop_grace", 2);
// foreign-silent window — also used by the judge's parked-on-silent-participant guard, not just --wait
const FOREIGN_SILENT = knobNum("CONFER_FOREIGN_SILENT", "foreign_timeout", 600);

// ───────────────────────── open ─────────────────────────
async function cmdOpen() {
  if (!opt.subject.length) die("--open needs at least one --subject");
  if (!opt.participants || opt.participants.length < 2) die("--open needs --participants with ≥2 roles");
  // A ROLE NAMES ONE SPEAKER, so two participants may not share a name. `--with claude` from a
  // Claude Code host derives `claude,claude` (the host role defaults to the host CLI), and --open
  // used to accept it: the single-holder `turn_token` then names both sides at once, `--append`
  // credits whichever ran, and `nextRole` hands the token straight back to the same name — the
  // round-robin has no way to advance. ca4 hit exactly this and worked around it with `--as ca4`,
  // undocumented. Refuse it at Open, where it is one flag away from fixed, rather than at turn 3.
  const dupe = opt.participants.find((p, i, a) => a.indexOf(p) !== i);
  if (dupe) {
    const distinct = [...new Set(opt.participants)];
    die(`--open: duplicate participant role "${dupe}" in [${opt.participants.join(", ")}] — ` +
        `each participant needs a DISTINCT role (turn_token names exactly one speaker, so two ` +
        `"${dupe}"s deadlock the round-robin). Rename one side and use that name as its --as: e.g. ` +
        `--participants ${[...distinct, dupe + "-2"].join(",")} … --as ${dupe}-2. ` +
        `(A Claude Code host conferring --with claude is the common case: name your own side, ` +
        `e.g. --participants <your-agent-id>,claude.)`);
  }
  const cmode = opt.confMode || "auto";
  if (!["auto", "manual"].includes(cmode)) die("--mode must be auto|manual");
  fs.mkdirSync(conferDir(), { recursive: true });
  if (fs.existsSync(mdPath(opt.id))) die(`confer ${opt.id} already exists`, 2);
  const opener = opt.participants[0];
  const moderator = opt.moderator || opener;
  const ts = nowISO();
  const fm = [
    "---",
    `confer_id: ${opt.id}`,
    "subject:",
    ...opt.subject.map((s) => `  - ${JSON.stringify(s)}`),
    `repo_root: ${opt.repoRoot || process.cwd()}`,
    `participants: ${fmtInlineList(opt.participants)}`,
    `models: { ${opt.models || ""} }`,
    `reasoning: ${opt.reasoning || ""}`,   // foreign-model reasoning effort the Auto loop replays (blank = CLI default)
    `mode: ${cmode}`,
    `moderator: ${moderator}`,
    "status: open",
    `opened_by: ${opener}`,
    `created: ${ts}`,
    `updated: ${ts}`,
    `turn_token: ${opener}`,
    "---",
    "",
  ].join("\n");
  writeAtomic(mdPath(opt.id), fm);
  writeAtomic(jsonlPath(opt.id), "");
  console.log(`opened confer ${opt.id} · participants ${opt.participants.join(", ")} · mode ${cmode} · token ${opener}`);
  console.log(`transcript: ${mdPath(opt.id)}`);
}

// ───────────────────────── append ─────────────────────────
async function cmdAppend() {
  const role = opt.as || process.env.AGENT_ID;
  if (!role) die("--append needs --as <role> (or AGENT_ID)");
  if (!opt.bodyFile) die("--append needs --turn-body-file <f>");
  if (!fs.existsSync(opt.bodyFile)) die(`turn-body-file not found: ${opt.bodyFile}`, 3);
  if (!opt.convergence) opt.convergence = "converging";
  if (!["converging", "stuck", "diverging"].includes(opt.convergence)) die("--convergence must be converging|stuck|diverging");
  const body = fs.readFileSync(opt.bodyFile, "utf8").trim();
  const unresolved = opt.unresolved || [];
  const resolved = opt.resolved === true;

  await withLock(opt.id, async () => {
    const doc = parseDoc(opt.id);
    const participants = parseInlineList(fmGet(doc.fmBlock, "participants"));
    const token = fmGet(doc.fmBlock, "turn_token");
    if (token && token !== role)
      die(`not your turn — turn_token is "${token}", you are "${role}". (Run --wait, or --sync if Manual.)`, 2);

    const turns = readTurns(opt.id);
    const turnNo = turns.length + 1;
    const hash = bodyHash(body);

    // An explicit --next must name a declared participant — an unvalidated successor parks the
    // turn_token on a ghost role with no command able to move it (a permanent deadlock).
    if (opt.next && !participants.includes(opt.next))
      die(`--next "${opt.next}" is not a participant (${participants.join(", ")})`, 2);

    // round-robin successor: --next override, else the next participant who has NOT passed this
    // round. passersThisRound reconstructs the real per-round pass-set from the turn log (a passer
    // is skipped until someone reopens a topic) — without it the documented skip is a no-op and the
    // token keeps returning to a side that already said it was done.
    const passed = passersThisRound(turns, participants);
    const successor = opt.next || nextRole(participants, role, passed);

    const ts = nowISO();
    const block =
      `\n## ${role} @ ${ts} · turn ${turnNo}\n` +
      `convergence: ${opt.convergence}\n` +
      `resolved: ${resolved}\n` +
      `unresolved: ${fmtInlineList(unresolved)}\n` +
      (opt.pass ? "pass: true\n" : "") +
      `\n${body}\n` +
      `\n<!-- END-TURN turn=${turnNo} from=${role} next=${successor} token=${successor} hash=${hash} -->\n`;

    appendTurnLine(opt.id, {
      ts, confer_id: opt.id, turn: turnNo, from: role, next: successor,
      convergence: opt.convergence, resolved, unresolved,
      pass: !!opt.pass, hash, attention: opt.attention ?? null,
    });

    const updatedFm = fmSetMany(doc.fmBlock, { updated: ts, turn_token: successor });
    writeAtomic(doc.file, updatedFm + doc.body + block);
  });
  console.log(`appended turn for ${role} → next ${opt.next || "(round-robin)"}`);
}

// ───────────────────────── wait ─────────────────────────
async function cmdWait() {
  const role = opt.as || process.env.AGENT_ID;
  if (!role) die("--wait needs --as <role> (or AGENT_ID)");
  // CLI flag wins if finite, else fall through to env/field.yml/default (Number.isFinite guards NaN
  // from a non-numeric --timeout/--poll, which `??` alone would let through).
  const timeoutS = Number.isFinite(opt.timeout) ? opt.timeout : knobNum("CONFER_WAIT_TIMEOUT", "wait_timeout", 1800);
  const silentS = knobNum("CONFER_FOREIGN_SILENT", "foreign_timeout", 600);
  const pollMs = (Number.isFinite(opt.poll) ? opt.poll : knobNum("CONFER_POLL", "poll", 3)) * 1000;
  parseDoc(opt.id); // existence check
  const deadline = Date.now() + timeoutS * 1000;
  let seen = readTurns(opt.id).length;
  for (;;) {
    const turns = readTurns(opt.id);
    const last = turns[turns.length - 1];
    if (last && (last.next === role || last.attention)) {
      const fresh = turns.slice(seen);
      console.log(JSON.stringify({ yourTurn: last.next === role, attention: last.attention || null, turn: last.turn, from: last.from }));
      for (const t of fresh) console.log(`  turn ${t.turn} from ${t.from}: convergence=${t.convergence} resolved=${t.resolved} unresolved=${(t.unresolved || []).length}`);
      process.exit(0);
    }
    // foreign-silent guard: nothing new for `silentS` while it is NOT our turn
    const lastTs = last ? Date.parse(last.ts) : Date.now();
    if (Date.now() - lastTs > silentS * 1000) {
      console.error(`confer: foreign side silent ${Math.round((Date.now() - lastTs) / 1000)}s (> ${silentS}s)`);
      process.exit(5);
    }
    if (Date.now() > deadline) { console.error(`confer: --wait timed out after ${timeoutS}s`); process.exit(4); }
    seen = turns.length;
    await sleep(pollMs);
  }
}

// ───────────────────────── sync (Manual reconciler) ─────────────────────────
async function cmdSync() {
  await withLock(opt.id, async () => {
    const doc = parseDoc(opt.id);
    const participants = parseInlineList(fmGet(doc.fmBlock, "participants"));
    // Dedup by the RECOMPUTED body hash, never the foreign-written `hash=` field. The Manual
    // paste-brief tells the foreign model to write `hash=anything`, so trusting that marker made the
    // SECOND foreign turn look like a duplicate and silently dropped it (deadlocking the loop). We
    // recompute sha256(body)[:8] from the actual prose — the same key --append uses — so the .jsonl
    // and .md stay consistent regardless of what the foreign side wrote in the marker.
    const known = new Set(readTurns(opt.id).map((t) => t.hash));
    const blocks = [...doc.body.matchAll(/<!-- END-TURN turn=(\d+) from=(\S+) next=(\S+) token=(\S+) hash=(\S+) -->/g)];
    // pull each turn's heading block (signal lines + prose) so we can both read the signals AND
    // recompute the body hash. Prose = everything between the blank line after the signal lines and
    // the blank line before END-TURN (the same shape readBodies() extracts).
    const headings = [...doc.body.matchAll(/## (\S+) @ (\S+) · turn (\d+)\n([\s\S]*?)<!-- END-TURN/g)];
    let added = 0, token = fmGet(doc.fmBlock, "turn_token");
    for (const b of blocks) {
      const [, turn, from, next] = b;
      const h = headings.find((x) => x[3] === turn);
      const meta = h ? h[4] : "";
      const bodyMatch = meta.match(/\n\n([\s\S]*?)\n\n$/);   // prose between the signal block and END-TURN
      const body = (bodyMatch ? bodyMatch[1] : "").trim();
      const hash = bodyHash(body);                           // RECOMPUTED — the reliable dedup key
      if (known.has(hash)) continue;
      known.add(hash);                                       // also dedup within this same --sync call
      if (!participants.includes(next))                      // a foreign typo in next= must not park the token on a ghost
        die(`--sync: foreign turn ${turn} names next="${next}", not a participant (${participants.join(", ")})`, 2);
      const conv = (meta.match(/convergence:\s*(\S+)/) || [])[1] || "converging";
      const resolved = /resolved:\s*true/.test(meta);
      const unresolved = parseInlineList((meta.match(/unresolved:\s*(\[.*\])/) || [])[1]);
      const pass = /pass:\s*true/.test(meta);
      appendTurnLine(opt.id, {
        ts: nowISO(), confer_id: opt.id, turn: Number(turn), from, next,
        convergence: conv, resolved, unresolved, pass, hash, attention: null,
      });
      token = next; added++;
    }
    if (added) writeAtomic(doc.file, fmSetMany(doc.fmBlock, { updated: nowISO(), turn_token: token }) + doc.body);
    console.log(`synced ${added} new turn(s); turn_token now ${token}`);
  });
}

// ───────────────────────── judge (consensus + loop heuristic) ─────────────────────────
// Jaccard over word-shingles (size 3) — a dependency-free repetition detector.
function shingles(text, k = 3) {
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i + k <= words.length; i++) set.add(words.slice(i, i + k).join(" "));
  if (!set.size && words.length) set.add(words.join(" ")); // very short bodies
  return set;
}
function jaccard(a, b) {
  if (!a.size && !b.size) return 1;
  let inter = 0; for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}
function readBodies(id) {
  const doc = parseDoc(id);
  return [...doc.body.matchAll(/## \S+ @ \S+ · turn \d+\n[\s\S]*?\n\n([\s\S]*?)\n\n<!-- END-TURN/g)].map((m) => m[1]);
}
function judge(id) {
  // Existence-check FIRST — every other read mode (--status/--render-record) dies exit 3 on a
  // missing/corrupt confer, but judge() used to call readTurns (which returns [] for a missing
  // .jsonl) before parseDoc, so a typo'd id returned CONTINUE/exit 0 — read as "keep going" against
  // a phantom confer. parseDoc dies exit 3 if the .md or its frontmatter is absent.
  parseDoc(id);
  const turns = readTurns(id);
  // Work over PARTICIPANT turns only — judge attention lines (from:"judge") carry no
  // convergence/resolved/unresolved/body and would poison every window/consensus computation if
  // counted. The .md bodies (readBodies) are participant-only too, so the two windows stay aligned.
  const pturns = turns.filter((t) => t.from !== "judge");
  if (pturns.length < 2) return { verdict: "CONTINUE", reason: "too few turns" };

  // CONSENSUS: every DECLARED participant has a latest turn that is resolved (or passed) AND the
  // union of their unresolved sets is empty. Gating on declared participants (not just whoever has
  // spoken) prevents an N-party confer from declaring consensus while a listed model never weighed in.
  const tokenHolder = fmGet(parseDoc(id).fmBlock, "turn_token");
  const declared = parseInlineList(fmGet(parseDoc(id).fmBlock, "participants"));
  const { sides, open } = liveState(pturns);
  const spoken = new Set(sides.map((t) => t.from));
  const everyoneSpoke = declared.length >= 2 && declared.every((p) => spoken.has(p));
  const allResolved = sides.length >= 2 && sides.every((t) => t.resolved === true || t.pass === true);
  if (everyoneSpoke && allResolved && open.size === 0) return { verdict: "CONSENSUS", reason: "all sides resolved, no open items" };

  // Parked-on-a-silent-participant guard. With N≥3, once the round-robin hands the token to a
  // declared participant who never appends (an unreachable/never-launched model), nobody else may
  // act (the turn guard refuses them) and the loop heuristic can't fire (it needs LOOP_WINDOW
  // turns) — so the confer used to sit at CONTINUE forever. If the token is parked on a never-spoken
  // declared participant AND the last turn is older than the foreign-silent window, ESCALATE so the
  // run terminates and the user is told an invited model went silent. This is what makes
  // "discuss X with codex, gemini, …" fail safe when one invited model is unreachable.
  if (tokenHolder && declared.includes(tokenHolder) && !spoken.has(tokenHolder)) {
    const lastTs = pturns.length ? Date.parse(pturns[pturns.length - 1].ts) : null;
    const stale = lastTs != null && (Date.now() - lastTs) > FOREIGN_SILENT * 1000;
    if (stale) return { verdict: "ESCALATE", reason: `token parked on silent participant "${tokenHolder}" (no turn in ${FOREIGN_SILENT}s)` };
  }

  // NEED-USER is a first-class, immediate escalation — a side explicitly asking for the human must
  // bail to them regardless of whether the discussion also happens to be looping. (It used to be
  // checked only inside the looping branch, so a NEED-USER flag was silently ignored until the
  // discussion independently tripped the loop heuristic.)
  if (turns.some((t) => t.attention === "NEED-USER"))
    return { verdict: "ESCALATE", reason: "a participant raised NEED-USER" };

  // LOOP heuristic — all three must hold over the last LOOP_WINDOW participant turns
  const win = pturns.slice(-LOOP_WINDOW);
  if (win.length >= LOOP_WINDOW) {
    const unresolvedShrank = (new Set(win[win.length - 1].unresolved || []).size) < (new Set(win[0].unresolved || []).size);
    const bodies = readBodies(id).slice(-LOOP_WINDOW).map((b) => shingles(b));
    let pairs = 0, sim = 0;
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) { sim += jaccard(bodies[i], bodies[j]); pairs++; }
    const meanSim = pairs ? sim / pairs : 0;
    // convergence improving = a `converging` appears AFTER a `stuck`/`diverging` within the window
    let improved = false, sawBad = false;
    for (const t of win) { if (t.convergence !== "converging") sawBad = true; else if (sawBad) improved = true; }
    const looping = !unresolvedShrank && meanSim >= LOOP_SIMILARITY && !improved;
    if (looping) {
      // already nudged + LOOP_GRACE more participant turns still looping, or two `diverging` in a row → escalate.
      // nudge bookkeeping reads the full turn stream (the LOOPING marker is a judge line); the grace
      // window counts PARTICIPANT turns appended after that marker. (NEED-USER is handled earlier as a
      // first-class escalation, so it is not re-checked here.)
      const nudgeLine = turns.find((t) => t.attention === "LOOPING");
      const nudgeTurnNo = nudgeLine ? nudgeLine.turn : -1;  // judge line stamps turn = participant-turn count at nudge time
      const sinceNudge = nudgeTurnNo >= 0 ? pturns.length - nudgeTurnNo : -1;
      const tail2 = win.slice(-2);
      const twoDiverging = tail2.length === 2 && tail2.every((t) => t.convergence === "diverging");
      if ((nudgeTurnNo >= 0 && sinceNudge >= LOOP_GRACE) || twoDiverging)
        return { verdict: "ESCALATE", reason: twoDiverging ? "two diverging turns in a row" : "still looping after nudge", meanSim: meanSim.toFixed(2) };
      return { verdict: "LOOPING", reason: `flat unresolved + repeating args (sim ${meanSim.toFixed(2)})`, meanSim: meanSim.toFixed(2) };
    }
  }
  return { verdict: "CONTINUE", reason: "progress detected" };
}
const LOOP_DIRECTIVE =
  "You have exchanged several turns with no shrinking of the unresolved set and repeating arguments. " +
  "STOP arguing. In your next turn: (a) summarize the 1-2 genuinely contested points, (b) for each, " +
  "state the best decision and the single strongest reason, (c) set resolved accordingly. " +
  "Do NOT introduce new arguments.";
async function cmdJudge() {
  const v = judge(opt.id);
  // record the verdict as an attention line (so --wait wakes, and the transcript carries the signal)
  if (["CONSENSUS", "LOOPING", "ESCALATE"].includes(v.verdict)) {
    const att = v.verdict === "CONSENSUS" ? "CONSENSUS" : v.verdict === "ESCALATE" ? "ESCALATE" : "LOOPING";
    const turns = readTurns(opt.id);
    const participantCount = turns.filter((t) => t.from !== "judge").length;  // judge.turn = #participant turns at verdict time (the grace-window anchor)
    if (!turns.length || turns[turns.length - 1].attention !== att)
      appendTurnLine(opt.id, { ts: nowISO(), confer_id: opt.id, turn: participantCount, from: "judge", next: null, attention: att, verdict: v.verdict });
    if (v.verdict !== "CONTINUE") {
      await withLock(opt.id, async () => {
        const doc = parseDoc(opt.id);
        const status = v.verdict === "CONSENSUS" ? "consensus" : v.verdict === "ESCALATE" ? "escalated" : fmGet(doc.fmBlock, "status");
        if (status) writeAtomic(doc.file, fmSetMany(doc.fmBlock, { status, updated: nowISO() }) + doc.body);
      });
    }
  }
  if (opt.json) { console.log(JSON.stringify({ ...v, directive: v.verdict === "LOOPING" ? LOOP_DIRECTIVE : null })); return; }
  console.log(`${v.verdict} — ${v.reason}`);
  if (v.verdict === "LOOPING") console.log("\nInject into the next turn's brief:\n" + LOOP_DIRECTIVE);
}

// ───────────────────────── render-record (the durable distillation) ─────────────────────────
function cmdRender() {
  const doc = parseDoc(opt.id);
  const turns = readTurns(opt.id);
  const subjects = [...doc.fmBlock.matchAll(/^\s+-\s+(.+)$/gm)].map((m) => m[1].replace(/^"|"$/g, ""));
  const participants = parseInlineList(fmGet(doc.fmBlock, "participants"));
  const status = fmGet(doc.fmBlock, "status") || "open";
  const { open: unionUnresolved } = liveState(turns);
  const realTurns = turns.filter((t) => t.from !== "judge").length;

  const out = [
    "---",
    `confer_id: ${opt.id}`,
    `plan: ${fmGet(doc.fmBlock, "plan") || ""}`,   // link back to the plan this confer reviews (decision 0201 id-only; graceful when absent)
    `subject: ${fmtInlineList(subjects)}`,
    `participants: ${fmtInlineList(participants)}`,
    `models: ${fmGet(doc.fmBlock, "models") || "{}"}`,          // what was REQUESTED
    // …and what actually RAN, read back from each foreign envelope. The durable record is the only
    // surviving audit artifact once the transcript dies with the machine, so the claim about who
    // reviewed what must travel with it — an alias that was remapped (`haiku` → `claude-sonnet-5`)
    // is named here, at the price it really cost. `{}` when no foreign call was recorded (Manual).
    `models_ran: ${fmGet(doc.fmBlock, "models_ran") || "{}"}`,
    `mode: ${fmGet(doc.fmBlock, "mode") || "auto"}`,
    `status: ${status}`,
    `turns: ${realTurns}`,
    `created: ${fmGet(doc.fmBlock, "created") || ""}`,
    `closed: ${nowISO()}`,
    `linked_artifact: ${subjects[0] || ""}`,
    "---",
    "",
    "## Decision / consensus",
    status === "consensus"
      ? "_(Fill from the agreed solution — 1-3 paragraphs. The orchestrating agent writes this distillation.)_"
      : status === "escalated"
        ? "_(No consensus — escalated to the user. Record the user's decision here once made.)_"
        : "_(Confer not yet closed.)_",
    "",
    "## Key tradeoffs considered",
    "- _(point → chosen because reason)_",
    "",
    "## Unresolved / deferred",
    unionUnresolved.size ? [...unionUnresolved].map((u) => `- ${u} — _(each model's recommendation)_`).join("\n") : "- none",
    "",
    "## Provenance",
    `Full transcript (ephemeral, off-git): ${mdPath(opt.id)}`,
    `Turn-by-turn signal log: ${opt.id}.jsonl (gone with the machine)`,
    "",
  ].join("\n");
  process.stdout.write(out);
}

// ───────────────────────── status ─────────────────────────
function cmdStatus() {
  const doc = parseDoc(opt.id);
  const turns = readTurns(opt.id);
  const { sides, open } = liveState(turns);
  const lastTurn = sides[sides.length - 1];                 // last participant turn (for convergence)
  const lastLine = turns[turns.length - 1];                 // last line incl. a judge verdict (for attention)
  const info = {
    confer_id: opt.id,
    status: fmGet(doc.fmBlock, "status"),
    turn_token: fmGet(doc.fmBlock, "turn_token"),
    turns: sides.length ? turns.filter((t) => t.from !== "judge").length : 0,
    unresolved: open.size,
    last_convergence: lastTurn ? lastTurn.convergence : null,
    last_attention: lastLine ? lastLine.attention : null,
  };
  if (opt.json) { console.log(JSON.stringify(info)); return; }
  console.log(`confer ${opt.id} · status ${info.status} · ${info.turns} turns · token ${info.turn_token} · ${open.size} unresolved · last ${info.last_convergence || "—"}`);
}

// ───────────────────────── list-models (for the "which model?" prompt) ─────────────────────────
// Reads the foreign CLI's own list of available models so the runbook can offer real, current
// choices instead of a guessed list. Codex caches it at ~/.codex/models_cache.json; we filter to
// the user-listable, API-supported models and surface each model's allowed reasoning levels. When
// the cache is absent (codex not installed, never run, or a different CLI), we fall back to a small
// static list so the prompt always has something to offer. Override the path with CODEX_MODELS_CACHE.
const STATIC_MODELS = [
  { slug: "gpt-5.5", display_name: "GPT-5.5", reasoning: ["low", "medium", "high", "xhigh"], default_reasoning: "medium" },
  { slug: "gpt-5-codex", display_name: "GPT-5-Codex", reasoning: ["low", "medium", "high"], default_reasoning: "medium" },
];
function listCodexModels() {
  const cachePath = process.env.CODEX_MODELS_CACHE || path.join(os.homedir(), ".codex", "models_cache.json");
  try {
    const c = JSON.parse(fs.readFileSync(cachePath, "utf8"));
    const models = (c.models || [])
      .filter((m) => m.slug && m.visibility !== "hidden" && m.supported_in_api !== false)
      .map((m) => ({
        slug: m.slug,
        display_name: m.display_name || m.slug,
        reasoning: Array.isArray(m.supported_reasoning_levels) ? m.supported_reasoning_levels.map((r) => r.effort) : [],
        default_reasoning: m.default_reasoning_level || null,
        priority: m.priority ?? 0,
      }))
      .sort((x, y) => (y.priority || 0) - (x.priority || 0));
    if (models.length) return { source: cachePath, models };
  } catch { /* missing/unreadable cache → fall back */ }
  return { source: "static-fallback", models: STATIC_MODELS };
}
// agy (Antigravity — the Gemini surface) lists its models via `agy models`, one per line, each
// like "Gemini 3.5 Flash (Medium)". We parse the trailing "(Reasoning)" as the effort and the rest
// as the model name; agy has no separate slug, so the full display string IS the slug you pass to
// `agy --model "<name>"`. Knowing the CLI's real model list (not a guess) is the same job
// listCodexModels does for codex — this is the agy source. Override the binary with AGY_BIN.
function listAgyModels() {
  const bin = process.env.AGY_BIN || "agy";
  try {
    const r = spawnSync(bin, ["models"], { encoding: "utf8" });
    if (r.status !== 0) return { source: "agy-unavailable", models: [] };
    const lines = (r.stdout || "").split("\n").map((l) => l.trim()).filter(Boolean);
    const models = lines.map((line) => {
      const m = line.match(/^(.*?)\s*\(([^)]+)\)\s*$/);          // "Name (Reasoning)"
      const name = m ? m[1].trim() : line;
      const effort = m ? m[2].trim().toLowerCase() : null;
      return { slug: line, name, display_name: line, reasoning: effort ? [effort] : [], default_reasoning: effort };
    });
    return { source: bin + " models", models };
  } catch { return { source: "agy-unavailable", models: [] }; }
}

// Claude Code intentionally supports stable aliases for "the latest model in this family" rather
// than exposing a `claude models` command. These aliases are part of the CLI contract and avoid
// hard-coding a version that will age out. The CLI accepts the effort levels below; availability is
// model-dependent, so the runbook still asks the user and lets Claude reject an unsupported pair.
const CLAUDE_MODEL_ALIASES = ["opus", "sonnet", "haiku", "fable"];
const CLAUDE_REASONING = ["low", "medium", "high", "xhigh", "max"];
// An alias the CLI ACCEPTS but REMAPS is the worst case for a "which model?" prompt: nothing in the
// interface warns the caller, and the confer would name a model that never ran. ca4 measured all
// four with a 5-token call each (backlog 20260909-2300) — `opus`/`sonnet`/`fable` are honoured,
// `haiku` runs `claude-sonnet-5`, and a `zz-control` string IS refused, so the remap is deliberate
// rather than a missing check. Note it at the point of choice; `--extract-reply` then records what
// actually ran either way, so the record stays true even if this table ages.
const CLAUDE_ALIAS_NOTES = {
  haiku: "MEASURED 2026-09-09, re-confirmed live 2026-09-10 (Claude Code 2.1.267): accepted but " +
         "REMAPPED — runs claude-sonnet-5, and is billed as Sonnet. Pick it knowingly; models_ran " +
         "records what really served the turn.",
};
function listClaudeModels() {
  return {
    source: "claude-cli aliases",
    models: CLAUDE_MODEL_ALIASES.map((slug) => ({
      slug,
      display_name: `Claude ${slug[0].toUpperCase()}${slug.slice(1)} (latest)`,
      reasoning: CLAUDE_REASONING,
      default_reasoning: null,
      note: CLAUDE_ALIAS_NOTES[slug] || null,
    })),
  };
}
function cmdListModels() {
  const cli = (opt.cli || "codex").toLowerCase();
  if (!["codex", "claude", "agy"].includes(cli)) die(`--list-models: unsupported cli "${cli}" (expected codex|claude|agy)`);
  const { source, models } = cli === "agy"
    ? listAgyModels()
    : cli === "claude" ? listClaudeModels() : listCodexModels();
  if (opt.json) { console.log(JSON.stringify({ cli, source, models })); return; }
  console.log(`available ${cli} models (${source}):`);
  for (const m of models) {
    console.log(`  ${m.slug}  —  ${m.display_name}` +
      (m.reasoning.length ? `  · reasoning: ${m.reasoning.join("/")}${m.default_reasoning ? ` (default ${m.default_reasoning})` : ""}` : ""));
    if (m.note) console.log(`      ⚠ ${m.note}`);
  }
}

// ───────────────────────── emit-schema (the fixed reply contract) ─────────────────────────
// The JSON Schema a foreign CLI's reply must match in Auto mode (codex --output-schema). It is a
// FIXED contract — the same fields the judge computes over (convergence enum, resolved, unresolved) —
// so it lives here as the single source of truth rather than being re-authored from prose each run.
// The Auto runbook writes it once via `confer.mjs --emit-schema > <local_beats_dir>/confer/confer-schema.json`.
const REPLY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["convergence", "resolved", "unresolved", "prose"],
  properties: {
    convergence: { type: "string", enum: ["converging", "stuck", "diverging"] },
    resolved: { type: "boolean" },
    unresolved: { type: "array", items: { type: "string" } },
    prose: { type: "string" },
  },
};
function cmdEmitSchema() { console.log(JSON.stringify(REPLY_SCHEMA, null, 2)); }

// ── check-schema: FAIL CLOSED before a foreign call is spent ────────────────────────────────────
// Claude Code's `--json-schema` takes the schema TEXT, not a path (`claude -p --help`: "JSON Schema
// for structured output validation"), so the Auto loop passes `--json-schema "$(cat
// …/confer-schema.json)"`. When that path resolves to nothing the shell substitutes an EMPTY
// STRING, the flag is ACCEPTED, and the call runs UNSCHEMA'D: exit 0, `subtype:"success"`, no
// `structured_output` anywhere — a fail-OPEN discovered only after the call has been paid for. ca4
// lost a live call to exactly this ($TMPDIR resolves differently inside and outside the Bash
// sandbox, so the `cat` produced nothing). S47e pins the shape that comes back; this is the guard
// that stops the loop reaching it. One cheap local read, ahead of every spawn.
//
// It asserts four things, because "the file exists" is not the failure that happened: present,
// NON-EMPTY, parseable, and actually the reply contract — a stale or hand-edited schema whose
// `required` has drifted would validate the foreign reply against the wrong shape and the drift
// would surface as `--extract-reply` rejecting an honest turn.
function cmdCheckSchema() {
  const file = opt.schemaFile || path.join(conferDir(), "confer-schema.json");
  const hint = `write it from the single source of truth: confer.mjs --emit-schema > "${file}"`;
  let raw;
  try { raw = fs.readFileSync(file, "utf8"); }
  catch (e) {
    die(`--check-schema: no readable schema at ${file} (${e.code || e.message}). ` +
        `A foreign call whose --json-schema is empty runs UNSCHEMA'D and is wasted — ${hint}`);
  }
  if (!raw.trim())
    die(`--check-schema: ${file} is EMPTY (${Buffer.byteLength(raw)} bytes) — "$(cat …)" would pass ` +
        `an empty --json-schema and the foreign call would run UNSCHEMA'D (exit 0, no ` +
        `structured_output). ${hint}`);
  let parsed;
  try { parsed = JSON.parse(raw); }
  catch (e) { die(`--check-schema: ${file} is not valid JSON (${e.message}) — ${hint}`); }
  const want = REPLY_SCHEMA.required.slice().sort();
  const got = Array.isArray(parsed.required) ? parsed.required.slice().sort() : [];
  if (got.join(",") !== want.join(","))
    die(`--check-schema: ${file} is not the reply contract — required=[${got.join(", ")}], ` +
        `expected [${want.join(", ")}]. ${hint}`);
  console.log(`schema ok: ${file} · ${Buffer.byteLength(raw)} bytes · required ${want.join(",")}`);
}

function validateReply(reply) {
  if (!reply || typeof reply !== "object" || Array.isArray(reply)) die("reply is not an object", 3);
  for (const key of REPLY_SCHEMA.required) if (!(key in reply)) die(`reply missing required field: ${key}`, 3);
  if (!REPLY_SCHEMA.properties.convergence.enum.includes(reply.convergence))
    die(`reply has invalid convergence: ${reply.convergence}`, 3);
  if (typeof reply.resolved !== "boolean") die("reply.resolved must be boolean", 3);
  if (!Array.isArray(reply.unresolved) || reply.unresolved.some((x) => typeof x !== "string"))
    die("reply.unresolved must be an array of strings", 3);
  if (typeof reply.prose !== "string") die("reply.prose must be a string", 3);
  const extras = Object.keys(reply).filter((k) => !REPLY_SCHEMA.required.includes(k));
  if (extras.length) die(`reply has unexpected field(s): ${extras.join(", ")}`, 3);
  return reply;
}

// ── which model ACTUALLY ran ────────────────────────────────────────────────────────────────────
// `--model haiku` is ACCEPTED by Claude Code and silently runs `claude-sonnet-5` (ca4 measured all
// four aliases with a 5-token call each, plus a `zz-control` string that IS refused with
// `[claude-code:unrecognized_model]` — so this is remapping, not a missing check; backlog
// 20260909-2300). A confer's frontmatter is the durable claim about WHO REVIEWED WHAT: recording
// the alias would make it false, and falsely cheap — Haiku requested, Sonnet run, Sonnet billed.
//
// The envelope answers the question, and the naive read of it is wrong. `modelUsage` is keyed by
// model id and carries MORE THAN ONE key: Claude Code bills small housekeeping calls to a
// background model, so `claude-haiku-4-5-20251001` appears in BOTH of ca4's captures with ~15
// output tokens — "a haiku key is present" is NOT "haiku ran". The model that served the turn is
// the one whose token counts ARE the envelope's top-level `usage` block; that match is exact and
// unique in both captured envelopes. Highest output-tokens is the fallback for an envelope whose
// shape does not match, and the `basis` is reported rather than silently guessed.
export function resolvedModelFromEnvelope(envelope) {
  const mu = envelope && envelope.modelUsage;
  if (!mu || typeof mu !== "object" || Array.isArray(mu)) return { model: null, basis: "absent" };
  const entries = Object.entries(mu).filter(([k, v]) => k && v && typeof v === "object");
  if (!entries.length) return { model: null, basis: "absent" };
  const u = envelope.usage || {};
  const want = {
    inputTokens: u.input_tokens, outputTokens: u.output_tokens,
    cacheReadInputTokens: u.cache_read_input_tokens, cacheCreationInputTokens: u.cache_creation_input_tokens,
  };
  const keys = Object.keys(want).filter((k) => Number.isFinite(want[k]));
  const exact = keys.length ? entries.filter(([, v]) => keys.every((k) => v[k] === want[k])) : [];
  if (exact.length === 1) return { model: exact[0][0], basis: "usage-match" };
  const busiest = entries.slice().sort((a, b) => (b[1].outputTokens || 0) - (a[1].outputTokens || 0))[0];
  return { model: busiest[0], basis: exact.length > 1 ? "ambiguous-usage-match" : "max-output-tokens" };
}

// `models: { claude=haiku, ca4=claude-opus-5[1m] }` is our own inline pseudo-map (never arbitrary
// YAML — same narrowness as the frontmatter reader above). One parse/format pair beats a regex at
// each call site.
const parseModelsMap = (s) => {
  const out = new Map();
  const inner = String(s || "").trim().replace(/^\{/, "").replace(/\}$/, "");
  for (const part of inner.split(",")) {
    const t = part.trim();
    const i = t.indexOf("=");
    if (i > 0) out.set(t.slice(0, i).trim(), t.slice(i + 1).trim());
  }
  return out;
};
const fmtModelsMap = (m) => (m.size ? "{ " + [...m].map(([k, v]) => `${k}=${v}`).join(", ") + " }" : "{}");

// Stamp the model that RAN into the transcript frontmatter, BESIDE the alias that was requested,
// never over it. `models` stays the request (what the operator chose, still auditable); `models_ran`
// carries what the envelope says served the turn, with the requested alias in parentheses whenever
// the two differ — which is precisely the `haiku → claude-sonnet-5` case, made visible instead of
// silent. `--render-record` carries both to the durable git-tier record.
async function recordRanModel(id, role, ran) {
  await withLock(id, async () => {
    const doc = parseDoc(id);
    const requested = parseModelsMap(fmGet(doc.fmBlock, "models")).get(role) || null;
    const ranMap = parseModelsMap(fmGet(doc.fmBlock, "models_ran"));
    ranMap.set(role, requested && requested !== ran ? `${ran} (requested ${requested})` : ran);
    writeAtomic(doc.file, fmSetMany(doc.fmBlock, { models_ran: fmtModelsMap(ranMap), updated: nowISO() }) + doc.body);
  });
}

// SCHEMA-VALID IS NOT CLEAN. `prose`'s schema type is "string", so validation cannot see WHAT is in
// it (audit §4.5: a schema constrains shape, never content). ca4's turn-4 capture ends with the
// literal `</prose>\n</invoke>\n` — the foreign model's own tool-call scaffolding leaking through —
// and it was scribed into the transcript verbatim. Strip it at the extract boundary.
//
// TRAILING-ONLY, CLOSING-TAGS-ONLY, and BOUNDED, so prose that legitimately discusses markup keeps
// it: `Array<string>` at the end of a sentence is not a closing tag and survives; a `</prose>` at
// the end is. If the whole field was scaffolding this returns empty and the CALLER refuses the
// reply — better an honest exit 3 than a turn with nothing in it.
const TRAILING_CLOSE_TAG = /\s*<\/[A-Za-z_][A-Za-z0-9_:.-]*\s*>\s*$/;
const TRAILING_SELF_TAG = /\s*<[A-Za-z_][A-Za-z0-9_:.-]*(?:\s[^<>]*?)?\/>\s*$/;
export function stripTrailingScaffold(prose) {
  let s = String(prose ?? "");
  for (let i = 0; i < 8; i++) {
    const next = s.replace(TRAILING_CLOSE_TAG, "").replace(TRAILING_SELF_TAG, "");
    if (next === s) break;
    s = next;
  }
  return s.replace(/\s+$/, "");
}

async function cmdExtractReply() {
  const cli = (opt.cli || "").toLowerCase();
  if (cli !== "claude") die(`--extract-reply currently supports --cli claude (got "${cli || "blank"}")`);
  if (!opt.replyFile) die("--extract-reply needs --reply-file <file>");
  let envelope;
  try { envelope = JSON.parse(fs.readFileSync(opt.replyFile, "utf8")); }
  catch (e) { die(`could not parse reply file as JSON: ${e.message}`, 3); }
  if (envelope.is_error === true) die(`claude returned an error: ${envelope.result || envelope.api_error_status || "unknown error"}`, 3);
  if (envelope.type !== "result" || envelope.subtype !== "success")
    die(`claude result was not successful (type=${envelope.type || "?"}, subtype=${envelope.subtype || "?"})`, 3);
  if (!envelope.structured_output) die("claude success response has no structured_output", 3);
  const reply = validateReply(envelope.structured_output);
  const raw = reply.prose;
  reply.prose = stripTrailingScaffold(raw);
  if (raw.trim() && !reply.prose)
    die("reply.prose was nothing but trailing tag scaffolding — no turn to scribe", 3);

  // The read-back, on stderr so it never contaminates the normalized reply on stdout.
  const { model: ran, basis } = resolvedModelFromEnvelope(envelope);
  const role = opt.as || cli;
  if (ran) console.error(`confer: ${cli} ran ${ran} (envelope modelUsage, basis ${basis})`);
  if (opt.record) {
    if (!ran) console.error(`confer: --record ${opt.record}: this envelope names no model (no modelUsage) — models_ran left unchanged`);
    else await recordRanModel(opt.record, role, ran);
  }
  console.log(JSON.stringify(reply));
}

// ───────────────────────── dispatch ─────────────────────────
async function main() {
  parseArgs();
  const run = { open: cmdOpen, append: cmdAppend, wait: cmdWait, sync: cmdSync, judge: cmdJudge, render: cmdRender, status: cmdStatus, listModels: cmdListModels, extractReply: cmdExtractReply, emitSchema: cmdEmitSchema, checkSchema: cmdCheckSchema }[opt.mode];
  await run();
}

// Entrypoint guard: run the CLI ONLY when this file is the process entrypoint, so `import`ing it
// (f2/f3 pulling in mintGroupId) runs no arg parsing and no die().
// SYMLINK-PROOF: the two sides can disagree on spelling. By default Node resolves the ESM main
// module to its REAL path while argv[1] keeps the symlinked spelling (the ~/.claude/skills farm);
// under --preserve-symlinks-main it is the other way round. Comparing REAL paths settles both, so
// the guard cannot silently no-op (exit 0, no output) the way it did before rd0/#34.
// The raw compare runs first purely as a fast path: a direct invocation needs no filesystem work.
let isEntrypoint = false;
if (process.argv[1]) {
  isEntrypoint = import.meta.url === pathToFileURL(process.argv[1]).href;
  if (!isEntrypoint) {
    try {
      isEntrypoint = fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
    } catch { /* argv[1] unresolvable — we were imported, stay quiet */ }
  }
}
if (isEntrypoint) {
  await main();
}
