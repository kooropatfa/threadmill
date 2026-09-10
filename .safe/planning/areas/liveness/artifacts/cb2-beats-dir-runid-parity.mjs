// cb2 done_when, the BACK-COMPAT half: `bin/lib/beats-dir.mjs` after the per-run key resolves
// BYTE-FOR-BYTE what it resolved before it, for every caller that passes no new option.
//
// It is proved by DIFFING, not by inspection. The pre-change module is materialised out of git and
// imported alongside the current one, and both are driven over the same matrix — every shipped
// caller contract × the three checkouts rl6's conformance drill covers × twelve record states,
// including the malformed ones (`run.json` holding literal `null`, unparseable JSON, a relative
// `local_beats_dir`, a recorded dir that is not there). Every exported function is compared, not just
// the ladder: an added key in a returned object is a diff here.
//
//   node .safe/planning/areas/liveness/artifacts/cb2-beats-dir-runid-parity.mjs
//   CB2_BASE=<sha> node …                       # diff against some other pre-change tree
//   CB2_REPO=/path/to/checkout node …           # any checkout carrying bin/lib
//
// NOT VACUOUS, AND IT SAYS SO OUT LOUD. A harness that only asserts "nothing changed" passes on a
// change that does nothing. PART 3 therefore asserts the OPPOSITE for the same fixture: with two
// records of one repository, `runId` makes the two runs resolve DIFFERENT dirs and makes the current
// module DISAGREE with the pre-change one — the exact disagreement the parity half must not show
// when the option is absent.
//
// This is a one-shot proof of a migration, not a permanent gate: the permanent statement of the fix
// is S88b in safe-selftest.mjs, which asserts the behaviour without needing git history.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WT = process.env.CB2_REPO || path.resolve(HERE, "..", "..", "..", "..", "..");
const LIB = path.join(WT, "skills", "threadmill", "bin", "lib");
const REL = "skills/threadmill/bin/lib/beats-dir.mjs";
const ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb2-parity-")));

let pass = 0, fail = 0;
const results = [];
function check(name, fn) {
  try { fn(); pass++; results.push(`PASS  ${name}`); }
  catch (e) { fail++; results.push(`FAIL  ${name}\n        ${e.message}`); }
}
const ok = (c, what) => { if (!c) throw new Error(what); };

const git = (args, cwd) => spawnSync("git", args, { cwd, encoding: "utf8" });
function mustGit(args, cwd) {
  const r = git(args, cwd);
  if ((r.status ?? 1) !== 0) throw new Error(`git ${args.join(" ")} in ${cwd}: ${(r.stderr || "").trim()}`);
  return (r.stdout || "").trim();
}
function configRepo(d) {
  mustGit(["config", "user.email", "t@t"], d);
  mustGit(["config", "user.name", "t"], d);
  mustGit(["config", "commit.gpgsign", "false"], d);
}

// ── the PRE-CHANGE module, materialised out of git ──────────────────────────────────────────────
// The base is the tree this milestone found: the merge-base with the run branch. Falling back to
// "the commit before the newest one that touched the file" keeps the harness runnable from a
// squashed or rebased history, where the run branch may no longer exist.
function baseRef() {
  if (process.env.CB2_BASE) return process.env.CB2_BASE;
  const mb = git(["merge-base", "HEAD", "run/close-the-books"], WT);
  if ((mb.status ?? 1) === 0 && (mb.stdout || "").trim()) return mb.stdout.trim();
  const shas = mustGit(["log", "--format=%H", "--", REL], WT).split("\n").filter(Boolean);
  if (shas.length < 2) throw new Error(`cannot find a pre-change revision of ${REL} — pass CB2_BASE=<sha>`);
  return shas[1];
}
const BASE = baseRef();
const PRE_DIR = path.join(ROOT, "pre-change-lib");
fs.mkdirSync(PRE_DIR, { recursive: true });
// `beats-dir.mjs` imports `record-location.mjs`; BOTH come from the base tree, so the pre-change
// module is the module that shipped and not a hybrid of two trees.
for (const f of ["beats-dir.mjs", "record-location.mjs"]) {
  const r = git(["show", `${BASE}:skills/threadmill/bin/lib/${f}`], WT);
  if ((r.status ?? 1) !== 0) throw new Error(`git show ${BASE}:…/${f}: ${(r.stderr || "").trim()}`);
  fs.writeFileSync(path.join(PRE_DIR, f), r.stdout);
}
const PRE = await import(pathToFileURL(path.join(PRE_DIR, "beats-dir.mjs")).href);
const NOW = await import(pathToFileURL(path.join(LIB, "beats-dir.mjs")).href);

check("the two modules are genuinely different files — the diff below is not comparing a tree with itself", () => {
  const a = fs.readFileSync(path.join(PRE_DIR, "beats-dir.mjs"), "utf8");
  const b = fs.readFileSync(path.join(LIB, "beats-dir.mjs"), "utf8");
  ok(a !== b, `${REL} at ${BASE.slice(0, 8)} is identical to the working tree — there is no change to prove parity for`);
  ok(/runId/.test(b) && !/runId/.test(a), "the working tree carries the `runId` key and the base does not");
});

// ── the fixture: ONE repository, the three checkouts rl6 covers ─────────────────────────────────
const TMPROOT = path.join(ROOT, "tmp");                 // stands in for /tmp/claude
const MAIN = path.join(ROOT, "par-main");
const WTS = path.join(ROOT, "par-main-worktrees");
const PEASANT = path.join(WTS, "p1-slice");
const COORD = path.join(WTS, "_safe");
fs.mkdirSync(MAIN, { recursive: true });
mustGit(["init", "-q", "-b", "main", "."], MAIN);
configRepo(MAIN);
fs.writeFileSync(path.join(MAIN, "README.md"), "par\n");
mustGit(["add", "README.md"], MAIN);
mustGit(["commit", "-qm", "seed"], MAIN);
fs.mkdirSync(WTS, { recursive: true });
mustGit(["worktree", "add", "-q", "-B", "p1/slice", PEASANT, "HEAD"], MAIN);
mustGit(["worktree", "add", "-q", "-B", "safe", COORD, "HEAD"], MAIN);

const CHECKOUTS = [["main clone", MAIN], ["Peasant worktree", PEASANT], ["coordination worktree", COORD]];
const DIR_A = path.join(ROOT, "run-a-beats");
const DIR_B = path.join(ROOT, "run-b-beats");
const DIR_GONE = path.join(ROOT, "never-created-beats");

function writeRecord(root, dirName, body) {
  fs.mkdirSync(path.join(root, dirName), { recursive: true });
  fs.writeFileSync(path.join(root, dirName, "run.json"), body);
}
function clearRecords() {
  for (const root of [MAIN, PEASANT, COORD])
    for (const d of [".safe", ".ledger", ".agents-hub"]) fs.rmSync(path.join(root, d), { recursive: true, force: true });
  fs.rmSync(path.join(TMPROOT, "safe"), { recursive: true, force: true });
  fs.rmSync(path.join(TMPROOT, "ledger"), { recursive: true, force: true });
}
const rec = (o) => JSON.stringify(o, null, 2);

// ── the record states. Every branch of the record reader has one, including the throwing ones. ──
const SCENARIOS = [
  ["no record anywhere", () => {}, {}],
  ["coordination record, absolute dir",
    () => writeRecord(COORD, ".safe", rec({ run_id: "run-A", local_beats_dir: DIR_A })), {}],
  ["TWO records of one repo: coordination run-A, Peasant run-B", () => {
    writeRecord(COORD, ".safe", rec({ run_id: "run-A", local_beats_dir: DIR_A }));
    writeRecord(PEASANT, ".safe", rec({ run_id: "run-B", local_beats_dir: DIR_B }));
  }, {}],
  ["TWO records, neither declaring a dir", () => {
    writeRecord(COORD, ".safe", rec({ run_id: "run-A" }));
    writeRecord(PEASANT, ".safe", rec({ run_id: "run-B" }));
  }, {}],
  ["record with a RELATIVE local_beats_dir",
    () => writeRecord(COORD, ".safe", rec({ run_id: "run-A", local_beats_dir: "beats/here" })), {}],
  ["record with no local_beats_dir at all",
    () => writeRecord(COORD, ".safe", rec({ run_id: "run-A", base_branch: "main" })), {}],
  ["record with no run_id — the pre-change tree never read one",
    () => writeRecord(COORD, ".safe", rec({ local_beats_dir: DIR_A })), {}],
  ["run.json holding literal null — the property access is the 'no record' path",
    () => writeRecord(COORD, ".safe", "null\n"), {}],
  ["run.json holding a bare number",
    () => writeRecord(COORD, ".safe", "5\n"), {}],
  ["run.json that does not parse",
    () => writeRecord(COORD, ".safe", "{ this is not json\n"), {}],
  ["recorded dir that does not exist (the requireExists fork)",
    () => writeRecord(COORD, ".safe", rec({ run_id: "run-A", local_beats_dir: DIR_GONE })), {}],
  ["a LEGACY .ledger record instead of .safe",
    () => writeRecord(COORD, ".ledger", rec({ run_id: "run-A", local_beats_dir: DIR_A })), {}],
  ["no record, and <root>/ledger/<repo> exists — the derived read-both fork",
    () => fs.mkdirSync(path.join(TMPROOT, "ledger", "par-main"), { recursive: true }), {}],
  ["SAFE_BEATS_DIR set — the env tier outranks a record that also exists",
    () => writeRecord(COORD, ".safe", rec({ run_id: "run-A", local_beats_dir: DIR_A })),
    { SAFE_BEATS_DIR: path.join(ROOT, "forced") }],
  ["LEDGER_BEATS_DIR set — the legacy spelling",
    () => writeRecord(COORD, ".safe", rec({ run_id: "run-A", local_beats_dir: DIR_A })),
    { LEDGER_BEATS_DIR: path.join(ROOT, "forced-legacy") }],
];

// ── the caller contracts, verbatim from the lib header. `roots`/`dirNames` are computed per
// checkout, because that is how the real bins compute them.
function contracts(cwd) {
  const paths = NOW.repoPathsForBeats({ cwd });
  const recordDir = path.join(COORD, ".safe");
  return [
    ["safe-beat  (the union default)", {}],
    ["safe-run   (two roots, any string)", { roots: [paths.top, paths.mainCloneDir], requireAbsolute: false }],
    ["safe-table (the record it resolved, must exist)",
      { roots: [path.dirname(recordDir)], dirNames: [path.basename(recordDir)], requireExists: true, requireAbsolute: false }],
    ["safe-write (runInfo.root only)", { roots: [path.dirname(recordDir)], dirNames: [path.basename(recordDir)] }],
    ["panel-metrics (honours no record)", { honourRecord: false }],
    ["confer     (two roots, no sibling scan)",
      { top: paths.top, mainCloneDir: paths.mainCloneDir, roots: [paths.top, paths.mainCloneDir], requireAbsolute: false }],
    ["safe-resolve (bare, cwd only)", {}],
  ];
}

// Stable stringify: keys SORTED, so an added or renamed field in a returned object is a diff and not
// an ordering accident. `undefined` survives as the string "«undefined»" rather than vanishing.
function stable(v) {
  if (v === undefined) return '"«undefined»"';
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}";
}
function callAll(mod, { cwd, opts, env }) {
  const paths = mod.repoPathsForBeats({ cwd });
  const roots = mod.beatsRecordRoots(paths);
  const base = { cwd, env, ...opts };
  return stable({
    repoPathsForBeats: paths,
    beatsRecordRoots: roots,
    derivedBeatsDir: mod.derivedBeatsDir({ mainCloneDir: paths.mainCloneDir, env }),
    readRecordedBeatsDir_defaults: mod.readRecordedBeatsDir({ roots, ...opts }),
    readRecordedBeatsDir_asPassed: mod.readRecordedBeatsDir({ roots: opts.roots || roots, ...opts }),
    resolveBeatsDir: mod.resolveBeatsDir(base),
    BEATS_ENV_KEYS: mod.BEATS_ENV_KEYS,
  });
}

// ── PART 1: byte-for-byte parity, over the whole matrix ─────────────────────────────────────────
let compared = 0;
const diffs = [];
for (const [label, seed, envExtra] of SCENARIOS) {
  clearRecords();
  seed();
  for (const [ckLabel, cwd] of CHECKOUTS) {
    for (const [cLabel, opts] of contracts(cwd)) {
      const env = { CLAUDE_TMP_ROOT: TMPROOT, ...envExtra };
      const a = callAll(PRE, { cwd, opts, env });
      const b = callAll(NOW, { cwd, opts, env });
      compared++;
      if (a !== b) diffs.push(`${label} · ${ckLabel} · ${cLabel}\n          pre: ${a}\n          now: ${b}`);
    }
  }
}
check("PART 1 · every caller that passes no new option resolves byte-for-byte what it resolved before", () => {
  ok(compared >= 300, `the matrix is NOT vacuous — ${compared} full-output comparisons ran`);
  ok(diffs.length === 0, `${diffs.length} of ${compared} comparisons DIFFER:\n        ` + diffs.slice(0, 6).join("\n        "));
});
check("PART 1b · the matrix actually exercised all three tiers, so parity is not parity-on-one-branch", () => {
  clearRecords();
  const env = { CLAUDE_TMP_ROOT: TMPROOT };
  const seen = new Set();
  seen.add(NOW.resolveBeatsDir({ cwd: MAIN, env }).tier);
  writeRecord(COORD, ".safe", rec({ run_id: "run-A", local_beats_dir: DIR_A }));
  seen.add(NOW.resolveBeatsDir({ cwd: PEASANT, env }).tier);
  seen.add(NOW.resolveBeatsDir({ cwd: MAIN, env: { ...env, SAFE_BEATS_DIR: DIR_B } }).tier);
  for (const t of ["env", "record", "derived"]) ok(seen.has(t), `tier '${t}' was never reached — the matrix misses a branch (saw ${[...seen].join(", ")})`);
});

// ── PART 2: the two-record fixture, both directions — the milestone's `done_when` ────────────────
// TWO CONCURRENT RUNS OF ONE REPOSITORY, in the shape they actually take: run A coordinates from the
// `_safe` worktree, run B is the in-tree record on the main clone. Both sit in the candidate order
// from every checkout — which is exactly why the un-keyed reader cannot tell them apart, and why the
// answer it gives depends on WHICH CHECKOUT is asking rather than on which run is asking.
function seedTwoRuns(declare = true) {
  clearRecords();
  writeRecord(COORD, ".safe", rec(declare ? { run_id: "run-A", local_beats_dir: DIR_A } : { run_id: "run-A", base_branch: "main" }));
  writeRecord(MAIN, ".safe", rec(declare ? { run_id: "run-B", local_beats_dir: DIR_B } : { run_id: "run-B", base_branch: "main" }));
}

check("PART 2 \u00b7 two runs of one repository resolve DIFFERENT dirs when each record declares its own", () => {
  seedTwoRuns(true);
  const env = { CLAUDE_TMP_ROOT: TMPROOT };
  const keyless = new Set();
  for (const [ckLabel, cwd] of CHECKOUTS) {
    const a = NOW.resolveBeatsDir({ cwd, env, runId: "run-A" });
    const b = NOW.resolveBeatsDir({ cwd, env, runId: "run-B" });
    ok(a.dir === DIR_A, `run-A resolved ${a.dir} from the ${ckLabel}, wanted ${DIR_A}`);
    ok(a.tier === "record", `run-A answered from the record tier from the ${ckLabel}, got '${a.tier}'`);
    ok(b.dir === DIR_B, `run-B resolved ${b.dir} from the ${ckLabel}, wanted ${DIR_B}`);
    ok(b.tier === "record", `run-B answered from the record tier from the ${ckLabel}, got '${b.tier}'`);
    ok(a.dir !== b.dir, `the two runs collapsed onto ${a.dir} from the ${ckLabel}`);
    keyless.add(NOW.resolveBeatsDir({ cwd, env }).dir);
  }
  // THE COLLAPSE ITSELF, still reproducible with no key \u2014 which is what makes the lines above a fix
  // rather than a restatement of what already worked. Un-keyed, the answer is a property of the
  // CHECKOUT: the main clone reads its own in-tree record first, a linked worktree reads the
  // coordination record first, so one fleet gets two different beat dirs and neither run can say
  // which one is its own.
  ok(keyless.size > 1,
    `precondition: with no key the three checkouts must still disagree (they all said ${[...keyless][0]})`);
  ok([...keyless].every((d) => d === DIR_A || d === DIR_B),
    `precondition: with no key SOME record still answers from every checkout (got ${[...keyless].join(", ")})`);
});
check("PART 2b · …and the SAME dir when neither record declares one", () => {
  seedTwoRuns(false);
  const env = { CLAUDE_TMP_ROOT: TMPROOT };
  const derived = path.join(TMPROOT, "safe", "par-main");
  for (const [ckLabel, cwd] of CHECKOUTS) {
    const a = NOW.resolveBeatsDir({ cwd, env, runId: "run-A" });
    const b = NOW.resolveBeatsDir({ cwd, env, runId: "run-B" });
    ok(a.dir === derived && b.dir === derived, `undeclared runs must share ${derived} from the ${ckLabel}; got ${a.dir} / ${b.dir}`);
    ok(a.tier === "derived" && b.tier === "derived", `…from the derived tier from the ${ckLabel}; got '${a.tier}' / '${b.tier}'`);
  }
});
check("PART 2c · a run whose record is unreachable falls through to DERIVED, never to another run's dir", () => {
  clearRecords();
  writeRecord(COORD, ".safe", rec({ run_id: "run-A", local_beats_dir: DIR_A }));
  const env = { CLAUDE_TMP_ROOT: TMPROOT };
  const r = NOW.resolveBeatsDir({ cwd: PEASANT, env, runId: "run-C" });
  ok(r.dir !== DIR_A, `run-C was handed run-A's declared dir ${DIR_A} — that IS the collapse`);
  ok(r.tier === "derived", `run-C must land on the derived tier, got '${r.tier}'`);
});
check("PART 2d · a second COPY of the same run still answers — the key skips runs, not roots", () => {
  clearRecords();
  writeRecord(COORD, ".safe", rec({ run_id: "run-A" }));                      // same run, declares nothing
  writeRecord(MAIN, ".safe", rec({ run_id: "run-A", local_beats_dir: DIR_A })); // …the copy that does
  const r = NOW.resolveBeatsDir({ cwd: MAIN, env: { CLAUDE_TMP_ROOT: TMPROOT }, runId: "run-A" });
  ok(r.dir === DIR_A, `the scan stopped at the first copy instead of continuing to the one that declares (got ${r.dir})`);
});
check("PART 2e · an empty or blank runId is NOT a key — it is the absent option", () => {
  clearRecords();
  writeRecord(COORD, ".safe", rec({ run_id: "run-A", local_beats_dir: DIR_A }));
  const env = { CLAUDE_TMP_ROOT: TMPROOT };
  const bare = NOW.resolveBeatsDir({ cwd: MAIN, env });
  for (const blank of [null, undefined, "", "   "]) {
    const r = NOW.resolveBeatsDir({ cwd: MAIN, env, runId: blank });
    ok(stable(r) === stable(bare), `runId=${JSON.stringify(blank)} changed the answer: ${stable(r)} vs ${stable(bare)}`);
  }
});

// ── PART 3: the anti-vacuity statement — with the key, the two modules MUST disagree ─────────────
check("PART 3 · the harness can see a difference: with runId the current module disagrees with the pre-change one", () => {
  seedTwoRuns(true);
  const env = { CLAUDE_TMP_ROOT: TMPROOT };
  let disagreements = 0;
  for (const [, cwd] of CHECKOUTS) {
    const a = stable(PRE.resolveBeatsDir({ cwd, env, runId: "run-B" }));
    const b = stable(NOW.resolveBeatsDir({ cwd, env, runId: "run-B" }));
    if (a !== b) disagreements++;
  }
  ok(disagreements > 0,
    "the pre-change module answered identically for a keyed call from every checkout — either the key does nothing "
    + "or PART 1's comparison is blind, and both readings make this whole harness worthless");
});

// ── report ──────────────────────────────────────────────────────────────────────────────────────
for (const line of results) console.log(line);
console.log(`\ncb2 beats-dir runId parity: ${pass} PASS, ${fail} FAIL · ${compared} full-output comparisons vs ${BASE.slice(0, 8)} (fixtures: ${ROOT})`);
process.exit(fail === 0 ? 0 : 1);
