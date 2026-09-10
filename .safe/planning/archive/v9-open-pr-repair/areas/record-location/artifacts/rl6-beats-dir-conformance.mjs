// rl6 done_when — THE BEHAVIOURAL GATE bin-architecture.md §5.1 D specifies: the shared beats-dir
// derivation's consumers AGREE. Every bin resolves the SAME directory from the main clone, from a
// linked (Peasant) worktree and from the coordination worktree of ONE run.
//
// THE INVARIANT: one beats dir per RUN, never one per worktree. Fragmenting it is what made working
// agents classify DEAD — a writer keyed on its own checkout wrote to /tmp/claude/safe/<worktree>
// while every reader looked under the repo name, so liveness columns read "—".
//
// This is the half S92b structurally cannot be: S92b sees a MISSING binding, never a binding that is
// present and wrong. Asserts 0 FAIL, never a hardcoded scenario count (counts in this repo have been
// wrong more than once).
//
//   node .safe/planning/areas/record-location/artifacts/rl6-beats-dir-conformance.mjs
//   RL6_REPO=/path/to/checkout node …/rl6-beats-dir-conformance.mjs      # any checkout with bin/lib
//
// NOT VACUOUS, MEASURED. Run against the pre-migration tree (`git archive 2a6dff0` into a temp dir,
// RL6_REPO=<that dir>) this harness goes RED on exactly the two behaviour changes decision 1603 §2
// gates, and on nothing else — 24 PASS / 5 FAIL:
//   safe-run       record tier, from the main clone and from the Peasant worktree. It PASSED from
//                  the coordination worktree, because its old two-root scan happened to have the
//                  record at `top` there — which is precisely the shape of the gap: no sibling scan.
//   panel-metrics  record tier, from all three checkouts. It honoured no recorded dir at all.
// A green run on the migrated tree therefore measures the fix, not the harness.
//
// rl5: lift these into safe-selftest.mjs in the S93-S99 range decision 1602 §1 claims for this area.
// The four bins are observed THROUGH THEIR REAL EFFECTS, not by importing the lib — a harness that
// asserted the lib agrees with itself would pass on the day a bin stopped calling it.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WT = process.env.RL6_REPO || path.resolve(HERE, "..", "..", "..", "..", "..");
const BIN = path.join(WT, "skills", "threadmill", "bin");
const NODE = process.execPath;
const ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "rl6-conf-")));

let pass = 0, fail = 0;
const results = [];
function check(name, fn) {
  try { fn(); pass++; results.push(`PASS  ${name}`); }
  catch (e) { fail++; results.push(`FAIL  ${name}\n        ${e.message}`); }
}
const eq = (a, b, what) => { if (a !== b) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const ok = (c, what) => { if (!c) throw new Error(what); };

// Every spawn runs with the masking env DELETED, never merely overwritten — a harness that exports
// the mask proves nothing about the unset path (audit §4.5, and the same reason S92a exists).
const SCRUB = ["SAFE_BEATS_DIR", "LEDGER_BEATS_DIR", "SAFE_WORKTREE", "LEDGER_WORKTREE",
  "HUB_WORKTREE", "SAFE_BASE", "LEDGER_BASE", "AGENT_ID", "CONTEXT_FILL", "BEACON_FILE"];
function env(extra = {}) {
  const e = { ...process.env };
  for (const k of SCRUB) delete e[k];
  return { ...e, CLAUDE_TMP_ROOT: TMPROOT, ...extra };
}
function bin(name, args, cwd, extra = {}) {
  const r = spawnSync(NODE, [path.join(BIN, name), ...args], { cwd, encoding: "utf8", env: env(extra) });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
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

// ── the fixture: ONE run, three checkouts, the 0103-A record model ──────────────────────────────
// main clone + a Peasant worktree + the coordination worktree that actually holds the record. This
// is the shape every one of these bins is invoked from in a real run.
const TMPROOT = path.join(ROOT, "tmp");            // stands in for /tmp/claude (CLAUDE_TMP_ROOT)
const MAIN = path.join(ROOT, "conf-main");
const WTS = path.join(ROOT, "conf-main-worktrees");
const PEASANT = path.join(WTS, "p1-slice");
const COORD = path.join(WTS, "_safe");
const RUNDIR = path.join(ROOT, "the-runs-own-beats-dir");   // deliberately NOT under TMPROOT/safe

fs.mkdirSync(MAIN, { recursive: true });
mustGit(["init", "-q", "-b", "main", "."], MAIN);
configRepo(MAIN);
fs.writeFileSync(path.join(MAIN, "README.md"), "conf\n");
mustGit(["add", "README.md"], MAIN);
mustGit(["commit", "-qm", "seed"], MAIN);
fs.mkdirSync(WTS, { recursive: true });
mustGit(["worktree", "add", "-q", "-B", "p1/slice", PEASANT, "HEAD"], MAIN);
mustGit(["worktree", "add", "-q", "-B", "safe", COORD, "HEAD"], MAIN);
configRepo(COORD);

const CHECKOUTS = [["main clone", MAIN], ["Peasant worktree", PEASANT], ["coordination worktree", COORD]];
const DERIVED = path.join(TMPROOT, "safe", "conf-main");   // the shared-repo-name answer

// ── PART 1: NO RECORD YET. Every bin must still derive ONE dir — the SHARED repo's name. ────────
// This is the half that broke first: basename(--show-toplevel) is the WORKTREE name, so a Peasant
// minted <root>/safe/p1-slice and its beats were invisible to everyone.
for (const [label, cwd] of CHECKOUTS) {
  check(`derived tier · safe-beat writes to the shared repo dir from the ${label}`, () => {
    const id = `d-beat-${path.basename(cwd)}`;
    eq(bin("safe-beat.mjs", [id, "conformance"], cwd).code, 0, "safe-beat exits 0");
    ok(fs.existsSync(path.join(DERIVED, `${id}.jsonl`)), `beat landed in ${DERIVED}`);
  });
  check(`derived tier · safe-run stamps its beat in the shared repo dir from the ${label}`, () => {
    const id = `d-run-${path.basename(cwd)}`;
    eq(bin("safe-run.mjs", ["conformance", "--", NODE, "-e", ""], cwd, { AGENT_ID: id }).code, 0, "safe-run exits 0");
    ok(fs.existsSync(path.join(DERIVED, `${id}.jsonl`)), `beat landed in ${DERIVED}`);
  });
  check(`derived tier · panel-metrics writes its series to the shared repo dir from the ${label}`, () => {
    const id = `d-metrics-${path.basename(cwd)}`;
    eq(bin("panel-metrics.mjs", ["--report", "--fill", "0.5", "--id", id], cwd).code, 0, "panel-metrics exits 0");
    ok(fs.existsSync(path.join(DERIVED, `${id}.metrics.jsonl`)), `series landed in ${DERIVED}`);
  });
  check(`derived tier · safe-table reports the shared repo dir from the ${label}`, () => {
    const r = bin("safe-table.mjs", ["--json"], cwd);
    eq(r.code, 0, "safe-table exits 0: " + r.err);
    eq(JSON.parse(r.out).beats_dir, DERIVED, "safe-table's beats_dir");
  });
}
check("derived tier · NO per-worktree beats dir was ever minted", () => {
  for (const name of ["p1-slice", "_safe", "conf-main-worktrees"]) {
    ok(!fs.existsSync(path.join(TMPROOT, "safe", name)),
      `${path.join(TMPROOT, "safe", name)} exists — the tier fragmented per worktree`);
  }
});

// ── PART 2: THE RUN RECORDS ITS OWN DIR, in the coordination worktree. It outranks everything. ──
// A Peasant's own .safe/ would be the copy frozen at its fork point, so the coordination record is
// the one that must win from a linked worktree.
fs.mkdirSync(path.join(COORD, ".safe", "agents"), { recursive: true });
fs.writeFileSync(path.join(COORD, ".safe", "run.json"), JSON.stringify(
  { run_id: "rl6-conf", base_branch: "main", local_beats_dir: RUNDIR, threadmill: { session_label: "rl6" } }, null, 2));
fs.writeFileSync(path.join(COORD, ".safe", "agents", "w1-slice.json"), JSON.stringify(
  { id: "w1", slug: "slice", branch: "w1/slice", worktree: null, status: "in_progress" }, null, 2));
mustGit(["add", ".safe"], COORD);
mustGit(["commit", "-qm", "seed the safe"], COORD);

check("the recorded dir does not exist yet — the first WRITER has to create it", () => {
  ok(!fs.existsSync(RUNDIR), `${RUNDIR} already exists; the reader-side case below would be vacuous`);
});

for (const [label, cwd] of CHECKOUTS) {
  check(`record tier · safe-beat honours the run's local_beats_dir from the ${label}`, () => {
    const id = `r-beat-${path.basename(cwd)}`;
    eq(bin("safe-beat.mjs", [id, "conformance"], cwd).code, 0, "safe-beat exits 0");
    ok(fs.existsSync(path.join(RUNDIR, `${id}.jsonl`)), `beat landed in the RUN's dir ${RUNDIR}`);
    ok(!fs.existsSync(path.join(DERIVED, `${id}.jsonl`)), "…and not in the derived dir");
  });
  check(`record tier · safe-run honours the run's local_beats_dir from the ${label}`, () => {
    const id = `r-run-${path.basename(cwd)}`;
    eq(bin("safe-run.mjs", ["conformance", "--", NODE, "-e", ""], cwd, { AGENT_ID: id }).code, 0, "safe-run exits 0");
    ok(fs.existsSync(path.join(RUNDIR, `${id}.jsonl`)), `beat landed in the RUN's dir ${RUNDIR}`);
    ok(!fs.existsSync(path.join(DERIVED, `${id}.jsonl`)), "…and not in the derived dir");
  });
  check(`record tier · panel-metrics honours the run's local_beats_dir from the ${label}`, () => {
    const id = `r-metrics-${path.basename(cwd)}`;
    eq(bin("panel-metrics.mjs", ["--report", "--fill", "0.5", "--id", id], cwd).code, 0, "panel-metrics exits 0");
    ok(fs.existsSync(path.join(RUNDIR, `${id}.metrics.jsonl`)), `series landed in the RUN's dir ${RUNDIR}`);
    ok(!fs.existsSync(path.join(DERIVED, `${id}.metrics.jsonl`)), "…and not in the derived dir");
  });
  check(`record tier · safe-table reports the run's local_beats_dir from the ${label}`, () => {
    const r = bin("safe-table.mjs", ["--json"], cwd);
    eq(r.code, 0, "safe-table exits 0: " + r.err);
    eq(JSON.parse(r.out).beats_dir, RUNDIR, "safe-table's beats_dir");
  });
}

// The reader/writer asymmetry, stated as a case so nobody "fixes" it later: the WRITER creates a
// recorded dir that does not exist; the READER requires existence and would otherwise render every
// liveness column "—". The writers above created RUNDIR, which is exactly what let safe-table agree.
check("writer creates the recorded dir; that is what makes the reader agree", () => {
  ok(fs.existsSync(RUNDIR), "the writers created the recorded dir");
});

// ── PART 3: the env tier still outranks both, and is what safe-beat passes to its child. ────────
check("env tier · SAFE_BEATS_DIR outranks the run's recorded dir, from every checkout", () => {
  const forced = path.join(ROOT, "forced-by-env");
  for (const [label, cwd] of CHECKOUTS) {
    const id = `e-beat-${path.basename(cwd)}`;
    eq(bin("safe-beat.mjs", [id, "conformance"], cwd, { SAFE_BEATS_DIR: forced }).code, 0, `safe-beat exits 0 from the ${label}`);
    ok(fs.existsSync(path.join(forced, `${id}.jsonl`)), `env won from the ${label}`);
  }
});
check("env tier · LEDGER_BEATS_DIR is still honoured as the fallback spelling", () => {
  const forced = path.join(ROOT, "forced-by-legacy-env");
  eq(bin("safe-beat.mjs", ["e-legacy", "conformance"], MAIN, { LEDGER_BEATS_DIR: forced }).code, 0, "safe-beat exits 0");
  ok(fs.existsSync(path.join(forced, "e-legacy.jsonl")), "the legacy spelling still resolves");
});

// ── report ──────────────────────────────────────────────────────────────────────────────────────
for (const line of results) console.log(line);
console.log(`\nrl6 beats-dir conformance: ${pass} PASS, ${fail} FAIL (fixtures: ${ROOT})`);
process.exit(fail === 0 ? 0 : 1);
