// beats-dir.mjs — the ONE derivation of "where does this fleet's beat tier live", as the union of
// the five that shipped (decision 1603).
//
// WHY A UNION AND NOT A DE-DUPLICATION
// The brief that opened this work assumed four copies of one function. There are two mentions of
// `recordedBeatsDirFor` and FIVE materially different derivations (artifact §D):
//
//   safe-run.mjs:54       roots [top, mainCloneDir]; accepts ANY string as the recorded dir; cached
//   safe-beat.mjs:71      ALSO scans <repo>-worktrees/{_safe,_ledger,_hub}, and flips the candidate
//                         order inside a linked worktree; requires an ABSOLUTE path
//   safe-table.mjs:122    reads only the record it already resolved; requires the dir to EXIST
//   safe-write.mjs:426    reads only runInfo.root; requires an absolute path; cached per process
//   panel-metrics.mjs:105 honours NO recorded dir at all — env, then derived
//
// So collapsing them is a SEMANTIC change, not a refactor: a naive shared helper hands `safe-run`
// and `confer` a worktree-sibling scan they never had, and hands `panel-metrics` recorded-dir
// honouring it has never had. Decision 1603 records that fork instead of letting it be smuggled in
// as cleanup. This module therefore ships the SUPERSET — `safe-beat`'s candidate order and
// absolute-path requirement, which is the most complete of the five — behind an OPTIONS OBJECT, so
// an adopting bin keeps a narrower contract EXPLICITLY rather than by omission:
//
//   safe-run     resolveBeatsDir({ ...paths, roots: [top, mainCloneDir], requireAbsolute: false })
//   safe-beat    resolveBeatsDir({ ...paths })                                  // the union default
//   safe-table   resolveBeatsDir({ ...paths, roots: [path.dirname(recordDir)],
//                                  dirNames: [path.basename(recordDir)], requireExists: true })
//   safe-write   resolveBeatsDir({ ...paths, roots: [path.dirname(runInfo.root)],
//                                  dirNames: [path.basename(runInfo.root)] })
//   panel-metrics resolveBeatsDir({ ...paths, honourRecord: false })            // today's contract
//                 …and rl6 flips that to the default, which is an INTENDED behaviour change and
//                 gated as one, never slipped in.
//
// INERT BY CONTRACT, exactly as `record-location.mjs`: nothing here terminates the process, writes
// to a stream, mutates the environment, or touches the filesystem at import time.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { RECORD_DIR_NAMES, COORDINATION_WORKTREE_NAMES } from "./record-location.mjs";

/** Env spellings for the beat tier, in the order every bin already honours (a live process's env may still carry the old name). */
export const BEATS_ENV_KEYS = ["SAFE_BEATS_DIR", "LEDGER_BEATS_DIR"];

const DEFAULT_IO = {
  exists: (p) => fs.existsSync(p),
  readFile: (p) => fs.readFileSync(p, "utf8"),
  realpath: (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } },
};

const DEFAULT_GIT = (args, cwd) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: ((r.stdout || "").trim()) };
};

/**
 * The checkout's toplevel and the SHARED main clone. Keying the beat tier on
 * `basename(--show-toplevel)` is exactly what fragmented it into one directory per worktree — a
 * writer in a Peasant worktree wrote to /tmp/claude/safe/<worktree>/ while every reader looked under
 * the repo name, so a working agent read as DEAD. `--path-format=absolute` normalises the main-clone
 * case; an old git that rejects the flag falls back to the toplevel.
 */
export function repoPathsForBeats({ cwd = process.cwd(), git = DEFAULT_GIT } = {}) {
  const topRes = git(["rev-parse", "--show-toplevel"], cwd);
  const top = (topRes.code === 0 && topRes.out) ? topRes.out : cwd;
  const commonRes = git(["rev-parse", "--path-format=absolute", "--git-common-dir"], cwd);
  const mainCloneDir = (commonRes.code === 0 && commonRes.out)
    ? path.dirname(path.resolve(cwd, commonRes.out))
    : top;
  return { cwd, top, mainCloneDir };
}

/**
 * The union candidate order, `safe-beat.mjs`'s: from the MAIN CLONE its own record leads; from a
 * linked worktree the coordination record wins, because a Peasant's own `.safe/` is the copy frozen
 * at its fork point and would answer with a stale directory.
 */
export function beatsRecordRoots({ top, mainCloneDir, io = DEFAULT_IO } = {}) {
  const wtRoot = path.join(path.dirname(mainCloneDir), `${path.basename(mainCloneDir)}-worktrees`);
  const coordination = COORDINATION_WORKTREE_NAMES.map((n) => path.join(wtRoot, n));
  const inMainClone = io.realpath(top) === io.realpath(mainCloneDir);
  const order = inMainClone ? [top, ...coordination, mainCloneDir] : [...coordination, mainCloneDir, top];
  return order.filter((p, i, a) => a.indexOf(p) === i);
}

/**
 * The run's own answer to "where does this fleet beat?", read from the first record that names one.
 * THE RUN'S ANSWER OUTRANKS ANYTHING DERIVED: a writer that ignores it lands its lines where no
 * reader looks, and `local_beats_dir` is the one value every copy of the record agrees on.
 *
 * `requireAbsolute` (default true) is `safe-beat`/`safe-write`'s contract; `safe-run` accepts any
 * string. `requireExists` is `safe-table`'s reader contract — the WRITER honours a recorded dir that
 * does not exist yet and creates it, which is what makes every reader agree from the first beat.
 * Returns `{ dir, source }` or `{ dir: null, source: null }`.
 */
export function readRecordedBeatsDir({
  roots = [],
  dirNames = RECORD_DIR_NAMES,
  requireAbsolute = true,
  requireExists = false,
  io = DEFAULT_IO,
} = {}) {
  for (const root of roots) {
    for (const d of dirNames) {
      const runJson = path.join(root, d, "run.json");
      let v;
      try { v = JSON.parse(io.readFile(runJson)).local_beats_dir; }
      catch { continue; }                                   // no record here, or unreadable
      if (typeof v !== "string" || !v) continue;
      if (requireAbsolute && !path.isAbsolute(v)) continue;
      if (requireExists && !io.exists(v)) continue;
      return { dir: v, source: runJson };
    }
  }
  return { dir: null, source: null };
}

/**
 * The derived answer, keyed on the SHARED repo: `<root>/safe/<repo>`, READ-BOTH with
 * `<root>/ledger/<repo>` — an in-flight run already writing under `/ledger` keeps appending THERE so
 * it is never orphaned mid-flight; only when neither exists do new runs write `/safe`.
 */
export function derivedBeatsDir({
  mainCloneDir,
  env = process.env,
  io = DEFAULT_IO,
  platform = process.platform,
  tmpdir = os.tmpdir(),
} = {}) {
  const repo = path.basename(mainCloneDir);
  const root = platform === "win32" ? path.join(tmpdir, "claude") : "/tmp/claude";
  const base = env.CLAUDE_TMP_ROOT || root;
  const safeDir = path.join(base, "safe", repo);
  const ledgerDir = path.join(base, "ledger", repo);
  if (!io.exists(safeDir) && io.exists(ledgerDir)) return ledgerDir;
  return safeDir;
}

/**
 * env → recorded → derived, the whole ladder in one call.
 *
 * Options
 *   cwd / top / mainCloneDir   paths; omit and they are derived once via `repoPathsForBeats`
 *   roots                      candidate roots for the recorded answer   [the union order]
 *   dirNames                   record dir names to look inside           [.safe, .ledger, .agents-hub]
 *   requireAbsolute            reject a relative recorded dir            [true]
 *   requireExists              reject a recorded dir that is not there   [false]
 *   honourRecord               read the run's recorded dir at all        [true]
 *   env / io / git / platform / tmpdir   injectable seams for hermetic fixtures
 *
 * Returns `{ dir, tier, source }` with `tier` ∈ `env` | `record` | `derived` — the tier is what a
 * conformance gate asserts on, so a bin that silently stopped honouring the record is visible.
 */
export function resolveBeatsDir({
  cwd = process.cwd(),
  top = null,
  mainCloneDir = null,
  roots = null,
  dirNames = RECORD_DIR_NAMES,
  requireAbsolute = true,
  requireExists = false,
  honourRecord = true,
  env = process.env,
  io = DEFAULT_IO,
  git = DEFAULT_GIT,
  platform = process.platform,
  tmpdir = os.tmpdir(),
} = {}) {
  // Env override, highest precedence: SAFE_BEATS_DIR preferred, LEDGER_BEATS_DIR kept as fallback.
  for (const k of BEATS_ENV_KEYS) if (env[k]) return { dir: env[k], tier: "env", source: k };

  let paths = { top, mainCloneDir };
  if (!paths.top || !paths.mainCloneDir) {
    const derivedPaths = repoPathsForBeats({ cwd, git });
    paths = { top: paths.top || derivedPaths.top, mainCloneDir: paths.mainCloneDir || derivedPaths.mainCloneDir };
  }

  if (honourRecord) {
    const searchRoots = roots || beatsRecordRoots({ top: paths.top, mainCloneDir: paths.mainCloneDir, io });
    const rec = readRecordedBeatsDir({ roots: searchRoots, dirNames, requireAbsolute, requireExists, io });
    if (rec.dir) return { dir: rec.dir, tier: "record", source: rec.source };
  }

  return { dir: derivedBeatsDir({ mainCloneDir: paths.mainCloneDir, env, io, platform, tmpdir }), tier: "derived", source: null };
}
