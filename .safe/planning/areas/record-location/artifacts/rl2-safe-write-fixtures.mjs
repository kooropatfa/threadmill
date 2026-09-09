#!/usr/bin/env node
// rl2-fixtures.mjs — the reproducible drill behind rl2's done_when, plus the parity proof.
// 72 PASS / 0 FAIL at rl2's tip; 73 PASS / 0 FAIL at rl5's, where D1b's RECORDED expectation is
// FLIPPED to the correct one (decision 1505 — rl5 owns the lib and fixed the tier promotion).
// rl5 lifts these shapes into safe-selftest.mjs S93-S98 (decision 1602 §1 claims S93-S99).
//
//   node rl2-fixtures.mjs [<bin dir>] [<baseline ref>]        (KEEP_TMP=1 keeps the fixture dir)
//
// It runs the CHANGED safe-write.mjs and the BASELINE one (read out of git at <baseline ref>, into
// a copy of the bin dir so its relative imports still resolve) against pairs of identically built
// throwaway repos, and diffs them.
//
// F — the three done_when scenarios
//   F1  a repo carrying `safe/<slug>-planning`: a write with NO override dies naming git's own
//       cannot-lock-ref text and the ways out, instead of retrying ten times and blaming a race
//       (baseline, on the same repo, blames the race — asserted, so the fixture proves itself).
//   F2  the SAME repo with field.yml declaring `safe.branch`: the same write succeeds with NO env
//       set, on the DECLARED branch — and SAFE_BRANCH still outranks the declaration.
//   F3  a legacy-only repo: the write still dies with the VERBATIM migrate hint, while `--inbox`
//       succeeds and now names the record dir + the ref and warns that it fell back — where
//       baseline served `.ledger` silently and produced byte-identical output with and without
//       SAFE_BRANCH (decision 1604's verified half, asserted against the baseline binary).
//
// P — parity: absent declaration reproduces today's behaviour, byte for byte
//   Eight invocations across five repo states (healthy `.safe`, legacy-only, half-migrated,
//   `.agents-hub`-only, and the migration itself), normalised for paths/shas/timestamps. Exit
//   status and stdout must be IDENTICAL; no baseline stderr line may be lost; and every ADDED
//   stderr line must be one done_when demands. A third leg re-runs each with `safe.dir` declaring
//   the dir the probe already picks and requires byte-identical output — the same property from the
//   other side.
//
// B/D — what a declaration is allowed to change
//   B1  declaring the BRANCH is an assertion: an unmet one is now audible, and under the bare
//       default a record on the base branch is NOT called a fallback (that layout is supported).
//   D1a a declaration RESOLVES a half-migrated repo the probe must refuse — the value of declaring.
//   D1b the SAME repo with SAFE_WORKTREE exported resolves IDENTICALLY — an env-named root never
//       discards the declaration (was RECORDED as the defect at rl2's tip; fixed by rl5 per 1505).
//   D2  declaring `.safe` on a `.ledger`-only repo refuses the write — and never crashes.
//   D3  the same with no SAFE_WORKTREE: the lib's own declaration-conflict error, with the hint.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Defaults resolve from THIS FILE's own checkout, not from rl2's worktree — that worktree was
// removed at collection and the hardcoded path made the drill unrunnable the moment rl2 finished.
// `<bin dir>` still overrides, and REPO (where the BASELINE binary is read from) follows it.
const SELF_REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..", "..", "..");
const HEAD_BIN = process.argv[2] || path.join(SELF_REPO, "skills", "threadmill", "bin");
const BASELINE_REF = process.argv[3] || "2a6dff0";
const REPO = path.resolve(HEAD_BIN, "..", "..", "..");
const NODE = process.execPath;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rl2-fixtures-"));
const emptyCfg = path.join(tmp, "gitconfig-empty"); fs.writeFileSync(emptyCfg, "");
const emptyHooks = path.join(tmp, "hooks-empty"); fs.mkdirSync(emptyHooks);
process.env.GIT_CONFIG_GLOBAL = emptyCfg;
process.env.GIT_CONFIG_NOSYSTEM = "1";

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log("PASS " + msg); } else { fail++; console.log("FAIL " + msg); } };

function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
const mustGit = (args, cwd) => { const r = git(args, cwd); if (r.code !== 0) throw new Error(`git ${args.join(" ")} in ${cwd}: ${r.err}`); return r.out; };
function configRepo(d) {
  for (const [k, v] of [["user.name", "RL2 Fixture"], ["user.email", "rl2@example.invalid"],
                        ["commit.gpgsign", "false"], ["core.hooksPath", emptyHooks]]) mustGit(["config", k, v], d);
}

// ---- the two binaries under test -------------------------------------------------------------
const baselineBin = path.join(tmp, "baseline-bin");
fs.cpSync(HEAD_BIN, baselineBin, { recursive: true });
{
  const show = spawnSync("git", ["show", `${BASELINE_REF}:skills/threadmill/bin/safe-write.mjs`], { cwd: REPO, encoding: "utf8", maxBuffer: 32e6 });
  if (show.status !== 0) throw new Error("could not read the baseline safe-write.mjs: " + show.stderr);
  fs.writeFileSync(path.join(baselineBin, "safe-write.mjs"), show.stdout);
}
const SW = { head: path.join(HEAD_BIN, "safe-write.mjs"), base: path.join(baselineBin, "safe-write.mjs") };

function sw(which, args, { cwd, env = {} }) {
  const r = spawnSync(NODE, [SW[which], ...args], {
    cwd, encoding: "utf8",
    env: { ...process.env, SAFE_PUSH: "0", AGENT_ID: "rl2", ...env },
  });
  return { code: r.status ?? 1, out: (r.stdout || ""), err: (r.stderr || "") };
}

// ---- fixture builders --------------------------------------------------------------------------
// A repo whose committed record dir is `dir`, cloned once. `worktreeIsClone` mirrors S76's shape:
// the clone itself IS the coordination worktree, so no worktree has to be created.
function recordRepo(tag, dirs) {
  const remote = path.join(tmp, `remote-${tag}.git`);
  mustGit(["init", "-q", "--bare", remote], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote);
  const seed = path.join(tmp, `seed-${tag}`);
  mustGit(["clone", "-q", remote, seed], tmp);
  configRepo(seed);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], seed);
  for (const dir of dirs) {
    fs.mkdirSync(path.join(seed, dir, "locks"), { recursive: true });
    fs.mkdirSync(path.join(seed, dir, "threads"), { recursive: true });
    fs.writeFileSync(path.join(seed, dir, "checklist.md"), "# Roadmap\n");
    fs.writeFileSync(path.join(seed, dir, "run.json"), JSON.stringify({ run_id: "rl2-fixture", base_branch: "main" }, null, 2) + "\n");
    fs.writeFileSync(path.join(seed, dir, "threads", "2026-01-01-0000-x-asks-broadcast-seeded.md"),
      "---\nid: 2026-01-01-0000-x-asks-broadcast-seeded\nopened_by: x\naddressed_to: broadcast\nstatus: open\n"
      + "created: 2026-01-01T00:00:00Z\nupdated: 2026-01-01T00:00:00Z\n---\n\n## x @ 2026-01-01T00:00:00Z\n\nseeded\n");
    mustGit(["add", dir], seed);
  }
  mustGit(["commit", "-q", "-m", `${dirs.join("+")} seed`], seed);
  mustGit(["push", "-q", "origin", "main"], seed);
  const wt = path.join(tmp, `wt-${tag}`);
  mustGit(["clone", "-q", remote, wt], tmp);
  configRepo(wt);
  return { remote, wt, env: { SAFE_WORKTREE: wt } };
}

// A repo that must CREATE its coordination worktree, and that already carries a local
// `safe/<slug>-planning` branch — #41's collision, reproduced.
function collisionRepo(tag, { declareBranch = null } = {}) {
  const remote = path.join(tmp, `remote-${tag}.git`);
  mustGit(["init", "-q", "--bare", remote], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote);
  const clone = path.join(tmp, `clone-${tag}`, "proj");
  fs.mkdirSync(path.dirname(clone), { recursive: true });
  mustGit(["clone", "-q", remote, clone], tmp);
  configRepo(clone);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], clone);
  fs.mkdirSync(path.join(clone, ".safe", "threads"), { recursive: true });
  fs.writeFileSync(path.join(clone, ".safe", "run.json"), JSON.stringify({ run_id: "rl2-collision", base_branch: "main" }, null, 2) + "\n");
  fs.writeFileSync(path.join(clone, ".safe", "checklist.md"), "# Roadmap\n");
  let fy = "safe:\n  push: false\n";
  if (declareBranch) fy += `  branch: ${declareBranch}\n`;
  fs.writeFileSync(path.join(clone, "field.yml"), fy);
  mustGit(["add", ".safe", "field.yml"], clone);
  mustGit(["commit", "-q", "-m", "safe seed"], clone);
  mustGit(["push", "-q", "origin", "main"], clone);
  // THE collision: a LOCAL branch inside the `safe/` namespace, the convention /t-pp itself creates.
  mustGit(["branch", "safe/open-pr-repair-planning", "main"], clone);
  return { remote, clone };
}

// ══ F1 — the collision, with nothing overridden ════════════════════════════════════════════════
{
  const f = collisionRepo("f1");
  const t0 = Date.now();
  const r = sw("head", ["--send", "broadcast", "--topic", "ping", "--message", "hi"],
    { cwd: f.clone, env: { SAFE_BASE: "main" } });
  const ms = Date.now() - t0;
  ok(r.code !== 0, "F1 the write refuses");
  ok(/cannot lock ref/i.test(r.err), "F1 it quotes git's own cannot-lock-ref text");
  ok(r.err.includes("This is NOT a race"), "F1 it says this is not a race");
  ok(r.err.includes("SAFE_BRANCH=safe-record") && r.err.includes("branch: safe-record"),
     "F1 it names both ways out — the env knob AND the field.yml declaration");
  ok(!/concurrent create race did not settle/.test(r.err), "F1 it does NOT report a race");
  ok(ms < 1400, `F1 it dies on the first attempt, not after ten backoffs (${ms}ms)`);
  const baseline = sw("base", ["--send", "broadcast", "--topic", "ping", "--message", "hi"],
    { cwd: collisionRepo("f1b").clone, env: { SAFE_BASE: "main" } });
  ok(/concurrent create race did not settle/.test(baseline.err),
     "F1 baseline: the same repo blamed a race that never happened");
}

// ══ F2 — the declaration alone makes it succeed (no env set) ═══════════════════════════════════
{
  const f = collisionRepo("f2", { declareBranch: "safe-record" });
  const r = sw("head", ["--send", "broadcast", "--topic", "ping", "--message", "hi"],
    { cwd: f.clone, env: { SAFE_BASE: "main" } });
  ok(r.code === 0, "F2 the same write succeeds with field.yml `safe.branch` and NO env: " + r.err);
  ok(git(["rev-parse", "--verify", "--quiet", "refs/heads/safe-record"], f.clone).code === 0,
     "F2 the coordination worktree was created on the DECLARED branch");
  ok(git(["rev-parse", "--verify", "--quiet", "refs/heads/safe"], f.clone).code !== 0,
     "F2 the default name was never created");
  // and the env tier still outranks the declaration (#41's SAFE_BRANCH survives)
  const g = collisionRepo("f2b", { declareBranch: "safe-record" });
  const r2 = sw("head", ["--send", "broadcast", "--topic", "ping", "--message", "hi"],
    { cwd: g.clone, env: { SAFE_BASE: "main", SAFE_BRANCH: "safe-env-wins" } });
  ok(r2.code === 0, "F2 env over declaration: the write succeeds: " + r2.err);
  ok(git(["rev-parse", "--verify", "--quiet", "refs/heads/safe-env-wins"], g.clone).code === 0,
     "F2 SAFE_BRANCH still outranks the declaration (#41's knob survives as the env tier)");
}

// ══ F3 — legacy-only: the write still dies verbatim, the read is now loud ══════════════════════
{
  const f = recordRepo("f3", [".ledger"]);
  const w = sw("head", ["--send", "broadcast", "--topic", "ping", "--message", "hi"], { cwd: f.wt, env: f.env });
  ok(w.code !== 0, "F3 the write still refuses on a legacy-only repo");
  ok(w.err.includes("legacy .ledger/ record found at"), "F3 the die names the legacy dir it found");
  ok(w.err.includes("node ~/.claude/skills/threadmill/bin/safe-write.mjs --migrate-legacy"),
     "F3 the die carries the VERBATIM migrate hint");
  const i = sw("head", ["--inbox", "rl2"], { cwd: f.wt, env: f.env });
  ok(i.code === 0, "F3 --inbox still succeeds (a read MAY resolve legacy): " + i.err);
  ok(/reading \.ledger\/ from /.test(i.err), "F3 --inbox now NAMES the record dir it resolved");
  ok(/\('[0-9a-f]{40}'\)|\('[^']+'\)/.test(i.err), "F3 --inbox now names the REF it resolved");
  ok(i.err.includes("fell back to the legacy .ledger/ record on"), "F3 --inbox warns that it fell back");
  ok(i.err.includes("node ~/.claude/skills/threadmill/bin/safe-write.mjs --migrate-legacy"),
     "F3 the read's warning carries the same verbatim hint");
  const b = sw("base", ["--inbox", "rl2"], { cwd: f.wt, env: f.env });
  ok(b.code === 0 && !/\.ledger/.test(b.err), "F3 baseline: --inbox served .ledger SILENTLY (exit 0, no mention)");
  // the branch-fallback warning: name a branch that does not exist, and the read must say so
  const j = sw("head", ["--inbox", "rl2"], { cwd: f.wt, env: { ...f.env, SAFE_BRANCH: "safe-record" } });
  ok(j.code === 0 && j.err.includes("coordination branch 'safe-record' (SAFE_BRANCH)")
     && j.err.includes("fell back to"),
     "F3 a NAMED coordination branch that carries nothing is reported as a fallback");
  const k = sw("base", ["--inbox", "rl2"], { cwd: f.wt, env: { ...f.env, SAFE_BRANCH: "safe-record" } });
  ok(k.err === b.err, "F3 baseline: the two SAFE_BRANCH runs were byte-identical (decision 1604's verified half)");
}

// ══ PARITY — absent declaration reproduces today's behaviour, byte for byte ════════════════════
const norm = (s, root) => s
  .split(root).join("<ROOT>")
  .replace(/\b[0-9a-f]{40}\b/g, "<SHA>")
  .replace(/\b[0-9a-f]{7,12}\b/g, "<SHORTSHA>")
  .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/g, "<TS>")
  .replace(/\d{4}-\d{2}-\d{2}-\d{4}/g, "<STEM>")
  .replace(/updated=\S+/g, "updated=<AGE>")
  .replace(/rl2-fixtures-[A-Za-z0-9]+/g, "<TMP>");

const SEND = ["--send", "broadcast", "--topic", "ping", "--message", "hi"];
const cases = [
  // `declare`: the dir the probe would pick anyway. A declaration that AGREES with the disk must be
  // a pure no-op — that is the whole "absent declaration = today's behaviour" property, restated
  // from the other side. (Declaring the BRANCH is an assertion, not a no-op — see B1 below; and
  // declaring a dir in a half-migrated repo is DESIGNED to change the answer — see D1.)
  { name: "P1 healthy .safe: a --send write", dirs: [".safe"], declare: ".safe", args: SEND },
  { name: "P2 healthy .safe: --inbox", dirs: [".safe"], declare: ".safe", args: ["--inbox", "rl2"] },
  { name: "P3 healthy .safe: --check-lock on an absent lock", dirs: [".safe"], declare: ".safe", args: ["--check-lock", "nope"] },
  { name: "P4 legacy-only: a --send write refuses", dirs: [".ledger"], declare: ".ledger", args: SEND },
  { name: "P5 legacy-only: --inbox", dirs: [".ledger"], declare: ".ledger", args: ["--inbox", "rl2"] },
  { name: "P6 half-migrated: a --send write refuses", dirs: [".safe", ".ledger"], declare: null, args: SEND },
  { name: "P7 .agents-hub only: a --send write refuses", dirs: [".agents-hub"], declare: ".agents-hub", args: SEND },
  { name: "P8 legacy-only: --migrate-legacy converges the repo", dirs: [".ledger"], declare: ".ledger", args: ["--migrate-legacy"] },
];
let i = 0;
for (const c of cases) {
  const tagB = `p${++i}b`, tagH = `p${i}h`, tagD = `p${i}d`;
  const fb = recordRepo(tagB, c.dirs), fh = recordRepo(tagH, c.dirs);
  const b = sw("base", c.args, { cwd: fb.wt, env: fb.env });
  const h = sw("head", c.args, { cwd: fh.wt, env: fh.env });
  const nb = { code: b.code, out: norm(b.out, fb.wt), err: norm(b.err, fb.wt) };
  const nh = { code: h.code, out: norm(h.out, fh.wt), err: norm(h.err, fh.wt) };
  ok(nb.code === nh.code, `${c.name}: exit status identical (${nb.code})`);
  ok(nb.out === nh.out, `${c.name}: stdout byte-identical`);
  if (nb.out !== nh.out) { console.log("  --- baseline stdout\n" + nb.out + "  --- head stdout\n" + nh.out); }
  const extra = nh.err.split("\n").filter((l) => l && !nb.err.split("\n").includes(l));
  const lost = nb.err.split("\n").filter((l) => l && !nh.err.split("\n").includes(l));
  ok(lost.length === 0, `${c.name}: no baseline stderr line was LOST` + (lost.length ? ": " + JSON.stringify(lost) : ""));
  const mandated = extra.every((l) => /reading .*\/ from |fell back to the legacy|migrate it \(one command|safe-write\.mjs --migrate-legacy/.test(l));
  ok(mandated, `${c.name}: every ADDED stderr line is one done_when demands` + (mandated ? "" : ": " + JSON.stringify(extra)));
  if (extra.length) console.log("  + added: " + JSON.stringify(extra));
  if (!c.declare) continue;
  const fd = recordRepo(tagD, c.dirs);
  fs.writeFileSync(path.join(fd.wt, "field.yml"), `safe:\n  push: false\n  dir: ${c.declare}\n`);
  const d = sw("head", c.args, { cwd: fd.wt, env: fd.env });
  const nd = { code: d.code, out: norm(d.out, fd.wt), err: norm(d.err, fd.wt) };
  const same = nd.code === nh.code && nd.out === nh.out && nd.err === nh.err;
  ok(same, `${c.name}: declaring the dir the probe already picks (${c.declare}) changes NOTHING`);
  if (!same) console.log("  declared-leg code=" + nd.code + "\n  declared err: " + JSON.stringify(nd.err) + "\n  plain    err: " + JSON.stringify(nh.err) + "\n  declared out: " + JSON.stringify(nd.out) + "\n  plain    out: " + JSON.stringify(nh.out));
}

// ══ B1 — declaring the BRANCH is an assertion, and an unmet assertion is now audible ═══════════
{
  const f = recordRepo("b1", [".safe"]);
  fs.writeFileSync(path.join(f.wt, "field.yml"), "safe:\n  push: false\n  branch: safe\n");
  const p = recordRepo("b1p", [".safe"]);
  const plain = sw("head", ["--inbox", "rl2"], { cwd: p.wt, env: p.env });
  const decl = sw("head", ["--inbox", "rl2"], { cwd: f.wt, env: f.env });
  ok(decl.code === 0 && plain.code === 0, "B1 both reads succeed");
  ok(!/coordination branch/.test(plain.err), "B1 under the bare DEFAULT a record on the base branch is not called a fallback");
  ok(/coordination branch 'safe' \(field\.yml safe\.branch\) does not exist in this repo — fell back to/.test(decl.err),
     "B1 a DECLARED branch that does not exist is reported as a fallback: " + decl.err);
}

// ══ D1/D2 — declaration ≠ assertion: it SELECTS in a half-migrated repo, and CONFLICTS on legacy ═
{
  const f = recordRepo("d1", [".safe", ".ledger"]);
  fs.writeFileSync(path.join(f.wt, "field.yml"), "safe:\n  push: false\n  dir: .safe\n");
  const r = sw("head", SEND, { cwd: f.wt, env: { SAFE_BASE: "main" } });   // no SAFE_WORKTREE — the lib's own path
  ok(r.code === 0, "D1a a declaration RESOLVES a half-migrated repo the probe must refuse: " + r.err);
  ok(/half-migrated\) — field\.yml safe\.dir selected \.safe/.test(r.err), "D1a and says which it selected: " + r.err);
  // D1b — THE SAME CASE WITH `SAFE_WORKTREE` SET. rl2 recorded this asserting the WRONG shape,
  // deliberately and labelled RECORDED, because the defect lived in a file rl2 does not own: the lib
  // promoted `tier` to `env` and then derived `overridden` from the promoted value, so the
  // declaration was discarded and this repo refused where D1a resolves. Decision 1505 gave the lib
  // to rl5, which fixed it (`dirTier`, captured before the promotion) — so the expectation is
  // FLIPPED here in the same hand: with an env root, a declaration selects exactly as it does
  // without one. A fixture that still encoded the bug as intended would be audit §4.5 again.
  const f2 = recordRepo("d1b", [".safe", ".ledger"]);
  fs.writeFileSync(path.join(f2.wt, "field.yml"), "safe:\n  push: false\n  dir: .safe\n");
  const r2 = sw("head", SEND, { cwd: f2.wt, env: f2.env });
  ok(r2.code === 0, "D1b SAFE_WORKTREE does not discard the declaration — the write resolves (decision 1505): " + r2.err);
  ok(/half-migrated\) — field\.yml safe\.dir selected \.safe/.test(r2.err),
     "D1b and it names the same selection D1a does, env root or not: " + r2.err);

  const g = recordRepo("d2", [".ledger"]);
  fs.writeFileSync(path.join(g.wt, "field.yml"), "safe:\n  push: false\n  dir: .safe\n");
  const w = sw("head", SEND, { cwd: g.wt, env: g.env });
  ok(w.code !== 0, "D2 declaring .safe on a .ledger-only repo REFUSES the write (declaration ≠ assertion)");
  ok(!/node:fs|ENOENT/.test(w.err), "D2 and it is this bin's own error, never an unhandled ENOENT: " + w.err.slice(0, 300));
  // the same state WITHOUT SAFE_WORKTREE — the lib's own conflict path, unaffected by the tier bug
  const h2 = recordRepo("d3", [".ledger"]);
  fs.writeFileSync(path.join(h2.wt, "field.yml"), "safe:\n  push: false\n  dir: .safe\n");
  const w2 = sw("head", SEND, { cwd: h2.wt, env: { SAFE_BASE: "main" } });
  ok(w2.code !== 0 && /field\.yml safe\.dir declares \.safe but .* carries \.ledger/.test(w2.err),
     "D3 same with no SAFE_WORKTREE: the LIB's own declaration-conflict error fires: " + w2.err);
  ok(w2.err.includes("--migrate-legacy"), "D3 and it carries the migrate hint, because the disk state is legacy");
}

console.log(`\nrl2-fixtures: ${pass}/${pass + fail} PASS, ${fail} FAIL`);
if (!process.env.KEEP_TMP) fs.rmSync(tmp, { recursive: true, force: true });
else console.log("fixtures kept at " + tmp);
process.exit(fail ? 1 : 0);
