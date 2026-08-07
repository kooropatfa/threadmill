#!/usr/bin/env node
// safe-ownership.mjs — THE normative implementation of the LOCKED ownership classifier: does the
// safe record sitting in this checkout BELONG to this checkout (OWNED), or was it carried here by a
// fork/branch that moved on (INHERITED)?
//
// Decision 1001 ("shared-bin") makes this file the single source for a correctness-critical
// predicate with three consumers, each acting on the SAME verdict:
//   - bootstrap-agents.mjs  — archives an INHERITED record, then seeds fresh   (the only writer)
//   - threadmill-panel.mjs  — filters/marks inherited rows at the render layer (read-only)
//   - safe-write.mjs (rb4)  — refuses a write from a non-OWNED checkout, printing `cd_hint` verbatim
// Resume (area A) reports the verdict and prints the same `cd_hint`. Nobody re-derives these rules.
//
//   Usage:  node safe-ownership.mjs [--safe-root <dir>] [--cwd <dir>] [--json] [--exit-code]
//
//   --safe-root  the record directory ITSELF (…/.safe, …/.ledger). Default: resolved from the
//                checkout under classification, preferring .safe, then .ledger, then .agents-hub.
//   --cwd        the checkout under classification ("W"). Default: process.cwd() when --safe-root
//                was given explicitly (the caller positioned us on purpose — e.g. the panel spawns
//                us with cwd = the run's feature worktree); otherwise SAFE_WORKTREE/LEDGER_WORKTREE/
//                HUB_WORKTREE, then process.cwd(). --cwd always wins.
//   --json       emit the decision-1001 CLI shape (below). Without it, one human-readable line.
//   --exit-code  OPT-IN: encode the verdict in the exit status (0 owned / 10 inherited /
//                12 unclassified) for shell consumers.
//
// CLI shape (decision 1001): {verdict, reason, matched_predicate, base_branch, current_branch, cd_hint}
//   verdict           "owned" | "inherited" | "unclassified"
//   matched_predicate which rule fired: "coordination-record" | "base-branch" | "agent-branch" |
//                     "agent-worktree" | "agent-session" | "unreadable-run-json" | "branch-mismatch" |
//                     "no-run-json" | null
//   cd_hint           the operator's next command, verbatim-printable. null iff verdict is "owned".
//
// EXIT STATUS: 0 for EVERY successful classification — inherited is an ANSWER, not an error. The
// panel's runBin() treats a non-zero status as "bin failed" and silently falls back to its local
// mirror, so encoding the verdict in the exit code by default would quietly disable the seam.
// Non-zero (1) means the classifier could not run at all (bad usage, unresolvable record).
//
// ================================================================================================
// THE RULES (decision 1001, LOCKED by confer a600899; edge rulings are 1001's own additions).
// Given a record R rooted at <SAFE> inside checkout W, evaluated STRICTLY in this order:
//
//   0. No run.json in R                    ⇒ UNCLASSIFIED. A fresh/idle record — never a ghost.
//                                            Bootstrap seeds into it; the panel shows no run.
//   1. run.json unreadable, or no
//      base_branch                         ⇒ INHERITED ("unreadable-run-json"). Bootstrap DIES for
//                                            manual resolution — we never archive what we cannot
//                                            read; the panel marks it INHERITED-unreadable.
//   2. R lives in a coordination worktree
//      (_safe / _ledger / _hub)            ⇒ OWNED ("coordination-record"). See below.
//   3. current_branch === base_branch      ⇒ OWNED ("base-branch"). Exact string equality;
//                                            detached HEAD makes this false and falls through.
//   4. some agents/*.json A with
//      A.branch === current_branch         ⇒ OWNED ("agent-branch")
//      or A.worktree non-null and
//      realpath(A.worktree) === realpath(W)⇒ OWNED ("agent-worktree")
//   5. W/.agent-session.md names an
//      agent-id that R has an agent file
//      for                                 ⇒ OWNED ("agent-session")
//   6. otherwise                           ⇒ INHERITED ("branch-mismatch") — the archivable ghost.
//
// RULE 2, the COORDINATION-RECORD EXEMPTION (raised by rg1, thread 2026-08-06-2344; adopted here
// as the normative rule): under the 0103-A record model the safe record no longer lives in the
// feature worktree — it lives in the shared coordination worktree `<project>-worktrees/_safe`,
// which is routinely detached or parked on an unrelated branch. Rules 3-5 would therefore call the
// LIVE run INHERITED, and bootstrap would ARCHIVE A RUNNING RUN. Verified on this very run: the
// main clone sat on fix/safe-gitignore-coherence, run.json.base_branch was repair/comprehensive,
// and `_safe` was detached — strict 1001 says INHERITED for a record that is unambiguously live.
// The §2 ghost class 1001 targets is an IN-REPO committed record whose branch moved on; a record
// inside a coordination worktree is canonical BY CONSTRUCTION (it was placed there by the run, not
// carried along by a fork), so it is exempt from the branch predicates. The exemption sits AFTER
// the unreadable check on purpose: "canonical by construction" is not a licence to trust bytes we
// cannot parse.
// ================================================================================================

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Coordination worktree basenames — the canonical record homes (rule 2). Kept in sync with
// threadmill-panel.mjs's COORD_WORKTREE_BASES.
export const COORD_WORKTREE_BASES = new Set(["_safe", "_ledger", "_hub"]);

const die = (m) => { console.error("safe-ownership: " + m); process.exit(1); };

function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}

function realpath(p) {
  if (!p) return null;
  try { return fs.realpathSync(p); } catch { return path.resolve(p); }
}

function readJSON(p) {
  try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; }
}

function readDir(p) {
  try { return fs.readdirSync(p); } catch { return []; }
}

// Read-both resolution, mirroring bootstrap-agents.mjs / safe-write.mjs: prefer .safe, then
// .ledger, then legacy .agents-hub. Both .safe and .ledger present = half-migrated → manual
// resolution (decision 1003 keeps the die; SAFE_WORKTREE is the escape hatch).
export function resolveSafeDir(rootAbs) {
  const has = (n) => fs.existsSync(path.join(rootAbs, n));
  if (has(".safe") && has(".ledger")) die("both .safe and .ledger exist (half-migrated) — resolve manually (or point --safe-root at the intended one)");
  if (has(".safe")) return ".safe";
  if (has(".ledger") && has(".agents-hub")) die("both .ledger and .agents-hub exist — resolve manually");
  if (has(".ledger")) return ".ledger";
  if (has(".agents-hub")) return ".agents-hub";
  return null;
}

// ---------------------------------------------------------------------------------------------
// Archive naming (decision 1001). Exported because bootstrap-agents.mjs — the ONLY archiver — must
// not carry a second copy of this spec. Pure string/stat logic, no environment dependence, so it
// crosses as an import while the VERDICT crosses as a spawn (see bootstrap-agents.mjs).
//   run.json  → run-<base*>-INHERITED.json
//   agents/   → agents-<base*>-INHERITED/
// <base*> = base_branch with every char outside [A-Za-z0-9._-] replaced by '-' (branch names
// contain '/'). On a double fork (a target already exists) BOTH names take the SAME
// -<YYYYMMDDTHHMMSSZ> suffix — inserted before the .json extension, never after it — so the
// archived run.json and its agents/ stay a correlated pair. A same-second triple fork adds -2, -3…
// ---------------------------------------------------------------------------------------------
export function sanitizeBaseBranch(baseBranch) {
  return String(baseBranch).replace(/[^A-Za-z0-9._-]/g, "-");
}

export function archiveTargets(safeRootAbs, baseBranch, now = new Date()) {
  const b = sanitizeBaseBranch(baseBranch);
  const mk = (suffix) => ({
    runJson: path.join(safeRootAbs, `run-${b}-INHERITED${suffix}.json`),
    agentsDir: path.join(safeRootAbs, `agents-${b}-INHERITED${suffix}`),
  });
  let t = mk("");
  if (!fs.existsSync(t.runJson) && !fs.existsSync(t.agentsDir)) return { ...t, suffix: "" };
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  let suffix = `-${stamp}`;
  t = mk(suffix);
  for (let n = 2; fs.existsSync(t.runJson) || fs.existsSync(t.agentsDir); n++) {
    suffix = `-${stamp}-${n}`;
    t = mk(suffix);
  }
  return { ...t, suffix };
}

// ---------------------------------------------------------------------------------------------
// The classifier.
// ---------------------------------------------------------------------------------------------
export function classify({ safeRoot, cwd } = {}) {
  const W = realpath(cwd || process.cwd());
  const safeRootAbs = realpath(safeRoot);

  const out = {
    verdict: null, reason: null, matched_predicate: null,
    base_branch: null, current_branch: null, cd_hint: null,
    // extras (ignored by the locked CLI shape, used by importing consumers)
    safe_root: safeRootAbs, worktree: W, archivable: false,
  };

  // current branch: detached HEAD prints "HEAD" → null, which makes rule 3 false (1001).
  const br = git(["rev-parse", "--abbrev-ref", "HEAD"], W);
  out.current_branch = br.code === 0 && br.out && br.out !== "HEAD" ? br.out : null;

  // Rule 0 — no run.json ⇒ UNCLASSIFIED (fresh/idle; never a ghost).
  const runJsonPath = path.join(safeRootAbs, "run.json");
  if (!fs.existsSync(runJsonPath)) {
    return { ...out, verdict: "unclassified", matched_predicate: "no-run-json",
      reason: "no run.json in the record (fresh/idle) — never a ghost" };
  }

  // Rule 1 — unreadable / missing base_branch ⇒ INHERITED-unreadable, NOT archivable.
  const rj = readJSON(runJsonPath);
  const baseBranch = rj && typeof rj.base_branch === "string" && rj.base_branch ? rj.base_branch : null;
  if (!baseBranch) {
    return { ...out, verdict: "inherited", matched_predicate: "unreadable-run-json", archivable: false,
      reason: `run.json at ${runJsonPath} is unreadable or has no base_branch — refusing to classify what cannot be read`,
      cd_hint: `# resolve manually: fix or remove ${runJsonPath} (never archived unread)` };
  }
  out.base_branch = baseBranch;

  // Rule 2 — coordination-record exemption (see the header block).
  const recordHome = path.basename(path.dirname(safeRootAbs));
  if (COORD_WORKTREE_BASES.has(recordHome)) {
    return { ...out, verdict: "owned", matched_predicate: "coordination-record",
      reason: `record lives in the '${recordHome}' coordination worktree — the canonical safe home (0103-A), not a carried ghost` };
  }

  // Rule 3 — exact equality with run.json.base_branch.
  if (out.current_branch && out.current_branch === baseBranch) {
    return { ...out, verdict: "owned", matched_predicate: "base-branch",
      reason: `checkout branch '${out.current_branch}' === run.json base_branch` };
  }

  // Rules 4 + 5 — one pass over agents/*.json.
  const agentsDir = path.join(safeRootAbs, "agents");
  let sessionId = null;
  try {
    const m = fs.readFileSync(path.join(W, ".agent-session.md"), "utf8").match(/^-?\s*agent-id:\s*(\S+)/m);
    if (m) sessionId = m[1];
  } catch { /* no session file */ }
  let sessionHasAgentFile = false;

  for (const f of readDir(agentsDir)) {
    if (!f.endsWith(".json")) continue;
    const ag = readJSON(path.join(agentsDir, f));
    if (!ag) continue;
    if (out.current_branch && typeof ag.branch === "string" && ag.branch === out.current_branch) {
      return { ...out, verdict: "owned", matched_predicate: "agent-branch",
        reason: `agent '${ag.id || f}' branch matches this checkout's branch '${out.current_branch}'` };
    }
    if (ag.worktree && realpath(ag.worktree) === W) {
      return { ...out, verdict: "owned", matched_predicate: "agent-worktree",
        reason: `agent '${ag.id || f}' worktree realpath matches this checkout` };
    }
    // 1001 words rule 5 as "an agents/<id>-*.json exists"; the panel mirror compares the id FIELD.
    // Accept either — the union can only ever spare a live record from being archived.
    if (sessionId && (ag.id === sessionId || f.startsWith(`${sessionId}-`))) sessionHasAgentFile = true;
  }

  if (sessionId && sessionHasAgentFile) {
    return { ...out, verdict: "owned", matched_predicate: "agent-session",
      reason: `.agent-session.md agent-id '${sessionId}' has an agent file in the record` };
  }

  // Rule 6 — the archivable ghost.
  return { ...out, verdict: "inherited", matched_predicate: "branch-mismatch", archivable: true,
    reason: `run.json base_branch '${baseBranch}' does not match this checkout's branch `
      + `'${out.current_branch ?? "(detached/none)"}' and no agent/session predicate matched`,
    cd_hint: cdHint(W, baseBranch) };
}

// The operator's next command. When a worktree of this repo is already checked out on the run's
// base_branch we point straight at it (`cd <path>`); otherwise there is nowhere to cd to and the
// honest instruction is to check the branch out. rb4's write guard and area A's resume print this
// string VERBATIM — keep it a single line that can be pasted.
function cdHint(W, baseBranch) {
  const r = git(["worktree", "list", "--porcelain"], W);
  if (r.code === 0 && r.out) {
    let wt = null;
    for (const line of r.out.split("\n")) {
      if (line.startsWith("worktree ")) wt = line.slice(9).trim();
      else if (line.startsWith("branch ") && wt) {
        const b = line.slice(7).trim().replace(/^refs\/heads\//, "");
        if (b === baseBranch) return `cd ${wt}`;
      }
    }
  }
  return `git checkout ${baseBranch}   # no worktree of this repo is on the run's base branch`;
}

// ---------------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------------
const isMain = process.argv[1] && realpath(process.argv[1]) === realpath(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  let safeRootArg = null, cwdArg = null, asJson = false, useExitCode = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--safe-root") { safeRootArg = args[++i]; if (!safeRootArg || safeRootArg.startsWith("--")) die("--safe-root needs a directory"); }
    else if (a === "--cwd") { cwdArg = args[++i]; if (!cwdArg || cwdArg.startsWith("--")) die("--cwd needs a directory"); }
    else if (a === "--json") asJson = true;
    else if (a === "--exit-code") useExitCode = true;
    else die(`unexpected arg: ${a}\nusage: safe-ownership.mjs [--safe-root <dir>] [--cwd <dir>] [--json] [--exit-code]`);
  }

  // W: an explicit --safe-root means the caller positioned the process deliberately, so cwd wins
  // over the *_WORKTREE env (the panel spawns us per-run with cwd = that run's feature worktree and
  // must not be hijacked by an unrelated SAFE_WORKTREE in its own environment).
  const envWt = process.env.SAFE_WORKTREE || process.env.LEDGER_WORKTREE || process.env.HUB_WORKTREE;
  const W = cwdArg || (safeRootArg ? process.cwd() : envWt || process.cwd());
  if (!fs.existsSync(W)) die(`checkout does not exist: ${W}`);

  let safeRoot = safeRootArg;
  if (!safeRoot) {
    const name = resolveSafeDir(path.resolve(W));
    if (!name) die(`no .safe/ (or .ledger/, .agents-hub/) found in ${W} — pass --safe-root explicitly`);
    safeRoot = path.join(path.resolve(W), name);
  }
  if (!fs.existsSync(safeRoot)) die(`--safe-root does not exist: ${safeRoot}`);

  const v = classify({ safeRoot, cwd: W });

  if (asJson) {
    // exactly the decision-1001 keys, in the decision's order
    const { verdict, reason, matched_predicate, base_branch, current_branch, cd_hint } = v;
    console.log(JSON.stringify({ verdict, reason, matched_predicate, base_branch, current_branch, cd_hint }, null, 2));
  } else {
    console.log(`${v.verdict.toUpperCase()}  (${v.matched_predicate})  base_branch=${v.base_branch ?? "-"}  current_branch=${v.current_branch ?? "(detached/none)"}`);
    console.log(`  ${v.reason}`);
    if (v.cd_hint) console.log(`  → ${v.cd_hint}`);
  }

  if (useExitCode) process.exit(v.verdict === "owned" ? 0 : v.verdict === "inherited" ? 10 : 12);
  process.exit(0);   // a verdict is an ANSWER — never an error status (the panel seam depends on it)
}
