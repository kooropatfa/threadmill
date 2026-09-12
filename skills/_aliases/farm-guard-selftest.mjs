#!/usr/bin/env node
// farm-guard-selftest.mjs — pins ticket 20260808-0700 (an install run from a temp checkout
// repointed the skill farm at a dir that was later deleted, killing its slash-commands
// machine-wide) and the guard that now refuses it: skills/_aliases/farm-guard.mjs.
//
// It also pins the other half of the farm's lifecycle (ticket 20260911-0640, half b): an install
// used to ADD only, so an entry whose skill the checkout renamed or dropped dangled forever. The
// installers now RECONCILE — every farm entry pointing into this checkout under a name it no longer
// ships is REPORTED, classed renamed (the checkout ships it under a new name) or dropped (it ships
// no successor), and removed only on the explicit --prune. The fixtures below build a farm carrying
// retired names on purpose: recognizing a name is how a stale entry gets REPORTED instead of silently
// deleted. They use the two names still in farm-guard's RENAMED map (`multi-agent-hub` and
// `parallel-work`, retired into the orchestrator skill at eafe93c); tz3 removed the pre-rebrand
// orchestrator names from that map on the operator's decision, and farm-guard.mjs records what that
// costs. C17 is the one place the old word still appears here, because an assertion that a string is
// ABSENT has to name the string.
//
// FIXTURES ONLY — the rule this harness is built around. Every farm, every source checkout and
// HOME itself live under one scratch dir from os.tmpdir(). The installer is only ever driven with
// `--target <fixture farm>`, and its environment pins HOME, CLAUDE_SKILLS_DIR, CODEX_HOME,
// OPENCODE_SKILLS_DIR and XDG_CONFIG_HOME inside the scratch dir as well, so even a stray
// `--claude` would land in a fixture. The operator's real ~/.claude/skills is READ (lstat +
// readlink, never written) before and after the drill, and the run FAILS if one entry differs.
//
// Each fixture source is a small copy of THIS checkout's install.sh + farm-guard.mjs plus a few
// stub skills, so what runs is the real installer and the real guard, never a re-implementation.
// THREADMILL_EPHEMERAL_ROOTS is pinned to <scratch>/eph (which plays $TMPDIR) so <scratch>/durable
// can play ~/projects; one case unsets it to prove the default list catches the real temp dir.
//
//   node skills/_aliases/farm-guard-selftest.mjs
//   exit 0 = all PASS · 1 = a FAIL · 2 = could not run (no git, no symlinks) · KEEP_TMP=1 keeps it
//
// install.sh needs bash; where there is none, its cases SKIP by name and the guard's own cases
// still run. install.ps1 is not EXECUTED here (no PowerShell is assumed) — it calls the same
// farm-guard.mjs, and C17 pins its text statically: no pre-rebrand link, the reconcile wired in.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fs.realpathSync(fileURLToPath(import.meta.url)));   // <repo>/skills/_aliases
const REPO = path.resolve(HERE, "..", "..");
const INSTALL_SH = path.join(REPO, "install.sh");
const GUARD = path.join(HERE, "farm-guard.mjs");

let nPass = 0, nFail = 0;
const check = (name, cond, info = "") => {
  if (cond) { nPass++; console.log(`PASS ${name}`); }
  else { nFail++; console.log(`FAIL ${name}${info ? ` — ${String(info).trim().slice(0, 900)}` : ""}`); }
};
const skip = (name, why) => console.log(`SKIP ${name} — ${why}`);
const cannotRun = (why) => { console.log(`farm-guard-selftest: COULD NOT RUN — ${why}`); process.exit(2); };

// ── the real farm, read-only: snapshotted now, compared at the end ─────────────────────────────
const REAL_FARM = path.join(os.homedir(), ".claude", "skills");
function snapshot(dir) {
  let names;
  try { names = fs.readdirSync(dir).sort(); } catch { return "(absent)"; }
  return names.map((n) => {
    const p = path.join(dir, n);
    try {
      const st = fs.lstatSync(p);
      return `${n}\t${st.isSymbolicLink() ? fs.readlinkSync(p) : st.isDirectory() ? "<dir>" : "<file>"}`;
    } catch { return `${n}\t<vanished>`; }
  }).join("\n");
}
const realFarmBefore = snapshot(REAL_FARM);

// ── scratch tree ───────────────────────────────────────────────────────────────────────────────
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "farm-guard-selftest-")));
const HOME = path.join(tmp, "home");
const EPH = path.join(tmp, "eph");         // plays $TMPDIR — the pinned ephemeral root
const DUR = path.join(tmp, "durable");     // plays ~/projects — outside every pinned root
fs.mkdirSync(HOME, { recursive: true });
fs.mkdirSync(EPH, { recursive: true });
fs.mkdirSync(DUR, { recursive: true });

function envFor(extra = {}, unset = []) {
  const env = {
    ...process.env,
    HOME,
    CLAUDE_SKILLS_DIR: path.join(HOME, ".claude", "skills"),
    CODEX_HOME: path.join(HOME, ".codex"),
    OPENCODE_SKILLS_DIR: path.join(HOME, ".config", "opencode", "skills"),
    XDG_CONFIG_HOME: path.join(HOME, ".config"),
    THREADMILL_EPHEMERAL_ROOTS: EPH,
    GIT_CEILING_DIRECTORIES: tmp,           // git never walks above the scratch dir
    ...extra,
  };
  for (const k of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", ...unset]) delete env[k];
  return env;
}
function run(cmd, args, { env = {}, unset = [] } = {}) {
  const r = spawnSync(cmd, args, {
    encoding: "utf8", env: envFor(env, unset), stdio: ["ignore", "pipe", "pipe"], timeout: 60_000,
  });
  return { code: r.status ?? -1, out: (r.stdout || "") + (r.stderr || ""), error: r.error };
}
const guard = (args, opts) => run(process.execPath, [GUARD, ...args], opts);
const install = (src, ...args) => run("bash", [path.join(src, "install.sh"), ...args]);

// ── fixture sources: the real installer + the real guard + stub skills ─────────────────────────
const STUBS = ["threadmill", "threadmill-report", "threadmill-save", "t-scr", "t-r"];
// Exactly skills/* — the installers link nothing on top (the pre-rebrand compat link is retired).
const SHIPPED = [...STUBS].sort();
const shippedTarget = (src, name) => path.join(src, "skills", name);

function makeSource(dir, { git = true } = {}) {
  fs.mkdirSync(path.join(dir, "skills", "_aliases"), { recursive: true });
  fs.copyFileSync(INSTALL_SH, path.join(dir, "install.sh"));
  fs.chmodSync(path.join(dir, "install.sh"), 0o755);
  // Copied when present, so a run against a tree without the guard reports per-case FAILs
  // (the red-before evidence) instead of dying in fixture setup.
  if (fs.existsSync(GUARD)) fs.copyFileSync(GUARD, path.join(dir, "skills", "_aliases", "farm-guard.mjs"));
  for (const s of STUBS) {
    fs.mkdirSync(path.join(dir, "skills", s), { recursive: true });
    fs.writeFileSync(path.join(dir, "skills", s, "SKILL.md"), `---\nname: ${s}\ndescription: farm-guard selftest stub\n---\n`);
  }
  if (git) {
    const r = run("git", ["init", "-q", dir]);
    if (r.code !== 0) cannotRun(`git init failed in the fixture: ${r.error?.message || r.out}`);
  }
  return dir;
}
function linksOf(farm) {                     // name -> raw readlink, for every symlink entry
  let names;
  try { names = fs.readdirSync(farm).sort(); } catch { return null; }
  const m = {};
  for (const n of names) {
    const p = path.join(farm, n);
    if (fs.lstatSync(p).isSymbolicLink()) m[n] = fs.readlinkSync(p);
  }
  return m;
}
function linkFarm(farm, entries) {          // hand-build a farm: { name: target }
  fs.mkdirSync(farm, { recursive: true });
  try {
    for (const [n, t] of Object.entries(entries)) fs.symlinkSync(t, path.join(farm, n));
  } catch (e) { cannotRun(`cannot create a symlink fixture (${e.code || e.message})`); }
}
const restoreLine = (out) => (out.match(/^restore[^\n]*\n[ \t]+(\S[^\n]*)$/m) || [])[1] || "";
// The indented command lines under the doctor's "remove —" header.
const removeLines = (out) => {
  const m = out.match(/^remove[^\n]*\n((?:[ \t]+\S[^\n]*\n?)+)/m);
  return m ? m[1].split("\n").map((l) => l.trim()).filter(Boolean) : [];
};
const lexists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };

const durable = makeSource(path.join(DUR, "threadmill"));
const temp = makeSource(path.join(EPH, "tm-pp-caffeinate"));             // the incident's shape
const copied = makeSource(path.join(DUR, "threadmill-copy"), { git: false });
const HAVE_BASH = !spawnSync("bash", ["-c", "true"]).error;
const NO_BASH = "no bash on PATH — install.sh cannot run here";

// ── C1 — baseline: a durable git checkout installs, and the guard visibly ran ──────────────────
const F1 = path.join(tmp, "farm-1");
if (HAVE_BASH) {
  const r = install(durable, "--target", F1);
  check("C1 a durable git checkout installs (exit 0)", r.code === 0, `exit=${r.code}\n${r.out}`);
  const f1 = linksOf(F1) || {};
  check("C1 …every shipped entry links into that checkout",
    SHIPPED.every((n) => f1[n] === shippedTarget(durable, n)), JSON.stringify(f1));
  check("C1 …and the install passed through the guard", /farm-guard:/.test(r.out), r.out);
  check("C1 …and links NOTHING on top of skills/* — no compat shim of any name",
    Object.keys(f1).sort().join(",") === SHIPPED.join(","), JSON.stringify(f1));
} else skip("C1 durable install", NO_BASH);

// ── C2 — THE REPRO: an install from a checkout under $TMPDIR, onto a healthy farm ──────────────
if (HAVE_BASH) {
  const before = JSON.stringify(linksOf(F1));
  const r = install(temp, "--target", F1);
  check("C2 an install from a checkout under a temporary root is REFUSED (exit 3)", r.code === 3, `exit=${r.code}\n${r.out}`);
  check("C2 …and the farm is untouched — nothing repointed at the temp checkout",
    JSON.stringify(linksOf(F1)) === before, `before=${before}\nafter=${JSON.stringify(linksOf(F1))}`);
  check("C2 …the refusal names the source, the temporary root and the fix",
    /REFUSED/.test(r.out) && r.out.includes(temp) && r.out.includes(EPH) && /git clone/.test(r.out), r.out);
} else skip("C2 temp-checkout install", NO_BASH);

// ── C3 — a refused install creates nothing at all ───────────────────────────────────────────────
if (HAVE_BASH) {
  const F3 = path.join(tmp, "farm-3");
  const r = install(temp, "--target", F3);
  check("C3 a refused install creates nothing — not even the farm dir", r.code === 3 && !fs.existsSync(F3),
    `exit=${r.code} farmExists=${fs.existsSync(F3)}\n${r.out}`);
} else skip("C3 refused install creates nothing", NO_BASH);

// ── C4 — the DEFAULT list (override unset) catches a checkout under the real temp dir ──────────
{
  const r = guard(["--source", temp], { unset: ["THREADMILL_EPHEMERAL_ROOTS"] });
  check("C4 with no override, a checkout under os.tmpdir() is REFUSED (exit 3)", r.code === 3 && /REFUSED/.test(r.out),
    `exit=${r.code}\n${r.out}`);
}

// ── C5 — a durable-looking path that resolves into a temp dir is caught on its real path ───────
if (HAVE_BASH) {
  const sneaky = path.join(DUR, "looks-durable");
  fs.symlinkSync(temp, sneaky);
  const F5 = path.join(tmp, "farm-5");
  const r = install(sneaky, "--target", F5);
  check("C5 a symlink into a temp checkout is REFUSED on its real path (exit 3)", r.code === 3 && !fs.existsSync(F5),
    `exit=${r.code}\n${r.out}`);
} else skip("C5 symlinked temp source", NO_BASH);

// ── C6 — a durable path that is not a git checkout (a copied / extracted tree) ─────────────────
if (HAVE_BASH) {
  const F6 = path.join(tmp, "farm-6");
  const r = install(copied, "--target", F6);
  check("C6 a tree that is not a git checkout is REFUSED (exit 3)", r.code === 3 && !fs.existsSync(F6),
    `exit=${r.code}\n${r.out}`);
  check("C6 …and says it is not a git checkout", /not inside a git checkout/.test(r.out), r.out);
} else skip("C6 non-git source", NO_BASH);

// ── C7 — the doctor on the farm the pre-fix installer left behind: its checkout is gone ────────
const gone = makeSource(path.join(EPH, "tm-gone"));
const F7 = path.join(tmp, "farm-7");
linkFarm(F7, {
  ...Object.fromEntries(SHIPPED.map((n) => [n, shippedTarget(gone, n)])),
  "multi-agent-hub": shippedTarget(gone, "threadmill"),               // a retired name, still linked
  "parallel-work": path.join(durable, "skills", "parallel-work"),     // an entry this checkout no longer ships
});
fs.mkdirSync(path.join(F7, "someone-elses-skill"));                    // a real dir: never a finding
fs.rmSync(gone, { recursive: true, force: true });
{
  const r = guard(["--doctor", F7, "--source", durable]);
  check("C7 the doctor flags a farm whose checkout was deleted (exit 1)", r.code === 1 && /^farm-guard: /m.test(r.out), `exit=${r.code}\n${r.out}`);
  check("C7 …naming every dangling entry",
    [...SHIPPED, "multi-agent-hub"].every((n) => new RegExp(`^[ \\t]+${n}[ \\t]+->`, "m").test(r.out)), r.out);
  check("C7 …printing the restore command: this durable checkout's installer, --target this farm",
    restoreLine(r.out).includes(path.join(durable, "install.sh")) && restoreLine(r.out).includes(`--target '${F7}'`), r.out);
  check("C7 …naming the entry it does not ship without promising to restore it",
    /parallel-work[^\n]*not shipped/.test(r.out) && r.out.includes(path.join(F7, "parallel-work")), r.out);
  check("C7 …and leaving the real dir alone", /^farm-guard: /m.test(r.out) && !r.out.includes("someone-elses-skill"), r.out);
  check("C7 …classing the entry that points into this checkout: renamed, and to what",
    /parallel-work[^\n]*renamed[^\n]*threadmill/.test(r.out), r.out);
}

// ── C8 — the printed restore command really restores the farm (install.sh --check end to end) ──
if (HAVE_BASH) {
  const pre = install(durable, "--check", "--target", F7);
  check("C8 install.sh --check runs the doctor (exit 1 on the broken farm)", pre.code === 1 && /dangling/.test(pre.out),
    `exit=${pre.code}\n${pre.out}`);
  const cmd = restoreLine(pre.out);
  const fix = run("bash", ["-c", cmd]);
  check("C8 …its printed restore command succeeds", cmd !== "" && fix.code === 0, `cmd=${cmd}\nexit=${fix.code}\n${fix.out}`);
  const mid = install(durable, "--check", "--target", F7);             // restored; the not-shipped two remain
  const rm = removeLines(mid.out);
  const rmRuns = rm.map((c) => run("bash", ["-c", c]));
  check("C8 …the two entries no install restores are named with a remove command each, and those succeed",
    rm.length === 2 && rmRuns.every((x) => x.code === 0), `remove=${JSON.stringify(rm)}\n${mid.out}`);
  const post = install(durable, "--check", "--target", F7);
  check("C8 …after which the farm checks clean (exit 0)", post.code === 0 && /clean/.test(post.out), `exit=${post.code}\n${post.out}`);
} else skip("C8 restore end to end", NO_BASH);

// ── C9 — entries alive but under a temporary root: flagged BEFORE they dangle ──────────────────
const live = makeSource(path.join(EPH, "tm-live"));
const F9 = path.join(tmp, "farm-9");
linkFarm(F9, Object.fromEntries(STUBS.map((n) => [n, shippedTarget(live, n)])));
{
  const r = guard(["--doctor", F9, "--source", durable]);
  check("C9 live entries under a temporary root are flagged before they dangle (exit 1)",
    r.code === 1 && /temporary/.test(r.out) && r.out.includes(EPH), `exit=${r.code}\n${r.out}`);
  const bad = guard(["--doctor", F9, "--source", live]);
  check("C9 …and a doctor run from that temp checkout never recommends it as the restore source",
    bad.code === 1 && restoreLine(bad.out) !== "" && !restoreLine(bad.out).includes(live) && /durable git clone/.test(bad.out),
    bad.out);
}

// ── C10 — a farm installed from a durable checkout, after a refused install, checks clean ──────
if (HAVE_BASH) {
  const r = guard(["--doctor", F1, "--source", durable]);
  check("C10 the healthy farm checks clean (exit 0)", r.code === 0 && /clean/.test(r.out), `exit=${r.code}\n${r.out}`);
} else skip("C10 healthy farm", NO_BASH);

// ── C11 — no entrypoint guard: invoked THROUGH A SYMLINK it still speaks (scr-audit §11.2) ─────
{
  const link = path.join(tmp, "farm-guard-via-symlink.mjs");
  try { fs.symlinkSync(GUARD, link); } catch (e) { cannotRun(`cannot create a symlink fixture (${e.code || e.message})`); }
  const r = run(process.execPath, [link, "--doctor", F9, "--source", durable]);
  check("C11 invoked through a symlink it runs and reports (exit 1, its own words)", r.code === 1 && /^farm-guard: /m.test(r.out),
    `exit=${r.code}\n${r.out}`);
}

// ── C12 — usage errors are exit 2, never a verdict ─────────────────────────────────────────────
{
  const none = guard([]);
  const empty = guard(["--doctor"]);
  check("C12 no mode / a doctor with no farm is a usage error (exit 2)", none.code === 2 && empty.code === 2,
    `none=${none.code} empty=${empty.code}\n${none.out}${empty.out}`);
}

// ── C14 — THE RECONCILE (0640 half b): a healthy checkout, a farm holding what it no longer ships ─
// The case 20260808-0700's fixtures cannot express: the SOURCE is fine, and entries still dangle —
// because the checkout renamed or dropped the skill they point at, and an install only ever added.
const F14 = path.join(tmp, "farm-14");
const elsewhere = path.join(DUR, "someone-elses-checkout", "skills", "their-skill");   // never created
let f14Before = null;
if (HAVE_BASH) {
  const base = install(durable, "--target", F14);                     // a healthy baseline farm
  check("C14 baseline: a healthy checkout installs the fixture farm (exit 0)", base.code === 0, `exit=${base.code}\n${base.out}`);
  // Clear the names this case plants, so a run against an older installer reports per-case FAILs
  // (the red-before evidence) instead of dying in setup.
  for (const n of ["parallel-work", "multi-agent-hub", "retired-skill", "tm", "someone-elses"])
    if (lexists(path.join(F14, n))) fs.unlinkSync(path.join(F14, n));
  linkFarm(F14, {
    "parallel-work": path.join(durable, "skills", "parallel-work"),   // DANGLING, renamed: now threadmill
    "multi-agent-hub": path.join(durable, "skills", "threadmill"),    // ALIVE: a retired name still resolving
    "retired-skill": path.join(durable, "skills", "retired-skill"),   // DANGLING, dropped: no successor
    tm: path.join(durable, "skills", "threadmill"),                   // a user's own alias into this checkout
    "someone-elses": elsewhere,                                       // DANGLING, but not this checkout's
  });
  fs.mkdirSync(path.join(F14, "my-own-skill"));                       // a real dir: never a finding
  f14Before = linksOf(F14);
  const r = install(durable, "--target", F14);
  check("C14 an install onto that farm still succeeds (exit 0) — a report is not a failure", r.code === 0, `exit=${r.code}\n${r.out}`);
  check("C14 …and REPORTS every entry this checkout no longer ships, each with its class",
    /parallel-work[^\n]*renamed[^\n]*threadmill/.test(r.out)
      && /^[ \t]+multi-agent-hub[ \t]+->[^\n]*renamed[^\n]*threadmill\b/m.test(r.out)
      && /retired-skill[^\n]*dropped/.test(r.out), r.out);
  check("C14 …while removing NOTHING without --prune (every entry, link for link, as it was)",
    JSON.stringify(linksOf(F14)) === JSON.stringify(f14Before) && fs.existsSync(path.join(F14, "my-own-skill")),
    `before=${JSON.stringify(f14Before)}\nafter=${JSON.stringify(linksOf(F14))}`);
  check("C14 …and names --prune as the way to remove them", /--prune/.test(r.out), r.out);
  check("C14 …leaving out what is not this checkout's to judge: a user's alias, a foreign entry, a real dir",
    !/^[ \t]+tm[ \t]+->/m.test(r.out) && !r.out.includes("someone-elses") && !r.out.includes("my-own-skill"), r.out);
} else skip("C14 reconcile report", NO_BASH);

// ── C15 — --prune removes exactly the reported entries, and nothing else ───────────────────────
if (HAVE_BASH && f14Before) {
  const r = install(durable, "--prune", "--target", F14);
  const after = linksOf(F14) || {};
  check("C15 install.sh --prune succeeds (exit 0)", r.code === 0, `exit=${r.code}\n${r.out}`);
  check("C15 …removing exactly the three reported entries",
    ["parallel-work", "multi-agent-hub", "retired-skill"].every((n) => !lexists(path.join(F14, n))) && /removed/.test(r.out),
    `after=${JSON.stringify(after)}\n${r.out}`);
  check("C15 …and keeping everything else: every shipped link, the user's alias, the foreign entry, the real dir",
    SHIPPED.every((n) => after[n] === shippedTarget(durable, n))
      && after.tm === f14Before.tm && after["someone-elses"] === elsewhere
      && fs.statSync(path.join(F14, "my-own-skill")).isDirectory(), JSON.stringify(after));
  const again = guard(["--reconcile", F14, "--source", durable]);
  check("C15 …after which a reconcile finds nothing left to report (exit 0)", again.code === 0, `exit=${again.code}\n${again.out}`);
} else skip("C15 reconcile --prune", HAVE_BASH ? "C14 did not build its farm" : NO_BASH);

// ── C16 — the reconcile refuses to judge without knowing what the checkout ships ───────────────
{
  const empty = path.join(tmp, "not-a-threadmill-checkout");
  fs.mkdirSync(empty, { recursive: true });
  const r = guard(["--reconcile", F14, "--source", empty]);
  check("C16 a reconcile against a source that ships no skills is a usage error (exit 2), and says why",
    r.code === 2 && /ships no skill/.test(r.out), `exit=${r.code}\n${r.out}`);
  const lone = guard(["--prune"]);
  check("C16 …and --prune outside a reconcile is a usage error (exit 2) that says it belongs to --reconcile",
    lone.code === 2 && /--prune[^\n]*--reconcile/.test(lone.out),
    `exit=${lone.code}\n${lone.out}`);
  if (HAVE_BASH) {
    const both = install(durable, "--check", "--prune", "--target", F14);
    check("C16 …as is install.sh --check --prune: the read-only audit never removes (exit 2, says so)",
      both.code === 2 && /--check[^\n]*--prune|--prune[^\n]*--check/.test(both.out),
      `exit=${both.code}\n${both.out}`);
  } else skip("C16 install.sh --check --prune", NO_BASH);
}

// ── C17 — both installers, statically: no pre-rebrand entry, the reconcile wired in ────────────
// The NEEDLE is the one place in this harness that still spells the pre-rebrand orchestrator name,
// and it has to: an assertion that a string is ABSENT from a file cannot be written without the
// string. (Same reason S90's own needle survives in safe-selftest.)
{
  const NEEDLE = /traktor/i;
  const sh = fs.readFileSync(INSTALL_SH, "utf8");
  const ps1 = fs.readFileSync(path.join(REPO, "install.ps1"), "utf8");
  check("C17 neither installer creates (or names) a pre-rebrand compat entry any more",
    !NEEDLE.test(sh) && !NEEDLE.test(ps1), "install.sh / install.ps1 still name the pre-rebrand skill");
  check("C17 …and both run the reconcile after linking, with an explicit opt-in to prune",
    /--reconcile/.test(sh) && /--prune\)/.test(sh) && /--reconcile/.test(ps1) && /\[switch\]\$Prune/.test(ps1)
      && /"--prune"/.test(ps1), "an installer is missing --reconcile or its prune opt-in");
}

// ── C13 — the operator's real farm is exactly as it was ────────────────────────────────────────
check("C13 the real ~/.claude/skills was not touched (read-only snapshot unchanged)",
  snapshot(REAL_FARM) === realFarmBefore, REAL_FARM);

// ── summary ────────────────────────────────────────────────────────────────────────────────────
if (!process.env.KEEP_TMP) fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\nfarm-guard-selftest: ${nPass}/${nPass + nFail} PASS${nFail ? `, ${nFail} FAIL` : ""} (fixtures: ${tmp}${process.env.KEEP_TMP ? " — kept" : " — removed"})`);
process.exit(nFail ? 1 : 0);
