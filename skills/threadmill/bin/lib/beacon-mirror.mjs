// beacon-mirror.mjs — WHICH checkout a member's local mirrors live in: `.agent-beacon.local.json`
// (refreshed by every beat) and `.agent-resume.local.json` (the resume hint), the two files
// `safe-write.mjs --beacon` folds into the member's agent file (backlog 20260911-0915).
//
// THE DEFECT. Both names were resolved against the bare cwd, and the mirror is keyed by nothing —
// neither its contents nor its path say whose it is. An in-session member's Bash cwd resets to the
// SESSION's directory between calls, so cs12's beats, run from the main checkout, rewrote a
// pre-existing mirror there three times: the beat line landed in the right beat file, the mirror in
// the wrong repo, `git status` stayed clean (the name is gitignored), and cs12's OWN mirror went
// stale — so its next fold would have published an old step. The main checkout is on the sandbox's
// write allowlist, so nothing failed loudly.
//
// THE RULE, first match wins:
//   1. an explicit BEACON_FILE / RESUME_FILE    → as given (a relative one against the cwd).
//   2. the record names <id>'s worktree W        → the cwd, when the cwd is inside W (what a member
//      (the first `agents/<id>-*.json` found,       has always done in its own tree); otherwise W's
//      its `worktree` an existing directory)        root. The beat is <id>'s, and so is the mirror.
//   3. the cwd's checkout declares ANOTHER
//      member in its `.agent-session.md`         → REFUSED: not <id>'s mirror to write, or to fold.
//   4. otherwise                                 → the cwd, as ever.
//
// WHY RULE 4 IS NOT A REFUSAL. "No evidence of an owner" is the normal state of a single-agent
// checkout, of every selftest fixture (S29, S88d), and of the operator's session hook that beats
// `session-<repo>` from wherever the session sits — none of them records a worktree. Refusing there
// would take the mirror away from every run that never stamped one. The refusal is kept for the case
// with EVIDENCE that the cwd belongs to someone else, which is what "a random repo" means here.
//
// WHERE THE RECORD IS LOOKED FOR. The LIVE record leads: an env-named coordination worktree
// (SAFE_WORKTREE and its legacy spellings), then `<repo>-worktrees/{_safe,_ledger,_hub}`, then the
// main clone, then the checkout. That is deliberately not the beat tier's order — from the main clone
// the beat tier reads its own in-repo record first, and that record is routinely INHERITED from a
// merged run — whose member ids a later run may reuse, and whose worktrees may still exist. The first
// record that knows <id> answers, even when its answer is "no worktree": the live record not knowing
// is not a licence to take an older record's word.
//
// INERT BY CONTRACT, exactly as its `bin/lib` siblings: nothing here terminates the process, writes
// to a stream, mutates the environment, or touches the filesystem at import time (S99 asserts it).

import fs from "node:fs";
import path from "node:path";
import { RECORD_DIR_NAMES, WORKTREE_ENV_KEYS, coordinationWorktrees } from "./record-location.mjs";
import { sessionAgentId } from "./session-id.mjs";

/** The two local mirrors, each with the env name that overrides its location. */
const MIRRORS = {
  beacon: { name: ".agent-beacon.local.json", env: "BEACON_FILE" },
  resume: { name: ".agent-resume.local.json", env: "RESUME_FILE" },
};

const DEFAULT_IO = {
  readFile: (p) => fs.readFileSync(p, "utf8"),
  readdir: (p) => fs.readdirSync(p),
  isDir: (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } },
  realpath: (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } },
};

/** Candidate record roots, the live record first (see WHERE THE RECORD IS LOOKED FOR). */
function mirrorRecordRoots({ top, mainCloneDir = top, env = process.env } = {}) {
  const named = WORKTREE_ENV_KEYS.map((k) => env[k]).filter(Boolean).map((p) => path.resolve(p));
  return [...named, ...coordinationWorktrees(mainCloneDir), mainCloneDir, top]
    .filter((p, i, a) => p && a.indexOf(p) === i);
}

// A recorded worktree counts only as an absolute path to a directory that still exists.
const usableDir = (p, io) => (typeof p === "string" && path.isAbsolute(p) && io.isDir(p) ? p : null);

/**
 * `<id>`'s worktree as the first record that knows `<id>` states it: an existing directory, or null
 * (no record knows the id, or the one that does names no worktree / one that is gone). Agent files
 * are found by the `<id>-` prefix, the lookup `safe-write.mjs`'s `agentFile()` uses.
 */
function recordedWorktree({ id, roots = [], io = DEFAULT_IO } = {}) {
  if (typeof id !== "string" || !id) return null;
  for (const root of roots) {
    for (const d of RECORD_DIR_NAMES) {
      const dir = path.join(root, d, "agents");
      let names;
      try { names = io.readdir(dir); } catch { continue; }
      const hit = names.find((f) => f.startsWith(id + "-") && f.endsWith(".json"));
      if (!hit) continue;
      try { return usableDir(JSON.parse(io.readFile(path.join(dir, hit))).worktree, io); } catch { return null; }
    }
  }
  return null;
}

const inside = (p, dir, io) => {
  const a = io.realpath(p), b = io.realpath(dir);
  return a === b || a.startsWith(b + path.sep);
};

/**
 * Where `<id>`'s mirror of `kind` ("beacon" | "resume") lives. Returns `{file, source}` with
 * `source` ∈ env | record | cwd, or `{file: null, source: "foreign", owner, checkout}` when the cwd's
 * checkout declares another member and no record says where `<id>`'s own checkout is.
 *
 * `worktree`: omit it and the record is searched from `top`/`mainCloneDir`/`env`; pass a value
 * (a path, or null for "the record names none") when the caller has already read `<id>`'s agent file.
 * `top` is the checkout whose `.agent-session.md` says who owns the cwd (default: the cwd).
 */
export function mirrorPath(kind, {
  id, cwd = process.cwd(), top = cwd, mainCloneDir = top, env = process.env, worktree, io = DEFAULT_IO,
} = {}) {
  const spec = MIRRORS[kind];
  if (!spec) throw new TypeError(`mirrorPath: unknown mirror '${kind}' (beacon | resume)`);
  if (env[spec.env]) return { file: path.resolve(cwd, env[spec.env]), source: "env" };
  const wt = worktree === undefined
    ? recordedWorktree({ id, roots: mirrorRecordRoots({ top, mainCloneDir, env }), io })
    : usableDir(worktree, io);
  if (wt) return inside(cwd, wt, io)
    ? { file: path.join(cwd, spec.name), source: "cwd" }
    : { file: path.join(wt, spec.name), source: "record" };
  const owner = sessionAgentId(top, { io });
  if (owner && owner !== id) return { file: null, source: "foreign", owner, checkout: top };
  return { file: path.join(cwd, spec.name), source: "cwd" };
}
