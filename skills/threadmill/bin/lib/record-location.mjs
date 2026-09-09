// record-location.mjs — the ONE answer to "where is this repo's record, and which branch holds it".
//
// WHY THIS FILE EXISTS
// Five bins carried five copies of this rule and they had already drifted apart: `safe-write.mjs`'s
// write resolver hard-errors on a legacy-only repo while its own read resolver serves `.ledger`
// silently, and `bootstrap-agents.mjs` — whose comment claims to mirror it — returns `.ledger` at
// exit 0 and seeds a whole run into the dead record. One copy was already hand-patched once for a
// different half of the same bug. This module is the single implementation; the bins keep their own
// diagnostics on top of it.
//
// INERT BY CONTRACT (confer: "executable bins do not import other executable bins, but they may
// import side-effect-free `bin/lib` helpers"). Nothing here terminates the process, writes to a
// stream, mutates the environment, or touches the filesystem at import time. It answers, and the
// caller decides what an answer means: `safe-resolve.mjs` turns it into exit codes and text,
// `safe-write.mjs`/`bootstrap-agents.mjs` into their own `die()` calls with their own prefixes.
// Every effect this module DOES perform (a `fs` stat, a `field-config.mjs` spawn) happens inside a
// call, from injectable seams, so a test can drive it hermetically.
//
// ── THE PRECEDENCE LADDER (decision 1601), highest first ────────────────────────────────────────
//   1. cli          — `--dir <d>` / `--branch <b>` / `--root <p>`: hermetic tests, one-shot recovery
//   2. env          — SAFE_WORKTREE (+ LEDGER_WORKTREE / HUB_WORKTREE, the legacy spellings already
//                     honoured) names the ROOT; SAFE_BRANCH names the branch
//   3. declaration  — `field.yml` `safe.dir` / `safe.branch`, read through the `field-config.mjs
//                     --get` spawn seam `safe-write.mjs` already uses for `safe.push` (exit 3 =
//                     absent). No SCHEMA registration is required to READ a key.
//   4. probe        — today's filesystem probe, and ONLY when every tier above is absent.
//
// An ABSENT declaration reproduces today's behaviour byte-for-byte: `.safe` wins, then `.ledger`,
// then `.agents-hub`; both `.safe` and `.ledger` present is a half-migrated repo and a hard error
// at every intent except `migrate`.
//
// ── DECLARATION ≠ ASSERTION ─────────────────────────────────────────────────────────────────────
// A declared `safe.dir: .safe` in a repo where only `.ledger/` exists is a CONFLICT, not a fallback.
// The declaration removes the guess; it does not create the directory. What a conflict means is
// intent-scoped, exactly like the legacy-only case below.
//
// ── INTENT SEMANTICS (confer; audit §7.3's blanket gate is SUPERSEDED) ──────────────────────────
//   write | start   never resolves a legacy-only record — hard error carrying the verbatim
//                   `--migrate-legacy` hint. A run must not accrete more `.ledger/` history.
//   migrate         MAY resolve legacy: it is the escape hatch and has to read the dir it is about
//                   to rename. It is also the one intent a half-migrated repo does not stop.
//   read            MAY resolve legacy and MAY resolve a conflicted declaration, but must say so
//                   LOUDLY and name what it resolved — five bins depend on read-both behaviour
//                   today (`safe-ownership`, `safe-table`, `scr-audit`, `safe-beat`,
//                   `panel-metrics`), so a blanket refusal would remove capability.
//
// ── THE RESULT SHAPE peers build against (frozen; rl2/rl3/rl4/rl6 consume it) ───────────────────
//   {
//     intent, ok,
//     dir, path, root, tier,          // tier ∈ cli | env | declaration | probe
//     branch, branch_tier,            // branch_tier ∈ cli | env | declaration | default
//     root_tier,                      // root_tier ∈ cli | env | probe | caller
//     present, declared, target,
//     warnings: [{ code, message }],
//     error: { code, message } | null,
//     migrate_hint
//   }
// `tier` is the highest ladder tier that determined the resolved record LOCATION (root + dir name):
// `cli` when a flag named either, else `env` when SAFE_WORKTREE named the root, else `declaration`
// when `safe.dir` named the directory, else `probe`. `root_tier` and `branch_tier` carry the
// per-axis detail so no consumer has to infer it.

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const BIN_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** Record directory names, in read-both precedence order: prefer `.safe`, then `.ledger`, then the legacy `.agents-hub`. */
export const RECORD_DIR_NAMES = [".safe", ".ledger", ".agents-hub"];
/** The only directory the toolchain WRITES. Everything else is a migration source. */
export const CANONICAL_RECORD_DIR = ".safe";
/** Legacy record dirs — readable at `read`/`migrate` intent, never a write target. */
export const LEGACY_RECORD_DIRS = [".ledger", ".agents-hub"];
/** The default coordination branch name (#41 keeps `safe`; SAFE_BRANCH and `safe.branch` override it). */
export const DEFAULT_COORDINATION_BRANCH = "safe";
/** Coordination worktree basenames, in read-both order: `_safe` (new), then `_ledger`, then legacy `_hub`. */
export const COORDINATION_WORKTREE_NAMES = ["_safe", "_ledger", "_hub"];
/** Every intent this resolver understands. `start` is `write` under another name — the tool that STARTS a run writes. */
export const INTENTS = ["write", "start", "read", "migrate"];
/**
 * The one-command migration every hard error prints VERBATIM (decision 1204 — "the printed hint must
 * be a real, working one-command migration to .safe"). Byte-identical to `safe-write.mjs`'s constant.
 */
export const MIGRATE_HINT = "node ~/.claude/skills/threadmill/bin/safe-write.mjs --migrate-legacy";

/** The env spellings that name the coordination worktree, in the order every bin already honours. */
export const WORKTREE_ENV_KEYS = ["SAFE_WORKTREE", "LEDGER_WORKTREE", "HUB_WORKTREE"];
/**
 * The env spellings that name the coordination branch. ONE entry on purpose: `SAFE_BRANCH` arrives
 * with #41 and no legacy spelling for the branch has ever been honoured, so inventing
 * `LEDGER_BRANCH`/`HUB_BRANCH` here would create surface rather than preserve it.
 */
export const BRANCH_ENV_KEYS = ["SAFE_BRANCH"];

const DEFAULT_IO = {
  exists: (p) => fs.existsSync(p),
  isDir: (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } },
};

const TIER_RANK = { cli: 0, env: 1, declaration: 2, probe: 3, default: 3, caller: 3 };

function firstEnv(env, keys) {
  for (const k of keys) {
    const v = env[k];
    if (typeof v === "string" && v.trim()) return { key: k, value: v.trim() };
  }
  return null;
}

function normalizeDirName(raw) {
  if (typeof raw !== "string") return null;
  const v = raw.trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
  if (!v) return null;
  const dotted = v.startsWith(".") ? v : `.${v}`;
  return RECORD_DIR_NAMES.includes(dotted) ? dotted : { invalid: v };
}

/**
 * The verbatim legacy-only refusal `safe-write.mjs` prints, so every adopter prints the SAME text on
 * the SAME repo (rl3's `done_when` asserts exactly that). The caller's `die()` supplies its own
 * `<bin>: ` prefix, which is the only part that differs between bins today.
 */
export function legacyRecordMessage(dirName, rootAbs) {
  return `legacy ${dirName}/ record found at ${rootAbs} and no ${CANONICAL_RECORD_DIR}/ — the safe toolchain no longer reads ${dirName}/.\n`
    + `  migrate it (one command; git mv, so lock fences and thread history survive):\n`
    + `    ${MIGRATE_HINT}`;
}

/** The verbatim half-migrated refusal `safe-write.mjs` prints (`bootstrap-agents.mjs` drops the parenthetical; this is the canonical spelling). */
export function halfMigratedMessage(a, b) {
  return `both ${a} and ${b} exist (half-migrated) — resolve manually`;
}

/**
 * Pure probe: which record dirs sit under `rootAbs`. No precedence applied, no judgement — just what
 * is on disk, in read-both order. `io.exists`/`io.isDir` are injectable so a fixture needs no fs.
 */
export function probeRecordDirs(rootAbs, { io = DEFAULT_IO } = {}) {
  const present = RECORD_DIR_NAMES.filter((n) => io.exists(path.join(rootAbs, n)));
  return {
    root: rootAbs,
    present,
    hasSafe: present.includes(".safe"),
    hasLedger: present.includes(".ledger"),
    hasLegacy: present.includes(".agents-hub"),
  };
}

/**
 * Today's probe, unchanged, expressed once: `.safe` → `.ledger` → `.agents-hub`, with the
 * half-migrated pairs surfaced as a refusal rather than a silent pick. Returns
 * `{ dir, conflictCode, conflictWith }` — never throws, never decides what a conflict MEANS (that is
 * intent's job, in `resolveRecordLocation`).
 */
export function probeRecordDirName(probe) {
  if (probe.hasSafe && probe.hasLedger) return { dir: null, conflictCode: "half-migrated", pair: [".safe", ".ledger"], migrateDir: ".safe" };
  if (probe.hasSafe) return { dir: ".safe", conflictCode: null, pair: null, migrateDir: ".safe" };
  if (probe.hasLedger && probe.hasLegacy) return { dir: null, conflictCode: "half-migrated", pair: [".ledger", ".agents-hub"], migrateDir: ".ledger" };
  if (probe.hasLedger) return { dir: ".ledger", conflictCode: null, pair: null, migrateDir: ".ledger" };
  if (probe.hasLegacy) return { dir: ".agents-hub", conflictCode: null, pair: null, migrateDir: ".agents-hub" };
  return { dir: null, conflictCode: null, pair: null, migrateDir: null };
}

/**
 * Read the repo's declaration through the seam that ALREADY exists: spawn `field-config.mjs --get`,
 * exit 3 = absent — exactly as `safe-write.mjs:490-500` does for `safe.push`. A second YAML parser
 * here is precisely the drift this module exists to end. Verified: `--get` resolves dotted paths its
 * `SCHEMA` does not register, so reading these keys does NOT wait on schema registration.
 *
 * Returns `{ dir, branch, errors }` with `null` for an absent key. A spawn that fails for any other
 * reason is reported in `errors` and treated as absent — a resolver must not become the reason a
 * repo cannot be read.
 */
export function readDeclaration({ cwd = process.cwd(), env = process.env, binDir = BIN_DIR, spawn = spawnSync } = {}) {
  const out = { dir: null, branch: null, errors: [] };
  const get = (key) => {
    const r = spawn(process.execPath, [path.join(binDir, "field-config.mjs"), "--get", key], { cwd, env, encoding: "utf8" });
    if (r.error) { out.errors.push({ key, message: r.error.message }); return null; }
    if (r.status === 3) return null;                       // absent: no field.yml, or no such key
    if (r.status !== 0) {
      out.errors.push({ key, message: ((r.stderr || "").trim()) || `exit ${r.status}` });
      return null;
    }
    const v = (r.stdout || "").trim();
    return v || null;
  };
  const rawDir = get("safe.dir");
  if (rawDir !== null) {
    const n = normalizeDirName(rawDir);
    if (n && n.invalid) out.errors.push({ key: "safe.dir", message: `'${n.invalid}' is not a record dir (expected one of ${RECORD_DIR_NAMES.join(", ")})` });
    else out.dir = n;
  }
  const rawBranch = get("safe.branch");
  if (rawBranch !== null) {
    const b = rawBranch.replace(/^["']|["']$/g, "").trim();
    if (b) out.branch = b;
  }
  return out;
}

const DEFAULT_GIT = (args, cwd) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: ((r.stdout || "").trim()) };
};

/**
 * The two paths every beat/record derivation keys on: the checkout's toplevel and the SHARED main
 * clone (via `--git-common-dir`, so a linked worktree resolves to the same answer as the main clone —
 * keying on `basename(--show-toplevel)` is exactly what fragmented the beat tier).
 */
export function repoPaths({ cwd = process.cwd(), git = DEFAULT_GIT } = {}) {
  const topRes = git(["rev-parse", "--show-toplevel"], cwd);
  const top = (topRes.code === 0 && topRes.out) ? topRes.out : cwd;
  const commonRes = git(["rev-parse", "--path-format=absolute", "--git-common-dir"], cwd);
  const mainCloneDir = (commonRes.code === 0 && commonRes.out)
    ? path.dirname(path.resolve(cwd, commonRes.out))
    : top;
  return { cwd, top, mainCloneDir };
}

/** `<parent>/<repo>-worktrees/{_safe,_ledger,_hub}` — the coordination worktrees, in read-both order. */
export function coordinationWorktrees(mainCloneDir) {
  const wtRoot = path.join(path.dirname(mainCloneDir), `${path.basename(mainCloneDir)}-worktrees`);
  return COORDINATION_WORKTREE_NAMES.map((n) => path.join(wtRoot, n));
}

/**
 * Where to look for the record when the caller has no root of its own. Env override wins outright
 * (that is tier 2 of the ladder and the escape hatch every bin already honours); otherwise the
 * search is the most complete of the shipped orders — coordination worktree siblings first, then
 * the repo toplevel (a single-agent run commits its record in-tree), then the cwd.
 *
 * Each ADOPTING bin keeps its own root derivation; this is for `safe-resolve.mjs` and for prose,
 * which have to find the record from wherever the agent is standing.
 */
export function findRecordRoot({ cwd = process.cwd(), env = process.env, io = DEFAULT_IO, git = DEFAULT_GIT, cli = {} } = {}) {
  if (cli.root) return { root: path.resolve(cli.root), tier: "cli", candidates: [path.resolve(cli.root)] };
  const fromEnv = firstEnv(env, WORKTREE_ENV_KEYS);
  if (fromEnv) return { root: path.resolve(fromEnv.value), tier: "env", env_key: fromEnv.key, candidates: [path.resolve(fromEnv.value)] };
  const { top, mainCloneDir } = repoPaths({ cwd, git });
  const candidates = [...coordinationWorktrees(mainCloneDir), top, cwd]
    .filter((p, i, a) => a.indexOf(p) === i);
  for (const c of candidates) {
    if (!io.exists(c)) continue;
    if (probeRecordDirs(c, { io }).present.length) return { root: c, tier: "probe", candidates };
  }
  return { root: top, tier: "probe", candidates };
}

/** Coordination branch: cli → env (`SAFE_BRANCH`) → declaration (`safe.branch`) → the `safe` default. */
export function resolveCoordinationBranch({ cli = {}, env = process.env, declaration = null } = {}) {
  if (typeof cli.branch === "string" && cli.branch.trim()) return { branch: cli.branch.trim(), tier: "cli" };
  const fromEnv = firstEnv(env, BRANCH_ENV_KEYS);
  if (fromEnv) return { branch: fromEnv.value, tier: "env", env_key: fromEnv.key };
  if (declaration && declaration.branch) return { branch: declaration.branch, tier: "declaration" };
  return { branch: DEFAULT_COORDINATION_BRANCH, tier: "default" };
}

function isWriteIntent(intent) { return intent === "write" || intent === "start"; }

/**
 * THE resolver. Give it an intent and (optionally) a root; get back the record dir, the coordination
 * branch, which tier decided, what is actually on disk, and — when the intent refuses the state —
 * a structured error carrying the verbatim migrate hint. It never terminates the process and never
 * writes to a stream: `warnings` and `error` are DATA, and the caller renders them.
 *
 * Options
 *   intent       "write" | "start" | "read" | "migrate"  (required)
 *   root         the directory the record sits IN; omit to run `findRecordRoot`
 *   cwd          where the `field-config.mjs` spawn runs (repo-root resolution)   [process.cwd()]
 *   cli          { dir, branch, root } — tier 1
 *   env          the environment to read                                          [process.env]
 *   declaration  a pre-read `{ dir, branch }`; pass `false` to skip the spawn entirely
 *   io/git/spawn injectable seams for hermetic fixtures
 */
export function resolveRecordLocation({
  intent,
  root = null,
  cwd = process.cwd(),
  cli = {},
  env = process.env,
  declaration = undefined,
  io = DEFAULT_IO,
  git = DEFAULT_GIT,
  spawn = spawnSync,
  binDir = BIN_DIR,
} = {}) {
  const warnings = [];
  const result = {
    intent,
    ok: false,
    dir: null,
    path: null,
    root: null,
    tier: null,
    root_tier: null,
    branch: DEFAULT_COORDINATION_BRANCH,
    branch_tier: "default",
    present: [],
    declared: null,
    target: CANONICAL_RECORD_DIR,
    warnings,
    error: null,
    migrate_hint: MIGRATE_HINT,
  };
  if (!INTENTS.includes(intent)) {
    result.error = { code: "unknown-intent", message: `unknown intent '${intent}' (expected one of ${INTENTS.join(", ")})` };
    return result;
  }

  // ── tier 3: the declaration, read once and reused for both axes ───────────────────────────────
  let decl = null;
  if (declaration === false) decl = { dir: null, branch: null, errors: [] };
  else if (declaration && typeof declaration === "object") decl = { dir: null, branch: null, errors: [], ...declaration };
  else decl = readDeclaration({ cwd, env, binDir, spawn });
  for (const e of decl.errors || [])
    warnings.push({ code: "declaration-unreadable", message: `field.yml ${e.key} could not be read (${e.message}) — treating it as absent` });
  result.declared = (decl.dir || decl.branch) ? { dir: decl.dir || null, branch: decl.branch || null } : null;

  // ── the branch axis ───────────────────────────────────────────────────────────────────────────
  const branch = resolveCoordinationBranch({ cli, env, declaration: decl });
  result.branch = branch.branch;
  result.branch_tier = branch.tier;

  // ── the root axis ─────────────────────────────────────────────────────────────────────────────
  let rootTier = "caller";
  let rootAbs = root ? path.resolve(root) : null;
  if (!rootAbs) {
    const found = findRecordRoot({ cwd, env, io, git, cli });
    rootAbs = found.root;
    rootTier = found.tier;
  } else if (cli.root && path.resolve(cli.root) === rootAbs) rootTier = "cli";
  else {
    // An adopting bin derives its own root (each keeps today's derivation, byte-for-byte). Credit the
    // env tier anyway when that is demonstrably where the root came from, so the reported ladder is
    // the real one rather than an artefact of who did the resolving.
    const fromEnv = firstEnv(env, WORKTREE_ENV_KEYS);
    if (fromEnv && path.resolve(fromEnv.value) === rootAbs) rootTier = "env";
  }
  result.root = rootAbs;
  result.root_tier = rootTier;

  // ── the dir axis ──────────────────────────────────────────────────────────────────────────────
  const probe = probeRecordDirs(rootAbs, { io });
  result.present = probe.present;
  const probed = probeRecordDirName(probe);
  result.target = decl.dir || CANONICAL_RECORD_DIR;

  const cliDir = normalizeDirName(cli.dir);
  if (cliDir && cliDir.invalid) {
    result.error = { code: "cli-invalid", message: `--dir '${cliDir.invalid}' is not a record dir (expected one of ${RECORD_DIR_NAMES.join(", ")})` };
    return result;
  }

  let dir = null;
  let tier = null;
  if (cliDir) { dir = cliDir; tier = "cli"; }
  else if (decl.dir) { dir = decl.dir; tier = "declaration"; }
  else { dir = probed.dir; tier = rootTier === "env" ? "env" : "probe"; }
  // A flag or an env root that named the location outranks a declaration that merely named the
  // directory — the ladder is about WHO decided, and the axes compose (env names the root, the
  // declaration names the dir inside it).
  // WHO NAMED THE DIRECTORY, captured BEFORE that promotion — and it is `dirTier`, never the
  // promoted `tier`, that every "did something OVERRIDE the probe" question below reads.
  // `tier` answers "what decided the LOCATION (root + dir name)", so it is promoted whenever an env
  // root or a `--root` flag outranks the tier that named the dir. Deriving `overridden` from the
  // PROMOTED value made an exported `SAFE_WORKTREE` — which every Peasant brief in a run exports —
  // silently discard a `field.yml safe.dir` declaration: the half-migrated-selected branch and the
  // declaration-conflict branch both switched off, so a `.ledger`-only repo declaring `.safe`
  // returned ok:true for a `.safe/` that is not on disk and the caller's next mkdir threw an
  // unhandled ENOENT from inside its write lock. Found by rl2 against its own bin, ruled to rl5 by
  // decision 1505; gated by S95/S98 in safe-selftest.mjs, which go red if this is read off `tier`.
  const dirTier = tier;
  if (cli.root && TIER_RANK.cli < TIER_RANK[tier]) tier = "cli";
  else if (rootTier === "env" && TIER_RANK.env < TIER_RANK[tier]) tier = "env";

  const overridden = dirTier === "cli" || dirTier === "declaration";
  // The same question in the three places that NAME the overrider. Read off `tier` this says
  // "--dir" for a record whose dir was named by field.yml and whose ROOT merely came from `--root`.
  const namedBy = dirTier === "cli" ? "--dir" : "field.yml safe.dir";
  const chosenPresent = dir ? probe.present.includes(dir) : false;

  // Nothing on disk at all — every intent needs a record to point at. The BIN phrases this: today's
  // messages differ per bin ("coordination worktree not found at X" vs "run from a repo with .safe/")
  // and reproducing them byte-for-byte is exactly what keeps adoption behaviour-preserving.
  if (!probe.present.length) {
    if (overridden) warnings.push({ code: "override-not-on-disk", message: `${namedBy} names ${dir} but no record directory exists under ${rootAbs}` });
    result.error = { code: "absent", message: `no record directory (${RECORD_DIR_NAMES.join(", ")}) under ${rootAbs}` };
    return result;
  }

  // Half-migrated: BOTH a canonical and a legacy record, or both legacy records. A declaration (or a
  // flag) SELECTS one and the repo resolves — that is the whole value of declaring. With neither, it
  // is a hard error at every intent except `migrate` (decision 1601, tier 5), unchanged from baseline.
  if (probed.conflictCode === "half-migrated" && !overridden) {
    if (intent === "migrate") {
      dir = probed.migrateDir;
      result.ok = true;
      result.dir = dir;
      result.tier = tier;
      result.path = path.join(rootAbs, dir);
      return result;
    }
    result.error = { code: "half-migrated", message: halfMigratedMessage(probed.pair[0], probed.pair[1]) };
    return result;
  }
  if (probed.conflictCode === "half-migrated" && overridden) {
    warnings.push({
      code: "half-migrated-selected",
      message: `${probed.pair[0]} and ${probed.pair[1]} both exist under ${rootAbs} (half-migrated) — ${namedBy} selected ${dir}`,
    });
  }

  // A declaration (or flag) that disagrees with the disk is a CONFLICT, not a fallback.
  if (overridden && !chosenPresent) {
    const actual = probed.dir || probe.present[0];
    const what = namedBy;
    if (isWriteIntent(intent)) {
      const isLegacyOnDisk = LEGACY_RECORD_DIRS.includes(actual) && dir === CANONICAL_RECORD_DIR;
      result.error = {
        code: "declaration-conflict",
        message: `${what} declares ${dir} but ${rootAbs} carries ${probe.present.join(", ")}`
          + (isLegacyOnDisk ? `\n  ${legacyRecordMessage(actual, rootAbs)}` : `\n  resolve manually: correct the declaration, or move the record to ${dir}`),
      };
      return result;
    }
    if (intent === "read") {
      warnings.push({ code: "declaration-conflict", message: `${what} declares ${dir} but ${rootAbs} carries ${probe.present.join(", ")} — reading ${actual}` });
      dir = actual;
      // The declaration did not decide the answer the disk did; say so rather than crediting it.
      tier = rootTier === "env" ? "env" : "probe";
    } else { // migrate: the declaration is the TARGET; the source is whatever is on disk
      warnings.push({ code: "declaration-target", message: `${what} declares ${dir}; migrating from ${actual} under ${rootAbs}` });
      result.target = dir;
      dir = actual;
      tier = rootTier === "env" ? "env" : "probe";
    }
  }

  // Legacy-only. Write/start refuses with the verbatim hint; read resolves it LOUDLY; migrate is the
  // escape hatch and stays silent, so an adopting bin's migrate path is byte-for-byte today's.
  if (LEGACY_RECORD_DIRS.includes(dir)) {
    if (isWriteIntent(intent)) {
      result.error = { code: "legacy-only", message: legacyRecordMessage(dir, rootAbs) };
      return result;
    }
    if (intent === "read") {
      warnings.push({
        code: "legacy-record",
        message: `reading the legacy ${dir}/ record at ${rootAbs} — the safe toolchain writes only ${CANONICAL_RECORD_DIR}/.\n`
          + `  migrate it (one command; git mv, so lock fences and thread history survive):\n`
          + `    ${MIGRATE_HINT}`,
      });
    }
  }

  result.ok = true;
  result.dir = dir;
  result.tier = tier;
  result.path = path.join(rootAbs, dir);
  return result;
}
