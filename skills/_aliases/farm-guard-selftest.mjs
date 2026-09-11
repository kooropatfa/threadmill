#!/usr/bin/env node
// farm-guard-selftest.mjs — pins ticket 20260808-0700 (an install run from a temp checkout
// repointed the skill farm at a dir that was later deleted, killing its slash-commands
// machine-wide) and the guard that now refuses it: skills/_aliases/farm-guard.mjs.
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
// still run. install.ps1 is not exercised here — it calls the same farm-guard.mjs.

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
const STUBS = ["threadmill", "threadmill-save", "t-scr", "t-r"];
const SHIPPED = [...STUBS, "traktor"].sort();                  // install.sh adds the traktor compat link
const shippedTarget = (src, name) => path.join(src, "skills", name === "traktor" ? "threadmill" : name);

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
  "traktor-report": path.join(durable, "skills", "traktor-report"),   // an entry this checkout no longer ships
});
fs.mkdirSync(path.join(F7, "someone-elses-skill"));                    // a real dir: never a finding
fs.rmSync(gone, { recursive: true, force: true });
{
  const r = guard(["--doctor", F7, "--source", durable]);
  check("C7 the doctor flags a farm whose checkout was deleted (exit 1)", r.code === 1 && /^farm-guard: /m.test(r.out), `exit=${r.code}\n${r.out}`);
  check("C7 …naming every dangling entry",
    SHIPPED.every((n) => new RegExp(`^[ \\t]+${n}[ \\t]+->`, "m").test(r.out)), r.out);
  check("C7 …printing the restore command: this durable checkout's installer, --target this farm",
    restoreLine(r.out).includes(path.join(durable, "install.sh")) && restoreLine(r.out).includes(`--target '${F7}'`), r.out);
  check("C7 …naming the entry it does not ship without promising to restore it",
    /traktor-report[^\n]*not shipped/.test(r.out) && r.out.includes(path.join(F7, "traktor-report")), r.out);
  check("C7 …and leaving the real dir alone", /^farm-guard: /m.test(r.out) && !r.out.includes("someone-elses-skill"), r.out);
}

// ── C8 — the printed restore command really restores the farm (install.sh --check end to end) ──
if (HAVE_BASH) {
  const pre = install(durable, "--check", "--target", F7);
  check("C8 install.sh --check runs the doctor (exit 1 on the broken farm)", pre.code === 1 && /dangling/.test(pre.out),
    `exit=${pre.code}\n${pre.out}`);
  const cmd = restoreLine(pre.out);
  const fix = run("bash", ["-c", cmd]);
  check("C8 …its printed restore command succeeds", cmd !== "" && fix.code === 0, `cmd=${cmd}\nexit=${fix.code}\n${fix.out}`);
  fs.rmSync(path.join(F7, "traktor-report"));                          // the advised removal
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

// ── C13 — the operator's real farm is exactly as it was ────────────────────────────────────────
check("C13 the real ~/.claude/skills was not touched (read-only snapshot unchanged)",
  snapshot(REAL_FARM) === realFarmBefore, REAL_FARM);

// ── summary ────────────────────────────────────────────────────────────────────────────────────
if (!process.env.KEEP_TMP) fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\nfarm-guard-selftest: ${nPass}/${nPass + nFail} PASS${nFail ? `, ${nFail} FAIL` : ""} (fixtures: ${tmp}${process.env.KEEP_TMP ? " — kept" : " — removed"})`);
process.exit(nFail ? 1 : 0);
