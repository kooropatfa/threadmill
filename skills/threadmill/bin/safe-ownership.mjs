#!/usr/bin/env node
// safe-ownership.mjs — the COMMAND-LINE FACE of the LOCKED ownership classifier: does the safe
// record sitting in this checkout BELONG to this checkout (OWNED), or was it carried here by a
// fork/branch that moved on (INHERITED)?
//
// THE PREDICATE ITSELF LIVES IN `bin/lib/ownership.mjs`. This file parses argv, resolves the record
// directory, prints, and exits — nothing more. That split is `references/bin-architecture.md` §3.1,
// the one arrangement that satisfies BOTH locked rules at once: decision 1001 ("shared-bin", LOCKED
// by confer a600899) forbids a SECOND IMPLEMENTATION of this predicate, and the bin-architecture
// rule (confer 2026-09-09-0035) forbids an executable bin from being an IMPORT TARGET. Moving the
// predicate under `bin/lib/` and leaving this bin as its CLI keeps exactly one implementation and
// removes the bin-to-bin edge. Decision 1504 assigns the move here because a move edits THIS file;
// a copy would have been a 1001 violation (§3.2) and was refused.
//
// Consumers, each acting on the SAME verdict — nobody re-derives these rules (1001):
//   - bootstrap-agents.mjs  — archives an INHERITED record, then seeds fresh   (the only writer)
//   - threadmill-panel.mjs  — filters/marks inherited rows at the render layer (read-only)
//   - safe-write.mjs (rb4)  — refuses a write from a non-OWNED checkout, printing `cd_hint` verbatim
// Resume (area A) reports the verdict and prints the same `cd_hint`.
//
// The `export` block below is a RE-EXPORT of the lib, not a second definition: the three import
// edges `bin-architecture.md` §3.4 names as an expiring exception keep resolving to the one
// implementation until rl2 / rl3 / pn1 retarget them at `./lib/ownership.mjs`. Removing it before
// those milestones land would break them; adding a local implementation beside it would break 1001.
//
//   Usage:  node safe-ownership.mjs [--safe-root <dir>] [--cwd <dir>] [--json] [--exit-code]
//
//   IMPORTING this file runs no CLI, in any call shape — including `node -e '<code>' "$THIS_FILE"
//   <args>`, where argv[1] IS this file's path. The entrypoint guard asks the runtime, not argv[1]
//   (see ENTRYPOINT GUARD below), so an importer never needs an env-passing workaround.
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
// THE RULES themselves (decision 1001, evaluated strictly in order, with the coordination-record
// exemption) are documented at the top of `bin/lib/ownership.mjs`, beside the code that applies
// them — one place to read, one place to change.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { classify, archiveTargets, sanitizeBaseBranch, COORD_WORKTREE_BASES } from "./lib/ownership.mjs";
import { resolveRecordLocation, halfMigratedMessage } from "./lib/record-location.mjs";

// The §3.4 interim edges import these names FROM HERE. Re-exported, never re-implemented.
export { classify, archiveTargets, sanitizeBaseBranch, COORD_WORKTREE_BASES };

const die = (m) => { console.error("safe-ownership: " + m); process.exit(1); };

function realpath(p) {
  if (!p) return null;
  try { return fs.realpathSync(p); } catch { return path.resolve(p); }
}

// Read-both resolution over `bin/lib/record-location.mjs` at READ intent: prefer .safe, then
// .ledger, then legacy .agents-hub. Both .safe and .ledger present = half-migrated → manual
// resolution (decision 1003 keeps the die; SAFE_WORKTREE is the escape hatch).
//
// WHY THE WHOLE RESOLVER AND NOT ONLY ITS PROBE — and why the call site below moved. rl6 migrated
// this site onto `probeRecordDirs` + `probeRecordDirName`, which answer exactly one question: which
// record dirs are on disk, and which one does read-both prefer. That left this bin honouring
// neither `field.yml safe.dir` (tier 3 of decision 1601's ladder) nor the intent contract — it
// resolved a legacy `.ledger/` record and classified it in SILENCE. That is the gap S93 recorded as
// `loud: false` with a written reason, and backlog 20260910-0100 filed against all five read-intent
// bins. `resolveRecordLocation({ intent: "read" })` closes both halves at once: the ladder decides
// the dir, and a legacy resolution arrives as a `warnings` entry carrying the verbatim migrate hint.
//
// LOUDNESS IS THE CALLER'S HALF of that contract (safe-protocol.md), and so is termination: the lib
// is INERT by contract — it returns warnings as DATA and never writes to a stream — so the
// printing, the `safe-ownership: ` prefix and the `die` all stay HERE (bin-architecture.md §2
// rule 2: a lib may not terminate its host; §4.2 assigns this site's disposition). Both refusal
// strings are byte-for-byte today's: the .safe/.ledger pair names the state AND the --safe-root
// escape hatch, the .ledger/.agents-hub pair has always been the shorter sentence, and changing
// either would move text the operator reads.
export function resolveSafeDir(rootAbs, { declaration = undefined, env = process.env } = {}) {
  // `cwd: rootAbs` on purpose: the declaration that governs this resolution is the one belonging to
  // the CHECKOUT UNDER CLASSIFICATION, never the one where the operator happened to be standing.
  const r = resolveRecordLocation({ intent: "read", root: rootAbs, cwd: rootAbs, env, declaration });
  if (r.error) {
    // `absent` is not this function's sentence to pass — the CLI below names the checkout it was
    // given plus the --safe-root escape hatch, and that is the message the operator has always read.
    if (r.error.code === "absent") return null;
    if (r.error.code === "half-migrated") {
      // The refused pair, read back off what is on disk: `present` is in read-both order and
      // `probeRecordDirName` calls only these two pairs half-migrated.
      const [a, b] = r.present.includes(".safe") ? [".safe", ".ledger"] : [".ledger", ".agents-hub"];
      die(a === ".safe"
        ? halfMigratedMessage(a, b) + " (or point --safe-root at the intended one)"
        : `both ${a} and ${b} exist — resolve manually`);
    }
    die(r.error.message);
  }
  // The line this milestone owes. A legacy record still resolves — that capability is deliberate and
  // `safe-protocol.md` names this bin among the five that depend on it — but it may no longer
  // resolve without naming what it resolved and how to migrate it.
  for (const w of r.warnings) console.error("safe-ownership: " + w.message);
  return r.dir;
}

// ---------------------------------------------------------------------------------------------
// CLI — ENTRYPOINT GUARD (backlog 20260808-0500)
// ---------------------------------------------------------------------------------------------
// "Am I the entrypoint?" is asked of the RUNTIME, not of argv[1]. argv[1] names the entry script
// only when there is one: under `node -e '<code>' "$OWN" <arg>` (or -p, --eval, --print) it is the
// eval's first ARGUMENT, and an importer that passed this module's own path there made the old
// compare match by coincidence — realpath-correct on both sides, which was never the bug. The
// import then ran the CLI: the importer's next argument was parsed as a flag (a usage die), or
// `--json` printed a verdict and exited the importer's process under it. `import.meta.main` is true
// only for the module Node actually started. A runtime that predates it leaves it undefined, and
// there the realpath compare still decides — but never inside an eval process, where no entry
// script exists and argv[1] is just data. Both paths are driven by S68b-cs3 in safe-selftest.mjs.
const EVAL_FLAG = /^(?:-[ep]{1,2}|--eval|--print)(?:=|$)/;
const isMain = typeof import.meta.main === "boolean"
  ? import.meta.main
  : !process.execArgv.some((a) => EVAL_FLAG.test(a))
    && !!process.argv[1] && realpath(process.argv[1]) === realpath(fileURLToPath(import.meta.url));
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
