#!/usr/bin/env node
// confer.mjs — the beat-tier helper for a cross-model design discussion ("confer"). Two or more
// AI CLIs (Claude + a foreign model: codex first, gemini/copilot later) exchange turns in a
// threaded conversation until they reach CONSENSUS on the best solution, with a deterministic
// productivity judge that detects looping and forces "summarize and decide".
//
// Portable: macOS + Linux + Windows (pure Node — no jq, no bash). **NEVER touches git.** The rapid
// back-and-forth lives entirely in the off-git beat tier (under local_beats_dir/confer/); only the
// distilled OUTCOME is folded to the durable git tier, once, by `ledger-write.mjs --stage`
// (rendered by `--render-record` here). This is the iron two-tier rule (references/ledger-protocol.md):
// minute-grade chatter = beat tier; durable, transferable state = git tier.
//
//   Files (all under <local_beats_dir>/confer/):
//     <confer-id>.md      human-readable transcript (append-only) — what a foreign CLI reads + appends
//     <confer-id>.jsonl   machine turn-log (append-only) — the signal lane the watcher greps
//     <confer-id>.lock    atomic-mkdir turn-token guard (a LOCAL file lock, never a git lock)
//
//   Modes:
//     --open <id> --subject <p> [--subject <p>…] --participants a,b[,c] [--models a=…,b=…]
//                 --mode auto|manual --repo-root <abs> [--moderator <role>]
//         create the .md + .jsonl headers; turn_token starts at the opener (first participant).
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
//         `ledger-write.mjs --stage --edit-cmd` redirects into .ledger/confer/<id>.md).
//     --status <id> [--json]
//         one-line state (turns, status, whose turn, unresolved count) for a human / the table.
//
//   Env: LEDGER_BEATS_DIR (default /tmp/claude/ledger/<repo-basename>/), AGENT_ID (fallback for
//   --as), CONFER_LOOP_WINDOW (default 6), CONFER_LOOP_SIMILARITY (default 0.8),
//   CONFER_LOOP_GRACE (default 2), CONFER_WAIT_TIMEOUT (s, default 1800),
//   CONFER_FOREIGN_SILENT (s, default 600), CONFER_POLL (s, default 3).
//
//   Exit codes: 0 ok / your-turn / verdict-printed; 2 usage; 3 not-found; 4 wait-timeout;
//   5 foreign-silent.

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const die = (m, code = 2) => { console.error("confer: " + m); process.exit(code); };
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function beatsDir() {
  if (process.env.LEDGER_BEATS_DIR) return process.env.LEDGER_BEATS_DIR;
  const top = spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
  const repo = path.basename(((top.stdout || "").trim()) || process.cwd());
  const root = process.platform === "win32" ? path.join(os.tmpdir(), "claude") : "/tmp/claude";
  return path.join(root, "ledger", repo);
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

// ---- per-confer local lock: the same atomic-mkdir discipline ledger-write.mjs uses, but LOCAL ----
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
  const fm = {};
  for (const line of m[1].split("\n")) {
    const mm = line.match(/^([a-z_]+):\s*(.*)$/i);
    if (!mm) continue;
    fm[mm[1]] = mm[2];
  }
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

// ---- args ----
const a = process.argv.slice(2);
const opt = { subject: [] };
for (let i = 0; i < a.length; i++) {
  const k = a[i];
  if (k === "--open") { opt.mode = "open"; opt.id = a[++i]; }
  else if (k === "--append") { opt.mode = "append"; opt.id = a[++i]; }
  else if (k === "--wait") { opt.mode = "wait"; opt.id = a[++i]; }
  else if (k === "--sync") { opt.mode = "sync"; opt.id = a[++i]; }
  else if (k === "--judge") { opt.mode = "judge"; opt.id = a[++i]; }
  else if (k === "--render-record") { opt.mode = "render"; opt.id = a[++i]; }
  else if (k === "--status") { opt.mode = "status"; opt.id = a[++i]; }
  else if (k === "--subject") opt.subject.push(a[++i]);
  else if (k === "--participants") opt.participants = splitList(a[++i]);
  else if (k === "--models") opt.models = a[++i];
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
if (!opt.mode) die("no mode (--open/--append/--wait/--sync/--judge/--render-record/--status)");
if (!opt.id) die(`${opt.mode} needs a <confer-id>`);

const LOOP_WINDOW = Number(process.env.CONFER_LOOP_WINDOW || 6);
const LOOP_SIMILARITY = Number(process.env.CONFER_LOOP_SIMILARITY || 0.8);
const LOOP_GRACE = Number(process.env.CONFER_LOOP_GRACE || 2);

// ───────────────────────── open ─────────────────────────
async function cmdOpen() {
  if (!opt.subject.length) die("--open needs at least one --subject");
  if (!opt.participants || opt.participants.length < 2) die("--open needs --participants with ≥2 roles");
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

    // round-robin successor (Manual single-step uses --next override; default = next live participant)
    const passed = new Set(); // pass-skip is per-round; for v1 (2-party) the set stays empty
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
    fs.appendFileSync(doc.file, block);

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
  const timeoutS = opt.timeout ?? Number(process.env.CONFER_WAIT_TIMEOUT || 1800);
  const silentS = Number(process.env.CONFER_FOREIGN_SILENT || 600);
  const pollMs = (opt.poll ?? Number(process.env.CONFER_POLL || 3)) * 1000;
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
    const known = new Set(readTurns(opt.id).map((t) => t.hash));
    const blocks = [...doc.body.matchAll(/<!-- END-TURN turn=(\d+) from=(\S+) next=(\S+) token=(\S+) hash=(\S+) -->/g)];
    // pull the per-turn signal lines (convergence/resolved/unresolved) from the heading block above each marker
    const headings = [...doc.body.matchAll(/## (\S+) @ (\S+) · turn (\d+)\n([\s\S]*?)<!-- END-TURN/g)];
    let added = 0, token = fmGet(doc.fmBlock, "turn_token");
    for (const b of blocks) {
      const [, turn, from, next, , hash] = b;
      if (known.has(hash)) continue;
      const h = headings.find((x) => x[3] === turn);
      const meta = h ? h[4] : "";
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
  const turns = readTurns(id);
  if (turns.length < 2) return { verdict: "CONTINUE", reason: "too few turns" };

  // CONSENSUS: the latest turn from each of ≥2 distinct sides has resolved:true AND union(unresolved) empty
  const latestBySide = new Map();
  for (const t of turns) latestBySide.set(t.from, t); // last wins (turns are in order)
  const sides = [...latestBySide.values()];
  const allResolved = sides.length >= 2 && sides.every((t) => t.resolved === true || t.pass === true);
  const union = new Set(); for (const t of sides) for (const u of (t.unresolved || [])) union.add(u);
  if (allResolved && union.size === 0) return { verdict: "CONSENSUS", reason: "all sides resolved, no open items" };

  // LOOP heuristic — all three must hold over the last LOOP_WINDOW turns
  const win = turns.slice(-LOOP_WINDOW);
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
      // already nudged + LOOP_GRACE more looping turns, or two `diverging` in a row → escalate
      const attns = turns.map((t) => t.attention).filter(Boolean);
      const nudgedAt = turns.findIndex((t) => t.attention === "LOOPING");
      const sinceNudge = nudgedAt >= 0 ? turns.length - 1 - nudgedAt : -1;
      const tail2 = turns.slice(-2);
      const twoDiverging = tail2.length === 2 && tail2.every((t) => t.convergence === "diverging");
      if ((nudgedAt >= 0 && sinceNudge >= LOOP_GRACE) || twoDiverging || attns.includes("NEED-USER"))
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
    if (!turns.length || turns[turns.length - 1].attention !== att)
      appendTurnLine(opt.id, { ts: nowISO(), confer_id: opt.id, turn: turns.length, from: "judge", next: null, attention: att, verdict: v.verdict });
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
  const subj = parseInlineList(fmGet(doc.fmBlock, "participants")); // reuse helper for participants below
  const subjects = [...doc.fmBlock.matchAll(/^\s+-\s+(.+)$/gm)].map((m) => m[1].replace(/^"|"$/g, ""));
  const participants = parseInlineList(fmGet(doc.fmBlock, "participants"));
  const status = fmGet(doc.fmBlock, "status") || "open";
  const unionUnresolved = new Set();
  const latestBySide = new Map();
  for (const t of turns) { latestBySide.set(t.from, t); }
  for (const t of latestBySide.values()) for (const u of (t.unresolved || [])) unionUnresolved.add(u);
  const realTurns = turns.filter((t) => t.from !== "judge").length;

  const out = [
    "---",
    `confer_id: ${opt.id}`,
    `subject: ${fmtInlineList(subjects)}`,
    `participants: ${fmtInlineList(participants)}`,
    `models: ${fmGet(doc.fmBlock, "models") || "{}"}`,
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
  const realTurns = turns.filter((t) => t.from !== "judge").length;
  const last = turns[turns.length - 1];
  const open = new Set(); for (const t of turns) for (const u of (t.unresolved || [])) open.add(u);
  // recompute live open set from latest-per-side
  const latestBySide = new Map(); for (const t of turns) if (t.from !== "judge") latestBySide.set(t.from, t);
  const liveOpen = new Set(); for (const t of latestBySide.values()) for (const u of (t.unresolved || [])) liveOpen.add(u);
  const info = {
    confer_id: opt.id,
    status: fmGet(doc.fmBlock, "status"),
    turn_token: fmGet(doc.fmBlock, "turn_token"),
    turns: realTurns,
    unresolved: liveOpen.size,
    last_convergence: last ? last.convergence : null,
    last_attention: last ? last.attention : null,
  };
  if (opt.json) { console.log(JSON.stringify(info)); return; }
  console.log(`confer ${opt.id} · status ${info.status} · ${realTurns} turns · token ${info.turn_token} · ${liveOpen.size} unresolved · last ${info.last_convergence || "—"}`);
}

// ───────────────────────── dispatch ─────────────────────────
const run = { open: cmdOpen, append: cmdAppend, wait: cmdWait, sync: cmdSync, judge: cmdJudge, render: cmdRender, status: cmdStatus }[opt.mode];
await run();
