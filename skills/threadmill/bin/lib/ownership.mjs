// ownership.mjs — THE normative implementation of the LOCKED ownership classifier: does the safe
// record sitting in this checkout BELONG to this checkout (OWNED), or was it carried here by a
// fork/branch that moved on (INHERITED)?
//
// WHY THIS FILE EXISTS — AND WHY IT IS A MOVE, NEVER A COPY
// Decision 1001 ("shared-bin", LOCKED by confer a600899) makes this predicate a SINGLE SOURCE with
// several consumers, each acting on the SAME verdict; nobody re-derives these rules. The newer
// bin-architecture rule (confer 2026-09-09-0035) forbids an executable bin from being the import
// target. `safe-ownership.mjs` was both — the single source AND an executable entrypoint with a CLI
// — so every consumer that obeyed 1001 broke the newer rule.
//
// `references/bin-architecture.md` §3.1 is the one arrangement that satisfies both: the PREDICATE
// moves here, and `safe-ownership.mjs` remains the CLI over it. There is still exactly one
// implementation (1001 kept, with this module as its single source), and there is no bin-to-bin
// import. Decision 1504 rules the move to rl6 for exactly this reason: `safe-ownership.mjs` is rl6's
// file, so the move happens inside one milestone's globs and there is no commit in which two live
// implementations of a correctness-critical classifier sit on the tree. A COPY would have been a
// 1001 violation (§3.2) and is not licensed under any circumstances.
//
// The interim bin-to-bin edges `bin-architecture.md` §3.4 names (`bootstrap-agents.mjs`,
// `safe-write.mjs`, `threadmill-panel.mjs`, all importing `safe-ownership.mjs`) keep resolving to
// THIS module through the bin's re-export until rl2 / rl3 / pn1 retarget them at `./lib/`. They
// import a re-export, not a second implementation.
//
// INERT BY CONTRACT (bin-architecture.md §2), exactly as its `bin/lib` siblings: nothing here
// terminates the process, reads argv, writes to a stream, or touches the filesystem at import time.
// Every effect happens inside a call, and the CALLER decides what an answer means — the bin turns a
// verdict into printing and an exit status.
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
import { COORDINATION_WORKTREE_NAMES } from "./record-location.mjs";
// Rule 5's `.agent-session.md` predicate, from the ONE parse (backlog 20260812-0100). A lib
// importing a sibling lib is the cheapest possible adoption — both are inert, so S99's licence
// covers the pair — and it is what keeps this classifier's regex from drifting away from the two
// bins that ask the same file the same question.
import { sessionAgentId } from "./session-id.mjs";

// Coordination worktree basenames — the canonical record homes (rule 2). DERIVED from
// record-location.mjs's list rather than re-declared: decision 1702 records this same set being
// declared twice (here and at threadmill-panel.mjs:346) as a 1001-class duplication, and a lib that
// re-typed the list would keep that defect alive in the file that exists to end it.
export const COORD_WORKTREE_BASES = new Set(COORDINATION_WORKTREE_NAMES);
// A repo that keeps MORE THAN ONE record keeps each in its own worktree, named `_safe_<slug>` /
// `_safe-<slug>` beside the default one. Those are coordination worktrees by the same construction
// — a record moved out of the feature worktree on purpose — and matching the three bare names only
// classified every one of them INHERITED, so the write guard refused the worktree it had just been
// pointed at (docs/bugs/2026-11-14-first-write-dies-as-a-race-and-a-parked-worktree-takes-the-write.md).
export const isCoordinationWorktreeName = (name) =>
  COORD_WORKTREE_BASES.has(name) || /^_safe[_-][A-Za-z0-9._-]+$/.test(name);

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

// ---------------------------------------------------------------------------------------------
// Archive naming (decision 1001). Exported because bootstrap-agents.mjs — the ONLY archiver — must
// not carry a second copy of this spec. Pure string/stat logic, no environment dependence.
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
// The classifier. Returns the decision-1001 shape plus the extras importing consumers already use
// (`safe_root`, `worktree`, `archivable`). It NEVER throws for a classification it can make and
// never exits: `inherited` is an ANSWER, and the bin — not this module — decides what status code
// an answer earns.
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
  if (isCoordinationWorktreeName(recordHome)) {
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
  // The CHECKOUT's own declaration, never `AGENT_ID`: this function classifies a directory, and an
  // orchestrator's environment must not make every directory look like its own.
  const sessionId = sessionAgentId(W);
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
