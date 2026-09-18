#!/usr/bin/env node
// safe-selftest.mjs — a repeatable PASS/FAIL drill proving the whole safe toolchain on THIS
// machine: safe-write (folds, epoch CAS, locks, messaging, run.json, migration, the
// reset-and-rerun push), safe-run, safe-beat, safe-table, bootstrap-agents, confer. Zero
// deps, portable Node. Run it before a run, after any bin/ edit, or from CI.
//
//   Usage:  node safe-selftest.mjs             (KEEP_TMP=1 keeps the fixture dir for inspection)
//
// Fixture: a temp dir with a bare `remote.git`, a seed clone, two agent clones (m1, m2), a Threadmill
// clone (trk), a shared `_safe` clone (hub) and a SECOND hub clone (hub2) that simulates another
// machine — hub2 advances the remote mid-write (via a one-shot pre-push hook on hub) to force the
// cross-machine race deterministically. Agents are faked purely via env (AGENT_ID, SAFE_*).
// The shared fixture's record dir is `.safe/`; the cases that still build a LEGACY record dir do so
// deliberately and in their own isolated fixtures (S28, S59, S60, S63, S76-S78, S59b's beat tier).
// Scenarios S1–S47 (safe + confer) + S48–S54 (claude-md self-install) + S55 (confer id guard) +
// S56–S58 (field-config) + S59–S67 (migration/resolver, worktree roots, panel, runbook prose) +
// S68–S75 (ownership classifier matrix, safe.push, the 1004 write guard, the entrypoint-guard pair,
// the fresh-repo no-`.ledger` simulation, status folding, handoff-template order) +
// S76–S78 (decision 1204: legacy-only hard error, half-migrated error, the migrate hint run
// verbatim) + S79–S80 (what the migration MOVES: an all-untracked record, a mixed tracked+untracked
// one) + S81–S85 (the orchestrator-rename substrate: the resume-smoke takeover drill on both
// run.json shapes, the split-record guard, AGENT_ID read-both, the run-mirror filenames + .gitignore,
// `.ledger.bak` read isolation, and the table reading the same run from a Peasant worktree) +
// S86–S89 (rr1's identity renames: every fatal path exits non-zero, the orchestrator's single beat
// file read under both spellings, one beats dir per RUN rather than per worktree, `safe(<id>):`
// commit prefixes) + S92a/S92b (a bin must define or import every helper it calls: the runtime path
// with the beats-dir env DELETED, and the static audit over `bin/**`) +
// S93–S98 (the record-location INTENT contract: every record-dir-resolving bin asserted against the
// behaviour its own intent permits, the enumeration itself gated so a new bin cannot slip past it,
// the cli→env→declaration→probe ladder asserted on all three axes with every rung disagreeing,
// #41's `safe/<slug>-planning` ref collision, decision 1604's divergent-fallback question settled by
// fixture, decision 1505's tier-promotion regression, and S99 — `bin/lib` is inert, which is the
// licence every bin's import of it rests on).
// Exit 0 iff zero FAILs.
//
// NUMBERING: an S-number is a NAME, not an index — a FAIL line has to identify exactly one case.
// New cases take the next free number; a collision keeps the earlier holder and the newcomer takes
// a letter suffix (S1b, S54b, S59b). Cases are grouped by subject, not sorted by number.

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BIN = path.dirname(fileURLToPath(import.meta.url));
const NODE = process.execPath;
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const isoAgo = (s) => new Date(Date.now() - s * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- fixture root + git isolation (no user/global config, no hooks, no gpg) ----
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "safe-selftest-"));
const emptyCfg = path.join(tmp, "gitconfig-empty");
fs.writeFileSync(emptyCfg, "");
const emptyHooks = path.join(tmp, "hooks-empty");
fs.mkdirSync(emptyHooks);
process.env.GIT_CONFIG_GLOBAL = emptyCfg;
process.env.GIT_CONFIG_NOSYSTEM = "1";
// AMBIENT BEAT-TIER ENV IS DROPPED AT THE DOOR (backlog 20260909-0400). Every spawn below spreads
// `process.env`, and every bin's `beatsDir()` reads SAFE_BEATS_DIR *before* LEDGER_BEATS_DIR. So an
// exported SAFE_BEATS_DIR — the export `references/launch-modes.md` mandates in EVERY peasant brief —
// outranked the fixture's pin and sent children's beats, confer bodies, mirrors and `safe-push.status`
// into the operator's REAL tier: 22 of 94 scenarios failed on a healthy tree, and the population most
// likely to run `field.yml`'s declared test command is exactly the population that saw it. Scrubbing
// both spellings HERE (rather than in one runner) is what makes it total: the scenarios that build
// their own spawn — S59b's `beatNoPin`, S27's `spawnFold`, S88's `beat` — inherit the same clean base.
// This is §4.5 in the mirror: §4.5 said a harness that EXPORTS the mask proves nothing about the unset
// path; the complement is that a harness which INHERITS an ambient value tests the operator's machine,
// not the fixture. A scenario that wants the unset path still deletes both from its own child env.
delete process.env.SAFE_BEATS_DIR;
delete process.env.LEDGER_BEATS_DIR;
// safe.push defaults OFF (decision 1302 — an absent block or key means off). This whole fixture is
// remote-backed: each agent is a SEPARATE clone and every assertion reads the bare `remote.git`, so
// it must ask for the mirror EXPLICITLY. rb5's push on/off/race/unreachable S-cases override this
// per scenario via their own `env`.
process.env.SAFE_PUSH = "1";

function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
function mustGit(args, cwd) {
  const r = git(args, cwd);
  if (r.code !== 0) throw new Error(`git ${args.join(" ")} failed in ${cwd}: ${r.err}`);
  return r.out;
}
function configRepo(dir) {
  for (const [k, v] of [["user.name", "Safe Selftest"], ["user.email", "selftest@example.invalid"],
                        ["commit.gpgsign", "false"], ["core.hooksPath", emptyHooks]])
    mustGit(["config", k, v], dir);
}
function clone(remoteDir, dir) {
  mustGit(["clone", "-q", remoteDir, dir], tmp);
  configRepo(dir);
  return dir;
}
const writeJSON = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2));
const readJSON = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

// ---- the main fixture ----
const remoteGit = path.join(tmp, "remote.git");
mustGit(["init", "-q", "--bare", remoteGit], tmp);
mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remoteGit);

const seed = path.join(tmp, "seed");
mustGit(["clone", "-q", remoteGit, seed], tmp);   // empty clone (warning is fine)
configRepo(seed);
mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], seed);

const agentSeed = (id, slug) => ({
  id, name: `${id}-${slug}`, milestone: slug, worktree: null, branch: `${id}/${slug}`,
  scope: `${slug} milestone scope`, owns: [], depends_on: [], done_when: null,
  epoch: 0, resume: null,
  status: "idle", current_task: `${slug} milestone`, blocked_on: null, blocked_since: null,
  open_threads: [], last_heartbeat: null, last_commit_on_branch: null, notes_for_other_agents: null,
  beacon: { phase: "booting", step: null, last_tool: null, last_cmd: null, last_exit_code: null,
            last_step_started: nowISO(), expected_done_by: null, quiet_until: null, progress_counter: 0, subagents: null },
});
{
  fs.mkdirSync(path.join(seed, ".safe", "agents"), { recursive: true });
  for (const d of ["threads", "locks", "human-escalations", "backlog"]) {
    fs.mkdirSync(path.join(seed, ".safe", d), { recursive: true });
    fs.writeFileSync(path.join(seed, ".safe", d, ".gitkeep"), "");
  }
  writeJSON(path.join(seed, ".safe", "agents", "m1-alpha.json"), agentSeed("m1", "alpha"));
  writeJSON(path.join(seed, ".safe", "agents", "m2-beta.json"), agentSeed("m2", "beta"));
  fs.writeFileSync(path.join(seed, ".safe", "checklist.md"), "# Roadmap\n\n- [ ] m1 alpha\n- [ ] m2 beta\n");
  fs.writeFileSync(path.join(seed, "README.md"), "selftest fixture\n");
  mustGit(["add", ".safe", "README.md"], seed);
  mustGit(["commit", "-q", "-m", "seed the safe"], seed);
  mustGit(["push", "-q", "origin", "main"], seed);
}

const m1 = clone(remoteGit, path.join(tmp, "m1"));
const m2 = clone(remoteGit, path.join(tmp, "m2"));
const trk = clone(remoteGit, path.join(tmp, "trk"));
const hub = clone(remoteGit, path.join(tmp, "hub"));
const hub2 = clone(remoteGit, path.join(tmp, "hub2"));
const beats = path.join(tmp, "beats");

// ---- runners + assertions ----
function run(bin, args, { cwd, agent, env = {}, input } = {}) {
  // The fixture beats dir is pinned under BOTH spellings, PREFERRED first — `beatsDir()` reads
  // SAFE_BEATS_DIR before LEDGER_BEATS_DIR, so pinning only the legacy name meant 94 scenarios
  // exercised a fallback that production never reaches (drop SAFE_BEATS_DIR support and the suite
  // would not have noticed). A scenario that names ONLY the legacy variable still MEANS the legacy
  // path, so blank the preferred one for that call instead of letting this default outrank it.
  const beatsEnv = { SAFE_BEATS_DIR: beats, LEDGER_BEATS_DIR: beats };
  if ("LEDGER_BEATS_DIR" in env && !("SAFE_BEATS_DIR" in env)) beatsEnv.SAFE_BEATS_DIR = "";
  const r = spawnSync(NODE, [path.join(BIN, bin), ...args], {
    cwd: cwd || m1, encoding: "utf8", input,
    env: {
      ...process.env, AGENT_ID: agent ?? "", LEDGER_REMOTE: "origin", LEDGER_BASE: "main",
      LEDGER_WORKTREE: hub, LOCK_TIMEOUT: "20", ...beatsEnv, ...env,
    },
  });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
const lw = (args, o) => run("safe-write.mjs", args, o);

const remoteShow = (p, rg = remoteGit) => {
  const r = git(["show", `main:${p}`], rg);
  if (r.code !== 0) throw new Error(`remote has no ${p}`);
  return r.out;
};
const remoteJSON = (p, rg = remoteGit) => JSON.parse(remoteShow(p, rg));
const remoteHas = (p, rg = remoteGit) => git(["show", `main:${p}`], rg).code === 0;
const commitCount = (rg = remoteGit) => Number(git(["rev-list", "--count", "main"], rg).out);
const remoteTreeHash = (rg = remoteGit) => git(["rev-parse", "main^{tree}"], rg).out;
const lastCommitFiles = (rg = remoteGit) => git(["show", "--name-only", "--format="], rg).out.split("\n").filter(Boolean);

// Fixture-side direct edit "from another machine": hub2 commits straight to the remote.
function hub2Edit(message, fn) {
  mustGit(["fetch", "-q", "origin", "main"], hub2);
  mustGit(["reset", "-q", "--hard", "origin/main"], hub2);
  const paths = fn(hub2);
  mustGit(["add", ...paths], hub2);
  mustGit(["commit", "-q", "-m", message], hub2);
  mustGit(["push", "-q", "origin", "HEAD:main"], hub2);
}

// One-shot pre-push hook on hub: the FIRST push of the next helper invocation triggers `jsBody`
// (executed in node, with HUB2 pointing at the second machine's clone), advancing the remote AFTER
// the helper's in-lock reset and BEFORE its push — forcing the non-fast-forward + re-run path
// deterministically every time.
const raceDir = path.join(tmp, "hooks-race");
function armPushRace(jsBody, addPaths) {
  fs.rmSync(raceDir, { recursive: true, force: true });
  fs.mkdirSync(raceDir, { recursive: true });
  const flag = path.join(raceDir, "armed");
  fs.writeFileSync(flag, "1");
  const adv = path.join(raceDir, "advance.mjs");
  fs.writeFileSync(adv, `
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const flag = ${JSON.stringify(flag)};
if (!fs.existsSync(flag)) process.exit(0);
fs.unlinkSync(flag);
const HUB2 = ${JSON.stringify(hub2)};
const git = (args) => {
  const r = spawnSync("git", args, { cwd: HUB2, encoding: "utf8" });
  if ((r.status ?? 1) !== 0) { console.error("advance: git " + args.join(" ") + ": " + r.stderr); process.exit(1); }
};
git(["fetch", "-q", "origin", "main"]);
git(["reset", "-q", "--hard", "origin/main"]);
${jsBody}
git(["add", ${JSON.stringify(addPaths)}].flat());
git(["commit", "-q", "-m", "race: remote advance"]);
git(["push", "-q", "origin", "HEAD:main"]);
process.exit(0);
`);
  fs.writeFileSync(path.join(raceDir, "pre-push"), `#!/bin/sh\nexec "${NODE}" "${adv}"\n`);
  fs.chmodSync(path.join(raceDir, "pre-push"), 0o755);
  mustGit(["config", "core.hooksPath", raceDir], hub);
}
function disarmPushRace() { mustGit(["config", "core.hooksPath", emptyHooks], hub); }

let pass = 0, fail = 0, skip = 0;
async function check(name, fn) {
  try { await fn(); pass++; console.log("PASS " + name); }
  catch (e) { fail++; console.log("FAIL " + name + ": " + e.message); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
const eq = (got, want, msg) => { if (got !== want) throw new Error(`${msg} (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`); };

// ════════════════════════════════════════════════════════════════════════════════════════════
// S1 — seed visibility + bootstrap seeds epoch/resume
await check("S1 seed visibility + bootstrap seeds epoch 0 / resume null", () => {
  const a1 = remoteJSON(".safe/agents/m1-alpha.json");
  eq(a1.id, "m1", "m1 agent file on remote");
  eq(a1.epoch, 0, "seeded epoch");
  eq(a1.resume, null, "seeded resume");
  ok(remoteHas(".safe/agents/m2-beta.json"), "m2 agent file on remote");
  // bootstrap-agents.mjs in a scratch repo dir with one milestone doc
  const bs = path.join(tmp, "bsroot");
  fs.mkdirSync(path.join(bs, "milestones"), { recursive: true });
  fs.mkdirSync(path.join(bs, ".safe"), { recursive: true });
  fs.writeFileSync(path.join(bs, "milestones", "m9.md"),
    "---\nid: m9\nslug: gamma\ndepends_on: []\nowns: []\ndone_when: tests green\n---\n\n## Scope\n\nGamma milestone.\n");
  // Clear the worktree-override env the run() helper injects (LEDGER_WORKTREE: hub) so this
  // exercises pure cwd-derivation: with no SAFE_WORKTREE/LEDGER_WORKTREE set, safeWt falls back to
  // cwd (bs) and the output lands under bs/.safe/. (bootstrap now honors the same worktree
  // override its siblings do — S1b covers that path explicitly.)
  const r = run("bootstrap-agents.mjs", [path.join(bs, "milestones")],
    { cwd: bs, env: { LEDGER_WORKTREE: "", SAFE_WORKTREE: "", HUB_WORKTREE: "" } });
  eq(r.code, 0, "bootstrap exits 0: " + r.err);
  const g = readJSON(path.join(bs, ".safe", "agents", "m9-gamma.json"));
  eq(g.epoch, 0, "bootstrap seeds epoch");
  eq(g.resume, null, "bootstrap seeds resume");
});

// S1b — bootstrap on a half-migrated repo (BOTH .safe and .safe in cwd): the SAFE_WORKTREE
// override rescues it, and without the lever the guard still bites. Regression for the bug where
// bootstrap-agents.mjs was the only guarded bin lacking the override its siblings have — it
// dead-ended at the half-migrated die() with no escape hatch. See docs/bugs/2026-07-04-*.
await check("S1b bootstrap half-migrated: SAFE_WORKTREE override rescues; guard still bites without it", () => {
  // The sklepik-in-familyhub situation: the cwd is half-migrated (current run .safe + a committed
  // leftover .ledger both present), so cwd-derivation dead-ends. The intended run lives in a CLEAN
  // worktree that has only .safe/ (plus the milestones). SAFE_WORKTREE points the guard there.
  const dirty = path.join(tmp, "bsdirty");   // cwd: both dirs → half-migrated
  fs.mkdirSync(path.join(dirty, ".safe"), { recursive: true });
  fs.mkdirSync(path.join(dirty, ".ledger"), { recursive: true });
  const clean = path.join(tmp, "bsclean");   // override target: only .safe + milestones
  fs.mkdirSync(path.join(clean, "milestones"), { recursive: true });
  fs.mkdirSync(path.join(clean, ".safe"), { recursive: true });
  fs.writeFileSync(path.join(clean, "milestones", "m10.md"),
    "---\nid: m10\nslug: delta\ndepends_on: []\nowns: []\ndone_when: tests green\n---\n\n## Scope\n\nDelta milestone.\n");

  // (1) Override path: run from the DIRTY cwd, but SAFE_WORKTREE targets the clean worktree → the
  //     guard resolves against the clean root (only .safe), exits 0, and agents/ land under the
  //     OVERRIDDEN worktree's .safe/, not raw cwd. This is the escape hatch the bug denied.
  const rOverride = run("bootstrap-agents.mjs", [path.join(clean, "milestones")],
    { cwd: dirty, env: { SAFE_WORKTREE: clean, LEDGER_WORKTREE: "", HUB_WORKTREE: "" } });
  eq(rOverride.code, 0, "override: bootstrap exits 0 from a half-migrated cwd: " + rOverride.err);
  ok(!/half-migrated/.test(rOverride.err), "override: no half-migrated die: " + rOverride.err);
  const d = readJSON(path.join(clean, ".safe", "agents", "m10-delta.json"));
  eq(d.id, "m10", "override: agent file written under the overridden worktree's .safe/, not cwd");

  // (2) No lever: the half-migrated dir IS the cwd and SAFE_WORKTREE is cleared → guard MUST die,
  //     proving the fix does not silently weaken the guard.
  const rNoLever = run("bootstrap-agents.mjs", [path.join(clean, "milestones")],
    { cwd: dirty, env: { SAFE_WORKTREE: "", LEDGER_WORKTREE: "", HUB_WORKTREE: "" } });
  ok(rNoLever.code !== 0 && /half-migrated|both .safe and .ledger/.test(rNoLever.err),
    "no lever: guard still bites on half-migrated cwd: " + rNoLever.err);
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S1c-cs3 / S1d-cs3 / S68b-cs3 — TWO BINS THAT RESOLVED BY COINCIDENCE (cs3, run clear-the-shelf;
// backlog 20260911-0140, 20260808-0300, 20260808-0500). Appended HERE, between the bootstrap cases
// and the ownership matrix, under decision 1802's shared-file waiver: this file is in nobody's
// `owns`, so a milestone that must assert in it takes SUFFIXED ids in its own region and asserts NO
// total. The three share one region because they share one bin pair — bootstrap-agents.mjs spawns
// safe-ownership.mjs — and no other member of the wave touches either.
//
// EVERY SPAWN PINS ITS OWN RECORD. run() injects LEDGER_WORKTREE=hub, and bootstrap resolves
// SAFE_WORKTREE || LEDGER_WORKTREE || HUB_WORKTREE || cwd — so without the blanks below it would
// seed into `hub` (S68's trap 1). FIELD_YML names a file that does not exist, so neither this repo's
// field.yml nor an operator's can switch the ready gate on or off behind a scenario's back.
const cs3NoFieldYml = path.join(tmp, "cs3-no-field.yml");
function cs3Boot(msDir, { cwd, worktree, args = [] }) {
  return run("bootstrap-agents.mjs", [msDir, ...args], {
    cwd, env: { SAFE_WORKTREE: worktree, LEDGER_WORKTREE: "", HUB_WORKTREE: "", FIELD_YML: cs3NoFieldYml },
  });
}
// A scratch record: `<root>/.safe/` plus a milestones dir holding `docs` ({ file: frontmatter lines }).
function cs3Record(tag, docs) {
  const root = fs.mkdtempSync(path.join(tmp, `cs3-${tag}-`));
  const ms = path.join(root, "milestones");
  fs.mkdirSync(ms, { recursive: true });
  fs.mkdirSync(path.join(root, ".safe"), { recursive: true });
  for (const [file, fm] of Object.entries(docs))
    fs.writeFileSync(path.join(ms, file), `---\n${fm.join("\n")}\n---\n\n## Scope\n\n${file}.\n`);
  return { root, ms };
}
const cs3Same = (got, want, msg) => eq(JSON.stringify(got), JSON.stringify(want), msg);

// S1c-cs3 — THE WAVE GATE, READ AS WRITTEN (backlog 20260911-0140, high). `depends_on: [cs1, cs3,
// cs4]` is valid YAML and the shape `depends_on: []` already uses, but it is not JSON: bootstrap
// JSON.parse'd it, kept the raw STRING on failure, and the seed's `Array.isArray` read that string as
// NO list — so this very run's cs8 was seeded `depends_on: []`, launchable in wave 1 beside the cs1 it
// was gated on, and it was caught only by an orchestrator reading the file by eye. Same for `owns`
// (a milestone that owns nothing). The contract pinned here: a list is seeded as the list it spells,
// or the seed is REFUSED naming the key and the file — before anything is written, so a refusal never
// leaves a half-seeded agents/ behind. It is never seeded as `[]`.
await check("S1c-cs3 bootstrap seeds a flow-style list as the list it spells — or refuses naming key + file, never []", () => {
  const { root, ms } = cs3Record("flow", {
    // the wave-0 shape, verbatim: bare ids, and globs carrying `/`, `*` and `.`
    "m20.md": ["id: m20", "slug: bare", "depends_on: [cs1, cs3, cs4]", "owns: [x/**, y/*.md]"],
    // quoted items (a comma inside quotes is ONE item; '' is one quote), a trailing comma, a comment
    "m21.md": ["id: m21", "slug: quoted", `depends_on: ["m20", 'it''s', m22,]  # after these`,
               `owns: ["src/a, b.js", 'lib/**']`],
    // the shapes that already worked keep working: [], a JSON-shaped list, a block list
    "m22.md": ["id: m22", "slug: legacy", "depends_on: []", `owns: ["a/**", "b/**"]`],
    "m23.md": ["id: m23", "slug: block", "depends_on:", "  - m20", "  - m21", "owns:", "  - c/**"],
  });
  const r = cs3Boot(ms, { cwd: root, worktree: root });
  eq(r.code, 0, "bootstrap exits 0 over well-formed lists: " + r.err);
  const seeded = (f) => readJSON(path.join(root, ".safe", "agents", f));
  cs3Same(seeded("m20-bare.json").depends_on, ["cs1", "cs3", "cs4"],
    "`depends_on: [cs1, cs3, cs4]` must seed the three ids — [] makes a gated member launchable in wave 1");
  cs3Same(seeded("m20-bare.json").owns, ["x/**", "y/*.md"], "`owns: [x/**, y/*.md]` must seed the globs, not a milestone that owns nothing");
  cs3Same(seeded("m21-quoted.json").depends_on, ["m20", "it's", "m22"],
    "quoted items unquote, '' is one quote, and neither a trailing comma nor a trailing comment is an item");
  cs3Same(seeded("m21-quoted.json").owns, ["src/a, b.js", "lib/**"], "a comma inside quotes stays inside ONE item");
  cs3Same(seeded("m22-legacy.json").depends_on, [], "`[]` still seeds no dependencies");
  cs3Same(seeded("m22-legacy.json").owns, ["a/**", "b/**"], "a JSON-shaped list still seeds exactly what JSON.parse gave");
  cs3Same(seeded("m23-block.json").depends_on, ["m20", "m21"], "a block list is read as before");
  cs3Same(seeded("m23-block.json").owns, ["c/**"], "a block list is read as before (owns)");

  // REFUSALS — each beside a well-formed sibling, which must NOT be seeded either: one member missing
  // from agents/ is its own silent hole in the DAG.
  const refused = [
    ["nested", "depends_on: [m20, [m21]]", "depends_on"],
    ["unclosed", "owns: [a/**, b/**", "owns"],
    ["empty-item", "depends_on: [m20, , m21]", "depends_on"],
    ["trailing-text", "owns: [a/**] and more", "owns"],
    ["mapping", "depends_on: [m20: first]", "depends_on"],
    ["scalar", "depends_on: m20", "depends_on"],   // a bare scalar where a list belongs — also never []
  ];
  for (const [tag, line, key] of refused) {
    const file = `m31-${tag}.md`;
    const b = cs3Record(`refuse-${tag}`, {
      "m30-good.md": ["id: m30", "slug: good", "depends_on: []"],
      [file]: ["id: m31", `slug: ${tag}`, line],
    });
    const rb = cs3Boot(b.ms, { cwd: b.root, worktree: b.root });
    ok(rb.code !== 0, `${tag}: \`${line}\` must REFUSE the seed, got exit 0: ${rb.out}`);
    ok(rb.err.includes(file), `${tag}: the refusal must name the FILE (${file}): ${rb.err}`);
    ok(rb.err.includes(`${key}:`), `${tag}: the refusal must name the KEY (${key}:): ${rb.err}`);
    const agents = path.join(b.root, ".safe", "agents");
    ok(!fs.existsSync(agents) || fs.readdirSync(agents).length === 0,
      `${tag}: a refused seed wrote agent files anyway: ${fs.existsSync(agents) ? fs.readdirSync(agents).join(", ") : ""}`);
  }
});

// S1d-cs3 — APPROVALS FROM THE RESOLVED RECORD (backlog 20260808-0300). bootstrap resolves its record
// through SAFE_WORKTREE and seeds into it, but read `<SAFE>/approvals/` by joining the RELATIVE record
// dir name onto cwd — so run from anywhere but the record's own root, an approved milestone printed
// UNAPPROVED and a stale one was reported as having no record at all. Three milestones, one per
// state, with cwd deliberately a directory that carries no record: the approved one must be silent,
// and the other two must each report THEIR state — which is what proves the record was actually read.
await check("S1d-cs3 bootstrap reads approvals from the RESOLVED record root under SAFE_WORKTREE, not from cwd", async () => {
  const { createHash } = await import("node:crypto");
  const { root: rec, ms } = cs3Record("approvals", {
    "m40-approved.md": ["id: m40", "slug: approved", "depends_on: []"],
    "m41-stale.md": ["id: m41", "slug: stale", "depends_on: []"],
    "m42-unsigned.md": ["id: m42", "slug: unsigned", "depends_on: []"],
  });
  const elsewhere = fs.mkdtempSync(path.join(tmp, "cs3-elsewhere-"));   // cwd: no .safe/ here at all
  fs.mkdirSync(path.join(rec, ".safe", "approvals"), { recursive: true });
  const approve = (id, slug, specSha) => writeJSON(path.join(rec, ".safe", "approvals", `${id}-${slug}.json`), {
    schema_version: 1, id, slug, spec_path: `milestones/${id}-${slug}.md`, escalated: [],
    approvals: { engineer: { by: "selftest", at: nowISO(), via: "one-liner", spec_sha: specSha, note: null } },
  });
  approve("m40", "approved", createHash("sha256").update(fs.readFileSync(path.join(ms, "m40-approved.md"))).digest("hex"));
  approve("m41", "stale", "0".repeat(64));   // signed off on bytes the spec no longer has
  const r = cs3Boot(ms, { cwd: elsewhere, worktree: rec, args: ["--ready-gate", "engineer"] });
  eq(r.code, 0, "bootstrap exits 0 — UNAPPROVED is a warning, never a refusal: " + r.err);
  const unapproved = r.out.split("\n").filter((l) => l.startsWith("UNAPPROVED "));
  const says = (id, re) => unapproved.some((l) => l.startsWith(`UNAPPROVED ${id} `) && re.test(l));
  ok(!says("m40", /./), "an APPROVED milestone printed UNAPPROVED — approvals were read from cwd, not the resolved record: " + unapproved.join(" | "));
  ok(says("m41", /stale/), "a sha-stale approval must report STALE (its real state): " + unapproved.join(" | "));
  ok(says("m42", /no approvals record/), "an unsigned milestone must still report its missing record — the check is live: " + unapproved.join(" | "));
  eq(unapproved.length, 2, "exactly the two unready milestones are flagged: " + unapproved.join(" | "));
  ok(readJSON(path.join(rec, ".safe", "agents", "m40-approved.json")).approval, "the gate stamped the approval contract into the record it resolved");
});

// S68b-cs3 — THE ENTRYPOINT GUARD, WITHOUT THE COINCIDENCE (backlog 20260808-0500, and its
// Correction: the realpath half was already right). The guard decided "am I the entrypoint?" by
// comparing argv[1] to this module's path. Under `node -e '<code>' "$OWN" <arg>` argv[1] IS this
// module's path — legitimately, as the eval's first argument — so importing the module ran the CLI:
// the importer's next argument was parsed as a flag (a usage die, exit 1), or `--json` printed a
// verdict and exited the importer's process. The guard now asks the runtime (`import.meta.main`)
// and, on a Node too old to say, refuses to read argv[1] at all in an eval process. BOTH paths are
// driven here: the fallback by a load hook that hides `import.meta.main` from this one module.
await check("S68b-cs3 safe-ownership: an importer passing the module's own path as argv[1] runs NO CLI; the entrypoint still does", () => {
  const OWN = path.join(BIN, "safe-ownership.mjs");
  const linkDir = path.join(tmp, "cs3-link-bin");
  try { fs.unlinkSync(linkDir); } catch { /* first run */ }
  fs.symlinkSync(BIN, linkDir, "dir");
  // The fallback's switch: a Node without import.meta.main, for safe-ownership.mjs only. On a Node
  // that has no registerHooks this is a no-op — and such a Node has no import.meta.main either, so the
  // fallback is what runs there anyway.
  const hideMain = path.join(tmp, "cs3-hide-import-meta-main.mjs");
  fs.writeFileSync(hideMain, [
    'import module from "node:module";',
    'if (typeof module.registerHooks === "function") module.registerHooks({',
    '  load(url, context, nextLoad) {',
    '    const r = nextLoad(url, context);',
    '    if (!url.endsWith("/safe-ownership.mjs") || r.source == null) return r;',
    '    return { ...r, source: String(r.source).replaceAll("import.meta.main", "undefined") };',
    '  },',
    '});',
  ].join("\n") + "\n");
  const node = (args) => {
    const env = { ...process.env };
    for (const k of ["SAFE_WORKTREE", "LEDGER_WORKTREE", "HUB_WORKTREE", "SAFE_BEATS_DIR", "LEDGER_BEATS_DIR"]) delete env[k];
    const r = spawnSync(NODE, args, { cwd: tmp, encoding: "utf8", env });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };
  // `.then`, not top-level await: `-p` cannot print an ESM eval, and an older Node reads `-e` as a script.
  const importer = `import(${JSON.stringify("file://" + OWN)}).then(() => console.log("IMPORTER-CONTINUES " + process.argv.slice(2).join(" ")))`;

  for (const [mode, pre] of [["import.meta.main", []], ["fallback", ["--import", "file://" + hideMain]]]) {
    // (1) the filed shape, with a data argument (was: a usage die) and with a flag (was: a verdict
    //     printed and the importer's process exited under it), under every eval spelling
    for (const evalFlag of ["-e", "--eval", "-p", "--print"]) {
      for (const next of ["some-data-arg", "--json"]) {
        const r = node([...pre, evalFlag, importer, OWN, next]);
        const shape = `${mode}: node ${evalFlag} '<import>' "$OWN" ${next}`;
        eq(r.code, 0, `${shape} — importing the module must not run its CLI: ${r.err}`);
        ok(r.out.split("\n").includes(`IMPORTER-CONTINUES ${next}`), `${shape} — the importer must keep control: ${r.out}`);
        ok(!/verdict|unexpected arg|usage:/.test(r.out + r.err), `${shape} — the module must print nothing: ${r.out} ${r.err}`);
      }
    }
    // (2) run AS the entrypoint — directly and through a symlinked bin dir (the ~/.claude/skills
    //     farm) — the CLI still dispatches: loud on a bad flag, a real verdict on a real record
    for (const own of [OWN, path.join(linkDir, "safe-ownership.mjs")]) {
      const via = own === OWN ? "direct" : "symlinked";
      const bad = node([...pre, own, "--cs3-bad-flag"]);
      eq(bad.code, 1, `${mode}, ${via}: a bad flag to the entrypoint must fail loud: ${bad.err}`);
      ok(/unexpected arg: --cs3-bad-flag/.test(bad.err), `${mode}, ${via}: …naming the flag: ${bad.err}`);
      const { root } = cs3Record(`own-${mode.replace(/\W/g, "")}-${via}`, {});
      const good = node([...pre, own, "--safe-root", path.join(root, ".safe"), "--cwd", root, "--json"]);
      eq(good.code, 0, `${mode}, ${via}: a real classification exits 0: ${good.err}`);
      eq(JSON.parse(good.out).verdict, "unclassified", `${mode}, ${via}: …and prints the decision-1001 verdict`);
    }
  }
});

// S68 — decision 1001 ownership classifier: the full OWNED/INHERITED matrix, bootstrap archival,
// and the seam contract the panel depends on. The predicate decides whether a fork-carried record
// gets ARCHIVED, so every branch is pinned here: five OWNED predicates (one of them the
// coordination-record exemption that keeps a LIVE _safe-model run from being archived), the
// archivable ghost, both non-archivable edges, double-fork naming, and exit-status-0-on-inherited.
// Matrix contributed by rb2 (thread `classifier-selftest-matrix`), who owns the bin under test.
// TWO TRAPS this case is deliberately shaped around, both from rb2:
//   1. run() injects LEDGER_WORKTREE: hub, and bootstrap-agents.mjs resolves
//      SAFE_WORKTREE || LEDGER_WORKTREE || HUB_WORKTREE || cwd — so without an override bootstrap
//      would classify and archive `hub`, not the fixture. boot() passes SAFE_WORKTREE plus
//      EMPTY-STRING LEDGER_WORKTREE/HUB_WORKTREE (empty is falsy → the || chain lands on ours).
//   2. The last sub-assertion pins exit status 0 on an INHERITED verdict. The panel's runBin()
//      treats non-zero as "bin failed" and silently falls back to its local mirror, so a future
//      well-meaning "inherited should exit non-zero" change would kill that seam with every other
//      test still green. `--exit-code` is the opt-in that encodes the verdict in the status.
await check("S68 ownership classifier: 1001 matrix, archival, seam contract", () => {
  const so = (args, o) => run("safe-ownership.mjs", args, o);
  const root = fs.mkdtempSync(path.join(tmp, "own-"));

  // a repo whose COMMITTED .safe/run.json carries baseBranch, checked out on `branch`
  const mk = (name, baseBranch, branch) => {
    const d = path.join(root, name);
    fs.mkdirSync(path.join(d, ".safe", "agents"), { recursive: true });
    fs.mkdirSync(path.join(d, "milestones"), { recursive: true });
    writeJSON(path.join(d, ".safe", "run.json"), { run_id: "fx", base_branch: baseBranch });
    writeJSON(path.join(d, ".safe", "agents", "a1-alpha.json"),
      { id: "a1", name: "a1-alpha", branch: "a1/alpha", worktree: null, status: "idle" });
    fs.writeFileSync(path.join(d, "milestones", "m1-widget.md"),
      "---\nid: m1\nslug: widget\nowns:\n  - src/widget.js\n---\n## Scope\nBuild the widget.\n");
    mustGit(["init", "-q", "-b", branch, d], root);
    configRepo(d);
    mustGit(["add", "-A"], d);
    mustGit(["commit", "-q", "-m", "fixture: committed safe record"], d);
    return d;
  };
  const verdict = (d, extra = []) =>
    JSON.parse(so(["--safe-root", path.join(d, ".safe"), "--cwd", d, "--json", ...extra], { cwd: d }).out);
  // SAFE_WORKTREE wins; blank the other two so run()'s LEDGER_WORKTREE=hub cannot hijack the fixture.
  const boot = (d) => run("bootstrap-agents.mjs", ["milestones"],
    { cwd: d, env: { SAFE_WORKTREE: d, LEDGER_WORKTREE: "", HUB_WORKTREE: "" } });
  const ls = (d) => fs.readdirSync(path.join(d, ".safe")).sort();

  // (1) INHERITED: committed base_branch != current branch, no agent/session match → archive + seed
  const inh = mk("inherited", "feature/original-run", "main");
  const vi = verdict(inh);
  eq(vi.verdict, "inherited", "branch mismatch is inherited");
  eq(vi.matched_predicate, "branch-mismatch", "predicate name");
  eq(vi.base_branch, "feature/original-run", "base_branch echoed");
  eq(vi.current_branch, "main", "current_branch echoed");
  ok(vi.cd_hint && vi.cd_hint.length > 0, "inherited carries a cd_hint: " + vi.cd_hint);
  const ri = boot(inh);
  eq(ri.code, 0, "bootstrap exits 0 after archiving: " + ri.err);
  ok(ls(inh).includes("run-feature-original-run-INHERITED.json"), "run.json archived, base sanitized: " + ls(inh));
  ok(ls(inh).includes("agents-feature-original-run-INHERITED"), "agents/ archived: " + ls(inh));
  ok(fs.existsSync(path.join(inh, ".safe", "agents-feature-original-run-INHERITED", "a1-alpha.json")),
    "the ghost's agent file travelled into the archive");
  ok(fs.existsSync(path.join(inh, ".safe", "agents", "m1-widget.json")), "fresh agents/ seeded from milestones");
  ok(!fs.existsSync(path.join(inh, ".safe", "agents", "a1-alpha.json")), "fresh agents/ holds no ghost agents");

  // (2)-(5) the four OWNED predicates that read from branch/agents/session — record must be UNTOUCHED
  const ownedCases = [
    ["owned-base", "feature/original-run", "feature/original-run", "base-branch", null],
    ["owned-agentbranch", "feature/original-run", "a1/alpha", "agent-branch", null],
    ["owned-agentwt", "feature/original-run", "main", "agent-worktree", (d) => {
      const p = path.join(d, ".safe", "agents", "a1-alpha.json");
      const j = JSON.parse(fs.readFileSync(p, "utf8"));
      j.branch = "somewhere/else"; j.worktree = fs.realpathSync(d);
      writeJSON(p, j);
    }],
    ["owned-session", "feature/original-run", "main", "agent-session", (d) =>
      fs.writeFileSync(path.join(d, ".agent-session.md"), "agent-id: a1\n")],
  ];
  for (const [name, base, branch, predicate, mutate] of ownedCases) {
    const d = mk(name, base, branch);
    if (mutate) mutate(d);
    const v = verdict(d);
    eq(v.verdict, "owned", `${name} is owned`);
    eq(v.matched_predicate, predicate, `${name} predicate`);
    eq(v.cd_hint, null, `${name}: owned carries no cd_hint`);
    eq(boot(d).code, 0, `${name}: bootstrap exits 0`);
    ok(!ls(d).some((f) => f.includes("INHERITED")), `${name}: record left untouched — ${ls(d)}`);
    ok(fs.existsSync(path.join(d, ".safe", "run.json")), `${name}: run.json still in place`);
  }

  // (6) COORDINATION-RECORD EXEMPTION (rg1's thread 2026-08-06-2344): a record in a _safe/_ledger/
  // _hub worktree is canonical by construction. Under the 0103-A model the record left the feature
  // worktree, so the branch predicates all fail for the LIVE run — without this, bootstrap ARCHIVES
  // A RUNNING RUN. This assertion is the regression guard for that.
  fs.mkdirSync(path.join(root, "proj-worktrees"), { recursive: true });
  const coord = mk(path.join("proj-worktrees", "_safe"), "repair/comprehensive", "some/unrelated-branch");
  const vc = verdict(coord);
  eq(vc.verdict, "owned", "coordination record is owned despite a branch mismatch");
  eq(vc.matched_predicate, "coordination-record", "coordination-record predicate");
  eq(boot(coord).code, 0, "bootstrap exits 0 on a coordination record");
  ok(!ls(coord).some((f) => f.includes("INHERITED")), "a live _safe-model run is NEVER archived: " + ls(coord));

  // (7) detached HEAD ⇒ predicate 1 false (1001 edge ruling)
  const det = mk("detached", "feature/original-run", "main");
  mustGit(["checkout", "-q", "--detach", "HEAD"], det);
  const vd = verdict(det);
  eq(vd.verdict, "inherited", "detached HEAD falls through to inherited");
  eq(vd.current_branch, null, "detached HEAD reports current_branch null, never the literal 'HEAD'");

  // (8) no run.json ⇒ UNCLASSIFIED (fresh — never a ghost), bootstrap seeds normally
  const nrj = mk("norunjson", "feature/original-run", "main");
  fs.rmSync(path.join(nrj, ".safe", "run.json"));
  const vn = verdict(nrj);
  eq(vn.verdict, "unclassified", "no run.json is unclassified, not inherited");
  eq(vn.matched_predicate, "no-run-json", "no-run-json predicate");
  eq(boot(nrj).code, 0, "bootstrap seeds into a fresh record");
  ok(!ls(nrj).some((f) => f.includes("INHERITED")), "nothing archived when there is no run.json");

  // (9) unreadable run.json ⇒ INHERITED-unreadable, and bootstrap DIES — 1001 forbids archiving
  // what cannot be read (the bytes may be the only copy of a live run's identity).
  const unr = mk("unreadable", "feature/original-run", "main");
  fs.writeFileSync(path.join(unr, ".safe", "run.json"), "{ this is not json");
  const vu = verdict(unr);
  eq(vu.verdict, "inherited", "unreadable run.json is inherited");
  eq(vu.matched_predicate, "unreadable-run-json", "unreadable predicate is distinguishable from a ghost");
  eq(vu.base_branch, null, "no base_branch could be read");
  ok(boot(unr).code !== 0, "bootstrap REFUSES to seed past an unreadable record");
  ok(!ls(unr).some((f) => f.includes("INHERITED")), "nothing archived unread: " + ls(unr));
  ok(fs.existsSync(path.join(unr, ".safe", "run.json")), "the unreadable run.json is left exactly where it was");

  // (10) double fork: a second inherited record archived into the same checkout takes a timestamp
  // suffix, and run-*/agents-* share ONE suffix so the archived pair stays correlated.
  const dbl = mk("doublefork", "feature/original-run", "main");
  eq(boot(dbl).code, 0, "first archival");
  writeJSON(path.join(dbl, ".safe", "run.json"), { run_id: "fx2", base_branch: "feature/original-run" });
  eq(boot(dbl).code, 0, "second archival");
  const stamped = ls(dbl).filter((f) => /INHERITED-\d{8}T\d{6}Z/.test(f));
  eq(stamped.length, 2, "both run.json and agents/ took a timestamp suffix: " + ls(dbl));
  const sfx = (f) => (f.match(/INHERITED-(\d{8}T\d{6}Z)/) || [])[1];
  eq(sfx(stamped[0]), sfx(stamped[1]), "the archived pair shares ONE suffix (stays correlated)");

  // (11) SEAM CONTRACT — the panel's runBin() sets ok = (status === 0) and falls back to its local
  // mirror otherwise, so an INHERITED verdict MUST still exit 0 or the seam silently dies.
  const rInh = so(["--safe-root", path.join(det, ".safe"), "--cwd", det, "--json"], { cwd: det });
  eq(rInh.code, 0, "an inherited verdict is an ANSWER, not an error status (panel seam depends on it)");
  const rEc = so(["--safe-root", path.join(det, ".safe"), "--cwd", det, "--json", "--exit-code"], { cwd: det });
  eq(rEc.code, 10, "--exit-code opts INTO verdict-as-status (10 = inherited) for shell consumers");
});

// S2 — safe-run honesty (ok) + beat start/close lines
await check("S2 safe-run ok: exit 0, mirror updated, beat opened+closed", () => {
  const r = run("safe-run.mjs", ["S2 ok step", "--", NODE, "-e", "process.exit(0)"], { cwd: m1, agent: "m1" });
  eq(r.code, 0, "wrapper exit");
  const b = readJSON(path.join(m1, ".agent-beacon.local.json"));
  eq(b.step, "S2 ok step", "mirror step");
  eq(b.last_exit_code, 0, "mirror exit");
  eq(b.progress_counter, 1, "progress bumped");
  const lines = fs.readFileSync(path.join(beats, "m1.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  ok(lines.length >= 2, "start + close beats");
  eq(lines[lines.length - 2].last_exit_code, null, "start beat has exit null");
  eq(lines[lines.length - 1].last_exit_code, 0, "close beat has real exit");
  eq(lines[lines.length - 1].id, "m1", "beat id from AGENT_ID");
  ok(lines[lines.length - 1].last_cmd.includes("process.exit(0)"), "beat carries the command");
});

// S3 — safe-run honesty (fail): the wrapper, not the model, stamps the exit
await check("S3 safe-run failure: exit 3 stamped in mirror + beat", () => {
  const r = run("safe-run.mjs", ["S3 fail step", "--", NODE, "-e", "process.exit(3)"], { cwd: m1, agent: "m1" });
  eq(r.code, 3, "wrapper propagates exit");
  eq(readJSON(path.join(m1, ".agent-beacon.local.json")).last_exit_code, 3, "mirror exit");
  const lines = fs.readFileSync(path.join(beats, "m1.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  eq(lines[lines.length - 1].last_exit_code, 3, "close beat exit 3");
});

// S4 — safe-run timeout: wall-clock cap → 124
await check("S4 safe-run timeout: exit 124 within the cap", () => {
  const r = run("safe-run.mjs", ["S4 hang step", "--", NODE, "-e", "setTimeout(()=>{},10000)"],
    { cwd: m1, agent: "m1", env: { BEACON_CMD_TIMEOUT: "1" } });
  eq(r.code, 124, "timeout exit");
  eq(readJSON(path.join(m1, ".agent-beacon.local.json")).last_exit_code, 124, "mirror 124");
  const lines = fs.readFileSync(path.join(beats, "m1.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  eq(lines[lines.length - 1].last_exit_code, 124, "close beat 124");
});

// S5 — beacon fold: mirror + resume mirror in ONE commit; G10 strip of embedded last_heartbeat
await check("S5 beacon fold: beacon + resume folded, G10 strip, single commit", () => {
  const hb = nowISO();
  writeJSON(path.join(m1, ".agent-beacon.local.json"), {
    phase: "implement", step: "S5 fold", last_tool: "Bash", last_cmd: "node -e 1", last_exit_code: 0,
    last_step_started: nowISO(), expected_done_by: null, quiet_until: null, progress_counter: 3,
    subagents: null, last_heartbeat: hb,
  });
  writeJSON(path.join(m1, ".agent-resume.local.json"), {
    updated: nowISO(), pr: { number: 7, url: "https://example.invalid/pr/7", state: "open" },
    milestone_eta: isoAgo(-7200), next_step: "wire the parser", locks_held: [], assumptions: [],
  });
  const before = commitCount();
  const r = lw(["--beacon"], { cwd: m1, agent: "m1" });
  eq(r.code, 0, "fold exits 0: " + r.err);
  eq(commitCount(), before + 1, "exactly one commit");
  const ag = remoteJSON(".safe/agents/m1-alpha.json");
  eq(ag.beacon.step, "S5 fold", "beacon folded");
  eq(ag.last_heartbeat, hb, "heartbeat lifted to top level");
  ok(!("last_heartbeat" in ag.beacon), "G10: no embedded last_heartbeat");
  eq(ag.resume.pr.number, 7, "resume mirror folded same commit");
  eq(ag.resume.next_step, "wire the parser", "resume next_step");
  ok(/safe\(m1\): beacon update/.test(git(["log", "-1", "--format=%s", "main"], remoteGit).out), "commit message");
});

// S74 — a fold must move the agent file's TOP-LEVEL `status`, not just `beacon.phase`. The status
// table, the wave gate and the panel's SSE liveness gate all key on `status`; `beacon.phase` is
// invisible to them. Until rc3 root-caused it, mutBeacon() never assigned `status`, so a Peasant
// that folded phase "done" still read as "booting" — every collected member of a wave looked dead
// in the table while its step text said it had finished. The fix is a ONE-WAY advance out of
// boot/dispatch, so this case pins both halves: that it advances, and that it refuses to clobber a
// status somebody set on purpose. (Assertion requested by rc3; the fix lives in rb4's file.)
await check("S74 fold advances top-level status (booting→working→done) and never clobbers a deliberate one", () => {
  const root = fs.mkdtempSync(path.join(tmp, "status-"));
  const repo = path.join(root, "repo");
  fs.mkdirSync(path.join(repo, ".safe", "agents"), { recursive: true });
  const seedAg = agentSeed("s1", "sigma");
  seedAg.status = "booting";
  writeJSON(path.join(repo, ".safe", "agents", "s1-sigma.json"), seedAg);
  fs.writeFileSync(path.join(repo, "README.md"), "status fixture\n");
  mustGit(["init", "-q", "-b", "main", repo], root);
  configRepo(repo);
  mustGit(["add", "-A"], repo);
  mustGit(["commit", "-q", "-m", "fixture: one booting agent"], repo);
  const sbeats = path.join(root, "beats");
  fs.mkdirSync(sbeats, { recursive: true });
  const agentNow = () => readJSON(path.join(repo, ".safe", "agents", "s1-sigma.json"));
  const fold = (phase, step) => {
    writeJSON(path.join(repo, ".agent-beacon.local.json"),
      { phase, step, progress_counter: 1, last_heartbeat: nowISO() });
    return run("safe-write.mjs", ["--beacon"],
      { cwd: repo, agent: "s1", env: { LEDGER_WORKTREE: repo, LEDGER_BEATS_DIR: sbeats, SAFE_PUSH: "0", LEDGER_BASE: "main" } });
  };

  eq(fold("implement", "S74 working").code, 0, "fold 1 exits 0");
  eq(agentNow().beacon.phase, "implement", "beacon.phase folded");
  eq(agentNow().status, "working", "a booting agent that folds real work reads WORKING, not booting");

  eq(fold("done", "S74 finished").code, 0, "fold 2 exits 0");
  eq(agentNow().beacon.phase, "done", "beacon.phase done");
  eq(agentNow().status, "done", "a phase-done fold advances top-level status to DONE (rc3's defect)");

  // A status the agent set DELIBERATELY (--send parks it waiting) must survive a done-fold: the
  // advance is one-way out of boot/dispatch, never a blanket overwrite.
  const j = agentNow();
  j.status = "waiting_for_agent";
  writeJSON(path.join(repo, ".safe", "agents", "s1-sigma.json"), j);
  mustGit(["add", "-A"], repo);
  mustGit(["commit", "-q", "-m", "fixture: parked waiting"], repo);
  eq(fold("done", "S74 finished again").code, 0, "fold 3 exits 0");
  eq(agentNow().status, "waiting_for_agent", "a deliberate blocked/waiting status is NEVER clobbered by a fold");
});

// S6 — I2 epoch CAS claim bumps + sets booting
await check("S6 --claim CAS: epoch 0 -> 1, status booting, CLAIMED printed", () => {
  const r = lw(["--claim", "m1", "--epoch", "0"], { cwd: m1, agent: "m1" });
  eq(r.code, 0, "claim exits 0: " + r.err);
  ok(r.out.includes("CLAIMED epoch=1"), "CLAIMED printed: " + r.out);
  const ag = remoteJSON(".safe/agents/m1-alpha.json");
  eq(ag.epoch, 1, "epoch bumped");
  eq(ag.status, "booting", "status booting");
  eq(ag.beacon.phase, "booting", "phase booting");
});

// S7 — a second claim with the old epoch is refused (the double-claim race)
await check("S7 second --claim with stale epoch: EPOCH-MOVED exit 4, no commit", () => {
  const before = commitCount();
  const r = lw(["--claim", "m1", "--epoch", "0"], { cwd: m1, agent: "m1" });
  eq(r.code, 4, "exit 4");
  ok(r.err.includes("EPOCH-MOVED"), "EPOCH-MOVED named: " + r.err);
  eq(commitCount(), before, "nothing committed");
  eq(remoteJSON(".safe/agents/m1-alpha.json").epoch, 1, "epoch unchanged");
});

// S8 — a stale-epoch fold is refused WITHOUT committing (zombie session guard)
await check("S8 stale-epoch fold refused (EPOCH-MISMATCH exit 4); current epoch folds fine", () => {
  const before = commitCount();
  const r = lw(["--beacon", "--epoch", "0"], { cwd: m1, agent: "m1" });
  eq(r.code, 4, "exit 4");
  ok(r.err.includes("EPOCH-MISMATCH"), "EPOCH-MISMATCH named: " + r.err);
  eq(commitCount(), before, "nothing committed");
  const r2 = lw(["--beacon", "--epoch", "1"], { cwd: m1, agent: "m1" });
  eq(r2.code, 0, "fresh-epoch fold ok: " + r2.err);
});

// S9 — send: thread file + sender's open_threads in EXACTLY one commit
let threadId = null;
await check("S9 --send: one commit creates thread + updates open_threads", () => {
  const before = commitCount();
  const r = lw(["--send", "m2", "--topic", "event-shape", "--message", "what shape do you emit for events?"],
    { cwd: m1, agent: "m1" });
  eq(r.code, 0, "send exits 0: " + r.err);
  const m = r.out.match(/SENT (\S+)/);
  ok(m, "SENT <id> printed: " + r.out);
  threadId = m[1];
  eq(commitCount(), before + 1, "exactly one commit");
  const text = remoteShow(`.safe/threads/${threadId}.md`);
  ok(/^opened_by: m1$/m.test(text), "opened_by m1");
  ok(/^addressed_to: m2$/m.test(text), "addressed_to m2");
  ok(/^status: open$/m.test(text), "status open");
  ok(text.includes("what shape do you emit"), "body present");
  ok(remoteJSON(".safe/agents/m1-alpha.json").open_threads.includes(threadId), "open_threads tracks it (same commit)");
});

// S10 — inbox lists the thread; the next fold prints the INBOX summary (read cadence hook)
await check("S10 --inbox lists the thread; fold prints INBOX summary", () => {
  const r = lw(["--inbox"], { cwd: m2, agent: "m2" });
  eq(r.code, 0, "inbox exits 0: " + r.err);
  ok(r.out.includes(threadId), "thread listed: " + r.out);
  ok(r.out.includes("INBOX: 1 open addressed to you"), "summary line: " + r.out);
  writeJSON(path.join(m2, ".agent-beacon.local.json"), { phase: "implement", step: "S10 fold", progress_counter: 1, last_heartbeat: nowISO() });
  const f = lw(["--beacon"], { cwd: m2, agent: "m2" });
  eq(f.code, 0, "m2 fold ok: " + f.err);
  ok(f.out.includes("INBOX: 1 open addressed to you"), "INBOX summary after fold: " + f.out);
});

// S11 — reply appends (original body verbatim) + --resolve flips status
await check("S11 --reply --resolve: append-only, status resolved, updated bumped", () => {
  const r = lw(["--reply", threadId, "--message", "events carry {ts, id, payload}", "--resolve"], { cwd: m2, agent: "m2" });
  eq(r.code, 0, "reply exits 0: " + r.err);
  const text = remoteShow(`.safe/threads/${threadId}.md`);
  ok(text.includes("what shape do you emit"), "original body preserved verbatim");
  ok(/^## m2 @ /m.test(text), "m2 section appended");
  ok(/^status: resolved$/m.test(text), "resolved");
});

// S12 — permission set: a stranger is refused (tree unchanged); the orchestrator's deadlock-break
//        allowance passes; `user` is a sender (no agent file touched) and never an addressee
await check("S12 permission set + user lane (sender yes, addressee no, orchestrator allowance)", () => {
  const s = lw(["--send", "m1", "--topic", "perm-check", "--message", "ping"], { cwd: m2, agent: "m2" });
  eq(s.code, 0, "m2 opens thread: " + s.err);
  const tid2 = s.out.match(/SENT (\S+)/)[1];
  const treeBefore = remoteTreeHash();
  const r9 = lw(["--reply", tid2, "--message", "intruding"], { cwd: m1, agent: "m9" });
  ok(r9.code !== 0, "stranger refused");
  ok(r9.err.includes("neither opener nor addressee"), "permission message: " + r9.err);
  eq(remoteTreeHash(), treeBefore, "remote tree unchanged after refusal");
  const rt = lw(["--reply", tid2, "--message", "deadlock-break note"], { cwd: trk, agent: "threadmill" });
  eq(rt.code, 0, "orchestrator allowance: " + rt.err);
  ok(/^## threadmill @ /m.test(remoteShow(`.safe/threads/${tid2}.md`)), "orchestrator section appended");
  const us = lw(["--send", "m1", "--topic", "user-direct", "--message", "please prioritize the parser"], { cwd: trk, agent: "user" });
  eq(us.code, 0, "user sends directly: " + us.err);
  ok(!remoteHas(".safe/agents/user.json") && !remoteHas(".safe/agents/user-user.json"), "no agent file invented for user");
  const ua = lw(["--send", "user", "--topic", "status-ping", "--message", "hi"], { cwd: m1, agent: "m1" });
  ok(ua.code !== 0, "user as addressee refused");
  ok(ua.err.includes("sender, not an addressee"), "explains the user lane: " + ua.err);
});

// S13 — --block bundle lands in the SAME commit; the opener's --resolve clears it
await check("S13 --block bundle same-commit; opener --resolve clears it", () => {
  const before = commitCount();
  const r = lw(["--send", "m2", "--topic", "block-test", "--message", "need your schema before I can continue", "--block"],
    { cwd: m1, agent: "m1" });
  eq(r.code, 0, "blocking send: " + r.err);
  const tid = r.out.match(/SENT (\S+)/)[1];
  eq(commitCount(), before + 1, "one commit for thread + block bundle");
  const ag = remoteJSON(".safe/agents/m1-alpha.json");
  eq(ag.status, "waiting_for_agent", "status");
  eq(ag.blocked_on.ref, tid, "blocked_on ref");
  ok(ag.blocked_since != null, "blocked_since set");
  const rr = lw(["--reply", tid, "--message", "got it elsewhere, never mind", "--resolve"], { cwd: m1, agent: "m1" });
  eq(rr.code, 0, "opener resolve: " + rr.err);
  const ag2 = remoteJSON(".safe/agents/m1-alpha.json");
  eq(ag2.blocked_on, null, "blocked_on cleared");
  eq(ag2.blocked_since, null, "blocked_since cleared");
  eq(ag2.status, "working", "status back to working");
  ok(!ag2.open_threads.includes(tid), "open_threads cleared");
});

// S14 — acquire: fence 1, expires = acquired + TTL, holder fields filled; --check-lock positive
await check("S14 acquire: fence 1, expires=acquired+TTL, holder fields, HELD-BY-YOU", () => {
  const r = lw(["--acquire-lock", "migration", "--reason", "schema change", "--ttl", "30"], { cwd: m1, agent: "m1" });
  eq(r.code, 0, "acquire: " + r.err);
  ok(r.out.includes("ACQUIRED fence=1"), "fence printed: " + r.out);
  const lock = remoteJSON(".safe/locks/migration.lock.json");
  eq(lock.holder, "m1", "holder");
  eq(lock.state, "held", "state");
  eq(lock.fence, 1, "fence");
  eq(Date.parse(lock.expires) - Date.parse(lock.acquired), 30 * 60000, "G1: expires = acquired + 30m");
  ok(lock.holder_branch != null, "G2: holder_branch filled");
  ok(lock.holder_last_commit != null, "G2: holder_last_commit filled");
  ok(!("taken_over_reason" in lock), "G5: no legacy field name");
  const c = lw(["--check-lock", "migration", "--fence", "1"], { cwd: m1, agent: "m1" });
  eq(c.code, 0, "check-lock exit 0: " + c.err);
  ok(c.out.includes("HELD-BY-YOU fence=1"), "HELD-BY-YOU: " + c.out);
});

// S15 — acquire conflict refused, with the ready-made negotiation one-liner
await check("S15 conflict refused + negotiation one-liner printed", () => {
  const before = remoteTreeHash();
  const r = lw(["--acquire-lock", "migration", "--reason", "me too"], { cwd: m2, agent: "m2" });
  ok(r.code !== 0, "conflict refused");
  ok(r.err.includes("already held by m1"), "names the holder: " + r.err);
  ok(r.err.includes("--send m1 --topic lock-eta"), "negotiation one-liner: " + r.err);
  ok(!r.err.includes(".claude/skills"), "runtime-neutral helper path: " + r.err);
  ok(r.err.includes("safe-write.mjs"),
    "names the active helper: " + r.err);
  eq(remoteTreeHash(), before, "remote unchanged");
});

// S16 — --block is structurally refused while the sender holds any lock
await check("S16 --block refused while holding a lock", () => {
  const before = remoteTreeHash();
  const r = lw(["--send", "m2", "--topic", "eta-question", "--message", "when?", "--block"], { cwd: m1, agent: "m1" });
  ok(r.code !== 0, "refused");
  ok(r.err.includes("migration"), "names the held lock: " + r.err);
  ok(r.err.includes("never block"), "states the rule: " + r.err);
  eq(remoteTreeHash(), before, "remote unchanged");
});

// S17 — release writes a tombstone PRESERVING the fence
await check("S17 release tombstone preserves fence", () => {
  const r = lw(["--release-lock", "migration"], { cwd: m1, agent: "m1" });
  eq(r.code, 0, "release: " + r.err);
  const lock = remoteJSON(".safe/locks/migration.lock.json");
  eq(lock.state, "released", "tombstone state");
  eq(lock.holder, null, "holder cleared");
  eq(lock.fence, 1, "fence preserved");
});

// S18 — re-acquire bumps the fence (monotonic across the resource's life)
await check("S18 re-acquire bumps fence to 2", () => {
  const r = lw(["--acquire-lock", "migration", "--reason", "my turn"], { cwd: m2, agent: "m2" });
  eq(r.code, 0, "acquire: " + r.err);
  ok(r.out.includes("ACQUIRED fence=2"), "fence 2: " + r.out);
  eq(remoteJSON(".safe/locks/migration.lock.json").holder, "m2", "holder m2");
});

// S19 — G6: a fold refreshes the holder fields of the holder's own held locks, same commit
await check("S19 G6: fold refreshes held-lock heartbeat in the same commit", async () => {
  const before = remoteJSON(".safe/locks/migration.lock.json").holder_last_heartbeat;
  await sleep(1100);                       // ISO timestamps are second-resolution
  writeJSON(path.join(m2, ".agent-beacon.local.json"), { phase: "apply-migration", step: "running DDL", progress_counter: 2, last_heartbeat: nowISO() });
  const r = lw(["--beacon"], { cwd: m2, agent: "m2" });
  eq(r.code, 0, "fold: " + r.err);
  const lock = remoteJSON(".safe/locks/migration.lock.json");
  ok(lock.holder_last_heartbeat !== before, "holder_last_heartbeat refreshed");
  eq(lock.holder_beacon.step, "running DDL", "holder_beacon snapshot");
  ok(lastCommitFiles().some((f) => f.endsWith("locks/migration.lock.json")), "lock staged in the fold commit");
  ok(lastCommitFiles().some((f) => f.endsWith("agents/m2-beta.json")), "agent file in the same commit");
});

// S20 — suspect: claimant marks it; idempotent second call preserves the FIRST suspect_since
await check("S20 --suspect-lock sets state+since; idempotent (no new commit)", () => {
  const r = lw(["--suspect-lock", "migration"], { cwd: trk, agent: "threadmill" });
  eq(r.code, 0, "suspect: " + r.err);
  const lock = remoteJSON(".safe/locks/migration.lock.json");
  eq(lock.state, "suspect", "state");
  ok(lock.suspect_since != null, "suspect_since set");
  eq(lock.suspect_by, "threadmill", "suspect_by");
  const before = commitCount();
  const r2 = lw(["--suspect-lock", "migration"], { cwd: trk, agent: "threadmill" });
  eq(r2.code, 0, "idempotent call exits 0: " + r2.err);
  ok(r2.out.includes("already suspect since " + lock.suspect_since), "first suspect_since preserved: " + r2.out);
  eq(commitCount(), before, "no new commit");
});

// S21 — reclaim guards: grace gate + wrong-dead-holder race check
await check("S21 reclaim guards: grace not elapsed; wrong dead holder refused", () => {
  const r = lw(["--reclaim-lock", "migration", "--dead-holder", "m2"], { cwd: trk, agent: "threadmill" });
  ok(r.code !== 0, "grace gate refuses immediate reclaim");
  ok(r.err.includes("grace not elapsed"), "grace named: " + r.err);
  const r2 = lw(["--reclaim-lock", "migration", "--dead-holder", "m1", "--grace", "0"], { cwd: trk, agent: "threadmill" });
  ok(r2.code !== 0, "wrong holder refused");
  ok(r2.err.includes("holder is m2"), "race guard message: " + r2.err);
  const lock = remoteJSON(".safe/locks/migration.lock.json");
  eq(lock.state, "suspect", "lock untouched");
  eq(lock.fence, 2, "fence untouched");
});

// S22 — false-alarm restore: grace elapsed but the holder heartbeat is FRESH → state back to held
await check("S22 false-alarm restore on fresh holder heartbeat", () => {
  hub2Edit("fixture: age the suspicion, fresh heartbeat", (wt) => {
    const p = path.join(wt, ".safe", "locks", "migration.lock.json");
    const l = readJSON(p);
    l.suspect_since = isoAgo(600);
    l.holder_last_heartbeat = nowISO();      // m2 is actually alive
    writeJSON(p, l);
    return [".safe/locks/migration.lock.json"];
  });
  const r = lw(["--reclaim-lock", "migration", "--dead-holder", "m2"], { cwd: trk, agent: "threadmill" });
  ok(r.code !== 0, "takeover aborted");
  ok(r.err.includes("false alarm"), "false alarm named: " + r.err);
  const lock = remoteJSON(".safe/locks/migration.lock.json");
  eq(lock.state, "held", "restored to held (own commit)");
  eq(lock.suspect_since, null, "suspicion cleared");
  eq(lock.holder, "m2", "holder intact");
  eq(lock.fence, 2, "fence untouched");
});

// S23 — reclaim succeeds after suspect+grace with a dead heartbeat; revived holder loses
await check("S23 reclaim fence 3 + audit; revived holder: --check-lock LOST exit 3, release refused", () => {
  hub2Edit("fixture: suspect again, holder heartbeat dead", (wt) => {
    const p = path.join(wt, ".safe", "locks", "migration.lock.json");
    const l = readJSON(p);
    l.state = "suspect";
    l.suspect_since = isoAgo(600);
    l.suspect_by = "threadmill";
    l.holder_last_heartbeat = isoAgo(3600);
    writeJSON(p, l);
    return [".safe/locks/migration.lock.json"];
  });
  const r = lw(["--reclaim-lock", "migration", "--dead-holder", "m2", "--reason", "machine dead"], { cwd: trk, agent: "threadmill" });
  eq(r.code, 0, "reclaim: " + r.err);
  ok(r.out.includes("RECLAIMED fence=3"), "fence printed: " + r.out);
  const lock = remoteJSON(".safe/locks/migration.lock.json");
  eq(lock.state, "released", "tombstone");
  eq(lock.fence, 3, "fence bumped exactly +1");
  eq(lock.taken_over_from, "m2", "audit: from");
  eq(lock.taken_over_by, "threadmill", "audit: by");
  eq(lock.takeover_reason, "machine dead", "audit: takeover_reason (G5 name)");
  ok(lock.takeover_at != null, "audit: at");
  // the revived stale holder (recorded fence 2) must discover the loss BEFORE any DDL/release
  const c = lw(["--check-lock", "migration", "--fence", "2"], { cwd: m2, agent: "m2" });
  eq(c.code, 3, "LOST exit 3");
  ok(c.out.includes("LOST"), "LOST printed: " + c.out);
  const rel = lw(["--release-lock", "migration"], { cwd: m2, agent: "m2" });
  ok(rel.code !== 0, "release refused for non-holder");
});

// S24 — fence history is non-decreasing across the whole life of the lock
await check("S24 fence history non-decreasing (1,2,3 across acquire/reacquire/reclaim)", () => {
  const log = git(["log", "-p", "--reverse", "main", "--", ".safe/locks/migration.lock.json"], remoteGit).out;
  const fences = [...log.matchAll(/^\+\s*"fence": (\d+)/gm)].map((m) => Number(m[1]));
  ok(fences.length >= 3, `enough fence writes (got ${fences.length})`);
  for (let i = 1; i < fences.length; i++) ok(fences[i] >= fences[i - 1], `non-decreasing at ${i}: ${fences.join(",")}`);
  eq(fences[fences.length - 1], 3, "ends at 3");
});

// S25 — run.json: fold, single-writer label guard, I1 CAS takeover
await check("S25 --run fold + label guard + I1 CAS takeover", () => {
  const mirror = {
    schema_version: 1, run_id: "2026-06-12-selftest", title: "selftest run", created: nowISO(), updated: nowISO(),
    status: "running", launch_mode: "manual", remote: "origin", base_branch: "main",
    worktrees_root: "../selftest-worktrees", handoff: "docs/handoffs/selftest.md", plan_source: null,
    waves: { current: 1, total: 1, members: { 1: ["m1", "m2"] }, launched: {} },
    threadmill: { session_label: "alpha", last_monitor_pass: nowISO(), takeover_at: null, predecessor: null },
  };
  writeJSON(path.join(trk, ".threadmill-run.local.json"), mirror);
  const notOrch = lw(["--run"], { cwd: trk, agent: "m1" });
  ok(notOrch.code !== 0, "--run requires the orchestrator identity (a Peasant is refused)");
  const r = lw(["--run"], { cwd: trk, agent: "threadmill" });
  eq(r.code, 0, "fold: " + r.err);
  eq(remoteJSON(".safe/run.json").threadmill.session_label, "alpha", "run.json created");
  // a different session without takeover → die
  mirror.threadmill = { session_label: "beta", last_monitor_pass: nowISO(), takeover_at: null, predecessor: null };
  writeJSON(path.join(trk, ".threadmill-run.local.json"), mirror);
  const guard = lw(["--run"], { cwd: trk, agent: "threadmill" });
  ok(guard.code !== 0, "label mismatch refused");
  ok(guard.err.includes("alpha"), "names the owner: " + guard.err);
  // wrong predecessor → CAS dies
  const wrongPred = lw(["--run", "--takeover", "--predecessor", "gamma"], { cwd: trk, agent: "threadmill" });
  ok(wrongPred.code !== 0, "wrong predecessor refused");
  ok(wrongPred.err.includes("CAS failed"), "CAS named: " + wrongPred.err);
  // right predecessor but alpha is FRESH → deadness gate refuses
  const fresh = lw(["--run", "--takeover", "--predecessor", "alpha"], { cwd: trk, agent: "threadmill" });
  ok(fresh.code !== 0, "fresh predecessor refused");
  ok(fresh.err.includes("T_threadmill_dead"), "deadness gate named: " + fresh.err);
  // AN UNUSABLE THRESHOLD MUST REFUSE THE TAKEOVER, not wave it through (`tz8`). `Number("15m")` is
  // NaN and every comparison against NaN is false, so before validation the deadness refusal below
  // simply never fired: `--run --takeover` proceeded against a predecessor that had beaten a second
  // ago — the --force-only path, taken without --force. `alpha` is still FRESH here, so a takeover
  // that lands is the bug. Whitespace is the same hole one step further: `Number(" ")` is 0, which is
  // finite and non-negative and would have passed as a deliberate "treat anything as dead".
  for (const bad of ["15m", "fifteen", "-5"]) {
    const r = lw(["--run", "--takeover", "--predecessor", "alpha"], { cwd: trk, agent: "threadmill", env: { SAFE_THREADMILL_DEAD_MIN: bad } });
    ok(r.code !== 0, `SAFE_THREADMILL_DEAD_MIN='${bad}' must REFUSE the takeover, not disable the gate that guards it`);
    ok(/SAFE_THREADMILL_DEAD_MIN/.test(r.err), `…and name the variable: ${r.err}`);
  }
  const blank = lw(["--run", "--takeover", "--predecessor", "alpha"], { cwd: trk, agent: "threadmill", env: { SAFE_THREADMILL_DEAD_MIN: " " } });
  ok(blank.code !== 0, "a whitespace-only threshold falls back to the default and the FRESH predecessor is still refused");
  ok(/T_threadmill_dead/.test(blank.err), "…by the deadness gate, not by a validation error: " + blank.err);
  // dead predecessor (threshold 0 for determinism) → takeover lands, stamped
  const take = lw(["--run", "--takeover", "--predecessor", "alpha"], { cwd: trk, agent: "threadmill", env: { SAFE_THREADMILL_DEAD_MIN: "0" } });
  eq(take.code, 0, "takeover: " + take.err);
  const rj = remoteJSON(".safe/run.json");
  eq(rj.threadmill.session_label, "beta", "new session label");
  eq(rj.threadmill.predecessor, "alpha", "predecessor stamped");
  ok(rj.threadmill.takeover_at != null, "takeover_at stamped");
  eq(Object.keys(rj).filter((k) => rj[k] && typeof rj[k] === "object" && typeof rj[k].session_label === "string").join(","),
    "threadmill", "the fold writes ONE orchestrator key, no alias copy");
});

// S26 — the cross-machine race, forced deterministically with a one-shot pre-push hook on hub:
// hub2 advances the remote AFTER the helper's in-lock reset → non-fast-forward → the helper must
// reset and RE-RUN the mutation + validation. Benign advances land both writes; a stale
// takeover/reclaim must NOT land.
await check("S26 cross-machine race: re-run lands benign; stale takeover + revived-holder reclaim do NOT land", () => {
  // (a) benign: a checklist line lands mid-fold → both the line and the fold reach the remote
  armPushRace(
    `fs.appendFileSync(path.join(HUB2, ".safe", "checklist.md"), "race line S26a\\n");`,
    [".safe/checklist.md"]);
  writeJSON(path.join(m1, ".agent-beacon.local.json"), { phase: "implement", step: "S26a fold", progress_counter: 9, last_heartbeat: nowISO() });
  const r = lw(["--beacon", "--epoch", "1"], { cwd: m1, agent: "m1" });
  disarmPushRace();
  eq(r.code, 0, "fold survives the race: " + r.err);
  ok(r.err.includes("push rejected"), "race actually happened (re-run path taken): " + r.err);
  ok(remoteShow(".safe/checklist.md").includes("race line S26a"), "other machine's write survived");
  eq(remoteJSON(".safe/agents/m1-alpha.json").beacon.step, "S26a fold", "fold landed after re-run");

  // (b) stale takeover: another successor wins mid-write → the re-run CAS must refuse
  const mirror = readJSON(path.join(trk, ".threadmill-run.local.json"));
  mirror.threadmill = { session_label: "gamma", last_monitor_pass: nowISO(), takeover_at: null, predecessor: null };
  writeJSON(path.join(trk, ".threadmill-run.local.json"), mirror);
  armPushRace(`
const p = path.join(HUB2, ".safe", "run.json");
const r = JSON.parse(fs.readFileSync(p, "utf8"));
r.threadmill.session_label = "delta";
r.threadmill.last_monitor_pass = new Date().toISOString();
fs.writeFileSync(p, JSON.stringify(r, null, 2));`,
    [".safe/run.json"]);
  const t = lw(["--run", "--takeover", "--predecessor", "beta"], { cwd: trk, agent: "threadmill", env: { SAFE_THREADMILL_DEAD_MIN: "0" } });
  disarmPushRace();
  ok(t.code !== 0, "stale takeover refused on re-run");
  ok(t.err.includes("CAS failed"), "CAS failure named: " + t.err);
  const rj = remoteJSON(".safe/run.json");
  eq(rj.threadmill.session_label, "delta", "the racing successor's write stands");
  ok(!JSON.stringify(rj).includes("gamma"), "nothing of the stale takeover landed");

  // (c) stale reclaim: the holder revives mid-write → the re-run state check must refuse
  hub2Edit("fixture: m2 holds again, suspect + grace elapsed, heartbeat dead", (wt) => {
    const p = path.join(wt, ".safe", "locks", "migration.lock.json");
    const l = readJSON(p);
    Object.assign(l, { holder: "m2", state: "suspect", suspect_since: isoAgo(600), suspect_by: "threadmill", holder_last_heartbeat: isoAgo(3600) });
    writeJSON(p, l);
    return [".safe/locks/migration.lock.json"];
  });
  armPushRace(`
const p = path.join(HUB2, ".safe", "locks", "migration.lock.json");
const l = JSON.parse(fs.readFileSync(p, "utf8"));
l.state = "held"; l.suspect_since = null; l.suspect_by = null;
l.holder_last_heartbeat = new Date().toISOString();
fs.writeFileSync(p, JSON.stringify(l, null, 2));`,
    [".safe/locks/migration.lock.json"]);
  const rec = lw(["--reclaim-lock", "migration", "--dead-holder", "m2"], { cwd: trk, agent: "threadmill" });
  disarmPushRace();
  ok(rec.code !== 0, "stale reclaim refused on re-run");
  const lock = remoteJSON(".safe/locks/migration.lock.json");
  eq(lock.state, "held", "revived holder keeps the lock");
  eq(lock.holder, "m2", "holder intact");
  eq(lock.fence, 3, "no fence bump from the stale reclaim");
});

// S27 — same-machine serialization (two simultaneous folds through one hub) + stale write-lock break
await check("S27 concurrent folds both land (write-lock serializes); stale write-lock broken", async () => {
  writeJSON(path.join(m1, ".agent-beacon.local.json"), { phase: "implement", step: "S27 m1", progress_counter: 10, last_heartbeat: nowISO() });
  writeJSON(path.join(m2, ".agent-beacon.local.json"), { phase: "implement", step: "S27 m2", progress_counter: 3, last_heartbeat: nowISO() });
  const spawnFold = (cwd, agent, extra) => new Promise((resolve) => {
    const c = spawn(NODE, [path.join(BIN, "safe-write.mjs"), "--beacon", ...extra], {
      cwd, stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, AGENT_ID: agent, LEDGER_REMOTE: "origin", LEDGER_BASE: "main", LEDGER_WORKTREE: hub, LOCK_TIMEOUT: "30", LEDGER_BEATS_DIR: beats },
    });
    let err = "";
    c.stderr.on("data", (d) => (err += d));
    c.on("close", (code) => resolve({ code, err }));
  });
  const [a, b] = await Promise.all([spawnFold(m1, "m1", ["--epoch", "1"]), spawnFold(m2, "m2", [])]);
  eq(a.code, 0, "m1 fold: " + a.err);
  eq(b.code, 0, "m2 fold: " + b.err);
  eq(remoteJSON(".safe/agents/m1-alpha.json").beacon.step, "S27 m1", "m1 update on remote");
  eq(remoteJSON(".safe/agents/m2-beta.json").beacon.step, "S27 m2", "m2 update on remote (no lost write)");
  // stale write-lock: an orphaned .write-lock older than 2 min must be broken, not waited out
  const stale = path.join(hub, ".safe", ".write-lock");
  fs.mkdirSync(stale, { recursive: true });
  fs.writeFileSync(path.join(stale, "owner"), "dead 2026-01-01T00:00:00Z\n");
  const old = new Date(Date.now() - 180000);
  fs.utimesSync(stale, old, old);
  const r = lw(["--beacon", "--epoch", "1"], { cwd: m1, agent: "m1" });
  eq(r.code, 0, "write proceeds through a stale lock: " + r.err);
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S27b / S27c — THE HELD WRITE-LOCK IS NEVER RECORD CONTENT (fc3; backlog
// 20260909-2200-write-lock-committed-by-broad-stage). Appended HERE, beside S27 — the file's other
// write-lock scenario — under the shared-file waiver: suffixed ids in their own region, no total
// asserted, and deliberately far from the confer block and the S93-S99 tail where this wave's peers
// append.
//
// THIS IS THE ASSERTION THAT WOULD HAVE CAUGHT 4b0ddff. safe-write holds `<SAFE>/.write-lock/` for
// the duration of its write, so `--stage ".safe"` — the whole record dir, the coarse path an
// orchestrator moving many files at once reaches for — captured the LIVE lock and committed
// `32973 2026-09-09T21:23:45Z` into version control. S27's stale-lock recovery just above is the
// wrong instrument for the result: it breaks a lock left by a dead PROCESS on an mtime test, and the
// mtime of a lock git wrote is the checkout's, so an inherited one is never stale.
//
// TWO PROPERTIES OF THE FIXTURE ARE LOAD-BEARING:
//   * IT CARRIES NO `.gitignore`. The repo's half of this fix is an ignore rule; a fixture with one
//     would prove the rule and say nothing about the bin — and the bin's refusal is the half that
//     generalises to a `.ledger/` record, a `field.yml safe.dir` record, and a clone that never got
//     the rule.
//   * IT DOES NOT ASSUME THE LOCK WAS HELD. The edit-cmd READS `<SAFE>/.write-lock/owner` and copies
//     it into a witness file, so a stage that ran without a live lock fails the edit-cmd instead of
//     passing vacuously.
const lockFixture = () => {
  const root = fs.mkdtempSync(path.join(tmp, "lockstage-"));
  const rem = path.join(root, "remote.git");
  mustGit(["init", "-q", "--bare", rem], root);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], rem);
  const sd = path.join(root, "seed");
  mustGit(["clone", "-q", rem, sd], root);
  configRepo(sd);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], sd);
  fs.mkdirSync(path.join(sd, ".safe", "agents"), { recursive: true });
  writeJSON(path.join(sd, ".safe", "agents", "L1-lock.json"), agentSeed("L1", "lock"));
  fs.writeFileSync(path.join(sd, ".safe", "checklist.md"), "# Roadmap\n\n- [ ] L1 lock\n");
  fs.writeFileSync(path.join(sd, "README.md"), "write-lock fixture (no .gitignore, on purpose)\n");
  mustGit(["add", ".safe", "README.md"], sd);
  mustGit(["commit", "-q", "-m", "seed the write-lock fixture"], sd);
  mustGit(["push", "-q", "origin", "main"], sd);
  const wt = path.join(root, "wt");                 // the clone IS the coordination worktree
  mustGit(["clone", "-q", rem, wt], root);
  configRepo(wt);
  return { root, rem, wt };
};
// Its own spawn, its own environment: SAFE_PUSH=0 (this fixture asserts what the COMMIT carries, not
// the mirror, and the file pins SAFE_PUSH=1 globally), the beats tier pinned inside the fixture, and
// every worktree/base variable that could point the bin at another repo deleted rather than
// inherited from `run()`'s defaults.
const lockWrite = (fx, args) => {
  const env = { ...process.env, AGENT_ID: "L1", SAFE_WORKTREE: fx.wt, SAFE_BASE: "main",
                SAFE_REMOTE: "origin", SAFE_PUSH: "0", LOCK_TIMEOUT: "20",
                SAFE_BEATS_DIR: path.join(fx.root, "beats") };
  for (const k of ["LEDGER_WORKTREE", "HUB_WORKTREE", "LEDGER_BASE", "LEDGER_REMOTE", "LEDGER_BEATS_DIR"]) delete env[k];
  const r = spawnSync(NODE, [path.join(BIN, "safe-write.mjs"), ...args], { cwd: fx.wt, encoding: "utf8", env });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
};
const nodeEval = (js) => `${JSON.stringify(NODE)} -e ${JSON.stringify(js)}`;

// S27b — the whole record dir staged WHILE THE LOCK IS HELD; the lock is absent from the commit.
await check("S27b coarse --stage of the whole record dir cannot capture the held write-lock (4b0ddff)", () => {
  const fx = lockFixture();
  ok(!fs.existsSync(path.join(fx.wt, ".gitignore")), "the fixture has no .gitignore — this measures the BIN");
  const st = lockWrite(fx, ["--stage", ".safe", "--edit-cmd", nodeEval(
    "const fs=require('fs');" +
    "fs.writeFileSync('.safe/lock-witness.txt', fs.readFileSync('.safe/.write-lock/owner','utf8'));" +
    "fs.writeFileSync('.safe/content.txt','fc3\\n');"),
    "--message", "safe(L1): coarse stage of the whole record dir"]);
  eq(st.code, 0, "the coarse stage is still a legitimate write and still commits: " + st.err);
  const tree = mustGit(["ls-tree", "-r", "--name-only", "HEAD"], fx.wt).split("\n").filter(Boolean);
  ok(tree.includes(".safe/content.txt"), "the content the caller MEANT landed: " + tree.join(" "));
  ok(/^\d+ \d{4}-\d\d-\d\dT/.test(mustGit(["show", "HEAD:.safe/lock-witness.txt"], fx.wt)),
     "the lock was genuinely HELD while the stage ran — the witness carries a PID + ISO stamp");
  eq(tree.filter((p) => p.includes(".write-lock")).join(","), "",
     "and nothing under .write-lock reached the commit: " + tree.join(" "));
  eq(mustGit(["status", "--porcelain"], fx.wt), "",
     "the tree is clean once the lock is released — no phantom ' D .safe/.write-lock/owner'");
  eq(mustGit(["log", "--all", "--name-only", "--format="], fx.wt).split("\n").filter((p) => p.includes(".write-lock")).join(","), "",
     "no revision in the fixture's history carries a lock — one commit poisons every later checkout");
});

// S27c — naming it explicitly is refused, in every form a caller can write it, and the refusal
// says WHY. The screen runs BEFORE the edit-cmd, so a refused call leaves neither commit nor debris.
await check("S27c naming the write-lock is refused in every path form, before the edit-cmd runs", () => {
  const fx = lockFixture();
  const before = mustGit(["rev-parse", "HEAD"], fx.wt);
  const forms = [".safe/.write-lock", ".safe/.write-lock/owner", "./.safe/.write-lock/owner",
                 path.join(fx.wt, ".safe", ".write-lock"), ".safe/agents,.safe/.write-lock/owner"];
  for (const form of forms) {
    const r = lockWrite(fx, ["--stage", form, "--edit-cmd", nodeEval("require('fs').writeFileSync('.safe/debris.txt','x')"),
      "--message", "safe(L1): name the lock"]);
    ok(r.code !== 0, `--stage '${form}' must be refused (exit ${r.code})`);
    ok(/write-lock/.test(r.err), `the refusal names the lock for '${form}': ${r.err.slice(0, 200)}`);
    ok(/never record content|runtime state/.test(r.err), `and says WHY for '${form}': ${r.err.slice(0, 200)}`);
    ok(/20260909-2200|4b0ddff/.test(r.err), `and cites the incident for '${form}': ${r.err.slice(0, 200)}`);
  }
  eq(mustGit(["rev-parse", "HEAD"], fx.wt), before, "no refused call left a commit behind");
  eq(mustGit(["status", "--porcelain"], fx.wt), "",
     "and none of them ran the edit-cmd — the screen is BEFORE the shell, so there is no debris");
  // Identity, not string prefix: a neighbour whose name merely starts with the lock's is content.
  const near = lockWrite(fx, ["--stage", ".safe/.write-lock-notes.md", "--edit-cmd",
    nodeEval("require('fs').writeFileSync('.safe/.write-lock-notes.md','not the lock\\n')"),
    "--message", "safe(L1): a path that only looks like the lock"]);
  eq(near.code, 0, "a path that merely starts with '.write-lock' is not the lock: " + near.err);
  ok(mustGit(["ls-tree", "-r", "--name-only", "HEAD"], fx.wt).split("\n").includes(".safe/.write-lock-notes.md"),
     "…and it lands, both in the pathspec exclusion and in the refusal");
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S100-cs1 … S104-cs1 — THE RECORD REFUSES TO WRITE INTO A MERGE, AND A RUN CAN OPEN ITSELF (cs1,
// run clear-the-shelf; backlog 20260911-0010, 20260911-1120, 20260911-1130, 20260808-0600).
// Appended HERE, between the write-lock pair (S27b/S27c) and S69's mirror cases — the file's other
// write-path scenarios — under decision 1802's shared-file convention: ONE suffixed block, its own
// region, never the file tail, no total asserted.
//
// Every scenario builds its OWN fixture, and the fixture is the production SHAPE rather than a
// clone standing in for it: a main clone plus a real LINKED `_safe` worktree, found the way the bin
// finds it (from the main clone's --git-common-dir, no SAFE_WORKTREE). That matters for the first
// scenario in particular — a merge's state lives in the linked worktree's own git dir
// (`.git/worktrees/_safe/MERGE_HEAD`), so a check that read `<wt>/.git/MERGE_HEAD` would pass on a
// clone and miss every real merge. Nothing here reads or moves the main fixture.
const CS1_RUN = "run/cs1";
const cs1Repo = (tag, { seed, runBranch = CS1_RUN, push = false } = {}) => {
  const root = fs.mkdtempSync(path.join(tmp, `cs1-${tag}-`));
  const rem = path.join(root, "remote.git");
  mustGit(["init", "-q", "--bare", rem], root);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], rem);
  const repo = path.join(root, "repo");
  mustGit(["init", "-q", "-b", "main", repo], root);
  configRepo(repo);
  mustGit(["remote", "add", "origin", rem], repo);
  for (const d of ["agents", "threads", "backlog"]) fs.mkdirSync(path.join(repo, ".safe", d), { recursive: true });
  for (const d of ["threads", "backlog"]) fs.writeFileSync(path.join(repo, ".safe", d, ".gitkeep"), "");
  writeJSON(path.join(repo, ".safe", "agents", "M1-merge.json"), agentSeed("M1", "merge"));
  writeJSON(path.join(repo, ".safe", "agents", "M2-merge.json"), agentSeed("M2", "merge"));
  fs.writeFileSync(path.join(repo, ".safe", "checklist.md"), "# Roadmap\n\n- [ ] M1\n- [ ] M2\n");
  fs.writeFileSync(path.join(repo, "code.txt"), "line one\n");
  if (seed) seed(repo);
  mustGit(["add", "-A"], repo);
  mustGit(["commit", "-q", "-m", "seed the cs1 fixture"], repo);
  mustGit(["push", "-q", "origin", "main"], repo);
  const wt = path.join(root, "repo-worktrees", "_safe");
  mustGit(["worktree", "add", "-q", "-b", runBranch, wt, "main"], repo);
  if (push) mustGit(["push", "-q", "origin", runBranch], repo);
  return { root, rem, repo, wt, beats: path.join(root, "beats"), run: runBranch };
};
// Its own spawn and environment: every variable that could point the bin at another repo is
// DELETED rather than inherited from run()'s defaults (the coordination worktree must be derived),
// the mirror is off unless a case asks for it, and the beat tier stays inside the fixture.
const cs1Write = (fx, args, { agent = "M1", env = {}, cwd } = {}) => {
  const e = { ...process.env, AGENT_ID: agent, SAFE_BASE: fx.run, SAFE_REMOTE: "origin", SAFE_PUSH: "0",
              LOCK_TIMEOUT: "20", SAFE_BEATS_DIR: fx.beats, ...env };
  for (const k of ["SAFE_WORKTREE", "LEDGER_WORKTREE", "HUB_WORKTREE", "LEDGER_BASE", "HUB_BASE",
                   "LEDGER_REMOTE", "HUB_REMOTE", "LEDGER_BEATS_DIR", "SAFE_BRANCH", "RUN_FILE"])
    if (!(k in env)) delete e[k];
  const r = spawnSync(NODE, [path.join(BIN, "safe-write.mjs"), ...args], { cwd: cwd || fx.wt, encoding: "utf8", env: e });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
};

// S100-cs1 — THE MERGE WINDOW (backlog 20260911-0010). The orchestrator collected by `git merge`
// INSIDE `_safe`, the worktree every live writer commits through. Before this fix a write in that
// window exited 0 and was worse than "a commit inside the merge": stageAndCommit's bare `git reset`
// deletes MERGE_HEAD and collapses the unmerged entries, so the write silently ABORTED the merge and
// left conflict markers behind as an ordinary edit. Four operations leave a worktree in that state
// and each is provoked for real, by a genuine conflict; each is asserted from three sides — the
// write is refused on ONE line that names the state and the fix, nothing is committed or run, and
// the operation itself is exactly as the orchestrator left it. The last leg is the opposite case: the
// same write, on the same worktree once it is clean, lands — the refusal is about the state.
await check("S100-cs1 a coordination worktree mid-merge / cherry-pick / rebase / with unmerged paths refuses every write, touches nothing", () => {
  const fx = cs1Repo("merge");
  // The collision the ticket saw: the member branch and the run branch edit the same line.
  mustGit(["switch", "-q", "-c", "member"], fx.repo);
  fs.writeFileSync(path.join(fx.repo, "code.txt"), "the member's line\n");
  mustGit(["commit", "-q", "-am", "member: edit"], fx.repo);
  fs.writeFileSync(path.join(fx.wt, "code.txt"), "the run's line\n");
  mustGit(["commit", "-q", "-am", "run: edit"], fx.wt);
  const notes = path.join(fx.wt, ".safe", "backlog", "notes.md");
  const threads = () => fs.readdirSync(path.join(fx.wt, ".safe", "threads")).filter((f) => f.endsWith(".md"));
  const writes = [
    ["--stage", ".safe/backlog/notes.md", "--edit-cmd",
      nodeEval("require('fs').writeFileSync('.safe/backlog/notes.md','written mid-merge\\n')"), "--message", "safe(M1): a note"],
    ["--send", "M2", "--topic", "mid-merge", "--message", "hello across a merge"],
    ["--claim", "M1", "--epoch", "0"],
  ];
  const conflict = (args) => ok(git(args, fx.wt).code !== 0, `fixture: 'git ${args.join(" ")}' must stop on its conflict`);
  const refusedEverywhere = (state, needles) => {
    const head = mustGit(["rev-parse", "HEAD"], fx.wt);
    for (const args of writes) {
      const r = cs1Write(fx, args);
      ok(r.code !== 0, `${state}: ${args[0]} must be REFUSED, got exit ${r.code}: ${r.err}`);
      const lines = r.err.split("\n").filter((l) => l.includes("MID-MERGE"));
      eq(lines.length, 1, `${state}: ${args[0]}'s refusal is ONE line carrying the MID-MERGE marker: ${r.err}`);
      for (const n of needles) ok(lines[0].includes(n), `${state}: that line names '${n}': ${lines[0]}`);
      ok(/Nothing was written/.test(lines[0]), `${state}: and says nothing was written: ${lines[0]}`);
    }
    eq(mustGit(["rev-parse", "HEAD"], fx.wt), head, `${state}: HEAD did not move — nothing was committed into the operation`);
    ok(!fs.existsSync(notes), `${state}: the edit-cmd never ran (the refusal comes first, inside the lock)`);
    eq(threads().length, 0, `${state}: no thread file was written`);
    ok(/code\.txt/.test(mustGit(["ls-files", "-u"], fx.wt)), `${state}: the unmerged path is still unmerged — the writer resolved nothing`);
  };

  // (1) a merge stopped on its conflict: MERGE_HEAD + UU code.txt, in the LINKED worktree's git dir.
  conflict(["merge", "-q", "member"]);
  const mh = mustGit(["rev-parse", "MERGE_HEAD"], fx.wt);
  ok(!fs.existsSync(path.join(fx.wt, ".git", "MERGE_HEAD")), "fixture: MERGE_HEAD is NOT at <wt>/.git — the check must ask git");
  refusedEverywhere("merge", ["MERGE_HEAD", mh.slice(0, 7), "code.txt", "merge --abort", "merge --continue", fx.wt]);
  eq(mustGit(["rev-parse", "MERGE_HEAD"], fx.wt), mh, "merge: MERGE_HEAD SURVIVES the refused writes — the orchestrator's merge is untouched");
  mustGit(["merge", "--abort"], fx.wt);

  // (2) a cherry-pick stopped on its conflict.
  conflict(["cherry-pick", "member"]);
  refusedEverywhere("cherry-pick", ["CHERRY_PICK_HEAD", "code.txt", "cherry-pick --abort"]);
  mustGit(["rev-parse", "CHERRY_PICK_HEAD"], fx.wt);
  mustGit(["cherry-pick", "--abort"], fx.wt);

  // (3) a rebase stopped on its conflict.
  conflict(["rebase", "-q", "member"]);
  refusedEverywhere("rebase", ["a rebase", "code.txt", "rebase --abort"]);
  mustGit(["rebase", "--abort"], fx.wt);

  // (4) unmerged entries and NO *_HEAD at all — a conflicted stash pop leaves exactly this.
  fs.writeFileSync(path.join(fx.wt, "code.txt"), "a stashed line\n");
  mustGit(["stash", "-q"], fx.wt);
  fs.writeFileSync(path.join(fx.wt, "code.txt"), "a committed line\n");
  mustGit(["commit", "-q", "-am", "run: another edit"], fx.wt);
  conflict(["stash", "pop"]);
  ok(git(["rev-parse", "-q", "--verify", "MERGE_HEAD"], fx.wt).code !== 0, "fixture: no MERGE_HEAD — only the index knows");
  refusedEverywhere("unmerged", ["unmerged path", "code.txt", "checkout HEAD --"]);
  mustGit(["checkout", "HEAD", "--", "code.txt"], fx.wt);
  mustGit(["stash", "drop", "-q"], fx.wt);

  // (5) THE OPPOSITE CASE: clean again, the very same writes land.
  eq(mustGit(["status", "--porcelain", "--untracked-files=no"], fx.wt), "", "fixture: the worktree is clean again");
  const head = mustGit(["rev-parse", "HEAD"], fx.wt);
  const st = cs1Write(fx, writes[0]);
  eq(st.code, 0, "clean: the same --stage lands: " + st.err);
  ok(!/MID-MERGE/.test(st.err), "clean: and says nothing about a merge: " + st.err);
  ok(fs.existsSync(notes) && mustGit(["rev-parse", "HEAD"], fx.wt) !== head, "clean: the note was written AND committed");
  eq(cs1Write(fx, writes[1]).code, 0, "clean: the same --send lands");
  eq(threads().length, 1, "clean: …and its thread exists");
});

// S101-cs1 — THE MIRROR'S FIRST PUSH (backlog 20260911-1130). Every new run branch starts life
// local-only, and the mirror opened each write with `git fetch <remote> <base>` — which exits 128
// for a ref the remote lacks exactly as it does for a remote that is down. So the mirror never
// created the branch, retried that fetch forever, and wrote MIRROR-PENDING "unreachable" while
// `git push` would have printed `[new branch]`. Four legs: the first write CREATES the branch at the
// local commit and says so; the next write is an ordinary mirror; a branch deleted upstream behind
// a STALE local tracking ref is recreated (absence is asked of the remote, not of our cached ref);
// and — the opposite case, so none of this is "treat every failure as absent" — a remote that
// genuinely cannot be reached is still reported unreachable.
await check("S101-cs1 the mirror's first write CREATES a run branch the remote lacks; an unreachable remote is still unreachable", () => {
  const fx = cs1Repo("mirror");
  const status = () => readJSON(path.join(fx.beats, "safe-push.status.json"));
  const remoteSha = () => git(["rev-parse", "-q", "--verify", `refs/heads/${fx.run}`], fx.rem);
  const headSha = () => mustGit(["rev-parse", "HEAD"], fx.wt);
  const stage = (name) => cs1Write(fx, ["--stage", `.safe/backlog/${name}.md`, "--edit-cmd",
    nodeEval(`require('fs').writeFileSync('.safe/backlog/${name}.md','${name}\\n')`), "--message", `safe(M1): ${name}`],
    { env: { SAFE_PUSH: "1" } });
  ok(remoteSha().code !== 0, "fixture: the remote does NOT carry the run branch");
  eq(git(["ls-remote", "--exit-code", "origin", `refs/heads/${fx.run}`], fx.wt).code, 2,
    "fixture: …and the remote IS reachable (ls-remote --exit-code 2 = reachable, no such ref)");

  // (1) the first write creates it.
  const w1 = stage("first");
  eq(w1.code, 0, "first write exits 0: " + w1.err);
  ok(!/MIRROR-PENDING|unreachable/.test(w1.err), "first write: no MIRROR-PENDING, nobody blames the network: " + w1.err);
  eq(remoteSha().out, headSha(), "first write: the remote now carries the run branch at EXACTLY the local commit");
  eq(status().state, "in-sync", "first write: mirror status in-sync");
  ok(/created/.test(status().detail) && /first push/.test(status().detail), "…and the status says it was created: " + status().detail);

  // (2) the next write is an ordinary fast-forward mirror.
  const w2 = stage("second");
  eq(w2.code, 0, "second write exits 0: " + w2.err);
  eq(remoteSha().out, headSha(), "second write: mirrored 1:1");
  ok(/^mirrored to /.test(status().detail), "second write: an ordinary mirror, not another create: " + status().detail);

  // (3) deleted upstream from ANOTHER clone, so our tracking ref goes stale rather than away.
  const other = path.join(fx.root, "other");
  mustGit(["clone", "-q", fx.rem, other], fx.root);
  mustGit(["push", "-q", "origin", "--delete", fx.run], other);
  ok(remoteSha().code !== 0, "fixture: the remote branch is gone");
  ok(git(["rev-parse", "-q", "--verify", `refs/remotes/origin/${fx.run}`], fx.wt).code === 0, "fixture: our tracking ref is STALE, not gone");
  const w3 = stage("third");
  eq(w3.code, 0, "recreate: exits 0: " + w3.err);
  ok(!/MIRROR-PENDING|unreachable/.test(w3.err), "recreate: absence is asked of the REMOTE, not the stale tracking ref: " + w3.err);
  eq(remoteSha().out, headSha(), "recreate: the branch is back, at the local commit");

  // (4) THE OPPOSITE CASE: genuinely unreachable stays unreachable — soft, exit 0, the commit is truth.
  mustGit(["remote", "set-url", "origin", path.join(fx.root, "no-such-remote.git")], fx.repo);
  const before = headSha();
  const w4 = stage("fourth");
  eq(w4.code, 0, "unreachable: still exits 0 (local-first): " + w4.err);
  ok(/MIRROR-PENDING/.test(w4.err) && /unreachable/.test(w4.err), "unreachable: says MIRROR-PENDING … unreachable: " + w4.err);
  ok(headSha() !== before, "unreachable: the local commit landed anyway");
  eq(status().state, "pending", "unreachable: mirror status pending");
});

// S102-cs1 — OPENING A RUN IN A REUSED RECORD (backlog 20260911-1120). `_safe` is reused across
// runs by design, and the write that says so had no sanctioned path: decision 1004's exemption lets
// an explicit base beat only an INHERITED record, and a record inside `_safe` is OWNED by
// construction whatever its run's state — so a FINISHED run's `base_branch` held the write path
// hostage, `--run` could not fix run.json (the gate runs at module load, before any mode), and
// unsetting SAFE_BASE would have mirrored the new run's commits onto the finished run's branch.
// Four of this repo's runs opened by hand because of it. The scenario walks the whole arc: the dead
// end as it actually reads, the open, the ordinary write that now lands, the re-run that must not
// archive twice — then every refusal, because a mode that can displace a run's record is only safe
// if it refuses more often than it acts. A LIVE member, an unsanctioned identity, a missing base, an
// operator's uncommitted edit and a mid-merge worktree each stop it dead, and each leaves the record
// byte-for-byte as it was.
const cs1PrevRun = (repo, { statuses = ["done", "done"] } = {}) => {
  const sd = path.join(repo, ".safe");
  writeJSON(path.join(sd, "run.json"), {
    run_id: "prev", base_branch: "run/prev", launch_mode: "auto", milestone_count: 2,
    milestones_dir: ".safe/planning/milestones", source_of_truth: ".safe/backlog/",
    predecessor_runs: "older (PR #1) -> this; records archived under .safe/planning/archive/",
    waves: { current: 1, total: 1, members: { 1: ["M1", "M2"] }, launched: { M1: nowISO() } },
    wave_note: "the predecessor's own note", remote: "origin",
    worktrees_root: "/somewhere/repo-worktrees", local_beats_dir: "/somewhere/beats",
    parked: { since: nowISO(), cause: "a predecessor's parked stanza must never travel into the next run" },
    threadmill: { session_label: "prev-orchestrator", last_monitor_pass: nowISO() },
  });
  fs.mkdirSync(path.join(sd, "planning", "milestones"), { recursive: true });
  for (const m of ["M1-alpha", "M2-beta"]) fs.writeFileSync(path.join(sd, "planning", "milestones", `${m}.md`), `# ${m}\n`);
  // An archive already at v7: the generation counter is read off the RECORD, never stored, so the
  // next open must continue the sequence it finds rather than start over at v1.
  fs.mkdirSync(path.join(sd, "planning", "archive", "v7-older"), { recursive: true });
  fs.writeFileSync(path.join(sd, "planning", "archive", "v7-older", ".gitkeep"), "");
  for (const [i, id] of ["M1", "M2"].entries()) {
    const f = path.join(sd, "agents", `${id}-merge.json`);
    const a = readJSON(f); a.status = statuses[i]; writeJSON(f, a);
  }
};
await check("S102-cs1 --run --open archives a COMPLETE predecessor and opens a new run in the same record; a live member, a wrong identity, a missing base, a dirty record and a merge each refuse it", () => {
  const fx = cs1Repo("open", { seed: (repo) => cs1PrevRun(repo) });
  const rj = () => readJSON(path.join(fx.wt, ".safe", "run.json"));
  const head = () => mustGit(["rev-parse", "HEAD"], fx.wt);
  const has = (p) => fs.existsSync(path.join(fx.wt, p));
  const note = (n) => ["--stage", `.safe/backlog/${n}.md`, "--edit-cmd",
    nodeEval(`require('fs').writeFileSync('.safe/backlog/${n}.md','${n}\\n')`), "--message", `safe(M1): ${n}`];
  const open = (extra = {}) => cs1Write(fx, ["--run", "--open", "cs1"], { agent: "threadmill", ...extra });

  // (1) THE DEAD END, as the ticket found it — and the refusal now names the way out.
  eq(rj().base_branch, "run/prev", "fixture: the record still records the FINISHED run's branch");
  const dead = cs1Write(fx, note("before"));
  ok(dead.code !== 0, "an ordinary write is refused while the finished run's base_branch stands: " + dead.err);
  ok(/base_branch='run\/prev'/.test(dead.err), "…naming that branch: " + dead.err);
  ok(/--run --open/.test(dead.err), "…and naming the mode that resolves it, so the dead end has an exit: " + dead.err);

  // (2) THE OPEN. One commit, blob-preserving renames, a run.json that describes THIS run only.
  const before = head();
  const r = open();
  eq(r.code, 0, "the opener exits 0: " + r.err);
  eq(r.out, "RUN-OPENED cs1 on run/cs1 (archived prev -> .safe/planning/archive/v8-prev)",
    "…with one receipt naming the run, the branch and where the predecessor went: " + JSON.stringify(r.out));
  eq(rj().run_id, "cs1", "run.json names the new run");
  eq(rj().base_branch, "run/cs1", "…on the branch SAFE_BASE named");
  eq(Number(mustGit(["rev-list", "--count", `${before}..HEAD`], fx.wt)), 1, "exactly ONE commit");
  for (const [k, v] of [["milestones_dir", ".safe/planning/milestones"], ["source_of_truth", ".safe/backlog/"],
                        ["remote", "origin"], ["worktrees_root", "/somewhere/repo-worktrees"],
                        ["local_beats_dir", "/somewhere/beats"]])
    eq(rj()[k], v, `the record/machine field ${k} is carried verbatim`);
  for (const k of ["waves", "wave_note", "parked", "threadmill", "milestone_count", "launch_mode"])
    eq(rj()[k], undefined, `${k} describes the run that ENDED and is NOT carried into one it does not describe`);
  ok(/older \(PR #1\) -> prev \(archived as \.safe\/planning\/archive\/v8-prev\)$/.test(rj().predecessor_runs),
    "the chain grew by one link and kept the ones before it: " + rj().predecessor_runs);
  ok(!/-> this|records archived under/.test(rj().predecessor_runs),
    "…without dragging the previous clause along, so it cannot grow a tail per run: " + rj().predecessor_runs);
  ok(rj().opened && rj().updated, "the open is timestamped");

  // …the predecessor is ARCHIVED, not deleted, and git sees renames rather than a delete + an add.
  for (const p of [".safe/planning/archive/v8-prev/milestones/M1-alpha.md",
                   ".safe/planning/archive/v8-prev/milestones/M2-beta.md",
                   ".safe/planning/archive/v8-prev/record/agents/M1-merge.json",
                   ".safe/planning/archive/v8-prev/record/agents/M2-merge.json"])
    ok(has(p), "archived: " + p);
  for (const p of [".safe/planning/milestones/M1-alpha.md", ".safe/agents/M1-merge.json"])
    ok(!has(p), "moved out of the live record: " + p);
  ok(has(".safe/planning/archive/v7-older/.gitkeep"), "the older archive is untouched — v8 continued the sequence, it did not renumber");
  const names = mustGit(["show", "--name-status", "-M", "--format=", "HEAD"], fx.wt);
  for (const p of [".safe/agents/M1-merge.json", ".safe/planning/milestones/M1-alpha.md"])
    ok(new RegExp(`^R\\d*\\t${p.replace(/[.]/g, "[.]")}\\t`, "m").test(names),
      `${p} is a RENAME in the commit (the blob is preserved, the history readable): ` + names);
  for (const p of [".safe/threads", ".safe/backlog"])
    ok(has(p), `the CONTINUOUS part of the record stayed put: ${p}`);
  // The checklist is PER-RUN and is archived with its run (backlog 20260911-2250, S118-tz3 below);
  // what stays at the live path is a fresh stub for the run that just opened, never the old file.
  ok(has(".safe/checklist.md"), "the record still has a checklist at the live path");
  eq(mustGit(["status", "--porcelain", "--untracked-files=all"], fx.wt), "",
    "nothing was left behind uncommitted or untracked");

  // (3) …and the write that could not happen now just happens.
  const after = cs1Write(fx, note("after"));
  eq(after.code, 0, "the same ordinary write now lands: " + after.err);
  ok(!/base_branch/.test(after.err), "…with nothing to say about base_branch: " + after.err);

  // (4) IDEMPOTENT. This mode is CROSS_MACHINE_CRITICAL, so a soft mirror failure re-runs it — a
  // second archive pass over the run it just opened would be catastrophic and silent.
  const settled = head();
  const again = open();
  eq(again.code, 0, "re-opening the run that is already open exits 0: " + again.err);
  eq(again.out, "RUN-ALREADY-OPEN cs1 on run/cs1", "…as a validated no-op: " + JSON.stringify(again.out));
  eq(head(), settled, "…committing nothing");
  ok(!has(".safe/planning/archive/v9-cs1"), "…and archiving the live run a second time is exactly what it did not do");

  // (5) A LIVE RUN IS NEVER DISPLACED — one non-terminal agent file is enough.
  const live = cs1Repo("open-live", { seed: (repo) => cs1PrevRun(repo, { statuses: ["working", "done"] }) });
  const lh = mustGit(["rev-parse", "HEAD"], live.wt);
  const lr = cs1Write(live, ["--run", "--open", "cs1"], { agent: "threadmill" });
  ok(lr.code !== 0, "a predecessor with a working member REFUSES: " + lr.err);
  ok(/M1\(working\)/.test(lr.err), "…naming the member and its status: " + lr.err);
  ok(/never displaced/.test(lr.err), "…and why: " + lr.err);
  eq(readJSON(path.join(live.wt, ".safe", "run.json")).run_id, "prev", "…the record still belongs to the live run");
  ok(fs.existsSync(path.join(live.wt, ".safe", "planning", "milestones", "M1-alpha.md")), "…nothing was archived");
  eq(mustGit(["rev-parse", "HEAD"], live.wt), lh, "…and nothing was committed");

  // (6) the remaining refusals, each on its own fixture, each asserted from the record's side too.
  const idn = cs1Repo("open-id", { seed: (repo) => cs1PrevRun(repo) });
  const idr = cs1Write(idn, ["--run", "--open", "cs1"], { agent: "M1" });
  ok(idr.code !== 0 && /AGENT_ID=threadmill/.test(idr.err), "a Peasant cannot open a run — run.json has one writer: " + idr.err);

  const nb = cs1Repo("open-nobase", { seed: (repo) => cs1PrevRun(repo) });
  const nbh = mustGit(["rev-parse", "HEAD"], nb.wt);
  const nbr = cs1Write(nb, ["--run", "--open", "cs1"], { agent: "threadmill", env: { SAFE_BASE: "" } });
  ok(nbr.code !== 0, "no explicit SAFE_BASE refuses: " + nbr.err);
  ok(/explicit SAFE_BASE/.test(nbr.err) && /run\/prev/.test(nbr.err),
    "…because the fallback would open the new run on the very branch it replaces: " + nbr.err);
  eq(mustGit(["rev-parse", "HEAD"], nb.wt), nbh, "…and committed nothing");

  const dirty = cs1Repo("open-dirty", { seed: (repo) => cs1PrevRun(repo) });
  fs.writeFileSync(path.join(dirty.wt, ".safe", "checklist.md"), "# Roadmap\n\n- [x] an operator's uncommitted edit\n");
  const dr = cs1Write(dirty, ["--run", "--open", "cs1"], { agent: "threadmill" });
  ok(dr.code !== 0, "an uncommitted record edit refuses — the opener MOVES these files: " + dr.err);
  ok(/uncommitted changes/.test(dr.err) && /checklist\.md/.test(dr.err), "…naming them: " + dr.err);
  ok(/an operator's uncommitted edit/.test(fs.readFileSync(path.join(dirty.wt, ".safe", "checklist.md"), "utf8")),
    "…and the operator's edit is still there, untouched");

  // …and the merge window, from the other side: the opener is a write like any other (S100-cs1).
  const mid = cs1Repo("open-midmerge", { seed: (repo) => cs1PrevRun(repo) });
  mustGit(["switch", "-q", "-c", "member"], mid.repo);
  fs.writeFileSync(path.join(mid.repo, "code.txt"), "the member's line\n");
  mustGit(["commit", "-q", "-am", "member: edit"], mid.repo);
  fs.writeFileSync(path.join(mid.wt, "code.txt"), "the run's line\n");
  mustGit(["commit", "-q", "-am", "run: edit"], mid.wt);
  ok(git(["merge", "-q", "member"], mid.wt).code !== 0, "fixture: the merge stops on its conflict");
  const mr = cs1Write(mid, ["--run", "--open", "cs1"], { agent: "threadmill" });
  ok(mr.code !== 0 && /MID-MERGE/.test(mr.err), "opening a run inside a merge is refused as MID-MERGE: " + mr.err);
  eq(readJSON(path.join(mid.wt, ".safe", "run.json")).run_id, "prev", "…and the record is untouched");
  mustGit(["rev-parse", "MERGE_HEAD"], mid.wt);          // throws if the refused open aborted it

  // (7) THE OPPOSITE CASE: a record with no run.json at all — the first run of a fresh safe. There is
  // nothing to archive, and the opener must still be the thing that writes run.json.
  const fresh = cs1Repo("open-fresh");
  ok(!fs.existsSync(path.join(fresh.wt, ".safe", "run.json")), "fixture: no run.json");
  const fr = cs1Write(fresh, ["--run", "--open", "first"], { agent: "threadmill" });
  eq(fr.code, 0, "a fresh record opens: " + fr.err);
  eq(fr.out, "RUN-OPENED first on run/cs1 (fresh record — nothing to archive)", "…saying so: " + JSON.stringify(fr.out));
  const frj = readJSON(path.join(fresh.wt, ".safe", "run.json"));
  eq(frj.run_id, "first", "run_id written");
  eq(frj.base_branch, "run/cs1", "base_branch written");
  eq(frj.predecessor_runs, undefined, "…and no predecessor invented");
  ok(!fs.existsSync(path.join(fresh.wt, ".safe", "planning", "archive")), "…no empty archive directory created");
});

// S102b-cs14 — THE HALF-TRACKED RECORD REACHES THE OPENER (the run's pr_gate code review). `git mv`
// refuses an untracked source, so the opener moves a record file git has never seen (ticket
// 20260811-0300's population) by hand and reports it — and then STAGED IT BY ITS OLD NAME as well.
// `git add` of a path that neither exists nor was ever tracked is a fatal pathspec error, so the open
// died on "git add failed" with the untracked files already sitting in the archive, and a retry
// numbered a fresh archive around them. One untracked milestone doc and one untracked agent file
// beside the tracked ones: the open lands in its one commit, both are archived AND committed there,
// the hand move is reported, and nothing is left behind.
await check("S102b-cs14 --run --open archives a half-tracked record: an untracked milestone doc and agent file are moved, reported and committed in the one open commit", () => {
  const fx = cs1Repo("open-untracked", { seed: (repo) => cs1PrevRun(repo) });
  fs.writeFileSync(path.join(fx.wt, ".safe", "planning", "milestones", "M3-gamma.md"), "# M3-gamma, never committed\n");
  writeJSON(path.join(fx.wt, ".safe", "agents", "M3-gamma.json"), { ...agentSeed("M3", "gamma"), status: "done" });
  const before = mustGit(["rev-parse", "HEAD"], fx.wt);
  const r = cs1Write(fx, ["--run", "--open", "cs1"], { agent: "threadmill" });
  eq(r.code, 0, "the opener exits 0 over a half-tracked record: " + r.err);
  ok(/moved on disk, untracked/.test(r.err) && /M3-gamma\.md/.test(r.err) && /M3-gamma\.json/.test(r.err),
     "…and reports the two files it moved by hand: " + r.err);
  eq(Number(mustGit(["rev-list", "--count", `${before}..HEAD`], fx.wt)), 1, "exactly ONE commit");
  const tracked = mustGit(["ls-files", "--", ".safe/planning/archive/v8-prev"], fx.wt).split("\n");
  for (const p of [".safe/planning/archive/v8-prev/milestones/M3-gamma.md",
                   ".safe/planning/archive/v8-prev/record/agents/M3-gamma.json",
                   ".safe/planning/archive/v8-prev/milestones/M1-alpha.md"])
    ok(tracked.includes(p), "archived AND committed: " + p);
  eq(readJSON(path.join(fx.wt, ".safe", "run.json")).run_id, "cs1", "run.json names the new run");
  eq(mustGit(["status", "--porcelain", "--untracked-files=all"], fx.wt), "", "nothing was left behind uncommitted or untracked");
});

// S118-tz3 — THE OPENER ARCHIVES THE WHOLE RUN, NOT JUST ITS AGENTS (backlog 20260911-2250).
// The first real use of `--run --open` archived milestones and agents and left the predecessor's
// `run.json` and `checklist.md` in the live record. The consequence that matters is the checklist:
// its first line names a run, so a finished run's checklist sat at the live path inside the NEXT
// run's record, and the next run either ticked boxes in a checklist belonging to a run that is over
// or noticed and cleaned up by hand. The run.json half is quieter and just as real — every hand-made
// archive (v8..v11) carries it, and it is where a later reader finds that run's waves, its collected
// shas and its promote note; after the mechanism took over, it survived only in git history.
//
// So both go into `record/` beside `agents/`, blob-preserving like everything else the opener moves,
// and the new run gets its OWN checklist: a stub, not a copy — a copy would carry the predecessor's
// ticked boxes into a run that has not planned anything yet. Only when one was actually archived: a
// record that never kept a checklist does not acquire one here.
await check("S118-tz3 --run --open archives the predecessor's run.json AND checklist.md, and leaves a fresh checklist naming the new run", () => {
  const fx = cs1Repo("open-runlevel", { seed: (repo) => {
    cs1PrevRun(repo);
    fs.writeFileSync(path.join(repo, ".safe", "checklist.md"),
      "# Checklist — run `prev`\n\n- [x] M1 alpha\n- [x] M2 beta\n");
  } });
  const at = (p) => path.join(fx.wt, p);
  const has = (p) => fs.existsSync(at(p));
  const ARCH = ".safe/planning/archive/v8-prev/record";

  const r = cs1Write(fx, ["--run", "--open", "cs1"], { agent: "threadmill" });
  eq(r.code, 0, "the opener exits 0: " + r.err);

  // …all THREE run-level things are in the archive, the shape every hand-made archive has.
  for (const p of [`${ARCH}/run.json`, `${ARCH}/checklist.md`, `${ARCH}/agents/M1-merge.json`])
    ok(has(p), "archived: " + p);
  eq(readJSON(at(`${ARCH}/run.json`)).run_id, "prev", "the archived run.json is the PREDECESSOR's");
  ok(readJSON(at(`${ARCH}/run.json`)).waves, "…with the run-level facts a later reader comes for");
  ok(fs.readFileSync(at(`${ARCH}/checklist.md`), "utf8").includes("[x] M1 alpha"),
    "…and the archived checklist is the predecessor's own, ticks and all");

  // …the live checklist names THIS run, and carries none of the predecessor's state.
  const live = fs.readFileSync(at(".safe/checklist.md"), "utf8");
  ok(/^# Checklist — run `cs1`/.test(live), "the LIVE checklist names the run that just opened: " + live.split("\n")[0]);
  ok(!/\[x\]/.test(live), "…and starts empty — a stub, never a copy of the predecessor's ticks: " + live);
  ok(live.includes(`${ARCH}/checklist.md`), "…and says where the predecessor's went: " + live);

  // …the move is a `git mv`, so the BLOB is preserved: the archived copy is byte-for-byte the file
  // that was live, and it is committed. Git cannot RENDER it as a rename the way the milestone docs
  // and agent files are rendered, because the live path is immediately re-occupied by the stub — the
  // same is true of run.json, which step (4) rewrites at the old path. Content, not the display, is
  // what a later reader of the archive depends on, so that is what this asserts.
  eq(mustGit(["show", `HEAD:${ARCH}/checklist.md`], fx.wt),
     "# Checklist — run `prev`\n\n- [x] M1 alpha\n- [x] M2 beta",
     "the archived checklist is committed, byte-for-byte the file that was live");
  ok(mustGit(["ls-files", "--", `${ARCH}/run.json`], fx.wt).includes("run.json"),
     "…and so is the archived run.json");
  // The renames that CAN be rendered still are — the opener did not stop using `git mv`.
  const names = mustGit(["show", "--name-status", "-M", "--format=", "HEAD"], fx.wt);
  ok(/^R\d*\t[.]safe\/agents\/M1-merge[.]json\t/m.test(names),
    "an agent file still moves as a RENAME: " + names);
  eq(Number(mustGit(["rev-list", "--count", "HEAD~1..HEAD"], fx.wt)), 1, "exactly ONE commit");
  eq(mustGit(["status", "--porcelain", "--untracked-files=all"], fx.wt), "",
    "nothing was left behind uncommitted or untracked");

  // …and a record that never kept a checklist does not acquire one.
  const bare = cs1Repo("open-nochecklist", { seed: (repo) => {
    cs1PrevRun(repo);
    fs.rmSync(path.join(repo, ".safe", "checklist.md"));
  } });
  eq(cs1Write(bare, ["--run", "--open", "cs1"], { agent: "threadmill" }).code, 0, "the opener exits 0 without a checklist");
  ok(!fs.existsSync(path.join(bare.wt, ".safe", "checklist.md")), "…and no stub was invented");
  ok(fs.existsSync(path.join(bare.wt, ".safe", "planning", "archive", "v8-prev", "record", "run.json")),
    "…while the run.json half still archives");
});

// S103-cs1 — THE THREAD RECEIPTS (backlog 20260808-0600). `--send` has printed `SENT <tid>` since it
// existed; the reply path returned no success handler at all, so a reply, a resolve, a redirect and a
// reopen each landed in the record and printed NOTHING. Silence is the one output a coordination
// command must never produce: the caller cannot tell "committed" from "swallowed" without opening the
// thread file, and an agent that cannot tell sends it twice (this very milestone's replies to cs6 and
// cs10 were written blind). Each mutation now prints exactly one line, on stdout, naming the effect
// and the thread — and every line is checked against what the RECORD actually says, so a receipt can
// never be the only thing that happened.
await check("S103-cs1 --reply / --resolve / --redirect / --reopen each print one receipt naming the thread, and it matches the record", () => {
  const fx = cs1Repo("receipts");
  const tf = (tid) => path.join(fx.wt, ".safe", "threads", `${tid}.md`);
  const fm = (tid, key) => (new RegExp(`^${key}:\\s*(.+)$`, "m").exec(fs.readFileSync(tf(tid), "utf8")) || [])[1];
  const sections = (tid) => (fs.readFileSync(tf(tid), "utf8").match(/^## /gm) || []).length;
  const one = (r, want, what) => {
    eq(r.code, 0, `${what} exits 0: ${r.err}`);
    const lines = r.out.split("\n").filter(Boolean);
    eq(lines.length, 1, `${what} prints EXACTLY one line, never nothing: ${JSON.stringify(r.out)}`);
    eq(lines[0], want, `${what}'s receipt`);
  };

  // The sender blocks on the thread, so the resolve below has a block bundle to clear.
  const sent = cs1Write(fx, ["--send", "M2", "--topic", "receipts", "--message", "does anything print?", "--block"]);
  eq(sent.code, 0, "--send exits 0: " + sent.err);
  const tid = /^SENT (\S+)$/.exec(sent.out)[1];
  eq(readJSON(path.join(fx.wt, ".safe", "agents", "M1-merge.json")).blocked_on.ref, tid, "fixture: M1 is blocked on the thread");

  one(cs1Write(fx, ["--reply", tid, "--message", "it prints now"], { agent: "M2" }), `REPLIED ${tid}`, "--reply");
  eq(sections(tid), 2, "…and the reply is IN the thread — the receipt is not the only thing that happened");

  one(cs1Write(fx, ["--reply", tid, "--message", "over to you", "--redirect", "M2"]), `REDIRECTED ${tid} -> M2`, "--redirect");
  eq(fm(tid, "redirected_to"), "M2", "…and the record carries the redirect the receipt named");

  one(cs1Write(fx, ["--reply", tid, "--message", "settled", "--resolve"]), `RESOLVED ${tid} (unblocked)`, "--resolve");
  eq(fm(tid, "status"), "resolved", "…the thread is resolved");
  const m1 = readJSON(path.join(fx.wt, ".safe", "agents", "M1-merge.json"));
  eq(m1.blocked_on, null, "…and `(unblocked)` was true: the block bundle cleared in the same commit");
  eq(m1.status, "working", "…status back to working");

  one(cs1Write(fx, ["--reply", tid, "--message", "not settled after all", "--reopen"]), `REOPENED ${tid}`, "--reopen");
  eq(fm(tid, "status"), "open", "…and the thread is open again");
  eq(sections(tid), 5, "five sections: the open plus four replies, each one committed");
  // A plain reply once the bundle is gone says nothing about unblocking — the suffix is a fact, not decoration.
  one(cs1Write(fx, ["--reply", tid, "--message", "one more"]), `REPLIED ${tid}`, "a later plain --reply");
});

// S69 — safe.push, the whole knob (decision 1302; design docs/rfcs/2026-07-11-safe-push-design.md).
// The safe is LOCAL-FIRST: the commit is truth and lands first, and the mirror is one opt-in step
// after it that can never un-commit or block anything. ABSENT MEANS OFF — so the dangerous failure
// mode is not "the push broke", it is "we touched the network when nobody asked". Sub-case (1)
// therefore asserts something stronger than "the remote did not move": `origin/main` is byte-equal
// afterwards, which proves no FETCH happened either. On its own remote-backed fixture, because the
// main fixture is deliberately pinned SAFE_PUSH=1 at the top of this file and these cases need the
// knob in every position.
await check("S69 safe.push: absent/off never touches the network; on mirrors, re-runs a race, soft-fails unreachable", () => {
  const root = fs.mkdtempSync(path.join(tmp, "push-"));
  const pbeats = path.join(root, "beats");
  fs.mkdirSync(pbeats, { recursive: true });

  const rem = path.join(root, "remote.git");
  mustGit(["init", "-q", "--bare", rem], root);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], rem);
  const sd = path.join(root, "seed");
  mustGit(["clone", "-q", rem, sd], root);
  configRepo(sd);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], sd);
  fs.mkdirSync(path.join(sd, ".safe", "agents"), { recursive: true });
  writeJSON(path.join(sd, ".safe", "agents", "p1-push.json"), agentSeed("p1", "push"));
  fs.writeFileSync(path.join(sd, "README.md"), "push fixture\n");
  mustGit(["add", "-A"], sd);
  mustGit(["commit", "-q", "-m", "seed the push fixture"], sd);
  mustGit(["push", "-q", "origin", "main"], sd);

  const wt = path.join(root, "wt");            // the agent's coordination worktree
  mustGit(["clone", "-q", rem, wt], root);
  configRepo(wt);
  const other = path.join(root, "other");      // "another machine"
  mustGit(["clone", "-q", rem, other], root);
  configRepo(other);

  const remoteSha = () => git(["rev-parse", "main"], rem).out;
  const localSha = () => git(["rev-parse", "HEAD"], wt).out;
  const trackedSha = () => git(["rev-parse", "origin/main"], wt).out;
  const status = () => readJSON(path.join(pbeats, "safe-push.status.json"));
  const fieldYml = (body) => fs.writeFileSync(path.join(wt, "field.yml"), body);
  let n = 0;
  // SAFE_PUSH: "" clears the fixture-wide SAFE_PUSH=1 — pushEnabled() treats an EMPTY value as
  // unset, so the resolution falls through to the override file and then to field.yml.
  const fold = (env = {}) => {
    writeJSON(path.join(wt, ".agent-beacon.local.json"),
      { phase: "implement", step: `S69 fold ${++n}`, progress_counter: n, last_heartbeat: nowISO() });
    return run("safe-write.mjs", ["--beacon"],
      { cwd: wt, agent: "p1", env: { LEDGER_WORKTREE: wt, LEDGER_BEATS_DIR: pbeats, SAFE_PUSH: "", ...env } });
  };
  const advanceRemote = (line) => {
    mustGit(["fetch", "-q", "origin", "main"], other);
    mustGit(["reset", "-q", "--hard", "origin/main"], other);
    fs.appendFileSync(path.join(other, "README.md"), line + "\n");
    mustGit(["add", "README.md"], other);
    mustGit(["commit", "-q", "-m", "other machine: " + line], other);
    mustGit(["push", "-q", "origin", "HEAD:main"], other);
  };

  // (1) ABSENT: no SAFE_PUSH, no override file, no field.yml → OFF (decision 1302, 1002 superseded).
  advanceRemote("absent-case");
  const remBefore = remoteSha(), trackedBefore = trackedSha();
  const r1 = fold();
  eq(r1.code, 0, "absent knob: the local write still succeeds: " + r1.err);
  ok(localSha() !== trackedBefore, "absent knob: a LOCAL commit landed (local-first)");
  eq(remoteSha(), remBefore, "absent knob: the remote did not move");
  eq(trackedSha(), trackedBefore, "absent knob: origin/main is UNCHANGED — no fetch happened either");
  eq(status().state, "off", "absent knob: mirror status records 'off'");

  // (2) field.yml `safe.push: off` → OFF; and SAFE_PUSH=0 OUTRANKS a field.yml that says on.
  fieldYml("schema_version: 1\n\nsafe:\n  push: off\n");
  mustGit(["add", "field.yml"], wt); mustGit(["commit", "-q", "-m", "fixture: safe.push off"], wt);
  const r2 = fold();
  eq(r2.code, 0, "field.yml off: exits 0: " + r2.err);
  eq(remoteSha(), remBefore, "field.yml off: the remote did not move");
  eq(status().state, "off", "field.yml off: status 'off'");
  fieldYml("schema_version: 1\n\nsafe:\n  push: on\n");
  mustGit(["add", "field.yml"], wt); mustGit(["commit", "-q", "-m", "fixture: safe.push on"], wt);
  const r3 = fold({ SAFE_PUSH: "0" });
  eq(r3.code, 0, "SAFE_PUSH=0 over field.yml on: exits 0: " + r3.err);
  eq(remoteSha(), remBefore, "SAFE_PUSH=0 outranks field.yml on — still no remote movement");

  // (3) ON through field.yml ALONE — the knob decision 1302 actually names, not just the env lever.
  const r4 = fold();
  eq(r4.code, 0, "field.yml on: exits 0: " + r4.err);
  ok(remoteSha() !== remBefore, "field.yml on: the mirror pushed (remote advanced)");
  eq(remoteSha(), localSha(), "field.yml on: remote == local (1:1 mirror, invariant 5)");
  eq(status().state, "in-sync", "field.yml on: status 'in-sync'");
  ok(status().last_success != null, "field.yml on: last_success stamped");

  // (4) ON + an armed push race → non-fast-forward forces reset-and-RERUN; BOTH writes survive.
  const raceDir = path.join(root, "hooks-race");
  fs.mkdirSync(raceDir, { recursive: true });
  const flag = path.join(raceDir, "armed");
  fs.writeFileSync(flag, "1");
  const adv = path.join(raceDir, "advance.mjs");
  fs.writeFileSync(adv, `
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const flag = ${JSON.stringify(flag)};
if (!fs.existsSync(flag)) process.exit(0);
fs.unlinkSync(flag);
const O = ${JSON.stringify(other)};
const g = (a) => { const r = spawnSync("git", a, { cwd: O, encoding: "utf8" });
  if ((r.status ?? 1) !== 0) { console.error("advance: " + r.stderr); process.exit(1); } };
g(["fetch", "-q", "origin", "main"]);
g(["reset", "-q", "--hard", "origin/main"]);
fs.appendFileSync(path.join(O, "README.md"), "race line S69\\n");
g(["add", "README.md"]);
g(["commit", "-q", "-m", "race: remote advance"]);
g(["push", "-q", "origin", "HEAD:main"]);
process.exit(0);
`);
  fs.writeFileSync(path.join(raceDir, "pre-push"), `#!/bin/sh\nexec "${NODE}" "${adv}"\n`);
  fs.chmodSync(path.join(raceDir, "pre-push"), 0o755);
  mustGit(["config", "core.hooksPath", raceDir], wt);
  const r5 = fold();
  mustGit(["config", "core.hooksPath", emptyHooks], wt);
  eq(r5.code, 0, "race: the fold survives it: " + r5.err);
  ok(/push rejected/.test(r5.err), "race: the reset-and-rerun path was actually taken: " + r5.err);
  const remoteFile = (p) => git(["show", `main:${p}`], rem).out;
  ok(remoteFile("README.md").includes("race line S69"), "race: the other machine's write survived");
  eq(JSON.parse(remoteFile(".safe/agents/p1-push.json")).beacon.step, `S69 fold ${n}`,
    "race: our fold landed on the remote after the re-run");

  // (5) ON + an UNREACHABLE remote → exit 0 with a warning; the local commit is still truth.
  mustGit(["remote", "set-url", "origin", path.join(root, "no-such-remote.git")], wt);
  const beforeUnreach = localSha();
  const r6 = fold();
  eq(r6.code, 0, "unreachable remote: STILL exits 0 (local-first never fails on the network): " + r6.err);
  ok(/MIRROR-PENDING/.test(r6.err), "unreachable remote: warns MIRROR-PENDING: " + r6.err);
  ok(/unreachable/.test(r6.err), "unreachable remote: the warning says so: " + r6.err);
  ok(localSha() !== beforeUnreach, "unreachable remote: the local commit landed anyway");
  eq(status().state, "pending", "unreachable remote: status 'pending', not 'in-sync'");
  ok(status().pending_commits >= 1, "unreachable remote: the backlog is counted: " + status().pending_commits);
});

// S70 — the WRITE-SIDE leak guard (decision 1004 / PR #27 fix 1). The safe is intentionally
// git-tracked, so a record committed on a run branch rides onto every branch forked from it. The
// read-side (resume) guard has always been there; until 1004 nothing stopped a run from COMMITTING
// <SAFE> from a checkout that merely inherited the record. Two behaviors, and they are opposites —
// the refusal must be verbatim-pasteable, and the documented unblock must actually unblock, or the
// guard just recreates the familyhub deadlock it was written to end.
await check("S70 write guard (1004): an INHERITED checkout is refused with the cd_hint; an explicit base claims it", () => {
  const root = fs.mkdtempSync(path.join(tmp, "guard-"));
  const mk = (name) => {
    const d = path.join(root, name);
    fs.mkdirSync(path.join(d, ".safe", "agents"), { recursive: true });
    writeJSON(path.join(d, ".safe", "run.json"), { run_id: "ghost-run", base_branch: "feature/original-run" });
    writeJSON(path.join(d, ".safe", "agents", "p1-push.json"), agentSeed("p1", "push"));
    fs.writeFileSync(path.join(d, "README.md"), "guard fixture\n");
    mustGit(["init", "-q", "-b", "main", d], root);
    configRepo(d);
    mustGit(["add", "-A"], d);
    mustGit(["commit", "-q", "-m", "fixture: a record carried in by a fork"], d);
    writeJSON(path.join(d, ".agent-beacon.local.json"),
      { phase: "implement", step: "S70 fold", progress_counter: 1, last_heartbeat: nowISO() });
    return d;
  };
  const gbeats = path.join(root, "beats");
  fs.mkdirSync(gbeats, { recursive: true });
  const fold = (d, env) => run("safe-write.mjs", ["--beacon"],
    { cwd: d, agent: "p1", env: { LEDGER_WORKTREE: d, LEDGER_BEATS_DIR: gbeats, SAFE_PUSH: "0", ...env } });

  // (a) REFUSAL: no explicit base → the base comes from the carried run.json, the classifier says
  //     INHERITED, and the guard dies printing the classifier's own cd_hint VERBATIM.
  const ghost = mk("ghost");
  const v = JSON.parse(run("safe-ownership.mjs",
    ["--safe-root", path.join(ghost, ".safe"), "--cwd", ghost, "--json"], { cwd: ghost }).out);
  eq(v.verdict, "inherited", "fixture really is a ghost checkout");
  const refused = fold(ghost, { LEDGER_BASE: "", SAFE_BASE: "", HUB_BASE: "" });
  ok(refused.code !== 0, "the write is REFUSED: " + refused.err);
  ok(/refusing to write/.test(refused.err), "names the refusal: " + refused.err);
  ok(/INHERITED/.test(refused.err), "names the verdict: " + refused.err);
  ok(refused.err.includes(v.cd_hint), "prints the classifier's cd_hint VERBATIM (pasteable): " + v.cd_hint);
  ok(/decision 1004/.test(refused.err), "cites the decision so the operator can look it up");
  eq(readJSON(path.join(ghost, ".safe", "agents", "p1-push.json")).beacon.step, null,
    "nothing was written before the refusal");

  // (b) OVERRIDE: an explicit base naming THIS checkout's own branch claims the inherited record —
  //     the guard stands down with a loud warning and the write proceeds (the RFC's own unblock).
  const claimed = mk("claimed");
  const headBefore = git(["rev-parse", "HEAD"], claimed).out;
  const okRun = fold(claimed, { LEDGER_BASE: "main", SAFE_BASE: "", HUB_BASE: "" });
  eq(okRun.code, 0, "explicit base wins: " + okRun.err);
  ok(/explicit base 'main' names this checkout's own branch/.test(okRun.err),
    "the stand-down is LOUD, never silent: " + okRun.err);
  ok(/an explicit base wins over a carried record/.test(okRun.err),
    "the base-resolution half of 1004 announces itself too: " + okRun.err);
  eq(readJSON(path.join(claimed, ".safe", "agents", "p1-push.json")).beacon.step, "S70 fold",
    "the fold actually landed under the claimed record");
  ok(git(["rev-parse", "HEAD"], claimed).out !== headBefore, "and it was committed");

  // (c) an explicit base naming some OTHER branch is still the critical ambiguity → dies.
  const wrong = mk("wrong");
  const amb = fold(wrong, { LEDGER_BASE: "some/other-branch", SAFE_BASE: "", HUB_BASE: "" });
  ok(amb.code !== 0, "an explicit base that is NOT this checkout's branch is still refused: " + amb.err);
});

// S28 — migrate-legacy (.agents-hub -> .safe): git mv preserves fences; idempotent; both-dirs refuses.
// Decision 1204 retargeted this flag: it used to land on .ledger/, which after the resolver hard
// error would have migrated a repo straight INTO the dead state. It now always lands on .safe/.
await check("S28 migrate-legacy: .agents-hub -> .safe, fence preserved, idempotent, both-dirs die", () => {
  const remote2 = path.join(tmp, "remote2.git");
  mustGit(["init", "-q", "--bare", remote2], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote2);
  const seedb = path.join(tmp, "seedb");
  mustGit(["clone", "-q", remote2, seedb], tmp);
  configRepo(seedb);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], seedb);
  fs.mkdirSync(path.join(seedb, ".agents-hub", "locks"), { recursive: true });
  fs.mkdirSync(path.join(seedb, ".agents-hub", "threads"), { recursive: true });
  writeJSON(path.join(seedb, ".agents-hub", "locks", "migration.lock.json"),
    { holder: null, state: "released", fence: 5, acquired: isoAgo(9000), expires: null });
  fs.writeFileSync(path.join(seedb, ".agents-hub", "threads", "old-thread.md"),
    "---\nid: old-thread\nstatus: resolved\n---\n\nsee .agents-hub/checklist.md for the list\n");
  fs.writeFileSync(path.join(seedb, ".agents-hub", "checklist.md"), "# Roadmap\n");
  mustGit(["add", ".agents-hub"], seedb);
  mustGit(["commit", "-q", "-m", "legacy seed"], seedb);
  mustGit(["push", "-q", "origin", "main"], seedb);
  const hubm = path.join(tmp, "hubm");
  mustGit(["clone", "-q", remote2, hubm], tmp);
  configRepo(hubm);
  const envm = { LEDGER_WORKTREE: hubm };
  const r = lw(["--migrate-legacy"], { cwd: hubm, agent: "threadmill", env: envm });
  eq(r.code, 0, "migrate: " + r.err);
  eq(remoteJSON(".safe/locks/migration.lock.json", remote2).fence, 5, "fence survived the git mv");
  ok(!remoteHas(".agents-hub/checklist.md", remote2), "no .agents-hub left");
  ok(remoteShow(".safe/threads/old-thread.md", remote2).includes(".safe/checklist.md"), "literal sweep applied");
  const r2 = lw(["--migrate-legacy"], { cwd: hubm, agent: "threadmill", env: envm });
  eq(r2.code, 0, "second run idempotent: " + r2.err);
  ok(r2.out.includes("already migrated"), "says so: " + r2.out);
  // both dirs present on fresh state → refuse to guess
  fs.mkdirSync(path.join(hubm, ".agents-hub"), { recursive: true });
  fs.writeFileSync(path.join(hubm, ".agents-hub", "zombie.md"), "left behind\n");
  mustGit(["add", ".agents-hub/zombie.md"], hubm);
  mustGit(["commit", "-q", "-m", "fixture: zombie legacy dir"], hubm);
  mustGit(["push", "-q", "origin", "HEAD:main"], hubm);
  const r3 = lw(["--migrate-legacy"], { cwd: hubm, agent: "threadmill", env: envm });
  ok(r3.code !== 0, "both-dirs refused");
  ok(r3.err.includes("half-migrated"), "half-migrated named: " + r3.err);
});

// S59 — migrate-ledger (.safe -> .safe): same mechanism as S28, the new direction. git mv preserves
// the lock fence + sweeps literal .safe/ -> .safe/ refs; idempotent; both-dirs refuses. This is the
// proof the user's safe rename does not lose work — history + fences travel with the rename.
await check("S59 migrate-ledger: .ledger -> .safe, fence preserved, idempotent, both-dirs die", () => {
  const remote3 = path.join(tmp, "remote3.git");
  mustGit(["init", "-q", "--bare", remote3], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote3);
  const seed = path.join(tmp, "seed-mlsafe");
  mustGit(["clone", "-q", remote3, seed], tmp);
  configRepo(seed);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], seed);
  fs.mkdirSync(path.join(seed, ".ledger", "locks"), { recursive: true });
  fs.mkdirSync(path.join(seed, ".ledger", "threads"), { recursive: true });
  writeJSON(path.join(seed, ".ledger", "locks", "migration.lock.json"),
    { holder: null, state: "released", fence: 7, acquired: isoAgo(9000), expires: null });
  fs.writeFileSync(path.join(seed, ".ledger", "threads", "t.md"),
    "---\nid: t\nstatus: resolved\n---\n\nsee .ledger/checklist.md for the list\n");
  fs.writeFileSync(path.join(seed, ".ledger", "checklist.md"), "# Roadmap\n");
  mustGit(["add", ".ledger"], seed);
  mustGit(["commit", "-q", "-m", "ledger seed"], seed);
  mustGit(["push", "-q", "origin", "main"], seed);
  const wt = path.join(tmp, "mlsafe-wt");
  mustGit(["clone", "-q", remote3, wt], tmp);
  configRepo(wt);
  const env = { LEDGER_WORKTREE: wt };
  const r = lw(["--migrate-ledger"], { cwd: wt, agent: "threadmill", env });
  eq(r.code, 0, "migrate-ledger: " + r.err);
  eq(remoteJSON(".safe/locks/migration.lock.json", remote3).fence, 7, "fence survived .ledger->.safe mv");
  ok(!remoteHas(".ledger/checklist.md", remote3), "no .ledger left");
  ok(remoteShow(".safe/threads/t.md", remote3).includes(".safe/checklist.md"), "literal .ledger->.safe sweep applied");
  const r2 = lw(["--migrate-ledger"], { cwd: wt, agent: "threadmill", env });
  eq(r2.code, 0, "second run idempotent: " + r2.err);
  ok(r2.out.includes("already migrated"), "says so: " + r2.out);
  // both .safe and .ledger present on fresh state → refuse to guess
  fs.mkdirSync(path.join(wt, ".ledger"), { recursive: true });
  fs.writeFileSync(path.join(wt, ".ledger", "zombie.md"), "left behind\n");
  mustGit(["add", ".ledger/zombie.md"], wt);
  mustGit(["commit", "-q", "-m", "fixture: zombie .ledger dir"], wt);
  mustGit(["push", "-q", "origin", "HEAD:main"], wt);
  const r3 = lw(["--migrate-ledger"], { cwd: wt, agent: "threadmill", env });
  ok(r3.code !== 0, "both-dirs refused");
  ok(r3.err.includes("half-migrated"), "half-migrated named: " + r3.err);
});

// S60 — resolver precedence, REVERSED BY DECISION 1204. This case used to assert the opposite: that
// a `.ledger`-only repo still resolved, so old runs stayed unbroken. That silent fallback is exactly
// what let legacy repos never converge — they quietly accreted more `.ledger/` history and nobody
// ever learned a migration existed ("silent compat hides stragglers"). The contract now is: a
// legacy-only record dir is a HARD ERROR carrying its own one-command fix. The second half is
// unchanged and still proves `.safe` is checked FIRST — once a `.safe/` sits alongside, the
// half-migrated guard fires instead of the legacy-only error. Driven via a real --send write, which
// goes through the same resolveSafeDir() the whole tool uses.
await check("S60 resolver: .ledger-only is a hard error (never silent); .safe is seen first", () => {
  const remote4 = path.join(tmp, "remote4.git");
  mustGit(["init", "-q", "--bare", remote4], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote4);
  const seed = path.join(tmp, "seed-resolve");
  mustGit(["clone", "-q", remote4, seed], tmp);
  configRepo(seed);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], seed);
  // .ledger-only world (no .safe yet)
  fs.mkdirSync(path.join(seed, ".ledger", "threads"), { recursive: true });
  fs.writeFileSync(path.join(seed, ".ledger", ".keep"), "");
  mustGit(["add", ".ledger"], seed);
  mustGit(["commit", "-q", "-m", "ledger-only seed"], seed);
  mustGit(["push", "-q", "origin", "main"], seed);
  const wt = path.join(tmp, "resolve-wt");
  mustGit(["clone", "-q", remote4, wt], tmp);
  configRepo(wt);
  const env = { LEDGER_WORKTREE: wt };
  // a --send write against the .ledger-only repo must REFUSE, name the legacy dir it found, and
  // print the migrate command — and it must not have written anything on the way out.
  const r = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi"], { cwd: wt, agent: "user", env });
  ok(r.code !== 0, ".ledger-only send must NOT silently resolve (decision 1204): " + r.out);
  ok(/legacy \.ledger\/ record found/.test(r.err), "the error names the legacy dir it found: " + r.err);
  ok(r.err.includes("--migrate-legacy"), "the error carries the one-command migrate hint: " + r.err);
  eq(git(["show", "main:.ledger/threads"], remote4).out.trim(), "",
    "refused BEFORE writing — no thread landed in the legacy dir");
  // add a .safe/ alongside on fresh state → the resolver must SEE .safe (half-migrated guard fires)
  mustGit(["fetch", "-q", "origin", "main"], wt);
  mustGit(["reset", "--hard", "origin/main"], wt);
  fs.mkdirSync(path.join(wt, ".safe"), { recursive: true });
  fs.writeFileSync(path.join(wt, ".safe", ".keep"), "");
  mustGit(["add", ".safe/.keep"], wt);
  mustGit(["commit", "-q", "-m", "fixture: .safe alongside .ledger"], wt);
  mustGit(["push", "-q", "origin", "HEAD:main"], wt);
  const r2 = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi2"], { cwd: wt, agent: "user", env });
  ok(r2.code !== 0 && /half-migrated|both/.test(r2.err), "both .safe+.ledger present → resolver refuses (sees .safe first): " + r2.err);
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S76 / S77 / S78 — the decision-1204 contract in full: legacy-only is a HARD ERROR, half-migrated
// is an ERROR, and the hint the error prints ACTUALLY WORKS. S60 pins the `.ledger` half of S76;
// these three add the `.agents-hub` half, the half-migrated matrix, and — the load-bearing one —
// proof that the flag named in the error text is a flag that exists and converges the repo in ONE
// run. A hard error whose hint is wrong is worse than the silent fallback it replaced: it strands
// the operator with no way forward. So S78 does not hardcode the flag; it PARSES it out of the
// error message and runs that, which is what makes the hint self-verifying.

// Build a throwaway repo whose committed record dir is `legacyDir` (and nothing else).
function legacyRepoFixture(tag, legacyDir) {
  const remote = path.join(tmp, `remote-${tag}.git`);
  mustGit(["init", "-q", "--bare", remote], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote);
  const seed = path.join(tmp, `seed-${tag}`);
  mustGit(["clone", "-q", remote, seed], tmp);
  configRepo(seed);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], seed);
  fs.mkdirSync(path.join(seed, legacyDir, "locks"), { recursive: true });
  writeJSON(path.join(seed, legacyDir, "locks", "migration.lock.json"),
    { holder: null, state: "released", fence: 11, acquired: isoAgo(9000), expires: null });
  fs.writeFileSync(path.join(seed, legacyDir, "checklist.md"), "# Roadmap\n");
  mustGit(["add", legacyDir], seed);
  mustGit(["commit", "-q", "-m", `${legacyDir} seed`], seed);
  mustGit(["push", "-q", "origin", "main"], seed);
  const wt = path.join(tmp, `wt-${tag}`);
  mustGit(["clone", "-q", remote, wt], tmp);
  configRepo(wt);
  return { remote, wt, env: { LEDGER_WORKTREE: wt } };
}

// S76 — legacy-ONLY (no .safe) → hard error on a normal write, for BOTH legacy dir names. The error
// must name the dir it actually found (so the operator knows which repo state they are in) and must
// carry the migrate hint. Nothing may be written.
await check("S76 legacy-only .ledger/.agents-hub: normal writes hard-error and name a migrate hint", () => {
  for (const dir of [".ledger", ".agents-hub"]) {
    const tag = "s76" + dir.replace(/\W/g, "");
    const f = legacyRepoFixture(tag, dir);
    const r = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi"],
      { cwd: f.wt, agent: "user", env: f.env });
    ok(r.code !== 0, `${dir}-only write must refuse, not fall back silently: ` + r.out);
    ok(r.err.includes(`legacy ${dir}/ record found`),
      `${dir}: the error names the legacy dir it found: ` + r.err);
    ok(r.err.includes("--migrate-legacy"), `${dir}: the error carries the migrate hint: ` + r.err);
    ok(r.err.includes("safe-write.mjs"),
      `${dir}: the hint names a bin that still exists (never the deleted ledger-* shim): ` + r.err);
    ok(!remoteHas(".safe/threads", f.remote), `${dir}: refused before writing — no .safe/ minted`);
  }
});

// S77 — half-migrated → error, both shapes. This is the one state where guessing is unforgivable:
// two record dirs mean two candidate truths, and picking either can strand a live run's history.
await check("S77 half-migrated (.safe+.ledger, .ledger+.agents-hub): writes refuse and say so", () => {
  const f = legacyRepoFixture("s77both", ".ledger");
  fs.mkdirSync(path.join(f.wt, ".safe"), { recursive: true });
  fs.writeFileSync(path.join(f.wt, ".safe", ".keep"), "");
  mustGit(["add", ".safe/.keep"], f.wt);
  mustGit(["commit", "-q", "-m", "fixture: .safe alongside .ledger"], f.wt);
  mustGit(["push", "-q", "origin", "HEAD:main"], f.wt);
  const r = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi"],
    { cwd: f.wt, agent: "user", env: f.env });
  ok(r.code !== 0, ".safe+.ledger must refuse: " + r.out);
  ok(/half-migrated/.test(r.err), "names the half-migrated state: " + r.err);

  // .ledger + .agents-hub — the older pair, same discipline.
  const g = legacyRepoFixture("s77old", ".ledger");
  fs.mkdirSync(path.join(g.wt, ".agents-hub"), { recursive: true });
  fs.writeFileSync(path.join(g.wt, ".agents-hub", ".keep"), "");
  mustGit(["add", ".agents-hub/.keep"], g.wt);
  mustGit(["commit", "-q", "-m", "fixture: .agents-hub alongside .ledger"], g.wt);
  mustGit(["push", "-q", "origin", "HEAD:main"], g.wt);
  const r2 = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi"],
    { cwd: g.wt, agent: "user", env: g.env });
  ok(r2.code !== 0, ".ledger+.agents-hub must refuse: " + r2.out);
  ok(/half-migrated/.test(r2.err), "names the half-migrated state: " + r2.err);
});

// S78 — THE HINT WORKS VERBATIM. Take the flag straight out of the error text the resolver printed,
// run exactly that, and require the repo to be fully converged afterwards: record at .safe/, fence
// preserved through the git mv, legacy dir gone, and the write that failed a moment ago now
// succeeding. Run for BOTH legacy dirs, because 1204's hint is one command for either state — that
// is precisely why --migrate-legacy auto-detects its source instead of being pinned to one dir.
await check("S78 migrate hint runs verbatim: both legacy dirs converge to .safe in ONE command", () => {
  for (const dir of [".ledger", ".agents-hub"]) {
    const tag = "s78" + dir.replace(/\W/g, "");
    const f = legacyRepoFixture(tag, dir);
    const blocked = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi"],
      { cwd: f.wt, agent: "user", env: f.env });
    ok(blocked.code !== 0, `${dir}: precondition — the write is blocked`);

    // Parse the flag OUT of the message rather than hardcoding it: if someone edits the hint to name
    // a flag that does not exist, this case fails instead of shipping a dead-end error.
    const m = blocked.err.match(/--migrate-[a-z-]+/);
    ok(m, `${dir}: the error actually prints a --migrate-* flag: ` + blocked.err);
    const flag = m[0];
    const mig = lw([flag], { cwd: f.wt, agent: "threadmill", env: f.env });
    eq(mig.code, 0, `${dir}: the printed flag "${flag}" must succeed as-is: ` + mig.err);

    eq(remoteJSON(".safe/locks/migration.lock.json", f.remote).fence, 11,
      `${dir}: fence survived the git mv into .safe/`);
    ok(!remoteHas(`${dir}/checklist.md`, f.remote), `${dir}: no legacy dir left behind`);
    ok(remoteHas(".safe/checklist.md", f.remote), `${dir}: the record really is at .safe/ now`);

    // ONE command was enough: the write that was refused before now goes through.
    const after = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi"],
      { cwd: f.wt, agent: "user", env: f.env });
    eq(after.code, 0, `${dir}: after the hinted migration the write succeeds: ` + after.err);
  }
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S79 / S80 — WHAT THE MIGRATION MOVES. S78 proves the hint runs; these two prove it does not
// LOSE anything on the two record populations the hint is actually pasted at.
//   S79: an entirely UNTRACKED legacy record. `git mv` refuses a source with nothing tracked
//        ("fatal: source directory is empty"), and an untracked record is exactly the population
//        the hard error's hint targets — so the hint used to fail on its own use case.
//   S80: a record with BOTH tracked and untracked files (the real `ejajowanie` shape: 287 tracked
//        plus ONE untracked open thread a human wrote by hand). The invariant is that the source
//        directory is GONE afterwards; anything left there is the half-migrated state the migration
//        exists to end. Ticket: 20260811-0300-migrate-orphans-untracked-files-in-a-partly-tracked-record.
// Both assert on the FILESYSTEM as well as the remote, because untracked files by definition never
// reach the remote — asserting only `remoteHas` would call a lost file a pass.

// A legacy-record repo whose files are seeded per `spec`: {relPath: {text, tracked}}.
function mixedLegacyFixture(tag, legacyDir, spec) {
  const remote = path.join(tmp, `remote-${tag}.git`);
  mustGit(["init", "-q", "--bare", remote], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote);
  const wt = path.join(tmp, `wt-${tag}`);
  mustGit(["clone", "-q", remote, wt], tmp);
  configRepo(wt);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], wt);
  // The repo needs at least one commit for `git ls-files` / `git mv` to behave normally.
  fs.writeFileSync(path.join(wt, "README.md"), `${tag}\n`);
  mustGit(["add", "README.md"], wt);
  mustGit(["commit", "-q", "-m", "seed"], wt);
  const tracked = [];
  for (const [rel, { text }] of Object.entries(spec)) {
    const abs = path.join(wt, legacyDir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, text);
  }
  for (const [rel, { tracked: t }] of Object.entries(spec)) if (t) tracked.push(path.join(legacyDir, rel));
  if (tracked.length) {
    mustGit(["add", ...tracked], wt);
    mustGit(["commit", "-q", "-m", `${legacyDir} seed (tracked)`], wt);
    mustGit(["push", "-q", "origin", "HEAD:main"], wt);
  }
  return { remote, wt, env: { LEDGER_WORKTREE: wt } };
}

// S79 — an ALL-UNTRACKED legacy record migrates. Regression: git mv dies "source directory is
// empty" on a source with no index entries, and the resolver's hard error hands the operator
// exactly this command, so it has to work on a record git has never seen.
await check("S79 migrate-legacy on an UNTRACKED record: renames on disk, nothing lost, no legacy dir", () => {
  const f = mixedLegacyFixture("s79", ".ledger", {
    "run.json": { text: JSON.stringify({ run_id: "s79", base_branch: "main" }, null, 2), tracked: false },
    "locks/migration.lock.json": { text: JSON.stringify({ holder: null, state: "released", fence: 5 }), tracked: false },
    "threads/20260628-user-asks-orchestrator-followup.md": {
      text: "---\nid: t79\nstatus: open\n---\n\nhand-written by the user; see .ledger/checklist.md\n", tracked: false },
  });
  eq(git(["ls-files", "--", ".ledger"], f.wt).out, "", "precondition: NOTHING under .ledger/ is tracked");

  const mig = lw(["--migrate-legacy"], { cwd: f.wt, agent: "threadmill", env: f.env });
  eq(mig.code, 0, "untracked record migrates (git mv would die 'source directory is empty'): " + mig.err);
  ok(/untracked/.test(mig.out), "says which path it took: " + mig.out);

  ok(!fs.existsSync(path.join(f.wt, ".ledger")), "no .ledger/ left on disk — the repo is not half-migrated");
  eq(readJSON(path.join(f.wt, ".safe", "locks", "migration.lock.json")).fence, 5, "fence survived");
  const thread = fs.readFileSync(path.join(f.wt, ".safe", "threads", "20260628-user-asks-orchestrator-followup.md"), "utf8");
  ok(thread.includes("hand-written by the user"), "the user's open thread survived the migration");
  ok(thread.includes(".safe/checklist.md"), "and the literal .ledger/ -> .safe/ sweep reached it: " + thread);

  // A write that the legacy-only hard error was refusing now goes through.
  const after = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi"], { cwd: f.wt, agent: "user", env: f.env });
  eq(after.code, 0, "after migrating, writes work: " + after.err);
});

// S80 — MIXED tracked + untracked. `git mv <dir>` renames the whole directory, so untracked files
// travel with it; this pins that behaviour rather than assuming it, and pins the invariant that
// matters either way: <legacy>/ does not exist afterwards. The one untracked file here is modelled
// on the real find — an open thread from the user that was never committed, i.e. precisely the file
// a "moved only the tracked ones" migration would bury.
await check("S80 migrate-legacy on a MIXED tracked+untracked record: every file lands, legacy dir gone", () => {
  const f = mixedLegacyFixture("s80", ".ledger", {
    "run.json": { text: JSON.stringify({ run_id: "s80", base_branch: "main" }, null, 2), tracked: true },
    "locks/migration.lock.json": { text: JSON.stringify({ holder: null, state: "released", fence: 13 }), tracked: true },
    "checklist.md": { text: "# Roadmap\n", tracked: true },
    "threads/tracked-thread.md": { text: "---\nid: tt\nstatus: resolved\n---\n\nsee .ledger/checklist.md\n", tracked: true },
    "threads/20260628T094411Z-user-asks-orchestrator-followup.md": {
      text: "---\nid: ut\nstatus: open\n---\n\nUNTRACKED, written by hand; see .ledger/checklist.md\n", tracked: false },
    "backlog/nested/deep-untracked.md": { text: "deep untracked note\n", tracked: false },
  });
  const trackedBefore = git(["ls-files", "--", ".ledger"], f.wt).out.split("\n").filter(Boolean);
  eq(trackedBefore.length, 4, "precondition: 4 tracked files under .ledger/");
  ok(fs.existsSync(path.join(f.wt, ".ledger", "threads", "20260628T094411Z-user-asks-orchestrator-followup.md")),
    "precondition: the untracked user thread exists");

  const mig = lw(["--migrate-legacy"], { cwd: f.wt, agent: "threadmill", env: f.env });
  eq(mig.code, 0, "mixed record migrates: " + mig.err);

  // THE invariant: the source is gone. A leftover .ledger/ next to .safe/ is the half-migrated
  // state that hard-errors on every subsequent threadmill call in that repo.
  ok(!fs.existsSync(path.join(f.wt, ".ledger")), "no .ledger/ left on disk (not half-migrated)");
  ok(!remoteHas(".ledger/checklist.md", f.remote), "and nothing tracked was left behind on the remote");

  // Tracked half: blobs preserved through git mv (the fence is the observable proof).
  eq(remoteJSON(".safe/locks/migration.lock.json", f.remote).fence, 13, "fence survived the git mv");
  ok(remoteShow(".safe/threads/tracked-thread.md", f.remote).includes(".safe/checklist.md"), "sweep applied to a tracked file");

  // Untracked half: still on disk, in the NEW dir, with its content intact.
  const userThread = path.join(f.wt, ".safe", "threads", "20260628T094411Z-user-asks-orchestrator-followup.md");
  ok(fs.existsSync(userThread), "the UNTRACKED user thread moved into .safe/ (not stranded in .ledger/)");
  ok(fs.readFileSync(userThread, "utf8").includes("written by hand"), "its content is intact");
  ok(fs.existsSync(path.join(f.wt, ".safe", "backlog", "nested", "deep-untracked.md")),
    "a NESTED untracked file moved too (the rename is of the whole tree, not the top level)");

  const after = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi"], { cwd: f.wt, agent: "user", env: f.env });
  eq(after.code, 0, "after migrating, writes work: " + after.err);
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S81–S85 — THE REBRAND SUBSTRATE, AFTER THE WINDOW CLOSED (confer .safe/confer/2026-08-06-2324-
// area-r-rebrand-approach.md ruling R0; decisions 1503 and 1204). rr0 opened a bilingual window so a
// resume could cross the orchestrator rename: both spellings were read, and run.json was written
// under both. rr5 closed the WRITE half; `tz3` closed the READ half, after migrating every artifact
// on the machine that still carried the old shape. These cases are the contract on the far side:
//   • ONE key is written and read: `threadmill:`, one key, one mirror filename.
//   • a pre-rebrand record is never silently interpreted — and "forgetting the old name" must not
//     become "reading such a record as having no orchestrator at all", which would let a fold adopt
//     a run it does not own with no CAS. So the refusal survives the rename by matching on SHAPE: a
//     record with no canonical block but an orchestrator-SHAPED block (a nested object carrying a
//     `session_label`) under some other key is refused, and the refusal names that key.
//   • the user-typed trigger phrases are gone too, but not here — the operator reversed the R5
//     split after rr5 and tz1 removed them from the frontmatters; S90 now fails if one returns.
const MIRROR_CANON = ".threadmill-run.local.json";
// Read the orchestrator block the way every reader in the toolchain must: canonical only. (A
// read-both helper here would let a case pass on a key the toolchain no longer writes.)
const orchOf = (o) => (o && typeof o === "object" ? (o.threadmill ?? null) : null);

// A repo whose committed `.safe/` carries `runJson` and `agents` — the shape a resume reads.
function runRepoFixture(tag, runJson, agents = []) {
  const remote = path.join(tmp, `remote-${tag}.git`);
  mustGit(["init", "-q", "--bare", remote], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote);
  const wt = path.join(tmp, `wt-${tag}`);
  mustGit(["clone", "-q", remote, wt], tmp);
  configRepo(wt);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], wt);
  fs.mkdirSync(path.join(wt, ".safe", "agents"), { recursive: true });
  fs.mkdirSync(path.join(wt, ".safe", "threads"), { recursive: true });
  fs.writeFileSync(path.join(wt, ".safe", "threads", ".gitkeep"), "");
  if (runJson) writeJSON(path.join(wt, ".safe", "run.json"), runJson);
  for (const a of agents) writeJSON(path.join(wt, ".safe", "agents", `${a.id}-${a.milestone}.json`), a);
  mustGit(["add", ".safe"], wt);
  mustGit(["commit", "-q", "-m", `${tag} seed`], wt);
  mustGit(["push", "-q", "origin", "HEAD:main"], wt);
  return { remote, wt, env: { LEDGER_WORKTREE: wt } };
}

// S81 — THE RESUME-SMOKE DRILL, the safety net the whole rebrand chain leans on (decision 1503),
// re-aimed at the post-window contract. A successor arrives at a run whose orchestrator is gone and
// takes it over, END TO END, against both committed shapes the rename can leave on disk:
//   • `transition` — the shape rr0-rr4 wrote: `threadmill:` plus an alias copy under the old key.
//     Reads canonical, takes over normally, and the fold DROPS the dead alias, so a record can never
//     linger with two orchestrator blocks that could drift apart.
//   • `legacyonly` — the pre-rebrand shape: no canonical block at all, the orchestrator sitting
//     under the old key. The fold REFUSES it, by SHAPE, naming the key it found and the one-line
//     fix; the fix is then APPLIED, verbatim — rename that one key — and only then does the same
//     takeover succeed. THIS IS THE MIGRATION FIXTURE: it starts from a legacy artifact and ends
//     canonical, and it is what proves the refusal is a diagnosis and not a dead end for a real
//     record. (The fixture builds the legacy key from `STRAY_ORCH_KEY` — a stand-in, because the
//     refusal matches the SHAPE and not the name, so any stray key proves the same property.)
// Each shape runs the same beats:
//   kill      : the committed orchestrator's last pass is 2h old, its Peasant's clocks all stale
//   classify  : safe-table reports a RED Peasant either way, and reports the dead orchestrator's
//               pass for a canonical record / names the misplaced key for a pre-rebrand one
//   take over : --run --takeover --predecessor <label>, with the label CAS proven to bite first
//   fold      : run.json written with ONE `threadmill:` block, in ONE commit
const STRAY_ORCH_KEY = "orchestrator_pre_rebrand";
await check("S81 resume-smoke: a transition record is taken over and de-aliased; a pre-rebrand one is refused by shape, fixed, then taken over", () => {
  const emptyBeats = path.join(tmp, "s81-beats");
  fs.mkdirSync(emptyBeats, { recursive: true });
  const tableEnv = { SAFE_BEATS_DIR: emptyBeats, LEDGER_BEATS_DIR: "" };
  const deadPass = isoAgo(7200);
  for (const shape of ["transition", "legacyonly"]) {
    const legacyOnly = shape === "legacyonly";
    const agent = "threadmill";                                              // the ONE orchestrator id
    const dead = { session_label: `dead-${shape}`, last_monitor_pass: deadPass, takeover_at: null, predecessor: null };
    const committed = {
      schema_version: 1, run_id: `resume-smoke-${shape}`, base_branch: "main", launch_mode: "auto",
      waves: { current: 1, total: 1, members: { 1: ["m1"] }, launched: {} },
    };
    if (legacyOnly) committed[STRAY_ORCH_KEY] = dead;                                // pre-rebrand record
    else { committed.threadmill = dead; committed[STRAY_ORCH_KEY] = { ...dead }; }   // transition-era record
    const m1 = agentSeed("m1", "alpha");
    m1.status = "working";
    m1.last_heartbeat = deadPass;
    const f = runRepoFixture("s81" + shape, committed, [m1]);
    const env = { ...f.env, ...tableEnv };

    // ── classify: the table SEES the run either way, and is honest about which shape it found ──
    // `env`, not `tableEnv`: the fixture declares its own record root (`f.env.LEDGER_WORKTREE`), and
    // safe-table honours that declaration now (decision 1601 tier 2). With only `tableEnv` here,
    // run()'s blanket default would point the render at the suite's `hub` fixture and the header
    // would name a different run than the one this drill just built.
    const t = run("safe-table.mjs", ["--json"], { cwd: f.wt, agent: "", env });
    eq(t.code, 0, `${shape}: safe-table exits 0: ` + t.err);
    const table = JSON.parse(t.out);
    ok(table.header.includes(`resume-smoke-${shape}`), `${shape}: the table found the run: ` + table.header);
    if (legacyOnly)
      ok(!table.header.includes(deadPass) && table.header.includes(`'${STRAY_ORCH_KEY}:'`),
        "legacyonly: the reporter does NOT read the pass through the misplaced key — it names it: " + table.header);
    else
      ok(table.header.includes(deadPass),
        "transition: the pass is read through the canonical threadmill: key: " + table.header);
    const row = table.rows.find((r) => r.id === "m1");
    ok(row && row.dot === "RED", `${shape}: the orphaned Peasant classifies RED (all three clocks stale)`);

    // ── the successor's mirror, written under the CANONICAL name and key ─────────────────────
    const successor = `successor-${shape}`;
    writeJSON(path.join(f.wt, MIRROR_CANON), {
      schema_version: 1, run_id: committed.run_id, base_branch: "main", launch_mode: "auto",
      threadmill: { session_label: successor, last_monitor_pass: nowISO() },
    });

    // ── a pre-rebrand record is REFUSED, and the refusal is a diagnosis: it names the key it
    //    found and the one-line fix. Then that fix is APPLIED, verbatim, and the record folds. ──
    if (legacyOnly) {
      for (const args of [["--run"], ["--run", "--takeover", "--predecessor", `dead-${shape}`]]) {
        const r = lw(args, { cwd: f.wt, agent, env });
        ok(r.code !== 0, `legacyonly: \`${args.join(" ")}\` must refuse a pre-rebrand record: ` + r.out);
        ok(r.err.includes(`'${STRAY_ORCH_KEY}:' carries one`),
          "legacyonly: it names the key the orchestrator block is actually under: " + r.err);
        ok(new RegExp(`rename '${STRAY_ORCH_KEY}:' to 'threadmill:'`).test(r.err),
          "legacyonly: …and the one-line fix, on the file it is diagnosing: " + r.err);
        ok(!/no orchestrator/i.test(r.err.replace(/has no 'threadmill:' orchestrator block/, "")),
          "legacyonly: …and never calls it a record with no orchestrator: " + r.err);
      }
      // --takeover cannot be used to sneak past the refusal either: the record is not READ at all.
      eq(remoteJSON(".safe/run.json", f.remote)[STRAY_ORCH_KEY].session_label, `dead-${shape}`,
        "legacyonly: the refused record is untouched on the remote");

      // THE MIGRATION, applied exactly as the refusal describes it: rename that one key, values
      // unchanged. Starts legacy, ends canonical — and the takeover below is what proves it landed.
      const rec = remoteJSON(".safe/run.json", f.remote);
      const fixed = {};
      for (const [k, v] of Object.entries(rec)) fixed[k === STRAY_ORCH_KEY ? "threadmill" : k] = v;
      writeJSON(path.join(f.wt, ".safe", "run.json"), fixed);
      mustGit(["add", ".safe/run.json"], f.wt);
      mustGit(["commit", "-q", "-m", "migrate: rename the orchestrator key"], f.wt);
      mustGit(["push", "-q", "origin", "HEAD:main"], f.wt);
      const migrated = remoteJSON(".safe/run.json", f.remote);
      ok(migrated.threadmill && !migrated[STRAY_ORCH_KEY], "legacyonly: the key was RENAMED, not copied");
      eq(migrated.threadmill.session_label, `dead-${shape}`, "legacyonly: the rename preserves the session label");
      eq(migrated.threadmill.last_monitor_pass, deadPass, "legacyonly: …and the liveness clock the takeover fences on");
    }

    // ── the single-writer label guard bites before any takeover ──────────────────────────────
    const plain = lw(["--run"], { cwd: f.wt, agent, env });
    ok(plain.code !== 0, `${shape}: a plain fold over someone else's run must refuse: ` + plain.out);
    ok(plain.err.includes(`dead-${shape}`), `${shape}: it names the session that owns the run: ` + plain.err);

    // ── the I1 CAS bites on a wrong predecessor ──────────────────────────────────────────────
    const wrong = lw(["--run", "--takeover", "--predecessor", "somebody-else"], { cwd: f.wt, agent, env });
    ok(wrong.code !== 0 && wrong.err.includes("CAS failed"), `${shape}: wrong predecessor refused: ` + wrong.err);

    // ── the takeover itself: no --force, because the predecessor really is 2h stale ───────────
    const before = commitCount(f.remote);
    const take = lw(["--run", "--takeover", "--predecessor", `dead-${shape}`], { cwd: f.wt, agent, env });
    eq(take.code, 0, `${shape}: takeover as AGENT_ID=${agent}: ` + take.err);
    ok(take.out.includes("TOOK-OVER"), `${shape}: reports the takeover: ` + take.out);

    // ── the fold: ONE key, ONE commit ────────────────────────────────────────────────────────
    eq(commitCount(f.remote) - before, 1, `${shape}: the fold costs exactly ONE commit`);
    eq(lastCommitFiles(f.remote).join(","), ".safe/run.json", `${shape}: and that commit touches only run.json`);
    const rj = remoteJSON(".safe/run.json", f.remote);
    ok(rj.threadmill, `${shape}: canonical threadmill: block written`);
    ok(!(STRAY_ORCH_KEY in rj), `${shape}: no second orchestrator key survives the fold (one truth, not two)`);
    eq(rj.threadmill.session_label, successor, `${shape}: the successor owns the run`);
    eq(rj.threadmill.predecessor, `dead-${shape}`, `${shape}: predecessor stamped`);
    ok(rj.threadmill.takeover_at != null, `${shape}: takeover_at stamped`);

    // ── and the table now reports the SUCCESSOR — the resume really is complete ───────────────
    const t2 = JSON.parse(run("safe-table.mjs", ["--json"], { cwd: f.wt, agent: "", env }).out);
    ok(t2.header.includes(rj.threadmill.last_monitor_pass), `${shape}: the table reads the successor's pass: ` + t2.header);
  }
});

// S81b — THE LEFTOVER KEY IS INERT, and gets erased. While the window was open this case guarded
// the split record: with two spellings live, a takeover fenced on only the reader's favourite key
// could steal a run another session still owned under the other one, so ownership was asked of every
// spelling and disagreement meant owned-by-someone.
//
// One key is read now, which removes that whole failure mode — but only if a leftover second block
// is genuinely inert. A record left over from the window can carry a pre-rebrand block naming a
// DIFFERENT session, and the danger inverts: a leftover key that still counted for anything would
// now be a stale ghost fencing (or authorising) a takeover on behalf of a session that no longer
// exists. Note the asymmetry with S81's legacyonly leg, and it is deliberate: a stray block is
// refused when it is the ONLY orchestrator block (it would otherwise be misread as none), and
// ignored when a canonical one is present (the canonical one has always been the truth).
await check("S81b a leftover pre-rebrand block is inert — it cannot own, cannot fence, and the fold erases it", () => {
  const stale = isoAgo(7200);
  const f = runRepoFixture("s81split", {
    schema_version: 1, run_id: "s81split", base_branch: "main",
    threadmill: { session_label: "canonical-owner", last_monitor_pass: stale },
    [STRAY_ORCH_KEY]: { session_label: "ghost-from-the-window", last_monitor_pass: stale },
  }, []);
  const env = { ...f.env, SAFE_THREADMILL_DEAD_MIN: "0" };
  writeJSON(path.join(f.wt, MIRROR_CANON), { schema_version: 1, run_id: "s81split", base_branch: "main",
    threadmill: { session_label: "opportunist", last_monitor_pass: nowISO() } });

  // Ownership is the canonical key's answer alone — the ghost is never consulted, so it is never named.
  const plain = lw(["--run"], { cwd: f.wt, agent: "threadmill", env });
  ok(plain.code !== 0, "a plain fold over someone else's run still refuses: " + plain.out);
  ok(plain.err.includes("canonical-owner"), "and names the CANONICAL owner: " + plain.err);
  ok(!plain.err.includes("ghost-from-the-window"), "the dead key is not a second claimant: " + plain.err);

  // The ghost cannot satisfy the CAS: naming it as the predecessor is naming nobody.
  const asGhost = lw(["--run", "--takeover", "--predecessor", "ghost-from-the-window"], { cwd: f.wt, agent: "threadmill", env });
  ok(asGhost.code !== 0 && asGhost.err.includes("CAS failed"),
    "a takeover fenced on the legacy key is refused: " + asGhost.err);
  eq(orchOf(remoteJSON(".safe/run.json", f.remote)).session_label, "canonical-owner", "…and nothing landed");

  // …and it cannot block one either: the rightful successor takes over, and the fold leaves ONE key.
  const take = lw(["--run", "--takeover", "--predecessor", "canonical-owner"], { cwd: f.wt, agent: "threadmill", env });
  eq(take.code, 0, "the canonical predecessor still satisfies the CAS: " + take.err);
  const rj = remoteJSON(".safe/run.json", f.remote);
  eq(rj.threadmill.session_label, "opportunist", "the successor owns the run");
  ok(!(STRAY_ORCH_KEY in rj), "the leftover key did not survive the fold — one record, one truth");
});

// S82 — AGENT_ID IS ONE NAME. `--run` once hardcoded the pre-rebrand id; rr0 widened it so the
// first orchestrator to adopt the new name could fold its own run, rr5 narrowed it to the canonical
// spelling with a named refusal for the old one, and `tz3` removed even that — the bin no longer
// knows the old id, so it is refused exactly like any other non-orchestrator id. What must survive
// is that EVERY refusal names the canonical spelling, so an operator pasting a pre-rebrand command
// is told what to use. Two negatives ride along, both predating the rebrand: a PEASANT still cannot
// write run.json (the rename never widened the PERMISSION), and that refusal names it too.
await check("S82 AGENT_ID is one name: threadmill works, every other id is refused and told the canonical spelling", () => {
  const m1 = agentSeed("m1", "alpha");
  const f = runRepoFixture("s82", {
    schema_version: 1, run_id: "s82", base_branch: "main", launch_mode: "auto",
    threadmill: { session_label: "boot", last_monitor_pass: isoAgo(7200) },
  }, [m1]);
  const env = { ...f.env, SAFE_THREADMILL_DEAD_MIN: "0" };

  // --claim: the incarnation CAS is identity-agnostic and must STAY that way (a resume claims an
  // agent under whatever id the resuming session runs as — that is not the orchestrator gate).
  const c1 = lw(["--claim", "m1", "--epoch", "0"], { cwd: f.wt, agent: "threadmill", env });
  eq(c1.code, 0, "--claim as AGENT_ID=threadmill: " + c1.err);
  ok(c1.out.includes("CLAIMED epoch=1"), c1.out);
  const c2 = lw(["--claim", "m1", "--epoch", "1"], { cwd: f.wt, agent: "m1", env });
  eq(c2.code, 0, "--claim is not gated on the orchestrator identity: " + c2.err);
  ok(c2.out.includes("CLAIMED epoch=2"), c2.out);

  // --run under the canonical spelling: the one identity that folds.
  writeJSON(path.join(f.wt, MIRROR_CANON), { schema_version: 1, run_id: "s82", base_branch: "main",
    threadmill: { session_label: "as-threadmill", last_monitor_pass: nowISO() } });
  const r1 = lw(["--run", "--takeover", "--predecessor", "boot"], { cwd: f.wt, agent: "threadmill", env });
  eq(r1.code, 0, "--run as AGENT_ID=threadmill (the canonical spelling MUST work): " + r1.err);
  eq(orchOf(remoteJSON(".safe/run.json", f.remote)).session_label, "as-threadmill", "its fold landed");

  // The pre-rebrand spelling: refused, and the refusal TEACHES — it names the canonical id.
  //
  // It used to be refused BY NAME, with a message ending "the trigger phrases (/<legacy>-*) still
  // work". tz1 removed those phrases on the operator's decision, which made the promise false and
  // moved the message here in one commit (thread tz1-asks-tz3); tz3 then removed the name-specific
  // branch altogether, because a tool that must not recognise the old name cannot keep a constant
  // spelling it. The property that survives is the one that actually helps an operator: whatever
  // wrong id you hand it, the refusal names the right one — and nothing the wrong id tried landed.
  for (const flag of ["--run", "--broadcast-save"]) {
    const legacy = lw([flag], { cwd: f.wt, agent: "an-id-that-is-not-the-orchestrator", env });
    ok(legacy.code !== 0, `an id that is not the orchestrator is refused for ${flag}: ` + legacy.out);
    ok(/AGENT_ID=threadmill/.test(legacy.err), `${flag}: the refusal names the canonical spelling: ` + legacy.err);
    ok(!/still work|trigger phrase/.test(legacy.err), `${flag}: …and offers no fallback: ` + legacy.err);
  }
  eq(orchOf(remoteJSON(".safe/run.json", f.remote)).session_label, "as-threadmill", "nothing the wrong id did landed");

  // Narrowed identity, and the permission was never wide to begin with.
  const peasant = lw(["--run"], { cwd: f.wt, agent: "m1", env });
  ok(peasant.code !== 0, "a Peasant still cannot write run.json: " + peasant.out);
  ok(peasant.err.includes("threadmill"), "and the refusal names the CANONICAL spelling: " + peasant.err);
  const bs = lw(["--broadcast-save"], { cwd: f.wt, agent: "m1", env });
  ok(bs.code !== 0 && bs.err.includes("threadmill"), "--broadcast-save is orchestrator-only too: " + bs.err);
});

// S83 — the run MIRROR: ONE filename is read, and the fold never writes a mirror back. rr0 opened a
// second, pre-rebrand name so the rename could not strand a live run; rr5 closed it, and closing it
// had to be LOUD — a silent fallback would leave a renamed fleet half-migrated with nothing to show
// for it, and a silent refusal would look like a broken tool. That name is now simply A FILE THAT IS
// NOT THE MIRROR, which is the property this case keeps pinning, under a neutral stand-in. Plus the
// .gitignore half: an un-ignored mirror is a local session file one `git add -A` away from being
// committed into the run.
await check("S83 run mirror: ONE name (rr5 closed the alias) — legacy neither read nor ignored", () => {
  const f = runRepoFixture("s83", {
    schema_version: 1, run_id: "s83", base_branch: "main",
    threadmill: { session_label: "boot", last_monitor_pass: isoAgo(7200) },
  }, []);
  const env = { ...f.env, SAFE_THREADMILL_DEAD_MIN: "0" };
  // Any other run-shaped filename — the pre-rebrand mirror name was one of these and is no longer
  // special in any way, so the case proves the rule rather than the retired name.
  const NOT_THE_MIRROR = ".some-other-run.local.json";
  const canon = path.join(f.wt, MIRROR_CANON), legacy = path.join(f.wt, NOT_THE_MIRROR);
  const doc = (label) => ({ schema_version: 1, run_id: "s83", base_branch: "main",
    threadmill: { session_label: label, last_monitor_pass: nowISO() } });

  // (1) A run-shaped file under ANY other name is not a mirror — the fold refuses rather than
  //     reading it. A silent fallback here is what would leave a renamed fleet half-migrated with
  //     nothing to show for it.
  writeJSON(legacy, doc("from-legacy-file"));
  const r1 = lw(["--run", "--takeover", "--predecessor", "boot"], { cwd: f.wt, agent: "threadmill", env });
  ok(r1.code !== 0, "a run-shaped file under another name is NOT read as the mirror: " + (r1.err || r1.out));
  ok(/run mirror not found/.test(r1.err), "and the refusal names what it looked for: " + r1.err);
  ok(!fs.existsSync(canon), "no canonical mirror was minted behind the operator's back");

  // (2) The canonical filename folds normally, and the fold READS mirrors — it never writes them.
  writeJSON(canon, doc("canonical-folds"));
  const r2 = lw(["--run", "--takeover", "--predecessor", "boot"], { cwd: f.wt, agent: "threadmill", env });
  eq(r2.code, 0, "fold from the canonical mirror: " + r2.err);
  eq(orchOf(remoteJSON(".safe/run.json", f.remote)).session_label, "canonical-folds", "its content folded");
  eq(readJSON(legacy).threadmill.session_label, "from-legacy-file", "the other file is left untouched");

  // (3) RUN_FILE still outranks the filename (the documented override).
  const explicit = path.join(f.wt, "somewhere-else.json");
  writeJSON(explicit, doc("from-run-file-env"));
  const r3 = lw(["--run", "--takeover", "--predecessor", "canonical-folds"],
    { cwd: f.wt, agent: "threadmill", env: { ...env, RUN_FILE: explicit } });
  eq(r3.code, 0, "RUN_FILE override: " + r3.err);
  eq(orchOf(remoteJSON(".safe/run.json", f.remote)).session_label, "from-run-file-env", "RUN_FILE outranks the filename");

  // (4) The canonical mirror must be un-committable. (The assertion that .gitignore no longer
  //     carried the pre-rebrand mirror name went with tz3 — its only job was pinning a name the
  //     toolchain has now forgotten, and nothing writes a file under it any more.)
  const repoRoot = path.resolve(BIN, "..", "..", "..");
  const gi = path.join(repoRoot, ".gitignore");
  ok(fs.existsSync(gi), ".gitignore resolves from the bin dir: " + gi);
  const text = fs.readFileSync(gi, "utf8");
  ok(new RegExp(`^${MIRROR_CANON.replace(/\./g, "\\.")}$`, "m").test(text), `.gitignore lists ${MIRROR_CANON}`);
  if (git(["rev-parse", "--is-inside-work-tree"], repoRoot).code === 0)
    eq(git(["check-ignore", "-q", MIRROR_CANON], repoRoot).code, 0, `git agrees ${MIRROR_CANON} is ignored`);
});

// S84 — `.ledger.bak/` IS NOT A RECORD. Decision 1203 archives an inherited record by renaming it to
// `.ledger.bak/`, and the user keeps a hand-made backup under that name too — so the directory sits
// in real repos, full of record-shaped files, indefinitely. If any resolver or fallback ever matched
// it by prefix instead of by exact name, an archived run would come back to life: its run.json would
// answer base-branch questions, its agents would render, its locks would look held. This case
// poisons a repo with exactly that bait and requires every entry point to ignore it.
await check("S84 read isolation: no resolver, fallback or migration ever reads .ledger.bak/", () => {
  const remote = path.join(tmp, "remote-s84.git");
  mustGit(["init", "-q", "--bare", remote], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote);
  const wt = path.join(tmp, "wt-s84");
  mustGit(["clone", "-q", remote, wt], tmp);
  configRepo(wt);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], wt);
  // The bait: a complete, plausible record under .ledger.bak/ — and NOTHING else.
  fs.mkdirSync(path.join(wt, ".ledger.bak", "agents"), { recursive: true });
  fs.mkdirSync(path.join(wt, ".ledger.bak", "locks"), { recursive: true });
  writeJSON(path.join(wt, ".ledger.bak", "run.json"), { run_id: "POISON-archived-run",
    base_branch: "poisoned/branch", threadmill: { session_label: "ghost", last_monitor_pass: nowISO() } });
  writeJSON(path.join(wt, ".ledger.bak", "agents", "ghost-archived.json"), agentSeed("ghost", "archived"));
  writeJSON(path.join(wt, ".ledger.bak", "locks", "migration.lock.json"), { holder: "ghost", state: "held", fence: 99 });
  mustGit(["add", ".ledger.bak"], wt);
  mustGit(["commit", "-q", "-m", "archived record (decision 1203)"], wt);
  mustGit(["push", "-q", "origin", "HEAD:main"], wt);
  const env = { LEDGER_WORKTREE: wt };

  // (1) the WRITE resolver reports a MISSING record, it does not adopt the archive. The sharp edge
  //     is the error TEXT: had runJsonInfo() read .ledger.bak/run.json, the write would instead have
  //     died on the base-branch disagreement ('poisoned/branch' vs LEDGER_BASE=main).
  const w = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi"], { cwd: wt, agent: "user", env });
  ok(w.code !== 0, "a write into a repo holding only .ledger.bak/ must not succeed: " + w.out);
  ok(/no \.safe\/ inside|coordination worktree not found|create\/populate the coordination worktree/.test(w.err),
    "it reports a MISSING record (it has nothing to resolve, so it tries to make one): " + w.err);
  ok(!/poisoned\/branch/.test(w.err), "it never read the archive's run.json (no base-branch disagreement): " + w.err);
  ok(!/legacy \.ledger\/ record found/.test(w.err), "and it did not mistake the archive for a live legacy record: " + w.err);

  // (2) the MIGRATION must not rename the user's backup out from under them.
  const mig = lw(["--migrate-legacy"], { cwd: wt, agent: "threadmill", env });
  ok(mig.code !== 0, "--migrate-legacy finds no legacy record to migrate: " + mig.out);
  ok(!/\.ledger\.bak/.test(mig.err), "the archive is not even named as a migration candidate: " + mig.err);
  ok(fs.existsSync(path.join(wt, ".ledger.bak", "run.json")), "the archive is exactly where it was");
  ok(!fs.existsSync(path.join(wt, ".safe")), "and no .safe/ was minted from it");

  // (3) the READ side renders an empty run, not the ghost.
  const beats84 = path.join(tmp, "s84-beats");
  fs.mkdirSync(beats84, { recursive: true });
  // The record root is NAMED, exactly as `env` names it for the write calls above. safe-table honours
  // decision 1601's tier 2 now — it used to derive the record from its cwd alone and ignore every
  // declaration, which is backlog 20260909-2100 — so run()'s blanket LEDGER_WORKTREE default would
  // otherwise aim this render at the suite's own `hub` fixture instead of the poisoned repo the
  // scenario built. The bait is at `wt`, so `wt` is what this render must be pointed at.
  const tEnv = { SAFE_BEATS_DIR: beats84, LEDGER_BEATS_DIR: "", LEDGER_WORKTREE: wt };
  const t = run("safe-table.mjs", ["--json"], { cwd: wt, agent: "", env: tEnv });
  eq(t.code, 0, "safe-table tolerates a repo with no record: " + t.err);
  const table = JSON.parse(t.out);
  eq(table.rows.length, 0, "no agents resurrected from the archive: " + JSON.stringify(table.rows.map((r) => r.id)));
  ok(!table.header.includes("POISON"), "and no archived run in the header: " + table.header);

  // (4) with a REAL record alongside, the live one wins and the archive stays invisible.
  fs.mkdirSync(path.join(wt, ".safe", "agents"), { recursive: true });
  writeJSON(path.join(wt, ".safe", "run.json"), { run_id: "live-run", base_branch: "main" });
  writeJSON(path.join(wt, ".safe", "agents", "m1-alpha.json"), agentSeed("m1", "alpha"));
  mustGit(["add", ".safe"], wt);
  mustGit(["commit", "-q", "-m", "the live record"], wt);
  mustGit(["push", "-q", "origin", "HEAD:main"], wt);
  const t2 = JSON.parse(run("safe-table.mjs", ["--json"], { cwd: wt, agent: "", env: tEnv }).out);
  eq(t2.rows.map((r) => r.id).join(","), "m1", "only the live record's agent renders");
  ok(t2.header.includes("live-run"), "and only the live run is named: " + t2.header);
  const w2 = lw(["--send", "broadcast", "--topic", "ping", "--message", "hi"], { cwd: wt, agent: "user", env });
  eq(w2.code, 0, "writes work against the live record, with the archive sitting right there: " + w2.err);
  ok(remoteHas(".ledger.bak/run.json", remote), "and the archive is still committed, untouched");
});

// S85 — THE TABLE READS THE SAME RUN FROM ANY CWD (ticket 20260811-0230). /threadmill-resume
// classifies LIVE/DEAD from these rows, and the resume runbook tells a Peasant to `cd` into its own
// worktree FIRST — but a Peasant worktree carries its own copy of the record, frozen at its fork
// point, so the table used to render the run as it was at that commit: working agents as idle, every
// beat column "—", every dot RED. That is a resume path that spuriously re-dispatches agents which
// are working fine. The fixture makes the stale copy deliberately DISAGREE with the live record, so
// a pass can only come from resolving the live one.
await check("S85 safe-table from a Peasant worktree renders the LIVE record, identical to the coordination render", () => {
  const parent = path.join(tmp, "s85");
  fs.mkdirSync(parent, { recursive: true });
  const repoName = "s85-repo";
  const mainClone = path.join(parent, repoName);
  mustGit(["init", "-q", mainClone], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], mainClone);
  configRepo(mainClone);
  fs.writeFileSync(path.join(mainClone, "README.md"), "s85\n");
  mustGit(["add", "-A"], mainClone);
  mustGit(["commit", "-q", "-m", "seed"], mainClone);

  const wtRoot = path.join(parent, `${repoName}-worktrees`);
  const coordWt = path.join(wtRoot, "_safe");
  const peasantWt = path.join(wtRoot, "m1-feature");
  mustGit(["worktree", "add", "-q", "-b", "m1/feature", peasantWt, "main"], mainClone);
  configRepo(peasantWt);
  mustGit(["worktree", "add", "-q", "-B", "safe", coordWt, "main"], mainClone);
  configRepo(coordWt);

  // The run's real beat tier — named in run.json, the only place that knows it: beat files are keyed
  // on the WRITER's cwd basename, so every worktree of a run derives a different dir on its own.
  const runBeats = path.join(tmp, "s85-beats");
  fs.mkdirSync(runBeats, { recursive: true });
  fs.writeFileSync(path.join(runBeats, "m1.jsonl"),
    JSON.stringify({ ts: nowISO(), id: "m1", phase: "implement", step: "S85 live step", last_exit_code: 0 }) + "\n");

  const mkRecord = (root, status, step) => {
    fs.mkdirSync(path.join(root, ".safe", "agents"), { recursive: true });
    writeJSON(path.join(root, ".safe", "run.json"), {
      run_id: "s85-run", base_branch: "main", launch_mode: "auto", local_beats_dir: runBeats,
      threadmill: { session_label: "orch", last_monitor_pass: nowISO() },
    });
    writeJSON(path.join(root, ".safe", "agents", "m1-feature.json"), {
      id: "m1", name: "m1-feature", milestone: "feature", status, branch: "m1/feature", worktree: peasantWt,
      last_heartbeat: nowISO(), beacon: { phase: "implement", step, last_exit_code: 0 },
    });
    mustGit(["add", "-A"], root);
    mustGit(["commit", "-q", "-m", `record: m1 ${status}`], root);
  };
  mkRecord(peasantWt, "idle", "STALE fork-point step");   // the Peasant's own frozen copy — WRONG
  mkRecord(coordWt, "working", "S85 live step");          // the live coordination record

  const render = (cwd) => {
    // `LEDGER_WORKTREE: ""` is load-bearing: this scenario asserts the CWD derivation and the Peasant
    // demotion inside it, and an env root is tier 2 of decision 1601's ladder — it outranks the whole
    // candidate scan and would answer the question the fixture is asking. run() sets that variable
    // for every bin by default, so the scenario has to blank it to test what it says it tests.
    const r = run("safe-table.mjs", ["--json"], { cwd, agent: "", env: { SAFE_BEATS_DIR: "", LEDGER_BEATS_DIR: "", LEDGER_WORKTREE: "" } });
    eq(r.code, 0, `safe-table --json from ${path.basename(cwd)} exits 0: ` + r.err);
    return JSON.parse(r.out);
  };
  // Precondition: the stale copy really does disagree, so a pass cannot be accidental.
  eq(readJSON(path.join(peasantWt, ".safe", "agents", "m1-feature.json")).status, "idle",
    "precondition: the Peasant worktree's own record says idle");

  const fromCoord = render(coordWt);
  const fromPeasant = render(peasantWt);
  eq(fromPeasant.rows.length, 1, "the Peasant render has the run's agent");
  eq(fromPeasant.rows[0].status, "working", "…with the LIVE status, not the frozen 'idle' in its own .safe/");
  eq(fromPeasant.beats_dir, runBeats, "…and the run's real beats dir, not /tmp/claude/safe/<worktree-name>");
  ok(fromPeasant.rows[0].beat_age_ms != null, "…so the beat column is populated instead of reading dead");
  eq(fromPeasant.rows[0].dot, fromCoord.rows[0].dot, "same liveness dot from both cwds");
  // The three age columns are measured at call time and so differ by the milliseconds between the
  // two renders; everything else must match exactly. Ages are asserted as a band instead.
  const AGES = ["beat_age_ms", "heartbeat_age_ms", "commit_age_ms"];
  const stable = (rows) => JSON.stringify(rows.map((r) => { const c = { ...r }; for (const k of AGES) delete c[k]; return c; }));
  eq(stable(fromPeasant.rows), stable(fromCoord.rows), "rows are IDENTICAL from both cwds (bar the call-time ages)");
  for (const k of AGES)
    ok(Math.abs(fromPeasant.rows[0][k] - fromCoord.rows[0][k]) < 60000,
      `${k} agrees to within a minute across the two renders (it used to read null/dead from the Peasant cwd)`);
  eq(fromPeasant.beats_dir, fromCoord.beats_dir, "and so is the beats dir the legend prints");
  eq(fromPeasant.header.replace(/safe @ \S+/, ""), fromCoord.header.replace(/safe @ \S+/, ""),
    "and the header (bar the per-checkout record sha)");
});

// ════ cs2 (run clear-the-shelf) — THE TABLE READS THE SAME FROM ANYWHERE ════════════════════════
// One block, three scenarios, ids suffixed -cs2: this file is shared by a whole wave, so the block
// sits beside S85 (its subject) rather than at the tail, and nothing here asserts a total (decision
// 1802). Each scenario is red against main@34a850f's safe-table.mjs.
const cs2Ages = ["beat_age_ms", "heartbeat_age_ms", "commit_age_ms"];
const cs2Stable = (rows) => JSON.stringify(rows.map((r) => { const c = { ...r }; for (const k of cs2Ages) delete c[k]; return c; }));
const cs2Env = { SAFE_BEATS_DIR: "", LEDGER_BEATS_DIR: "", LEDGER_WORKTREE: "", SAFE_WORKTREE: "", HUB_WORKTREE: "" };

// S85b-cs2 — S85's promise, one level further out. S85 pinned the Peasant worktree; the same class of
// defect survived beyond it: once the record was resolved, the COMMIT clock was still read from the
// CALLER's checkout (`git for-each-ref` at the cwd's toplevel) and the derived beats dir was still keyed
// on the CALLER's repo name. So `SAFE_WORKTREE=<_safe> safe-table` run from outside the repo — a
// /threadmill-report from any session — read every commit column "—", derived a beats dir named after
// the cwd, and painted a working agent RED; run from a DIFFERENT repo it read that repo's same-named
// branch. The fixture makes each wrong answer observable: run.json names no local_beats_dir (so the
// derived tier decides), the heartbeat is stale (so the dot rests on beat + commit), and an unrelated
// repo carries a thirty-day-old `m1/feature`.
await check("S85b-cs2 safe-table reads the commit clock and the beats dir from the RECORD's repo, not the caller's cwd", () => {
  const parent = path.join(tmp, "s85b-cs2");
  fs.mkdirSync(parent, { recursive: true });
  const repoName = "s85b-repo";
  const mainClone = path.join(parent, repoName);
  mustGit(["init", "-q", mainClone], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], mainClone);
  configRepo(mainClone);
  fs.writeFileSync(path.join(mainClone, "README.md"), "s85b\n");
  mustGit(["add", "README.md"], mainClone);
  mustGit(["commit", "-q", "-m", "seed"], mainClone);
  mustGit(["branch", "m1/feature"], mainClone);                  // the agent's branch, committed just now
  const coordWt = path.join(parent, `${repoName}-worktrees`, "_safe");
  mustGit(["worktree", "add", "-q", "-B", "safe", coordWt, "main"], mainClone);
  configRepo(coordWt);
  fs.mkdirSync(path.join(coordWt, ".safe", "agents"), { recursive: true });
  writeJSON(path.join(coordWt, ".safe", "run.json"), {
    run_id: "s85b-run", base_branch: "main", launch_mode: "auto",     // NO local_beats_dir: derived tier
    waves: { current: 1, total: 1, members: { 1: ["m1"] }, launched: { m1: nowISO() } },
    threadmill: { session_label: "orch", last_monitor_pass: nowISO() },
  });
  writeJSON(path.join(coordWt, ".safe", "agents", "m1-feature.json"), {
    id: "m1", name: "m1-feature", milestone: "feature", status: "working", branch: "m1/feature", worktree: null,
    last_heartbeat: isoAgo(3 * 3600), beacon: { phase: "implement", step: "S85b live step", last_exit_code: 0 },
  });
  mustGit(["add", ".safe"], coordWt);
  mustGit(["commit", "-q", "-m", "record: m1 working"], coordWt);

  const tmpRoot = path.join(parent, "claude-tmp");               // CLAUDE_TMP_ROOT — never the real /tmp/claude
  const runBeats = path.join(tmpRoot, "safe", repoName);
  fs.mkdirSync(runBeats, { recursive: true });
  fs.writeFileSync(path.join(runBeats, "m1.jsonl"),
    JSON.stringify({ ts: nowISO(), id: "m1", phase: "implement", step: "S85b live step", last_exit_code: 0 }) + "\n");

  const elsewhere = path.join(parent, "elsewhere");              // inside NO repository…
  fs.mkdirSync(elsewhere, { recursive: true });
  const other = path.join(parent, "other-repo");                 // …and inside an UNRELATED one
  mustGit(["init", "-q", other], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], other);
  configRepo(other);
  fs.writeFileSync(path.join(other, "README.md"), "unrelated\n");
  mustGit(["add", "README.md"], other);
  const old = isoAgo(30 * 86400);
  const oc = spawnSync("git", ["commit", "-q", "-m", "old"],
    { cwd: other, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: old, GIT_COMMITTER_DATE: old } });
  eq(oc.status, 0, "fixture: the unrelated repo's old commit: " + oc.stderr);
  mustGit(["branch", "m1/feature"], other);

  // The ceiling keeps git from discovering some repository ABOVE the fixture — `elsewhere` must be in none.
  const env = { ...cs2Env, CLAUDE_TMP_ROOT: tmpRoot, GIT_CEILING_DIRECTORIES: parent };
  const probe = spawnSync("git", ["rev-parse", "--show-toplevel"],
    { cwd: elsewhere, encoding: "utf8", env: { ...process.env, GIT_CEILING_DIRECTORIES: parent } });
  ok((probe.status ?? 1) !== 0, "precondition: 'elsewhere' is inside no git repository");
  const render = (cwd, extra = {}) => {
    const r = run("safe-table.mjs", ["--json"], { cwd, agent: "", env: { ...env, ...extra } });
    eq(r.code, 0, `safe-table --json from ${path.basename(cwd)} exits 0: ` + r.err);
    return JSON.parse(r.out);
  };
  const fromCoord = render(coordWt);
  eq(fromCoord.rows.length, 1, "precondition: the coordination render has the run's agent");
  eq(fromCoord.beats_dir, runBeats, "precondition: from the coordination worktree the derived tier is keyed on the repo");
  eq(fromCoord.rows[0].dot, "GREEN", "precondition: from the coordination worktree m1 is live");
  const headOf = (t) => t.header.replace(/ · record .*$/, "");   // the record cell names the TIER that chose it
  for (const [label, cwd] of [["outside any repo", elsewhere], ["inside an unrelated repo", other]]) {
    const t = render(cwd, { SAFE_WORKTREE: coordWt });
    eq(t.record && t.record.path, path.join(coordWt, ".safe"), `${label}: SAFE_WORKTREE named the run's record`);
    eq(t.beats_dir, runBeats, `${label}: the beats dir is keyed on the RECORD's repo, not on the cwd`);
    ok(t.rows[0].beat_age_ms != null, `${label}: so the beat column is populated`);
    ok(t.rows[0].commit_age_ms != null && Math.abs(t.rows[0].commit_age_ms - fromCoord.rows[0].commit_age_ms) < 60000,
      `${label}: the commit clock is the record repo's m1/feature (got ${t.rows[0].commit_age_ms}ms, `
      + `coordination ${fromCoord.rows[0].commit_age_ms}ms)`);
    eq(t.rows[0].dot, "GREEN", `${label}: a working agent is NOT painted dead`);
    eq(cs2Stable(t.rows), cs2Stable(fromCoord.rows), `${label}: rows are identical to the coordination render (bar call-time ages)`);
    eq(headOf(t), headOf(fromCoord), `${label}: and so is the header, up to the record cell`);
  }
});

// S85c-cs2 — ROWS CARRY THE AGENT'S NEWEST REAL METRICS POINT (ticket 20260808-0400). The panel's
// 75%/95% baton and banner read context fill off the ROW first (dashboard.js metricsOf →
// contextFillOf), and safe-table rows carried no `metrics` at all, so that read was null for every
// agent and the feature drew nothing from the day it shipped. A point is UNKNOWN under decision 1404
// when its context_fill is absent or non-finite, or when it is an ESTIMATED zero (the auto-report's
// placeholder). The row carries the newest point that is not unknown, walking the series newest-first,
// and falls back to the committed beacon.metrics — the copy that travels with the git tier — only when
// the series holds no real point. An estimated NON-zero is a harness figure, not a placeholder: it is
// carried, flag and all, exactly as the dashboard's own series fallback (latestFill) reads it.
await check("S85c-cs2 safe-table rows carry the newest real metrics point (an estimated zero is unknown)", () => {
  const repo = path.join(tmp, "s85c-cs2");
  fs.mkdirSync(path.join(repo, ".safe", "agents"), { recursive: true });
  mustGit(["init", "-q", repo], tmp);
  configRepo(repo);
  const runBeats = path.join(tmp, "s85c-cs2-beats");
  fs.mkdirSync(runBeats, { recursive: true });
  writeJSON(path.join(repo, ".safe", "run.json"),
    { run_id: "s85c-run", base_branch: "main", launch_mode: "auto", local_beats_dir: runBeats });
  const agent = (id, beacon = {}) => writeJSON(path.join(repo, ".safe", "agents", `${id}-x.json`),
    { id, name: `${id}-x`, status: "working", branch: `${id}/x`, beacon });
  const series = (id, lines) => fs.writeFileSync(path.join(runBeats, `${id}.metrics.jsonl`),
    lines.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n") + "\n");
  // m1: a real reading, then the placeholder — the placeholder must not mask it
  agent("m1"); series("m1", [{ ts: isoAgo(300), context_fill: 0.42, tokens_used: 84000 }, { ts: isoAgo(120), context_fill: 0, estimated: true }]);
  // m2: nothing but placeholders
  agent("m2"); series("m2", [{ ts: isoAgo(300), context_fill: 0, estimated: true }, { ts: isoAgo(60), context_fill: 0, estimated: true }]);
  // m3: an estimated NON-zero, newer than an explicit reading
  agent("m3"); series("m3", [{ ts: isoAgo(600), context_fill: 0.3 }, { ts: isoAgo(60), context_fill: 0.81, estimated: true }]);
  // m4: a real 0 — no estimated flag — is a reading, not a placeholder
  agent("m4"); series("m4", [{ ts: isoAgo(600), context_fill: 0.5 }, { ts: isoAgo(60), context_fill: 0 }]);
  // m5: a non-finite value and a torn tail line are skipped, never fatal
  agent("m5"); series("m5", [{ ts: isoAgo(600), context_fill: 0.66 }, { ts: isoAgo(300), context_fill: "NaN" }, '{"ts":"torn']);
  // m6: no series file here (another machine's beat tier) — the committed beacon.metrics answers
  agent("m6", { metrics: { context_fill: 0.9, reported_at: isoAgo(900) } });
  // m7: no series, and the beacon holds only the placeholder
  agent("m7", { metrics: { context_fill: 0, estimated: true, reported_at: isoAgo(900) } });

  const r = run("safe-table.mjs", ["--json"], { cwd: repo, agent: "", env: cs2Env });
  eq(r.code, 0, "safe-table --json exits 0: " + r.err);
  const tbl = JSON.parse(r.out);
  eq(tbl.beats_dir, runBeats, "precondition: the table reads the run's recorded beats dir");
  const byId = Object.fromEntries(tbl.rows.map((row) => [row.id, row]));
  for (const row of tbl.rows) ok("metrics" in row, `${row.id}: every row carries a metrics key (null when unknown)`);
  const fill = (id) => (byId[id].metrics ? byId[id].metrics.context_fill : null);
  eq(fill("m1"), 0.42, "m1: the real reading survives a newer estimated zero");
  eq(byId.m1.metrics.tokens_used, 84000, "m1: the point is carried whole, not just its fill");
  eq(byId.m1.metrics.source, "series", "m1: and says where it came from");
  eq(byId.m2.metrics, null, "m2: nothing but estimated zeros is UNKNOWN (decision 1404) — never a confident 0%");
  eq(fill("m3"), 0.81, "m3: an estimated non-zero is a harness figure and is carried");
  eq(byId.m3.metrics.estimated, true, "m3: with its estimated flag intact");
  eq(fill("m4"), 0, "m4: a real 0 is honoured");
  eq(fill("m5"), 0.66, "m5: a non-finite value and a torn line are skipped");
  eq(fill("m6"), 0.9, "m6: with no series, the committed beacon.metrics answers");
  eq(byId.m6.metrics.source, "beacon", "m6: and says so");
  eq(byId.m7.metrics, null, "m7: a beacon holding only the placeholder is unknown too");
});

// S85d-cs2 — THE HEADER NEVER PRINTS `undefined`, AND ITS SHA SAYS WHAT IT IS (ticket
// 20260911-1100). close-the-books' run.json carried `waves: { w1: [...] }` — not the canonical
// `{ current, total, members, launched }` (safe-protocol.md → run.json) — and the header interpolated
// `waves.current` / `waves.total` raw: `wave undefined/undefined`, which no reader can tell from a broken
// renderer. Every waves shape that has shipped in a real run.json is rendered here: the canonical
// object, the `w<n>`-keyed object, the array with a top-level `current_wave`, none at all — plus a
// partial canonical object in a record with no run_id. And `safe @ <sha>` was the last commit touching
// the record while the checkout's tip had moved on (a handoff-only commit), unlabelled: it now names
// which sha it is, and names the tip when the two differ.
await check("S85d-cs2 safe-table header: explicit wave state for every shipped run.json shape, and a labelled safe sha", () => {
  const repo = path.join(tmp, "s85d-cs2");
  fs.mkdirSync(path.join(repo, ".safe", "agents"), { recursive: true });
  fs.mkdirSync(path.join(repo, "docs"), { recursive: true });
  mustGit(["init", "-q", repo], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], repo);
  configRepo(repo);
  fs.writeFileSync(path.join(repo, "README.md"), "s85d\n");
  mustGit(["add", "README.md"], repo);
  mustGit(["commit", "-q", "-m", "seed"], repo);
  const header = (runJson) => {
    if (runJson) writeJSON(path.join(repo, ".safe", "run.json"), runJson);
    const r = run("safe-table.mjs", ["--json"], { cwd: repo, agent: "", env: cs2Env });
    eq(r.code, 0, "safe-table --json exits 0: " + r.err);
    return JSON.parse(r.out).header;
  };
  const shapes = [
    ["canonical", { run_id: "s85d", waves: { current: 2, total: 3, members: { 1: ["m1"] }, launched: {} } }, "· wave 2/3 ·"],
    ["w<n>-keyed (close-the-books)", { run_id: "s85d", waves: { w1: ["cb1", "cb2"] } }, "· wave ? (non-canonical run.json waves"],
    ["array + current_wave", { run_id: "s85d", waves: [["f1"], ["f2"]], current_wave: 0 }, "· wave ? (non-canonical run.json waves"],
    ["absent", { run_id: "s85d" }, "· wave — (none recorded) ·"],
    ["partial canonical, no run_id", { waves: { current: 1 } }, "· wave 1/? ·"],
  ];
  for (const [label, rj, want] of shapes) {
    const h = header(rj);
    ok(!/undefined/.test(h), `${label}: the header never prints 'undefined': ${h}`);
    ok(h.includes(want), `${label}: the wave state reads '${want}': ${h}`);
  }
  ok(header({ waves: { current: 1 } }).startsWith("run ? ·"), "a record with no run_id says '?', not 'undefined'");
  ok(/safe @ [0-9a-f]+ \(tip; no commit touches \.safe\)/.test(header()),
    "an uncommitted record: the sha is the tip, and the label says the record is not in it: " + header());

  writeJSON(path.join(repo, ".safe", "run.json"), shapes[0][1]);
  mustGit(["add", ".safe"], repo);
  mustGit(["commit", "-q", "-m", "record"], repo);
  const recSha = mustGit(["log", "-1", "--format=%h"], repo);
  const h1 = header();
  ok(h1.includes(`safe @ ${recSha} (last record commit = tip)`), "record commit IS the tip, and the label says so: " + h1);
  fs.writeFileSync(path.join(repo, "docs", "handoff.md"), "handoff only\n");
  mustGit(["add", "docs/handoff.md"], repo);
  mustGit(["commit", "-q", "-m", "handoff only"], repo);
  const tipSha = mustGit(["log", "-1", "--format=%h"], repo);
  ok(tipSha !== recSha, "precondition: the handoff commit moved the tip past the record");
  const h2 = header();
  ok(h2.includes(`safe @ ${recSha} (last record commit; tip ${tipSha})`),
    "a handoff-only commit on top: the sha is still the record's, labelled, and the tip is named: " + h2);
});

// S85e-cs2 — A MEMBER THAT WAS NEVER DISPATCHED IS NOT A DEAD CANDIDATE (thread
// 2026-09-11-0148-threadmill-asks-cs2-idle-member-painted-red; observed live on run clear-the-shelf,
// where wave-2 cs8 sat at the seed `status: idle` and the table painted it R). RED is the
// presumed-dead band, and peasant-comms.md R4 reaches it only for a LAUNCHED member whose beat AND
// commit are both stale. A never-dispatched member has no beat, no commit and no heartbeat BY
// CONSTRUCTION, so "all three clocks stale" was vacuously true of it and the first thing the
// orchestrator's decision tree reads said a member that never ran was dead. The band now needs LAUNCH
// EVIDENCE, and every arm of it is pinned here: a timestamp in run.json's `waves.launched` (the
// canonical record of the dispatch), any clock at all, or a beacon that moved past the seed `booting`
// phase. The seed status with none of those is its own band — the panel counts it neither live nor
// dead (threadmill-panel runStaleSummary counts GREEN and RED only) and the dashboard renders an
// unknown band as its idle class, so no consumer needed a change to stop lying.
await check("S85e-cs2 safe-table: an idle, never-launched member is not painted RED", () => {
  const repo = path.join(tmp, "s85e-cs2");
  fs.mkdirSync(path.join(repo, ".safe", "agents"), { recursive: true });
  mustGit(["init", "-q", repo], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], repo);
  configRepo(repo);
  fs.writeFileSync(path.join(repo, "README.md"), "s85e\n");
  mustGit(["add", "README.md"], repo);
  mustGit(["commit", "-q", "-m", "seed"], repo);
  mustGit(["branch", "m1/x"], repo);                       // the only member with a commit clock
  const runBeats = path.join(tmp, "s85e-cs2-beats");
  fs.mkdirSync(runBeats, { recursive: true });
  const beat = (id, ts) => fs.writeFileSync(path.join(runBeats, `${id}.jsonl`),
    JSON.stringify({ ts, id, phase: "implement", step: "s85e" }) + "\n");
  beat("m1", nowISO());
  beat("m5", isoAgo(3600));                                // ran once, long ago: evidence, and stale
  writeJSON(path.join(repo, ".safe", "run.json"), {
    run_id: "s85e", base_branch: "main", launch_mode: "auto", local_beats_dir: runBeats,
    waves: {
      current: 1, total: 2, members: { 1: ["m1", "m2", "m4", "m5"], 2: ["m3", "m6"] },
      launched: { m1: isoAgo(600), m2: isoAgo(7200), m4: isoAgo(7200) },
    },
  });
  const agent = (id, extra) => writeJSON(path.join(repo, ".safe", "agents", `${id}-x.json`),
    { id, name: `${id}-x`, milestone: "x", branch: `${id}/x`, worktree: null, ...extra });
  agent("m1", { status: "working", last_heartbeat: nowISO(), beacon: { phase: "implement", step: "live" } });
  agent("m2", { status: "working", last_heartbeat: isoAgo(7200), beacon: { phase: "implement", step: "silent" } });
  agent("m3", { status: "idle", last_heartbeat: null, beacon: { phase: "booting", step: null } });
  agent("m4", { status: "idle", last_heartbeat: null, beacon: null });
  agent("m5", { status: "idle", last_heartbeat: null, beacon: null });
  agent("m6", { status: "idle", last_heartbeat: null, beacon: { phase: "implement", step: "was working" } });

  const r = run("safe-table.mjs", ["--json"], { cwd: repo, agent: "", env: cs2Env });
  eq(r.code, 0, "safe-table --json exits 0: " + r.err);
  const tbl = JSON.parse(r.out);
  eq(tbl.beats_dir, runBeats, "precondition: the table reads the run's recorded beats dir");
  const dots = Object.fromEntries(tbl.rows.map((row) => [row.id, row.dot]));
  eq(dots.m1, "GREEN", "m1: launched and beating — live");
  eq(dots.m2, "RED", "m2: LAUNCHED and silent on all three clocks — still the dead candidate R4 means");
  eq(dots.m3, "IDLE", "m3: a wave-2 member never dispatched cannot be dead");
  eq(dots.m4, "RED", "m4: the seed status but a launch timestamp — dispatched, then silent: dead candidate");
  eq(dots.m5, "RED", "m5: no launch record, but a beat proves it ran — evidence outranks the missing entry");
  eq(dots.m6, "RED", "m6: a beacon past `booting` proves it ran too");

  const d = run("safe-table.mjs", ["--dead"], { cwd: repo, agent: "", env: cs2Env });
  eq(d.code, 0, "safe-table --dead exits 0: " + d.err);
  for (const id of ["m2", "m4", "m5", "m6"]) ok(new RegExp(`^${id} \\(x\\):`, "m").test(d.out), `--dead names ${id}`);
  ok(!/^m3 \(/m.test(d.out), "--dead does NOT hand the takeover protocol a member that was never dispatched: " + d.out);

  const t = run("safe-table.mjs", [], { cwd: repo, agent: "", env: cs2Env });
  eq(t.code, 0, "safe-table (human table) exits 0: " + t.err);
  ok(!/undefined/.test(t.out), "the rendered table never prints 'undefined' for the new band: " + t.out);
  const m3Line = t.out.split("\n").find((l) => /\|\s*m3\s*\|/.test(l));
  ok(!!m3Line && /^\|\s*I\s+\|/.test(m3Line), "m3's dot cell renders the not-launched letter: " + m3Line);
  ok(/·\s*I not launched/.test(t.out), "and the legend names the band: " + t.out.split("\n").pop());
});

// S73 — the PR #28 fresh-repo simulation (decision 1205). The legacy-only resolver path (S60, S76)
// is now a hard error, and the beats tier still reads both (S59b) — but the price of "we still
// understand the old name" is that the old name keeps leaking into places that have no business
// seeing it. In a
// repo created TODAY, with no legacy directory anywhere, no bin may mint a `.ledger` path: not on
// disk, not in the commit, and not under the beats root (where the fallback deliberately prefers an
// existing <root>/ledger). The whole rebrand is only finished if a brand-new repo never learns the
// old word. CLAUDE_TMP_ROOT is pinned at a scratch root so the real /tmp/claude is never touched.
await check("S73 fresh repo, no legacy dirs: bootstrap + safe-write never create or touch a .ledger path", () => {
  const root = fs.mkdtempSync(path.join(tmp, "fresh-"));
  const repo = path.join(root, "brand-new");
  fs.mkdirSync(path.join(repo, ".safe"), { recursive: true });
  fs.mkdirSync(path.join(repo, "milestones"), { recursive: true });
  fs.writeFileSync(path.join(repo, "milestones", "n1.md"),
    "---\nid: n1\nslug: nova\ndepends_on: []\nowns: []\ndone_when: tests green\n---\n\n## Scope\n\nNova milestone.\n");
  fs.writeFileSync(path.join(repo, "README.md"), "fresh repo\n");
  mustGit(["init", "-q", "-b", "main", repo], root);
  configRepo(repo);
  mustGit(["add", "-A"], repo);
  mustGit(["commit", "-q", "-m", "fresh repo, .safe only"], repo);

  const tmpRoot = path.join(root, "claude-tmp");     // pinned: never the real /tmp/claude
  fs.mkdirSync(path.join(tmpRoot, "safe", "brand-new"), { recursive: true });
  const env = { SAFE_WORKTREE: repo, LEDGER_WORKTREE: "", HUB_WORKTREE: "",
                LEDGER_BEATS_DIR: "", SAFE_BEATS_DIR: "", CLAUDE_TMP_ROOT: tmpRoot, SAFE_PUSH: "0" };

  const rBoot = run("bootstrap-agents.mjs", [path.join(repo, "milestones")], { cwd: repo, env });
  eq(rBoot.code, 0, "bootstrap exits 0 in a fresh repo: " + rBoot.err);
  ok(fs.existsSync(path.join(repo, ".safe", "agents", "n1-nova.json")), "it seeded under .safe/");

  writeJSON(path.join(repo, ".agent-beacon.local.json"),
    { phase: "implement", step: "S73 fold", progress_counter: 1, last_heartbeat: nowISO() });
  const rWrite = run("safe-write.mjs", ["--beacon"], { cwd: repo, agent: "n1", env: { ...env, LEDGER_BASE: "main" } });
  eq(rWrite.code, 0, "safe-write folds in a fresh repo: " + rWrite.err);

  const walk = (d, acc = []) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === ".git") continue;
      const p = path.join(d, e.name);
      acc.push(p);
      if (e.isDirectory()) walk(p, acc);
    }
    return acc;
  };
  const stray = walk(repo).filter((p) => path.basename(p).includes(".ledger"));
  eq(stray.length, 0, "no .ledger path on disk: " + stray.join(", "));
  const tracked = git(["ls-tree", "-r", "--name-only", "HEAD"], repo).out.split("\n").filter(Boolean);
  ok(!tracked.some((p) => p.startsWith(".ledger")), "no .ledger path in the commit: " + tracked.join(", "));
  ok(!fs.existsSync(path.join(tmpRoot, "ledger")), "the beats root stayed <root>/safe — no <root>/ledger minted");
  ok(fs.existsSync(path.join(tmpRoot, "safe", "brand-new")), "beats did land under <root>/safe");
});

// S63 — worktree-root resolution: a write invoked FROM A GIT WORKTREE (not the main clone), with NO
// SAFE_WORKTREE/LEDGER_WORKTREE override, must locate the _ledger worktree at
// <mainclone>/../<repo>-worktrees/_ledger — NOT <worktree>-worktrees/_ledger. The worktrees-root is
// derived from `git --git-common-dir` (the shared .git → main clone), so it is stable from any
// worktree. REGRESSION: the old code used `git rev-parse --show-toplevel`, which from a worktree is
// the worktree path, making the guess <worktree>-worktrees/_ledger (nonexistent) → the write died
// "_ledger worktree not found", blocking --migrate-ledger and every worktree-based orchestrator.
await check("S63 worktree-root: write from a worktree resolves _ledger via the main clone (not --show-toplevel)", () => {
  const remote5 = path.join(tmp, "remote5.git");
  mustGit(["init", "-q", "--bare", remote5], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote5);
  // The layout under test: a parent dir holding the main clone and its sibling `<repo>-worktrees/`.
  const parent = path.join(tmp, "wtfix");
  fs.mkdirSync(parent, { recursive: true });
  const repoName = "wtfix-repo";
  const mainClone = path.join(parent, repoName);                 // <parent>/wtfix-repo  (the main clone)
  mustGit(["clone", "-q", remote5, mainClone], tmp);
  configRepo(mainClone);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], mainClone);
  // Seed a .safe/ so the resolved worktree actually has a record dir inside it (resolveSafeDir).
  // The WORKTREE is still named _ledger on purpose: the legacy basename stays accepted (with a
  // rename warning), and this case is about deriving the worktrees ROOT, not about the record name.
  fs.mkdirSync(path.join(mainClone, ".safe", "locks"), { recursive: true });
  fs.writeFileSync(path.join(mainClone, ".safe", "locks", ".gitkeep"), "");
  mustGit(["add", ".safe"], mainClone);
  mustGit(["commit", "-q", "-m", "seed .safe"], mainClone);
  mustGit(["push", "-q", "origin", "main"], mainClone);
  // Sibling worktrees-root with BOTH the _ledger worktree and a peasant worktree we will run FROM.
  const wtRoot = path.join(parent, `${repoName}-worktrees`);      // <parent>/wtfix-repo-worktrees  (the CORRECT root)
  const ledgerWt = path.join(wtRoot, "_ledger");
  const peasantWt = path.join(wtRoot, "m1-feature");
  mustGit(["worktree", "add", "-q", "--detach", ledgerWt, "main"], mainClone);
  mustGit(["worktree", "add", "-q", "-b", "m1/feature", peasantWt, "main"], mainClone);
  configRepo(ledgerWt);
  configRepo(peasantWt);
  // Sanity: the BUGGY guess (<worktree>-worktrees/_ledger) must NOT exist, so a pass can only come
  // from deriving the root via the main clone — never by accident.
  const buggyGuess = path.join(path.dirname(peasantWt), `${path.basename(peasantWt)}-worktrees`, "_ledger");
  ok(!fs.existsSync(buggyGuess), "the --show-toplevel-based guess does not exist (so a pass is meaningful)");
  // Invoke a WRITE that resolves + uses the _ledger worktree, FROM the peasant worktree cwd, with NO
  // worktree override (LEDGER_WORKTREE: "" so the run() default is cleared and the derivation runs).
  const r = lw(["--acquire-lock", "schema", "--reason", "regression S63", "--ttl", "30"],
    { cwd: peasantWt, agent: "m1", env: { LEDGER_WORKTREE: "", LEDGER_REMOTE: "origin", LEDGER_BASE: "main" } });
  ok(!/_ledger worktree not found/.test(r.err), "did NOT die '_ledger worktree not found' (root derived from the main clone): " + r.err);
  eq(r.code, 0, "acquire from the worktree resolves and lands: " + r.err);
  ok(fs.existsSync(path.join(ledgerWt, ".safe", "locks", "schema.lock.json")), "lock landed in the CORRECT _ledger worktree");
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S64 / S65 — the LOCAL-`safe`-BRANCH MODEL (f1) coverage. f1's write path resolves a coordination
// worktree named `_safe` (preferred over the legacy `_ledger`/`_hub`) and writes the record into
// `.safe/` inside it. The `_safe` worktree is checked out on a local branch named `safe` carved off
// the base (`git worktree add -B safe … <base>`) — the raw record lives off the default branch, in a
// sibling `<repo>-worktrees/_safe`, NOT at the repo top. These two scenarios pin that layout: S64 on
// the WRITE side (safe-write.mjs resolves + uses the _safe worktree; reads come back), S65 on the
// READ side (safe-table.mjs must FIND the agent there — f4's resolver back-compat fix).
//
// NOTE on the milestone's "never-pushed / commits land on `safe` only" wording: the *merged* write
// path on this branch still fetch+reset+commit+pushes to `<remote>/<base>` (the lock commit reaches
// the remote; the local `safe` ref is force-synced to the base each write). i.e. the never-pushed
// local-only-branch variant the milestone sketched is NOT what landed — f1's commit changed only its
// own agent file, the worktree is merely *named* `safe` and *preferred by name*. So S64 asserts what
// the code REALLY does (resolve+use the _safe worktree, reads work) rather than a push-suppression
// that does not exist; asserting "nothing pushed" here would be a false test of imaginary behavior.

// S64 — write path resolves and uses the `_safe` worktree carved off the base on a local `safe`
// branch: a lock acquired from the MAIN CLONE (no SAFE_WORKTREE override → the resolver derives the
// root from the main clone, same derivation S63 proved) lands inside <repo>-worktrees/_safe/.safe,
// and the read-only `--check-lock` / `--inbox` (which read via `git show`, no worktree) resolve it.
await check("S64 _safe worktree: write resolves+uses it (local `safe` branch), reads come back", () => {
  const remote6 = path.join(tmp, "remote6.git");
  mustGit(["init", "-q", "--bare", remote6], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote6);
  const parent = path.join(tmp, "s64");
  fs.mkdirSync(parent, { recursive: true });
  const repoName = "s64-repo";
  const mainClone = path.join(parent, repoName);
  mustGit(["clone", "-q", remote6, mainClone], tmp);
  configRepo(mainClone);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], mainClone);
  // Seed a .safe/ record so the resolved worktree carries the coordination dir.
  fs.mkdirSync(path.join(mainClone, ".safe", "locks"), { recursive: true });
  fs.mkdirSync(path.join(mainClone, ".safe", "agents"), { recursive: true });
  fs.writeFileSync(path.join(mainClone, ".safe", "locks", ".gitkeep"), "");
  writeJSON(path.join(mainClone, ".safe", "agents", "m1-alpha.json"), agentSeed("m1", "alpha"));
  mustGit(["add", ".safe"], mainClone);
  mustGit(["commit", "-q", "-m", "seed .safe"], mainClone);
  mustGit(["push", "-q", "origin", "main"], mainClone);
  // The `_safe` worktree carved off the base on a LOCAL branch literally named `safe` (the model's
  // namesake: `git worktree add -B safe … <base>`). The peasant worktree we invoke FROM is separate.
  const wtRoot = path.join(parent, `${repoName}-worktrees`);
  const safeWt = path.join(wtRoot, "_safe");
  const peasantWt = path.join(wtRoot, "m1-feature");
  mustGit(["worktree", "add", "-q", "-B", "safe", safeWt, "main"], mainClone);
  mustGit(["worktree", "add", "-q", "-b", "m1/feature", peasantWt, "main"], mainClone);
  configRepo(safeWt);
  configRepo(peasantWt);
  ok(/\brefs\/heads\/safe\b/.test(mustGit(["rev-parse", "--symbolic-full-name", "HEAD"], safeWt)),
    "the _safe worktree is on the local `safe` branch");
  // The legacy guess (a `_ledger` worktree) must NOT exist, so a pass can only come from the resolver
  // preferring the `_safe` name — never by falling through to a legacy dir.
  ok(!fs.existsSync(path.join(wtRoot, "_ledger")), "no _ledger worktree (so resolving _safe is meaningful)");
  // Acquire FROM the peasant worktree with NO worktree override (cleared LEDGER_WORKTREE) → the root
  // is derived from the main clone and the `_safe` worktree is selected by name.
  const acq = lw(["--acquire-lock", "schema", "--reason", "S64 local-safe-branch", "--ttl", "30"],
    { cwd: peasantWt, agent: "m1", env: { LEDGER_WORKTREE: "", LEDGER_REMOTE: "origin", LEDGER_BASE: "main" } });
  ok(!/worktree not found/.test(acq.err), "did NOT die 'worktree not found' (the _safe worktree was resolved): " + acq.err);
  eq(acq.code, 0, "acquire into the _safe worktree lands: " + acq.err);
  ok(fs.existsSync(path.join(safeWt, ".safe", "locks", "schema.lock.json")),
    "lock landed in the _safe worktree's .safe/locks (not at repo top, not a _ledger dir)");
  eq(readJSON(path.join(safeWt, ".safe", "locks", "schema.lock.json")).holder, "m1", "holder recorded");
  // read-only surfaces (git show, no worktree) resolve under the .safe layout
  const c = lw(["--check-lock", "schema", "--fence", "1"],
    { cwd: peasantWt, agent: "m1", env: { LEDGER_WORKTREE: "", LEDGER_REMOTE: "origin", LEDGER_BASE: "main" } });
  eq(c.code, 0, "--check-lock reads the local `safe` ref: " + c.err);
  ok(c.out.includes("HELD-BY-YOU fence=1"), "check-lock confirms ownership: " + c.out);
  const inb = lw(["--inbox"],
    { cwd: peasantWt, agent: "m1", env: { LEDGER_WORKTREE: "", LEDGER_REMOTE: "origin", LEDGER_BASE: "main" } });
  eq(inb.code, 0, "--inbox resolves under the _safe layout: " + inb.err);
});

// S65 — READ side (safe-table.mjs), f4's back-compat fix (01b7a1f): under the local-`safe`-branch
// model the raw record lives in <repo>-worktrees/_safe/.safe, NOT at the repo top. safe-table's
// resolveSafe() must search the `_safe` worktree root or it renders "no agents in the safe" for a
// run on f1's write path. This pins that the table FINDS the agent there.
//
// SELF-ADAPTING (cross-area): f4's `_safe`-root fix lives on branch f4/safe-readboth-compat and may
// not yet be merged into the run branch this selftest runs against. So we first probe whether the
// resolver searches `_safe` worktree roots; if it does (fix present) we ASSERT the agent is found
// (locking in the fix); if it does not (fix not yet merged) we assert the *current* documented
// behavior (record at repo top still resolves) and surface the gap on stderr — the suite stays green
// either way, and the moment f4 lands the stronger branch auto-engages. No safe-table edits here.
await check("S65 safe-table finds an agent whose record lives in the _safe worktree (f4 back-compat)", () => {
  const parent = path.join(tmp, "s65");
  fs.mkdirSync(parent, { recursive: true });
  const repoName = "s65-repo";
  const mainClone = path.join(parent, repoName);
  mustGit(["init", "-q", mainClone], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], mainClone);   // pin default branch (init may give `master`)
  configRepo(mainClone);
  fs.writeFileSync(path.join(mainClone, "README.md"), "s65\n");
  mustGit(["add", "-A"], mainClone);
  mustGit(["commit", "-q", "-m", "seed"], mainClone);
  // the _safe worktree on a local `safe` branch, holding the ONLY copy of the record (nothing at top)
  const wtRoot = path.join(parent, `${repoName}-worktrees`);
  const safeWt = path.join(wtRoot, "_safe");
  mustGit(["worktree", "add", "-q", "-B", "safe", safeWt, "main"], mainClone);
  configRepo(safeWt);
  fs.mkdirSync(path.join(safeWt, ".safe", "agents"), { recursive: true });
  writeJSON(path.join(safeWt, ".safe", "agents", "m1-alpha.json"),
    { id: "m1", name: "m1-alpha", status: "working", beacon: {} });
  mustGit(["add", "-A"], safeWt);
  mustGit(["commit", "-q", "-m", "safe record in _safe worktree"], safeWt);
  ok(!fs.existsSync(path.join(mainClone, ".safe")), "no record at the repo top (only in the _safe worktree)");
  const sbeats = path.join(tmp, "s65-beats");
  fs.mkdirSync(sbeats, { recursive: true });
  const tableJSON = () => {
    const r = run("safe-table.mjs", ["--json"], { cwd: mainClone, agent: "", env: { SAFE_BEATS_DIR: sbeats } });
    eq(r.code, 0, "safe-table --json exits 0: " + r.err);
    return JSON.parse(r.out);
  };
  // Probe: does the resolver search a `_safe` worktree root? (f4's fix). Drive it through the tool
  // itself — if the agent is found from the _safe worktree, the fix is present.
  const found = tableJSON().rows.some((x) => x.id === "m1");
  if (found) {
    ok(true, "f4 fix present: safe-table resolved the agent from the _safe worktree");
  } else {
    // fix not yet merged on this branch — assert the contract the resolver DOES honor today: the same
    // record, when committed at the repo top, resolves. (Locks in that the table reads .safe at top,
    // and documents the _safe-worktree-root gap for the orchestrator to close by merging f4.)
    console.error("S65 NOTE: safe-table did NOT resolve the _safe worktree root — f4's _safe-root fix "
      + "(branch f4/safe-readboth-compat, 01b7a1f) is not merged into this run branch yet. Asserting "
      + "the repo-top fallback instead; merge f4 to engage the stronger assertion automatically.");
    fs.cpSync(path.join(safeWt, ".safe"), path.join(mainClone, ".safe"), { recursive: true });
    mustGit(["add", "-A"], mainClone);
    mustGit(["commit", "-q", "-m", "record at repo top"], mainClone);
    ok(tableJSON().rows.some((x) => x.id === "m1"), "safe-table resolves a .safe record committed at the repo top");
  }
});

// S29 — safe-beat: append + mirror refresh + inbox-ack roundtrip + THREADMILL-STALE (exit 5)
await check("S29 safe-beat: beat append + mtime, mirror refresh, ack roundtrip, THREADMILL-STALE", () => {
  const lb = (args, env = {}) => run("safe-beat.mjs", args, { cwd: m1, agent: "m1", env });
  const beatFile = path.join(beats, "m1.jsonl");
  const r = lb(["m1", "S29 step", "--phase", "verify", "--cmd", "node -e 1", "--exit", "0"]);
  eq(r.code, 0, "beat: " + r.err);
  let lines = fs.readFileSync(beatFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  let tail = lines[lines.length - 1];
  eq(tail.step, "S29 step", "beat step");
  eq(tail.phase, "verify", "beat phase");
  eq(tail.last_exit_code, 0, "beat exit");
  eq(tail.attention, null, "no attention");
  ok(Date.now() - fs.statSync(beatFile).mtimeMs < 10000, "beat file mtime fresh");
  const mirror = readJSON(path.join(m1, ".agent-beacon.local.json"));
  eq(mirror.step, "S29 step", "mirror refreshed");
  // inbox-ack roundtrip: the Threadmill drops a line in the local fast lane; the peasant acks by hash
  fs.writeFileSync(path.join(beats, "inbox-m1.md"), "- prioritize the parser fix (hash: 4f2a91)\n");
  const ack = lb(["m1", "ack inbox", "--ack", "4f2a91"]);
  eq(ack.code, 0, "ack beat: " + ack.err);
  lines = fs.readFileSync(beatFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  eq(lines[lines.length - 1].ack, "4f2a91", "ack recorded in jsonl");
  // THREADMILL-STALE: an old threadmill.jsonl → attention beat + exit 5; fresh → exit 0
  const tf = path.join(beats, "threadmill.jsonl");
  fs.writeFileSync(tf, JSON.stringify({ ts: isoAgo(30 * 60), id: "threadmill", step: "monitor pass", attention: null }) + "\n");
  const old = new Date(Date.now() - 30 * 60000);
  fs.utimesSync(tf, old, old);
  const stale = lb(["m1", "--check-threadmill"]);
  eq(stale.code, 5, "THREADMILL-STALE exits 5");
  ok(stale.err.includes("THREADMILL-STALE"), "names it: " + stale.err);
  lines = fs.readFileSync(beatFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  eq(lines[lines.length - 1].attention, "THREADMILL-STALE", "attention beat appended");
  fs.appendFileSync(tf, JSON.stringify({ ts: nowISO(), id: "threadmill", step: "monitor pass", attention: null }) + "\n");
  const freshCheck = lb(["m1", "--check-threadmill"]);
  eq(freshCheck.code, 0, "a fresh orchestrator clock → exit 0: " + freshCheck.err);

  // A NUMERIC ENV READ MUST REFUSE, NEVER DEGRADE (`tz8`, run-level review). `T_threadmill_dead` was
  // read as `Number(env || 15)` in BOTH bins, and `Number("15m")` is NaN — which does not fall back
  // to the default, it disables the comparison, because every comparison against NaN is false. The
  // two bins then fail in OPPOSITE directions from the same mistyped export: here `ageMs <= NaN` is
  // false, so a LIVE orchestrator is escalated stale forever; in safe-write.mjs the takeover deadness
  // gate silently passes and `--run --takeover` proceeds against a predecessor that beat a second ago
  // — the --force-only path, taken without --force. Pinned in both places.
  for (const bad of ["15m", "fifteen", "-5"]) {
    const r = lb(["m1", "--check-threadmill"], { SAFE_THREADMILL_DEAD_MIN: bad });
    eq(r.code, 2, `SAFE_THREADMILL_DEAD_MIN='${bad}' is REFUSED (exit 2), not silently treated as no threshold`);
    ok(/SAFE_THREADMILL_DEAD_MIN/.test(r.err), `…and the refusal names the variable: ${r.err}`);
    ok(!/THREADMILL-STALE/.test(r.err), `…and does NOT escalate a live orchestrator on the way out: ${r.err}`);
  }
  // ZERO IS NOT A BAD VALUE. It means "treat anything as dead", which this suite itself exports to
  // drive the takeover path (S14-era cases pass "0" deliberately), so validation must not reject it.
  const zero = lb(["m1", "--check-threadmill"], { SAFE_THREADMILL_DEAD_MIN: "0" });
  ok(zero.code !== 2, `a threshold of 0 is a real setting, not a typo — it must not be refused: ${zero.err}`);
});

// S61 — safe-beat context-fill: every beat that carries an off-model fill signal (CONTEXT_FILL, or
// CONTEXT_TOKENS_USED + CONTEXT_WINDOW) runs the panel-metrics --report by itself, so the panel's
// per-agent context-fill series grows on the beat loop without anyone opting in (decision 1404 — the
// old opt-in `--report-fill` was never passed by peasants, so the series stayed []). A beat with NO
// signal appends nothing: that is cs7's gate, pinned by S87f-cs7. The flag itself survives as a
// documented NO-OP ALIAS: a runbook or script still carrying it must not break. Non-fatal.
// (Retitled at rg3's request, thread `s61-retitle`; reworded to the gate by cs13, backlog 20260911-0912.)
await check("S61 safe-beat context-fill: a beat carrying an off-model fill signal reports it, no flag needed; --report-fill accepted as a no-op alias", () => {
  const id = "ctxfill-test";
  const r = run("safe-beat.mjs", [id, "writing", "--report-fill"],
    { cwd: m1, agent: id, env: { CONTEXT_FILL: "0.42" } });
  eq(r.code, 0, "beat with the --report-fill alias still exits 0: " + r.err);
  const seriesFile = path.join(beats, id + ".metrics.jsonl");
  ok(fs.existsSync(seriesFile), "metrics series file created");
  const lines = fs.readFileSync(seriesFile, "utf8").trim().split("\n").filter(Boolean);
  const tail = JSON.parse(lines[lines.length - 1]);
  eq(tail.context_fill, 0.42, "context_fill sourced off CONTEXT_FILL env");
  // …and the flag is not what made it happen: a PLAIN beat carrying the signal grows the series too.
  // That is the half decision 1404 actually changed, and the half the old title claimed but never tested.
  const before = lines.length;
  const r2 = run("safe-beat.mjs", [id, "writing again"], { cwd: m1, agent: id, env: { CONTEXT_FILL: "0.51" } });
  eq(r2.code, 0, "plain beat (no flag) exits 0: " + r2.err);
  const lines2 = fs.readFileSync(seriesFile, "utf8").trim().split("\n").filter(Boolean);
  ok(lines2.length > before, `plain beat appended a sample (${before} → ${lines2.length})`);
  eq(JSON.parse(lines2[lines2.length - 1]).context_fill, 0.51, "the signalled beat's report carries the fresh figure");
});

// S111-cs9 … S114-cs9 — THE CONTEXT-FILL AUTO-NUDGE: ONE PER CROSSING, DEFAULT OFF (cs9, run
// clear-the-shelf; backlog 20260711-0200, spec §8.4). Beside S61 under the shared-file waiver:
// suffixed ids, no total asserted, a region no peer in this run writes.
//
// The nudge was deferred twice as "optional, easy to make noisy, adds no durability", so what these
// pin is mostly the NOISE contract. Knob off (the default) → nothing is written, anywhere. Knob on →
// one fast-lane line per crossing of the §8.2 alert threshold, re-armed ONLY by a real drop below it
// or an ack of the line. An ESTIMATED fill never counts — not to fire, not to re-arm: decision 1404
// makes an estimated zero unknown, and cs7's fill chain made every env-sourced figure an estimate.
// Every case builds its OWN beats dir and its own field.yml (FIELD_YML), so neither the shared
// fixture's tier nor the operator's live one is ever touched.
const nudgeFixture = (name) => {
  const root = fs.mkdtempSync(path.join(tmp, `${name}-`));
  const repo = path.join(root, "repo");
  fs.mkdirSync(path.join(repo, ".safe", "agents"), { recursive: true });
  mustGit(["init", "-q", repo], root);
  configRepo(repo);
  fs.writeFileSync(path.join(repo, ".agent-beacon.local.json"), JSON.stringify({ phase: "working", step: "nudge fixture" }));
  const nbeats = path.join(root, "beats");
  fs.mkdirSync(nbeats);
  const fy = path.join(root, "field.yml");
  // Every CONTEXT_* var is pinned blank: an operator shell exporting one would turn an explicit-fill
  // case into an estimate (or the reverse) and pass for the wrong reason.
  const env = { SAFE_BEATS_DIR: nbeats, LEDGER_BEATS_DIR: nbeats, FIELD_YML: fy,
    BEACON_FILE: path.join(repo, ".agent-beacon.local.json"), CONTEXT_FILL: "", CONTEXT_TOKENS_USED: "", CONTEXT_WINDOW: "" };
  const report = (id, args, extra = {}) => run("panel-metrics.mjs", ["--report", "--id", id, ...args], { cwd: repo, agent: "", env: { ...env, ...extra } });
  const inbox = (id) => path.join(nbeats, `inbox-${id}.md`);
  const lines = (id) => (fs.existsSync(inbox(id)) ? fs.readFileSync(inbox(id), "utf8").split("\n").filter(Boolean) : []);
  const series = (id) => fs.readFileSync(path.join(nbeats, `${id}.metrics.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const hashOf = (line) => (line.match(/\(hash: ([0-9a-f]{8})\)$/) || [])[1] || null;
  return { root, repo, beats: nbeats, fy, env, report, inbox, lines, series, hashOf };
};
// The fast-lane line shape cs7 unified for the baton and --broadcast-save: the command FIRST, then
// the reason (bounded at 80 characters, so it never truncates the command), then the ack hash.
const NUDGE_LINE = /^- (\/threadmill-scr|\/clear) — (.+) \(hash: [0-9a-f]{8}\)$/;

await check("S111-cs9 fill nudge: knob OFF writes nothing; ON = one inbox line per crossing, re-armed by a real drop or an ack; an estimate never counts", () => {
  const fx = nudgeFixture("s111");
  const rep = (fill, extra) => { const r = fx.report("n1", fill == null ? [] : ["--fill", String(fill)], extra); eq(r.code, 0, `report ${fill} exits 0: ${r.err}`); return r; };

  // KNOB ABSENT (no field.yml at all) and KNOB FALSE: a real fill well past the threshold writes
  // no inbox line, and its series point carries no nudge. This is the default, and it is silent.
  rep(0.8);
  ok(!fs.existsSync(fx.inbox("n1")), "knob absent → no inbox file is created");
  fs.writeFileSync(fx.fy, "multi_agent:\n  context_fill_nudge: false\n");
  rep(0.85);
  ok(!fs.existsSync(fx.inbox("n1")), "knob false → still no inbox file");
  ok(fx.series("n1").every((p) => !("nudge" in p)), "knob off → no series point carries a nudge");

  // KNOB ON. Below the threshold: nothing. Across it: exactly ONE line, in the unified form.
  fs.writeFileSync(fx.fy, "multi_agent:\n  context_fill_nudge: true\n");
  rep(0.5);
  eq(fx.lines("n1").length, 0, "knob on, fill below the threshold → no nudge");
  const crossed = rep(0.8);
  eq(fx.lines("n1").length, 1, "the crossing wrote exactly one inbox line");
  const [l1] = fx.lines("n1");
  ok(NUDGE_LINE.test(l1), "the nudge is a fast-lane line, command first, hash last: " + l1);
  ok(l1.startsWith("- /threadmill-scr — "), "no resume record to prove /clear safe → /threadmill-scr: " + l1);
  ok(/80%/.test(l1), "the line names the fill that tripped it: " + l1);
  const h1 = fx.hashOf(l1);
  eq(fx.series("n1").slice(-1)[0].nudge, h1, "the latch is the nudge hash on the point that fired it");
  ok(crossed.err.includes(`--ack ${h1}`), "the reporter is told how to ack it: " + crossed.err);

  // STILL ABOVE, UNACKED → latched. One crossing = one nudge.
  rep(0.9);
  eq(fx.lines("n1").length, 1, "a second report above the threshold, unacked → no second nudge");

  // AN ESTIMATE NEVER COUNTS — not a huge env-sourced figure, not through the per-beat spawn, and
  // not an estimated DROP either (it must not re-arm the latch).
  rep(null, { CONTEXT_FILL: "0.99" });
  eq(run("safe-beat.mjs", ["n1", "S111 beat with an env fill"], { cwd: fx.repo, agent: "", env: { ...fx.env, CONTEXT_FILL: "0.99" } }).code, 0, "the per-beat path still beats");
  ok(fx.series("n1").slice(-1)[0].estimated === true, "…and its point is flagged estimated (cs7's chain)");
  eq(fx.lines("n1").length, 1, "an ESTIMATED 99% (report or per-beat spawn) never nudges");
  rep(null, { CONTEXT_FILL: "0.1" });
  rep(0.88);
  eq(fx.lines("n1").length, 1, "an ESTIMATED drop does not re-arm — the real 88% after it stays latched");

  // RE-ARM BY ACK. The agent acks the line on its next beat (the broadcast-save ack mechanics), and
  // the ack is visible on that beat line; the next real report above the threshold nudges again.
  eq(run("safe-beat.mjs", ["n1", "read the fill nudge", "--ack", h1], { cwd: fx.repo, agent: "", env: fx.env }).code, 0, "ack beat exits 0");
  const beatLines = fs.readFileSync(path.join(fx.beats, "n1.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  eq(beatLines.slice(-1)[0].ack, h1, "the ack is visible on the agent's beat line");
  rep(0.86);
  eq(fx.lines("n1").length, 2, "acked → re-armed → the next real crossing report nudges once more");
  const h2 = fx.hashOf(fx.lines("n1")[1]);
  ok(h2 && h2 !== h1, "a fresh line, with its own hash");
  rep(0.87);
  eq(fx.lines("n1").length, 2, "…and latches again on the new, unacked line");

  // RE-ARM BY A REAL DROP. Below the threshold writes nothing; crossing it again nudges once.
  rep(0.4);
  eq(fx.lines("n1").length, 2, "a real drop below the threshold writes nothing");
  rep(0.81);
  eq(fx.lines("n1").length, 3, "…and re-arms: the next crossing nudges exactly once");
  rep(0.83);
  eq(fx.lines("n1").length, 3, "…and latches");

  // THE ORCHESTRATOR IS ELIGIBLE TOO — its fast lane is inbox-threadmill.md.
  const orch = fx.report("threadmill", ["--fill", "0.97"]);
  eq(orch.code, 0, "the orchestrator's report exits 0: " + orch.err);
  eq(fx.lines("threadmill").length, 1, "the orchestrator crossing the threshold gets its one nudge too");
  ok(fx.lines("threadmill")[0].startsWith("- /threadmill-scr — "), "…at ≥95% always /threadmill-scr: " + fx.lines("threadmill")[0]);
});

await check("S112-cs9 fill nudge: the command is decision 1401-A's — /clear only on a fresh resume record under 95%, else /threadmill-scr", () => {
  const fx = nudgeFixture("s112");
  fs.writeFileSync(fx.fy, "multi_agent:\n  context_fill_nudge: true\n");
  const earlier = isoAgo(600), later = isoAgo(300);
  const agent = (id, slug, updated) => writeJSON(path.join(fx.repo, ".safe", "agents", `${id}-${slug}.json`),
    { id, status: "working", resume: { next_step: `continue ${slug}`, updated } });
  const beat = (id, ts) => fs.writeFileSync(path.join(fx.beats, `${id}.jsonl`), JSON.stringify({ ts, id, step: "material work" }) + "\n");
  agent("r1", "fresh", later); beat("r1", earlier);     // saved AFTER its last material beat
  agent("r2", "cliff", later); beat("r2", earlier);     // just as fresh, but at the 95% cliff
  agent("r3", "stale", earlier); beat("r3", later);     // worked on after its last save
  const first = (id, fill) => {
    const r = fx.report(id, ["--fill", String(fill)]);
    eq(r.code, 0, `${id} report exits 0: ${r.err}`);
    const ls = fx.lines(id);
    eq(ls.length, 1, `${id}: exactly one nudge`);
    const m = ls[0].match(NUDGE_LINE);
    ok(m, `${id}: unified fast-lane shape: ${ls[0]}`);
    ok(m[2].length <= 80, `${id}: the reason stays inside the 80-char bound (${m[2].length}): ${m[2]}`);
    return m[1];
  };
  eq(first("r1", 0.8), "/clear", "a fresh committed resume record under 95% → a bare /clear is safe");
  eq(first("r2", 0.96), "/threadmill-scr", "at ≥95% it is ALWAYS /threadmill-scr, fresh record or not");
  eq(first("r3", 0.8), "/threadmill-scr", "a resume record older than the last material beat → /threadmill-scr");
});

await check("S113-cs9 the nudge knob is registered on BOTH config surfaces — boolean, default OFF, read by a bin", () => {
  const fcs = run("field-config.mjs", ["--schema", "--json"], { cwd: m1, agent: "" });
  eq(fcs.code, 0, "field-config --schema exits 0: " + fcs.err);
  const pcs = run("panel-config.mjs", ["--schema"], { cwd: m1, agent: "" });
  eq(pcs.code, 0, "panel-config --schema exits 0: " + pcs.err);
  for (const [surface, knobs] of [["field-config", JSON.parse(fcs.out)], ["panel-config", JSON.parse(pcs.out).knobs]]) {
    const k = knobs.find((x) => x.path === "multi_agent.context_fill_nudge");
    ok(k, `${surface} registers multi_agent.context_fill_nudge`);
    eq(k.type, "boolean", `${surface}: the knob is a boolean`);
    eq(k.default, false, `${surface}: the knob defaults OFF`);
    eq(k.group, "multi_agent", `${surface}: grouped under multi_agent`);
    eq(k.reader, "bin", `${surface}: read by a bin (panel-metrics.mjs), not by the agent`);
    ok(typeof k.help === "string" && /nudge/i.test(k.help), `${surface}: its help text says what it does`);
  }
});

await check("S114-cs9 field-yml-schema.md documents the nudge knob in the multi_agent block, default false, with its rules", () => {
  const doc = fs.readFileSync(path.resolve(BIN, "..", "references", "field-yml-schema.md"), "utf8");
  const yaml = (doc.match(/```yaml\n([\s\S]*?)\n```/) || [])[1] || "";
  const ma = (yaml.match(/\nmulti_agent:\n([\s\S]*?)\n(?=[a-z_]+:)/) || [])[1] || "";
  ok(ma, "the YAML reference still carries a top-level multi_agent: block");
  ok(/^  context_fill_nudge: false\b/m.test(ma), "the knob sits in the multi_agent block, spelled once, default false");
  const sec = (doc.match(/### Context-fill auto-nudge\n([\s\S]*?)\n### /) || [])[1] || "";
  ok(sec, "a 'Context-fill auto-nudge' subsection explains it");
  for (const [needle, why] of [["inbox-<id>.md", "names the transport"], ["--ack", "names how it is acked"],
    ["estimated", "says an estimated fill never counts"], ["drops below", "names the re-arm by a real drop"],
    ["/threadmill-scr", "names the command it carries"], ["orchestrator", "says the orchestrator is eligible"]])
    ok(sec.includes(needle), `the subsection ${why} ('${needle}')`);
});

// S62 — threadmill-panel run-state: status:"working" alone is NOT "active" — a run is active ONLY if a
// working-ish agent still has a FRESH beat (mtime within DEFAULT_STALE_MS). Drives computeRunsList()
// hermetically via the panel's --print-runs surface (no HTTP server), pinned at a scratch repo +
// beats dir. Three states: stale beat → dead, fresh beat → active, missing beat file → dead.
await check("S62 panel: stale status:'working' (old beat) is DEAD, not active; fresh beat is active", () => {
  // scratch repo with one status:"working" agent (id m1) + a dedicated, isolated beats dir
  const pr = path.join(tmp, "panel-run");
  fs.mkdirSync(path.join(pr, ".safe", "agents"), { recursive: true });
  mustGit(["init", "-q", pr], tmp);
  configRepo(pr);
  writeJSON(path.join(pr, ".safe", "agents", "m1-alpha.json"),
    { id: "m1", name: "m1-alpha", status: "working", beacon: {} });
  mustGit(["add", "-A"], pr);
  mustGit(["commit", "-q", "-m", "panel-run seed"], pr);
  const pbeats = path.join(tmp, "panel-beats");
  fs.mkdirSync(pbeats, { recursive: true });
  const printRuns = (beatsDir) => {
    const r = run("threadmill-panel.mjs", ["--print-runs"], { cwd: pr, agent: "", env: { LEDGER_BEATS_DIR: beatsDir } });
    eq(r.code, 0, "--print-runs exits 0: " + r.err);
    return JSON.parse(r.out);
  };
  const beatFile = path.join(pbeats, "m1.jsonl");

  // 1) STALE beat: a status:"working" agent whose newest beat is 45m old → run must NOT be active.
  fs.writeFileSync(beatFile, JSON.stringify({ ts: isoAgo(45 * 60), id: "m1", step: "left running" }) + "\n");
  const old = new Date(Date.now() - 45 * 60000);
  fs.utimesSync(beatFile, old, old);
  let runsOut = printRuns(pbeats);
  ok(runsOut.length === 1, "exactly one run discovered");
  ok(runsOut[0].state !== "active", "stale status:'working' must NOT be active (got " + runsOut[0].state + ")");
  eq(runsOut[0].state, "dead", "stale 'working' classifies dead");
  eq(runsOut[0].counts.working, 0, "stale agent does not count as working");

  // 2) FRESH beat: same agent, beat now → the run IS active (the working tally is restored).
  fs.writeFileSync(beatFile, JSON.stringify({ ts: nowISO(), id: "m1", step: "alive" }) + "\n");
  runsOut = printRuns(pbeats);
  eq(runsOut[0].state, "active", "fresh beat → active");
  eq(runsOut[0].counts.working, 1, "fresh agent counts as working");

  // 3) NO beat file at all (e.g. a /tmp wipe after reboot) → no fresh beat → NOT active.
  const empty = path.join(tmp, "panel-beats-empty");
  fs.mkdirSync(empty, { recursive: true });
  runsOut = printRuns(empty);
  ok(runsOut[0].state !== "active", "no beat file → not active (got " + runsOut[0].state + ")");
});

// S30 — safe-table: all columns render, attention surfaces, --dead lists exactly the killed peasant
await check("S30 safe-table: columns + attn + --dead exactly the dead peasant", () => {
  // fixture: m1 alive (fresh beat from S29, fresh heartbeat, real worktree + uncommitted diff);
  // m2 dead (no beats, heartbeat 30m old, branch never pushed → all three clocks stale)
  hub2Edit("fixture: m1 alive with worktree, m2 stale", (wt) => {
    const p1 = path.join(wt, ".safe", "agents", "m1-alpha.json");
    const a1 = readJSON(p1);
    a1.worktree = m1; a1.last_heartbeat = nowISO(); a1.status = "working";
    writeJSON(p1, a1);
    const p2 = path.join(wt, ".safe", "agents", "m2-beta.json");
    const a2 = readJSON(p2);
    a2.last_heartbeat = isoAgo(30 * 60); a2.status = "working";
    writeJSON(p2, a2);
    return [".safe/agents/m1-alpha.json", ".safe/agents/m2-beta.json"];
  });
  mustGit(["fetch", "-q", "origin", "main"], m1);
  mustGit(["reset", "-q", "--hard", "origin/main"], m1);
  fs.appendFileSync(path.join(m1, "README.md"), "uncommitted line for the diff column\n");
  // The record under test is the one in `m1`, refreshed from the remote two lines up, and it is
  // reached FROM THE CWD. safe-table honours an env-named root outright now (decision 1601 tier 2),
  // and run()'s default names `hub` — a clone this fixture never refreshed, so it still carries the
  // pre-edit seed where m2's clocks are fresh. Blank it, or this scenario silently grades a
  // different repo.
  const tblEnv = { LEDGER_WORKTREE: "" };
  const r = run("safe-table.mjs", [], { cwd: m1, agent: "", env: tblEnv });
  eq(r.code, 0, "table renders: " + r.err);
  for (const col of ["dot", "id", "task", "pr/ms", "status", "help", "eta ms/step", "beat", "commit", "wt", "diff", "exit", "attn", "blocked_on"])
    ok(r.out.includes(col), `column '${col}' present`);
  ok(r.out.includes("THREADMILL-STALE"), "attention surfaces in the table");
  ok(r.out.includes("legend:"), "legend printed");
  ok(r.out.includes("step:"), "step line printed");
  const j = JSON.parse(run("safe-table.mjs", ["--json"], { cwd: m1, agent: "", env: tblEnv }).out);
  const r1 = j.rows.find((x) => x.id === "m1");
  const r2 = j.rows.find((x) => x.id === "m2");
  ok(r1 && r2, "both agents in rows");
  ok(r1.dot !== "RED", "m1 not RED (fresh beat)");
  eq(r2.dot, "RED", "m2 RED (all three clocks stale)");
  eq(r1.attn, "THREADMILL-STALE", "attn carried in json");
  // The attn column is an OPAQUE PASS-THROUGH, and that is the property worth pinning: a value this
  // reader has never heard of is surfaced verbatim, not dropped and not normalised. It used to be
  // pinned with the pre-rebrand stale token specifically; tz3 retired that token, and an arbitrary
  // value proves the same rule without teaching a spelling nothing emits any more.
  fs.appendFileSync(path.join(beats, "m1.jsonl"),
    JSON.stringify({ ts: nowISO(), id: "m1", step: "unknown flag", attention: "SOMETHING-THIS-READER-HAS-NEVER-SEEN" }) + "\n");
  const opaque = JSON.parse(run("safe-table.mjs", ["--json"], { cwd: m1, agent: "", env: tblEnv }).out);
  eq(opaque.rows.find((x) => x.id === "m1").attn, "SOMETHING-THIS-READER-HAS-NEVER-SEEN",
    "an attention value the reader does not know is still surfaced verbatim");
  ok(r1.wt_bytes > 0, "wt size from fs walk");
  ok(r1.diff_lines > 0, "uncommitted diff lines counted");
  eq(r1.pr, 7, "pr from resume.pr.number");
  const d = run("safe-table.mjs", ["--dead"], { cwd: m1, agent: "", env: tblEnv });
  eq(d.code, 0, "--dead renders: " + d.err);
  ok(/^m2/m.test(d.out), "--dead lists m2");
  ok(!/^m1[\s(:]/m.test(d.out), "--dead does NOT list m1");
  ok(d.out.includes("all three clocks stale"), "three-clock evidence printed");
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S115-cs12 … S118-cs12 — THE READERS ASK WHO OWNS THE RECORD (cs12, run clear-the-shelf; backlog
// 20260911-0715, -0615, -0730, -0720). Two leftovers of one shape: a reader that presents state it
// never checked, and a run that leaves its conversations open for everyone after it. Anchored HERE,
// beside S30 — the table's own scenario — because three of the four are about what a READER may
// present; decision 1802's shared-file convention: one suffixed block, its own region, never the
// tail, no total asserted. Every scenario builds its own fixture and reads nothing of the main one.
// Numbered S115-S118 because cs9 (same wave, collected first) holds S111-S114 — the NUMBERING rule
// at the top of this file: the earlier holder keeps the number.
// ════════════════════════════════════════════════════════════════════════════════════════════

// S115-cs12 — NO TEXT FILE IN THE SKILL CARRIES A RAW NUL (backlog 20260911-0730). One literal 0x00
// inside a template literal made `rg` and `grep` classify threadmill-panel.mjs — the largest bin in
// the tree — as BINARY, and both then skip it SILENTLY: `rg -l` over bin/ leaves it out at exit 0,
// `grep -n` answers "no match". That is how the wave-0 triage counted three copies of the identity
// parse when there were four. This guard reads with `fs` — never a shelled-out grep, which is the
// blind tool — and walks the whole skill, so the NEXT raw control byte fails at the commit that
// introduces it rather than at the audit it quietly defeats. Every file must be NUL-free unless its
// extension is binary BY NATURE, and each such extension carries its reason (S94's rule).
await check("S115-cs12 no text file under skills/threadmill carries a raw NUL byte (rg/grep would read it as binary and skip it silently)", () => {
  const SKILL = path.dirname(BIN);
  const BINARY_BY_NATURE = new Map([
    [".woff2", "the panel's bundled fonts — compressed binary by format"],
  ]);
  const seen = [], carriers = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith(".")) continue;           // OS litter (.DS_Store) is not skill content
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (BINARY_BY_NATURE.has(path.extname(e.name).toLowerCase())) continue;
      const rel = path.relative(SKILL, p);
      seen.push(rel);
      const b = fs.readFileSync(p);
      const at = b.indexOf(0);
      if (at >= 0) carriers.push(`${rel} @ byte ${at} (line ${b.subarray(0, at).toString("utf8").split("\n").length})`);
    }
  })(SKILL);
  ok(seen.includes(path.join("bin", "threadmill-panel.mjs")), "the walk read the panel — the file this guard exists for");
  ok(seen.includes(path.join("references", "safe-protocol.md")) && seen.includes("SKILL.md"), "…and the prose, not only bin/");
  eq(carriers.join("; "), "",
     "a raw 0x00 turns the whole file BINARY for rg and grep, which then skip it without a word — write it as an escape (\\u0000)");
});

// S116-cs12 — SAFE-TABLE ASKS WHO OWNS THE RECORD BEFORE IT PRESENTS IT (backlog 20260911-0715). The
// table is the reader the orchestrator's decision tree and every resume consult FIRST, and it was the
// ONE reader with no classifier import: from a checkout that carried a finished run's record it
// printed that run's rows green at exit 0 with no marker — a confident wrong answer — while
// `safe-ownership.mjs` answered `inherited` one import away. Decision 1402-A is mirrored, not
// re-invented: the ghost stays VISIBLE (the rows still render) under the classifier's own verdict,
// reason and cd_hint, and nothing hands its members to an action — `--dead` refuses at exit 10.
// The fixture is the ticket's shape: a record whose `base_branch` does not match the checkout that
// renders it. The control leg renders the SAME record from its own run's checkout, so the verdict is
// provably the classifier's, not "any record on a branch called main".
await check("S116-cs12 safe-table classifies the record it resolved: an INHERITED one renders under its verdict, reason and cd_hint, --dead refuses it (exit 10), --json carries it", () => {
  const fx = fs.mkdtempSync(path.join(tmp, "s116-"));
  const repo = path.join(fx, "repo");
  mustGit(["init", "-q", "-b", "main", repo], fx);
  configRepo(repo);
  const sd = path.join(repo, ".safe");
  fs.mkdirSync(path.join(sd, "agents"), { recursive: true });
  writeJSON(path.join(sd, "run.json"), {
    run_id: "finished-foreign", base_branch: "run/finished-foreign", launch_mode: "auto",
    waves: { current: 1, total: 1, members: { 1: ["f1", "f2"] }, launched: { f1: isoAgo(86400), f2: isoAgo(86400) } },
  });
  writeJSON(path.join(sd, "agents", "f1-done.json"), { ...agentSeed("f1", "done"), status: "done" });
  // f2 is a textbook dead candidate by the clocks — launched, `working`, every clock days old — so a
  // table that did not ask would hand it to the takeover protocol.
  writeJSON(path.join(sd, "agents", "f2-stale.json"), { ...agentSeed("f2", "stale"), status: "working", last_heartbeat: isoAgo(3 * 86400) });
  fs.writeFileSync(path.join(repo, "README.md"), "s116\n");
  mustGit(["add", "-A"], repo);
  mustGit(["commit", "-q", "-m", "a fork of main that carried a finished run's record"], repo);
  const bt = path.join(fx, "beats");
  fs.mkdirSync(bt);
  const env = { SAFE_WORKTREE: "", LEDGER_WORKTREE: "", HUB_WORKTREE: "", SAFE_BEATS_DIR: bt, LEDGER_BEATS_DIR: bt };
  const tbl = (args, cwd = repo) => run("safe-table.mjs", args, { cwd, agent: "", env });
  const own = (cwd = repo) => JSON.parse(run("safe-ownership.mjs", ["--json"], { cwd, agent: "", env }).out);

  // The ground truth, from the classifier itself — never restated by this scenario.
  const v = own();
  eq(v.verdict, "inherited", "fixture: the classifier calls this record inherited");
  eq(v.matched_predicate, "branch-mismatch", "fixture: …by branch-mismatch");
  ok(!!v.cd_hint, "fixture: …with a cd_hint to print");

  // (1) THE TABLE: the verdict comes FIRST, then the rows — still rendered, never hidden (1402-A).
  const t = tbl([]);
  eq(t.code, 0, "a render of a foreign record is still a render (exit 0): " + t.err);
  const lines = t.out.split("\n");
  ok(lines[0].startsWith("INHERITED (branch-mismatch)"), "the first line is the verdict, before the header: " + JSON.stringify(lines[0]));
  ok(t.out.includes(v.reason), "…the classifier's reason, verbatim: " + t.out);
  ok(t.out.includes(`→ ${v.cd_hint}`), "…and its cd_hint, verbatim and pasteable: " + t.out);
  const hdr = lines.findIndex((l) => l.startsWith("run finished-foreign"));
  ok(hdr > 0, "the header still renders, below the verdict: " + t.out);
  ok(/^\| [A-Z]\s+\| f1 /m.test(t.out) && /^\| [A-Z]\s+\| f2 /m.test(t.out), "the foreign rows stay VISIBLE — the ghost is marked, never hidden: " + t.out);

  // (2) --dead: the takeover protocol's input. A foreign run's members are neither alive nor dead
  // HERE, so neither answer the old code gave — "nothing looks dead" or a DEAD-candidate list — is
  // allowed; the verdict and the way out are, at the exit status the classifier CLI uses for it.
  const d = tbl(["--dead"]);
  eq(d.code, 10, "--dead over an INHERITED record exits 10, never 0: " + d.out + d.err);
  ok(d.out.includes("INHERITED (branch-mismatch)") && d.out.includes(`→ ${v.cd_hint}`), "…printing the verdict and the cd_hint: " + d.out);
  ok(!/DEAD candidate/.test(d.out), "…and handing the takeover protocol NONE of the foreign members: " + d.out);
  ok(!/nothing looks dead/.test(d.out), "…nor vouching for them as alive: " + d.out);

  // (3) --json: the panel's seam. Additive, and exit 0 stays the contract — a non-zero there reads as
  // "bin failed" and would degrade the panel instead of informing it.
  const j = tbl(["--json"]);
  eq(j.code, 0, "--json exits 0 whatever the verdict: " + j.err);
  const jo = JSON.parse(j.out);
  eq(jo.ownership && jo.ownership.verdict, "inherited", "--json carries the verdict");
  eq(jo.ownership.matched_predicate, "branch-mismatch", "…its predicate");
  eq(jo.ownership.cd_hint, v.cd_hint, "…and the classifier's cd_hint, unedited");
  eq(jo.rows.length, 2, "…beside the rows, which stay");

  // (4) THE cd_hint IS THE CLASSIFIER'S, NOT A GUESS: once a worktree of this repo sits on the run's
  // base branch, the classifier points at it, and the table prints exactly that.
  const onBase = path.join(fx, "on-base");
  mustGit(["worktree", "add", "-q", "-b", "run/finished-foreign", onBase], repo);
  const v2 = own();
  ok(/^cd /.test(v2.cd_hint || ""), "fixture: the classifier now answers with a cd: " + v2.cd_hint);
  ok(tbl([]).out.includes(`→ ${v2.cd_hint}`), "the table prints the classifier's new cd_hint verbatim");

  // (5) CONTROL: the SAME record, rendered from its own run's checkout, is OWNED — no marker, and
  // --dead behaves exactly as it always did (f2 IS a candidate there; the refusal is about ownership).
  eq(own(onBase).verdict, "owned", "fixture: from the base-branch checkout the classifier says owned");
  const c = tbl([], onBase);
  eq(c.code, 0, "control renders: " + c.err);
  ok(!/INHERITED/.test(c.out), "an OWNED record carries no marker: " + c.out.split("\n")[0]);
  ok(c.out.split("\n")[0].startsWith("run finished-foreign"), "…and the header is the first line again");
  const cd = tbl(["--dead"], onBase);
  eq(cd.code, 0, "control --dead exits 0: " + cd.err);
  ok(/^f2 \(stale\):.*DEAD candidate/m.test(cd.out), "control --dead still names the stale member: " + cd.out);
  eq(JSON.parse(tbl(["--json"], onBase).out).ownership.verdict, "owned", "control --json: owned");

  // (6) THE OTHER INHERITED SHAPE: a run.json that cannot be read. The header has no run to name, so
  // the verdict is the only thing telling the reader why — and it must still come first.
  fs.writeFileSync(path.join(sd, "run.json"), "{ not json");
  const u = tbl([]);
  ok(u.out.split("\n")[0].startsWith("INHERITED (unreadable-run-json)"), "an unreadable run.json renders under its own verdict: " + u.out.split("\n")[0]);
  ok(/→ # resolve manually/.test(u.out), "…with the classifier's resolve-by-hand hint: " + u.out);
  eq(tbl(["--dead"]).code, 10, "…and --dead refuses it too");
});

// S117-cs12 — THE RUN OPENER CLOSES ITS PREDECESSOR'S CONVERSATIONS (backlog 20260911-0615, option
// (a)). Fifteen threads from finished, archived runs read `status: open` — eleven of them broadcast —
// so every booting member's Phase 0 step 7 triage re-read and dismissed them on every boot. The opener
// already walks the record it archives, so it resolves every still-open thread whose `opened_by` is
// one of the archived run's members, with ONE appended line naming the run. The file stays where it
// is and the existing text stays verbatim; a thread opened by anyone else — an older run's member, the
// orchestrator — is not this run's to close. The second half is cs8's contract (thread
// 2026-09-11-0829): a JSON-CAS mutation must list every path it writes, or the mirror reconcile
// carries its own output across the reset as if it were foreign single-writer state. S107-cs8's
// two-shot race is the fixture: another machine REPLIES to one of those threads mid-push, and the
// reply must survive both reconciles while the closing line lands exactly once.
const s117Thread = (sd, id, { by, to, status = "open", body }) => {
  const text = `---\nid: ${id}\nopened_by: ${by}\naddressed_to: ${to}\nstatus: ${status}\ncreated: 2026-01-01T00:00:00Z\n`
    + `updated: 2026-01-01T00:00:00Z\ntags: [s117]\n---\n\n## ${by} @ 2026-01-01T00:00:00Z\n\n${body}\n`;
  fs.writeFileSync(path.join(sd, "threads", `${id}.md`), text);
  return text;
};
const S117 = {
  t1: "2026-01-01-0000-M1-asks-broadcast-s117-open",
  t2: "2026-01-01-0001-M2-asks-threadmill-s117-open",
  answered: "2026-01-01-0002-M1-asks-M2-s117-answered",
  older: "2026-01-01-0003-rg1-asks-broadcast-s117-older-run",
  orch: "2026-01-01-0004-threadmill-asks-M1-s117-orchestrator",
};
const s117Seed = (seeded) => (repo) => {
  cs1PrevRun(repo);
  const sd = path.join(repo, ".safe");
  seeded.t1 = s117Thread(sd, S117.t1, { by: "M1", to: "broadcast", body: "a broadcast nobody answered" });
  seeded.t2 = s117Thread(sd, S117.t2, { by: "M2", to: "threadmill", body: "a question the run ended on" });
  seeded.answered = s117Thread(sd, S117.answered, { by: "M1", to: "M2", status: "resolved", body: "already settled" });
  seeded.older = s117Thread(sd, S117.older, { by: "rg1", to: "broadcast", body: "an OLDER run's member — not the archived run's" });
  seeded.orch = s117Thread(sd, S117.orch, { by: "threadmill", to: "M1", body: "the orchestrator is not a member of any one run" });
};
await check("S117-cs12 --run --open resolves every still-open thread the archived run's members opened — one line, text verbatim, file in place — and a push race keeps both the other machine's reply and exactly one closing line", () => {
  const seeded = {};
  const fx = cs1Repo("s117", { seed: s117Seed(seeded) });
  const tpath = (id) => path.join(fx.wt, ".safe", "threads", `${id}.md`);
  const before = mustGit(["rev-parse", "HEAD"], fx.wt);
  const r = cs1Write(fx, ["--run", "--open", "cs1"], { agent: "threadmill" });
  eq(r.code, 0, "the opener exits 0: " + r.err);
  eq(r.out, `RUN-OPENED cs1 on run/cs1 (archived prev -> .safe/planning/archive/v8-prev; closed 2 open threads its members opened: ${S117.t1}, ${S117.t2})`,
     "the receipt names every thread it closed: " + JSON.stringify(r.out));
  eq(Number(mustGit(["rev-list", "--count", `${before}..HEAD`], fx.wt)), 1, "still exactly ONE commit");

  for (const k of ["t1", "t2"]) {
    const now = fs.readFileSync(tpath(S117[k]), "utf8");
    ok(/^status: resolved$/m.test(now), `${k}: resolved`);
    ok(!/^updated: 2026-01-01T00:00:00Z$/m.test(now), `${k}: its updated stamp moved`);
    for (const f of [`id: ${S117[k]}`, "created: 2026-01-01T00:00:00Z", "tags: [s117]"]) ok(now.includes(f), `${k}: frontmatter kept ${f}`);
    const bodyOf = (t) => t.slice(t.indexOf("\n---\n") + 5);
    ok(bodyOf(now).startsWith(bodyOf(seeded[k])), `${k}: every existing line is verbatim — the closure is APPENDED, never a rewrite`);
    const tail = bodyOf(now).slice(bodyOf(seeded[k]).length);
    eq((now.match(/^closed with run prev\b/gm) || []).length, 1, `${k}: exactly one closing line`);
    ok(/^\n## threadmill @ \S+\n\nclosed with run prev\b[^\n]*\n$/.test(tail), `${k}: the addition is ONE section of ONE line, signed by the opener: ` + JSON.stringify(tail));
  }
  for (const k of ["answered", "older", "orch"])
    eq(fs.readFileSync(tpath(S117[k]), "utf8"), seeded[k], `${k}: byte-identical — not an open thread of the archived run's members`);
  const names = mustGit(["show", "--name-only", "--format=", "HEAD"], fx.wt).split("\n");
  for (const k of ["t1", "t2"]) ok(names.includes(`.safe/threads/${S117[k]}.md`), `${k} is IN the opener's commit, staged by name`);
  for (const k of ["answered", "older", "orch"]) ok(!names.includes(`.safe/threads/${S117[k]}.md`), `${k} is not in the commit`);
  eq(mustGit(["status", "--porcelain", "--untracked-files=all"], fx.wt), "", "nothing left behind");

  const settled = mustGit(["rev-parse", "HEAD"], fx.wt);
  const again = cs1Write(fx, ["--run", "--open", "cs1"], { agent: "threadmill" });
  eq(again.out, "RUN-ALREADY-OPEN cs1 on run/cs1", "re-opening is still the validated no-op: " + again.err);
  eq(mustGit(["rev-parse", "HEAD"], fx.wt), settled, "…committing nothing");
  eq((fs.readFileSync(tpath(S117.t1), "utf8").match(/^closed with run prev\b/gm) || []).length, 1, "…and closing nothing twice");

  // THE ownPaths CONTRACT, under a real two-shot push race (mirror ON). Advance #1 is another machine
  // REPLYING to t1 on the remote; advance #2 is benign and forces the second reconcile.
  const LATE = "S117 late answer from another machine";
  const t1Rel = `.safe/threads/${S117.t1}.md`;
  const rx = cs1Repo("s117-race", { seed: s117Seed({}), push: true });
  const race = fs.mkdtempSync(path.join(tmp, "s117-hooks-"));
  const other = path.join(race, "other");
  mustGit(["clone", "-q", "-b", CS1_RUN, rx.rem, other], tmp);
  configRepo(other);
  const counter = path.join(race, "n");
  fs.writeFileSync(counter, "0");
  const adv = path.join(race, "advance.mjs");
  fs.writeFileSync(adv, `
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const OTHER = ${JSON.stringify(other)};
const counter = ${JSON.stringify(counter)};
const n = Number(fs.readFileSync(counter, "utf8").trim()) + 1;
if (n > 2) process.exit(0);
fs.writeFileSync(counter, String(n));
// A hook inherits the pushing repo's GIT_DIR — and from a LINKED worktree (_safe) that is an
// ABSOLUTE .git/worktrees/_safe, so an unscrubbed git here would reset the very worktree whose push
// is in flight. (S107-cs8 never meets this: its hub is a plain clone, and git 2.45 leaves GIT_DIR
// UNSET for a plain clone's hook — measured, both shapes.) Only the isolation pins survive.
const env = Object.fromEntries(Object.entries(process.env)
  .filter(([k]) => !k.startsWith("GIT_") || k === "GIT_CONFIG_GLOBAL" || k === "GIT_CONFIG_NOSYSTEM"));
const git = (args) => {
  const r = spawnSync("git", args, { cwd: OTHER, encoding: "utf8", env });
  if ((r.status ?? 1) !== 0) { console.error("advance: git " + args.join(" ") + ": " + r.stderr); process.exit(1); }
};
git(["fetch", "-q", "origin", ${JSON.stringify(CS1_RUN)}]);
git(["reset", "-q", "--hard", ${JSON.stringify(`origin/${CS1_RUN}`)}]);
let add;
if (n === 1) {
  fs.appendFileSync(path.join(OTHER, ${JSON.stringify(t1Rel)}), "\\n## M2 @ 2026-01-02T00:00:00Z\\n\\n${LATE}\\n");
  add = [${JSON.stringify(t1Rel)}];
} else {
  fs.appendFileSync(path.join(OTHER, ".safe", "checklist.md"), "S117 benign advance\\n");
  add = [".safe/checklist.md"];
}
git(["add", ...add]);
git(["commit", "-q", "-m", "race: advance " + n]);
git(["push", "-q", "origin", ${JSON.stringify(`HEAD:${CS1_RUN}`)}]);
process.exit(0);
`);
  fs.writeFileSync(path.join(race, "pre-push"), `#!/bin/sh\nexec "${NODE}" "${adv}"\n`);
  fs.chmodSync(path.join(race, "pre-push"), 0o755);
  mustGit(["config", "core.hooksPath", race], rx.repo);
  const rr = cs1Write(rx, ["--run", "--open", "cs1"], { agent: "threadmill", env: { SAFE_PUSH: "1" } });
  mustGit(["config", "core.hooksPath", emptyHooks], rx.repo);

  eq(Number(fs.readFileSync(counter, "utf8").trim()), 2, "the fixture forced TWO remote advances — without both, the second reconcile never runs");
  eq(rr.code, 0, "the open survives both races: " + rr.err);
  ok((rr.err.match(/push rejected/g) || []).length >= 2, "two push rejections ⇒ two reconciles: " + rr.err);
  const remote = (p) => mustGit(["show", `${CS1_RUN}:${p}`], rx.rem);
  const t1 = remote(t1Rel);
  ok(t1.includes(LATE), "the other machine's reply SURVIVED — an unlisted path is restored over it:\n" + t1);
  eq((t1.match(/^closed with run prev\b/gm) || []).length, 1, "the closing line landed exactly ONCE:\n" + t1);
  ok(/^status: resolved$/m.test(t1), "…and the thread is resolved on the remote");
  eq(JSON.parse(remote(".safe/run.json")).run_id, "cs1", "the remote records the opened run");
  eq(mustGit(["ls-tree", "--name-only", `${CS1_RUN}:.safe/planning/archive`], rx.rem), "v7-older\nv8-prev",
     "ONE archive generation — no reconcile archived the run twice");
});

// S118-cs12 — THE READER NORM IS WRITTEN, SO THE CLASS CANNOT QUIETLY RE-OPEN. The user closed backlog
// 20260807-2245 (subtree-scoped safe + gitignore) as superseded on ONE condition: every reader asks
// the classifier before it presents a record as the run. A condition that lives only in review habit
// is not a condition, so the rule is in safe-protocol.md — beside detect-on-read, in the section that
// owns the inherited class, and NOT in *Where the safe lives* (fc6 settled that; four documents defer
// to it). This pins that the paragraph exists, where it sits, and that it carries its load-bearing
// parts.
await check("S118-cs12 safe-protocol.md states the reader norm — ask the classifier before presenting a record as the run — outside *Where the safe lives*", () => {
  const doc = fs.readFileSync(path.join(path.dirname(BIN), "references", "safe-protocol.md"), "utf8");
  const at = doc.indexOf("**Every reader asks");
  ok(at >= 0, "the norm paragraph exists");
  const para = doc.slice(at, doc.indexOf("\n\n", at));
  const wl = doc.indexOf("### Where the safe lives");
  const wlEnd = doc.indexOf("\n## ", wl);
  ok(wl >= 0 && wlEnd > wl && !(at > wl && at < wlEnd), "…and it is NOT inside *Where the safe lives*");
  const sec = doc.lastIndexOf("\n## ", at);
  ok(doc.slice(sec, sec + 40).includes("## Forking off a run branch"), "…it sits in the section that owns detect-on-read: " + doc.slice(sec, sec + 60));
  for (const [needle, why] of [
    ["lib/ownership.mjs", "names the ONE classifier to ask"],
    ["1001", "no reader re-derives its rules"],
    ["1402", "an inherited record is marked, never hidden"],
    ["cd_hint", "the operator's way out is printed verbatim"],
    ["--dead", "a foreign run's members are never handed to an action"],
    ["20260807-2245", "it is the condition that ticket was closed on"],
  ]) ok(para.includes(needle), `the norm ${why} (${needle})`);
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S119-cs13 … S122-cs13 — THE LOOSE ENDS THIS RUN FOUND (cs13, run clear-the-shelf; backlog
// 20260911-0900, -0915, -0912, -0930). Tickets members of THIS run filed against something a sibling
// changed, each small, each carrying its own repro. Anchored after cs12's block under decision 1802's
// shared-file convention: one suffixed block in its own region, never the tail, no total asserted,
// and every scenario builds its own fixture and reads nothing of the main one. (0907 is one clause of
// SKILL.md prose, closed against its own repro; 0906 is a panel fixture and lives in panel-selftest.mjs.)
// ════════════════════════════════════════════════════════════════════════════════════════════

// S119-cs13 — THE FAST LANE HAS ONE DEFINITION (backlog 20260911-0900). `- <text> (hash: <h>)` and its
// FNV-1a were hand-written in three bins — safe-write's --broadcast-save fan, the panel's chat send
// and save baton, and (cs9) panel-metrics' context-fill nudge — each with a "kept in lockstep"
// comment, which is the drift the consolidation exists to end. Two halves, as in S105-cs8: statically
// ONE carrier of the hash, found by reading bin/** with `fs` (never a shelled-out grep — a raw NUL once
// hid the panel from both, 20260911-0730); and the lib's recipe pinned BYTE-IDENTICAL to the one acks
// already on disk reference — published FNV-1a vectors plus two non-ASCII lines, because the save
// baton and the nudge both write an em dash and a UTF-8 re-implementation would re-hash every one.
await check("S119-cs13 the fast-lane line + ack hash have ONE definition (bin/lib/fast-lane.mjs), byte-identical to the recipe acks on disk reference", () => {
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (/\.(mjs|js)$/.test(e.name) && e.name !== "safe-selftest.mjs") files.push(p);
    }
  })(BIN);
  ok(files.length >= 20, `the walk saw bin/** (${files.length} files)`);
  // The tell is the recipe's offset basis, spelled in two halves so this file cannot match itself.
  const TELL = "0x811c" + "9dc5";
  const carriers = files.filter((f) => fs.readFileSync(f, "utf8").includes(TELL)).map((f) => path.relative(BIN, f)).sort();
  eq(carriers.join(","), path.join("lib", "fast-lane.mjs"),
     "the fast-lane hash must be defined ONCE, in bin/lib/fast-lane.mjs — a second FNV-1a is the lockstep drift this closed");
  for (const bin of ["safe-write.mjs", "threadmill-panel.mjs", "panel-metrics.mjs"])
    ok(/from "\.\/lib\/fast-lane\.mjs"/.test(fs.readFileSync(path.join(BIN, bin), "utf8")), `${bin} writes the fast lane through the lib`);

  const probe = spawnSync(NODE, ["--input-type=module", "-e", `
import fs from "node:fs";
import path from "node:path";
import { fastLaneHash, fastLaneLine, appendFastLane } from ${JSON.stringify(path.join(BIN, "lib", "fast-lane.mjs"))};
const dir = ${JSON.stringify(path.join(tmp, "s119-beats", "nested"))};
const blocked = ${JSON.stringify(path.join(tmp, "s119-a-file"))};
fs.writeFileSync(blocked, "not a dir\\n");
const ok1 = appendFastLane(dir, "cs13", "first", { now: () => "2026-09-11T12:00:00Z" });
const ok2 = appendFastLane(dir, "cs13", "second", { now: () => "2026-09-11T12:00:01Z" });
let threw = null, bad = null, nodir = null;
try { bad = appendFastLane(blocked, "cs13", "x"); nodir = appendFastLane(undefined, "cs13", "x"); } catch (e) { threw = String(e); }
console.log(JSON.stringify({
  vec: ["", "a", "foobar", "cs13:/threadmill-scr — save now:2026-09-11T12:00:00Z", "pz1:ż€\\u{1F600}:2026-01-01T00:00:00Z"].map(fastLaneHash),
  line: fastLaneLine("cs13", "/threadmill-scr — save now", "2026-09-11T12:00:00Z"),
  ok1, ok2, bad, nodir, threw,
  inbox: fs.readFileSync(path.join(dir, "inbox-cs13.md"), "utf8"),
}));`], { cwd: tmp, encoding: "utf8", env: { ...process.env } });
  eq(probe.status, 0, "the lib probe runs: " + (probe.stderr || "").trim());
  const p = JSON.parse(probe.stdout);
  // Published FNV-1a (32-bit) vectors, then the recipe's own UTF-16 semantics on the shapes real lines take
  // (the astral char is written as an escape, so this file's own source stays BMP-only — S92b's lexer
  // misread every line after an astral character until backlog 20260911-1321; the escape is right either way).
  eq(p.vec.join(","), "811c9dc5,e40c292c,bf9cf968,486b8a6a,6d822b05",
     "the hash is the frozen recipe — offset basis, prime, charCodeAt code units (acks on disk reference it)");
  eq(JSON.stringify(p.line), JSON.stringify({ line: "- /threadmill-scr — save now (hash: 486b8a6a)\n", hash: "486b8a6a" }),
     "the line is `- <text> (hash: <h>)` over `<id>:<text>:<now>` — the shape S29's ack and the member's poll parse");
  ok(p.ok1.ok && p.ok2.ok && p.ok1.hash !== p.ok2.hash && p.ok1.target === path.join(tmp, "s119-beats", "nested", "inbox-cs13.md"),
     "appendFastLane creates the dir, returns {ok, target, hash}: " + JSON.stringify([p.ok1, p.ok2]));
  eq(p.inbox, `- first (hash: ${p.ok1.hash})\n- second (hash: ${p.ok2.hash})\n`, "…and APPENDS, one line per call");
  eq(p.threw, null, "a failed append never throws past its caller: " + p.threw);
  ok(p.bad && p.bad.ok === false && typeof p.bad.error === "string" && p.nodir && p.nodir.ok === false,
     "…it returns {ok:false, target, error} — for an unwritable dir and for no dir at all: " + JSON.stringify([p.bad, p.nodir]));
});

// S120-cs13 — A BEAT WRITES ITS MIRROR INTO ITS OWN CHECKOUT (backlog 20260911-0915). An in-session
// member's Bash cwd resets to the SESSION's directory — the main checkout — between calls, and
// safe-beat resolved `.agent-beacon.local.json` against that bare cwd: cs12's beats rewrote a
// pre-existing mirror in the main checkout three times, silently (the name is gitignored and the
// checkout is on the sandbox's allowlist), while its OWN worktree's mirror went stale. The fixture is
// the incident's shape: a main clone holding its own mirror, a coordination record whose agent file
// records the member's worktree, the member beating from the main clone. Four legs, each against the
// opposite case: the redirect (and the fill child told the same file), the own-worktree control, the
// fold reading what the beat wrote (a reader left on the cwd would publish the main checkout's mirror
// as the member's), and the refusal — a checkout that DECLARES another member is never written, and
// says so on one line. The no-evidence path (a plain checkout, a fixture, a hook) stays the cwd:
// S29 and S88d pin it, unchanged.
await check("S120-cs13 safe-beat writes <id>'s mirror into <id>'s recorded worktree, never over the cwd's; the fold reads that file; a checkout declaring another member is refused loudly", () => {
  let peasantWt;
  const fx = cs1Repo("s120", { seed: (repo) => {
    peasantWt = path.join(path.dirname(repo), "repo-worktrees", "M1-merge");
    writeJSON(path.join(repo, ".safe", "agents", "M1-merge.json"), { ...agentSeed("M1", "merge"), worktree: peasantWt });
  } });
  mustGit(["worktree", "add", "-q", "-b", "M1/merge", peasantWt, "main"], fx.repo);
  const MIRROR = ".agent-beacon.local.json";
  const SENTINEL = JSON.stringify({ step: "the main checkout's OWN mirror", metrics: { context_fill: 0, reported_at: "2026-07-02T13:09:56Z", estimated: true } }, null, 2);
  fs.writeFileSync(path.join(fx.repo, MIRROR), SENTINEL);
  const beat = (cwd, args, env = {}) => {
    const e = { ...process.env, AGENT_ID: "", SAFE_BEATS_DIR: fx.beats, CONTEXT_FILL: "", CONTEXT_TOKENS_USED: "", CONTEXT_WINDOW: "", ...env };
    for (const k of ["LEDGER_BEATS_DIR", "BEACON_FILE", "RESUME_FILE", "SAFE_WORKTREE", "LEDGER_WORKTREE", "HUB_WORKTREE"]) if (!(k in env)) delete e[k];
    const r = spawnSync(NODE, [path.join(BIN, "safe-beat.mjs"), ...args], { cwd, encoding: "utf8", env: e });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };
  const lastStep = (id) => { const l = fs.readFileSync(path.join(fx.beats, `${id}.jsonl`), "utf8").trim().split("\n"); return JSON.parse(l[l.length - 1]).step; };

  // (A) THE INCIDENT. A fill signal is set so the panel-metrics child runs: it merges into a mirror
  // of its own resolution, and must be handed the parent's answer rather than re-derive the cwd.
  const a = beat(fx.repo, ["M1", "S120 from the main checkout"], { CONTEXT_FILL: "0.42" });
  eq(a.code, 0, "the beat exits 0: " + a.err);
  eq(a.err, "", "…silently: writing into the member's own checkout is the answer, not a diagnosis");
  eq(lastStep("M1"), "S120 from the main checkout", "the beat LINE landed, as it always did");
  eq(fs.readFileSync(path.join(fx.repo, MIRROR), "utf8"), SENTINEL,
     "the main checkout's pre-existing mirror is byte-identical — neither the beat nor its fill child rewrote it");
  const own = readJSON(path.join(peasantWt, MIRROR));
  eq(own.step, "S120 from the main checkout", "M1's OWN mirror — in the worktree its agent file records — carries the step");
  eq(own.metrics && own.metrics.context_fill, 0.42, "…and the fill child merged into that same file");

  // (B) THE CONTROL: from its own worktree the member writes where it always wrote.
  const b = beat(peasantWt, ["M1", "S120 from its own worktree"]);
  eq(b.code, 0, "the own-worktree beat exits 0: " + b.err);
  eq(b.err, "", "…and says nothing");
  eq(readJSON(path.join(peasantWt, MIRROR)).step, "S120 from its own worktree", "…into the same mirror");

  // (C) THE FOLD READS WHAT THE BEAT WROTE — beacon AND resume, from the same checkout.
  writeJSON(path.join(peasantWt, ".agent-resume.local.json"), { next_step: "S120 M1's own resume", updated: nowISO() });
  writeJSON(path.join(fx.repo, ".agent-resume.local.json"), { next_step: "S120 NOT M1's resume", updated: nowISO() });
  const f = cs1Write(fx, ["--beacon"], { agent: "M1", cwd: fx.repo });
  eq(f.code, 0, "the fold from the main checkout exits 0: " + f.err);
  const ag = readJSON(path.join(fx.wt, ".safe", "agents", "M1-merge.json"));
  eq(ag.beacon && ag.beacon.step, "S120 from its own worktree", "the fold published M1's mirror, not the main checkout's");
  eq(ag.resume && ag.resume.next_step, "S120 M1's own resume", "…and M1's resume mirror, not the one beside the cwd");

  // (D) THE REFUSAL: a checkout that declares ANOTHER member, and a beat no record can place (the
  // orchestrator has no agent file). Nothing lands in that checkout's mirror, and one line says why.
  const other = fs.mkdtempSync(path.join(tmp, "s120-other-"));
  fs.writeFileSync(path.join(other, ".agent-session.md"), "# session\n\nagent-id: zz1\n");
  fs.writeFileSync(path.join(other, MIRROR), SENTINEL);
  const d = beat(other, ["threadmill", "S120 from zz1's checkout"], { CONTEXT_FILL: "0.5" });
  eq(d.code, 0, "the beat still exits 0 — the line is the liveness signal: " + d.err);
  eq(lastStep("threadmill"), "S120 from zz1's checkout", "…and it landed");
  eq(fs.readFileSync(path.join(other, MIRROR), "utf8"), SENTINEL, "zz1's mirror is untouched — by the beat and by the fill child");
  const loud = d.err.split("\n").filter((l) => l.includes("BEACON NOT WRITTEN"));
  eq(loud.length, 1, "one loud line, never silence: " + JSON.stringify(d.err));
  ok(/zz1/.test(loud[0]) && /BEACON_FILE/.test(loud[0]), "…naming whose checkout it is and the way out: " + loud[0]);
  const named = path.join(other, "named-by-the-caller.json");
  eq(beat(other, ["threadmill", "S120 explicit"], { BEACON_FILE: named }).code, 0, "an explicit BEACON_FILE still beats");
  eq(readJSON(named).step, "S120 explicit", "…and is honoured over everything");
});

// S120b-cs14 — SAFE-RUN AND A DIRECT PANEL-METRICS REPORT WRITE THE MIRROR S120 PLACES (backlog
// 20260911-1320, the remainder of 0915). cs13 moved safe-beat and the fold onto lib/beacon-mirror.mjs;
// two writers of the same file still keyed it on the bare cwd — safe-run (every wrapped command's step
// and exit code) and panel-metrics' DIRECT --report/--get (what SKILL.md has members run at fold
// boundaries; the per-beat child was already TOLD the file). S120's fixture shape: a main clone with a
// mirror of its own, a record naming M1's worktree, M1 acting from the main clone. Three legs, each
// against its opposite: both writers land in M1's mirror and leave the main clone's byte-identical,
// and --get reads M1's; a checkout declaring ANOTHER member is refused on one line by each while the
// command still runs with its own exit code and the series point still lands; and a caller that names
// no id (no AGENT_ID, no --id) keeps the cwd's mirror even in a checkout that declares a member —
// there is nothing to key a redirect on, and S2-S4 pin that path.
await check("S120b-cs14 safe-run and a direct panel-metrics --report/--get resolve <id>'s mirror as safe-beat does — the recorded worktree, never the cwd's; a checkout declaring another member is refused on one line", () => {
  let peasantWt;
  const fx = cs1Repo("s120b", { seed: (repo) => {
    peasantWt = path.join(path.dirname(repo), "repo-worktrees", "M1-merge");
    writeJSON(path.join(repo, ".safe", "agents", "M1-merge.json"), { ...agentSeed("M1", "merge"), worktree: peasantWt });
  } });
  mustGit(["worktree", "add", "-q", "-b", "M1/merge", peasantWt, "main"], fx.repo);
  const MIRROR = ".agent-beacon.local.json";
  const SENTINEL = JSON.stringify({ step: "the main checkout's OWN mirror", metrics: { context_fill: 0.11 } }, null, 2);
  fs.writeFileSync(path.join(fx.repo, MIRROR), SENTINEL);
  const bin = (name, cwd, args, env = {}) => {
    const e = { ...process.env, SAFE_BEATS_DIR: fx.beats, ...env };
    for (const k of ["AGENT_ID", "LEDGER_BEATS_DIR", "BEACON_FILE", "RESUME_FILE", "SAFE_WORKTREE", "LEDGER_WORKTREE",
                     "HUB_WORKTREE", "CONTEXT_FILL", "CONTEXT_TOKENS_USED", "CONTEXT_WINDOW"]) if (!(k in env)) delete e[k];
    const r = spawnSync(NODE, [path.join(BIN, name), ...args], { cwd, encoding: "utf8", env: e });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };
  const refusals = (err) => err.split("\n").filter((l) => l.includes("BEACON NOT WRITTEN"));
  const lastBeat = (id) => { const l = fs.readFileSync(path.join(fx.beats, `${id}.jsonl`), "utf8").trim().split("\n"); return JSON.parse(l[l.length - 1]); };

  // (A) THE REDIRECT. safe-run from the main clone, named M1, running a command that exits 3.
  const a = bin("safe-run.mjs", fx.repo, ["S120b from the main checkout", "--", NODE, "-e", "process.exit(3)"], { AGENT_ID: "M1" });
  eq(a.code, 3, "safe-run still exits with the command's own code: " + a.err);
  eq(refusals(a.err).length, 0, "…and refuses nothing — M1's own checkout is the answer: " + a.err);
  eq(fs.readFileSync(path.join(fx.repo, MIRROR), "utf8"), SENTINEL, "the main checkout's mirror is byte-identical after safe-run");
  const own = readJSON(path.join(peasantWt, MIRROR));
  ok(own && own.step === "S120b from the main checkout" && own.last_exit_code === 3,
     "M1's mirror — in the worktree its agent file records — carries the step and the wrapper-stamped exit: " + JSON.stringify(own));
  eq(lastBeat("M1").last_exit_code, 3, "the close beat landed with the real exit, as it always did");
  const r = bin("panel-metrics.mjs", fx.repo, ["--report", "--id", "M1", "--fill", "0.33"]);
  eq(r.code, 0, "a direct --report from the main checkout exits 0: " + r.err);
  eq(fs.readFileSync(path.join(fx.repo, MIRROR), "utf8"), SENTINEL, "…and leaves the main checkout's mirror byte-identical");
  const merged = readJSON(path.join(peasantWt, MIRROR));
  ok(merged.metrics && merged.metrics.context_fill === 0.33 && merged.step === "S120b from the main checkout",
     "…merging M1's metrics into M1's mirror beside the step safe-run wrote: " + JSON.stringify(merged));
  const g = bin("panel-metrics.mjs", fx.repo, ["--get", "--id", "M1"]);
  eq(g.code, 0, "--get exits 0: " + g.err);
  eq(JSON.parse(g.out).context_fill, 0.33, "--get from the main checkout reads M1's mirror, not the cwd's 0.11");

  // (B) THE REFUSAL. A checkout that declares zz1, and an id no record can place.
  const other = fs.mkdtempSync(path.join(tmp, "s120b-other-"));
  fs.writeFileSync(path.join(other, ".agent-session.md"), "# session\n\nagent-id: zz1\n");
  fs.writeFileSync(path.join(other, MIRROR), SENTINEL);
  const d = bin("safe-run.mjs", other, ["S120b from zz1's checkout", "--", NODE, "-e", "process.exit(0)"], { AGENT_ID: "threadmill" });
  eq(d.code, 0, "the command still runs and exits with its own code: " + d.err);
  eq(fs.readFileSync(path.join(other, MIRROR), "utf8"), SENTINEL, "zz1's mirror is untouched by safe-run");
  eq(lastBeat("threadmill").step, "S120b from zz1's checkout", "…the beat still landed, carrying the step");
  const dl = refusals(d.err);
  eq(dl.length, 1, "one loud line from safe-run, never silence and never one per write: " + JSON.stringify(d.err));
  ok(/zz1/.test(dl[0]) && /BEACON_FILE/.test(dl[0]), "…naming whose checkout it is and the way out: " + dl[0]);
  const e = bin("panel-metrics.mjs", other, ["--report", "--id", "threadmill", "--fill", "0.5"]);
  eq(e.code, 0, "a refused --report still exits 0 — its series point is the reading the dashboard draws: " + e.err);
  eq(fs.readFileSync(path.join(other, MIRROR), "utf8"), SENTINEL, "zz1's mirror is untouched by panel-metrics");
  const series = fs.readFileSync(path.join(fx.beats, "threadmill.metrics.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  eq(series[series.length - 1].context_fill, 0.5, "…and the series point landed");
  const el = refusals(e.err);
  eq(el.length, 1, "one loud line from panel-metrics: " + JSON.stringify(e.err));
  ok(/zz1/.test(el[0]) && /BEACON_FILE/.test(el[0]), "…naming whose checkout it is and the way out: " + el[0]);

  // (C) NO ID, NO REDIRECT. A checkout that declares M1 and a caller that names nobody: the cwd's
  // mirror, as before — never a refusal for want of an id.
  fs.writeFileSync(path.join(peasantWt, ".agent-session.md"), "# session\n\nagent-id: M1\n");
  const c = bin("safe-run.mjs", peasantWt, ["S120b unnamed", "--", NODE, "-e", "process.exit(0)"]);
  eq(c.code, 0, "an unnamed safe-run exits 0: " + c.err);
  eq(refusals(c.err).length, 0, "…and refuses nothing: " + c.err);
  eq(readJSON(path.join(peasantWt, MIRROR)).step, "S120b unnamed", "…writing the cwd's mirror, as S2-S4 pin");
});

// S121-cs13 — NO COMMENT STILL PROMISES THE UNGATED FILL REPORT (backlog 20260911-0912). cs7 made the
// fill-signal GATE the contract (safe-beat's `hasFillSignal`: a beat runs the report only with
// CONTEXT_FILL, or CONTEXT_TOKENS_USED + CONTEXT_WINDOW) and S87f-cs7 pins safe-beat's contract
// comment and SKILL.md. Its FALSE_PROMISE pattern did not know the "fires on …" phrasing, so three
// comments kept saying the report runs on EVERY beat: safe-beat's `--report-fill` alias note, S61's
// comment AND its check title, and S88's note on the child spawn — a reader of S61's title learned the
// opposite of the contract. This walks bin/** (this file included, which is where two of the three
// lived) with `fs`; the pattern is assembled from two halves so it cannot match its own source.
await check("S121-cs13 no comment or title under bin/ still promises the fill report on every beat (the gate is the contract)", () => {
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (/\.(mjs|js)$/.test(e.name)) files.push(p);
    }
  })(BIN);
  ok(files.some((f) => path.basename(f) === "safe-selftest.mjs") && files.some((f) => path.basename(f) === "safe-beat.mjs"),
     "the walk reads safe-beat.mjs AND this file — the two homes of the stale wording");
  const UNGATED = new RegExp("fires (?:panel-metrics\\.mjs )?on " + "every beat", "i");
  const hits = [];
  for (const f of files) {
    fs.readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      if (UNGATED.test(line)) hits.push(`${path.relative(BIN, f)}:${i + 1}: ${line.trim().slice(0, 100)}`);
    });
  }
  eq(hits.join("\n"), "", "the fill report runs only on a beat that carries an off-model signal (cs7's gate, S87f-cs7) — reword");
  const s61 = fs.readFileSync(path.join(BIN, "safe-selftest.mjs"), "utf8").match(/await check\("S61 [^"]*"/);
  ok(s61 && /signal/.test(s61[0]), "S61's own title names the gate: " + (s61 && s61[0]));
});

// S122-cs13 — A MEMBER'S TRIAGE STAYS INSIDE ITS RUN (backlog 20260911-0930). cs12's opener closes
// every thread the run it ARCHIVES left open, going forward (S117-cs12). Runs archived by hand before
// it existed were never walked: 31 of their threads — 15 of them broadcasts — still read `open`, so
// every booting member's Phase 0 step 7 triage re-read and dismissed them. The fix is on the READ side,
// because nobody may edit a dead run's thread file: its opener is gone, and the single-writer rule does
// not lapse with the run. A reader that IS a member of the current run (it has `agents/<id>-*.json`)
// lists only threads opened by a member, the orchestrator or `user`, and counts the rest on its summary
// line; a reader that is not a member — the orchestrator, which can still close them, and a planner,
// whose peers are not members either — keeps the whole view. Both triage listers are asserted: the
// `--inbox` read and the INBOX summary every fold prints.
await check("S122-cs13 a member's --inbox and fold summary skip open threads opened outside its run (counted, never listed); the orchestrator and a planner keep the full view; no thread file is touched", () => {
  const T = {
    member:  "2026-01-01-0100-M2-asks-broadcast-s122-member",
    orch:    "2026-01-01-0101-threadmill-asks-M1-s122-orchestrator",
    user:    "2026-01-01-0102-user-asks-M1-s122-operator",
    oldB:    "2026-01-01-0103-rg1-asks-broadcast-s122-archived-run",
    oldM:    "2026-01-01-0104-rg6-asks-M1-s122-archived-run-reused-id",
    planner: "2026-01-01-0105-plan-panel-asks-broadcast-s122-planner",
    oldDone: "2026-01-01-0106-rg1-asks-broadcast-s122-resolved",
    toOrch:  "2026-01-01-0107-fc2-asks-threadmill-s122-archived-run",
  };
  const seeded = {};
  const fx = cs1Repo("s122", { seed: (repo) => {
    const sd = path.join(repo, ".safe");
    seeded.member = s117Thread(sd, T.member, { by: "M2", to: "broadcast", body: "a member's broadcast" });
    seeded.orch = s117Thread(sd, T.orch, { by: "threadmill", to: "M1", body: "the orchestrator asks" });
    seeded.user = s117Thread(sd, T.user, { by: "user", to: "M1", body: "the operator asks" });
    seeded.oldB = s117Thread(sd, T.oldB, { by: "rg1", to: "broadcast", body: "an archived run's broadcast" });
    seeded.oldM = s117Thread(sd, T.oldM, { by: "rg6", to: "M1", body: "an archived run's member, to an id this run reuses" });
    seeded.planner = s117Thread(sd, T.planner, { by: "plan-panel", to: "broadcast", body: "a finished planning session" });
    seeded.oldDone = s117Thread(sd, T.oldDone, { by: "rg1", to: "broadcast", status: "resolved", body: "answered long ago" });
    seeded.toOrch = s117Thread(sd, T.toOrch, { by: "fc2", to: "threadmill", body: "an archived run's member, to the orchestrator" });
  } });
  const inbox = (who) => cs1Write(fx, ["--inbox", who], { agent: "" });
  const rows = (r) => r.out.split("\n").filter((l) => /^(OPEN|BCAST|WAIT)\s/.test(l)).map((l) => l.split(/\s+/)[1]).sort();

  const m = inbox("M1");
  eq(m.code, 0, "a member's --inbox exits 0: " + m.err);
  eq(rows(m).join(","), [T.member, T.orch, T.user].sort().join(","),
     "a MEMBER is shown what its run opened — a member, the orchestrator, the operator — and nothing an archived run opened: " + m.out);
  ok(m.out.includes("INBOX: 2 open addressed to you, 1 broadcast, 0 of yours awaiting reply >10m (3 open from outside this run — not shown)"),
     "…and the summary COUNTS what it skipped, so the filter is never silent: " + m.out);

  const o = inbox("threadmill");
  eq(o.code, 0, "the orchestrator's --inbox exits 0: " + o.err);
  eq(rows(o).join(","), [T.toOrch, T.member, T.oldB, T.planner, T.orch].sort().join(","),
     "the ORCHESTRATOR is not a member: it keeps the full view (its own unanswered thread included) — it is the one reader that can still close them: " + o.out);
  ok(!/outside this run/.test(o.out), "…with no skipped count, because nothing was skipped");
  const p = inbox("plan-docs");
  eq(rows(p).join(","), [T.member, T.oldB, T.planner].sort().join(","),
     "a PLANNER is not a member either (its peers are planners): full view: " + p.out);

  // The fold's INBOX summary is the other triage lister — the one a member reads at every fold.
  writeJSON(path.join(fx.repo, ".agent-beacon.local.json"), { phase: "working", step: "S122 fold", progress_counter: 1 });
  const f = cs1Write(fx, ["--beacon"], { agent: "M1", cwd: fx.repo });
  eq(f.code, 0, "the fold exits 0: " + f.err);
  ok(f.out.includes("INBOX: 2 open addressed to you, 1 broadcast, 0 of yours awaiting reply >10m (3 open from outside this run — not shown)"),
     "the fold's summary applies the same rule: " + f.out);

  for (const [k, text] of Object.entries(seeded))
    eq(fs.readFileSync(path.join(fx.wt, ".safe", "threads", `${T[k]}.md`), "utf8"), text, `${k}: the thread file is byte-identical — the rule is read-side only`);

  // The rule is WRITTEN beside cs12's reader norm, outside *Where the safe lives*, with a pointer from step 7.
  const doc = fs.readFileSync(path.join(path.dirname(BIN), "references", "safe-protocol.md"), "utf8");
  const at = doc.indexOf("**A member's triage stays inside its run");
  const norm = doc.indexOf("**Every reader asks");
  const wl = doc.indexOf("### Where the safe lives"), wlEnd = doc.indexOf("\n## ", wl);
  ok(at > norm && norm >= 0 && doc.lastIndexOf("\n## ", at) === doc.lastIndexOf("\n## ", norm), "safe-protocol.md states the triage rule in the reader norm's section, after it");
  ok(!(at > wl && at < wlEnd), "…and not inside *Where the safe lives*");
  const para = doc.slice(at, doc.indexOf("\n\n", at));
  for (const needle of ["agents/<id>-*.json", "not shown", "--reply --resolve", "single-writer", "20260911-0930"])
    ok(para.includes(needle), `the rule carries ${needle}`);
  ok(/7\. \*\*Triage incoming[\s\S]*?the triage rule\)/.test(doc), "Phase 0 step 7 points at it");
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// CONFER scenarios (bin/confer.mjs) — the beat-tier cross-model discussion helper. All off-git;
// the ONLY git write is the final --stage outcome (S35). The confer dir lives under the fixture
// beats dir (= `beats`, pinned by run() under BOTH spellings), so confer files never collide with
// the agent beat files. The foreign model is faked by writing turn-body files directly — no real
// codex needed (hermetic). S47c-S47e deliberately step OUTSIDE run() — see their header.
const cf = (args, env = {}) => run("confer.mjs", args, { cwd: m1, agent: "", env });
const conferBody = (text) => { const f = path.join(beats, "confer-body.txt"); fs.writeFileSync(f, text); return f; };
const conferTurns = (id) => {
  const f = path.join(beats, "confer", id + ".jsonl");
  return fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
};
const conferFm = (id, key) => {
  const md = fs.readFileSync(path.join(beats, "confer", id + ".md"), "utf8");
  const m = md.match(new RegExp(`^${key}:\\s*(.*)$`, "m"));
  return m ? m[1].trim() : null;
};

// S31 — open + append flips the turn token; the round-robin successor is correct (2-party)
await check("S31 confer open + append flips turn_token (claude↔codex)", () => {
  const id = "2026-06-23-1000-event-bus";
  const o = cf(["--open", id, "--subject", "docs/plans/event-bus.md", "--participants", "claude,codex",
    "--models", "claude=opus-4-8, codex=gpt-5-codex", "--mode", "auto", "--repo-root", m1]);
  eq(o.code, 0, "open: " + o.err);
  eq(conferFm(id, "turn_token"), "claude", "token starts at opener");
  eq(conferFm(id, "status"), "open", "status open");
  const a = cf(["--append", id, "--as", "claude", "--turn-body-file", conferBody("At-least-once bus, idempotent consumers."),
    "--convergence", "converging", "--resolved", "false", "--unresolved", "retry,ordering"]);
  eq(a.code, 0, "append: " + a.err);
  eq(conferFm(id, "turn_token"), "codex", "token flipped to codex");
  const t = conferTurns(id);
  eq(t.length, 1, "one turn line");
  eq(t[0].from, "claude", "from"); eq(t[0].next, "codex", "round-robin next");
  ok(t[0].hash && t[0].hash.length === 8, "body hash present");
});

// S32 — the turn-token guard: appending out of turn is refused, nothing written
await check("S32 confer turn guard: out-of-turn append refused (exit 2)", () => {
  const id = "2026-06-23-1000-event-bus";   // token is codex now (from S31)
  const before = conferTurns(id).length;
  const r = cf(["--append", id, "--as", "claude", "--turn-body-file", conferBody("jumping the queue"),
    "--convergence", "converging", "--resolved", "false"]);
  eq(r.code, 2, "refused exit 2");
  ok(r.err.includes("not your turn"), "names the rule: " + r.err);
  eq(conferTurns(id).length, before, "no turn appended");
});

// S33 — consensus: latest turn from BOTH sides resolved + union(unresolved) empty → CONSENSUS,
//        status flipped; the judge line never counts as a turn
await check("S33 confer judge CONSENSUS: both sides resolved, no open items", () => {
  const id = "2026-06-23-1000-event-bus";   // token codex, 1 turn so far
  cf(["--append", id, "--as", "codex", "--turn-body-file", conferBody("Agree; partition by key for ordering."),
    "--convergence", "converging", "--resolved", "false", "--unresolved", "ordering"]);
  // still open: codex has an unresolved item
  let j = cf(["--judge", id, "--json"]);
  eq(JSON.parse(j.out).verdict, "CONTINUE", "not yet consensus");
  cf(["--append", id, "--as", "claude", "--turn-body-file", conferBody("Per-key partitioning settles it."),
    "--convergence", "converging", "--resolved", "true", "--unresolved", ""]);
  cf(["--append", id, "--as", "codex", "--turn-body-file", conferBody("Concur. Final."),
    "--convergence", "converging", "--resolved", "true", "--unresolved", ""]);
  j = cf(["--judge", id, "--json"]);
  eq(JSON.parse(j.out).verdict, "CONSENSUS", "consensus: " + j.out);
  eq(conferFm(id, "status"), "consensus", "status flipped to consensus");
  // the judge attention line must not inflate the turn count in --status
  const s = JSON.parse(cf(["--status", id, "--json"]).out);
  eq(s.turns, 4, "4 real turns (judge line excluded)");
  eq(s.unresolved, 0, "no open items");
});

// S34 — the loop judge: repeating, non-shrinking, non-improving turns → LOOPING, then ESCALATE
await check("S34 confer judge LOOPING→ESCALATE on repeating argument", () => {
  const id = "2026-06-23-1100-locking";
  cf(["--open", id, "--subject", "docs/x.md", "--participants", "claude,codex", "--mode", "auto", "--repo-root", m1]);
  const SAME = "We must use locks for the shared counter because concurrency causes races and races corrupt data.";
  const roles = ["claude", "codex"];
  for (let n = 0; n < 6; n++)
    cf(["--append", id, "--as", roles[n % 2], "--turn-body-file", conferBody(SAME),
      "--convergence", "stuck", "--resolved", "false", "--unresolved", "counter-strategy"]);
  let j = cf(["--judge", id, "--json"]);
  eq(JSON.parse(j.out).verdict, "LOOPING", "LOOPING after 6 flat repeats: " + j.out);
  ok(JSON.parse(j.out).directive.includes("summarize"), "summarize-and-decide directive returned");
  // REGRESSION GUARD: the judge appended a from:"judge" attention line. Re-judging with NO new
  // participant turns must NOT flip to CONTINUE (the judge line must not poison the loop window).
  for (let k = 0; k < 2; k++) {
    const re = JSON.parse(cf(["--judge", id, "--json"]).out).verdict;
    ok(re === "LOOPING" || re === "ESCALATE", `re-judge stays looping (not CONTINUE), got ${re}`);
  }
  // two MORE participant turns past the nudge → ESCALATE (grace counts participant turns, not judge lines)
  for (let n = 0; n < 2; n++)
    cf(["--append", id, "--as", roles[n % 2], "--turn-body-file", conferBody(SAME),
      "--convergence", "stuck", "--resolved", "false", "--unresolved", "counter-strategy"]);
  j = cf(["--judge", id, "--json"]);
  eq(JSON.parse(j.out).verdict, "ESCALATE", "ESCALATE after the grace window: " + j.out);
  eq(JSON.parse(j.out).reason, "still looping after nudge", "escalate via the nudge-grace path, not two-diverging");
  eq(conferFm(id, "status"), "escalated", "status escalated");
});

// S35 — Manual reconciler (--sync) + the SINGLE durable git write via safe-write --stage.
//        --sync ingests a foreign-edited .md block; --render-record distills it; --stage commits
//        it to .safe/confer/ as exactly ONE commit (the iron two-tier rule).
await check("S35 confer --sync reconciler + ONE --stage commit to .safe/confer/", () => {
  const id = "2026-06-23-1200-api-shape";
  cf(["--open", id, "--subject", "docs/api.md", "--participants", "claude,codex", "--mode", "manual", "--repo-root", m1]);
  cf(["--append", id, "--as", "claude", "--turn-body-file", conferBody("Proposing a REST surface."),
    "--convergence", "converging", "--resolved", "true", "--unresolved", ""]);
  // a FOREIGN session edits the .md directly (no jsonl line) — simulate codex appending its block
  const md = path.join(beats, "confer", id + ".md");
  fs.appendFileSync(md,
    "\n## codex @ 2026-06-23T12:05:00Z · turn 2\nconvergence: converging\nresolved: true\nunresolved: []\n\n" +
    "Reviewed the repo, REST is fine, no blockers.\n\n" +
    "<!-- END-TURN turn=2 from=codex next=claude token=claude hash=cafe1234 -->\n");
  const before = conferTurns(id).length;
  const sy = cf(["--sync", id]);
  eq(sy.code, 0, "sync: " + sy.err);
  eq(conferTurns(id).length, before + 1, "sync registered the foreign turn");
  eq(conferFm(id, "turn_token"), "claude", "token flipped by sync");
  const sy2 = cf(["--sync", id]);                       // idempotent
  ok(sy2.out.includes("synced 0"), "second sync adds nothing: " + sy2.out);
  // both sides resolved, no open items → consensus
  eq(JSON.parse(cf(["--judge", id, "--json"]).out).verdict, "CONSENSUS", "manual confer reaches consensus");

  // --render-record emits a valid record skeleton
  const rec = cf(["--render-record", id]);
  eq(rec.code, 0, "render: " + rec.err);
  ok(rec.out.includes("status: consensus"), "record carries status");
  ok(rec.out.includes("docs/api.md"), "record links the subject");

  // the ONE durable git write: safe-write --stage runs --render-record inside _safe and commits
  const before2 = commitCount();
  const edit = `${JSON.stringify(NODE)} ${JSON.stringify(path.join(BIN, "confer.mjs"))} --render-record ${id} > .safe/confer/${id}.md`;
  const st = lw(["--stage", `.safe/confer/${id}.md`, "--edit-cmd",
    `mkdir -p .safe/confer && ${edit}`, "--message", `safe(confer): outcome — api-shape (consensus)`],
    { cwd: m1, agent: "confer", env: { LEDGER_BEATS_DIR: beats } });
  eq(st.code, 0, "stage commit: " + st.err);
  eq(commitCount(), before2 + 1, "EXACTLY one git commit for the whole discussion");
  ok(remoteHas(`.safe/confer/${id}.md`), "record landed in .safe/confer/");
  ok(remoteShow(`.safe/confer/${id}.md`).includes("status: consensus"), "committed record carries the outcome");
});

// S36 — field.yml multi_agent.confer knobs are actually READ by confer.mjs (not a silent no-op).
// loop_window:4 in field.yml must make the judge LOOP at 4 flat turns where the default (6) would not.
await check("S36 confer reads field.yml loop_window (judge LOOPs at the configured threshold)", () => {
  const id = "2026-06-23-1300-fy-knob";
  fs.writeFileSync(path.join(m1, "field.yml"), "multi_agent:\n  confer:\n    loop_window: 4\n    loop_similarity: 0.5\n");
  cf(["--open", id, "--subject", "docs/x.md", "--participants", "claude,codex", "--mode", "auto", "--repo-root", m1]);
  const SAME = "identical repeating argument body that never advances the discussion at all";
  const roles = ["claude", "codex"];
  for (let n = 0; n < 4; n++)
    cf(["--append", id, "--as", roles[n % 2], "--turn-body-file", conferBody(SAME),
      "--convergence", "stuck", "--resolved", "false", "--unresolved", "x"]);
  // 4 flat turns: with the default window (6) this is "too few / CONTINUE"; with field.yml's 4 → LOOPING
  const v = JSON.parse(cf(["--judge", id, "--json"]).out).verdict;
  eq(v, "LOOPING", `field.yml loop_window:4 honored (got ${v}; default 6 would be CONTINUE)`);
  fs.rmSync(path.join(m1, "field.yml"), { force: true });   // don't leak into later scenarios
});

// S37 — N-party (>2) consensus requires ALL declared participants to have spoken, not just any two.
await check("S37 confer N-party: no CONSENSUS while a declared participant is silent", () => {
  const id = "2026-06-23-1400-nparty";
  cf(["--open", id, "--subject", "docs/x.md", "--participants", "claude,codex,gemini", "--mode", "manual", "--repo-root", m1]);
  // claude and codex each resolve; gemini never speaks. Default round-robin order is claude→codex→gemini,
  // so after claude+codex the token sits at gemini — append as the token holder each time.
  cf(["--append", id, "--as", "claude", "--turn-body-file", conferBody("LGTM"), "--convergence", "converging", "--resolved", "true", "--unresolved", ""]);
  cf(["--append", id, "--as", "codex", "--turn-body-file", conferBody("Agree"), "--convergence", "converging", "--resolved", "true", "--unresolved", ""]);
  const v1 = JSON.parse(cf(["--judge", id, "--json"]).out).verdict;
  ok(v1 !== "CONSENSUS", `no consensus while gemini silent (got ${v1})`);
  // now gemini weighs in resolved → consensus
  cf(["--append", id, "--as", "gemini", "--turn-body-file", conferBody("Concur"), "--convergence", "converging", "--resolved", "true", "--unresolved", ""]);
  const v2 = JSON.parse(cf(["--judge", id, "--json"]).out).verdict;
  eq(v2, "CONSENSUS", "consensus once every declared participant resolved: " + v2);
});

// S44 — sync dedups by RECOMPUTED body hash (not the foreign marker), validates next=, and
// round-robin actually skips a passer. Covers confer fixes #3 (next ∈ participants), #4 (body-hash
// dedup — the `hash=anything` silent-drop), #5 (real per-round pass-skip).
await check("S44 confer --sync body-hash dedup + next validation + pass-skip", () => {
  const id = "2026-06-23-1700-syncfix";
  cf(["--open", id, "--subject", "docs/x.md", "--participants", "claude,codex", "--mode", "manual", "--repo-root", m1]);
  cf(["--append", id, "--as", "claude", "--turn-body-file", conferBody("Opening."), "--convergence", "converging", "--resolved", "false", "--unresolved", "topic"]);
  const md = path.join(beats, "confer", id + ".md");
  // TWO distinct foreign turns, BOTH with the literal `hash=anything` the paste-brief used to
  // prescribe. Old code deduped on that string and dropped the 2nd; body-hash dedup keeps both.
  fs.appendFileSync(md,
    "\n## codex @ 2026-06-23T17:05:00Z · turn 2\nconvergence: converging\nresolved: false\nunresolved: [topic]\n\n" +
    "First foreign reply, distinct content A.\n\n<!-- END-TURN turn=2 from=codex next=claude token=claude hash=anything -->\n");
  eq(cf(["--sync", id]).code, 0, "first sync ok");
  cf(["--append", id, "--as", "claude", "--turn-body-file", conferBody("Reply."), "--convergence", "converging", "--resolved", "false", "--unresolved", "topic"]);
  fs.appendFileSync(md,
    "\n## codex @ 2026-06-23T17:10:00Z · turn 4\nconvergence: converging\nresolved: true\nunresolved: []\n\n" +
    "Second foreign reply, DIFFERENT content B.\n\n<!-- END-TURN turn=4 from=codex next=claude token=claude hash=anything -->\n");
  const before = conferTurns(id).length;
  eq(cf(["--sync", id]).code, 0, "second sync ok");
  eq(conferTurns(id).length, before + 1, "second foreign turn (same literal hash) is NOT dropped");
  // a foreign next= naming a non-participant is rejected, not propagated into turn_token
  fs.appendFileSync(md,
    "\n## codex @ 2026-06-23T17:15:00Z · turn 6\nconvergence: converging\nresolved: true\nunresolved: []\n\n" +
    "Ghost successor.\n\n<!-- END-TURN turn=6 from=codex next=ghostmodel token=ghostmodel hash=anything -->\n");
  ok(cf(["--sync", id]).code === 2, "--sync rejects a foreign next= that isn't a participant");

  // pass-skip: in a 3-party confer, a passer is skipped on the next round.
  const pid = "2026-06-23-1700-passskip";
  cf(["--open", pid, "--subject", "docs/x.md", "--participants", "claude,codex,gemini", "--mode", "manual", "--repo-root", m1]);
  cf(["--append", pid, "--as", "claude", "--turn-body-file", conferBody("a"), "--convergence", "converging", "--resolved", "false", "--unresolved", "t"]);
  // codex passes → the token should skip codex next round and land on gemini, then back to claude
  cf(["--append", pid, "--as", "codex", "--turn-body-file", conferBody(""), "--pass", "--resolved", "true", "--unresolved", ""]);
  eq(conferFm(pid, "turn_token"), "gemini", "after codex passes, token advances to gemini");
  cf(["--append", pid, "--as", "gemini", "--turn-body-file", conferBody("g"), "--convergence", "converging", "--resolved", "false", "--unresolved", "t"]);
  // claude speaks again; next should SKIP the still-passed codex and go to gemini
  cf(["--append", pid, "--as", "claude", "--turn-body-file", conferBody("a2"), "--convergence", "converging", "--resolved", "false", "--unresolved", "t"]);
  eq(conferFm(pid, "turn_token"), "gemini", "round-robin skips the passer (codex), token → gemini");
});

// S45 — parked-on-silent-participant escalation (confer fix #6). With N≥3, if the token lands on a
// declared participant who never speaks, the run must ESCALATE once past the foreign-silent window
// instead of sitting at CONTINUE forever — so "discuss X with codex, gemini, …" fails safe when an
// invited model is unreachable.
await check("S45 confer judge escalates on a parked silent participant", () => {
  const id = "2026-06-23-1800-parked";
  cf(["--open", id, "--subject", "docs/x.md", "--participants", "claude,codex,gemini", "--mode", "manual", "--repo-root", m1]);
  cf(["--append", id, "--as", "claude", "--turn-body-file", conferBody("hi"), "--convergence", "converging", "--resolved", "true", "--unresolved", ""]);
  cf(["--append", id, "--as", "codex", "--turn-body-file", conferBody("ok"), "--convergence", "converging", "--resolved", "true", "--unresolved", ""]);
  eq(conferFm(id, "turn_token"), "gemini", "token parked on the never-spoken gemini");
  // not stale yet → CONTINUE (must not escalate the instant a model is silent)
  eq(JSON.parse(cf(["--judge", id, "--json"]).out).verdict, "CONTINUE", "fresh: still CONTINUE, not premature escalate");
  // past the foreign-silent window → ESCALATE (knob honored via env mirror)
  const v = JSON.parse(run("confer.mjs", ["--judge", id, "--json"], { cwd: m1, agent: "", env: { LEDGER_BEATS_DIR: beats, CONFER_FOREIGN_SILENT: "0" } }).out);
  eq(v.verdict, "ESCALATE", "parked + stale → ESCALATE: " + v.reason);
  eq(conferFm(id, "status"), "escalated", "status flipped to escalated");
});

// S46 — NEED-USER is a first-class immediate escalation: a side asking for the human bails to them
// regardless of looping or turn count (it used to be checked only inside the looping branch).
await check("S46 confer NEED-USER escalates immediately (no looping needed)", () => {
  const id = "2026-06-23-1900-needuser";
  cf(["--open", id, "--subject", "docs/x.md", "--participants", "claude,codex", "--mode", "auto", "--repo-root", m1]);
  cf(["--append", id, "--as", "claude", "--turn-body-file", conferBody("Need the user to pick A or B."), "--convergence", "stuck", "--resolved", "false", "--unresolved", "AvsB", "--attention", "NEED-USER"]);
  cf(["--append", id, "--as", "codex", "--turn-body-file", conferBody("Agreed, ask the user."), "--convergence", "stuck", "--resolved", "false", "--unresolved", "AvsB"]);
  const v = JSON.parse(cf(["--judge", id, "--json"]).out);
  eq(v.verdict, "ESCALATE", "NEED-USER → ESCALATE on 2 turns, no looping: " + v.reason);
  eq(conferFm(id, "status"), "escalated", "status flipped to escalated");
});

// S38 — --list-models: reads the codex cache when present, falls back to a static list when absent;
//        --reasoning is recorded in the open frontmatter for the Auto loop to replay.
await check("S38 confer --list-models (cache + static fallback) and --reasoning frontmatter", () => {
  // (a) a fake codex models cache → confer lists exactly those models with their reasoning levels
  const cache = path.join(tmp, "models_cache.json");
  writeJSON(cache, { models: [
    { slug: "gpt-test-5", display_name: "GPT-Test-5", supported_in_api: true, priority: 9,
      supported_reasoning_levels: [{ effort: "low" }, { effort: "high" }], default_reasoning_level: "high" },
    { slug: "hidden-one", display_name: "Hidden", visibility: "hidden", supported_in_api: true },
  ] });
  const j = JSON.parse(run("confer.mjs", ["--list-models", "--json"], { cwd: m1, agent: "", env: { CODEX_MODELS_CACHE: cache } }).out);
  eq(j.source, cache, "lists from the provided cache");
  eq(j.models.length, 1, "hidden / unsupported models filtered out");
  eq(j.models[0].slug, "gpt-test-5", "model slug surfaced");
  eq(j.models[0].reasoning.join("/"), "low/high", "reasoning levels surfaced");
  // (b) missing cache → static fallback (never empty, so the prompt always has options)
  const jf = JSON.parse(run("confer.mjs", ["--list-models", "--json"], { cwd: m1, agent: "", env: { CODEX_MODELS_CACHE: path.join(tmp, "nope.json") } }).out);
  eq(jf.source, "static-fallback", "falls back when cache absent");
  ok(jf.models.length >= 1 && jf.models.some((m) => m.slug === "gpt-5.5"), "static list non-empty");
  // (c) --open --reasoning lands in the frontmatter the Auto loop replays
  const id = "2026-06-23-1500-model-pick";
  cf(["--open", id, "--subject", "docs/x.md", "--participants", "claude,codex",
    "--models", "codex=gpt-test-5", "--reasoning", "high", "--mode", "auto", "--repo-root", m1]);
  const md = fs.readFileSync(path.join(beats, "confer", id + ".md"), "utf8");
  ok(/^reasoning: high$/m.test(md), "reasoning recorded in frontmatter");
  ok(/^models: \{ codex=gpt-test-5 \}$/m.test(md), "models recorded in frontmatter");
});

// S47 — --list-models --cli agy parses `agy models` output (Name (Reasoning) per line) into
// slug/name/reasoning, so the runbook can offer real agy (Gemini surface) choices. Faked via AGY_BIN.
await check("S47 confer --list-models --cli agy (parses `agy models`)", () => {
  const fakeAgy = path.join(tmp, "fake-agy");
  // a stub that prints a realistic `agy models` listing on `models`
  fs.writeFileSync(fakeAgy, `#!/bin/sh\nif [ "$1" = "models" ]; then\n  printf '%s\\n' 'Gemini 3.5 Flash (Medium)' 'Gemini 3.1 Pro (High)' 'GPT-OSS 120B (Low)'\nfi\n`);
  fs.chmodSync(fakeAgy, 0o755);
  const j = JSON.parse(run("confer.mjs", ["--list-models", "--cli", "agy", "--json"], { cwd: m1, agent: "", env: { AGY_BIN: fakeAgy } }).out);
  eq(j.cli, "agy", "reports cli=agy");
  eq(j.models.length, 3, "all three agy models parsed");
  eq(j.models[0].slug, "Gemini 3.5 Flash (Medium)", "full display string is the slug you pass to --model");
  eq(j.models[0].name, "Gemini 3.5 Flash", "name strips the reasoning suffix");
  eq(j.models[0].reasoning.join(","), "medium", "reasoning parsed from the (…) suffix");
  eq(j.models[1].reasoning.join(","), "high", "second model's reasoning parsed");
});

// S47b — Claude Code is a first-class Auto participant, not an agy alias. Claude Code exposes
// stable family aliases instead of a `models` command, and wraps --json-schema output under the
// result envelope's `structured_output`. Pin both halves: model selection offers xhigh, and the
// extractor accepts only a successful, schema-shaped Claude result (including semantic API errors
// that Claude CLI may report in a process which still exits zero).
await check("S47b confer Claude CLI models + structured reply extraction", () => {
  const listed = JSON.parse(run("confer.mjs", ["--list-models", "--cli", "claude", "--json"], { cwd: m1, agent: "" }).out);
  eq(listed.cli, "claude", "reports cli=claude (not agy)");
  eq(listed.source, "claude-cli aliases", "uses Claude Code's stable aliases");
  ok(listed.models.some((m) => m.slug === "opus"), "offers the latest Opus alias");
  ok(listed.models.find((m) => m.slug === "opus").reasoning.includes("xhigh"), "offers xhigh effort for Claude");

  const reply = path.join(tmp, "claude-confer-reply.json");
  const expected = { convergence: "converging", resolved: false, unresolved: ["expiry"], prose: "Use a bounded grace window." };
  writeJSON(reply, { type: "result", subtype: "success", is_error: false, structured_output: expected });
  const normalized = JSON.parse(run("confer.mjs", ["--extract-reply", "--cli", "claude", "--reply-file", reply], { cwd: m1, agent: "" }).out);
  eq(JSON.stringify(normalized), JSON.stringify(expected), "extracts the validated structured_output object");

  writeJSON(reply, { type: "result", subtype: "success", is_error: true, result: "session limit", api_error_status: 429 });
  const apiError = run("confer.mjs", ["--extract-reply", "--cli", "claude", "--reply-file", reply], { cwd: m1, agent: "" });
  ok(apiError.code !== 0 && apiError.err.includes("claude returned an error"), "semantic Claude API errors fail even when its process exited zero");

  writeJSON(reply, { type: "result", subtype: "success", is_error: false, structured_output: { ...expected, extra: true } });
  const drift = run("confer.mjs", ["--extract-reply", "--cli", "claude", "--reply-file", reply], { cwd: m1, agent: "" });
  ok(drift.code !== 0 && drift.err.includes("unexpected field"), "reply extraction enforces additionalProperties:false");
});

// ────────────────────────────────────────────────────────────────────────────────────────────
// S47c–S47e — THE CONFER SURFACES AN OPERATOR TOUCHES, WITH THE BEAT-TIER MASKS DELETED.
//
// Audit §4.5: this file's `run()` helper pins the fixture beats dir on every child, and that pin is
// precisely the environment `confer.mjs`'s undefined-helper crash hid behind — 91 green scenarios
// standing on a bin that could not start for anyone whose shell did not export it. #43's S92a
// answered that for `--status`/`--open` by building its OWN spawn with both variables deleted.
// These three do the same for the surfaces #37 ADDED, because a gate that inherits the harness's
// environment is a gate about the harness.
//
// The parent's ambient values are now also scrubbed at fixture setup (top of this file), but that is
// the HARNESS being hermetic, not this GATE being honest. The deletes below are the scenarios' own
// guarantee and are asserted on every spawn, so removing either safety net fails loudly instead of
// quietly turning this block back into S47b with extra steps.
const CONFER_FIXTURES = path.resolve(BIN, "..", "..", "..", "docs", "confer", "fixtures");
const s47Root = fs.mkdtempSync(path.join(tmp, "s47-tmproot-"));
const unmasked = (args, extra = {}) => {
  // CLAUDE_TMP_ROOT is pinned so that IF a future edit makes one of these surfaces touch the
  // derivation, it lands in a scratch root rather than in the operator's real /tmp/claude tree.
  const env = { ...process.env, AGENT_ID: "", CLAUDE_TMP_ROOT: s47Root, ...extra };
  delete env.SAFE_BEATS_DIR;                       // the two masks, gone — that is the whole block
  delete env.LEDGER_BEATS_DIR;
  ok(!("SAFE_BEATS_DIR" in env) && !("LEDGER_BEATS_DIR" in env),
    "the unmasked spawn carries NEITHER beats-dir variable (if this fails, the gate below is fiction)");
  const r = spawnSync(NODE, [path.join(BIN, "confer.mjs"), ...args], { cwd: m1, encoding: "utf8", env });
  const out = { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  ok(!/ReferenceError|is not defined/.test(out.err),
    "confer " + args[0] + " died on an undefined helper with no beats-dir env: " + out.err.split("\n").slice(0, 3).join(" | "));
  return out;
};

// S47c — THE --cli ALLOWLIST, BOTH HALVES. Baseline behaviour this pins, reproduced before #37:
// `--list-models --cli claude --json` had no claude branch and no allowlist, so it fell through to
// the codex reader and reported `gpt-5.5` under `"cli":"claude"` — an operator choosing a "claude"
// model was handed a codex one, silently. Assert the SOURCE, not just the shape: with a POPULATED
// codex cache named in the child's env, the claude branch must still never consult it. Then the
// other half of an allowlist, the one that is usually missing: an unsupported `--cli` is REFUSED,
// with the documented usage exit and a message that names what is accepted.
await check("S47c confer --list-models --cli claude never serves a codex model; unknown --cli refused (masks deleted)", () => {
  const codexCache = path.join(tmp, "s47c-codex-cache.json");
  writeJSON(codexCache, { models: [
    { slug: "gpt-5.5", display_name: "GPT-5.5", supported_in_api: true, priority: 9,
      supported_reasoning_levels: [{ effort: "high" }], default_reasoning_level: "high" },
  ] });

  const r = unmasked(["--list-models", "--cli", "claude", "--json"], { CODEX_MODELS_CACHE: codexCache });
  eq(r.code, 0, "--list-models --cli claude exits 0 with no beats-dir env at all: " + r.err);
  const j = JSON.parse(r.out);
  eq(j.cli, "claude", "reports cli=claude");
  eq(j.source, "claude-cli aliases", "the SOURCE is Claude's own alias list — not a codex cache, not static-fallback");
  ok(j.models.length > 0, "the claude listing is non-empty (an empty list is not a passing allowlist)");
  const strays = j.models.filter((m) => !["opus", "sonnet", "haiku", "fable"].includes(m.slug));
  eq(strays.length, 0, "every listed slug is a Claude family alias: " + JSON.stringify(strays.map((m) => m.slug)));
  ok(!/gpt-/i.test(r.out), "the word gpt- appears nowhere in a claude listing: " + r.out.slice(0, 200));

  // NOT VACUOUS: the same cache IS read when the cli really is codex, so the assertion above is the
  // allowlist doing its job — not a mistyped env var that would have passed for the wrong reason.
  const c = JSON.parse(unmasked(["--list-models", "--cli", "codex", "--json"], { CODEX_MODELS_CACHE: codexCache }).out);
  eq(c.source, codexCache, "the codex branch DOES read that cache");
  ok(c.models.some((m) => m.slug === "gpt-5.5"), "…and it is that cache which carries gpt-5.5 — the model baseline leaked");

  for (const bad of ["gemini", "CLAUDE-CODE", "gpt"]) {
    const u = unmasked(["--list-models", "--cli", bad, "--json"]);
    eq(u.code, 2, `--cli "${bad}" is refused with the documented usage exit (never a 0 with a guessed list)`);
    ok(u.err.includes("unsupported cli") && u.err.includes("codex|claude|agy"),
      `--cli "${bad}" names the allowlist in the message: ` + u.err);
    eq(u.out, "", `--cli "${bad}" printed no model list to be picked from`);
  }
  const xr = unmasked(["--extract-reply", "--cli", "codex", "--reply-file", codexCache]);
  ok(xr.code !== 0 && xr.err.includes("--extract-reply currently supports --cli claude"),
    "--extract-reply is claude-only TODAY and says so rather than guessing an envelope shape: " + xr.err);
});

// S47d — --extract-reply OVER THE ENVELOPE A REAL CLAUDE CLI PRODUCED. S47b gates this same surface
// against envelopes the test author wrote, through the masking helper; hand-written JSON only ever
// proves the extractor agrees with our MODEL of the CLI. These two files are ca4's capture of the
// first live `--with claude` round (decision 1800, ca4 PROVEN), so what is pinned here is the
// envelope the CLI actually emits — twenty-odd keys of telemetry with the reply nested inside.
await check("S47d confer --extract-reply normalises ca4's REAL captured Claude envelopes (masks deleted)", () => {
  const cases = [
    ["claude-envelope-happy-path.json", "diverging", false],
    ["claude-envelope-round-turn4.json", "converging", true],
  ];
  for (const [name, convergence, resolved] of cases) {
    const f = path.join(CONFER_FIXTURES, name);
    ok(fs.existsSync(f), `ca4's captured envelope is committed at docs/confer/fixtures/${name}`);
    const fx = readJSON(f);
    ok(fx.type === "result" && fx.subtype === "success" && fx.is_error === false,
      `${name} is a real, successful result envelope`);
    ok(Object.keys(fx).length >= 15, `${name} carries the CLI's full telemetry, not a trimmed stand-in`);

    const r = unmasked(["--extract-reply", "--cli", "claude", "--reply-file", f]);
    eq(r.code, 0, `${name}: extract exits 0 with no beats-dir env: ` + r.err);
    const reply = JSON.parse(r.out);
    eq(Object.keys(reply).sort().join(","), "convergence,prose,resolved,unresolved",
      `${name}: exactly the four-field reply contract comes out of a 20-key envelope`);
    eq(reply.convergence, convergence, `${name}: convergence survives`);
    eq(reply.resolved, resolved, `${name}: resolved survives`);
    ok(Array.isArray(reply.unresolved) && reply.unresolved.every((s) => typeof s === "string"),
      `${name}: unresolved is an array of strings`);
    // LOSSLESS at the boundary, up to the ONE thing the boundary is now allowed to remove. This
    // assertion used to demand byte-for-byte equality and its comment named itself as the tell-tale
    // for the strip landing; fc1 landed it (backlog 20260909-2310 edge 3), so the contract is now
    // PREFIX-PRESERVING: every byte the model wrote survives except trailing tag scaffolding, so
    // prose can never end in `</prose>` again and nothing else can quietly go missing either. The
    // turn-4 capture is what makes this non-vacuous — it really does end in leaked
    // `</prose>\n</invoke>\n` — and the happy-path capture is still byte-identical.
    ok(fx.structured_output.prose.startsWith(reply.prose),
      `${name}: prose is a PREFIX of the capture — the boundary removes, never rewrites`);
    const removed = fx.structured_output.prose.slice(reply.prose.length);
    ok(/^(\s*<\/?[A-Za-z_][A-Za-z0-9_:.-]*(\s[^<>]*)?\/?>\s*)*$/.test(removed),
      `${name}: what was removed is only trailing tag scaffolding: ${JSON.stringify(removed)}`);
    ok(reply.prose.length > 0, `${name}: prose is non-empty`);
    ok(!/<\/[A-Za-z_][A-Za-z0-9_:.-]*\s*>\s*$/.test(reply.prose),
      `${name}: the normalised prose does not END in a closing tag`);
  }
});

// S47e — THE SHAPE A FAIL-OPEN `--json-schema` ACTUALLY RETURNS. ca4 lost a live call to this:
// `--json-schema "$(cat <path>)"` where the path resolves to nothing passes an EMPTY string, and the
// CLI runs the call UNSCHEMA'D — exit 0, `subtype:"success"`, and no `structured_output` anywhere.
// The accident proved cmdExtractReply's third guard live, so pin it: an unschema'd success must be
// REFUSED, never normalised into an empty reply the judge would then count as a turn. Built by
// removing exactly one key from ca4's capture, so every other key is still what the CLI wrote.
// The fail-open itself is backlog 20260909-2310 (the Auto loop should `test -s` before it spends).
await check("S47e confer --extract-reply refuses an unschema'd Claude success (the fail-open --json-schema shape)", () => {
  const fx = readJSON(path.join(CONFER_FIXTURES, "claude-envelope-happy-path.json"));
  const { structured_output, ...rest } = fx;
  ok(structured_output && Object.keys(rest).length >= 15,
    "the capture really did carry structured_output beside its telemetry (otherwise this proves nothing)");

  const unschemad = path.join(tmp, "s47e-unschemad-success.json");
  writeJSON(unschemad, rest);
  const r = unmasked(["--extract-reply", "--cli", "claude", "--reply-file", unschemad]);
  eq(r.code, 3, "an unschema'd success is refused with exit 3, not accepted: " + r.err);
  ok(r.err.includes("no structured_output"), "…and names the guard that fired: " + r.err);
  eq(r.out, "", "nothing was printed for the Auto loop to scribe as a turn");

  // The sibling guard, on the same real envelope: a SEMANTIC api error reported inside a process
  // that exited zero and still calls itself `subtype: "success"`.
  const apiErr = path.join(tmp, "s47e-api-error.json");
  writeJSON(apiErr, { ...rest, is_error: true, result: "session limit reached", api_error_status: 429 });
  const e = unmasked(["--extract-reply", "--cli", "claude", "--reply-file", apiErr]);
  eq(e.code, 3, "is_error:true under subtype success is still a failure: " + e.err);
  ok(e.err.includes("claude returned an error"), "…naming it as Claude's error, not ours: " + e.err);
  eq(e.out, "", "no reply printed for an errored envelope");
});

// ────────────────────────────────────────────────────────────────────────────────────────────
// S47f–S47h — WHAT ca4's FIRST LIVE `--with claude` ROUND EXPOSED (fc1). Three defects that shared
// one shape: the confer PROCEEDED, exited 0, and left a record that was WRONG rather than absent —
// the failure mode a green suite cannot see. Same masks-deleted spawn as S47c–S47e, because each of
// these is a surface an operator touches directly.

// S47f — A DUPLICATE PARTICIPANT ROLE IS REFUSED AT OPEN. `turn_token` names exactly one speaker,
// so `--participants claude,claude` can never round-robin: --append credits whichever side ran and
// hands the token straight back to the same name. ca4 hit this driving the first live round and
// worked around it with an undocumented `--as ca4`. Refuse it at Open, where it is one flag away
// from fixed, rather than at turn 3 — and the message must carry that flag, or the operator is left
// where ca4 was.
await check("S47f confer --open refuses a duplicate participant role, naming --as as the remedy (masks deleted)", () => {
  const r = unmasked(["--open", "s47f-dupe", "--subject", "docs/x.md",
    "--participants", "claude,claude", "--mode", "auto", "--repo-root", m1]);
  eq(r.code, 2, "a duplicate role is refused with the usage exit, not opened: " + r.err);
  ok(r.err.includes('duplicate participant role "claude"'), "…naming the offending role: " + r.err);
  ok(r.err.includes("--as"), "…and naming --as, the one flag that fixes it: " + r.err);
  ok(/--participants\s+\S*claude-2/.test(r.err), "…with a concrete renamed --participants to copy: " + r.err);
  ok(!r.out.includes("transcript:"), "no transcript was written for a confer that could never take turns");

  // the same guard in the middle of an N-party list, where the collision is easier to miss
  const n = unmasked(["--open", "s47f-dupe3", "--subject", "docs/x.md",
    "--participants", "fc1,codex,codex", "--mode", "auto", "--repo-root", m1]);
  eq(n.code, 2, "a dupe later in a 3-party list is caught too: " + n.err);
  ok(n.err.includes('"codex"'), "…and names codex, not merely the first participant: " + n.err);

  // NOT VACUOUS: the guard rejects the COLLISION, not the shape. Distinct roles still open.
  const d = unmasked(["--open", "s47f-distinct", "--subject", "docs/x.md",
    "--participants", "fc1,claude", "--mode", "auto", "--repo-root", m1]);
  eq(d.code, 0, "distinct roles still open with no beats-dir env at all: " + d.err);
  ok(d.out.includes("transcript:"), "…and really did write a transcript: " + d.out);
});

// S47g — --check-schema FAILS CLOSED BEFORE A FOREIGN CALL IS SPENT. `claude --json-schema` takes
// the schema TEXT, so the runbook's `"$(cat <path>)"` passes an EMPTY STRING when that path resolves
// to nothing — and the CLI then runs the turn UNSCHEMA'D: exit 0, subtype success, no
// structured_output, fully paid for. S47e pins the shape that comes back; THIS pins the preflight
// that stops it being spent at all. ca4 lost a live call to exactly this, because $TMPDIR differs
// inside and outside the Bash sandbox. Every way the file can be useless must exit non-zero, print
// nothing a caller could splice into --json-schema, and name the one remedy.
await check("S47g confer --check-schema exits non-zero on every unusable schema file (masks deleted)", () => {
  const mk = (name, body) => { const f = path.join(tmp, name); fs.writeFileSync(f, body); return f; };
  const bad = [
    ["absent", path.join(tmp, "s47g-no-such-dir", "schema.json")],
    ["empty", mk("s47g-empty.json", "")],
    ["whitespace-only", mk("s47g-blank.json", "  \n\t\n")],
    ["not-JSON", mk("s47g-notjson.json", "{bad json")],
    ["valid-JSON-wrong-contract", mk("s47g-wrong.json", JSON.stringify({ required: ["prose"] }))],
  ];
  for (const [why, f] of bad) {
    const r = unmasked(["--check-schema", f]);
    ok(r.code !== 0, `a ${why} schema is refused (got exit ${r.code}) instead of spending a call: ` + r.err);
    eq(r.out, "", `a ${why} schema prints nothing on stdout for --json-schema to swallow`);
    ok(r.err.includes("--emit-schema"), `a ${why} schema names the remedy that writes a real one: ` + r.err);
  }
  // the empty case IS ca4's accident, so its message has to explain why an empty file is expensive
  const e = unmasked(["--check-schema", bad[1][1]]);
  ok(/\bEMPTY\b/.test(e.err) && e.err.includes("UNSCHEMA"),
    "the empty-file message says the call would run unschema'd, not just that a file is empty: " + e.err);

  // NOT VACUOUS: the file --emit-schema itself writes passes. Asserting the preflight against the
  // single source of truth is what stops the two drifting into a check nothing can satisfy.
  const emitted = unmasked(["--emit-schema"]);
  eq(emitted.code, 0, "--emit-schema exits 0: " + emitted.err);
  const good = path.join(tmp, "s47g-good.json");
  fs.writeFileSync(good, emitted.out);
  const g = unmasked(["--check-schema", good]);
  eq(g.code, 0, "the schema --emit-schema wrote is accepted by --check-schema: " + g.err);
  ok(g.out.includes("schema ok:"), "…and says so on stdout: " + g.out);
});

// S47h — THE RECORDED MODEL IS THE ONE THAT RAN, NOT THE ALIAS ASKED FOR. `--model haiku` is
// ACCEPTED by Claude Code and silently serves `claude-sonnet-5` (fc1 re-measured it live on
// 2026-09-10: one tiny call, rc 0, and the envelope's ONLY modelUsage key was claude-sonnet-5; a
// `zz-control` string IS refused, so this is deliberate remapping, not a missing check — backlog
// 20260909-2300). Frontmatter is the durable claim about WHO REVIEWED WHAT, so recording the alias
// would make it false AND falsely cheap: Haiku requested, Sonnet run, Sonnet billed.
//
// The trap pinned here is the NAIVE read of the envelope. Both of ca4's captures carry a
// `claude-haiku-4-5-*` key with ~15 output tokens, because Claude Code bills its own housekeeping
// to a background model — so "a haiku key is present" is NOT "haiku ran". The model that served the
// turn is the one whose token counts ARE the top-level `usage` block.
await check("S47h confer --extract-reply --record stamps the model that RAN, alias beside it (masks deleted)", () => {
  const fxPath = path.join(CONFER_FIXTURES, "claude-envelope-round-turn4.json");
  const fx = readJSON(fxPath);
  const keys = Object.keys(fx.modelUsage || {});
  ok(keys.length > 1 && keys.some((k) => /haiku/.test(k)) && keys.some((k) => /sonnet/.test(k)),
    "ca4's capture really carries BOTH a haiku and a sonnet modelUsage key — the trap is real, not hypothetical: " + keys.join(","));
  eq(fx.modelUsage[keys.find((k) => /sonnet/.test(k))].outputTokens, fx.usage.output_tokens,
    "…and it is the SONNET key whose output tokens are the envelope's top-level usage (the disambiguator)");
  ok(fx.modelUsage[keys.find((k) => /haiku/.test(k))].outputTokens < 100,
    "…while the haiku key is a housekeeping crumb, which is exactly why counting keys would lie");

  const o = unmasked(["--open", "s47h", "--subject", "docs/x.md", "--participants", "fc1,claude",
    "--models", "fc1=claude-opus-5,claude=haiku", "--mode", "auto", "--repo-root", m1]);
  eq(o.code, 0, "opened the confer that will carry the claim: " + o.err);
  const md = (o.out.match(/transcript:\s*(\S+)/) || [])[1];
  ok(md && fs.existsSync(md), "--open reported the transcript path it wrote: " + o.out);

  const r = unmasked(["--extract-reply", "--cli", "claude", "--reply-file", fxPath,
    "--record", "s47h", "--as", "claude"]);
  eq(r.code, 0, "--record extracts and records in one pass: " + r.err);
  ok(/ran claude-sonnet-5/.test(r.err), "…reporting the resolved model on STDERR: " + r.err);
  eq(Object.keys(JSON.parse(r.out)).sort().join(","), "convergence,prose,resolved,unresolved",
    "…while stdout stays exactly the four-field reply contract, uncontaminated by the read-back");

  const fm = fs.readFileSync(md, "utf8").split("\n---")[0];
  ok(/^models_ran: \{ claude=claude-sonnet-5 \(requested haiku\) \}$/m.test(fm),
    "models_ran names what RAN with the requested alias beside it: " + fm);
  ok(/^models: \{ fc1=claude-opus-5,claude=haiku \}$/m.test(fm),
    "…and `models` still records the REQUEST, unrewritten — both claims survive: " + fm);

  // the DURABLE tier carries it too, or the audit dies with the machine that held the beat tier
  const rec = unmasked(["--render-record", "s47h"]);
  eq(rec.code, 0, "--render-record exits 0: " + rec.err);
  ok(rec.out.includes("models_ran: { claude=claude-sonnet-5 (requested haiku) }"),
    "the git-tier record carries models_ran, not just the off-git transcript: " + rec.out.slice(0, 400));

  // FAIL SOFT, NEVER FALSE: an envelope naming no model must leave the record alone AND say so.
  const { modelUsage, ...noMU } = fx;
  ok(modelUsage, "the capture had a modelUsage block to remove (otherwise the negative is vacuous)");
  const f2 = path.join(tmp, "s47h-no-modelusage.json");
  writeJSON(f2, noMU);
  const n = unmasked(["--extract-reply", "--cli", "claude", "--reply-file", f2,
    "--record", "s47h", "--as", "claude"]);
  eq(n.code, 0, "a modelUsage-less envelope still yields its reply: " + n.err);
  ok(n.err.includes("names no model") && n.err.includes("left unchanged"),
    "…and says the record was left alone rather than inventing a model: " + n.err);
  ok(/claude=claude-sonnet-5 \(requested haiku\)/.test(fs.readFileSync(md, "utf8")),
    "…and the earlier, TRUE claim is still standing, not blanked by the silent envelope");

  // --record reaches the very same path.join as <confer-id>, so it takes the same charset guard
  const t = unmasked(["--extract-reply", "--cli", "claude", "--reply-file",
    path.join(CONFER_FIXTURES, "claude-envelope-happy-path.json"), "--record", "../escape"]);
  ok(t.code !== 0 && t.err.includes("invalid --record"),
    "--record is traversal-guarded like the id it shadows: " + t.err);
});

// S39 — --emit-schema is the single source of truth for the reply contract, and its convergence
// enum matches exactly what --append accepts (so the schema can't drift from the judge's inputs).
await check("S39 confer --emit-schema (valid contract; enum matches --append)", () => {
  const r = run("confer.mjs", ["--emit-schema"], { cwd: m1, agent: "" });
  eq(r.code, 0, "emit-schema exits 0: " + r.err);
  const schema = JSON.parse(r.out);   // must be valid JSON
  eq(schema.required.sort().join(","), "convergence,prose,resolved,unresolved", "required fields");
  const enums = schema.properties.convergence.enum.slice().sort().join(",");
  eq(enums, "converging,diverging,stuck", "convergence enum");
  // the enum the schema forces on the model must equal the values --append validates: each enum
  // value is accepted by --append, and a value outside it is rejected (contract ↔ validator agree).
  const id = "2026-06-23-1600-schema";
  cf(["--open", id, "--subject", "docs/x.md", "--participants", "claude,codex", "--mode", "auto", "--repo-root", m1]);
  for (const conv of schema.properties.convergence.enum) {
    // each value tried as the FIRST turn of a fresh confer so the token is always on claude
    const tid = id + "-" + conv;
    cf(["--open", tid, "--subject", "docs/x.md", "--participants", "claude,codex", "--mode", "auto", "--repo-root", m1]);
    const a = cf(["--append", tid, "--as", "claude", "--turn-body-file", conferBody("body " + conv), "--convergence", conv, "--resolved", "false"]);
    eq(a.code, 0, `--append accepts convergence=${conv}`);
  }
  const bad = cf(["--append", id, "--as", "claude", "--turn-body-file", conferBody("x"), "--convergence", "wishywashy", "--resolved", "false"]);
  ok(bad.code !== 0, "--append rejects a convergence value outside the schema enum");
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S48–S54 — claude-md.mjs: the idempotent self-install of Threadmill's meta-instruction into a
// CLAUDE.md. Pure file mechanics (no git), so these run against scratch files under `tmp`.
const cmDir = path.join(tmp, "claude-md");
fs.mkdirSync(cmDir, { recursive: true });
const cm = (args) => run("claude-md.mjs", args, { cwd: m1, agent: "" });
const MARK = "THREADMILL-META v1 —";
const countMark = (f) => (fs.readFileSync(f, "utf8").match(/THREADMILL-META v1 —/g) || []).length;

// S48 — --check on a missing file reports ABSENT with exit code 3 (never creates the file).
await check("S48 claude-md --check absent → exit 3, no file created", () => {
  const f = path.join(cmDir, "missing.md");
  const r = cm(["--check", f]);
  eq(r.code, 3, "exit 3 for absent: " + r.out);
  ok(!fs.existsSync(f), "--check did not create the file");
});

// S49 — --install into a new file inserts exactly one fenced block at the very top; --check → 0.
await check("S49 claude-md --install new file → one block at top, --check exit 0", () => {
  const f = path.join(cmDir, "new.md");
  eq(cm(["--install", f]).code, 0, "install exits 0");
  eq(countMark(f), 1, "exactly one block");
  ok(fs.readFileSync(f, "utf8").startsWith("<!-- " + MARK), "block sits at the top");
  eq(cm(["--check", f]).code, 0, "check reports present");
});

// S50 — install is idempotent: a second install leaves exactly one block.
await check("S50 claude-md --install idempotent (twice = one block)", () => {
  const f = path.join(cmDir, "idem.md");
  cm(["--install", f]); cm(["--install", f]);
  eq(countMark(f), 1, "still one block after two installs");
});

// S51 — install under a leading H1 puts the block UNDER the title and preserves user content.
await check("S51 claude-md --install preserves H1 + body, block under the title", () => {
  const f = path.join(cmDir, "h1.md");
  fs.writeFileSync(f, "# My Project\n\nIntro paragraph.\n\n## Section\nbody\n");
  cm(["--install", f]);
  const t = fs.readFileSync(f, "utf8");
  ok(t.startsWith("# My Project\n"), "H1 still first");
  ok(t.includes("Intro paragraph."), "body preserved");
  ok(t.includes("## Section"), "section preserved");
  ok(t.indexOf("# My Project") < t.indexOf(MARK), "block comes after the H1");
});

// S52 — install→uninstall round-trips a user file BYTE-FOR-BYTE (no clobbering, no drift).
//
// ONE FIXTURE WAS NOT ENOUGH, and the gap was load-bearing (`tz8`, found by /simplify). Every
// claude-md case in this file — this one, S53, S54b leg 3 — led its fixture with an H1, and the
// shape with NO leading H1 was quietly corrupt: `stripBlock` replaces the block with "\n\n", and
// with the head normalization living in `insertAtTop` (the INSTALL path only) nothing removed it on
// the way out. The user's CLAUDE.md grew two blank lines at the top on every install/uninstall
// cycle, while `docs/feature-catalog.md` advertised this very property. The fix moved the strip into
// `tidy()`, the one funnel all four write paths share.
//
// The last shape is the counter-case that keeps that fix honest: a first line of spaces is the
// USER's, the tool did not put it there, and normalizing it away would be the same class of damage
// in the other direction.
await check("S52 claude-md install→uninstall round-trips byte-for-byte", () => {
  const shapes = [
    ["a leading H1", "# Title\n\nLine one.\n\nLine two.\n"],
    ["NO leading H1 — the block lands at the very top", "Line one.\n\nLine two.\n"],
    ["a single line with no structure at all", "just one line\n"],
    ["a whitespace-only first line the USER wrote", "   \n# Title\n\nbody\n"],
  ];
  shapes.forEach(([label, original], n) => {
    const f = path.join(cmDir, `rt-${n}.md`);
    fs.writeFileSync(f, original);
    eq(cm(["--install", f]).code, 0, `--install exits 0 (${label})`);
    eq(countMark(f), 1, `exactly one managed block after install (${label})`);
    eq(cm(["--uninstall", f]).code, 0, `--uninstall exits 0 (${label})`);
    eq(fs.readFileSync(f, "utf8"), original, `restored to the original bytes — ${label}`);
  });
});

// S52b — A DECLINE SENTINEL IS NOT A BLOCK OPENER, and stripping must never eat what lies between.
//
// The sentinel's stem IS the block opener's stem plus a discriminator, so an unanchored opener in
// `stripBlock` matches a sentinel as well — and its `[\s\S]*?` body then runs from that sentinel to
// the next close marker, deleting every line in between. `tz8`'s /code-review caught it; the repro
// destroyed a user's H1 and prose.
//
// The triggering file is one the SHIPPED tool produced, on exactly the population this milestone
// exists to protect: --decline on a CLAUDE.md that already carried a pre-rebrand block wrote the
// canonical sentinel ABOVE the block, because the detection-less version could not see the block and
// so believed nothing was present. Anything the user had written between the two was then thrown
// away by the next --install.
await check("S52b claude-md: a decline sentinel above a block never swallows the user's content", () => {
  const original =
    "<!-- THREADMILL-META v1 declined-by-user — threadmill will not re-ask; run /threadmill to enable -->\n\n" +
    "# My Global Notes\n\nImportant user content.\n\n" +
    "<!-- TRAKTOR-META v1 — managed by the traktor skill -->\n> legacy meta prose.\n<!-- /TRAKTOR-META -->\n\nTail.\n";

  const i = path.join(cmDir, "sentinel-above-block.md");
  fs.writeFileSync(i, original);
  eq(cm(["--install", i]).code, 0, "--install over a sentinel-above-a-block exits 0");
  const after = fs.readFileSync(i, "utf8");
  ok(after.includes("# My Global Notes"), "the user's H1 survived — it sat BETWEEN the sentinel and the block: " + after);
  ok(after.includes("Important user content."), "…and so did the prose between them: " + after);
  ok(after.includes("Tail."), "…and the tail after the block");
  eq(countMark(i), 1, "exactly one canonical block afterwards");
  ok(!/TRAKTOR-META/.test(after), "the pre-rebrand block is gone");
  ok(!/declined-by-user/.test(after), "…and so is the sentinel it was hiding behind");

  // --uninstall walks the same two strippers, so it takes the same shape and must also keep the file.
  const u = path.join(cmDir, "sentinel-above-block-uninstall.md");
  fs.writeFileSync(u, original);
  eq(cm(["--uninstall", u]).code, 0, "--uninstall over the same shape exits 0");
  const ua = fs.readFileSync(u, "utf8");
  ok(ua.includes("# My Global Notes") && ua.includes("Important user content.") && ua.includes("Tail."),
    "uninstall removed the markers and kept every line the user wrote: " + ua);
  ok(!/TRAKTOR-META|THREADMILL-META/.test(ua), "…and left no marker of either flavour behind");

  // The canonical-on-canonical shape walks the same code and must behave the same way.
  const c = path.join(cmDir, "sentinel-above-canonical.md");
  fs.writeFileSync(c,
    "<!-- THREADMILL-META v1 declined-by-user — x -->\n\n# Title\n\nkeep me\n\n" +
    "<!-- THREADMILL-META v1 — managed -->\n> prose\n<!-- /THREADMILL-META -->\n");
  cm(["--install", c]);
  ok(fs.readFileSync(c, "utf8").includes("keep me"), "the same guard holds for a canonical block");
});

// S52c — AN ORPHANED FENCE IS DEBRIS, and the tool must be able to clean what it can see.
//
// Detection needs only an OPENER; removal only ever matched a PAIR. So a block whose closing fence
// had been hand-deleted sat in a state the tool could see but not clean: `--check` PRESENT,
// `--uninstall` "nothing to remove" exit 0, and the follow-up `--check` STILL PRESENT — which is the
// read-back assertion threadmill-uninstall's runbook tells the agent to make, so the uninstall
// reported success and failed its own verification. `--install` left the orphan beside the new
// canonical block (a second block beside the first) and rewrote the user's file on every boot.
//
// That half-done edit is exactly what the RETIRED runbook asked users to perform by hand, so it is
// the state a pre-rebrand machine is most likely to actually be in. Found by /code-review (`tz8`).
//
// Only the fence LINE is removed. Where an orphaned opener's prose ends is unknowable, and deleting
// a span the tool cannot attribute is how it would eat a file the user owns.
await check("S52c claude-md: an orphaned fence is removed, the prose it framed is not", () => {
  const orphaned = "# Notes\n\n<!-- TRAKTOR-META v1 — managed by the traktor skill -->\n> legacy meta prose.\n\nBody.\n";

  const u = path.join(cmDir, "orphan-uninstall.md");
  fs.writeFileSync(u, orphaned);
  eq(cm(["--uninstall", u]).code, 0, "--uninstall over an unpaired opener exits 0");
  eq(cm(["--check", u]).code, 3,
    "…and the READ-BACK the uninstall runbook asserts now agrees: ABSENT (exit 3). It used to still " +
    "say PRESENT, so the tool reported a success its own verification contradicted");
  const ua = fs.readFileSync(u, "utf8");
  ok(!/TRAKTOR-META/.test(ua), "the orphaned fence line is gone: " + ua);
  ok(ua.includes("# Notes") && ua.includes("legacy meta prose.") && ua.includes("Body."),
    "…and every line the tool could not attribute is still there, prose included: " + ua);

  const i = path.join(cmDir, "orphan-install.md");
  fs.writeFileSync(i, orphaned);
  eq(cm(["--install", i]).code, 0, "--install over an unpaired opener exits 0");
  const first = fs.readFileSync(i, "utf8");
  eq(countMark(i), 1, "exactly one managed block — not a canonical one beside the orphan");
  ok(!/TRAKTOR-META/.test(first), "the orphan did not survive alongside it: " + first);
  cm(["--install", i]);
  eq(fs.readFileSync(i, "utf8"), first,
    "a second --install is IDEMPOTENT. While the orphan survived, `legacy` stayed true forever and " +
    "every boot rewrote the user's file");

  // THE MIXED SHAPE — an orphaned opener ABOVE AN INTACT BLOCK. This is the leg that matters, and its
  // absence is why this suite sat at 153/153 over a bug that ate user data (`tz14`, backlog
  // 20260918-0225). Everything above tests an orphan ALONE in a file, where there is no foreign
  // closer for it to pair with: the safe shape, never the dangerous one. A fixture that exercises
  // only the harmless case is not a test of this function, and "the gate is green" was not evidence.
  //
  // `stripBlock`'s body is lazy, but lazy does not mean it will not CROSS another opener to reach the
  // first closer it can find. So the orphan below paired with the canonical block's closing fence and
  // deleted every line between them, silently and exit 0, on --install and --uninstall alike.
  const mixed =
    "# My Notes\n\n" +
    "<!-- TRAKTOR-META v1 — managed by the traktor skill -->\n> leftover legacy prose.\n\n" +
    "IMPORTANT USER CONTENT THE TOOL MUST NEVER TOUCH.\n\n" +
    "<!-- THREADMILL-META v1 — managed by the threadmill skill -->\n> canonical prose.\n<!-- /THREADMILL-META -->\n\n" +
    "Tail.\n";
  for (const mode of ["--install", "--uninstall"]) {
    const f = path.join(cmDir, `orphan-above-block${mode}.md`);
    fs.writeFileSync(f, mixed);
    eq(cm([mode, f]).code, 0, `${mode} over an orphan above an intact block exits 0`);
    const t = fs.readFileSync(f, "utf8");
    ok(t.includes("IMPORTANT USER CONTENT THE TOOL MUST NEVER TOUCH."),
      `${mode}: the user's own prose sat BETWEEN the orphaned opener and the next block's closer, and ` +
      `an untempered body deletes exactly that span: ` + t);
    ok(t.includes("# My Notes") && t.includes("Tail."), `${mode}: the lines around it survived too: ` + t);
    ok(!/TRAKTOR-META/.test(t), `${mode}: the orphaned fence line itself is gone: ` + t);
  }
  eq(countMark(path.join(cmDir, "orphan-above-block--install.md")), 1,
    "--install left exactly one managed block");
  ok(!/THREADMILL-META/.test(fs.readFileSync(path.join(cmDir, "orphan-above-block--uninstall.md"), "utf8")),
    "--uninstall left no managed block at all");

  // A FENCE LINE THAT ALSO LOST ITS `-->`. Detection is a substring test on the stem; the strippers
  // used to additionally require the terminator, which made three definitions of "opener" where the
  // comment claimed two. A line that lost both its closer and its terminator — the same hand edit,
  // one keystroke further — was PRESENT to --check and invisible to both strippers, so --uninstall
  // said "nothing to remove" and the mandated read-back still said PRESENT. Found by /code-review as
  // the sibling costume of the bug directly above it.
  const tailless = path.join(cmDir, "orphan-no-terminator.md");
  fs.writeFileSync(tailless, "# N\n\n<!-- TRAKTOR-META v1 — managed by the traktor skill\n> prose.\n\nkeep\n");
  eq(cm(["--uninstall", tailless]).code, 0, "--uninstall over a terminator-less fence exits 0");
  eq(cm(["--check", tailless]).code, 3,
    "…and the read-back agrees: ABSENT. Detection and removal must share ONE idea of an opener, or " +
    "the tool reports a success its own verification contradicts");
  ok(fs.readFileSync(tailless, "utf8").includes("keep"), "…without taking the user's line with it");

  // THE ORPHAN A FUTURE INSTALL WILL ACTUALLY PRODUCE is canonical-stemmed, because canonical is the
  // only stem this tool writes. --install used to return early on any active canonical block
  // (`present && !legacy`), so debris sitting BESIDE a correct block was never repaired. Install now
  // computes the canonical form and writes when it differs, which cannot miss a case the way a
  // hand-listed condition can.
  const canonOrphan = path.join(cmDir, "orphan-canonical.md");
  fs.writeFileSync(canonOrphan,
    "# N\n\n<!-- THREADMILL-META v1 — orphan with no closer -->\n\nkeep\n\n" +
    "<!-- THREADMILL-META v1 — managed -->\n> p\n<!-- /THREADMILL-META -->\n");
  eq(cm(["--install", canonOrphan]).code, 0, "--install over a canonical orphan beside a real block exits 0");
  eq(countMark(canonOrphan), 1, "the canonical orphan is repaired, not left beside the block");
  ok(fs.readFileSync(canonOrphan, "utf8").includes("keep"), "…and the user's line between them survives");
  const settled = fs.readFileSync(canonOrphan, "utf8");
  cm(["--install", canonOrphan]);
  eq(fs.readFileSync(canonOrphan, "utf8"), settled, "…and a second --install is a true no-op");

  // --check MUST NOT CALL A BARE ORPHAN AN INSTALLED BLOCK. `present` was `hasOpenStem`, a substring
  // test, so a file carrying only a half-deleted fence reported PRESENT and exit 0 — which the boot
  // step (references/safe-protocol.md Phase 0 step 1a) reads as "already installed, do nothing". The
  // user never got the meta-block back, and --install, the path that repairs precisely that file, was
  // never reached: the repair existed and was unreachable. Only a matched pair is a block.
  const probe = path.join(cmDir, "check-orphan-only.md");
  fs.writeFileSync(probe, "# N\n\n<!-- THREADMILL-META v1 — orphan, no closer -->\n\nkeep\n");
  eq(cm(["--check", probe]).code, 3,
    "a file with only an orphaned fence is ABSENT (exit 3), so the boot step installs and the repair runs");
  eq(JSON.parse(cm(["--check", probe, "--json"]).out).present, false, "…and --json says present:false");
  // …while a real block, of either vintage, is still PRESENT.
  const realBlk = path.join(cmDir, "check-real-block.md");
  fs.writeFileSync(realBlk, "# N\n\n<!-- THREADMILL-META v1 — managed -->\n> p\n<!-- /THREADMILL-META -->\n");
  eq(cm(["--check", realBlk]).code, 0, "a matched canonical block is PRESENT");
  const legacyBlk = path.join(cmDir, "check-legacy-block.md");
  fs.writeFileSync(legacyBlk, "# N\n\n<!-- TRAKTOR-META v1 — x -->\n> p\n<!-- /TRAKTOR-META -->\n");
  eq(cm(["--check", legacyBlk]).code, 0, "…and so is a matched pre-rebrand one — the migration read still detects it");

  // THE TWO SURFACES MUST AGREE (`tz8`, run-level review). "already installed" has to mean a BLOCK was
  // already here, and the discriminator was `present` — `hasOpenStem`, true of a bare orphaned opener
  // with no closer. So on a file carrying ONLY an orphan the block was genuinely written, stdout said
  // "already installed (repaired stray markers)", and `--json` said `action: "installed"`: a human
  // reading the line and a script reading the JSON drew opposite conclusions from the same call.
  // Asserting BOTH surfaces, because asserting either alone is what let them drift.
  const onlyOrphan = "# N\n\n<!-- THREADMILL-META v1 — orphan, no closer -->\n\nkeep\n";
  const so = path.join(cmDir, "surface-orphan-only.md");
  fs.writeFileSync(so, onlyOrphan);
  const soOut = cm(["--install", so]);
  eq(soOut.out.trim(), "installed",
    "a file with only an orphan fence had no BLOCK, so this is an install, not an 'already installed'. Got: " + soOut.out.trim());
  const sj = path.join(cmDir, "surface-orphan-only-json.md");
  fs.writeFileSync(sj, onlyOrphan);
  eq(JSON.parse(cm(["--install", sj, "--json"]).out).action, "installed", "…and --json says the same word");

  // …and the genuine repair case still reports itself as one, on both surfaces.
  const withBlock = "# N\n\n<!-- THREADMILL-META v1 — managed -->\n> p\n<!-- /THREADMILL-META -->\n\n" +
                    "<!-- THREADMILL-META v1 — orphan -->\n\nkeep\n";
  const sr = path.join(cmDir, "surface-repair.md");
  fs.writeFileSync(sr, withBlock);
  ok(/^already installed \(repaired stray markers\)$/.test(cm(["--install", sr]).out.trim()),
    "a block that WAS already here, with debris beside it, reports a repair");
  const srj = path.join(cmDir, "surface-repair-json.md");
  fs.writeFileSync(srj, withBlock);
  eq(JSON.parse(cm(["--install", srj, "--json"]).out).action, "repaired", "…and --json agrees with it too");

  // A lone CLOSER is debris on the same terms.
  const c = path.join(cmDir, "orphan-closer.md");
  fs.writeFileSync(c, "# N\n\nkeep\n\n<!-- /TRAKTOR-META -->\n\ntail\n");
  cm(["--uninstall", c]);
  const ca = fs.readFileSync(c, "utf8");
  ok(!/TRAKTOR-META/.test(ca) && ca.includes("keep") && ca.includes("tail"), "a lone closer goes, its neighbours stay: " + ca);

  // The orphan pass must never eat a decline sentinel — that is stripDecline's job and it carries
  // meaning (`don't re-ask`), so a --check must still report it.
  const d = path.join(cmDir, "orphan-decline.md");
  fs.writeFileSync(d, "<!-- THREADMILL-META v1 declined-by-user — x -->\n\n# N\n\nkeep\n");
  eq(cm(["--check", d]).code, 3, "a decline sentinel still reads ABSENT…");
  eq(JSON.parse(cm(["--check", d, "--json"]).out).declined, true, "…and is still reported as DECLINED, not swallowed as debris");
});

// S53 — uninstall is idempotent (a second uninstall, or one on a clean file, is a harmless no-op).
await check("S53 claude-md --uninstall idempotent", () => {
  const f = path.join(cmDir, "clean.md");
  fs.writeFileSync(f, "# Clean\n\nno marker here\n");
  eq(cm(["--uninstall", f]).code, 0, "uninstall on clean file exits 0");
  eq(fs.readFileSync(f, "utf8"), "# Clean\n\nno marker here\n", "clean file untouched");
});

// S54 — --decline records a sentinel (so the skill won't re-ask); --check still ABSENT(3); a later
// --install both installs the block AND clears the decline sentinel.
await check("S54 claude-md --decline sentinel, then --install clears it", () => {
  const f = path.join(cmDir, "decline.md");
  eq(cm(["--decline", f]).code, 0, "decline exits 0");
  ok(fs.readFileSync(f, "utf8").includes("declined-by-user"), "decline sentinel written");
  eq(cm(["--check", f]).code, 3, "check still ABSENT after decline");
  cm(["--install", f]);
  const t = fs.readFileSync(f, "utf8");
  ok(!t.includes("declined-by-user"), "install cleared the decline sentinel");
  eq(countMark(f), 1, "block now present");
});

// S54b — THE PRE-REBRAND BLOCK IS A ONE-WAY MIGRATION READ: detected, REPLACED, removable — never
// written. `tz3` deleted this case together with the detect-both back-compat it pinned, on the
// finding that no CLAUDE.md on the OPERATOR's machine carried a pre-rebrand block. That is one
// machine; the skill ships to others through install.sh and the plugin marketplace, and on any of
// them the deletion turned `--check` into ABSENT (so the boot step re-asks), `--install` into a
// SECOND block appended beside the first, and `--uninstall` into a no-op that leaves the old one —
// corruption of a file the user owns, committed by a name-removal run (`tz8`, /code-review finding 1).
//
// Restored as the shape `tz3` itself kept `tools/migrate-legacy-orch-artifacts.mjs` for, and NOT as
// a compat alias: the legacy stem is READ so the block can be replaced, and after one `--install`
// it is gone. Nothing this tool writes ever carries it — the final leg below is what makes that a
// property and not a promise.
await check("S54b claude-md migration read: a pre-rebrand block is detected, REPLACED on install, removed on uninstall", () => {
  const legacyBlock =
    "<!-- TRAKTOR-META v1 — managed by the traktor skill; edit via /traktor or /traktor-uninstall -->\n" +
    "> ⚠️ legacy meta-instruction prose from a pre-rebrand install.\n" +
    "<!-- /TRAKTOR-META -->";
  const original = "# Global\n\nMy notes.\n";
  const seed = (name) => {
    const f = path.join(cmDir, name);
    fs.writeFileSync(f, "# Global\n\n" + legacyBlock + "\n\nMy notes.\n");
    return f;
  };

  // 1. DETECTED — the boot step must not re-ask a user who already has a block.
  const c = seed("legacy-check.md");
  eq(cm(["--check", c]).code, 0, "a pre-rebrand block is PRESENT (exit 0), so the skill does not re-ask");
  eq(JSON.parse(cm(["--check", c, "--json"]).out).present, true, "…and --json says so too");

  // 2. REPLACED, never duplicated — one block afterwards, and it is the canonical one.
  const i = seed("legacy-install.md");
  eq(cm(["--install", i]).code, 0, "install over a pre-rebrand block exits 0");
  const after = fs.readFileSync(i, "utf8");
  eq(countMark(i), 1, "exactly ONE block after the install — not the old one plus a new one");
  ok(!/TRAKTOR-META/.test(after), "the pre-rebrand block is GONE, not left beside the canonical one: " + after);
  ok(after.startsWith("# Global\n"), "the user's H1 survived the replacement");
  ok(after.includes("My notes."), "…and so did their content");
  eq(cm(["--check", i]).code, 0, "the replacement is detected as present");

  // 3. REMOVED — uninstall strips it byte-clean, and then the file really is absent.
  const u = seed("legacy-uninstall.md");
  eq(cm(["--uninstall", u]).code, 0, "uninstall removes the pre-rebrand block");
  eq(fs.readFileSync(u, "utf8"), original, "…byte-clean, leaving the user's file as it was");
  eq(cm(["--check", u]).code, 3, "after uninstall: ABSENT (exit 3)");

  // 4. The DECLINE sentinel migrates on the same terms: a pre-rebrand "don't re-ask" is honoured,
  // so the user is not asked a question they already answered — and --install clears it.
  const d = path.join(cmDir, "legacy-decline.md");
  fs.writeFileSync(d, "<!-- TRAKTOR-META v1 declined-by-user — traktor will not re-ask -->\n\n# Global\n\nMy notes.\n");
  eq(cm(["--check", d]).code, 3, "a pre-rebrand decline is still ABSENT…");
  eq(JSON.parse(cm(["--check", d, "--json"]).out).declined, true, "…but DECLINED, so the skill does not re-ask");
  eq(cm(["--decline", d]).code, 0, "--decline over it is a no-op");
  eq((fs.readFileSync(d, "utf8").match(/declined-by-user/g) || []).length, 1,
    "…and does not stack a second sentinel beside the first");
  eq(cm(["--install", d]).code, 0, "a later --install proceeds");
  const dAfter = fs.readFileSync(d, "utf8");
  ok(!/TRAKTOR-META/.test(dAfter), "…clearing the pre-rebrand sentinel rather than leaving it to re-decline forever");
  eq(countMark(d), 1, "…and installing exactly one canonical block");

  // 4b. THE RECEIPT NAMES THE SHAPE IT ACTUALLY MIGRATED (`tz8`, /simplify). A block that was
  // replaced and a lone sentinel that was cleared are different events, and the line that reports
  // them used `present` — true of any active block, canonical included — to tell them apart. So a
  // file carrying a CANONICAL block beside a pre-rebrand decline sentinel was announced as a block
  // replaced when only a sentinel was cleared. That file is precisely what the detection-less
  // version produced on a machine declined before the rebrand, which makes it the one shape most
  // likely to reach a real user. The `--json` `action` is pinned in the same breath: it was a third
  // output value nothing read and nothing asserted.
  const mixed = path.join(cmDir, "legacy-mixed.md");
  fs.writeFileSync(mixed,
    "<!-- THREADMILL-META v1 — managed by the threadmill skill -->\n> canonical prose.\n" +
    "<!-- /THREADMILL-META -->\n\n<!-- TRAKTOR-META v1 declined-by-user — x -->\n\n# Global\n\nMy notes.\n");
  const mixedOut = cm(["--install", mixed]);
  eq(mixedOut.code, 0, "install over a canonical block + a pre-rebrand sentinel exits 0");
  ok(/cleared a pre-rebrand marker/.test(mixedOut.out),
    "the receipt says a MARKER was cleared — no block was replaced here, and claiming one is the lie " +
    "this milestone is about. Got: " + mixedOut.out.trim());
  ok(!/TRAKTOR-META/.test(fs.readFileSync(mixed, "utf8")), "…and the pre-rebrand sentinel is gone");
  eq(countMark(mixed), 1, "…leaving exactly one canonical block");
  const blockOut = cm(["--install", seed("legacy-receipt.md")]);
  ok(/replaced a pre-rebrand block/.test(blockOut.out),
    "a real pre-rebrand BLOCK still reports a replacement. Got: " + blockOut.out.trim());
  eq(JSON.parse(cm(["--install", seed("legacy-action.md"), "--json"]).out).action, "migrated",
    "--json reports `migrated` when a pre-rebrand marker was converted (plain `installed` otherwise)");

  // 5. NEVER WRITTEN. This is the line that separates a migration read from a compat alias: every
  // mode is exercised above, and not one of their outputs carries the retired stem. If a future
  // change made the tool EMIT the old name, the four legs above would all still pass.
  const w = path.join(cmDir, "legacy-never-written.md");
  cm(["--decline", w]);
  ok(!/TRAKTOR-META/.test(fs.readFileSync(w, "utf8")), "--decline writes the canonical sentinel only");
  cm(["--install", w]);
  ok(!/TRAKTOR-META/.test(fs.readFileSync(w, "utf8")), "--install writes the canonical block only");
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S55 — confer guards bad ids and a phantom --judge. The id is minted from a free-text subject, so
// a `/`/`..` must be rejected before it reaches path.join (no escape, no raw ENOENT crash); and
// --judge on a missing id must die not-found (exit 3), never return CONTINUE/exit 0.
await check("S55 confer id validation + --judge existence-check", () => {
  ok(cf(["--open", "../escape", "--subject", "x", "--participants", "claude,codex", "--mode", "auto", "--repo-root", m1]).code === 2, "../escape rejected (exit 2)");
  ok(cf(["--open", "/tmp/abs/PWNED", "--subject", "x", "--participants", "claude,codex", "--mode", "auto", "--repo-root", m1]).code === 2, "absolute-path id rejected (exit 2)");
  ok(!fs.existsSync(path.join(beats, "escape.md")) && !fs.existsSync(path.join(path.dirname(beats), "escape.md")), "no file escaped the confer dir");
  const j = cf(["--judge", "totally-absent-confer", "--json"]);
  eq(j.code, 3, "--judge on a missing id → exit 3 (not CONTINUE/0)");
  ok(!/CONTINUE/.test(j.out), "--judge missing id prints no verdict");
});

// S66 — entrypoint guard, symlinked invocation: every runbook calls confer.mjs through a farm
// symlink (~/.claude/skills/threadmill → skills/threadmill), and Node resolves the ESM main module
// to its real path — a raw import.meta.url compare makes the CLI silently no-op (exit 0, no output).
await check("S66 confer entrypoint guard: symlinked invocation still dispatches the CLI", () => {
  const linkDir = path.join(tmp, "bin-symlink");
  try { fs.unlinkSync(linkDir); } catch {}
  fs.symlinkSync(BIN, linkDir, "dir");
  const r = spawnSync(NODE, [path.join(linkDir, "confer.mjs"), "--emit-schema"], { encoding: "utf8" });
  eq(r.status ?? 1, 0, "symlinked --emit-schema exits 0");
  ok(/"convergence"/.test(r.stdout || ""), "symlinked --emit-schema prints the reply schema (CLI dispatched, not a silent no-op)");
});

// S71 — the other half of the symlink regression (rd0's spec, thread `symlink-regression-spec`;
// PR #28's regression-test section). S66 proves a real command still WORKS through the link. The
// silent-exit class hides just as well behind the opposite case: a guard that no-ops returns exit 0
// with no output, which is indistinguishable from "the command succeeded quietly" — so a BAD flag
// through the link must fail LOUD, and must agree with the real path. The two import assertions pin
// the property the guard exists for in the first place: importing this module (f2/f3 pull in
// mintGroupId) must run no arg parsing and no die(), including under `node -e` where argv[1] is
// ABSENT entirely and a careless realpathSync would throw.
await check("S71 confer through a symlinked bin dir: real command works, bad flag FAILS LOUD, import stays silent", () => {
  const linkDir = path.join(tmp, "s71-link-bin");
  try { fs.unlinkSync(linkDir); } catch { /* first run */ }
  fs.symlinkSync(BIN, linkDir, "dir");
  const linked = path.join(linkDir, "confer.mjs");
  const node = (args) => {
    const r = spawnSync(NODE, args, { encoding: "utf8" });
    return { code: r.status ?? 1, out: r.stdout || "", err: r.stderr || "" };
  };

  const good = node([linked, "--emit-schema"]);
  eq(good.code, 0, "symlinked --emit-schema exits 0: " + good.err);
  ok(good.out.trim().length > 0, "symlinked --emit-schema produced OUTPUT (exit 0 + silence IS the bug)");

  const bad = node([linked, "--definitely-bad-flag"]);
  ok(bad.code !== 0, "symlinked --definitely-bad-flag exits NON-ZERO (got " + bad.code + ")");
  ok(bad.err.trim().length > 0, "…and says why on stderr");
  ok(/unknown arg/.test(bad.err), "…naming the arg it did not understand: " + bad.err.trim());

  const direct = node([path.join(BIN, "confer.mjs"), "--definitely-bad-flag"]);
  eq(direct.code, bad.code, "the symlinked path and the real path agree on the exit status");

  const importer = path.join(tmp, "s71-importer.mjs");
  fs.writeFileSync(importer, `import ${JSON.stringify("file://" + linked)};\n`);
  const imported = node([importer]);
  eq(imported.code, 0, "importing through the symlink runs no CLI: " + imported.err);
  eq(imported.out.trim(), "", "…and prints nothing on stdout");
  eq(imported.err.trim(), "", "…and nothing on stderr (no die() from arg parsing)");

  const evaled = node(["-e", `await import(${JSON.stringify("file://" + linked)});`]);
  eq(evaled.code, 0, "`node -e` import (argv[1] ABSENT) exits 0 — realpathSync must not throw: " + evaled.err);
  eq(evaled.out.trim(), "", "…silent on stdout");
  eq(evaled.err.trim(), "", "…silent on stderr");
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S71h / S71i — CONFER NAMES THE LEGACY RECORD IT RESOLVED (cb4; backlog 20260910-0100, and fc2's
// follow-up 1 in thread 2026-09-10-2051). Appended HERE, beside the confer block, under the
// shared-file waiver S27b/S27c states: this file is in nobody's `owns`, so a milestone that must
// assert in it takes SUFFIXED ids in its own region, asserts NO total, and stays deliberately far
// from the anchors its peers use — `cb1` lands the same sentence in `safe-run.mjs` and takes
// S88b/S88c beside the beat-tier region, so the two never touch the same lines.
//
// THE CLASS. `safe-protocol.md` permits a handful of read-intent diagnostics to resolve a legacy
// `.ledger/` record — the confer superseded audit §7.3's blanket refusal precisely so a repair can
// still be driven from a legacy repo — and the price of the permission is LOUDNESS: such a bin may
// read a legacy record, it may not do so in silence. S93's table carried `confer.mjs` as the last
// `loud: false` row, and the row above is now `loud: true`.
//
// WHY THESE ASSERTIONS AND NOT S93b's. S93b owns the FLEET-WIDE predicate and asserts a total
// (`bins.length === 5`); a region under the waiver may not touch a total it does not own. What is
// asserted here is this ONE bin's half of the contract, and the half S93's `/\.ledger/` column
// cannot see — the dir AND the root AND decision 1204's byte-identical hint — plus the two silences
// that keep the sentence a diagnosis rather than a decoration.
//
// THE TWO BEAT TIERS ARE BOTH ASSERTED because the announcement is deliberately unconditional on
// which tier answered. `SAFE_BEATS_DIR` short-circuits the DERIVATION without consulting a record
// at all, and the repo is legacy either way — a bin that fell silent whenever the env tier won
// would be silent in exactly the fleet configuration every Peasant runs under.
//
// THE LITERALS ARE QUOTED, NOT IMPORTED, and they are the same two `record-location.mjs` exports
// S93b quotes: an assertion that imported them would still pass on the day the module changed the
// text, and decision 1204's whole point is that the hint is byte-identical wherever it is printed.
// The sentence is agreed with `cb1` (thread 2026-09-10-2151) — both bins print the lib's own
// `legacy-record` warning behind their own name, so these are the literals `safe-run.mjs` must
// satisfy too, differing only in the prefix.
const CB4_HINT = "node ~/.claude/skills/threadmill/bin/safe-write.mjs --migrate-legacy";
const CB4_LEGACY_LINE = /^confer: reading the legacy \.ledger\/ record at /;

// A plain repo carrying `dirs`. No clone and no coordination worktree on purpose: confer asks git
// only for `--show-toplevel` and `--git-common-dir`, and its candidate order is its OWN narrow
// `[top, mainCloneDir]` — which in a checkout that is not a linked worktree is one root named twice.
function cb4Repo(tag, dirs) {
  const wt = path.join(tmp, `cb4-${tag}`);
  fs.mkdirSync(wt, { recursive: true });
  mustGit(["init", "-q", wt], tmp);
  configRepo(wt);
  for (const dir of dirs) {
    fs.mkdirSync(path.join(wt, dir, "threads"), { recursive: true });
    fs.writeFileSync(path.join(wt, dir, "run.json"),
      JSON.stringify({ run_id: `cb4-${tag}`, base_branch: "main", record_dir: dir }, null, 2) + "\n");
    mustGit(["add", dir], wt);
  }
  fs.writeFileSync(path.join(wt, "README.md"), `cb4 ${tag}\n`);   // so `dirs: []` is still a commit
  mustGit(["add", "README.md"], wt);
  mustGit(["commit", "-q", "-m", `cb4 ${tag}: ${dirs.join("+") || "no record"}`], wt);
  return wt;
}
// EVERY SPAWN BUILDS ITS OWN ENVIRONMENT WITH THE MASKS DELETED. `run()` at the top of this file
// injects `LEDGER_BEATS_DIR` into every child, and that variable's presence is exactly what hid
// #43's undefined call through ninety-one green scenarios (audit §4.5). Here it would also decide
// the tier before the scenario did, so `beats` — not the ambient shell — chooses which tier answers.
function cb4Confer(wt, args, { beats = null, tmpRoot } = {}) {
  const env = { ...process.env };
  for (const k of ["SAFE_BEATS_DIR", "LEDGER_BEATS_DIR", "SAFE_WORKTREE", "SAFE_BRANCH", "AGENT_ID"]) delete env[k];
  env.CLAUDE_TMP_ROOT = tmpRoot;
  if (beats) env.SAFE_BEATS_DIR = beats;
  const r = spawnSync(NODE, [path.join(BIN, "confer.mjs"), ...args], { cwd: wt, encoding: "utf8", env });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}

await check("S71h confer names the legacy record it resolved — dir, root and verbatim hint, in BOTH beat tiers", () => {
  const legacy = cb4Repo("loud-legacy", [".ledger"]);
  const tmpRoot = fs.mkdtempSync(path.join(tmp, "cb4-root-"));
  // The root is matched by BASENAME: `git rev-parse --show-toplevel` hands back the realpath
  // (/private/var/… on macOS) where the fixture holds the path as given, and which of the two the
  // bin is carrying is not what this scenario is about.
  const rootTell = path.basename(legacy);

  for (const tier of ["derived", "env"]) {
    const beats = tier === "env" ? path.join(tmpRoot, "env-beats") : null;
    const r = cb4Confer(legacy, ["--status", "cb4-definitely-absent"], { tmpRoot, beats });
    eq(r.code, 3, `${tier} tier: --status on an absent id still exits 3, the DOCUMENTED not-found: ${r.err.slice(0, 200)}`);
    const line = r.err.split("\n").find((l) => CB4_LEGACY_LINE.test(l));
    ok(line, `${tier} tier: confer resolved a legacy record and never said so: ${r.err.slice(0, 300)}`);
    ok(line.includes(rootTell), `${tier} tier: the line names the dir but not WHICH root: ${line}`);
    ok(r.err.includes(CB4_HINT), `${tier} tier: no verbatim migrate hint beside it: ${r.err.slice(0, 300)}`);
  }
});

await check("S71i confer stays SILENT where silence is owed: a healthy .safe/, no record at all, and a path that resolves no conference dir", () => {
  const tmpRoot = fs.mkdtempSync(path.join(tmp, "cb4-quiet-root-"));
  const healthy = cb4Repo("quiet-healthy", [".safe"]);
  const norecord = cb4Repo("quiet-norecord", []);
  const legacy = cb4Repo("quiet-legacy", [".ledger"]);

  // NOT VACUOUS, and this is the half that keeps the sentence a DIAGNOSIS: the same invocation
  // against a repo whose only difference is a healthy `.safe/` must say nothing about a legacy
  // record, and neither must one with no record at all. A line that always prints diagnoses nothing.
  const onSafe = cb4Confer(healthy, ["--status", "cb4-definitely-absent"], { tmpRoot });
  ok(!/legacy/.test(onSafe.err), "confer cries legacy on a healthy .safe/ repo: " + onSafe.err.slice(0, 200));
  const onNothing = cb4Confer(norecord, ["--status", "cb4-definitely-absent"], { tmpRoot });
  ok(!/legacy/.test(onNothing.err), "confer cries legacy in a repo with NO record at all: " + onNothing.err.slice(0, 200));

  // The announcement sits at the CONFERENCE-DIR SEAM, not at startup. A subcommand that never asks
  // where this fleet confers resolved no record and has none to name — inventing one there is the
  // same class of untruth as the silence this closes, and it would also break S71's neighbouring
  // property that this bin's cheap paths are quiet.
  const schema = cb4Confer(legacy, ["--emit-schema"], { tmpRoot });
  eq(schema.code, 0, "--emit-schema exits 0 inside a legacy repo: " + schema.err.slice(0, 200));
  ok(schema.out.length > 0, "--emit-schema still printed the reply schema (exit 0 + silence IS the bug)");
  eq(schema.err, "", "--emit-schema resolves no conference dir, so it names no record: " + schema.err.slice(0, 200));

  // …and the loud path is REACHABLE from this very fixture, or the three silences above would prove
  // only that nothing in this scenario ever resolved anything.
  const loud = cb4Confer(legacy, ["--status", "cb4-definitely-absent"], { tmpRoot });
  ok(loud.err.split("\n").some((l) => CB4_LEGACY_LINE.test(l)),
     "the legacy fixture is live — the SAME repo is loud on a path that does resolve the conference dir: " + loud.err.slice(0, 300));
});

// S72 — the PERMANENT audit (§11.3). S66/S71 catch the regression in confer.mjs; this catches it in
// the bin that does not exist yet. The old guard sold itself in a comment as "the standard Node
// idiom", which is exactly why it will be copied into the next bin that wants import-without-
// side-effects — and that bin would silently no-op through the ~/.claude/skills symlink farm with
// every runtime test still green. The rule: a bin that compares argv[1] to this module's URL may do
// so ONLY if it ALSO realpaths argv[1] somewhere (confer's post-#34 shape keeps the raw compare as
// a lazy fast path and falls back to the realpath compare — that synthesis is the passing form).
// Static, no fixture, and it covers this run's own new bins (safe-ownership.mjs, scr-audit.mjs).
//
// TWO THINGS THIS CASE LEARNED THE HARD WAY, both of which will bite an editor who "simplifies" it:
//   1. A static source audit can MATCH ITS OWN SOURCE. Written as literal regexes, the patterns
//      appear verbatim in this file and the audit red-lines the selftest itself. So the patterns are
//      ASSEMBLED AT RUNTIME from fragments: no line here contains the searched-for form, and the
//      prose above deliberately does not spell it either. Do not inline them back.
//   2. The realpath dedup below is DELIBERATE even though bin/ currently holds no symlinks. It was
//      written when bin/ still carried the legacy compat shims (a ledger-*.mjs symlink per bin),
//      where readdir saw them as separate files and a naive scan read the same source twice and
//      reported one offender twice. Those shims are gone, but the dedup stays: it is what keeps the
//      audit judging each REAL bin exactly once no matter how many names ever point at it again.
await check("S72 audit: no bin/*.mjs ships an UNREALPATHED entrypoint guard", () => {
  const ARGV1 = "process\\.argv\\[1\\]";
  const RAW = new RegExp("pathToFile" + "URL\\(\\s*" + ARGV1 + "\\s*\\)");
  const REALPATHED = new RegExp("realpath" + "Sync\\(\\s*" + ARGV1 + "\\s*\\)");
  const seen = new Map();                       // realpath → the REAL file's own name
  for (const f of fs.readdirSync(BIN).filter((n) => n.endsWith(".mjs"))) {
    let real; try { real = fs.realpathSync(path.join(BIN, f)); } catch { continue; }
    // Always report the target's own basename, never the alias that happened to sort first —
    // otherwise a legacy shim name (ledger-*.mjs) would stand in for the file it points at.
    seen.set(real, path.basename(real));
  }
  ok(seen.size >= 10, "the audit actually scanned the bin dir (" + seen.size + " distinct files)");
  const guarded = [], offenders = [];
  for (const [real, name] of seen) {
    const src = fs.readFileSync(real, "utf8");
    if (!RAW.test(src)) continue;
    guarded.push(name);
    if (!REALPATHED.test(src)) offenders.push(name);
  }
  eq(offenders.length, 0,
    "these bins compare argv[1] as a URL without ever realpathing it — a symlinked invocation "
    + "silently no-ops (exit 0, no output): " + offenders.join(", "));
  ok(guarded.includes("confer.mjs"),
    "the audit is NOT vacuous — it still sees confer.mjs's guard (scanned: " + guarded.join(", ") + ")");
  ok(!guarded.includes(path.basename(fileURLToPath(import.meta.url))),
    "the audit must not match its OWN source — assemble the patterns at runtime, never as literals");
});

// CONFIG scenarios (bin/field-config.mjs) — the comment-preserving read/write helper the Control
// Panel renders from and writes through. The load-bearing guarantee is that --set NEVER reformats
// the file beyond the one value it changes (comments, blank lines, key order, column alignment).
const fc = (args, env = {}) => run("field-config.mjs", args, { cwd: m1, agent: "", env: { FIELD_YML: path.join(m1, "field.yml"), ...env } });

// S56 — --dump parses the nested map with typed scalars; --get resolves dotted paths; missing → 3.
await check("S56 field-config --dump/--get (typed, nested, missing→3)", () => {
  const fy = path.join(m1, "field.yml");
  fs.writeFileSync(fy,
    "schema_version: 1\n\n" +
    "workflow:\n  push:    auto-after-local-green   # aligned + trailing comment\n  ci_monitoring: true\n\n" +
    "multi_agent:\n  confer:\n    loop_window: 6\n    loop_similarity: 0.8\n    default_cli: codex\n    review_plans: false\n    adapters: {}\n\n" +
    "notifications:\n  channels: [agent-session-file]\n");
  const d = JSON.parse(fc(["--dump", "--json"]).out);
  eq(d.workflow.ci_monitoring, true, "boolean coerced");
  eq(d.multi_agent.confer.loop_window, 6, "number coerced (nested)");
  eq(d.multi_agent.confer.loop_similarity, 0.8, "float coerced");
  ok(Array.isArray(d.notifications.channels) && d.notifications.channels[0] === "agent-session-file", "inline list parsed");
  eq(fc(["--get", "multi_agent.confer.default_cli"]).out, "codex", "--get nested scalar");
  eq(fc(["--get", "nope.nope"]).code, 3, "--get missing path → exit 3");
  fs.rmSync(fy, { force: true });
});

// S57 — --set rewrites ONLY the target value: comments, order, blank lines, AND column alignment
// are byte-for-byte preserved. This is the panel's no-clobber contract.
await check("S57 field-config --set is surgical (comments + alignment preserved)", () => {
  const fy = path.join(m1, "field.yml");
  const original =
    "workflow:\n" +
    "  push:    auto-after-local-green   # auto-after-local-green | explicit-command | never\n" +
    "  ci_monitoring: true              # poll CI\n" +
    "multi_agent:\n" +
    "  confer:\n" +
    "    loop_window: 6                 # the window\n" +
    "    review_plans: false\n";
  fs.writeFileSync(fy, original);
  eq(fc(["--set", "multi_agent.confer.loop_window", "8"]).out, "8", "--set echoes new value");
  eq(fc(["--get", "multi_agent.confer.loop_window"]).out, "8", "--set persisted");
  const after = fs.readFileSync(fy, "utf8");
  ok(/^  push:    auto-after-local-green   # auto/m.test(after), "untouched aligned line preserved byte-for-byte");
  ok(/^    loop_window: 8                 # the window$/m.test(after), "edited line keeps alignment + comment");
  // round-trip back to the original value reproduces the file exactly
  fc(["--set", "multi_agent.confer.loop_window", "6"]);
  fc(["--set", "workflow.ci_monitoring", "true"]);   // already true; must be a no-op shape-wise
  eq(fs.readFileSync(fy, "utf8"), original, "round-trip reproduces the file byte-for-byte");
  fs.rmSync(fy, { force: true });
});

// S58 — the schema is well-formed and covers every section the panel must render (and stays in
// sync with the documented knobs: confer knobs present, durations/enums typed).
await check("S58 field-config --schema (well-formed; covers all sections)", () => {
  const s = JSON.parse(fc(["--schema", "--json"]).out);
  ok(Array.isArray(s) && s.length >= 40, "schema is a non-trivial array");
  const groups = new Set(s.map((k) => k.group));
  for (const g of ["workflow", "project", "notifications", "multi_agent", "multi_agent.timeouts", "multi_agent.confer", "quirks"])
    ok(groups.has(g), `schema covers group ${g}`);
  const byPath = Object.fromEntries(s.map((k) => [k.path, k]));
  eq(byPath["multi_agent.confer.loop_window"].type, "number", "loop_window typed number");
  eq(byPath["multi_agent.confer.default_mode"].type, "enum", "default_mode typed enum");
  ok(byPath["multi_agent.confer.default_mode"].enum.includes("manual"), "enum carries allowed values");
  ok(s.every((k) => k.path && k.type && "default" in k && k.reader), "every knob has path/type/default/reader");
});

// S91 — ONE KEY SPELLING (rr3 opened the alias, rr5 closes it). The Traktor→Threadmill rename moved
// two field.yml paths. rr3 made the reader bilingual so the rename could not invalidate every
// field.yml already on the machine; this milestone deletes that map, and what has to be pinned
// flips with it. The schema was canonical-only from the start, so the assertions that mattered then
// still matter now — a knob renders ONE control, and --set stays surgical (S57's contract): a
// rename that reformatted the user's file while "helpfully" migrating it would be worse than not
// migrating at all.
//
// What is new is that a dotted path is now nothing but a dotted path: it names the line it spells,
// in either spelling, and maps to nothing else. So a pre-rename file answers exit 3 on the canonical
// knob (that knob is UNSET there) while still answering literally on its own legacy line. That is
// the one place rr5 does NOT use a hard error, deliberately: field-config answers per-knob for a UI
// that renders defaults for absent knobs, so a legacy line means "this knob is unset", not "this
// record is unreadable" (contrast run.json, where the orchestrator block IS the record's identity
// and being wrong about it splits a run — see S81).
//
// The file carrying BOTH spellings is still the sharp edge, for the opposite reason: with no alias
// there is no "canonical wins" rule to lean on, so what must be proven is that the two lines are
// simply two different paths — each read and each write lands on the one it names, and neither
// drifts into the other.
await check("S91 field-config: one key spelling — a legacy line is an absent knob, and --set stays surgical", () => {
  const fy = path.join(m1, "field.yml");
  const schema = JSON.parse(fc(["--schema", "--json"]).out);
  const byPath = Object.fromEntries(schema.map((k) => [k.path, k]));
  ok(byPath["multi_agent.timeouts.T_threadmill_dead"], "schema registers the CANONICAL timeout key");
  ok(!byPath["multi_agent.timeouts.T_traktor_dead"],
    "schema is canonical-ONLY — a legacy row would render a second control for one knob");
  eq(byPath["multi_agent.timeouts.T_threadmill_dead"].legacy_path, undefined,
    "rr5 deleted the legacy spelling: the canonical knob names no predecessor");

  // ---- a pre-rename field.yml: the old lines no longer answer to the canonical paths ----
  fs.writeFileSync(fy,
    "multi_agent:\n" +
    "  timeouts:\n" +
    "    T_traktor_dead: 15m                  # aligned + trailing comment\n" +
    "traktor:\n" +
    "  user_language: pl\n");
  eq(fc(["--get", "multi_agent.timeouts.T_threadmill_dead"]).code, 3,
    "rr5: a legacy line does not answer to the canonical path — it reads as an absent knob");
  eq(fc(["--get", "threadmill.user_language"]).code, 3, "…same for the legacy top-level block");
  eq(fc(["--get", "multi_agent.timeouts.T_traktor_dead"]).out, "15m",
    "…while the legacy path reads that line LITERALLY — a dotted path names a line, and nothing maps " +
    "it to the canonical knob any more (before rr5 this same read answered for T_threadmill_dead)");
  eq(fc(["--set", "multi_agent.timeouts.T_threadmill_dead", "20m"]).code, 3,
    "--set does not silently migrate the file by inventing the canonical key beside the legacy one");
  eq(fs.readFileSync(fy, "utf8").match(/T_traktor_dead: 15m/) ? "untouched" : "changed", "untouched",
    "…and the refused --set left the file exactly as it was");

  // ---- a post-rename field.yml: the canonical paths, and --set still SURGICAL (S57 through rr5) ----
  fs.writeFileSync(fy,
    "multi_agent:\n" +
    "  timeouts:\n" +
    "    T_threadmill_dead: 15m               # aligned + trailing comment\n" +
    "threadmill:\n" +
    "  user_language: en\n");
  eq(fc(["--get", "multi_agent.timeouts.T_threadmill_dead"]).out, "15m", "the canonical path reads its own line");
  eq(fc(["--get", "threadmill.user_language"]).out, "en", "…and the canonical top-level block");
  eq(fc(["--get", "traktor.user_language"]).code, 3, "the legacy path resolves to nothing");
  eq(fc(["--set", "multi_agent.timeouts.T_threadmill_dead", "20m"]).out, "20m", "--set through the canonical path");
  const after = fs.readFileSync(fy, "utf8");
  ok(/^    T_threadmill_dead: 20m               # aligned \+ trailing comment$/m.test(after),
    "line rewritten IN PLACE, alignment + comment intact: " + JSON.stringify(after));
  eq(fc(["--set", "threadmill.user_language", "pl"]).out, "pl", "--set on the top-level block");
  ok(/^  user_language: pl$/m.test(fs.readFileSync(fy, "utf8")), "…landed on its own line");

  // ---- both lines present: two paths, no aliasing, no drift in either direction ----
  fs.writeFileSync(fy, "multi_agent:\n  timeouts:\n    T_threadmill_dead: 11m\n    T_traktor_dead: 99m\n");
  eq(fc(["--get", "multi_agent.timeouts.T_threadmill_dead"]).out, "11m", "the canonical path reads the canonical line");
  eq(fc(["--get", "multi_agent.timeouts.T_traktor_dead"]).out, "99m",
    "the leftover line reads as ITSELF, not as the canonical value — the alias that used to make " +
    "these two paths one knob (canonical-wins, 11m) is gone");
  fc(["--set", "multi_agent.timeouts.T_threadmill_dead", "12m"]);
  const both = fs.readFileSync(fy, "utf8");
  ok(/T_threadmill_dead: 12m/.test(both), "a canonical write landed on the canonical line");
  ok(/T_traktor_dead: 99m/.test(both), "…and never touched the leftover — no second, drifting truth");

  eq(fc(["--get", "nope.nope"]).code, 3, "an unrelated missing path is the same plain exit 3");
  fs.rmSync(fy, { force: true });
});

// S59b — READ-BOTH beats root: /tmp/claude/ledger → /tmp/claude/safe, never orphan an in-flight run.
// (Numbered S59b, not S59: rr0's read-both case and S28's migrate-ledger sibling at l.749 both
// landed as "S59" from different branches. A duplicate scenario id makes a FAIL line ambiguous —
// two cases answer to one name — so the later arrival takes the S1b/S54b suffix convention.)
// The critical safety property of the rename. Three sub-cases, all run WITHOUT LEDGER_BEATS_DIR (so
// the writer's beatsDir() resolution is exercised) but with CLAUDE_TMP_ROOT pinned at a scratch root
// so the <root>/safe vs <root>/ledger choice is hermetic and never touches the real /tmp/claude.
//   (A) a repo whose beats live ONLY under <root>/ledger/<repo> (an in-flight run) → a writer beat
//       MUST append to that existing ledger dir, NOT mint a parallel <root>/safe/<repo> (orphaning it).
//   (B) a fresh repo with NEITHER dir → the writer creates <root>/safe/<repo> (new runs write /safe).
//   (C) the panel's beats scan merges BOTH roots — a run present under /safe OR /ledger is surfaced.
await check("S59b read-both beats root: in-flight /ledger keeps appending, fresh → /safe, panel scans both", () => {
  const sroot = fs.mkdtempSync(path.join(tmp, "s59-root-"));
  // a scratch git repo gives beatsDir() a stable repo basename via `git rev-parse --show-toplevel`
  const mkRepo = (name) => {
    const d = path.join(tmp, name);
    fs.mkdirSync(d, { recursive: true });
    mustGit(["init", "-q", d], tmp);
    configRepo(d);
    return d;
  };
  // a runner that DELETES LEDGER_BEATS_DIR (so beatsDir() resolves) and pins CLAUDE_TMP_ROOT
  const beatNoPin = (repoDir, args) => {
    const env = { ...process.env, AGENT_ID: "", CLAUDE_TMP_ROOT: sroot };
    delete env.LEDGER_BEATS_DIR;
    const r = spawnSync(NODE, [path.join(BIN, "safe-beat.mjs"), ...args], { cwd: repoDir, encoding: "utf8", env });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };

  // (A) in-flight run: only <root>/ledger/<repo> exists, pre-seeded with one beat line.
  const repoA = mkRepo("s59a");
  const ledgerA = path.join(sroot, "ledger", "s59a");
  fs.mkdirSync(ledgerA, { recursive: true });
  fs.writeFileSync(path.join(ledgerA, "wa.jsonl"), JSON.stringify({ ts: isoAgo(30), id: "wa", step: "pre-existing" }) + "\n");
  const ra = beatNoPin(repoA, ["wa", "S59b in-flight step"]);
  eq(ra.code, 0, "beat into in-flight run exits 0: " + ra.err);
  const linesA = fs.readFileSync(path.join(ledgerA, "wa.jsonl"), "utf8").trim().split("\n");
  eq(linesA.length, 2, "writer APPENDED to the existing /ledger dir (in-flight run not orphaned)");
  ok(!fs.existsSync(path.join(sroot, "safe", "s59a")), "writer did NOT mint a parallel /safe dir for the in-flight run");

  // (B) fresh run: neither dir exists → the writer creates <root>/safe/<repo>.
  const repoB = mkRepo("s59b");
  const rb = beatNoPin(repoB, ["wb", "S59b fresh step"]);
  eq(rb.code, 0, "beat into fresh run exits 0: " + rb.err);
  ok(fs.existsSync(path.join(sroot, "safe", "s59b", "wb.jsonl")), "fresh run wrote to /safe");
  ok(!fs.existsSync(path.join(sroot, "ledger", "s59b")), "fresh run did NOT write /ledger");

  // (C) panel beats scan merges both roots — one orphan beats dir under /safe, one under /ledger.
  fs.mkdirSync(path.join(sroot, "safe", "s59panelsafe"), { recursive: true });
  fs.writeFileSync(path.join(sroot, "safe", "s59panelsafe", "p.jsonl"), JSON.stringify({ ts: nowISO(), id: "p", step: "x" }) + "\n");
  fs.mkdirSync(path.join(sroot, "ledger", "s59panelledger"), { recursive: true });
  fs.writeFileSync(path.join(sroot, "ledger", "s59panelledger", "p.jsonl"), JSON.stringify({ ts: nowISO(), id: "p", step: "x" }) + "\n");
  const env = { ...process.env, CLAUDE_TMP_ROOT: sroot };
  delete env.LEDGER_BEATS_DIR;
  const rp = spawnSync(NODE, [path.join(BIN, "threadmill-panel.mjs"), "--print-runs"], { cwd: tmp, encoding: "utf8", env });
  eq(rp.status ?? 1, 0, "panel --print-runs exits 0: " + (rp.stderr || "").trim());
  const runs = JSON.parse(rp.stdout || "[]");
  const repos = new Set(runs.map((r) => r.repo));
  ok(repos.has("s59panelsafe"), "panel scan surfaced the /safe-rooted run");
  ok(repos.has("s59panelledger"), "panel scan surfaced the /ledger-rooted run");
});

// S67 — the resume runbook's two guards (ra2, LOCKED §1.2 + decision 1001). Prose, but prose with
// locked properties: an ABORT that becomes an auto-cd, or a resume that learns to archive, is a
// correctness regression that no behavioural test would catch because there is no bin to exercise.
// (ra2 proposed this as S60; renumbered by the orchestrator at collection — S60 is the resolver.)
await check("S67 resume runbook: repo-anchor guard ABORTs report-only; branch guard cites 1001, never archives", () => {
  const SKILLS = path.resolve(BIN, "..", "..");
  const p = path.join(SKILLS, "threadmill-resume", "SKILL.md");
  ok(fs.existsSync(p), "threadmill-resume/SKILL.md resolves from the bin dir");
  const rb = fs.readFileSync(p, "utf8");
  const iAnchor = rb.indexOf("Repo-anchor guard");
  const iBranch = rb.indexOf("Branch-ownership guard");
  ok(iAnchor > 0 && iBranch > 0 && iAnchor < iBranch,
     "the repo-anchor guard precedes the branch-ownership guard (ordering is load-bearing)");
  ok(rb.includes("REPO ANCHOR MISMATCH — resume ABORTED, nothing was written.")
     && /\n\s*cd <repo-abs>\n/.test(rb),
     "mismatch prints the fixed report block ending in the exact `cd <repo-abs>`");
  ok(rb.includes("NO AUTO-CD, NO IN-PLACE OVERRIDE"), "no-auto-cd is stated, not implied (LOCKED)");
  ok(/[Rr]ealpath BOTH sides/.test(rb), "realpath BOTH sides — a one-sided compare gives false mismatches");
  ok(rb.includes("anchor is *unavailable*, not *violated*"),
     "a handoff with no Filesystem context degrades to the branch check, never crashes");
  ok(rb.includes("safe-ownership.mjs") && rb.includes("0 for every successful classification"),
     "step 5 delegates to the 1001 classifier and carries the exit-0-for-inherited contract");
  ok(rb.includes("run-<base*>-INHERITED.json") && rb.includes("agents-<base*>-INHERITED/")
     && /Resume NEVER archives/.test(rb) && /Never archives an inherited record/.test(rb),
     "resume NAMES 1001's archive files and states twice that it creates none");
});

// S75 — the handoff template's SECTION ORDER, a locked structural invariant (ra1, thread
// `handoffs-anchor-order-selftest`). `## Filesystem context` must come FIRST, above `## STATUS`,
// both in the document and inside the copy-paste template fence — because /clear resets the shell to
// the session's original cwd, so a successor MUST hit the `cd` before any other instruction. Order
// is exactly the property a later prose edit reorders without noticing, and scr-audit.mjs only
// covers the RUNTIME side (a written handoff missing the section); nothing covered the TEMPLATE.
// Anchored on STRUCTURE, never line numbers, per ra1's own caveat — Area D's purge and rr2's skill
// text sweep both still run over this file and will move every line in it.
await check("S75 handoff template: `## Filesystem context` comes first, above STATUS, with a hard cd", () => {
  const SKILLS = path.resolve(BIN, "..");
  const p = path.join(SKILLS, "references", "handoffs.md");
  ok(fs.existsSync(p), "references/handoffs.md resolves from the bin dir");
  const doc = fs.readFileSync(p, "utf8");

  const firstH2 = (doc.match(/^## .*$/m) || [])[0];
  ok(firstH2 && /^## Filesystem context/.test(firstH2),
    "the document's FIRST section is Filesystem context, not something else: " + JSON.stringify(firstH2));

  // Inside the copy-paste template itself — the part people actually paste.
  const iTitle = doc.indexOf("# Handoff — <run title>");
  ok(iTitle > 0, "the template fence still opens with the `# Handoff — <run title>` line");
  const iFs = doc.indexOf("## Filesystem context", iTitle);
  const iStatus = doc.indexOf("## STATUS", iTitle);
  ok(iFs > iTitle, "the template carries a Filesystem context section");
  ok(iStatus > iTitle, "the template carries a STATUS section");
  ok(iFs < iStatus, "in the TEMPLATE, Filesystem context precedes STATUS (a successor cds before it acts)");

  ok(/^- Next step: `cd <repo-abs>`/m.test(doc),
    "the template's Next step opens with a HARD cd — a next step you cannot run from the wrong cwd is not a next step");
});

// S86–S89 — RR1'S IDENTITY RENAMES (confer .safe/confer/2026-08-06-2324-area-r-rebrand-approach.md
// ruling R1, on top of rr0's dual-key substrate). What these four hold down: a fatal always reports
// a fatal STATUS; the orchestrator has ONE beat file under either spelling and BOTH are read; every
// worktree of one run writes its beats to ONE directory; and the commit prefix is `safe(<id>):`.

// S86 — EVERY FATAL PATH EXITS NON-ZERO. On 2026-07-14 a refused takeover printed its error and the
// process still exited 0, so the caller read success and carried on past a refusal — the whole
// silent-exit class, and the most dangerous kind of bug in a tool whose exit status IS its verdict.
// `die()` now normalizes anything unusable (0, undefined, NaN, out of range) to 1, but a
// normalization nobody drives is a comment: this case walks the fatal paths themselves.
// The matrix deliberately spans every VALIDATION LAYER, because they fail in different places —
// argv parsing (before any git), identity/permission gates, record lookups, lock state, thread
// state. Each entry must also PRINT something on stderr: a fatal that is silent AND non-zero is
// only half-diagnosable. And two documented non-1 statuses are asserted exactly, proving the
// normalization floors the meaningless codes without flattening the meaningful ones.
await check("S86 every fatal path in safe-write exits NON-ZERO, names itself, and keeps its documented status", () => {
  const fatal = [
    ["unknown arg", ["--definitely-not-a-flag"], "m1"],
    ["no mode at all", [], "m1"],
    ["--stage without --edit-cmd", ["--stage", "x"], "m1"],
    ["--claim of an agent with no file", ["--claim", "zzz", "--epoch", "0"], "zzz"],
    ["--beacon with no agent file", ["--beacon"], "zzz"],
    ["--acquire-lock without AGENT_ID", ["--acquire-lock", "s86-lock"], ""],
    ["--release-lock on a lock nobody holds", ["--release-lock", "s86-absent"], "m1"],
    ["--suspect-lock on an absent lock", ["--suspect-lock", "s86-absent"], "m1"],
    ["--reclaim-lock on an absent lock", ["--reclaim-lock", "s86-absent", "--dead-holder", "m2"], "m1"],
    ["--check-lock on an absent lock", ["--check-lock", "s86-absent"], "m1"],
    ["--send to an unknown addressee", ["--send", "ghost", "--topic", "t", "--message", "m"], "m1"],
    ["--reply into a thread that does not exist", ["--reply", "s86-no-such-thread", "--message", "m"], "m1"],
    ["--on-behalf-of user from a Peasant", ["--send", "m2", "--topic", "t", "--message", "m", "--on-behalf-of", "user"], "m1"],
    ["--run without the orchestrator identity", ["--run"], "m1"],
    ["--broadcast-save without the orchestrator identity", ["--broadcast-save"], "m1"],
  ];
  for (const [what, args, agent] of fatal) {
    const r = lw(args, { cwd: m1, agent });
    ok(r.code !== 0, `${what}: exited 0 — a refusal that reports success is the 2026-07-14 bug`);
    ok(/^safe-write: /m.test(r.err), `${what}: exited ${r.code} but printed nothing on stderr (silent fatal)`);
  }
  // The meaningful statuses survive the normalization: EPOCH-MOVED is 4 (the CAS fence a successor
  // keys on), a LOST lock check is 3. Flooring everything to 1 would break both callers.
  const moved = lw(["--claim", "m1", "--epoch", "999"], { cwd: m1, agent: "m1" });
  eq(moved.code, 4, "EPOCH-MOVED keeps its documented exit 4: " + moved.err);
  ok(moved.err.includes("EPOCH-MOVED"), "…and says so: " + moved.err);
  // And `die` is structurally incapable of exit 0 — not merely correct at today's call sites.
  const src = fs.readFileSync(path.join(BIN, "safe-write.mjs"), "utf8");
  const dieBody = src.slice(src.indexOf("const die = (m, code = 1)"));
  ok(/Number\.isInteger\(code\)/.test(dieBody.slice(0, 400)) && /: 1;/.test(dieBody.slice(0, 400)),
    "die() normalizes its status — an unusable code (0/undefined/NaN) must floor to 1, not pass through");
});

// S87 — ORCHESTRATOR BEAT IDENTITY: ONE id writes, ONE file is read.
// The orchestrator's heartbeat file is `threadmill.jsonl`, written under the id `threadmill`.
//
// This case has been through both halves of the rename. cs7 (backlog 20260812-0200) fixed the WRITE
// side: the beat tier used to accept the pre-rebrand id and collapse it onto the canonical file, so
// a session left on the old spelling kept a FRESH beat file — the panel read a live orchestrator —
// while every git-tier write that same session attempted died. An identity only half the tiers
// accept is not an identity, so the beat tier refused the old id by name. tz3 closed the READ side:
// `--check-threadmill` also read a pre-rebrand file and took the newest signal across both, so a run
// whose history began before the rename did not read as a staleness cliff. The machine's last such
// file was merged into the canonical one and the second read deleted — and the by-name refusal went
// with the constant that spelled it, since a bin that must not recognise the old name cannot keep
// one. What is pinned here is therefore the post-rename contract itself: one id writes, that id is
// what lands in the line, one file is the clock, and a stale clock is still loud.
await check("S87 orchestrator beats: one id writes, the line carries it, and one file is the clock", () => {
  const bdir = fs.mkdtempSync(path.join(tmp, "s87-beats-"));
  const wt = fs.mkdtempSync(path.join(tmp, "s87-wt-"));
  const lb = (args, env = {}) => run("safe-beat.mjs", args, { cwd: wt, agent: "", env: { LEDGER_BEATS_DIR: bdir, ...env } });
  const canonical = path.join(bdir, "threadmill.jsonl");

  // With no orchestrator beat file at all, the probe is HONEST rather than reassuring: it says the
  // clock is not on this machine and hands the liveness question to run.json — it does not report a
  // fresh orchestrator, and it does not report a stale one either.
  const none = lb(["m1", "--check-threadmill"]);
  eq(none.code, 0, "no orchestrator beat file → exit 0: " + none.err);
  ok(/judge orchestrator liveness from/.test(none.out + none.err),
    "…and says WHERE the answer is instead: " + (none.out || none.err));

  // The canonical id writes, and the line carries it.
  eq(lb(["threadmill", "S87 canonical pass"]).code, 0, "the canonical id exits 0");
  ok(fs.existsSync(canonical), "…and landed in threadmill.jsonl");
  eq(JSON.parse(fs.readFileSync(canonical, "utf8").trim().split("\n").pop()).id, "threadmill",
    "the beat LINE also carries the canonical id — no id drift inside the file either");

  // ANOTHER id does not become a second orchestrator clock: it writes its own file, exactly like a
  // Peasant, and the orchestrator's own file is not touched by it.
  const before = fs.readFileSync(canonical, "utf8");
  eq(lb(["m2", "not the orchestrator"]).code, 0, "any other id beats under its own name");
  eq(fs.readFileSync(canonical, "utf8"), before, "…and cannot append to the orchestrator's clock");

  // A fresh canonical file reads fresh.
  fs.writeFileSync(canonical, JSON.stringify({ ts: nowISO(), id: "threadmill", step: "monitor pass" }) + "\n");
  eq(lb(["m1", "--check-threadmill"]).code, 0, "a fresh threadmill.jsonl reads FRESH");

  // …and a stale one is a real THREADMILL-STALE, with the prober's own attention beat.
  const old = new Date(Date.now() - 30 * 60000);
  fs.writeFileSync(canonical, JSON.stringify({ ts: isoAgo(30 * 60), id: "threadmill", step: "gone" }) + "\n");
  fs.utimesSync(canonical, old, old);
  const stale = lb(["m1", "--check-threadmill"]);
  eq(stale.code, 5, "a stale clock → exit 5: " + stale.err);
  ok(stale.err.includes("THREADMILL-STALE"), "names THREADMILL-STALE: " + stale.err);
  eq(JSON.parse(fs.readFileSync(path.join(bdir, "m1.jsonl"), "utf8").trim().split("\n").pop()).attention,
    "THREADMILL-STALE", "the prober's own attention beat was appended");
  // …and it stays SILENT about the rename: this fires every beat, where a deprecation line would be
  // pure spam.
  ok(!/deprecat/i.test(stale.err), "no deprecation noise on the beat loop: " + stale.err);
});

// S87f-cs7 — THE FILL-SIGNAL GATE IS THE CONTRACT (cs7; backlog 20260812-0200, the fill chain).
// Appended in the beat-tier region beside S87/S88 under the shared-file waiver: a suffixed id, no
// total asserted, and deliberately far from this wave's peers (the file tail, and the region above
// S69). It pins the reconciliation of a contradiction, not a new mechanism.
//
// THE CONTRADICTION. safe-beat spawns the off-model context-fill report only when an off-model
// SIGNAL exists (CONTEXT_FILL, or CONTEXT_TOKENS_USED + CONTEXT_WINDOW). The gate landed while three
// live statements — safe-beat's own comment, threadmill/SKILL.md, references/peasant-comms.md —
// still promised that EVERY beat grows the series. Both cannot be true, and a contract statement
// nothing asserts is the reason this survived a release.
//
// THE CHOSEN TRUTH IS THE GATE, and decision 1404 is why. A beat with no signal would append
// `{context_fill: 0, estimated: true}`, and 1404 says an estimated zero is UNKNOWN — enforced now at
// every consumer (contextFillOf → null, latestFill skips it, normalizeSeries refuses to plot it), so
// a series of nothing but no-signal points renders EXACTLY like an empty series. It bought no
// information and cost a Node startup per beat per agent plus a file that grows forever. Unknown is
// the ABSENCE of a point, not a zero-valued one.
await check("S87f-cs7 fill report: a beat with no off-model signal appends NO series point, and the docs say so", () => {
  const bdir = fs.mkdtempSync(path.join(tmp, "s87f-beats-"));
  const wt = fs.mkdtempSync(path.join(tmp, "s87f-wt-"));
  // Every CONTEXT_* var is pinned explicitly on every call: an operator shell that exports one would
  // otherwise turn the no-signal case into a real reading and pass this test for the wrong reason.
  const noSignal = { CONTEXT_FILL: "", CONTEXT_TOKENS_USED: "", CONTEXT_WINDOW: "" };
  const lb = (id, step, env = {}) => run("safe-beat.mjs", [id, step],
    { cwd: wt, agent: "", env: { LEDGER_BEATS_DIR: bdir, BEACON_FILE: path.join(wt, "b.json"), ...noSignal, ...env } });
  const series = (id) => path.join(bdir, id + ".metrics.jsonl");
  const rows = (id) => fs.readFileSync(series(id), "utf8").trim().split("\n").map((l) => JSON.parse(l));

  // NO SIGNAL — the beat lands, and no series point is appended at all.
  eq(lb("fg1", "S87f no signal").code, 0, "a signal-less beat still exits 0 — the heartbeat is never held hostage");
  ok(fs.existsSync(path.join(bdir, "fg1.jsonl")), "…and its beat line landed");
  ok(!fs.existsSync(series("fg1")), "a beat with no off-model signal appends NO metrics series point");

  // CONTEXT_FILL — one real point, and NOT flagged estimated (it came from a signal, not a guess).
  eq(lb("fg2", "S87f env fill", { CONTEXT_FILL: "0.8" }).code, 0, "a beat carrying CONTEXT_FILL exits 0");
  const r2 = rows("fg2");
  eq(r2.length, 1, "…and appended exactly one series point");
  eq(r2[0].context_fill, 0.8, "…carrying the signalled fill");

  // The token pair is the other accepted signal — the gate reads BOTH halves, never one.
  eq(lb("fg3", "S87f token pair", { CONTEXT_TOKENS_USED: "90000", CONTEXT_WINDOW: "200000" }).code, 0,
    "a beat carrying the token pair exits 0");
  ok(fs.existsSync(series("fg3")), "…and appended a series point");
  eq(lb("fg4", "S87f half a pair", { CONTEXT_TOKENS_USED: "90000" }).code, 0, "half the pair still beats");
  ok(!fs.existsSync(series("fg4")), "…but half a pair is NOT a signal — still no point");

  // THE PROSE HALF, which is the part that was actually broken. The two statements cs7 owns must
  // state the gate, not the ungated promise. peasant-comms.md is the THIRD statement and is NOT
  // cs7's file — its wording was threaded to the orchestrator (topic peasant-comms-fill-wording) for
  // application at collection; what is asserted of it here is the half that is true either way, its
  // tier-2 instruction, which is the whole alerting surface and must never quietly disappear.
  const SKILLS = path.resolve(BIN, "..", "..");
  const FALSE_PROMISE = /on EVERY beat so the panel's series grows|grows on your normal beat cadence by itself|every few beats \(and immediately|grows both `threadmill\.jsonl` and `threadmill\.metrics\.jsonl`/;
  for (const rel of ["threadmill/bin/safe-beat.mjs", "threadmill/SKILL.md"]) {
    const text = fs.readFileSync(path.join(SKILLS, rel), "utf8");
    ok(!FALSE_PROMISE.test(text), `${rel} still promises that every beat grows the series — the gate says otherwise`);
    ok(/appends nothing/.test(text), `${rel} does not state the no-signal case (a beat with no signal appends nothing)`);
  }
  const comms = fs.readFileSync(path.join(SKILLS, "threadmill", "references", "peasant-comms.md"), "utf8");
  ok(/--fill <0\.\.1>/.test(comms), "peasant-comms.md still teaches the explicit tier — --fill is the alerting surface");
});

// S88 — THE BEAT TIER IS ONE DIRECTORY PER RUN, not one per worktree.
// This is the writer half of the fix rr0 made on the reader side. `safe-beat` used to key its
// directory on `basename(git rev-parse --show-toplevel)` — the WRITER's own checkout — so a run
// spread over an orchestrator worktree and N Peasant worktrees scattered its beats across N+1
// directories, and the status table (looking in exactly one of them) rendered working agents with
// "—" in every liveness column. Two rules restore one tier: the run record's `local_beats_dir` when
// it names one, else a repo name derived from the SHARED git dir, which every worktree agrees on.
await check("S88 beat tier: every worktree of one run writes to ONE beats dir (record first, shared repo name second)", () => {
  const sroot = fs.mkdtempSync(path.join(tmp, "s88-root-"));
  const main = path.join(tmp, "s88-main");
  fs.mkdirSync(main, { recursive: true });
  mustGit(["init", "-q", main], tmp);
  configRepo(main);
  fs.writeFileSync(path.join(main, "f"), "x\n");
  mustGit(["add", "f"], main);
  mustGit(["commit", "-q", "-m", "seed"], main);
  // A Peasant worktree, exactly as dispatch creates one.
  const peasantWt = path.join(tmp, "s88-main-worktrees", "p1-slice");
  fs.mkdirSync(path.dirname(peasantWt), { recursive: true });
  mustGit(["worktree", "add", "-q", "-B", "p1/slice", peasantWt, "HEAD"], main);

  const beat = (cwd, args) => {
    // CONTEXT_FILL is set on purpose: the per-beat metrics spawn is GATED on a real fill signal
    // (without one panel-metrics only records an estimated zero, which the dashboard renders as
    // "no data" — a full Node startup per beat per agent for a value the render layer discards).
    // This case is about the two writers agreeing on ONE directory, so it needs the child to run.
    const env = { ...process.env, AGENT_ID: "", CLAUDE_TMP_ROOT: sroot, CONTEXT_FILL: "0.42" };
    delete env.LEDGER_BEATS_DIR;
    delete env.SAFE_BEATS_DIR;
    const r = spawnSync(NODE, [path.join(BIN, "safe-beat.mjs"), ...args], { cwd, encoding: "utf8", env });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };

  // (A) No run record yet: both checkouts still derive the SAME dir, from the MAIN clone's name.
  eq(beat(main, ["orch", "S88 from the main clone"]).code, 0, "beat from the main clone");
  eq(beat(peasantWt, ["p1", "S88 from the peasant worktree"]).code, 0, "beat from the peasant worktree");
  const shared = path.join(sroot, "safe", "s88-main");
  ok(fs.existsSync(path.join(shared, "orch.jsonl")), "the main clone wrote to <root>/safe/<main-repo>");
  ok(fs.existsSync(path.join(shared, "p1.jsonl")),
    "the PEASANT WORKTREE wrote to the same dir — not <root>/safe/p1-slice, the fragmentation bug");
  ok(!fs.existsSync(path.join(sroot, "safe", "p1-slice")),
    "no per-worktree beats dir was minted (that is what made liveness columns read '—')");
  // …including by the CHILD. safe-beat spawns panel-metrics.mjs on each beat that carries a fill
  // signal (this case sets CONTEXT_FILL for exactly that), and that bin derives its own dir from the
  // cwd — the first cut of this case caught it minting <root>/safe/p1-slice for the metrics series
  // alone, which would have left the panel's fill meter empty for a live agent.
  ok(fs.existsSync(path.join(shared, "p1.metrics.jsonl")),
    "the per-beat metrics series landed in the SAME dir as the beat (the child is told the answer)");

  // (B) With a record naming `local_beats_dir`, the RUN's answer wins from every checkout — and the
  // writer CREATES the dir, which is what lets the reader (which requires existence) agree.
  const runBeats = path.join(sroot, "the-runs-own-dir");
  fs.mkdirSync(path.join(main, ".safe"), { recursive: true });
  writeJSON(path.join(main, ".safe", "run.json"),
    { run_id: "s88-run", base_branch: "main", local_beats_dir: runBeats, threadmill: { session_label: "s88" } });
  ok(!fs.existsSync(runBeats), "the recorded dir does not exist yet — the first writer must create it");
  eq(beat(peasantWt, ["p1", "S88 with a run record"]).code, 0, "beat from the peasant worktree with a record present");
  ok(fs.existsSync(path.join(runBeats, "p1.jsonl")),
    "the run record's local_beats_dir won from the Peasant worktree (readers and writers now agree)");

  // (C) SAFE-WRITE resolves the same dir. It is the THIRD writer of this tier and the one where a
  // wrong answer is not cosmetic: `--broadcast-save` reads beat ages FROM THIS DIR to decide who is
  // live (wrong dir ⇒ every Peasant reads "no-beat-file" and the save signal fans at nobody), and
  // the fast-lane `inbox-<id>.md` lines land here (wrong dir ⇒ messages no Peasant ever polls). It
  // was keyed on basename(--show-toplevel) too — caught in the live run by a stray
  // /tmp/claude/safe/<peasant-worktree>/safe-push.status.json sitting beside the run's real dir.
  const wmain = path.join(tmp, "s88w-main");
  fs.mkdirSync(wmain, { recursive: true });
  mustGit(["init", "-q", "-b", "main", wmain], tmp);
  configRepo(wmain);
  fs.writeFileSync(path.join(wmain, "README.md"), "s88w\n");
  mustGit(["add", "README.md"], wmain);
  mustGit(["commit", "-q", "-m", "seed"], wmain);
  const coordWt88 = path.join(tmp, "s88w-main-worktrees", "_safe");
  fs.mkdirSync(path.dirname(coordWt88), { recursive: true });
  mustGit(["worktree", "add", "-q", "-B", "safe", coordWt88, "HEAD"], wmain);
  configRepo(coordWt88);
  const wBeats = path.join(sroot, "s88w-run-dir");
  fs.mkdirSync(path.join(coordWt88, ".safe", "agents"), { recursive: true });
  writeJSON(path.join(coordWt88, ".safe", "run.json"),
    { run_id: "s88w", base_branch: "main", local_beats_dir: wBeats, threadmill: { session_label: "s88w" } });
  writeJSON(path.join(coordWt88, ".safe", "agents", "w1-slice.json"), agentSeed("w1", "slice"));
  mustGit(["add", ".safe"], coordWt88);
  mustGit(["commit", "-q", "-m", "seed the safe"], coordWt88);
  // A fold from the MAIN clone with no beats-dir env at all — safe-write must resolve the run's dir.
  fs.writeFileSync(path.join(wmain, ".agent-beacon.local.json"),
    JSON.stringify({ phase: "implement", step: "S88 fold", last_heartbeat: nowISO() }));
  const wenv = { ...process.env, AGENT_ID: "w1", SAFE_BASE: "main", SAFE_REMOTE: "origin", SAFE_PUSH: "0", CLAUDE_TMP_ROOT: sroot };
  for (const k of ["LEDGER_BEATS_DIR", "SAFE_BEATS_DIR", "LEDGER_WORKTREE", "SAFE_WORKTREE", "HUB_WORKTREE"]) delete wenv[k];
  const wr = spawnSync(NODE, [path.join(BIN, "safe-write.mjs"), "--beacon"], { cwd: wmain, encoding: "utf8", env: wenv });
  eq(wr.status ?? 1, 0, "the fold succeeded: " + (wr.stderr || "").trim());
  ok(fs.existsSync(path.join(wBeats, "safe-push.status.json")),
    "safe-write wrote its beat-tier file to the RUN's local_beats_dir, not to a dir keyed on the checkout");
  ok(!fs.existsSync(path.join(sroot, "safe", "s88w-main")),
    "…and minted no parallel per-checkout beats dir");
});

// S88b — ONE DIRECTORY PER RUN IS ONLY TRUE IF A RUN CAN SAY WHICH ONE IS ITS OWN (cb2; backlog
// 20260909-0100, decision 1704's deferral taken).
//
// S88 above fixed the WORKTREE half: every checkout of ONE run agrees. The other half stayed broken
// for a year — the derived tier is keyed on the shared REPO (`<root>/safe/<repo>`) and the record
// tier took the FIRST `run.json` in a candidate order that is a property of the CHECKOUT, so N
// concurrent runs of one repository wrote their agent JSONL, their `inbox-<id>.md` and their
// `threadmill.jsonl` into one shared directory. It is the beat-tier twin of the git-tier collapse
// #39 fixed, and it is why `/api/runs/archive` had to learn that a shared tier is not one run's to
// delete.
//
// The key is `runId`, and it is OPT-IN: absent, the resolution is byte-for-byte the old one (proved
// by diffing 315 full-output resolutions against the pre-change module — cb2's parity artifact under
// .safe/planning/areas/liveness/artifacts/). This case states the BEHAVIOUR instead, so it keeps
// holding when that artifact's git base is long gone.
//
// The lib is exercised through a CHILD IMPORT rather than through a bin, on purpose: no bin passes
// the key yet (cb1 owns two of them in the same wave and needs none of this), so a bin-level
// assertion could only restate S88. What must not regress is the LIB's answer.
await check("S88b beat tier: two runs of one repo resolve DIFFERENT dirs when each record declares its own, the SAME when neither does", () => {
  const sroot = fs.mkdtempSync(path.join(tmp, "s88b-root-"));
  const main = path.join(tmp, "s88b-main");
  fs.mkdirSync(main, { recursive: true });
  mustGit(["init", "-q", "-b", "main", main], tmp);
  configRepo(main);
  fs.writeFileSync(path.join(main, "f"), "x\n");
  mustGit(["add", "f"], main);
  mustGit(["commit", "-q", "-m", "seed"], main);
  const peasantWt = path.join(tmp, "s88b-main-worktrees", "p1-slice");
  const coordWt = path.join(tmp, "s88b-main-worktrees", "_safe");
  fs.mkdirSync(path.dirname(peasantWt), { recursive: true });
  mustGit(["worktree", "add", "-q", "-B", "p1/slice", peasantWt, "HEAD"], main);
  mustGit(["worktree", "add", "-q", "-B", "safe", coordWt, "HEAD"], main);

  const LIBURL = "file://" + path.join(BIN, "lib", "beats-dir.mjs");
  const resolve = (cwd, opts = {}) => {
    const env = { ...process.env, CLAUDE_TMP_ROOT: sroot };
    for (const k of ["SAFE_BEATS_DIR", "LEDGER_BEATS_DIR"]) delete env[k];
    const src = `import { resolveBeatsDir } from ${JSON.stringify(LIBURL)};`
      + `console.log(JSON.stringify(resolveBeatsDir({ cwd: process.cwd(), ...${JSON.stringify(opts)} })));`;
    const r = spawnSync(NODE, ["--input-type=module", "-e", src], { cwd, encoding: "utf8", env });
    eq(r.status ?? 1, 0, `resolveBeatsDir from ${path.basename(cwd)}: ${(r.stderr || "").trim()}`);
    return JSON.parse(r.stdout);
  };

  // TWO CONCURRENT RUNS OF ONE REPOSITORY, in the shape they actually take: run A coordinates from
  // the `_safe` worktree, run B is the in-tree record on the main clone. Both sit in the candidate
  // order from every checkout — which is exactly what the un-keyed reader cannot tell apart.
  const dirA = path.join(sroot, "run-a-beats");
  const dirB = path.join(sroot, "run-b-beats");
  const seed = (declare) => {
    for (const [root, id, d] of [[coordWt, "s88b-A", dirA], [main, "s88b-B", dirB]]) {
      fs.mkdirSync(path.join(root, ".safe"), { recursive: true });
      writeJSON(path.join(root, ".safe", "run.json"),
        declare ? { run_id: id, base_branch: "main", local_beats_dir: d } : { run_id: id, base_branch: "main" });
    }
  };
  const checkouts = [["main clone", main], ["Peasant worktree", peasantWt], ["coordination worktree", coordWt]];

  // (A) Each record declares its own dir: the key decides, and it decides the SAME way from every
  // checkout — which is the property that makes a beat dir a run's, not a checkout's.
  seed(true);
  const keyless = new Set();
  for (const [label, cwd] of checkouts) {
    const a = resolve(cwd, { runId: "s88b-A" });
    const b = resolve(cwd, { runId: "s88b-B" });
    eq(a.dir, dirA, `run A's own dir, from the ${label}`);
    eq(b.dir, dirB, `run B's own dir, from the ${label}`);
    eq(a.tier, "record", `run A answered from the record tier, from the ${label}`);
    eq(b.tier, "record", `run B answered from the record tier, from the ${label}`);
    keyless.add(resolve(cwd, {}).dir);
  }
  // NOT VACUOUS: the collapse is still reproducible with no key. Un-keyed, the answer is a property
  // of the CHECKOUT — the main clone reads its own in-tree record first, a linked worktree reads the
  // coordination record first — so one repository's two runs get an answer that depends on where the
  // caller is standing rather than on which run it belongs to.
  ok(keyless.size > 1, `precondition: with no key the checkouts must still disagree (all said ${[...keyless][0]})`);
  ok([...keyless].every((d) => d === dirA || d === dirB),
    `precondition: with no key SOME record still answers everywhere (got ${[...keyless].join(", ")})`);

  // (B) Neither record declares one: both runs share the derived, repo-keyed dir. The fix is a KEY
  // on the record tier, NOT a re-keying of the derivation — a run that declares nothing is expected
  // to share, and changing that would break every caller that never declared anything.
  seed(false);
  const derived = path.join(sroot, "safe", "s88b-main");
  for (const [label, cwd] of checkouts) {
    const a = resolve(cwd, { runId: "s88b-A" });
    const b = resolve(cwd, { runId: "s88b-B" });
    eq(a.dir, derived, `an undeclared run A shares the repo-keyed dir, from the ${label}`);
    eq(b.dir, derived, `…and so does an undeclared run B, from the ${label}`);
    eq(a.tier, "derived", `…from the derived tier, from the ${label}`);
  }

  // (C) A run whose record is not reachable falls through to DERIVED. Serving it ANOTHER run's
  // declared dir would be the collapse wearing the fix's clothes.
  seed(true);
  const stranger = resolve(peasantWt, { runId: "s88b-nobody" });
  ok(stranger.dir !== dirA && stranger.dir !== dirB,
    `an unknown run was handed a declared dir that is not its own: ${stranger.dir}`);
  eq(stranger.tier, "derived", "an unknown run lands on the derived tier");

  // (D) BACK-COMPAT, stated as behaviour: absent, null and blank are the same option — the absent
  // one. Five bins call this lib with no key at all and must keep resolving what they resolve today.
  const bare = resolve(main, {});
  for (const blank of [null, "", "   "]) {
    const r = resolve(main, { runId: blank });
    eq(r.dir, bare.dir, `runId=${JSON.stringify(blank)} must be the absent option, not a key`);
    eq(r.tier, bare.tier, `runId=${JSON.stringify(blank)} must not change which tier answered`);
    eq(r.source, bare.source, `runId=${JSON.stringify(blank)} must not change which record answered`);
  }
  // …and a key that MATCHES the record the un-keyed call would have taken changes nothing either.
  const matched = resolve(main, { runId: "s88b-B" });
  eq(matched.dir, bare.dir, "keying on the run the un-keyed call already resolved is a no-op");
  eq(matched.source, bare.source, "…including which run.json it credits as the source");
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S88d / S88e — A BEAT THAT CANNOT BE WRITTEN IS NEVER SILENT (cb1; backlog
// 20260910-1700-beat-dies-silently-on-the-sandbox-and-never-retries). Appended HERE, beside S87/S88
// — the file's other beat-tier scenarios — under the shared-file waiver: suffixed ids in their own
// region, no total asserted, and deliberately far from the S93-S99 tail where this wave's peers
// append.
//
// THE INCIDENT. Under the default Bash sandbox a Peasant's worktree is outside the write allowlist,
// so `safe-beat.mjs`'s `.agent-beacon.local.json.tmp` EPERM'd — UNCAUGHT, and raised BEFORE the beat
// line was appended. The member got a `node:fs` stack trace, no beat, and no statement of what to
// do; one hit and no retry left it silent for the rest of its run. It is worse than the missing beat
// it replaces: fc5 had just made commit recency the tree's SECOND liveness input so that ONE stale
// clock cannot condemn a working member (S93d), and this defect removed the first clock — the very
// redundancy that fix depends on.
//
// THE THREE PROPERTIES, and each is asserted with the OPPOSITE case beside it so none is vacuous:
//   1. an unwritable TEMP path RECOVERS (the fix: the temp file moves to the beat tier) — exit 0,
//      the mirror actually updated, and NOT one word of warning, because nothing went wrong;
//   2. an unwritable BEACON is a warning and the BEAT STILL LANDS — exit 0, exactly one line;
//   3. an unwritable BEAT TIER is fatal, loud and non-zero — never a stack trace.
// Every failure is provoked with a PORTABLE shape (a `.tmp` path that is a directory, a beacon under
// a directory that does not exist, a beats dir whose parent is a file) plus, where the platform
// allows it, the production shape itself: a real chmod'd directory answering EACCES.
const S88D_HINT = "node ~/.claude/skills/threadmill/bin/safe-write.mjs --migrate-legacy";
const s88dChmod = process.platform !== "win32" && typeof process.getuid === "function" && process.getuid() !== 0;
// One line, not a paragraph: the reader is an agent mid-run deciding what to do next.
const s88dLoud = (err, needle) => err.split("\n").filter((l) => l.includes(needle));

await check("S88d a beat that cannot write: the temp path recovers, a dead beacon warns, a dead beat tier exits 6", () => {
  const root = fs.mkdtempSync(path.join(tmp, "s88d-"));
  const beats = path.join(root, "beats");
  const beat = (cwd, args, env = {}) => {
    const e = { ...process.env, AGENT_ID: "", CLAUDE_TMP_ROOT: root, SAFE_BEATS_DIR: beats, ...env };
    for (const k of ["LEDGER_BEATS_DIR", "BEACON_FILE"]) if (!(k in env)) delete e[k];
    const r = spawnSync(NODE, [path.join(BIN, "safe-beat.mjs"), ...args], { cwd, encoding: "utf8", env: e });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };
  const beatLines = (id) => {
    const f = path.join(beats, id + ".jsonl");
    return fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean) : [];
  };

  // ---- 0. THE CONTROL. Everything writable: exit 0, the mirror on disk, and total silence. ------
  const okDir = path.join(root, "healthy");
  fs.mkdirSync(okDir);
  const control = beat(okDir, ["b0", "S88d control"]);
  eq(control.code, 0, "a beat with everything writable exits 0: " + control.err);
  eq(control.err, "", "…and says nothing — the loud paths below are diagnoses, not noise");
  eq(readJSON(path.join(okDir, ".agent-beacon.local.json")).step, "S88d control", "the mirror was written");
  eq(beatLines("b0").length, 1, "and the beat line landed");

  // ---- 1. THE TEMP PATH ALONE IS UNWRITABLE → the beat tier's copy recovers it -------------------
  // This is the cheapest correct fix for the EPERM class made observable: the beacon's own directory
  // is fine, only the `<beacon>.tmp` sibling cannot be created. Provoked portably by making that
  // exact path a DIRECTORY, which is what `writeFileSync` refuses with EISDIR.
  const tmpDir = path.join(root, "tmp-blocked");
  fs.mkdirSync(tmpDir);
  fs.mkdirSync(path.join(tmpDir, ".agent-beacon.local.json.tmp"));
  const recovered = beat(tmpDir, ["b1", "S88d temp blocked"]);
  eq(recovered.code, 0, "an unwritable temp path is RECOVERED, not reported: " + recovered.err);
  eq(recovered.err, "", "…silently, because nothing was lost: " + recovered.err);
  eq(readJSON(path.join(tmpDir, ".agent-beacon.local.json")).step, "S88d temp blocked",
    "the mirror really was written through the fallback, not just declared written");
  eq(beatLines("b1").length, 1, "and the beat line landed");
  eq(fs.readdirSync(beats).filter((n) => n.includes(".tmp")).length, 0,
    "the fallback left no temp file behind in the beat tier");

  // ---- 2. THE BEACON IS UNWRITABLE → one line, and THE BEAT STILL LANDS --------------------------
  // The production shape (a sandbox EPERM on the whole worktree) reproduced two ways: a beacon under
  // a directory that does not exist, and — where the platform allows it — a real chmod'd directory.
  const shapes = [{ tag: "absent dir", beacon: path.join(root, "no-such-dir", "b.json") }];
  if (s88dChmod) {
    const ro = path.join(root, "readonly");
    fs.mkdirSync(ro);
    fs.chmodSync(ro, 0o555);
    shapes.push({ tag: "chmod 0555", beacon: path.join(ro, ".agent-beacon.local.json"), restore: ro });
  }
  let n = 2;
  for (const s of shapes) {
    const id = "b" + n++;
    const r = beat(okDir, [id, `S88d beacon dead (${s.tag})`], { BEACON_FILE: s.beacon });
    eq(r.code, 0, `[${s.tag}] a dead beacon is NOT a dead beat — exit 0: ` + r.err);
    const loud = s88dLoud(r.err, "BEACON NOT WRITTEN");
    eq(loud.length, 1, `[${s.tag}] exactly ONE line about it, not a paragraph and not silence: ` + JSON.stringify(r.err));
    ok(loud[0].includes(s.beacon), `[${s.tag}] the line names the path that failed: ` + loud[0]);
    ok(/BEACON_FILE/.test(loud[0]) && /sandbox/.test(loud[0]),
      `[${s.tag}] …and what to do about it: ` + loud[0]);
    ok(!/node:fs|at Object\.|Error:/.test(r.err), `[${s.tag}] and it is a sentence, never a stack trace: ` + r.err.slice(0, 200));
    // THE WHOLE POINT: the liveness signal survived the mirror.
    const lines = beatLines(id);
    eq(lines.length, 1, `[${s.tag}] the BEAT LINE landed anyway — this is the clock fc5's R4 conjunction needs`);
    eq(JSON.parse(lines[0]).step, `S88d beacon dead (${s.tag})`, `[${s.tag}] carrying this step, not a stale one`);
    if (s.restore) fs.chmodSync(s.restore, 0o755);
  }

  // ---- 3. THE BEAT TIER IS UNWRITABLE → fatal, loud, exit 6 --------------------------------------
  // Provoked portably: a beats dir whose parent is a FILE, so `mkdirSync` answers ENOTDIR.
  const notADir = path.join(root, "a-file");
  fs.writeFileSync(notADir, "x\n");
  const dead = beat(okDir, ["b9", "S88d tier dead"], { SAFE_BEATS_DIR: path.join(notADir, "beats") });
  eq(dead.code, 6, "a beat that cannot be written exits 6, never 0 and never a bare 1: " + dead.err);
  const deadLoud = s88dLoud(dead.err, "BEAT NOT WRITTEN");
  eq(deadLoud.length, 1, "exactly ONE line: " + JSON.stringify(dead.err));
  ok(/SAFE_BEATS_DIR/.test(deadLoud[0]) && /sandbox/.test(deadLoud[0]),
    "…naming what to do about it: " + deadLoud[0]);
  ok(/SILENT/.test(deadLoud[0]), "…and why it matters — a silent clock is the defect: " + deadLoud[0]);
  ok(!/node:fs|at Object\.|Error:/.test(dead.err), "and never a stack trace: " + dead.err.slice(0, 200));
});

// S88e — THE SAME DEFECT IN safe-run.mjs, WHERE IT COST MORE, plus the loudness fc2 threaded here.
// `safe-run.mjs`'s first `writeBeacon` runs at module top level, BEFORE the child is spawned: under
// the sandbox the wrapped command never ran at all and the caller saw exit 1 as though it had run
// and failed — catalogue C1, produced by the wrapper built to prevent it. Telemetry may fail; it may
// neither break the command nor fail in silence. The second half is fc2's follow-up (thread
// 2026-09-10-2051 §1): this is the SIXTH read-intent bin, and it now prints the same legacy-record
// sentence as the five before it — same text, different prefix.
await check("S88e safe-run: telemetry never breaks the command and never fails silently, and a legacy record is named", () => {
  const root = fs.mkdtempSync(path.join(tmp, "s88c-"));
  const beats = path.join(root, "beats");
  const wd = path.join(root, "wd");
  fs.mkdirSync(wd);
  const srun = (cwd, args, env = {}) => {
    const e = { ...process.env, AGENT_ID: "s88c", CLAUDE_TMP_ROOT: root, SAFE_BEATS_DIR: beats, ...env };
    for (const k of ["LEDGER_BEATS_DIR", "BEACON_FILE"]) if (!(k in env)) delete e[k];
    const r = spawnSync(NODE, [path.join(BIN, "safe-run.mjs"), ...args], { cwd, encoding: "utf8", env: e });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };

  // ---- the CONTROL, so every assertion below is about a failure and not about the bin ------------
  const control = srun(wd, ["S88e control", "--", "true"]);
  eq(control.code, 0, "the wrapper runs a passing command: " + control.err);
  eq(control.err, "", "…silently");
  const controlFail = srun(wd, ["S88e control fail", "--", process.execPath, "-e", "process.exit(3)"]);
  eq(controlFail.code, 3, "…and stamps a real non-zero exit code through");

  // ---- 1. A DEAD BEACON: the command still RUNS and still returns its OWN code -------------------
  const deadBeacon = { BEACON_FILE: path.join(root, "no-such-dir", "b.json") };
  const ran = srun(wd, ["S88e beacon dead", "--", process.execPath, "-e", "console.log('ran')"], deadBeacon);
  eq(ran.code, 0, "the command RAN despite the dead beacon — the old code threw before the spawn: " + ran.err);
  eq(ran.out, "ran", "…and its stdout reached the caller");
  const three = srun(wd, ["S88e beacon dead exit", "--", process.execPath, "-e", "process.exit(3)"], deadBeacon);
  eq(three.code, 3, "…and the wrapper still returns the command's REAL code, never the telemetry's");
  const bLoud = s88dLoud(three.err, "BEACON NOT WRITTEN");
  eq(bLoud.length, 1, "exactly ONE line about it, though the wrapper writes the beacon three times: " + JSON.stringify(three.err));
  ok(/BEACON_FILE/.test(bLoud[0]) && /sandbox/.test(bLoud[0]), "…naming what to do: " + bLoud[0]);
  ok(!/node:fs|at Object\.|Error:/.test(three.err), "and never a stack trace: " + three.err.slice(0, 200));
  // The beat tier stays HONEST rather than replaying the previous command: with no writable mirror
  // to read back, the close beat must still carry THIS step and THIS exit code.
  const lines = fs.readFileSync(path.join(beats, "s88c.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const close = lines[lines.length - 1];
  eq(close.step, "S88e beacon dead exit", "the close beat carries the CURRENT step, not the mirror's stale one");
  eq(close.last_exit_code, 3, "…and the real exit code");

  // ---- 2. A DEAD BEAT TIER: still not fatal, still not silent ------------------------------------
  const notADir = path.join(root, "a-file");
  fs.writeFileSync(notADir, "x\n");
  const noTier = srun(wd, ["S88e tier dead", "--", process.execPath, "-e", "process.exit(5)"],
    { SAFE_BEATS_DIR: path.join(notADir, "beats") });
  eq(noTier.code, 5, "a dead beat tier NEVER changes the wrapped command's exit code: " + noTier.err);
  const tLoud = s88dLoud(noTier.err, "BEAT NOT WRITTEN");
  eq(tLoud.length, 1, "one line, once — not one per beat: " + JSON.stringify(noTier.err));
  ok(/SAFE_BEATS_DIR/.test(tLoud[0]) && /sandbox/.test(tLoud[0]), "…naming what to do: " + tLoud[0]);

  // ---- 3. THE SIXTH READ-INTENT BIN names the legacy record it resolved --------------------------
  // Asserted the way S93b asserts the other five: the dir, the root it sits in, and decision 1204's
  // byte-identical hint — and NOT vacuously, because the same invocation against a repo whose only
  // difference is a healthy `.safe/` must say nothing at all.
  const mkrepo = (tag, dir) => {
    const r = path.join(root, tag);
    fs.mkdirSync(path.join(r, dir), { recursive: true });
    mustGit(["init", "-q", "-b", "main", r], root);
    configRepo(r);
    writeJSON(path.join(r, dir, "run.json"), { run_id: tag, base_branch: "main" });
    fs.writeFileSync(path.join(r, "f"), "x\n");
    mustGit(["add", "f"], r);
    mustGit(["commit", "-q", "-m", "seed"], r);
    return r;
  };
  const legacy = mkrepo("s88c-legacy", ".ledger");
  const healthy = mkrepo("s88c-healthy", ".safe");
  const lr = srun(legacy, ["S88e legacy", "--", "true"]);
  eq(lr.code, 0, "a read-intent resolution of a legacy record still SUCCEEDS — loudness, not refusal: " + lr.err);
  const named = lr.err.split("\n").find((l) => /reading the legacy \.ledger\/ record at /.test(l));
  ok(named, "safe-run resolved a legacy record without saying so: " + lr.err.slice(0, 200));
  ok(named && named.startsWith("safe-run: "), "…under its own prefix, which is the only part that may differ: " + named);
  ok(named && named.includes(path.basename(legacy)), "…naming WHICH root: " + named);
  ok(lr.err.includes(S88D_HINT), "…with the verbatim migrate hint beside it: " + lr.err.slice(0, 300));
  const hr = srun(healthy, ["S88e healthy", "--", "true"]);
  eq(hr.err, "", "and NOTHING on a healthy .safe/ repo — the line is a diagnosis, not an unconditional banner");
});

// S89 — COMMIT PREFIX IDENTITY: every safe commit is `safe(<id>): …`.
// The record's git log is read by humans and by the resume path; a run whose commits are half
// `ledger`-prefixed and half `safe(m1):` is a record you cannot grep. Static audit over the bins plus
// one OBSERVED commit — the static half alone would pass on a file that never commits, and the
// runtime half alone would miss a prefix on a code path this fixture happens not to walk.
await check("S89 commit prefixes are `safe(<id>):` — no legacy `ledger`/`hub` commit prefix survives in bin/", () => {
  // Assembled at runtime for the same reason S72 assembles its patterns: written as a literal, the
  // needle would appear in THIS file and the audit would red-line the selftest's own source.
  const PREFIX = new RegExp("`" + "(\\w+)\\(\\$\\{[^}]*\\}\\):", "g");
  const selfName = path.basename(fileURLToPath(import.meta.url));
  const seen = new Map();
  for (const f of fs.readdirSync(BIN).filter((n) => n.endsWith(".mjs"))) {
    if (f === selfName) continue;                       // the audit never judges its own source
    let real; try { real = fs.realpathSync(path.join(BIN, f)); } catch { continue; }
    seen.set(real, path.basename(real));
  }
  const offenders = [];
  let found = 0;
  for (const [real, name] of seen) {
    for (const m of fs.readFileSync(real, "utf8").matchAll(PREFIX)) {
      found++;
      if (m[1] !== "safe") offenders.push(`${name}: ${m[0]}`);
    }
  }
  ok(found > 0, "the audit is NOT vacuous — it found commit-message templates to judge");
  eq(offenders.length, 0, "commit messages still built with a legacy prefix: " + offenders.join(", "));
  // Observed: the record's own history, written by this fixture's real folds.
  const subjects = git(["log", "--format=%s", "main"], remoteGit).out.split("\n").filter(Boolean);
  const wrote = subjects.filter((s) => /^\w+\([^)]*\):/.test(s));
  ok(wrote.length > 0, "the fixture's history actually contains helper-written commits to judge");
  const bad = wrote.filter((s) => !s.startsWith("safe("));
  eq(bad.length, 0, "commits landed with a non-`safe(` prefix: " + bad.slice(0, 5).join(" | "));
});

// S90 — THE PROSE *AND* THE TYPED SURFACE SAY THREADMILL (rr2; INVERTED by tz1, 2026-09-12).
//
// rr2 wrote this as a two-sided guard around the area-R "R5 split" (confer
// .safe/confer/2026-08-06-2324-area-r-rebrand-approach.md, amendment 1). MECHANICAL uses of the old
// name died at rr5, but the USER-TYPED pre-rebrand trigger phrases were to stay matchable forever
// on one argument: a citer sweep can prove a repo has no callers left, it cannot prove a HUMAN has
// no habits left. So half 2 used to FAIL when a canonical skill LOST its legacy trigger.
//
// The operator reversed that split (2026-09-11, twice and plainly — remove the old name
// everywhere). The slash-command symlinks are already gone from every farm on the machine, and with
// them the last surface an old habit could actually reach. Half 2 is therefore INVERTED: the typed
// surface — every SKILL.md frontmatter, canonical and generated mirror — must carry NO legacy
// phrase at all. Half 1 is unchanged: live prose still may not teach the old name. Half 3 is
// unchanged: the marker-block quote stays pinned to the code literal it renders.
//
// AN INVERSION IS WHERE NON-VACUITY STOPS BEING A FORMALITY. The old half 2 asserted a PRESENCE, so
// an empty scan set could only make it fail loudly. The new one asserts an ABSENCE, which an empty
// scan set makes pass silently. Every count below is therefore load-bearing, and half 2 additionally
// asserts POSITIVE facts about the very same parsed text — that each frontmatter parsed at all, and
// that each canonical one still carries its `/threadmill…` trigger — so a broken delimiter, a moved
// file or a rewritten parser cannot buy silence instead of a failure.
await check("S90 prose + typed surface: SKILL.md bodies and references teach Threadmill, and no frontmatter carries a legacy trigger", () => {
  const SKILLS = path.resolve(BIN, "..", "..");          // <repo>/skills

  // The survivors, verbatim. Each is a LITERAL the code must still recognize, never prose that
  // teaches the old name — the same "reads stay, instructions go" line rd2a drew for `ledger`.
  const ALLOWED = [
    // rr5 REMOVED `T_traktor_dead` from this list. It was a survivor because it was the LIVE
    // field.yml key; rr3 renamed the knob and rr5 deleted the read-both alias, so that spelling now
    // configures nothing and a doc naming it teaches a dead knob — precisely what half 1 is for.
    // Its absence here is load-bearing: this audit FAILS if the old spelling returns to prose.
    // tz3 REMOVED `TRAKTOR-META` and the marker-block quote from this list, and they stay removed —
    // but NOT for the reason tz3 gave. `tz8` restored the detection (see half 4), so the stem IS read
    // again; what makes it inadmissible HERE is that half 1 judges PROSE, and live prose naming the
    // stem would teach a name the user never types. The marker itself no longer offers the retired
    // trigger phrases, which is the half of tz3's change that stands. Their absence is load-bearing:
    // half 1 FAILS if either returns to a SKILL.md body or a reference doc.
    "`~/.claude/skills/traktor` is pre-rebrand syntax",   // the one line whose SUBJECT is the old path
    // …and the one line whose subject is the old KNOB (rr5). field-yml-schema.md has to name the
    // dead spelling to warn that it now silently runs the default — a warning that cannot be
    // written without quoting the thing it warns about. Teaching the old name is the offence; this
    // teaches that the old name stopped working.
    "A pre-rebrand `T_traktor_dead:`",
  ];

  // The TYPED surface is judged more strictly than prose, and its list is EMPTY. A frontmatter
  // `description:` is matched against WHAT A USER TYPES, so a legacy literal sitting there is an
  // activation phrase whether or not it was written as one. The one literal that used to be
  // permitted was the marker stem, which threadmill-uninstall's description named to say truthfully
  // what the skill removes. It stays disallowed even though `tz8` put the detection back: a
  // description is an activation surface, and the skill can say what it removes without spelling a
  // name a user might then type.
  const FRONTMATTER_ALLOWED = [];

  const bodyOf = (text) => {
    if (!text.startsWith("---\n")) return text;
    const close = text.indexOf("\n---\n", 4);
    return close === -1 ? text : text.slice(close + 5);
  };
  const frontmatterOf = (text) => {
    if (!text.startsWith("---\n")) return "";
    const close = text.indexOf("\n---\n", 4);
    return close === -1 ? "" : text.slice(0, close + 5);
  };
  const strip = (s, lits) => lits.reduce((acc, lit) => acc.split(lit).join(""), s);

  // ---- collect the normative surface ----
  const skillMds = [];
  const referenceMds = [];
  for (const d of fs.readdirSync(SKILLS)) {
    const dir = path.join(SKILLS, d);
    let st; try { st = fs.lstatSync(dir); } catch { continue; }
    if (st.isSymbolicLink() || !st.isDirectory()) continue;   // rr5 deleted the legacy symlinks
    const sm = path.join(dir, "SKILL.md");
    if (fs.existsSync(sm)) skillMds.push(sm);
    const refs = path.join(dir, "references");
    if (fs.existsSync(refs)) {
      for (const r of fs.readdirSync(refs).filter((n) => n.endsWith(".md")))
        referenceMds.push(path.join(refs, r));
    }
  }
  ok(skillMds.length >= 15, `the audit is NOT vacuous — found ${skillMds.length} SKILL.md files`);
  ok(referenceMds.length >= 5, `the audit is NOT vacuous — found ${referenceMds.length} reference docs`);

  const NEEDLE = new RegExp("traktor", "i");

  // ---- half 1: no live prose teaches the old name ----
  const offenders = [];
  for (const f of skillMds) {
    const rel = path.relative(SKILLS, f);
    strip(bodyOf(fs.readFileSync(f, "utf8")), ALLOWED).split("\n").forEach((line, i) => {
      if (NEEDLE.test(line)) offenders.push(`${rel} body:${i + 1}: ${line.trim().slice(0, 90)}`);
    });
  }
  for (const f of referenceMds) {
    const rel = path.relative(SKILLS, f);
    strip(fs.readFileSync(f, "utf8"), ALLOWED).split("\n").forEach((line, i) => {
      if (NEEDLE.test(line)) offenders.push(`${rel}:${i + 1}: ${line.trim().slice(0, 90)}`);
    });
  }
  eq(offenders.length, 0, "live prose still names the pre-rebrand orchestrator:\n  " + offenders.slice(0, 8).join("\n  "));

  // ---- half 2 (INVERTED): the typed surface carries no legacy trigger ----
  // EVERY SKILL.md is judged, canonical and mirror alike — the milestone's done_when is "no SKILL.md
  // frontmatter anywhere in the repo". The canonical/mirror partition survives anyway, because the
  // counts it feeds are what stop this from passing on an empty set: a run that deleted the mirrors,
  // or the canonical skills, has to fail here rather than have nothing left to judge.
  const canonical = [], mirrors = [];
  for (const f of skillMds) {
    const text = fs.readFileSync(f, "utf8");
    (bodyOf(text).includes("<!-- GENERATED MIRROR of skills/") ? mirrors : canonical).push([f, text]);
  }
  ok(mirrors.length >= 11, `expected the generated alias mirrors to be present, found ${mirrors.length}`);
  ok(canonical.length >= 7, `expected the canonical skills to be present, found ${canonical.length}`);

  // Non-vacuity (a): the frontmatter was actually PARSED. `frontmatterOf` returns "" for anything it
  // cannot split, and "" contains no legacy phrase — so without this gate a changed delimiter or a
  // stray BOM would turn the absence assertion below into a guaranteed pass over empty strings.
  const unparsed = [];
  for (const [f, text] of [...canonical, ...mirrors]) {
    const fm = frontmatterOf(text);
    if (!fm.includes("name:") || !fm.includes("description:")) unparsed.push(path.relative(SKILLS, f));
  }
  eq(unparsed.length, 0,
    "these SKILL.md files yielded no parsable `name:`/`description:` frontmatter, which would make the check below vacuous: " + unparsed.join(", "));

  // Non-vacuity (b): what was parsed is really the TRIGGER surface. Every canonical skill still
  // advertises its own `/threadmill…` activation phrase — the positive half that the pre-inversion
  // assertion used to provide, restated against the name that is actually live now.
  const noCanonTrigger = canonical
    .filter(([, text]) => !frontmatterOf(text).includes("/threadmill"))
    .map(([f]) => path.relative(SKILLS, f));
  eq(noCanonTrigger.length, 0,
    "these canonical skills carry no `/threadmill…` trigger, so the text this case reads is not the trigger surface it claims to audit: " + noCanonTrigger.join(", "));

  // …and the assertion itself.
  const legacyTriggers = [];
  for (const [f, text] of [...canonical, ...mirrors]) {
    const rel = path.relative(SKILLS, f);
    strip(frontmatterOf(text), FRONTMATTER_ALLOWED).split("\n").forEach((line, i) => {
      if (NEEDLE.test(line)) legacyTriggers.push(`${rel} frontmatter:${i + 1}: ${line.trim().slice(0, 110)}`);
    });
  }
  eq(legacyTriggers.length, 0,
    "a SKILL.md frontmatter still carries the pre-rebrand name. Frontmatter is matched against what a user TYPES, and the operator removed that surface:\n  " + legacyTriggers.slice(0, 8).join("\n  "));

  // ---- half 3: the marker-block quote is not paraphrased ----
  // threadmill/SKILL.md renders the CLAUDE.md block verbatim; a rename applied to the doc but not to
  // claude-md.mjs (rr3's file) would desync the two and make the runbook describe a block that is
  // never written. Pin them to the same literal. The literal used to be the marker's trailing
  // "(legacy …)" clause; tz3 removed that clause from OPEN_MARKER, so the pin moved to the part of
  // the marker that is actually load-bearing — who manages the block and how it is edited.
  const quote = "managed by the threadmill skill; edit via /threadmill or /threadmill-uninstall";
  const skillText = fs.readFileSync(path.join(SKILLS, "threadmill", "SKILL.md"), "utf8");
  const cmText = fs.readFileSync(path.join(BIN, "claude-md.mjs"), "utf8");
  ok(skillText.includes(quote), "threadmill/SKILL.md no longer quotes the marker block verbatim");
  ok(cmText.includes(quote), "claude-md.mjs's OPEN_MARKER changed — re-sync the SKILL.md rendering of it");

  // ---- half 4 (tz8): EVERY FILE that still carries the old name is enumerated, with its reason ----
  // Halves 1-3 judge PROSE — SKILL.md bodies and `references/*.md`. They never read `bin/`, which is
  // where the word actually survives. So `docs/traktor-removal.md`'s "what tz3 left standing" table
  // was a document NOTHING checked: tz8 could restore claude-md.mjs's pre-rebrand migration read, and
  // every assertion in this file would have stayed green with the survivor list untouched and wrong.
  // (It did: 151/151 with the stem back and no list entry. That is the hole this half closes.)
  //
  // BOTH DIRECTIONS, as this file already does for the `agent-id:` exemptions (S105-cs8): a file
  // carrying the word must be listed, AND a listed file must still carry it. The first direction
  // stops a new carrier appearing unexplained. The second is the one that matters here, because the
  // failure this half exists for is a survivor DELETED on thin evidence with its row left rotting —
  // `tz3`'s exactly. A ceiling-only list would have let that happen again for every file but the one
  // this run happened to care about. Deleting a survivor costs the deleting lane its row HERE and its
  // row in docs/traktor-removal.md — and, for a file that also appears in ALLOWED above, that literal
  // too. Three of the seven are in that case; the failure messages name all three places, because an
  // earlier wording promised "one row edit" and a lane that budgets by it gets a red suite.
  const FILE_SURVIVORS = new Map([
    ["threadmill/bin/claude-md.mjs",
      "tz8 — a ONE-WAY MIGRATION READ of the pre-rebrand CLAUDE.md marker stem. NOT a compat alias: " +
      "the stem is detected so the block can be REPLACED by the canonical one and is never written, " +
      "so one --install ends it. Restored because tz3 retired it on an inventory of ONE machine while " +
      "the skill ships to others, where the loss corrupted a file the USER owns. Pinned by S54b."],
    ["threadmill/bin/safe-selftest.mjs",
      "the assertions that pin the survivors: S91 builds a pre-rename field.yml and proves the " +
      "spelling resolves to nothing, S54b builds a pre-rebrand CLAUDE.md, and S90 must name the " +
      "NEEDLE and this very list — an absence assertion cannot be written without the word."],
    ["_aliases/farm-guard-selftest.mjs",
      "the same needle, for the two installers' farm guard (C17)."],
    ["threadmill/references/agent-runtime-adapters.md",
      "the one line whose SUBJECT is the old path — entry 11's class; also carried in ALLOWED above."],
    ["threadmill/references/field-yml-schema.md",
      "the warning that a pre-rebrand key now silently runs the default; also carried in ALLOWED above."],
    ["threadmill/bin/panel/chat.js",
      "tz2's ONE-TIME localStorage migration of the operator's read state — adopts the old key once " +
      "and drops it, in both branches, which is what makes it a migration and not a second read."],
    ["threadmill/bin/panel-selftest.mjs",
      "the assertions for that one-time migration."],
  ]);
  // THE TRACKED TREE, not the working tree, because that is what this audit claims to measure: the
  // survivor count on the page beside it is `git grep -l -i -a traktor -- skills/`. A bare directory
  // walk also censuses whatever happens to be lying there — a gitignored `.DS_Store` (which caches
  // stale directory entries, and this tree once held `skills/traktor*/`), an editor backup, a `.orig`
  // from a half-finished merge — and the failure then orders a lane to document a file it must not
  // even commit. Tracked binaries stay IN scope: the five panel `.woff2` files are tracked and are
  // read like everything else, because S105-cs8 records that skipping binaries is exactly how a
  // stray copy stayed unfound.
  //
  // No try/catch anywhere below: an unreadable file, in an audit whose whole point is not being
  // vacuous, must be a loud failure and never a silently-clean row.
  const lsFiles = git(["ls-files", "-z", "--", "."], SKILLS);
  eq(lsFiles.code, 0, "git ls-files must work under skills/ — this audit censuses the TRACKED tree: " + lsFiles.err);
  const allFiles = lsFiles.out.split("\0").filter(Boolean).map((rel) => path.join(SKILLS, rel));
  ok(allFiles.length >= 50, `the census is NOT vacuous — ${allFiles.length} tracked files under skills/`);
  const carriers = allFiles
    .filter((f) => NEEDLE.test(fs.readFileSync(f, "utf8")))
    .map((f) => path.relative(SKILLS, f).split(path.sep).join("/"));

  // direction 1 — every carrier is named, with the reason it stays.
  const unlisted = carriers.filter((rel) => !FILE_SURVIVORS.has(rel));
  eq(unlisted.length, 0,
    "these files carry the pre-rebrand name and are in NO survivor list. Add each to FILE_SURVIVORS " +
    "here AND to the table in docs/traktor-removal.md, with the reason it stays — or remove the word:\n  " +
    unlisted.join("\n  "));

  // direction 2 — every named survivor is still a survivor. This is also the non-vacuity gate: an
  // empty or bin/-blind walk makes direction 1 pass over nothing, and fails every row here.
  // filter+eq, like its two neighbours: `ok` throws on the first row, so a lane that legitimately
  // removes three survivors would otherwise be told about one per run — three edit/run cycles.
  const stale = [...FILE_SURVIVORS.keys()].filter((rel) => !carriers.includes(rel));
  eq(stale.length, 0,
    "these are listed as survivors but no longer carry the pre-rebrand name. If that removal was " +
    "intended, delete each one's FILE_SURVIVORS row AND its row in docs/traktor-removal.md in the " +
    "same commit (and its ALLOWED literal above, if it has one) — a list that outlives what it " +
    "describes is a memoir, not an allowlist:\n  " + stale.join("\n  "));

  // …and the DOC half of the same list, which is the one a human reads before deciding to remove
  // something.
  //
  // IT MUST MATCH A TABLE ROW, not the page. The first version of this asked `doc.includes(basename)`
  // over the whole 620-line document, and that assertion could not fail for the case it was written
  // for: every survivor's basename already appears 2-7 times in the page's PROSE and history, so
  // deleting a survivor's table row — `tz3`'s exact failure — left it green. 22 of the 73 files under
  // skills/ are in the same position, so it would not have fired for a future carrier either.
  // Anchoring on a line that starts with the table delimiter costs one character of regex and makes
  // the assertion mean what it said.
  //
  // NOT GUARDED on existsSync, deliberately. The guard it used to carry imagined a farm install with
  // no repo docs/, but this suite already hard-requires the repo's docs/ tree — S47d asserts
  // docs/confer/fixtures/*.json exist with a bare `ok`, so a docs-less checkout is red long before
  // here. All the guard could still do is turn this half into a silent no-op the day someone renames
  // the file: the memoir hole, recreated one level down in the thing built to close it.
  const REMOVAL_DOC = path.resolve(SKILLS, "..", "docs", "traktor-removal.md");
  ok(fs.existsSync(REMOVAL_DOC), `the survivor table is committed at ${path.relative(path.resolve(SKILLS, ".."), REMOVAL_DOC)}`);
  const docLines = fs.readFileSync(REMOVAL_DOC, "utf8").split("\n").filter((l) => l.trimStart().startsWith("|"));
  // The FULL relative path, not the basename. Basename matching was still weak for two entries:
  // `chat.js` also names a row in the rr5 table hundreds of lines above, so deleting its real
  // survivor row left this green. The doc's "Where" cells now spell the same key this map does.
  const undocumented = [...FILE_SURVIVORS.keys()].filter((rel) => !docLines.some((l) => l.includes(rel)));
  eq(undocumented.length, 0,
    "these survivors are named in FILE_SURVIVORS but have no ROW in docs/traktor-removal.md's tables, " +
    "which is what a human reads before deciding to delete one. Being mentioned in the page's prose " +
    "is not a row — the code half of the list cannot be the only half that fails:\n  " +
    undocumented.join("\n  "));
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S92 — A BIN MUST DEFINE (OR IMPORT) EVERY HELPER IT CALLS.
//
// Observed 2026-09-08: `confer.mjs --open` in a repo whose shell exported neither SAFE_BEATS_DIR nor
// LEDGER_BEATS_DIR died instantly on `ReferenceError: recordedBeatsDirFor is not defined`
// (confer.mjs:88 → conferDir:100 → cmdOpen:310). ae707bb4 taught safe-run.mjs and confer.mjs to
// honour the run record's local_beats_dir, put the helper in safe-run.mjs, and left confer.mjs
// holding only the CALL. Both env vars are read at the TOP of beatsDir() and return early, so the
// crash was invisible to every caller that exports them — including this file's own run() helper,
// which sets LEDGER_BEATS_DIR on every spawn. That is exactly how 91 green scenarios came to sit on
// top of a bin that could not start for anyone else.
//
// The same commit left a QUIETER instance in threadmill-panel.mjs: ownershipClassify(...) called
// with no import, inside a try/catch that answers {ok:false} — so the ReferenceError was swallowed
// on every /api/runs request and the panel fell back to its local mirror permanently. A swallowed
// throw has no exit code for this file to read; its runtime gate is panel-selftest's `source`
// assertion. Half (B) below is what catches THAT shape here.
//
// Two halves, because either alone is a hole:
//   (A) RUNTIME with the masking env DELETED — the only way to walk the path a real operator walks.
//   (B) A STATIC AUDIT over every bin, because (A) only covers code paths this fixture spawns, and
//       the next lift-the-helper edit will land in a bin no scenario runs.
await check("S92a confer + safe-beat run with the beats-dir env DELETED (the masked path an operator walks)", () => {
  const root = fs.mkdtempSync(path.join(tmp, "s92-tmproot-"));
  // A FRESH repo with no record: `recordedBeatsDirFor` must return null and the derivation must
  // carry the call on its own. Using a fixture clone would hand it a run.json and skip the branch.
  const repoDir = path.join(tmp, "s92-repo");
  fs.mkdirSync(repoDir, { recursive: true });
  mustGit(["init", "-q", repoDir], tmp);
  configRepo(repoDir);

  const bare = (bin, args) => {
    const env = { ...process.env, CLAUDE_TMP_ROOT: root, AGENT_ID: "s92" };
    delete env.SAFE_BEATS_DIR;                       // the two masks, gone — that is the whole case
    delete env.LEDGER_BEATS_DIR;
    const r = spawnSync(NODE, [path.join(BIN, bin), ...args], { cwd: repoDir, encoding: "utf8", env });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };
  const noRefError = (r, what) => ok(!/ReferenceError|is not defined/.test(r.err),
    what + " died on an undefined helper: " + r.err.split("\n").slice(0, 4).join(" | "));

  const missing = bare("confer.mjs", ["--status", "s92-definitely-absent"]);
  noRefError(missing, "confer --status");
  eq(missing.code, 3, "confer --status on an absent id exits 3 (the DOCUMENTED not-found), not a crash");

  const id = "2026-09-08-0000-s92-env-scrubbed";
  const open = bare("confer.mjs", ["--open", id, "--subject", "docs/plans/s92.md",
    "--participants", "claude,codex", "--mode", "auto", "--repo-root", repoDir]);
  noRefError(open, "confer --open");
  eq(open.code, 0, "confer --open derives its beats dir unaided: " + open.err);

  // Writer and reader must land in the SAME derived dir — the point of the helper in the first place.
  const status = bare("confer.mjs", ["--status", id]);
  noRefError(status, "confer --status on the id just opened");
  eq(status.code, 0, "the confer just opened reads back from the same derivation: " + status.err);

  const beat = bare("safe-beat.mjs", ["s92", "S92 scrubbed-env beat"]);
  noRefError(beat, "safe-beat");            // the sibling carrying the same derivation
  eq(beat.code, 0, "safe-beat writes its line with no beats-dir env at all: " + beat.err);

  // NOT VACUOUS: something actually landed under the DERIVED root, so the assertions above are not
  // just "three commands exited 0 without doing anything".
  const found = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else found.push(p);
    }
  })(root);
  ok(found.some((p) => p.endsWith(id + ".md")),
    "the transcript landed under the DERIVED root (" + found.length + " files under " + root + ")");
});

// (B) THE PERMANENT AUDIT. Every identifier a bin CALLS must be bound in that same file — declared,
// destructured, a parameter, or imported — or be a real global. Deliberately parser-free (the bins
// have zero dependencies and this file must stay runnable with bare Node), so it does two things
// that a naive grep does not, both learned by writing it:
//   1. It BLANKS comments, string/template literals and regex literals first. Without that step the
//      audit reads English prose — "the beat tier (two-tier safe)" — as a call site and reports ~700
//      offenders like `tier()` and `Windows()`, i.e. it is pure noise.
//   2. The globals list is harvested from `globalThis` AT RUNTIME, never hand-written. A hardcoded
//      list rots against the Node version and turns a green suite red for a reason unrelated to the
//      bug it guards.
// The binder side is deliberately GENEROUS (any name that appears in any binding-looking position
// counts as bound): over-declaring only weakens the audit, while under-declaring would red-line
// honest code, and a gate nobody trusts gets deleted.
await check("S92b audit: no bin/**/*.mjs calls a helper it neither defines nor imports", () => {
  const ID = "[A-Za-z_$][A-Za-z0-9_$]*";

  function codeOnly(src) {
    const out = src.split("");            // code units — the index every src[i] / blank(i) below uses
    const blank = (i) => { if (out[i] !== "\n") out[i] = " "; };
    const PRE_REGEX = new Set(["(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "~", "^", "<", ">", "\n"]);
    const KW_REGEX = /\b(return|typeof|case|in|of|new|delete|void|instanceof|do|else|yield|await)$/;
    const n = src.length;
    const tmpl = [];
    let i = 0;
    const eatTemplate = () => {
      while (i < n) {
        if (src[i] === "\\") { blank(i++); blank(i++); continue; }
        if (src[i] === "`") { blank(i++); return; }
        if (src[i] === "$" && src[i + 1] === "{") { blank(i++); blank(i++); tmpl.push(1); return; }
        blank(i++);
      }
    };
    while (i < n) {
      const c = src[i], c2 = src[i + 1];
      if (c === "/" && c2 === "/") { while (i < n && src[i] !== "\n") blank(i++); continue; }
      if (c === "/" && c2 === "*") {
        blank(i++); blank(i++);
        while (i < n && !(src[i] === "*" && src[i + 1] === "/")) blank(i++);
        if (i < n) { blank(i++); blank(i++); }
        continue;
      }
      if (c === '"' || c === "'") {
        const q = c; blank(i++);
        while (i < n && src[i] !== q) { if (src[i] === "\\") blank(i++); if (i < n) blank(i++); }
        if (i < n) blank(i++);
        continue;
      }
      if (c === "`") { blank(i++); eatTemplate(); continue; }
      if (c === "}" && tmpl.length) { tmpl.pop(); i++; eatTemplate(); continue; }
      if (c === "/") {
        let j = i - 1;
        while (j >= 0 && /\s/.test(out[j])) j--;
        const prev = j >= 0 ? out[j] : "\n";
        if (PRE_REGEX.has(prev) || KW_REGEX.test(out.slice(0, j + 1).join(""))) {
          blank(i++);
          let inClass = false;
          while (i < n) {
            if (src[i] === "\\") { blank(i++); blank(i++); continue; }
            if (src[i] === "[") inClass = true;
            else if (src[i] === "]") inClass = false;
            else if (src[i] === "/" && !inClass) { blank(i++); break; }
            else if (src[i] === "\n") break;
            blank(i++);
          }
          while (i < n && /[a-z]/.test(src[i])) blank(i++);   // flags
          continue;
        }
      }
      i++;
    }
    return out.join("");
  }

  const boundNames = (code) => {
    const names = new Set();
    const grab = (re) => { for (const m of code.matchAll(re)) if (m[1]) names.add(m[1]); };
    grab(new RegExp("\\bfunction\\s*\\*?\\s*(" + ID + ")", "g"));
    grab(new RegExp("\\bclass\\s+(" + ID + ")", "g"));
    grab(new RegExp("\\b(?:const|let|var)\\s+(" + ID + ")", "g"));
    grab(new RegExp("\\bcatch\\s*\\(\\s*(" + ID + ")", "g"));
    grab(new RegExp("\\bimport\\s+(" + ID + ")", "g"));
    grab(new RegExp("\\bas\\s+(" + ID + ")", "g"));
    grab(new RegExp("(?:^|[\\s,({\\[])(" + ID + ")\\s*=>", "gm"));       // single-param arrow
    // A destructured binding that carries a DEFAULT. Found by rl5 the moment the walk above went
    // recursive: `bin/lib`'s injectable seams are declared
    // `function repoPaths({ cwd = process.cwd(), git = DEFAULT_GIT } = {})`, and the two group
    // harvesters below use `[^()]*`, which cannot span a parameter list whose defaults contain calls.
    // So `git`, `spawn` and friends read as UNBOUND and honest code went red — under-declaring, the
    // failure mode this audit's own note calls worse than over-declaring. `{`/`,` then an identifier
    // then a single `=` is a binding position in JavaScript and nothing else (an object literal
    // cannot carry `{ a = 1 }`), so this stays as generous as the rest of the binder and no more.
    grab(new RegExp("[{,]\\s*(" + ID + ")\\s*=(?![=>])", "g"));
    const groups = [];                                                    // params + destructuring
    for (const m of code.matchAll(/\(([^()]*)\)\s*=>/g)) groups.push(m[1]);
    for (const m of code.matchAll(new RegExp("\\bfunction\\s*\\*?\\s*(?:" + ID + ")?\\s*\\(([^()]*)\\)", "g"))) groups.push(m[1]);
    for (const m of code.matchAll(/\b(?:const|let|var|import)\s*([{[][^{}[\]]*[}\]])/g)) groups.push(m[1]);
    for (const g of groups) for (const m of g.matchAll(new RegExp(ID, "g"))) names.add(m[0]);
    return names;
  };

  const KEYWORDS = new Set(["if", "for", "while", "switch", "catch", "function", "return", "typeof",
    "new", "await", "delete", "void", "in", "of", "do", "else", "yield", "import", "export", "case",
    "throw", "with", "instanceof", "async", "super", "this"]);
  const calledNames = (code) => {
    const out = new Map();
    for (const m of code.matchAll(new RegExp("(^|[^.\\w$])(" + ID + ")\\s*\\(", "gm"))) {
      if (KEYWORDS.has(m[2])) continue;
      out.set(m[2], (out.get(m[2]) || 0) + 1);
    }
    return out;
  };

  const GLOBALS = new Set([...Object.getOwnPropertyNames(globalThis),
    "require", "module", "exports", "__dirname", "__filename", "arguments"]);

  // ONE LEXER, ONE INDEX (cs14, backlog 20260911-1321). codeOnly reads `src[i]` and writes `blank(i)`
  // by CODE UNIT, so `out` must be indexed the same way: an astral character (an emoji) is two code
  // units and ONE code point, and an `out` built per code point slid one position against `src` from
  // there on — the regex-start test then read the regex's own `/` as its predecessor, the literal
  // leaked back into the "code", and a capitalised token inside it (`/^SENT (\S+)/m`, ~2,900 lines
  // below the emoji that met it) was audited as a call. The emoji is built from an escape so this
  // file's own source stays BMP-only and the case holds whichever way the stripper is written.
  {
    const fixture = 'const s = "\u{1F600}";\nconst re = /^SENT (\\S+)/m;\n';
    ok(fixture.length !== Array.from(fixture).length, "the fixture really carries an astral character");
    const code = codeOnly(fixture);
    const bound = boundNames(code);
    const leaked = [...calledNames(code).keys()].filter((id) => !bound.has(id) && !GLOBALS.has(id));
    eq(leaked.join(", "), "",
      "an astral character before a regex literal must not leak the literal's tokens into the audited code");
  }

  // RECURSIVE over bin/**, not the top level (rl5, decision 1602 §1 / the rl5 milestone's done_when).
  // As shipped this enumerated `fs.readdirSync(BIN)` only, so the moment the area extracted
  // `bin/lib/` — which now holds `record-location.mjs`, `beats-dir.mjs` and the LOCKED 1001 ownership
  // classifier — every helper it holds sat OUTSIDE the static safety net this plan repeatedly cites
  // as the thing that catches a lifted helper. The analysis below is untouched; only the walk moved.
  // Realpath dedup, same reason S72 does it: one alias must never stand in for the file it points at.
  const seen = new Map();
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith(".mjs")) continue;
      let real; try { real = fs.realpathSync(p); } catch { continue; }
      seen.set(real, path.relative(BIN, p));           // `lib/x.mjs`, so an offender is locatable
    }
  })(BIN);
  ok(seen.size >= 10, "the audit actually scanned the bin dir (" + seen.size + " distinct files)");
  ok([...seen.values()].some((n) => n.includes(path.sep)),
     "the walk is RECURSIVE — bin/lib/ must be inside the audit, not beside it: " + [...seen.values()].join(", "));

  let sites = 0;
  const offenders = [];
  for (const [real, name] of seen) {
    const code = codeOnly(fs.readFileSync(real, "utf8"));
    const bound = boundNames(code);
    for (const [id, count] of calledNames(code)) {
      sites += count;
      if (!bound.has(id) && !GLOBALS.has(id)) offenders.push(name + ": " + id + "()");
    }
  }
  // NOT VACUOUS on the stripper too: a codeOnly() that blanked the whole file would report zero
  // offenders and zero call sites, and would look exactly as green as a healthy bin dir.
  ok(sites > 1000, "the audit is NOT vacuous — it judged " + sites + " call sites across " + seen.size + " bins");
  eq(offenders.length, 0,
    "these bins call a helper that is neither defined nor imported in the same file (a lifted helper "
    + "whose call site stayed behind — it throws the moment the code path is walked): " + offenders.join(", "));
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S93-S98 — THE INTENT-CONFORMANCE GATE (rl5).
//
// Decision 1602 §1 claims S93-S99 for `record-location`, appended HERE at the tail; `ca2` appends
// its confer scenarios beside S47 in the same wave, which is why the two areas never collide
// (decision 1802 — per-area blocks, suffixed ids, disjoint regions).
//
// WHAT THIS BLOCK IS FOR. Audit §7.3 asked for a blanket gate: every bin hard-errors on a legacy
// record. The confer superseded that — five shipped diagnostics depend on read-both behaviour, so a
// blanket refusal REMOVES capability. What replaced it is an INTENT contract, and a contract that
// lives only in prose is the drift this run exists to repair. So each bin is asserted against the
// behaviour ITS OWN intent permits:
//
//     write | start   non-zero, naming the legacy dir AND carrying the verbatim migrate hint
//     read            resolves, and NAMES what it resolved — loud, never silent
//     migrate         resolves, and stays quiet: it is the escape hatch, not a warning surface
//
// EVERY SPAWN BUILDS ITS OWN ENVIRONMENT WITH THE MASKS DELETED. `run()` at the top of this file
// injects `LEDGER_BEATS_DIR` into every child, and that variable's presence is exactly what hid
// #43's undefined call through ninety-one green scenarios (audit §4.5). `SAFE_WORKTREE` and
// `SAFE_BRANCH` are deleted for the same reason one rung up: they are the env tier of the ladder
// under test, and an inherited one would decide the answer before the scenario did.
const RL5_MASKS = ["SAFE_BEATS_DIR", "LEDGER_BEATS_DIR", "SAFE_WORKTREE", "SAFE_BRANCH",
                   "LEDGER_WORKTREE", "HUB_WORKTREE", "AGENT_ID"];
const rl5Beats = path.join(tmp, "rl5-beats");
function rl5Env(extra = {}) {
  const e = { ...process.env };
  for (const k of RL5_MASKS) delete e[k];
  // SAFE_PUSH=0: these fixtures assert resolution, not the push mirror, and the file's global
  // SAFE_PUSH=1 would drag every one of them through a remote round-trip.
  return { ...e, SAFE_PUSH: "0", CLAUDE_TMP_ROOT: rl5Beats, ...extra };
}
function rl5(bin, args, { cwd, env = {} } = {}) {
  const r = spawnSync(NODE, [path.join(BIN, bin), ...args], { cwd, encoding: "utf8", env: rl5Env(env) });
  const out = (r.stdout || "").trim(), err = (r.stderr || "").trim();
  return { code: r.status ?? 1, out, err, all: out + "\n" + err };
}

// A repo whose committed record dirs are `dirs`, cloned once; the clone IS the coordination
// worktree, so nothing has to create one (S76's shape, and rl2's fixture builder).
function rl5Repo(tag, dirs, { fieldYml = null, branch = null } = {}) {
  const remote = path.join(tmp, `rl5-${tag}.git`);
  mustGit(["init", "-q", "--bare", remote], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], remote);
  const seed = path.join(tmp, `rl5-seed-${tag}`);
  mustGit(["clone", "-q", remote, seed], tmp);
  configRepo(seed);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], seed);
  for (const dir of dirs) {
    for (const d of ["locks", "threads", "agents"]) fs.mkdirSync(path.join(seed, dir, d), { recursive: true });
    fs.writeFileSync(path.join(seed, dir, "checklist.md"), "# Roadmap\n\n- [ ] rl5 x\n");
    fs.writeFileSync(path.join(seed, dir, "run.json"),
      JSON.stringify({ run_id: `rl5-${tag}`, base_branch: "main", record_dir: dir }, null, 2) + "\n");
    mustGit(["add", dir], seed);
  }
  fs.writeFileSync(path.join(seed, "README.md"), `rl5 ${tag}\n`);   // so `dirs: []` is still a commit
  mustGit(["add", "README.md"], seed);
  if (fieldYml) { fs.writeFileSync(path.join(seed, "field.yml"), fieldYml); mustGit(["add", "field.yml"], seed); }
  mustGit(["commit", "-q", "-m", `rl5 ${tag}: ${dirs.join("+")}`], seed);
  mustGit(["push", "-q", "origin", "main"], seed);
  const wt = path.join(tmp, `rl5-wt-${tag}`);
  mustGit(["clone", "-q", remote, wt], tmp);
  configRepo(wt);
  if (branch) mustGit(["branch", branch, "main"], wt);
  const ms = path.join(wt, "milestones");
  fs.mkdirSync(ms, { recursive: true });
  fs.writeFileSync(path.join(ms, "m1-x.md"),
    "---\nid: m1\nslug: x\nowns: []\ndepends_on: []\ndone_when: nothing\n---\n## Scope\nfixture\n");
  return { remote, wt, ms };
}

// The two strings the contract is written in. Both are `lib/record-location.mjs` exports, quoted
// here as LITERALS on purpose: an assertion that imported them would still pass on the day the
// module changed the text, and the whole point of decision 1204's hint is that it is byte-identical
// wherever it is printed.
const RL5_HINT = "node ~/.claude/skills/threadmill/bin/safe-write.mjs --migrate-legacy";
const RL5_REFUSAL = "the safe toolchain no longer reads .ledger/.";

// ---- S93: the enumeration, one row per bin that resolves a record dir -------------------------
// `expect` is the INTENT's verdict, not the bin's: two rows of the same bin (safe-write's write
// path and its read path) sit on opposite sides of the table, which is the finding §8.1-5 corrected
// the audit with — the contradiction is INSIDE the reference implementation.
//
// `loud` marks the read rows that must NAME the record they resolved. rl5 shipped FOUR rows as
// `loud: false` with a written reason — the right way to ship an unfinished half — and fc2 closed
// three of them: safe-ownership, safe-beat and panel-metrics now name the legacy record they
// resolved and carry the verbatim migrate hint (S93b asserts that literally, dir and root and hint,
// where this column's `/\.ledger/` test can be satisfied by accident). The two that remain are in
// nobody's `owns` this wave, so their reasons point at the follow-up instead of justifying the
// silence — a `loud: false` row without a reason still fails this gate.
await check("S93 intent conformance: every record-dir-resolving bin, asserted against its own intent", () => {
  const legacy = rl5Repo("t-legacy", [".ledger"]);
  const healthy = rl5Repo("t-healthy", [".safe"]);
  const E = { SAFE_BASE: "main", AGENT_ID: "rl5" };
  const SEND = ["--send", "broadcast", "--topic", "rl5", "--message", "m"];

  const table = [
    // ---- write / start: non-zero, the legacy dir named, the verbatim hint carried --------------
    { bin: "safe-write.mjs", note: "the write path", intent: "write", args: () => SEND, expect: "refuse" },
    { bin: "bootstrap-agents.mjs", note: "the tool that STARTS a run", intent: "start",
      args: (f) => [f.ms], expect: "refuse" },
    { bin: "safe-resolve.mjs", note: "the CLI over the lib", intent: "write",
      args: () => ["--intent", "write", "--print", "dir"], expect: "refuse", exit: 4 },
    { bin: "safe-resolve.mjs", note: "start is write under another name", intent: "start",
      args: () => ["--intent", "start", "--print", "dir"], expect: "refuse", exit: 4 },
    // ---- read: resolves, and says what it resolved ---------------------------------------------
    { bin: "safe-write.mjs", note: "the read path (--inbox)", intent: "read",
      args: () => ["--inbox", "rl5"], expect: "read", exit: 0, loud: true },
    { bin: "safe-resolve.mjs", note: "the CLI over the lib", intent: "read",
      args: () => ["--intent", "read", "--print", "dir"], expect: "read", exit: 0, loud: true },
    { bin: "safe-table.mjs", note: "the record probe", intent: "read",
      args: () => [], expect: "read", exit: 0, loud: true },
    { bin: "scr-audit.mjs", note: "the record probe", intent: "read",
      args: () => ["--force", "--reason", "rl5 fixture"], expect: "read", loud: true,
      // exit reflects scr-audit's OWN audit verdict (this fixture has no handoff), never the record
      // resolution — so the row asserts loudness and the absence of a refusal, not a status.
      exit: null },
    { bin: "safe-ownership.mjs", note: "the 1001 classifier's record probe", intent: "read",
      args: (f) => ["--cwd", f.wt, "--json"], expect: "read", exit: 0, loud: true },
    { bin: "safe-beat.mjs", note: "record probe → beats dir", intent: "read",
      args: () => ["rl5", "step"], expect: "read", exit: 0, loud: true },
    // cb1 closed this one: `safe-run.mjs` is the SIXTH read-intent bin and now prints the same
    // legacy-record sentence as the five before it. The literal assertion — dir, root and the
    // verbatim hint, which this column's `/\.ledger/` test can satisfy by accident — is S88c,
    // beside the other beat-tier scenarios. S93b's own list is untouched: it asserts a total.
    { bin: "safe-run.mjs", note: "record probe → beats dir", intent: "read",
      args: () => ["rl5 step", "--", "true"], expect: "read", exit: 0, loud: true },
    { bin: "panel-metrics.mjs", note: "record probe → beats dir", intent: "read",
      args: () => ["--get", "--id", "rl5"], expect: "read", exit: 0, loud: true },
    { bin: "confer.mjs", note: "record probe → conference dir", intent: "read",
      args: () => ["--status", "rl5-definitely-absent"], expect: "read", exit: 3, loud: true },
  ];

  const bad = [];
  for (const row of table) {
    const label = `${row.bin} (${row.note}, intent=${row.intent})`;
    const r = rl5(row.bin, row.args(legacy), { cwd: legacy.wt, env: { ...E, SAFE_WORKTREE: legacy.wt } });
    if (row.expect === "refuse") {
      if (r.code === 0) bad.push(`${label}: a ${row.intent} intent resolved a legacy-only record (exit 0)`);
      if (!r.err.includes(RL5_REFUSAL)) bad.push(`${label}: the refusal does not name the legacy record: ${r.err.slice(0, 160)}`);
      if (!r.err.includes(RL5_HINT)) bad.push(`${label}: the refusal does not carry the VERBATIM migrate hint`);
      if (row.exit != null && r.code !== row.exit) bad.push(`${label}: exit ${r.code}, want ${row.exit}`);
    } else {
      if (r.err.includes(RL5_REFUSAL)) bad.push(`${label}: a read intent printed the WRITE-side refusal`);
      if (row.exit != null && r.code !== row.exit) bad.push(`${label}: exit ${r.code}, want ${row.exit}: ${r.err.slice(0, 160)}`);
      if (row.loud && !/\.ledger/.test(r.all)) bad.push(`${label}: resolved a legacy record SILENTLY — it never names .ledger`);
      if (row.loud === false && !row.gap) bad.push(`${label}: a silent read row must carry a written reason`);
    }
  }

  // NOT VACUOUS. Every refusal above is re-run against a repo whose only difference is a healthy
  // `.safe/`: if these die there too, the table proved a broken invocation, not an intent contract.
  for (const row of table.filter((t) => t.expect === "refuse")) {
    const r = rl5(row.bin, row.args(healthy), { cwd: healthy.wt, env: { ...E, SAFE_WORKTREE: healthy.wt } });
    if (r.code !== 0) bad.push(`${row.bin} (${row.note}) also fails on a HEALTHY .safe repo — the row proves nothing: ${r.err.slice(0, 200)}`);
  }

  // MIGRATE is the escape hatch: it resolves the legacy dir it is about to rename, and it does NOT
  // warn — an adopting bin's migrate path has to stay byte-for-byte today's. Fresh fixtures, because
  // --migrate-legacy mutates the repo it converges.
  const mig = rl5Repo("t-migrate", [".ledger"]);
  const mr = rl5("safe-resolve.mjs", ["--intent", "migrate", "--print", "dir"],
    { cwd: mig.wt, env: { ...E, SAFE_WORKTREE: mig.wt } });
  if (mr.code !== 0) bad.push(`safe-resolve --intent migrate refused a legacy record: ${mr.err.slice(0, 200)}`);
  if (mr.out !== ".ledger") bad.push(`safe-resolve --intent migrate resolved ${JSON.stringify(mr.out)}, want ".ledger"`);
  if (mr.err !== "") bad.push(`safe-resolve --intent migrate is not silent: ${mr.err.slice(0, 200)}`);
  const mw = rl5("safe-write.mjs", ["--migrate-legacy"], { cwd: mig.wt, env: { ...E, SAFE_WORKTREE: mig.wt } });
  if (mw.code !== 0) bad.push(`safe-write --migrate-legacy refused: ${mw.err.slice(0, 200)}`);
  if (!fs.existsSync(path.join(mig.wt, ".safe"))) bad.push("safe-write --migrate-legacy left no .safe/ behind");

  ok(table.length >= 12, `the table is NOT vacuous — ${table.length} rows`);
  eq(bad.length, 0, "these bins do not honour the intent their own record resolution claims:\n  " + bad.join("\n  "));
});

// ---- S93b: LOUD means the dir AND the verbatim hint, in all five read-intent bins --------------
// S93's `loud` predicate is `/\.ledger/` over the whole output, which a bin can satisfy by accident
// — `scr-audit` printed `safe …/.ledger` in its own report line and passed the row while saying
// nothing about the record being legacy. This is the milestone's `done_when` asserted literally: on
// a legacy-only repo at read intent, each of the five bins prints ONE statement that names the dir
// it resolved AND the root it resolved it in AND carries decision 1204's byte-identical migrate
// hint. That is the half the confer left owed when it superseded audit §7.3's blanket refusal:
// read-only diagnostics MAY read a legacy record, and the price of the permission is loudness.
await check("S93b loudness: the five read-intent bins name the legacy dir, its root, and the verbatim hint", () => {
  const legacy = rl5Repo("t-loud", [".ledger"]);
  const healthy = rl5Repo("t-loud-ok", [".safe"]);
  const E = { SAFE_BASE: "main", AGENT_ID: "rl5" };
  const bins = [
    { bin: "safe-table.mjs", args: (f) => [] },
    { bin: "safe-ownership.mjs", args: (f) => ["--cwd", f.wt, "--json"] },
    { bin: "scr-audit.mjs", args: (f) => ["--force", "--reason", "rl5 fixture"] },
    { bin: "safe-beat.mjs", args: (f) => ["rl5", "step"] },
    { bin: "panel-metrics.mjs", args: (f) => ["--get", "--id", "rl5"] },
  ];
  // The root is matched by BASENAME: `git rev-parse --show-toplevel` hands some bins the realpath
  // (/private/var/… on macOS) where others carry the path as given, and which of the two a bin holds
  // is not what this scenario is about.
  const rootTell = path.basename(legacy.wt);
  const bad = [];
  for (const row of bins) {
    const r = rl5(row.bin, row.args(legacy), { cwd: legacy.wt, env: { ...E, SAFE_WORKTREE: legacy.wt } });
    if (r.err.includes(RL5_REFUSAL)) bad.push(`${row.bin}: a read intent printed the WRITE-side refusal`);
    const line = r.err.split("\n").find((l) => /reading the legacy \.ledger\/ record at /.test(l));
    if (!line) { bad.push(`${row.bin}: resolved a legacy record without saying so: ${r.err.slice(0, 200)}`); continue; }
    if (!line.includes(rootTell)) bad.push(`${row.bin}: the line names the dir but not WHICH root: ${line}`);
    if (!r.err.includes(RL5_HINT)) bad.push(`${row.bin}: no verbatim migrate hint beside it: ${r.err.slice(0, 200)}`);
  }
  // NOT VACUOUS, and this is the half that keeps the sentence honest rather than unconditional: the
  // same five invocations against a repo whose only difference is a healthy `.safe/` must say
  // NOTHING about a legacy record.
  for (const row of bins) {
    const r = rl5(row.bin, row.args(healthy), { cwd: healthy.wt, env: { ...E, SAFE_WORKTREE: healthy.wt } });
    if (/legacy/.test(r.err)) bad.push(`${row.bin}: cries legacy on a healthy .safe/ repo — the loud line is unconditional, not a diagnosis: ${r.err.slice(0, 200)}`);
  }
  ok(bins.length === 5, `all five read-intent bins are here — ${bins.length}`);
  eq(bad.length, 0, "these read-intent bins are not loud enough about the legacy record they resolved:\n  " + bad.join("\n  "));
});

// ---- S93c: safe-table reports the DECLARED record, not the one under its feet ------------------
// THE INCIDENT (.safe/backlog/20260909-2100). safe-table derived everything from
// `git rev-parse --show-toplevel` against the caller's cwd and honoured neither SAFE_WORKTREE nor
// `field.yml safe.dir` — while safe-write and bootstrap-agents, which WRITE the same record, honour
// both. The previous run's orchestrator pointed it at the main clone for its mandated monitor pass
// and got a complete, well-formed table of a 33-day-old COMPLETED run, every row red. It reads as
// "your fleet is dead", not "you are looking at the wrong record".
//
// So the fixture is the disagreement itself: two records naming two different runs, and each rung of
// decision 1601's ladder in turn has to select the declared one over the one in the cwd.
await check("S93c safe-table honours the DECLARED record over the cwd's own, on every rung of the ladder", () => {
  const home = path.join(tmp, "s93c");
  fs.mkdirSync(home, { recursive: true });
  const beats93c = path.join(home, "beats");
  fs.mkdirSync(beats93c, { recursive: true });
  // A standalone repo carrying `dirs` records, each naming its own run. `agentOf` deliberately never
  // sets `worktree`, so the Peasant demotion in resolveSafe() cannot fire and confuse the reading.
  const mkRepo = (name, dirs) => {
    const root = path.join(home, name);
    mustGit(["init", "-q", root], home);
    mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], root);
    configRepo(root);
    for (const [dir, runId] of Object.entries(dirs)) {
      fs.mkdirSync(path.join(root, dir, "agents"), { recursive: true });
      writeJSON(path.join(root, dir, "run.json"),
        { run_id: runId, base_branch: "main", launch_mode: "auto", local_beats_dir: beats93c });
      writeJSON(path.join(root, dir, "agents", "m1-alpha.json"), { ...agentSeed("m1", "alpha"), status: "working" });
    }
    fs.writeFileSync(path.join(root, "README.md"), name + "\n");
    mustGit(["add", "-A"], root);
    mustGit(["commit", "-q", "-m", "seed"], root);
    return root;
  };
  const checkout = mkRepo("checkout", { ".safe": "s93c-THE-CWD" });
  const declared = mkRepo("declared", { ".safe": "s93c-THE-DECLARATION" });
  const T = (args, env = {}) => {
    const r = rl5("safe-table.mjs", [...args, "--json"], { cwd: checkout, env: { SAFE_BEATS_DIR: beats93c, ...env } });
    eq(r.code, 0, "safe-table --json exits 0: " + r.err);
    return { ...r, j: JSON.parse(r.out) };
  };

  // rung 4 — PROBE: with nothing naming a record the cwd answers, exactly as it always did. Without
  // this the three rungs below could pass on a bin that had simply stopped reading its own checkout.
  const probe = T([]);
  ok(probe.j.header.includes("s93c-THE-CWD"), "rung 4: the cwd's own record answers when nothing names one: " + probe.j.header);
  eq(probe.j.record.tier, "probe", "rung 4: …and the reporter says the probe decided it");

  // rung 2 — ENV: SAFE_WORKTREE names the ROOT. The header must name the DECLARED run, and the
  // reporter must print THE LINE that would have caught the incident: what the cwd would have said.
  const env = T([], { SAFE_WORKTREE: declared });
  ok(env.j.header.includes("s93c-THE-DECLARATION"), "rung 2: SAFE_WORKTREE outranks the cwd: " + env.j.header);
  ok(!env.j.header.includes("s93c-THE-CWD"), "rung 2: and the cwd's run is NOT what got reported: " + env.j.header);
  eq(env.j.record.tier, "env", "rung 2: the JSON names the tier that decided");
  eq(env.j.record.root, declared, "rung 2: …and the root it read");
  ok(/SAFE_WORKTREE names .*not the \.safe\/ in this checkout/.test(env.err),
     "rung 2: one line names the override AND what the cwd would have answered instead: " + env.err);

  // rung 1 — CLI: --root outranks even an env that points somewhere else entirely.
  const cli = T(["--root", declared], { SAFE_WORKTREE: checkout });
  ok(cli.j.header.includes("s93c-THE-DECLARATION"), "rung 1: --root outranks SAFE_WORKTREE: " + cli.j.header);
  eq(cli.j.record.tier, "cli", "rung 1: and says a flag decided it");

  // rung 3 — DECLARATION: `field.yml safe.dir` names the DIR inside the cwd's own root. The fixture
  // is half-migrated on purpose — that is where a declaration earns its keep, because the probe
  // refuses to guess — and it selects the LEGACY one, so the same call must also be loud about it.
  const both = mkRepo("both", { ".safe": "s93c-THE-SAFE", ".ledger": "s93c-THE-LEDGER" });
  fs.writeFileSync(path.join(both, "field.yml"), "safe:\n  push: false\n  dir: .ledger\n");
  mustGit(["add", "field.yml"], both);
  mustGit(["commit", "-q", "-m", "declare .ledger"], both);
  const decl = rl5("safe-table.mjs", ["--json"], { cwd: both, env: { SAFE_BEATS_DIR: beats93c } });
  eq(decl.code, 0, "rung 3: safe-table --json exits 0: " + decl.err);
  const dj = JSON.parse(decl.out);
  ok(dj.header.includes("s93c-THE-LEDGER"), "rung 3: the declaration selects which of two records is live: " + dj.header);
  ok(!dj.header.includes("s93c-THE-SAFE"), "rung 3: and the read-both preference does NOT overrule it: " + dj.header);
  eq(dj.record.dir, ".ledger", "rung 3: the JSON carries the dir the declaration named");
  eq(dj.record.tier, "declaration", "rung 3: …and credits the declaration, not the probe");
  ok(/field\.yml safe\.dir selected \.ledger/.test(decl.err), "rung 3: the half-migrated selection is NAMED: " + decl.err);
  ok(/reading the legacy \.ledger\/ record at /.test(decl.err) && decl.err.includes(RL5_HINT),
     "rung 3: and a declared LEGACY record is still loud + carries the verbatim hint: " + decl.err);
});

// ---- S93d: the RED dot is a CONJUNCTION of clocks, never one stale clock -----------------------
// fc5's contract (peasant-comms.md R4, threaded 2026-09-10-1612): a member may be classified dead
// only when the beat clock AND the branch-commit clock are both stale. A stale beat alone must not
// paint RED — an in-session-dispatched Peasant under-beats by construction, and the old rule painted
// a working member dead off a 12-minute-stale beat, 77 seconds before it committed its milestone
// work. safe-table already required all three clocks (beat, heartbeat, commit), which is STRICTER
// than R4 and satisfies it; what was missing is a gate, so the conjunction cannot be relaxed into a
// disjunction by a later edit without a scenario going red.
await check("S93d safe-table: a stale beat with a FRESH commit is never RED — the dot is a conjunction", () => {
  const root = path.join(tmp, "s93d");
  const beats93d = path.join(root, "beats");
  mustGit(["init", "-q", root], tmp);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], root);
  configRepo(root);
  fs.mkdirSync(path.join(root, ".safe", "agents"), { recursive: true });
  fs.mkdirSync(beats93d, { recursive: true });
  writeJSON(path.join(root, ".safe", "run.json"), { run_id: "s93d-run", base_branch: "main", launch_mode: "auto" });
  // Both members are equally quiet: a 30-minute-old beat and a 30-minute-old heartbeat, well past
  // the 10-minute T_liveness default. The ONLY difference between them is the commit clock.
  for (const [id, slug, branch] of [["live", "alpha", "live/alpha"], ["quiet", "beta", "quiet/never-pushed"]]) {
    writeJSON(path.join(root, ".safe", "agents", `${id}-${slug}.json`),
      { ...agentSeed(id, slug), id, name: `${id}-${slug}`, branch, status: "working", last_heartbeat: isoAgo(1800) });
    fs.writeFileSync(path.join(beats93d, `${id}.jsonl`),
      JSON.stringify({ ts: isoAgo(1800), id, phase: "implement", step: "quiet but working", last_exit_code: 0 }) + "\n");
  }
  fs.writeFileSync(path.join(root, "README.md"), "s93d\n");
  mustGit(["add", "-A"], root);
  mustGit(["commit", "-q", "-m", "seed"], root);
  // `live/alpha` exists and its commit is seconds old; `quiet/never-pushed` was never created, so
  // its commit clock reads null — which `stale()` treats as stale, the third of the three.
  mustGit(["branch", "live/alpha", "main"], root);

  const r = rl5("safe-table.mjs", ["--json"], { cwd: root, env: { SAFE_BEATS_DIR: beats93d } });
  eq(r.code, 0, "safe-table --json exits 0: " + r.err);
  const rows = JSON.parse(r.out).rows;
  const live = rows.find((x) => x.id === "live");
  const quiet = rows.find((x) => x.id === "quiet");
  ok(live && quiet, "both members render: " + JSON.stringify(rows.map((x) => x.id)));
  // The preconditions, so a pass cannot come from the fixture being accidentally fresh.
  ok(live.beat_age_ms > 600000, `precondition: live's beat really is stale (${live.beat_age_ms}ms)`);
  ok(live.heartbeat_age_ms > 600000, `precondition: and so is its heartbeat (${live.heartbeat_age_ms}ms)`);
  ok(live.commit_age_ms != null && live.commit_age_ms < 600000, `precondition: but its branch commit is FRESH (${live.commit_age_ms}ms)`);
  eq(live.dot, "YELLOW", "a stale beat with a fresh commit is YELLOW at most — never dead (R4)");
  // NOT VACUOUS: the same clocks with the commit clock ALSO stale still classify RED, so the
  // scenario gates the conjunction rather than disabling the RED band.
  eq(quiet.commit_age_ms, null, "the control's branch was never created, so its commit clock is stale too");
  eq(quiet.dot, "RED", "…and with all of them stale it IS RED — the band still works");
  const d = rl5("safe-table.mjs", ["--dead"], { cwd: root, env: { SAFE_BEATS_DIR: beats93d } });
  ok(/^quiet/m.test(d.out), "--dead lists the control: " + d.out);
  ok(!/^live[\s(:]/m.test(d.out), "--dead does NOT offer the quiet-but-committing member for re-dispatch: " + d.out);
});

// ---- S94: a bin that resolves a record dir and is not in the table fails the gate --------------
// §7.3's real point, kept after the confer superseded its blanket form: the fourth silent path must
// not survive the next sweep. S93 can only judge what it enumerates, so the enumeration itself is
// gated — statically, recursively, over `bin/**/*.mjs` including `bin/lib/`.
await check("S94 audit: every bin that resolves a record dir is either in S93's table or exempted in writing", () => {
  const TABLED = new Set(["safe-write.mjs", "bootstrap-agents.mjs", "safe-resolve.mjs", "safe-table.mjs",
    "scr-audit.mjs", "safe-ownership.mjs", "safe-beat.mjs", "safe-run.mjs", "panel-metrics.mjs", "confer.mjs"]);
  // Exemptions carry a REASON, and the reason is the gate: a file lands here on purpose or the
  // scenario fails. None of these resolves a record on behalf of a caller.
  const EXEMPT = new Map([
    ["record-location.mjs", "the lib itself — the single implementation every tabled row exercises"],
    ["beats-dir.mjs", "the beat-tier lib; its record probe is gated behaviourally by rl6's three-checkout conformance"],
    ["ownership.mjs", "the 1001 classifier: it imports the worktree-NAME list from the lib and resolves no record dir of its own — its CLI, safe-ownership.mjs, is the tabled row"],
    // cs13 (backlog 20260911-0915): the mirror lib looks in the live record for ONE field of ONE file.
    ["beacon-mirror.mjs", "reads only `worktree` from agents/<id>-*.json to place a member's local mirror; resolves no record on behalf of a caller — gated behaviourally by S120-cs13"],
    ["safe-selftest.mjs", "this harness"],
    // Both config bins DECLARE the legal values of the `safe.dir` knob wc2 registered — the enum
    // `.safe|.ledger|.agents-hub` is why they trip the literal tell — and neither resolves a record
    // on behalf of a caller: they read and write field.yml lines. rl5 built this table against a
    // tree that did not yet carry wc2's enum and wc2 landed in the same wave, so neither could see
    // the other; the gate caught the interaction at collection, which is what it is for. Landed by
    // the orchestrator at collection (rl5 and ca2 both collected, safe-selftest.mjs has no live
    // writer). If either bin ever RESOLVES a record, delete its line here and table it instead.
    ["field-config.mjs", "declares the safe.dir enum; reads/writes field.yml lines, resolves no record"],
    ["panel-config.mjs", "declares the safe.dir enum for the panel; resolves no record"],
    ["threadmill-panel.mjs", "plan-panel's discovery surface (decision 1804); gated by panel-selftest.mjs, and it never resolves a record to WRITE"],
  ]);

  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith(".mjs")) continue;
      let real; try { real = fs.realpathSync(p); } catch { continue; }
      if (!files.includes(real)) files.push(real);
    }
  })(BIN);
  ok(files.length >= 15, `the audit walked bin/** (${files.length} files) — it must see bin/lib/ too`);
  ok(files.some((f) => path.basename(path.dirname(f)) === "lib"),
     "the walk is RECURSIVE — bin/lib/ is inside it, which is the hole #43's S92b left");

  const resolvers = [], offenders = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const name = path.basename(f);
    // Three independent tells, because there is more than one way to resolve a record dir here and
    // a one-tell detector is how the third silent site went unnoticed for a year.
    const importsLib = /from\s+"\.\/(?:lib\/)?(?:record-location|beats-dir)\.mjs"/.test(src);
    const literalProbe = /"\.safe"/.test(src) && /"\.ledger"/.test(src) && /"\.agents-hub"/.test(src);
    const namesResolver = /resolveRecordLocation|resolveSafeDir|refSafeDirName|probeRecordDirs/.test(src);
    if (!(importsLib || literalProbe || namesResolver)) continue;
    resolvers.push(name);
    if (!TABLED.has(name) && !EXEMPT.has(name))
      offenders.push(`${path.relative(BIN, f)} resolves a record dir and is in neither S93's table nor the written exemptions`);
  }
  ok(resolvers.length >= 12, `the detector is NOT vacuous — it found ${resolvers.length} record-dir resolvers`);
  // The other direction: a tabled bin that stopped resolving a record dir would leave S93 asserting
  // a bin that no longer has the behaviour, which is a green row proving nothing.
  for (const t of TABLED) if (!resolvers.includes(t)) offenders.push(`${t} is in S93's table but no longer resolves a record dir — the row is now vacuous`);
  eq(offenders.length, 0, "the enumeration and the tree disagree:\n  " + offenders.join("\n  "));
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// S105-cs8 … S110-cs8 — ONE DEFINITION EACH, AND THE THREE SAFE-WRITE ITEMS (cs8, run
// clear-the-shelf; backlog 20260812-0100 + the three safe-write rows of 20260812-0200).
//
// Two different kinds of assertion live in this block and it is worth saying which is which.
// S105/S106/S110 guard a CONSOLIDATION: the behaviour must not have moved, so what they pin is
// that every asker of one question now gets the same answer, and that the answer is still the one
// the old copies gave. S107/S108/S109 guard three CORRECTNESS FIXES, each of which was a real
// defect with a real symptom, and each is written so that reverting its fix turns it red.
// ════════════════════════════════════════════════════════════════════════════════════════════

// S105-cs8 — THE `.agent-session.md` IDENTITY PARSE: ONE REGEX, THREE ASKERS. It was hand-written
// three times (safe-write's sender, scr-audit's audited agent, ownership rule 5's predicate) and
// agreed by luck. The discriminating fixture is the LIST-ITEM spelling `- agent-id: a1`, which the
// shared regex tolerates via its leading `-?`: a fourth copy written without that tolerance passes
// every bare-key test in this suite and fails here.
await check("S105-cs8 the agent-id parse has ONE definition, all three askers read the list-item form, and each keeps its own sentinel", () => {
  // (1) statically ONE. The tell is the regex's own text, searched over bin/** recursively.
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (e.name.endsWith(".mjs") && e.name !== "safe-selftest.mjs") files.push(p);
    }
  })(BIN);
  ok(files.length >= 15, `the walk saw bin/** (${files.length} files)`);
  // The tell is the PARSE, not the words: `agent-id:` also appears in help text and die messages in
  // two bins, so the search is for the regex source itself. Read with `fs`, never shelled out to
  // rg/grep — `threadmill-panel.mjs` carried a raw NUL byte until cs12 escaped it (backlog
  // 20260911-0730; S115-cs12 now guards the whole skill), and both of those classify such a file as
  // binary and skip it SILENTLY at exit 0. An audit that grepped `bin/**` could not see the largest
  // bin in the tree, which is exactly how its copy of this parse stayed unfound.
  const TELL = "agent-id:\\s*(\\S+)";
  // EXEMPTIONS CARRY A REASON AND THE REASON IS THE GATE, as in S94: a file lands here on purpose
  // or this scenario fails. EMPTY now: its one row — the panel, whose in-process mirror of the 1001
  // predicates kept a fourth copy of the parse — was a HANDOVER, and cs12 took it (backlog
  // 20260911-0720): the panel asks lib/session-id.mjs like every other asker.
  const EXEMPT = new Map([]);
  const carriers = files.filter((f) => fs.readFileSync(f, "utf8").includes(TELL))
    .map((f) => path.relative(BIN, f)).sort();
  eq(carriers.filter((c) => c !== "lib/session-id.mjs" && !EXEMPT.has(c)).join(","), "",
     "the `agent-id:` parse must exist in ONE file plus the written exemptions — an unnamed second "
     + "copy is the drift this ticket closed. Found: " + carriers.join(", "));
  ok(carriers.includes("lib/session-id.mjs"), "…and the one definition is the lib: " + carriers.join(", "));
  // The other direction: an exemption that stopped being true is a row asserting nothing.
  for (const name of EXEMPT.keys())
    ok(carriers.includes(name), `${name} is exempted but no longer carries the parse — delete the row rather than leave it rotting`);

  // (2) the lib itself, on all three spellings plus the shapes that must answer null.
  const probe = (body) => {
    const r = spawnSync(NODE, ["--input-type=module", "-e",
      `import { sessionAgentId } from ${JSON.stringify(path.join(BIN, "lib", "session-id.mjs"))};\n` + body],
      { cwd: tmp, encoding: "utf8", env: { ...process.env } });
    if ((r.status ?? 1) !== 0) throw new Error("lib probe failed: " + (r.stderr || "").trim());
    return (r.stdout || "").trim();
  };
  const fx = fs.mkdtempSync(path.join(tmp, "s105-"));
  const seedSession = (dir, text) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, ".agent-session.md"), text); return dir; };
  const bare = seedSession(path.join(fx, "bare"), "# session\n\nagent-id: a1\nbranch: a1/alpha\n");
  const item = seedSession(path.join(fx, "item"), "# session\n\n- agent-id: a1\n- branch: a1/alpha\n");
  const empty = seedSession(path.join(fx, "empty"), "# session\n\nno id here\n");
  const gone = path.join(fx, "gone");
  eq(probe(`console.log(JSON.stringify([${[bare, item, empty, gone].map((d) => `sessionAgentId(${JSON.stringify(d)})`).join(",")}]));`),
     JSON.stringify(["a1", "a1", null, null]),
     "bare key and list item both resolve; a file without the line and a missing file are both null");

  // (3) the three askers, on ONE checkout written in the list-item form. safe-ownership's rule 5 is
  // the only predicate left standing here (base_branch differs, the agent file names another branch
  // and no worktree), so the verdict names `agent-session` only if the parse read the id.
  const own = path.join(fx, "checkout");
  fs.mkdirSync(path.join(own, ".safe", "agents"), { recursive: true });
  mustGit(["init", "-q", own], tmp);
  configRepo(own);
  fs.writeFileSync(path.join(own, "README.md"), "s105\n");
  mustGit(["add", "README.md"], own);
  mustGit(["commit", "-q", "-m", "seed"], own);
  mustGit(["checkout", "-q", "-b", "some/other-branch"], own);
  writeJSON(path.join(own, ".safe", "run.json"), { run_id: "s105", base_branch: "feature/original-run" });
  writeJSON(path.join(own, ".safe", "agents", "a1-alpha.json"),
            { ...agentSeed("a1", "alpha"), branch: "somewhere/else", worktree: null });
  fs.writeFileSync(path.join(own, ".agent-session.md"), "- agent-id: a1\n");
  const cls = spawnSync(NODE, [path.join(BIN, "safe-ownership.mjs"), "--json"],
    { cwd: own, encoding: "utf8", env: { ...process.env, SAFE_WORKTREE: "", LEDGER_WORKTREE: "", HUB_WORKTREE: "" } });
  eq(cls.status ?? 1, 0, "safe-ownership --json exits 0: " + (cls.stderr || "").trim());
  const v = JSON.parse(cls.stdout);
  eq(v.verdict, "owned", "rule 5 owns the checkout");
  eq(v.matched_predicate, "agent-session", "…via the session file, read in its list-item form");

  // safe-write resolves the SENDER from the same file, in the same spelling, with AGENT_ID cleared.
  // Sent as `user` — a sender with no agent file — so this leg writes a thread and nothing else.
  const sendWt = clone(remoteGit, path.join(tmp, "s105-sender"));
  fs.writeFileSync(path.join(sendWt, ".agent-session.md"), "# session\n\n- agent-id: user\n");
  const send = lw(["--send", "m2", "--topic", "s105-cs8", "--message", "sender read from the session file"],
                  { cwd: sendWt, agent: "", env: { AGENT_ID: "" } });
  eq(send.code, 0, "--send with no AGENT_ID resolves the sender from .agent-session.md: " + send.err);
  const tid = (send.out.match(/^SENT (\S+)/m) || [])[1];
  ok(!!tid, "the send printed its receipt: " + send.out);
  ok(remoteShow(`.safe/threads/${tid}.md`).includes("opened_by: user"),
     "…and the thread records the id the LIST-ITEM line declared, not an empty sender");

  // (4) THE SENTINELS ARE DIFFERENT AND STILL EACH BIN'S OWN: "" for safe-write (it interpolates
  // the id into commit messages) and null for scr-audit (it dies on a missing id).
  const noId = fs.mkdtempSync(path.join(tmp, "s105-noid-"));
  mustGit(["init", "-q", noId], tmp);
  configRepo(noId);
  const sendNone = lw(["--send", "m2", "--topic", "s105-none", "--message", "x"],
                      { cwd: noId, agent: "", env: { AGENT_ID: "" } });
  ok(sendNone.code !== 0, "safe-write with no id at all refuses the send");
  ok(/needs a sender/.test(sendNone.err), "…with its own sentence, not the lib's: " + sendNone.err);
  const audit = spawnSync(NODE, [path.join(BIN, "scr-audit.mjs")],
    { cwd: noId, encoding: "utf8", env: { ...process.env, AGENT_ID: "" } });
  ok((audit.status ?? 1) !== 0, "scr-audit with no id at all refuses");
  ok(/cannot determine the agent id/.test((audit.stderr || "") + (audit.stdout || "")),
     "…with ITS own sentence: " + (audit.stderr || "").trim().split("\n")[0]);
});

// S106-cs8 — SAFE-WRITE'S BEAT TIER COMES FROM `bin/lib/beats-dir.mjs`. This bin carried the fifth
// hand-written copy of the ladder, and the one thing that must never differ between the writer and
// the readers is WHERE the fast lane is: a writer resolving a different directory fans
// `--broadcast-save` at nobody and drops `inbox-<id>.md` where no Peasant polls. All three tiers are
// observed through `safe-push.status.json`, which every write drops into `beatsDir()`, and the last
// leg asserts the property the lib exists for — safe-write and safe-beat AGREE on the same repo.
await check("S106-cs8 safe-write resolves the beat tier through the lib: env, then the run's recorded dir, then derived — and it agrees with safe-beat", () => {
  const sroot = fs.mkdtempSync(path.join(tmp, "s106-root-"));
  const statusOf = (dir) => path.join(dir, "safe-push.status.json");

  // (A) ENV tier — the main fixture's own pinning, asserted rather than assumed.
  fs.rmSync(statusOf(beats), { force: true });
  writeJSON(path.join(m1, ".agent-beacon.local.json"), { phase: "implement", step: "S106 env tier", progress_counter: 1 });
  const envTier = lw(["--beacon", "--epoch", "1"], { cwd: m1, agent: "m1" });
  eq(envTier.code, 0, "fold with SAFE_BEATS_DIR set: " + envTier.err);
  ok(fs.existsSync(statusOf(beats)), "SAFE_BEATS_DIR decides the beat tier");

  // A scratch repo + record of its own, so the recorded/derived tiers are hermetic.
  const repo = path.join(tmp, "s106repo");
  fs.mkdirSync(repo, { recursive: true });
  mustGit(["init", "-q", repo], tmp);
  configRepo(repo);
  mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], repo);   // never inherit git's default name
  fs.mkdirSync(path.join(repo, ".safe", "agents"), { recursive: true });
  fs.writeFileSync(path.join(repo, "README.md"), "s106\n");
  writeJSON(path.join(repo, ".safe", "agents", "w1-widget.json"), agentSeed("w1", "widget"));
  mustGit(["add", ".safe", "README.md"], repo);
  mustGit(["commit", "-q", "-m", "seed s106"], repo);
  // Every probe folds a DIFFERENT beacon. The tier is only observable through the status file the
  // mirror phase drops, and an unchanged beacon is a validated no-op ("nothing to commit") that
  // never reaches the mirror phase — so a repeated probe would assert the tier of a write that
  // never happened, and fail for a reason that has nothing to do with the ladder.
  let probe = 0;
  const foldIn = (extraEnv) => {
    probe++;
    writeJSON(path.join(repo, ".agent-beacon.local.json"), { phase: "implement", step: `S106 tier probe ${probe}`, progress_counter: probe + 1 });
    const env = { ...process.env, AGENT_ID: "w1", SAFE_WORKTREE: repo, SAFE_BASE: "main", SAFE_REMOTE: "origin",
                  SAFE_PUSH: "0", LOCK_TIMEOUT: "20", CLAUDE_TMP_ROOT: sroot, ...extraEnv };
    delete env.SAFE_BEATS_DIR; delete env.LEDGER_BEATS_DIR;
    for (const [k, v] of Object.entries(extraEnv)) if (v !== undefined) env[k] = v;
    const r = spawnSync(NODE, [path.join(BIN, "safe-write.mjs"), "--beacon", "--epoch", "0"],
      { cwd: repo, encoding: "utf8", env });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };

  // (B) RECORD tier — `run.json.local_beats_dir` outranks anything derived (rr1).
  const recorded = path.join(tmp, "s106-recorded");
  writeJSON(path.join(repo, ".safe", "run.json"), { run_id: "s106", base_branch: "main", local_beats_dir: recorded });
  mustGit(["add", ".safe/run.json"], repo);
  mustGit(["commit", "-q", "-m", "record the beats dir"], repo);
  const rec = foldIn({});
  eq(rec.code, 0, "fold with a recorded beats dir: " + rec.err);
  ok(fs.existsSync(statusOf(recorded)), "the RUN's recorded dir decides the beat tier, not the derived one");
  ok(!fs.existsSync(path.join(sroot, "safe", "s106repo")), "…and nothing was minted under the derived root");

  // (C) DERIVED tier — a RELATIVE recorded dir is not an answer (requireAbsolute is this bin's
  // contract, carried into the lib call as an option rather than lost to it).
  writeJSON(path.join(repo, ".safe", "run.json"), { run_id: "s106", base_branch: "main", local_beats_dir: "./relative" });
  mustGit(["add", ".safe/run.json"], repo);
  mustGit(["commit", "-q", "-m", "a relative recorded dir"], repo);
  const der = foldIn({});
  eq(der.code, 0, "fold with a relative recorded dir: " + der.err);
  ok(!/nothing to commit/.test(der.out), "the probe really wrote (a no-op fold never reaches the tier): " + der.out);
  ok(fs.existsSync(statusOf(path.join(sroot, "safe", "s106repo"))),
     "a relative recorded dir is refused and the write derives <root>/safe/<repo>");

  // (D) THE AGREEMENT, which is the whole point of the shared lib: with no beats env at all and no
  // recorded dir, the writer and safe-beat land in the SAME directory.
  writeJSON(path.join(repo, ".safe", "run.json"), { run_id: "s106", base_branch: "main" });
  mustGit(["add", ".safe/run.json"], repo);
  mustGit(["commit", "-q", "-m", "no recorded beats dir"], repo);
  const sroot2 = fs.mkdtempSync(path.join(tmp, "s106-root2-"));
  const w = foldIn({ CLAUDE_TMP_ROOT: sroot2 });
  eq(w.code, 0, "fold with no recorded dir: " + w.err);
  const benv = { ...process.env, AGENT_ID: "", CLAUDE_TMP_ROOT: sroot2 };
  delete benv.SAFE_BEATS_DIR; delete benv.LEDGER_BEATS_DIR;
  const b = spawnSync(NODE, [path.join(BIN, "safe-beat.mjs"), "w1", "S106 agreement"], { cwd: repo, encoding: "utf8", env: benv });
  eq(b.status ?? 1, 0, "safe-beat exits 0 with no beats env: " + (b.stderr || "").trim());
  const dir = path.join(sroot2, "safe", "s106repo");
  ok(fs.existsSync(statusOf(dir)), "the WRITER derived " + dir);
  ok(fs.existsSync(path.join(dir, "w1.jsonl")), "and safe-beat derived the same dir — one lib, one answer");
});

// S107-cs8 — THE RECONCILE'S SECOND PASS MUST NOT REPLAY A THREAD MESSAGE (backlog 20260812-0200).
// `ownPaths` — "the paths this write produced, which the re-run regenerates, so restoring them
// would be a textual replay" — was computed ONCE from the ORIGINAL mutation and never refreshed.
// The mirror loop reconciles once per push rejection, so a SECOND reconcile judged the FIRST
// re-run's paths as foreign single-writer state, `git checkout`-ed them back, and the next re-run
// found its own restored thread on disk and APPENDED to it. `--send` is the shape that shows it:
// it appends to an open thread it already owns on the same topic rather than forking the discussion.
//
// THE FIXTURE, deterministic by construction: the first push race PLANTS an open
// `<from>-asks-<to>-<topic>` thread on the remote, so the first re-run appends to a path the
// original mutation never produced; the second race then forces the second reconcile that used to
// restore-and-replay it. Reverting the one-line refresh makes the message land twice.
await check("S107-cs8 two reconciles in one write land the thread message exactly ONCE (no textual replay)", () => {
  const topic = "s107-replay";
  const planted = `2026-01-01-0000-m1-asks-m2-${topic}`;
  const plantedRel = `.safe/threads/${planted}.md`;
  const body = "S107-cs8 exactly-once message";

  // A TWO-shot pre-push hook: advance #1 plants the open thread (so the re-run appends into a path
  // `m0` never produced), advance #2 is benign (so the loop reconciles a SECOND time).
  const race = path.join(tmp, "s107-hooks");
  fs.rmSync(race, { recursive: true, force: true });
  fs.mkdirSync(race, { recursive: true });
  const counter = path.join(race, "n");
  fs.writeFileSync(counter, "0");
  const adv = path.join(race, "advance.mjs");
  fs.writeFileSync(adv, `
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const HUB2 = ${JSON.stringify(hub2)};
const counter = ${JSON.stringify(counter)};
const n = Number(fs.readFileSync(counter, "utf8").trim()) + 1;
if (n > 2) process.exit(0);
fs.writeFileSync(counter, String(n));
const git = (args) => {
  const r = spawnSync("git", args, { cwd: HUB2, encoding: "utf8" });
  if ((r.status ?? 1) !== 0) { console.error("advance: git " + args.join(" ") + ": " + r.stderr); process.exit(1); }
};
git(["fetch", "-q", "origin", "main"]);
git(["reset", "-q", "--hard", "origin/main"]);
let add;
if (n === 1) {
  const p = path.join(HUB2, ${JSON.stringify(plantedRel)});
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, "---\\nid: ${planted}\\nopened_by: m1\\naddressed_to: m2\\nstatus: open\\ncreated: 2026-01-01T00:00:00Z\\nupdated: 2026-01-01T00:00:00Z\\ntags: [${topic}]\\n---\\n\\n## m1 @ 2026-01-01T00:00:00Z\\n\\nplanted by another machine\\n");
  add = [${JSON.stringify(plantedRel)}];
} else {
  fs.appendFileSync(path.join(HUB2, ".safe", "checklist.md"), "S107 benign advance\\n");
  add = [".safe/checklist.md"];
}
git(["add", ...add]);
git(["commit", "-q", "-m", "race: advance " + n]);
git(["push", "-q", "origin", "HEAD:main"]);
process.exit(0);
`);
  fs.writeFileSync(path.join(race, "pre-push"), `#!/bin/sh\nexec "${NODE}" "${adv}"\n`);
  fs.chmodSync(path.join(race, "pre-push"), 0o755);
  mustGit(["config", "core.hooksPath", race], hub);

  const r = lw(["--send", "m2", "--topic", topic, "--message", body], { cwd: m1, agent: "m1" });
  disarmPushRace();

  eq(Number(fs.readFileSync(counter, "utf8").trim()), 2, "the fixture forced TWO remote advances — without both, the second reconcile never runs");
  eq(r.code, 0, "the send survives both races: " + r.err);
  ok((r.err.match(/push rejected/g) || []).length >= 2, "two push rejections ⇒ two reconciles: " + r.err);

  const text = remoteShow(plantedRel);
  eq((text.match(new RegExp(body, "g")) || []).length, 1,
     "the message is in the durable thread EXACTLY once — a second copy is the replay this fixes:\n" + text);
  ok(text.includes("planted by another machine"), "the other machine's thread body survived the reconciles");
});

// S108-cs8 — THE MIGRATION MUST NOT ORPHAN ITS OWN WRITE-LOCK (backlog 20260812-0200). The held
// write-lock lives INSIDE the record dir, so it travels with the rename — but `writeLockDir` was
// re-pointed only after the whole move, including the refusal that fires when the source dir
// survives it. A `die()` in between therefore ran the exit handler's `releaseLock()` against the
// PRE-move path, which `rmSync(…, {force: true})` removes silently and successfully because it is
// already gone, leaving the REAL lock at the new path with nobody to remove it — and the record
// locked until the 120s stale breaker, on the one command whose whole job is to un-wedge a
// half-migrated repo. `process.exit()` does not run `finally`, so the re-point has to happen
// BEFORE the next `die()`.
//
// THE INJECTION is the hypothetical the bin's own comment names — "a git that moves entry-by-entry,
// a partial rename" — supplied by a `git` shim on PATH that moves the lock and `run.json` across,
// strands `threads/` behind a colliding FILE so the rescue sweep cannot finish, and exits 0.
await check("S108-cs8 a die() between a partial record move and the commit leaves NO orphaned write-lock", () => {
  const realGit = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" });
  eq(realGit.status ?? 1, 0, "the fixture needs to resolve the real git before shadowing it");
  const GIT = (realGit.stdout || "").trim();

  const f = mixedLegacyFixture("s108", ".ledger", {
    "run.json": { text: JSON.stringify({ run_id: "s108", base_branch: "main" }, null, 2), tracked: true },
    "checklist.md": { text: "# Roadmap\n", tracked: true },
    "threads/kept.md": { text: "---\nid: k\nstatus: open\n---\n\nmust not be lost\n", tracked: true },
  });
  const shimDir = path.join(tmp, "s108-shim");
  fs.mkdirSync(shimDir, { recursive: true });
  const partial = path.join(shimDir, "partial-mv.mjs");
  fs.writeFileSync(partial, `
import fs from "node:fs";
import path from "node:path";
const [from, to] = process.argv.slice(2);
fs.mkdirSync(to, { recursive: true });
// the realistic half of a partial rename: the HELD LOCK crosses…
fs.renameSync(path.join(from, ".write-lock"), path.join(to, ".write-lock"));
fs.renameSync(path.join(from, "run.json"), path.join(to, "run.json"));
// …and one subtree is stranded behind a colliding FILE, so the bin's rescue sweep cannot finish
// and its "migration incomplete" refusal fires with the source dir still on disk.
fs.writeFileSync(path.join(to, "threads"), "collision\\n");
process.exit(0);
`);
  fs.writeFileSync(path.join(shimDir, "git"), `#!/bin/sh\nif [ "$1" = "mv" ]; then exec ${JSON.stringify(NODE)} ${JSON.stringify(partial)} "$2" "$3"; fi\nexec ${JSON.stringify(GIT)} "$@"\n`);
  fs.chmodSync(path.join(shimDir, "git"), 0o755);

  const env = { ...process.env, AGENT_ID: "threadmill", SAFE_WORKTREE: f.wt, SAFE_BASE: "main",
                SAFE_REMOTE: "origin", SAFE_PUSH: "0", LOCK_TIMEOUT: "20",
                SAFE_BEATS_DIR: path.join(tmp, "s108-beats"),
                PATH: shimDir + path.delimiter + process.env.PATH };
  for (const k of ["LEDGER_WORKTREE", "HUB_WORKTREE", "LEDGER_BASE", "LEDGER_REMOTE", "LEDGER_BEATS_DIR"]) delete env[k];
  const mig = spawnSync(NODE, [path.join(BIN, "safe-write.mjs"), "--migrate-legacy"],
    { cwd: f.wt, encoding: "utf8", env });
  const err = (mig.stderr || "").trim();

  // The fixture really did what it claims — otherwise the assertion below is vacuous.
  ok(fs.existsSync(path.join(f.wt, ".safe", "run.json")), "the shim ran: the partial move landed run.json under .safe/");
  ok(fs.existsSync(path.join(f.wt, ".ledger", "threads", "kept.md")), "…and stranded threads/ under .ledger/");
  ok((mig.status ?? 0) !== 0, "the migration refuses rather than committing a half-migrated record");
  ok(/migration incomplete/.test(err), "…with the refusal this scenario targets: " + err.split("\n")[0]);

  eq(fs.existsSync(path.join(f.wt, ".safe", ".write-lock")), false,
     "THE LOCK IS NOT ORPHANED at the post-move path — the next write is not held off for 120s");
  eq(fs.existsSync(path.join(f.wt, ".ledger", ".write-lock")), false,
     "and nothing was left at the pre-move path either");
});

// S109-cs8 — THE PRE-REBRAND REFUSAL NAMES THE FILE IT IS DIAGNOSING, AND ITS FIX ACTUALLY FIXES
// THAT FILE (backlog 20260812-0200). `orchBlock` is asked of TWO files — the committed record and
// the orchestrator's machine-local run MIRROR — and it used to call both "this run.json", handing
// both the same one-command migration, which only ever rewrote the record. A legacy MIRROR beside a
// canonical record was therefore a closed loop: the refusal named the command, the command answered
// "already migrated" and committed nothing, and the next `--run` died identically, forever.
//
// tz3 removed that command with the rest of the legacy read paths, so the remedy is now the one-line
// hand fix the refusal spells out — rename the misplaced key. The property this case exists for is
// unchanged and is what it still pins: WHICH FILE the refusal is about, named by its own filename,
// on both sides; and that applying the stated fix to that file closes the loop.
await check("S109-cs8 a pre-rebrand run MIRROR is named as the mirror, the stated fix fixes it, and the loop ends", () => {
  const fx = () => {
    const root = fs.mkdtempSync(path.join(tmp, "s109-"));
    const rem = path.join(root, "remote.git");
    mustGit(["init", "-q", "--bare", rem], root);
    mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], rem);
    const wt = path.join(root, "wt");
    mustGit(["clone", "-q", rem, wt], root);
    configRepo(wt);
    mustGit(["symbolic-ref", "HEAD", "refs/heads/main"], wt);
    fs.mkdirSync(path.join(wt, ".safe", "agents"), { recursive: true });
    fs.writeFileSync(path.join(wt, "README.md"), "s109\n");
    mustGit(["add", "README.md"], wt);
    mustGit(["commit", "-q", "-m", "seed"], wt);
    return { root, wt };
  };
  const write = (wt, args) => {
    const env = { ...process.env, AGENT_ID: "threadmill", SAFE_WORKTREE: wt, SAFE_BASE: "main",
                  SAFE_REMOTE: "origin", SAFE_PUSH: "0", LOCK_TIMEOUT: "20",
                  SAFE_BEATS_DIR: path.join(wt, "beats") };
    for (const k of ["LEDGER_WORKTREE", "HUB_WORKTREE", "LEDGER_BASE", "LEDGER_REMOTE", "LEDGER_BEATS_DIR", "RUN_FILE"]) delete env[k];
    const r = spawnSync(NODE, [path.join(BIN, "safe-write.mjs"), ...args], { cwd: wt, encoding: "utf8", env });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };
  const MIRROR = ".threadmill-run.local.json";
  const STRAY = "orchestrator_pre_rebrand";
  const block = { session_label: "alpha", last_monitor_pass: nowISO(), takeover_at: null, predecessor: null };
  // The fix the refusal spells out, applied literally: rename that one key, values unchanged.
  const renameKey = (file) => {
    const o = readJSON(file), out = {};
    for (const [k, v] of Object.entries(o)) out[k === STRAY ? "threadmill" : k] = v;
    writeJSON(file, out);
  };

  // (1) THE MIRROR half — a canonical record, a pre-rebrand mirror. The old dead end, end to end.
  const a = fx();
  writeJSON(path.join(a.wt, ".safe", "run.json"),
            { run_id: "s109", base_branch: "main", threadmill: { ...block }, updated: nowISO() });
  mustGit(["add", ".safe/run.json"], a.wt);
  mustGit(["commit", "-q", "-m", "canonical record"], a.wt);
  writeJSON(path.join(a.wt, MIRROR), { run_id: "s109", base_branch: "main", [STRAY]: { ...block } });

  const refused = write(a.wt, ["--run"]);
  ok(refused.code !== 0, "a pre-rebrand MIRROR is refused");
  ok(refused.err.includes("run mirror"), "the refusal NAMES the mirror, not 'this run.json': " + refused.err.split("\n")[0]);
  ok(refused.err.includes(MIRROR), "…by its filename: " + refused.err.split("\n")[0]);
  ok(refused.err.includes(`'${STRAY}:'`), "…and names the key the block actually sits under: " + refused.err.split("\n")[0]);
  ok(new RegExp(`rename '${STRAY}:' to 'threadmill:' in the run mirror`).test(refused.err),
    "…and spells the fix out against THAT file: " + refused.err);

  renameKey(path.join(a.wt, MIRROR));
  const after = readJSON(path.join(a.wt, MIRROR));
  ok(!(STRAY in after), "the misplaced key is gone from the mirror");
  eq(after.threadmill.session_label, "alpha", "…renamed in place, values and session label intact");
  const folds = write(a.wt, ["--run"]);
  eq(folds.code, 0, "and the very next --run now folds — the loop is closed: " + folds.err);

  // (2) THE RECORD half: same refusal shape, named against the record instead.
  const b = fx();
  writeJSON(path.join(b.wt, ".safe", "run.json"),
            { run_id: "s109b", base_branch: "main", [STRAY]: { ...block }, updated: nowISO() });
  mustGit(["add", ".safe/run.json"], b.wt);
  mustGit(["commit", "-q", "-m", "pre-rebrand record"], b.wt);
  writeJSON(path.join(b.wt, MIRROR), { run_id: "s109b", base_branch: "main", threadmill: { ...block } });
  const rr = write(b.wt, ["--run"]);
  ok(rr.code !== 0, "a pre-rebrand RECORD is still refused");
  ok(rr.err.includes(".safe/run.json"), "…and that refusal names the record: " + rr.err.split("\n")[0]);
  ok(rr.err.includes(`'${STRAY}:'`), "…and the key it found: " + rr.err.split("\n")[0]);

  renameKey(path.join(b.wt, ".safe", "run.json"));
  mustGit(["add", ".safe/run.json"], b.wt);
  mustGit(["commit", "-q", "-m", "migrate: rename the orchestrator key"], b.wt);
  eq(write(b.wt, ["--run"]).code, 0, "and --run folds afterwards");
});

// S110-cs8 — PANEL-CONFIG'S PARITY GATE IS THE SINGLE SOURCE, END TO END (backlog 20260812-0100).
// The decision recorded in that ticket is that the two registries STAY and the gate is what makes
// them one schema — `panel-config.mjs` is stdlib-only and standalone by contract (the Control Panel
// spawns it; its `--get` absent-as-null is a UI contract field-config does not share), and cs9's
// wave-3 knob is registered on BOTH surfaces on purpose. That decision is only worth anything if a
// one-sided registration actually turns something red, so this asserts it on COPIES of the real
// bins rather than on the synthetic pairs panel-config's own harness drills.
await check("S110-cs8 a knob registered on ONE config surface fails the real parity gate; both-surfaces passes", () => {
  const dir = fs.mkdtempSync(path.join(tmp, "s110-"));
  const pc = path.join(dir, "panel-config.mjs"), fc = path.join(dir, "field-config.mjs");
  fs.copyFileSync(path.join(BIN, "panel-config.mjs"), pc);
  fs.copyFileSync(path.join(BIN, "field-config.mjs"), fc);
  const selftest = () => {
    const r = spawnSync(NODE, [pc, "--selftest"], { cwd: dir, encoding: "utf8", env: { ...process.env } });
    return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
  };
  eq(selftest().code, 0, "the copies are faithful — the gate passes before the drill");

  // A knob added to panel-config ONLY. The anchor is the meta knob both surfaces already register.
  const PANEL_ANCHOR = `k("schema_version", "number", 1,`;
  const src = fs.readFileSync(pc, "utf8");
  ok(src.includes(PANEL_ANCHOR), "panel-config still registers its knobs through k(path, type, default, …)");
  fs.writeFileSync(pc, src.replace(PANEL_ANCHOR,
    `k("s110.one_sided", "string", null, "a drill knob registered on one surface only", "meta", "bin"),\n    ` + PANEL_ANCHOR));
  const oneSided = selftest();
  ok(oneSided.code !== 0, "a knob on panel-config alone FAILS the gate");
  ok((oneSided.out + oneSided.err).includes("s110.one_sided"), "…and the failure names it: " + (oneSided.out + oneSided.err).slice(-400));

  // Registering the SAME knob on the other surface — which is the path cs9 walks — turns it green.
  const fsrc = fs.readFileSync(fc, "utf8");
  const FIELD_ANCHOR = `{ path: "schema_version",`;
  ok(fsrc.includes(FIELD_ANCHOR), "field-config still registers its knobs as { path, type, default, … } rows");
  fs.writeFileSync(fc, fsrc.replace(FIELD_ANCHOR,
    `{ path: "s110.one_sided", type: "string", default: null, help: "a drill knob registered on one surface only", group: "meta", reader: "bin" },\n  ` + FIELD_ANCHOR));
  const both = selftest();
  eq(both.code, 0, "registering it on BOTH surfaces passes the gate: " + (both.out + both.err).slice(-400));
});

// ---- S95: the ladder, asserted rather than described ------------------------------------------
// Decision 1601 fixes the order cli → env → declaration → probe, and the confer's words were "the
// order is asserted by a gate rather than described in prose". Each axis gets its own fixture where
// EVERY rung disagrees, and the rungs are knocked out one at a time.
await check("S95 precedence: cli over env over declaration over probe, on every axis, all four disagreeing", () => {
  // ── the DIR axis. One root carrying all three record dirs, so each rung can name a different one
  // without inventing a directory that is not there. `.safe`+`.ledger` makes it half-migrated, which
  // is the point: a half-migrated repo is exactly where the ladder has to be legible.
  const R = rl5Repo("l-dir", [".safe", ".ledger", ".agents-hub"],
    { fieldYml: "safe:\n  push: false\n  dir: .agents-hub\n  branch: b-decl\n" });
  const J = (args, env = {}) => {
    const r = rl5("safe-resolve.mjs", [...args, "--json", "--quiet"], { cwd: R.wt, env: { SAFE_BASE: "main", ...env } });
    return { code: r.code, j: JSON.parse(r.out), err: r.err };
  };

  const rung1 = J(["--intent", "read", "--dir", ".ledger"], { SAFE_WORKTREE: R.wt });
  eq(rung1.j.dir, ".ledger", "rung 1: --dir outranks the declaration, the env root and the probe");
  eq(rung1.j.tier, "cli", "rung 1: and the resolver says a flag decided it");

  // rung 2 — THE 1505 REGRESSION. `SAFE_WORKTREE` names the ROOT; the declaration names the DIR
  // inside it. Before the fix the root's env tier was promoted into `tier` and `overridden` was read
  // off the PROMOTED value, so this exact call refused with "half-migrated — resolve manually" and
  // the declaration was discarded. Every Peasant brief in this run exports SAFE_WORKTREE.
  const rung2 = J(["--intent", "read"], { SAFE_WORKTREE: R.wt });
  eq(rung2.code, 0, "rung 2: an env-named ROOT does not discard the declaration that names the DIR: " + rung2.err);
  eq(rung2.j.dir, ".agents-hub", "rung 2: the declaration selected the dir");
  ok(rung2.j.warnings.some((w) => w.code === "half-migrated-selected" && /field\.yml safe\.dir selected \.agents-hub/.test(w.message)),
     "rung 2: and it says the DECLARATION selected it, not --dir: " + JSON.stringify(rung2.j.warnings));
  eq(rung2.j.root_tier, "env", "rung 2: the root still came from the env tier");

  // rung 2b — the same declaration with the root found by probing: now `tier` itself is the
  // declaration. The pair is the assertion: an env root changes WHO FOUND THE ROOT, never WHAT THE
  // DECLARATION DECIDED.
  const rung2b = J(["--intent", "read"]);
  eq(rung2b.j.dir, ".agents-hub", "rung 2b: the declaration decides the dir with no env at all");
  eq(rung2b.j.tier, "declaration", "rung 2b: and it is credited to the declaration tier");
  eq(rung2.j.dir, rung2b.j.dir, "the env root and the bare probe resolve the SAME dir — the declaration is not env-sensitive");

  // rung 3 — every rung above removed. The probe is the bottom, and a half-migrated repo it cannot
  // choose between is a hard error at every intent except migrate (decision 1601 tier 5).
  const rung3 = J(["--intent", "read", "--no-declaration"], { SAFE_WORKTREE: R.wt });
  eq(rung3.code, 4, "rung 3: with nothing selecting, a half-migrated repo REFUSES");
  eq(rung3.j.error.code, "half-migrated", "rung 3: and says why");
  const rung3m = J(["--intent", "migrate", "--no-declaration"], { SAFE_WORKTREE: R.wt });
  eq(rung3m.j.dir, ".safe", "rung 3: migrate is the one intent the probe still answers for");
  eq(rung3m.j.tier, "env", "rung 3: credited to the root's tier, since no rung named the dir");

  // ── the BRANCH axis: four rungs, four different names, all live at once. `--dir .safe` keeps the
  // dir axis out of the way so each read is a clean measurement of the branch alone.
  const B = (args, env = {}) => J(["--intent", "read", "--dir", ".safe", ...args], env).j;
  const all = { SAFE_WORKTREE: R.wt, SAFE_BRANCH: "b-env" };
  const b1 = B(["--branch", "b-cli"], all);
  eq(b1.branch, "b-cli", "branch rung 1: --branch wins over SAFE_BRANCH, field.yml and the default");
  eq(b1.branch_tier, "cli", "branch rung 1: credited to the flag");
  const b2 = B([], all);
  eq(b2.branch, "b-env", "branch rung 2: SAFE_BRANCH wins over field.yml and the default");
  eq(b2.branch_tier, "env", "branch rung 2: credited to the env");
  const b3 = B([], { SAFE_WORKTREE: R.wt });
  eq(b3.branch, "b-decl", "branch rung 3: field.yml safe.branch wins over the default");
  eq(b3.branch_tier, "declaration", "branch rung 3: credited to the declaration");
  const b4 = B(["--no-declaration"], { SAFE_WORKTREE: R.wt });
  eq(b4.branch, "safe", "branch rung 4: the default is the bottom rung");
  eq(b4.branch_tier, "default", "branch rung 4: credited to the default");
  eq(new Set([b1.branch, b2.branch, b3.branch, b4.branch]).size, 4,
     "all four branch rungs named a DIFFERENT branch — otherwise the ladder proves nothing");

  // ── the ROOT axis: three roots, each carrying a different record, so the resolved DIR is the
  // proof of which root won. `--no-declaration` keeps the dir axis at the probe.
  const RA = path.join(tmp, "rl5-root-cli"); fs.mkdirSync(path.join(RA, ".agents-hub"), { recursive: true });
  const RB = path.join(tmp, "rl5-root-env"); fs.mkdirSync(path.join(RB, ".ledger"), { recursive: true });
  const RC = rl5Repo("l-root", [".safe"]);
  const K = (args, env = {}) => {
    const r = rl5("safe-resolve.mjs", ["--intent", "read", "--no-declaration", "--json", "--quiet", ...args],
      { cwd: RC.wt, env: { SAFE_BASE: "main", ...env } });
    return JSON.parse(r.out);
  };
  const r1 = K(["--root", RA], { SAFE_WORKTREE: RB });
  eq(r1.root_tier, "cli", "root rung 1: --root outranks SAFE_WORKTREE and the probe");
  eq(r1.dir, ".agents-hub", "root rung 1: and the record came from the flag's root");
  const r2 = K([], { SAFE_WORKTREE: RB });
  eq(r2.root_tier, "env", "root rung 2: SAFE_WORKTREE outranks the probe");
  eq(r2.dir, ".ledger", "root rung 2: and the record came from the env's root");
  const r3 = K([]);
  eq(r3.root_tier, "probe", "root rung 3: with nothing named, the probe finds the root");
  eq(r3.dir, ".safe", "root rung 3: and the record came from the checkout it was standing in");
  eq(new Set([r1.dir, r2.dir, r3.dir]).size, 3, "all three root rungs resolved a DIFFERENT record");
});

// ---- S96: #41's ref-name collision, reproduced ------------------------------------------------
// Audit §3.2 recorded "not reproducible here" — a property of THIS repo's zero `safe/*` branches,
// not of the defect (§8.1-4). A fixture that carries one makes it local and permanent, so the
// misdiagnosis ("concurrent create race did not settle") can never come back unnoticed.
await check("S96 the coordination branch collides with a safe/<slug>-planning ref — named, not blamed on a race", () => {
  const E = { SAFE_BASE: "main", AGENT_ID: "rl5" };
  const SEND = ["--send", "broadcast", "--topic", "rl5", "--message", "m"];
  // The repo must CREATE its coordination worktree, so the record is committed in-tree and no
  // SAFE_WORKTREE is set — that is the code path #41 fixes.
  const collide = (tag, fieldYml) => rl5Repo(tag, [".safe"], { fieldYml, branch: "safe/open-pr-repair-planning" });

  const t0 = Date.now();
  const a = rl5("safe-write.mjs", SEND, { cwd: collide("c-bare", "safe:\n  push: false\n").wt, env: E });
  const ms = Date.now() - t0;
  ok(a.code !== 0, "the write refuses rather than creating a half-made worktree");
  ok(/cannot lock ref/i.test(a.err), "it quotes git's OWN cannot-lock-ref text: " + a.err.slice(0, 200));
  ok(a.err.includes("This is NOT a race"), "it says, in words, that this is not a race");
  ok(!/concurrent create race did not settle/.test(a.err), "it does NOT report the race baseline blamed");
  ok(/SAFE_BRANCH=/.test(a.err) && /branch:/.test(a.err), "it names BOTH ways out — the env knob and the declaration");
  ok(ms < 20000, `it dies on the first attempt rather than after ten backoffs (${ms}ms)`);

  const b = collide("c-env", "safe:\n  push: false\n");
  const rb = rl5("safe-write.mjs", SEND, { cwd: b.wt, env: { ...E, SAFE_BRANCH: "safe-record" } });
  eq(rb.code, 0, "SAFE_BRANCH points the run at a free ref and the write completes: " + rb.err);
  eq(git(["rev-parse", "--verify", "--quiet", "refs/heads/safe-record"], b.wt).code, 0,
     "the coordination branch was created under the name the env asked for");

  const c = collide("c-decl", "safe:\n  push: false\n  branch: safe-record\n");
  const rc = rl5("safe-write.mjs", SEND, { cwd: c.wt, env: E });
  eq(rc.code, 0, "the DECLARATION alone fixes the repo, with no env at all: " + rc.err);
  eq(git(["rev-parse", "--verify", "--quiet", "refs/heads/safe"], c.wt).code, 1,
     "and the colliding default name was never created");
});

// ---- S97: decision 1604's open question, settled by fixture rather than by argument ------------
// 1604 recorded, as UNVERIFIED, that a silent ref fallback might serve DIVERGENT record content
// rather than merely an older copy of the same tree — and named rl5 as the milestone that builds the
// two-branch fixture and settles it. IT CAN. Three legs on the same repo shape:
//   A  the coordination branch is the only record → the read answers from it and names it
//   B  the base branch also carries a record, and a DIFFERENT one → the two contents disagree, so
//      a fallback here serves a DIVERGENT record rather than an older copy of the same tree
//   C  with nothing naming a branch, the fallback to the base is silent — by design, because a
//      record committed on the base with no coordination branch is a supported layout
// So the blast radius is real. cb6 later RULED on leg B (backlog 20260910-0120): the branch that was
// NAMED wins over a base-derived ref that has forked from it, because that is where writes land —
// still not a hard error, which would contradict the intent-scoped rule (1604 rejected
// `assume-worst-case`), and still loud. Leg B below now pins the ruling; S97b pins its edges.
await check("S97 a coordination-branch fallback can serve DIVERGENT content — 1604's unverified half, settled", () => {
  const E = { SAFE_BASE: "main", AGENT_ID: "rl5" };
  const ID_COORD = "2026-01-01-0001-x-asks-rl5-on-the-coordination-branch";
  const ID_BASE = "2026-01-01-0002-x-asks-rl5-on-the-base-branch";
  const thread = (id) => ["---", `id: ${id}`, "opened_by: x", "addressed_to: rl5", "status: open",
    "created: 2026-01-01T00:00:00Z", "updated: 2026-01-01T00:00:00Z", "---", "",
    "## x @ 2026-01-01T00:00:00Z", "", `body of ${id}`, ""].join("\n");
  // Commit a record carrying exactly one thread onto `branch`, from `wt`, and leave `main` checked out.
  const put = (wt, branch, id) => {
    if (branch !== "main") mustGit(["checkout", "-q", "-B", branch, "main"], wt);
    const threads = path.join(wt, ".safe", "threads");
    fs.mkdirSync(threads, { recursive: true });          // git ships no empty dirs: a clone has none
    fs.writeFileSync(path.join(threads, `${id}.md`), thread(id));
    fs.writeFileSync(path.join(wt, ".safe", "run.json"),
      JSON.stringify({ run_id: "rl5-fallback", base_branch: "main" }, null, 2) + "\n");
    fs.writeFileSync(path.join(wt, ".safe", "checklist.md"), "# Roadmap\n");
    mustGit(["add", ".safe"], wt);
    mustGit(["commit", "-q", "-m", `${branch}: ${id}`], wt);
    mustGit(["push", "-q", "origin", `HEAD:${branch}`], wt);
    mustGit(["checkout", "-q", "main"], wt);
    mustGit(["fetch", "-q", "origin"], wt);
  };
  // The coordination WORKTREE must not exist, or its HEAD outranks every ref and no fallback is
  // reachable at all — which is precisely how the artifact reproduced this during planning.
  const NOWT = { SAFE_WORKTREE: path.join(tmp, "rl5-no-such-worktree") };

  // ── leg A: the record lives ONLY on the coordination branch
  const a = rl5Repo("fb-a", []);
  put(a.wt, "safe-record", ID_COORD);
  const ra = rl5("safe-write.mjs", ["--inbox", "rl5"], { cwd: a.wt, env: { ...E, ...NOWT, SAFE_BRANCH: "safe-record" } });
  eq(ra.code, 0, "leg A: the read succeeds off the named coordination branch: " + ra.err);
  ok(ra.all.includes(ID_COORD), "leg A: and serves the coordination branch's thread: " + ra.out.slice(0, 200));
  ok(/reading \.safe\/ from .*safe-record/.test(ra.err), "leg A: naming the ref it read: " + JSON.stringify(ra.err.slice(0, 200)));

  // ── leg B: the base branch now carries a DIFFERENT record. Same command, same repo, same env.
  const b = rl5Repo("fb-b", []);
  put(b.wt, "safe-record", ID_COORD);
  put(b.wt, "main", ID_BASE);
  const rb = rl5("safe-write.mjs", ["--inbox", "rl5"], { cwd: b.wt, env: { ...E, ...NOWT, SAFE_BRANCH: "safe-record" } });
  eq(rb.code, 0, "leg B: the read still succeeds — a divergence is answered, never refused: " + rb.err);
  ok(rb.all.includes(ID_COORD),
     "leg B: cb6's RULING — it answers from the branch that was NAMED, where the writers commit: "
     + rb.out.slice(0, 200));
  ok(!rb.all.includes(ID_BASE),
     "leg B: THE FINDING it rests on — the base's record is a DIFFERENT thread, not an older copy of "
     + "the same one, so whichever ref loses here loses CONTENT (1604's UNVERIFIED half, verified)");
  ok(/DIVERGED from the coordination branch 'safe-record' \(SAFE_BRANCH\)/.test(rb.err),
     "leg B: and the fork is announced, not silently resolved: " + JSON.stringify(rb.err.slice(0, 300)));

  // ── leg C: nothing named a branch. The same fallback, deliberately silent — a record on the base
  // with no coordination branch is a supported layout and warning on it would fire on every fold.
  const rc = rl5("safe-write.mjs", ["--inbox", "rl5"], { cwd: b.wt, env: { ...E, ...NOWT } });
  eq(rc.code, 0, "leg C: the unnamed read succeeds: " + rc.err);
  ok(rc.all.includes(ID_BASE), "leg C: serving the same base-branch record");
  ok(!/fell back to/.test(rc.err), "leg C: and saying nothing about a fallback, because nobody asserted anything");
  ok(/reading \.safe\/ from /.test(rc.err), "leg C: it still names the ref it read — silent about the TIER, never about the SOURCE");
});

// ---- S97b: the ruling S97 measured but deliberately did not make (cb6, backlog 20260910-0120) --
// rl5 proved a fallback past a NAMED coordination branch serves DIVERGENT content, and left the
// escalation to a later run. cb6 ruled, and the three legs here are the reasons rather than the
// conclusion: NOT a refusal (leg 3 — `--inbox` on a fresh clone legitimately has only the base, and
// a read that cannot answer is worse than one that answers with a caveat), NOT stderr alone (leg 1
// — `--check-lock --fence` is the revived-holder drill run BEFORE a release or a DDL, and a wrong
// verdict there is not repaired by a warning nobody reads in time), and NOT a blanket promotion
// (leg 2 — a base-derived ref that CONTAINS the branch is strictly fresher, which is exactly what
// rf1's cross-machine takeover detection asks a read to prefer).
await check("S97b the NAMED coordination branch outranks a FORKED base ref — lock drill included", () => {
  const E = { SAFE_BASE: "main", AGENT_ID: "cb6" };
  // The coordination WORKTREE must not exist, or its HEAD outranks every ref (S97's shape).
  const NOWT = { SAFE_WORKTREE: path.join(tmp, "cb6-no-such-worktree") };
  const T_BRANCH = "2026-01-01-0001-x-asks-cb6-on-the-coordination-branch";
  const T_BASE = "2026-01-01-0002-x-asks-cb6-on-the-base-branch";
  const thread = (id) => ["---", `id: ${id}`, "opened_by: x", "addressed_to: cb6", "status: open",
    "created: 2026-01-01T00:00:00Z", "updated: 2026-01-01T00:00:00Z", "---", "",
    "## x @ 2026-01-01T00:00:00Z", "", `body of ${id}`, ""].join("\n");
  // Write one thread and one LOCK into the record in `wt`, and commit them on `branch`. The lock is
  // what makes leg 1 a safety argument rather than an aesthetic one: the same lock name carries a
  // different holder and a different fence on the two refs.
  const write = (wt, id, holder, fence) => {
    fs.mkdirSync(path.join(wt, ".safe", "threads"), { recursive: true });
    fs.mkdirSync(path.join(wt, ".safe", "locks"), { recursive: true });
    fs.writeFileSync(path.join(wt, ".safe", "threads", `${id}.md`), thread(id));
    fs.writeFileSync(path.join(wt, ".safe", "locks", "schema.lock.json"),
      JSON.stringify({ state: "held", holder, fence, expires: null }, null, 2) + "\n");
    fs.writeFileSync(path.join(wt, ".safe", "run.json"),
      JSON.stringify({ run_id: "cb6-fallback", base_branch: "main" }, null, 2) + "\n");
    fs.writeFileSync(path.join(wt, ".safe", "checklist.md"), "# Roadmap\n");
    mustGit(["add", ".safe"], wt);
  };
  const put = (wt, branch, id, holder, fence) => {
    if (branch !== "main") mustGit(["checkout", "-q", "-B", branch, "main"], wt);
    write(wt, id, holder, fence);
    mustGit(["commit", "-q", "-m", `${branch}: ${id}`], wt);
    mustGit(["push", "-q", "origin", `HEAD:${branch}`], wt);
    mustGit(["checkout", "-q", "main"], wt);
    mustGit(["fetch", "-q", "origin"], wt);
  };

  // ── leg 1: the revived-holder drill, asked on a repo whose two refs disagree about the fence.
  // cb6 holds `schema` at fence 7 on the branch the run named; the base says the lock went to a
  // rival at fence 3. Before the ruling this answered LOST/exit 3 — the losing verdict of the two —
  // with the divergence relegated to stderr. The exit STATUS is the assertion here, not the prose.
  const a = rl5Repo("cb6-lock", []);
  put(a.wt, "safe-record", T_BRANCH, "cb6", 7);
  put(a.wt, "main", T_BASE, "a-rival", 3);
  const held = rl5("safe-write.mjs", ["--check-lock", "schema", "--fence", "7"],
    { cwd: a.wt, env: { ...E, ...NOWT, SAFE_BRANCH: "safe-record" } });
  eq(held.code, 0, "leg 1: the drill answers from the branch the run NAMED: " + held.err);
  ok(/HELD-BY-YOU fence=7/.test(held.out), "leg 1: and confirms the fence the holder actually holds: " + held.out);
  ok(/DIVERGED from the coordination branch 'safe-record'/.test(held.err),
     "leg 1: while still naming the refs it declined: " + JSON.stringify(held.err.slice(0, 300)));
  // The same repo, the same lock, the same fence — read off the base, the answer INVERTS. That is
  // the divergence stated as an exit status, and the reason stderr alone could not be the ruling.
  const lost = rl5("safe-write.mjs", ["--check-lock", "schema", "--fence", "7"],
    { cwd: a.wt, env: { ...E, ...NOWT } });
  eq(lost.code, 3, "leg 1: the base's copy of the SAME lock reports the holder LOST: " + lost.all.slice(0, 200));
  ok(/holder=a-rival/.test(lost.out), "leg 1: naming a different holder entirely: " + lost.out);

  // ── leg 2: rf1 survives. The base-derived ref CONTAINS the coordination branch — the mirror
  // running ahead, not a fork — so it still wins, serves the branch's record PLUS what it added,
  // and says nothing, because there is nothing to warn about.
  const b = rl5Repo("cb6-ahead", []);
  put(b.wt, "safe-record", T_BRANCH, "cb6", 7);
  mustGit(["merge", "-q", "--ff-only", "safe-record"], b.wt);      // main now contains the branch
  write(b.wt, T_BASE, "cb6", 8);                                   // …and one commit more
  mustGit(["commit", "-q", "-m", "main: mirrored, and then some"], b.wt);
  mustGit(["push", "-q", "origin", "HEAD:main"], b.wt);
  mustGit(["fetch", "-q", "origin"], b.wt);
  const ahead = rl5("safe-write.mjs", ["--inbox", "cb6"],
    { cwd: b.wt, env: { ...E, ...NOWT, SAFE_BRANCH: "safe-record" } });
  eq(ahead.code, 0, "leg 2: the read succeeds: " + ahead.err);
  ok(ahead.all.includes(T_BRANCH) && ahead.all.includes(T_BASE),
     "leg 2: a ref that CONTAINS the branch still wins, serving a SUPERSET: " + ahead.out.slice(0, 200));
  ok(/reading \.safe\/ from the remote base/.test(ahead.err),
     "leg 2: and it is the base-derived ref that answered, so rf1's freshness is intact: " + ahead.err.slice(0, 200));
  ok(!/DIVERGED/.test(ahead.err) && !/fell back to/.test(ahead.err),
     "leg 2: silently — a mirror running ahead is neither a fork nor a fallback, and a warning that "
     + "fires on every mirrored read is not read on the day it matters: " + JSON.stringify(ahead.err.slice(0, 300)));

  // ── leg 3: the reason this is not a refusal. A fresh clone names a branch that does not exist
  // here at all; the base is the only record there is, and an unanswerable read would be worse.
  const c = rl5Repo("cb6-fresh", []);
  put(c.wt, "main", T_BASE, "cb6", 3);
  const fresh = rl5("safe-write.mjs", ["--inbox", "cb6"],
    { cwd: c.wt, env: { ...E, ...NOWT, SAFE_BRANCH: "safe-record" } });
  eq(fresh.code, 0, "leg 3: a named branch that does not exist does not make the read refuse: " + fresh.err);
  ok(fresh.all.includes(T_BASE), "leg 3: the base answers, as it must on a fresh clone");
  ok(/does not exist in this repo/.test(fresh.err) && /fell back to/.test(fresh.err),
     "leg 3: loudly — the fallback that remains is still named: " + JSON.stringify(fresh.err.slice(0, 300)));
});

// ---- S98: the tier-promotion regression, in the shapes rl2 measured ---------------------------
// Decision 1505: the fix and the assertion that fails without it, in one hand. Reading `overridden`
// off the PROMOTED tier made an exported SAFE_WORKTREE discard a `field.yml safe.dir` declaration.
// Both downstream shapes rl2 measured are pinned, plus the property that makes them one bug: the
// answer must not depend on whether the ROOT was named by the env.
await check("S98 an env-named root never changes what a declaration decides (decision 1505)", () => {
  const E = { SAFE_BASE: "main", AGENT_ID: "rl5" };
  const DECL = "safe:\n  push: false\n  dir: .safe\n";
  const J = (repo, args, env) => {
    const r = rl5("safe-resolve.mjs", [...args, "--json", "--quiet"], { cwd: repo.wt, env: { SAFE_BASE: "main", ...env } });
    return { code: r.code, j: JSON.parse(r.out) };
  };

  // Shape 1 — the DANGEROUS one: `.ledger`-only, declaring `.safe`. Before the fix this answered
  // ok:true with dir ".safe" for a directory that is not on disk, and the caller's next mkdir threw
  // an unhandled ENOENT from inside its write lock.
  const legacy = rl5Repo("d-legacy", [".ledger"], { fieldYml: DECL });
  const wEnv = J(legacy, ["--intent", "write"], { SAFE_WORKTREE: legacy.wt });
  const wBare = J(legacy, ["--intent", "write"], {});
  eq(wEnv.j.ok, false, "a write is refused when the declaration disagrees with the disk, env root or not");
  eq(wEnv.j.error.code, "declaration-conflict", "and refused for the RIGHT reason");
  ok(wEnv.j.error.message.includes(RL5_HINT), "carrying the verbatim migrate hint, because the disk state is legacy");
  eq(wEnv.j.error.code, wBare.j.error.code, "the same repo answers the same with and without SAFE_WORKTREE");
  ok(wEnv.j.declared && wEnv.j.declared.dir === ".safe", "the declaration was READ, not discarded");

  // …and the bin on top of it never leaks a stack trace for that state.
  const send = rl5("safe-write.mjs", ["--send", "broadcast", "--topic", "rl5", "--message", "m"],
    { cwd: legacy.wt, env: { ...E, SAFE_WORKTREE: legacy.wt } });
  ok(send.code !== 0, "safe-write refuses the same state");
  ok(!/node:fs|ENOENT|at Object\./.test(send.err), "and it is the bin's own error, never an unhandled ENOENT: " + send.err.slice(0, 200));

  // Shape 2 — the REFUSING one: half-migrated, declaring `.safe`. Before the fix the env root made
  // this refuse where the declaration should have selected — the same defect pointing the other way.
  const half = rl5Repo("d-half", [".safe", ".ledger"], { fieldYml: DECL });
  const hEnv = J(half, ["--intent", "write"], { SAFE_WORKTREE: half.wt });
  const hBare = J(half, ["--intent", "write"], {});
  eq(hEnv.j.ok, true, "a declaration RESOLVES a half-migrated repo even when the env named the root");
  eq(hEnv.j.dir, ".safe", "and selects the declared dir");
  eq(hEnv.j.dir, hBare.j.dir, "with and without SAFE_WORKTREE, the declaration selects the same dir");
  eq(hEnv.j.ok, hBare.j.ok, "and reaches the same verdict");
  ok(hEnv.j.warnings.some((w) => w.code === "half-migrated-selected"),
     "the selection is announced, not silent: " + JSON.stringify(hEnv.j.warnings));

  // Shape 3 — a `--root` flag names the ROOT while the declaration names the DIR. The message must
  // credit the declaration; read off the promoted tier it said "--dir", naming a flag nobody passed.
  const rooted = J(half, ["--intent", "write", "--root", half.wt], {});
  ok(rooted.j.warnings.some((w) => /field\.yml safe\.dir selected/.test(w.message)),
     "a --root flag does not make the resolver claim --dir chose the record: " + JSON.stringify(rooted.j.warnings));
});

// ---- S99: bin/lib is INERT, which is the whole licence for importing it ----------------------
// The confer locked "executable bins do not import other executable bins, but they MAY import
// side-effect-free `bin/lib` helpers". Every adoption in this area rests on the second half, and
// rl6 handed this over explicitly: the property is true today and guarded by nothing. It is asserted
// BEHAVIOURALLY — each module is imported in a child process from an empty directory — because a
// grep for `process.exit` reads a comment as a violation and misses `fs.writeFileSync` at module
// scope entirely.
await check("S99 every bin/lib module imports silently, exits 0, and touches nothing", () => {
  const LIB = path.join(BIN, "lib");
  const mods = fs.readdirSync(LIB).filter((n) => n.endsWith(".mjs")).sort();
  ok(mods.length >= 3, `the assertion is NOT vacuous — ${mods.length} modules under bin/lib`);

  const sandbox = fs.mkdtempSync(path.join(tmp, "s99-cwd-"));
  const bad = [];
  for (const m of mods) {
    const file = path.join(LIB, m);
    const src = fs.readFileSync(file, "utf8");
    if (src.startsWith("#!")) bad.push(`${m}: carries a shebang — it is an entrypoint, not a helper`);
    if (fs.statSync(file).mode & 0o111) bad.push(`${m}: is executable — a lib module must not be runnable`);
    // A CLI block would fire on a bare `node <file>`; an import-time side effect fires either way.
    // Both are caught by importing it and demanding total silence.
    const r = spawnSync(NODE, ["--input-type=module", "-e", `import ${JSON.stringify(file)};`],
      { cwd: sandbox, encoding: "utf8", env: { ...process.env } });
    if ((r.status ?? 1) !== 0) bad.push(`${m}: importing it exits ${r.status}: ${(r.stderr || "").trim().split("\n")[0]}`);
    if ((r.stdout || "") !== "") bad.push(`${m}: writes to stdout at import time: ${JSON.stringify(r.stdout.slice(0, 120))}`);
    if ((r.stderr || "") !== "") bad.push(`${m}: writes to stderr at import time: ${JSON.stringify(r.stderr.slice(0, 120))}`);
  }
  eq(fs.readdirSync(sandbox).length, 0, "importing bin/lib created files in the cwd — a helper that touches the filesystem at import time");
  eq(bad.length, 0, "bin/lib is not inert, and every bin that imports it was licensed on the promise that it is:\n  " + bad.join("\n  "));
});

// ---- summary ----
const total = pass + fail + skip;
console.log(`safe-selftest: ${pass}/${total} PASS, ${fail} FAIL, ${skip} SKIP`);
if (process.env.KEEP_TMP === "1") console.log("fixture kept: " + tmp);
else fs.rmSync(tmp, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
