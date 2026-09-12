#!/usr/bin/env node
// safe-table.mjs — render the status table v2 from the beat tier + git + .safe/ state. Pure
// read: zero safe writes, no write-lock, safe from any session (the Threadmill runs it every wakeup;
// /threadmill-report runs it one-shot).
// Portable: macOS + Linux + Windows (pure Node — no jq, no du,
// no bash; spawnSync git only).
//
//   Usage:  node safe-table.mjs [--dead] [--json] [--root <dir>]
//
//   --dead   only RED candidates, with the three-clock evidence (beat age, last-commit age,
//            heartbeat age) — the input to the takeover protocol, never a verdict by itself.
//            Over a record this checkout does NOT own (an INHERITED verdict — see OWNERSHIP below)
//            it names no candidate at all and exits 10: a foreign run's members are neither
//            alive nor dead HERE, so neither answer may reach the takeover protocol.
//   --json   machine-readable rows (same data the table renders, plus each agent's newest real
//            context-fill point as `metrics` — null when unknown; see newestMetrics).
//   --root   the directory the record sits IN — tier 1 of decision 1601's ladder, for a caller that
//            positioned this process DELIBERATELY (the panel spawns one table per run with
//            cwd = that run's worktree) and must not be redirected by an unrelated SAFE_WORKTREE in
//            its own environment. Without it the ladder below decides.
//
// Columns: dot | id | task | pr/ms | status | help | eta ms/step | beat | commit | wt | diff |
// exit | attn | blocked_on — plus a step line per agent from its beat tail.
// Alive-dot is a DISPLAY band only (the R0–R10 decision tree in references/peasant-comms.md is the
// verdict source): RED = all three clocks stale past T_liveness; YELLOW = beat age past
// 2×status_cadence or ETA overshoot; GREEN = else; blocked-but-alive renders GREEN + [!]. IDLE (I) is
// the band before any of that applies: a member that was never dispatched — see `everRan` below.
//
// Thresholds come from field.yml multi_agent (status_cadence, timeouts.T_liveness,
// timeouts.T_threadmill_dead) when present;
// defaults 60s / 10m / 15m.
// Env: SAFE_BEATS_DIR (preferred) / LEDGER_BEATS_DIR (fallback), then the run record's own
// `local_beats_dir`, then /tmp/claude/safe/<repo>/ read-both with /tmp/claude/ledger/<repo>/
// (CLAUDE_TMP_ROOT overrides /tmp/claude). <repo> is the SHARED repo's name, so every worktree of a
// run resolves the same dir.
// The RECORD's location follows decision 1601's ladder, not the cwd alone: --root, then
// SAFE_WORKTREE / LEDGER_WORKTREE / HUB_WORKTREE, then `field.yml safe.dir`, then the probe below.
// Tolerates a missing run.json, missing beats, even a missing .safe/ — renders what exists.
//
// OWNERSHIP (decision 1001; backlog 20260911-0715). Before it presents the record it resolved as THE
// run, the table asks the ONE classifier (bin/lib/ownership.mjs) whether that record belongs to the
// checkout it sits in. An INHERITED answer is printed FIRST — verdict, the classifier's reason and
// its cd_hint, verbatim — above the header and the rows, which still render (decision 1402-A: mark
// the ghost, never hide it). `--dead` then exits 10 (the code `safe-ownership.mjs --exit-code`
// gives the same verdict); `--json` carries the answer as `ownership` and exits 0 as always.
// Owned and unclassified records print exactly what they printed before.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { resolveBeatsDir } from "./lib/beats-dir.mjs";
import { classify } from "./lib/ownership.mjs";
import {
  resolveRecordLocation, readDeclaration, probeRecordDirs, WORKTREE_ENV_KEYS, MIGRATE_HINT,
} from "./lib/record-location.mjs";

const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
function readJSON(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } }

const a = process.argv.slice(2);
const opt = { dead: a.includes("--dead"), json: a.includes("--json"), root: null };
{
  // Unknown args stay IGNORED, as they always were — this bin is invoked by three skills and a
  // server, and turning a stray flag into an exit code is not this milestone's change.
  const i = a.indexOf("--root");
  if (i >= 0) {
    const v = a[i + 1];
    if (!v || v.startsWith("--")) { console.error("safe-table: --root needs a directory"); process.exit(2); }
    opt.root = path.resolve(v);
  }
}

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
// The checkout `dir` sits in: its toplevel, and the SHARED repo — stable from the main clone and from
// every linked worktree (same derivation safe-write.mjs uses — see its S63 regression).
// --path-format=absolute normalizes the main-clone case, which can otherwise return a relative
// `.git`; an old git rejecting the flag falls back. Outside any checkout both fall back to `dir`.
function repoAt(dir) {
  const topRes = git(["rev-parse", "--show-toplevel"], dir);
  const t = topRes.code === 0 ? topRes.out : dir;
  const commonRes = git(["rev-parse", "--path-format=absolute", "--git-common-dir"], dir);
  const mainClone = (commonRes.code === 0 && commonRes.out) ? path.dirname(path.resolve(dir, commonRes.out)) : t;
  return { inRepo: topRes.code === 0, top: t, mainCloneDir: mainClone };
}
const { top, mainCloneDir } = repoAt(process.cwd());
const repoName = path.basename(mainCloneDir);
const realpath = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };

// Is there a record here at all, and which one does read-both prefer? `probeRecordDirs` reports the
// present dirs in exactly the order this function used to hardcode (.safe → .ledger → .agents-hub),
// so the pick is byte-for-byte today's — it is now the LIB's one derivation rather than a seventh
// copy of it. Used for the Peasant-demotion test below and as the reporter's last-resort fallback.
function recordAt(root) {
  const present = probeRecordDirs(root).present;
  if (!present.length) return null;
  return { root, dir: path.join(root, present[0]), name: present[0], tier: "probe" };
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
// ── THE DECLARED LOCATION: tiers 1-3 of decision 1601's ladder ─────────────────────────────────
// THE DEFECT THIS CLOSES (.safe/backlog/20260909-2100). Everything above is derived from
// `git rev-parse --show-toplevel` against the CALLER'S CWD, and this file honoured neither
// SAFE_WORKTREE nor a `field.yml safe.dir` declaration — while `safe-write.mjs` and
// `bootstrap-agents.mjs`, the two bins that WRITE the same record, honour both. So the toolchain
// disagreed with itself about where the record is, and the reporter was the half that guessed.
//
// The failure was silent and plausible: the orchestrator of the open-pr-repair run pointed this bin
// at the main clone for its mandated monitor pass and got a complete, well-formed table of a
// 33-day-old COMPLETED run with every row red. That reads as "your fleet is dead", not "you are
// looking at the wrong record" — it was caught only because the run name in the header was wrong.
// This is the run's own monitoring instrument; it may not answer from whichever branch the caller
// happens to be standing on when something above it has NAMED the record.
//
//   1. --root        a caller that positioned this process deliberately (the panel)
//   2. env           SAFE_WORKTREE / LEDGER_WORKTREE / HUB_WORKTREE name the ROOT, and outright:
//                    no candidate scan at all, because an operator who exported it has answered
//                    the question this scan exists to guess at
//   3. declaration   `field.yml safe.dir` names the DIR inside whichever root wins
//   4. probe         today's candidate order, byte for byte, Peasant demotion included
//
// Read ONCE: `readDeclaration` spawns `field-config.mjs --get` (exit 3 = absent) and `resolveSafe()`
// consults several candidate roots, so the pre-read declaration is handed to every call below.
const callerCwd = process.cwd();
const declaration = readDeclaration({ cwd: callerCwd });
const envRoot = (() => {
  for (const k of WORKTREE_ENV_KEYS) {
    const v = process.env[k];
    if (typeof v === "string" && v.trim()) return { key: k, root: path.resolve(v.trim()) };
  }
  return null;
})();

// The dir inside one candidate root, decided by bin/lib/record-location.mjs at READ intent — the
// same resolver the write side asks, so both halves of the toolchain agree. LOUDNESS IS THE
// CALLER'S HALF of the intent contract (safe-protocol.md): the lib returns `warnings` as DATA and
// never writes to a stream, so this bin prints them with its own prefix. A legacy `.ledger/` still
// resolves — that capability is deliberate — but it can no longer resolve in silence.
function pickRecord(root) {
  const r = resolveRecordLocation({
    intent: "read",
    root,
    cwd: callerCwd,
    cli: opt.root ? { root: opt.root } : {},
    declaration,
  });
  if (r.ok) {
    for (const w of r.warnings) console.error(`safe-table: ${w.message}`);
    return { root: r.root, dir: r.path, name: r.dir, tier: r.tier };
  }
  if (r.error.code === "absent") return null;                  // nothing here — try the next candidate
  // The one state a `read` intent refuses: a half-migrated root with nothing selecting between the
  // two records. A REPORTER must not go blank on it — that is exactly the capability the confer
  // refused to remove when it superseded audit §7.3's blanket gate — so it names the conflict and
  // renders the read-both preference anyway. Silence is the defect here, never the read.
  console.error(`safe-table: ${r.error.message}`);
  const fallback = recordAt(root);
  if (fallback)
    console.error(`safe-table: reading ${fallback.name}/ at ${root} anyway — this is a read-only reporter.\n`
      + `  declare which one is live (field.yml safe.dir), or migrate: ${MIGRATE_HINT}`);
  return fallback;
}

function resolveSafe() {
  // Root candidates, read-both: normally the repo top (committed-on-default record) first, then the
  // coordination worktree under <repo>-worktrees/ — `_safe` first (the local-`safe`-branch model,
  // where the raw record lives off the default branch), then the legacy `_ledger` / `_hub`, then the
  // main clone. Without `_safe` here a run on f1's write path renders as "no agents".
  const wtRoot = path.join(path.dirname(mainCloneDir), `${repoName}-worktrees`);
  const coordination = ["_safe", "_ledger", "_hub"].map((n) => path.join(wtRoot, n));
  // A NAMED root skips the scan entirely (tiers 1-2). The Peasant demotion is a tie-breaker BETWEEN
  // candidates, so it is only computed — and only reported — when there are candidates to break.
  const named = opt.root ? { key: "--root", root: opt.root } : envRoot;
  const here = named ? null : recordAt(top);
  // …EXCEPT when `top` is itself a Peasant worktree of the run it is describing. Then its record is
  // the frozen fork-point copy and `top` goes LAST, so the live coordination record wins.
  const topIsPeasant = !!here && realpath(top) !== realpath(mainCloneDir) && recordOwnsRootAsPeasant(here, top);
  const order = named ? [named.root]
    : topIsPeasant ? [...coordination, mainCloneDir, top]
    : [top, ...coordination, mainCloneDir];
  for (const root of order) {
    const rec = pickRecord(root);
    if (!rec) continue;
    // The legacy announcement is the LIB's `legacy-record` warning now, printed by pickRecord: it
    // names the dir AND the root AND carries the verbatim migrate hint, and it fires for `.ledger/`
    // too — where this bin used to say nothing at all.
    if (topIsPeasant && realpath(rec.root) !== realpath(top))
      console.error(`safe-table: invoked from the Peasant worktree ${top} — reading the run's live record at ${rec.dir} `
        + `(that worktree's own .safe/ is frozen at its fork point and would render live agents as dead)`);
    // THE LINE THAT WOULD HAVE CAUGHT THE INCIDENT: when something NAMED the record, say so, and say
    // what the cwd would have answered instead. A table of the wrong run is then one line away from
    // being recognised as one.
    if (named) {
      const wouldHave = recordAt(top);
      if (wouldHave && realpath(wouldHave.root) !== realpath(rec.root))
        console.error(`safe-table: ${named.key} names ${rec.dir} — reporting THAT record, not the ${wouldHave.name}/ `
          + `in this checkout (${wouldHave.dir})`);
    }
    return rec;
  }
  if (named)
    console.error(`safe-table: ${named.key} names ${named.root} as the record root, but no record directory `
      + `(.safe, .ledger, .agents-hub) is there — nothing to report on`);
  return null;
}
const led = resolveSafe();
const run = led ? readJSON(path.join(led.dir, "run.json")) : null;

// ---- WHO OWNS THIS RECORD — asked before anything below presents it as the run ----
// Every line after this block presents `led` as THE run, and until this block nothing asked whether
// it is (backlog 20260911-0715). Measured, not imagined: from the main checkout on `main`, which
// carries a finished run's merged `.safe/`, this table printed that run's seven members green, at
// exit 0, with no marker — while the classifier one import away answered `inherited` /
// `branch-mismatch`. Not an error anyone investigates: a confident wrong answer, from the reader the
// orchestrator's decision tree and every resume consult FIRST.
//
// ASKED, NEVER RE-DERIVED (decision 1001): `classify()` is the implementation bootstrap, the write
// guard, /threadmill-resume and the panel already act on. The checkout under classification is the
// one the record SITS IN (`led.root`), not the caller's cwd — a record named from elsewhere (--root,
// SAFE_WORKTREE) belongs, or does not, to its own checkout, and the cwd has no say in that; the same
// rule the RECORD's-repo block below applies to every other per-run fact. The answer is shown, never
// acted on here beyond refusing `--dead`: the panel badges and demotes an inherited run (1402-A), and
// this reader's equivalent is to say so first and keep the rows visible.
//
// The shape is decision 1001's CLI shape (what `safe-ownership.mjs --json` prints) plus `checkout`,
// the directory that was classified — so a reader of --json can tell which question was answered.
const ownership = (() => {
  if (!led) return null;
  const v = classify({ safeRoot: led.dir, cwd: led.root });
  return { verdict: v.verdict, reason: v.reason, matched_predicate: v.matched_predicate,
    base_branch: v.base_branch, current_branch: v.current_branch, cd_hint: v.cd_hint, checkout: v.worktree };
})();
const inherited = !!ownership && ownership.verdict === "inherited";
const verdictLines = inherited ? [
  `INHERITED (${ownership.matched_predicate}) — this record is NOT this checkout's run: the rows below belong to a foreign run, shown so the ghost stays visible, never to be acted on`,
  `  ${ownership.reason}`,
  `  → ${ownership.cd_hint}`,
] : [];

// ---- the RECORD's repo: where every per-run fact below is read from ----
// Everything ABOVE had to start from the caller's cwd — that is how a record gets found at all.
// Everything BELOW is a fact about the run the record describes, and the cwd has no say in it. Two of
// those facts used to keep asking the cwd anyway (cs2, run clear-the-shelf): the COMMIT clock ran
// `git for-each-ref` in the caller's checkout, and the derived beats dir was keyed on the caller's
// repo name. So a record NAMED from outside the repo (`SAFE_WORKTREE=<_safe>`, a /threadmill-report
// from any session) rendered every commit column "—", derived a beats dir named after the cwd, and
// painted working agents RED — the same false-dead verdict the Peasant-worktree fix above closed, one
// level further out; from an unrelated repo it read THAT repo's same-named branches. A record outside
// any checkout falls back to the caller's repo, which is all it ever had.
const recordRepo = (() => {
  if (!led || realpath(led.root) === realpath(top)) return { top, mainCloneDir };
  const r = repoAt(led.root);
  return r.inRepo ? r : { top, mainCloneDir };
})();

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
// The RECORD's repo paths are passed in because this file resolved them already — the lib would
// otherwise re-spawn git (in the caller's cwd, which is the wrong repo whenever the record was named
// from elsewhere). The derived tail is byte-identical: <root>/safe/<repo> keyed on the SHARED repo,
// read-both with <root>/ledger/<repo>.
const beats = resolveBeatsDir({
  top: recordRepo.top,
  mainCloneDir: recordRepo.mainCloneDir,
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
// The agent's newest REAL context-fill point (ticket 20260808-0400). The panel's 75%/95% baton and
// banner read fill off the ROW first (dashboard.js metricsOf → contextFillOf), and these rows carried
// no `metrics` at all — so that read was null for every agent and the feature drew nothing from the
// day it shipped. The source is the series panel-metrics appends on every report,
// <beats_dir>/<id>.metrics.jsonl, walked NEWEST-first; when it holds no real point (or is absent — the
// beat tier does not travel between machines) the committed beacon.metrics answers. A point is UNKNOWN
// under decision 1404 when its context_fill is absent or non-finite, or when it is an ESTIMATED zero —
// the auto-report's "no signal" placeholder, never a confident 0%. That is exactly the dashboard's
// fillIsUnknown, so the row agrees with what its series fallback would compute; an estimated NON-zero
// is a harness figure and is carried with its flag. The `estimated` flag is honoured only when present
// (series lines from before it was carried end to end have none, and read as not estimated).
const fillIsUnknown = (m) => !m || typeof m !== "object" || typeof m.context_fill !== "number"
  || !Number.isFinite(m.context_fill) || (m.context_fill === 0 && m.estimated === true);
function newestMetrics(id, beacon) {
  let lines = [];
  try { lines = fs.readFileSync(path.join(beats, `${id}.metrics.jsonl`), "utf8").split("\n"); } catch { /* no series */ }
  for (let i = lines.length - 1; i >= 0; i--) {
    let p;
    try { p = JSON.parse(lines[i]); } catch { continue; }           // blank, torn or corrupt: skipped, never fatal
    if (!fillIsUnknown(p)) return { ...p, source: "series" };
  }
  const b = beacon && beacon.metrics;
  return fillIsUnknown(b) ? null : { ...b, source: "beacon" };
}
function commitAgeMs(branch) {
  if (!branch) return null;
  const r = git(["for-each-ref", "--format=%(committerdate:unix)", `refs/heads/${branch}`, `refs/remotes/*/${branch}`], recordRepo.top);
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
  // A member that was never DISPATCHED cannot be dead (thread 2026-09-11-0148; observed live on run
  // clear-the-shelf, where wave-2 cs8 sat at the seed `status: idle` and this band painted it R). RED
  // is the presumed-dead band and peasant-comms.md R4 reaches it only for a LAUNCHED member whose beat
  // AND commit are both stale — but a never-dispatched member has none of the three clocks BY
  // CONSTRUCTION, so "all three stale" was vacuously true of it and the table reported a death on a
  // member that never ran. It needs launch EVIDENCE, in falling order of authority: a timestamp in
  // run.json's `waves.launched` (the dispatch record itself — read only from the canonical object
  // shape, since this reporter vouches for no other), any clock at all, or a beacon that moved past
  // the seed `booting` phase. With none of those and the seed status, the row gets its own band: not
  // dead, and not live either — threadmill-panel's runStaleSummary counts GREEN and RED only, so an
  // undispatched member never makes a run look alive, and dashboard.js renders an unknown band as its
  // idle class. No consumer needed a change for the table to stop lying.
  const launchedMap = run && run.waves && typeof run.waves.launched === "object"
    && !Array.isArray(run.waves.launched) ? run.waves.launched : null;
  const everRan = (launchedMap && launchedMap[ag.id] != null)
    || beatAge != null || hbAge != null || cAge != null
    || !!(ag.beacon && ag.beacon.phase && ag.beacon.phase !== "booting");
  // Alive-dot (display band; the R-tree owns verdicts)
  let dot = "GREEN";
  if (!done && !everRan && ag.status === "idle") dot = "IDLE";
  else if (!done && stale(beatAge) && stale(hbAge) && stale(cAge)) dot = "RED";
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
    metrics: opt.json ? newestMetrics(ag.id, ag.beacon) : null,   // only --json carries it; the table never prints it
  });
}

// ---- header ----
// `safe @ <sha>` is the last commit that touched the record, which is NOT the checkout's tip whenever
// something else landed on top (a handoff-only commit) — and unlabelled, a reader took it for the tip
// (ticket 20260911-1100). So the cell says which sha it is, and names the tip when the two differ.
const shaCell = (() => {
  if (!led) return "?";
  const rec = git(["log", "-1", "--format=%h", "--", led.name], led.root).out;
  const tip = git(["log", "-1", "--format=%h"], led.root).out;
  if (rec) return rec === tip ? `${rec} (last record commit = tip)` : `${rec} (last record commit; tip ${tip})`;
  return tip ? `${tip} (tip; no commit touches ${led.name})` : "?";
})();
// run.json.waves — canonical shape `{ current, total, members, launched }` (safe-protocol.md → run.json).
// Three other shapes have shipped in real records (`{ w1: [...] }`, an array of arrays beside a 0-based
// `current_wave`, and none at all), and interpolating the fields raw printed `wave undefined/undefined`,
// which no reader can tell from a broken renderer (ticket 20260911-1100). Every state gets a word, and
// nothing is guessed: a `w<n>` key or a 0-based index is not a wave number this reporter can vouch for.
function waveCell(w) {
  if (w == null) return "— (none recorded)";
  const n = (v) => Number.isInteger(v) && v >= 0;
  if (typeof w !== "object" || Array.isArray(w) || (!n(w.current) && !n(w.total)))
    return "? (non-canonical run.json waves — want {current, total})";
  return `${n(w.current) ? w.current : "?"}/${n(w.total) ? w.total : "?"}`;
}
// ONE orchestrator key. A pre-rebrand record — no canonical block, but an orchestrator-SHAPED block
// under some other key — is NOT read through that key; but this is the read-only reporter, so it
// says so in the header instead of printing a bare "?" that reads like a missing pass. Diagnose,
// never silently interpret. Matched by SHAPE, because the toolchain no longer knows the old name
// (tz3) and does not need to in order to say that the block sits under the wrong key.
const orch = run ? (run.threadmill ?? null) : null;
const strayOrchKey = run && !orch
  ? Object.keys(run).find((k) =>
      run[k] && typeof run[k] === "object" && !Array.isArray(run[k]) && typeof run[k].session_label === "string")
  : null;
const passCell = orch && orch.last_monitor_pass ? orch.last_monitor_pass
  : strayOrchKey ? `? (pre-rebrand run.json — its orchestrator block sits under '${strayOrchKey}:'; rename that key to 'threadmill:')`
  : "?";
// The header keeps the shape `/threadmill-report` documents (`… · safe @ <sha>`) and ADDS the record
// it read. A well-formed table of the wrong run is the failure this bin shipped; the run_id alone
// caught it only because someone happened to know the run's name, and the PATH is the thing that
// says which record answered.
const recordCell = led ? `${led.dir} (${led.tier})` : "none";
const header = run
  ? `run ${run.run_id || "?"} · wave ${waveCell(run.waves)} · mode ${run.launch_mode || "?"} · pass ${passCell} · safe @ ${shaCell} · record ${recordCell}`
  : `run ? · no run.json${led ? " (reconstruct: /threadmill-resume)" : " (no .safe/ found)"} · safe @ ${shaCell} · record ${recordCell}`;

// ---- output ----
if (opt.json) {
  // `record` is ADDITIVE (nothing keys off it yet) and it closes the second half of backlog
  // 20260910-0100's table: the human render names the record incidentally, the JSON carried no
  // record field AT ALL — so a machine consumer (the panel's run-detail seam) could not tell which
  // record produced these rows, nor that it was a legacy one. `tier` says WHO decided.
  console.log(JSON.stringify({
    generated: nowISO(), header, thresholds, beats_dir: beats,
    record: led ? { path: led.dir, dir: led.name, root: led.root, tier: led.tier } : null,
    // ADDITIVE like `record`: the classifier's answer about THAT record (null when there is none).
    // Exit 0 whatever it says — the panel's run-detail seam reads a non-zero as "bin failed" and would
    // degrade the run instead of being told who owns it.
    ownership,
    rows,
  }, null, 2));
  process.exit(0);
}

for (const l of verdictLines) console.log(l);
console.log(header);

if (opt.dead) {
  // A FOREIGN RUN HAS NO DEATH CANDIDATES HERE. --dead is the takeover protocol's input, and over an
  // inherited record both answers the old code gave are wrong: a DEAD-candidate list hands a finished
  // run's members to /threadmill-resume, and "nothing looks dead" vouches for them as alive.
  if (inherited) {
    console.log("--dead: no death candidates from a record this checkout does not own — ask again from the run's own checkout (→ above)");
    process.exit(10);
  }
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
  ["dot", (r) => ({ GREEN: "G", YELLOW: "Y", RED: "R", IDLE: "I" }[r.dot] ?? "?")],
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
console.log(`legend: G live · Y slow (beat > 2×status_cadence ${fmtAge(2 * thresholds.status_cadence)} or ETA overshoot) · R dead-candidate (beat+commit+heartbeat all > T_liveness ${fmtAge(thresholds.T_liveness)}) · I not launched yet (no dispatch record, no clock, no beacon past booting — never ran, so never dead) — display band only, verdicts via the decision tree (references/peasant-comms.md); blocked-but-alive = G + [!] · reach: mode ${run && run.launch_mode ? run.launch_mode : "?"} (run.json) · beats: ${beats}`);
