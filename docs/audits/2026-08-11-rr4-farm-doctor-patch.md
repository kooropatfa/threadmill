# rr4 patch block — `farm-doctor.mjs` + selftest cases S92-S95

**Companion to** `docs/audits/2026-08-11-rr4-machine-sweep-execution.md` §7, which carries the
rationale, the review notes and the apply instructions. This file is the VERBATIM CONTENT, split out
so the report stays readable. Both files live under `docs/audits/**` (rr4's `owns`); the two payloads
below belong outside it, which is why they ship as a patch block instead of a commit.

**Verified as reproduced here:** `safe-selftest.mjs` **95/95 PASS** (91 baseline + S92-S95),
`panel-selftest.mjs` **41/41 PASS**, and the bin against the live farm: **22/22 healthy, exit 0**.

---

## 1. NEW FILE -> `skills/threadmill/bin/farm-doctor.mjs`

Create with exactly this content (it is executable-optional; every call site invokes it as
`node .../farm-doctor.mjs`).

```javascript
#!/usr/bin/env node
// farm-doctor.mjs — the durable guard for the `~/.claude/skills` FARM, the user's LIVE
// slash-command surface. READ-ONLY BY CONSTRUCTION: it diagnoses and PRINTS the restore commands,
// it never writes to the farm. That is not timidity, it is `docs/farm-contract.md` §3 — farm
// mutation is an out-of-repo write and needs the user's explicit go-ahead EVERY time. A doctor that
// silently "fixed" the farm would be the same class of actor as the installer that broke it.
//
// WHY THIS EXISTS (farm-contract.md §2). On 2026-08-08 all 11 short alias entries were found
// dangling: an installer run from an ad-hoc temp checkout (/private/var/folders/…/T/tm-pp-caffeinate)
// had repointed them there, and when that temp dir was deleted every short slash-command was dead
// machine-wide. Two properties made it expensive and they are exactly what this bin answers:
//   1. A dangling symlink is SILENT. Nothing errors; the command simply does not exist.
//   2. A partial farm looks healthy. Canonical entries answering is not evidence about the aliases.
//
// THE TWO HALVES, and the second is the one people skip (farm-contract.md §4):
//   (a) `readlink` resolution — the entry is a symlink and its target EXISTS.
//   (b) a READABLE SKILL.md behind it — because a symlink to an empty directory resolves fine and
//       still serves nothing. Half (a) alone scores that farm healthy; Claude Code, which reads
//       each entry's SKILL.md frontmatter, sees no command at all.
// A third check falls out of §2's rule ("never install the farm from a temporary or ephemeral
// checkout; a worktree is not a durable target either"): an entry that resolves TODAY but points
// into a temp dir or a git worktree is a latent break, and it is reported as such — that is the
// precise shape of the 2026-08-08 incident, caught while it still resolves.
//
// ENUMERATE, NEVER ASSUME (rr3's warning, farm-contract.md §1 and §5). The farm is machine state and
// is NOT guaranteed to mirror the repo: on this machine it carried four `traktor*` entries while the
// repo carried seven. So every check walks the farm directory itself; there is no hardcoded list of
// expected names anywhere in this file, and there must never be one — a list goes stale silently and
// a stale list is how a partial farm passes.
//
//   Usage:
//     node farm-doctor.mjs [--farm <dir>] [--checkout <dir>] [--expect <dir>] [--json] [--quiet]
//
//     --farm <dir>      the farm to inspect        (default: ~/.claude/skills)
//     --checkout <dir>  the durable checkout used when PRINTING restore commands
//                       (default: this file's own checkout, symlinks resolved)
//     --expect <dir>    additionally assert every symlink resolves INTO <dir> — the
//                       "farm serves ONE durable checkout" invariant of §1
//     --json            machine-readable report on stdout, nothing else
//     --quiet           print only failures and the summary line
//
//   TEST SEAM, and it is the only one: FARM_DOCTOR_ALLOW_EPHEMERAL=1 suppresses the TEMP-ROOT
//   verdict, and nothing else. A selftest fixture is built inside os.tmpdir(), so without it every
//   fixture entry would score `ephemeral` and the halves that matter could not be exercised at all.
//   It is deliberately NOT a blanket "skip the durability checks" switch: the `worktree` verdict
//   stays live under it (a fixture directory is not a git worktree, so nothing forces that one), and
//   halves (a) and (b) stay live too — a dangling link and an empty target still fail with it set.
//   So no test can buy a green farm by exporting it.
//
//   Exit: 0 iff every symlinked entry is HEALTHY. 1 if any entry is broken (dangling, no readable
//   SKILL.md, ephemeral target, or — with --expect — pointing outside the named checkout). 2 on a
//   usage error. A FATAL IS ALWAYS NON-ZERO: this bin is meant to gate an install or a promote, so
//   its exit status is its verdict.
//
// Entries that are NOT symlinks (a real directory someone dropped in the farm) are reported as
// `foreign` and are NEVER judged — they are not this project's to own, and failing on them would
// make the exit status useless on any machine that also uses another skill source.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const die = (m, code = 2) => { console.error("farm-doctor: " + m); process.exitCode = code; process.exit(code); };

// ---- args ----
const argv = process.argv.slice(2);
const opt = { json: false, quiet: false };
for (let i = 0; i < argv.length; i++) {
  const k = argv[i];
  if (k === "--farm") opt.farm = argv[++i];
  else if (k === "--checkout") opt.checkout = argv[++i];
  else if (k === "--expect") opt.expect = argv[++i];
  else if (k === "--json") opt.json = true;
  else if (k === "--quiet") opt.quiet = true;
  else if (k === "-h" || k === "--help") { console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).join("\n")); process.exit(0); }
  else die(`unknown flag '${k}' (see --help)`);
}
for (const need of ["farm", "checkout", "expect"])
  if (Object.prototype.hasOwnProperty.call(opt, need) && !opt[need]) die(`--${need} needs a value`);

const FARM = path.resolve(opt.farm || path.join(os.homedir(), ".claude", "skills"));

// The default durable checkout is THIS FILE'S OWN checkout with symlinks resolved. Resolving matters:
// when the bin is reached THROUGH the farm (~/.claude/skills/threadmill/bin/farm-doctor.mjs) an
// unresolved path would name the farm entry itself and the printed restore command would be a
// self-referential loop. realpath makes it name the real checkout on disk either way.
const selfReal = fs.realpathSync(fileURLToPath(import.meta.url));
const DEFAULT_CHECKOUT = path.resolve(path.dirname(selfReal), "..", "..", "..");
const CHECKOUT = path.resolve(opt.checkout || DEFAULT_CHECKOUT);
const EXPECT = opt.expect ? path.resolve(opt.expect) : null;

// ---- ephemeral / non-durable target detection (farm-contract.md §2) ----
const ALLOW_EPHEMERAL = process.env.FARM_DOCTOR_ALLOW_EPHEMERAL === "1";   // TEST SEAM — see header
const realOrSelf = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
const TMP_ROOTS = [...new Set([realOrSelf(os.tmpdir()), os.tmpdir(), "/tmp", "/private/tmp", "/var/folders", "/private/var/folders"].map((p) => path.resolve(p)))];
const withinDir = (child, parent) => {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};
const isEphemeral = (target) => TMP_ROOTS.some((r) => withinDir(target, r));

// A checkout whose `.git` is a FILE (not a directory) is a git WORKTREE — prunable, and §2 rules it
// out as a farm target for exactly that reason. `<target>` is `<checkout>/skills/<name>`, so the
// checkout root is two levels up; walk up rather than assuming the depth is always two.
function checkoutRootOf(target) {
  let d = path.dirname(target);
  for (let i = 0; i < 6 && d !== path.dirname(d); i++) {
    if (fs.existsSync(path.join(d, ".git"))) return d;
    d = path.dirname(d);
  }
  return null;
}
function isWorktreeCheckout(target) {
  const root = checkoutRootOf(target);
  if (!root) return false;
  try { return fs.statSync(path.join(root, ".git")).isFile(); } catch { return false; }
}

// ---- inspect ----
if (!fs.existsSync(FARM)) die(`farm directory not found: ${FARM}`, 1);
let names;
try { names = fs.readdirSync(FARM).sort(); }
catch (e) { die(`cannot read the farm at ${FARM}: ${e.message}`, 1); }

const rows = [];
for (const name of names) {
  const entry = path.join(FARM, name);
  const row = { name, entry, target: null, status: null, detail: null };

  let lst;
  try { lst = fs.lstatSync(entry); } catch (e) { row.status = "broken"; row.detail = `unreadable entry (${e.message})`; rows.push(row); continue; }

  if (!lst.isSymbolicLink()) {
    // Not ours to judge (§1: every farm entry OF OURS is a symlink into one checkout's skills/).
    row.status = "foreign";
    row.detail = lst.isDirectory() ? "a real directory, not a symlink — not managed by this project" : "not a symlink";
    rows.push(row);
    continue;
  }

  // ---- half (a): readlink resolution ----
  try { row.target = fs.readlinkSync(entry); } catch (e) { row.status = "broken"; row.detail = `readlink failed (${e.message})`; rows.push(row); continue; }
  const targetAbs = path.resolve(path.dirname(entry), row.target);
  row.target_abs = targetAbs;

  if (!fs.existsSync(targetAbs)) {
    row.status = "dangling";
    row.detail = `target does not exist: ${row.target}`;
    rows.push(row);
    continue;
  }

  // ---- half (b): a READABLE SKILL.md behind it ----
  // The half people skip. A symlink to an empty directory passes half (a) and serves nothing.
  const skillMd = path.join(targetAbs, "SKILL.md");
  let readable = false;
  try { fs.accessSync(skillMd, fs.constants.R_OK); readable = fs.statSync(skillMd).isFile(); } catch { readable = false; }
  if (!readable) {
    row.status = "empty";
    row.detail = `resolves, but no readable SKILL.md behind it (${skillMd}) — it serves no command`;
    rows.push(row);
    continue;
  }

  // ---- durability of the target (§2) ----
  if (!ALLOW_EPHEMERAL && isEphemeral(targetAbs)) {
    row.status = "ephemeral";
    row.detail = `target lives under a TEMP root — it resolves today and dies when the temp dir is cleaned: ${targetAbs}`;
    rows.push(row);
    continue;
  }
  if (isWorktreeCheckout(targetAbs)) {
    row.status = "worktree";
    row.detail = `target is inside a git WORKTREE, which is prunable — §2 requires a durable clone: ${targetAbs}`;
    rows.push(row);
    continue;
  }
  if (EXPECT && !withinDir(targetAbs, EXPECT)) {
    row.status = "foreign-checkout";
    row.detail = `resolves outside the expected checkout ${EXPECT}: ${targetAbs}`;
    rows.push(row);
    continue;
  }

  row.status = "ok";
  rows.push(row);
}

const BROKEN = new Set(["broken", "dangling", "empty", "ephemeral", "worktree", "foreign-checkout"]);
const bad = rows.filter((r) => BROKEN.has(r.status));
const ok = rows.filter((r) => r.status === "ok");
const foreign = rows.filter((r) => r.status === "foreign");

// THE DOCTOR MUST NOT PRESCRIBE THE DISEASE. The default checkout is derived from where this file
// happens to live, and a Peasant runs the bins from a WORKTREE — so the naive default would print
// `ln -sfn <worktree>/skills/<name> …`, i.e. the exact non-durable target §2 forbids and this bin
// flags as `worktree` one screen higher. Judge the restore target by the same rule as any farm
// target; when it fails, still print the command (it is the shape the operator needs) but mark it
// unusable and name the flag that fixes it, rather than handing over a silent footgun.
const checkoutNotDurable =
  (!ALLOW_EPHEMERAL && isEphemeral(path.join(CHECKOUT, "skills"))) ? "a TEMP root" :
  (() => { try { return fs.statSync(path.join(CHECKOUT, ".git")).isFile() ? "a git WORKTREE" : null; } catch { return null; } })();
const restoreCmd = (name) =>
  `ln -sfn ${path.join(CHECKOUT, "skills", name)} ${path.join(FARM, name)}` +
  (checkoutNotDurable ? `   # ⚠ UNUSABLE AS-IS: ${CHECKOUT} is ${checkoutNotDurable}; re-run with --checkout <durable clone>` : "");

if (opt.json) {
  console.log(JSON.stringify({
    farm: FARM, checkout: CHECKOUT, checkout_not_durable: checkoutNotDurable, expect: EXPECT,
    total: rows.length, ok: ok.length, foreign: foreign.length, broken: bad.length,
    entries: rows.map((r) => ({ ...r, restore: BROKEN.has(r.status) ? restoreCmd(r.name) : undefined })),
  }, null, 2));
  process.exit(bad.length ? 1 : 0);
}

if (!opt.quiet) {
  console.log(`farm: ${FARM}`);
  console.log(`durable checkout (for restore commands): ${CHECKOUT}` +
    (checkoutNotDurable ? `  ⚠ NOT DURABLE (${checkoutNotDurable}) — pass --checkout <durable clone>` : ""));
  if (EXPECT) console.log(`expecting every entry to resolve into: ${EXPECT}`);
  console.log("");
  const w = Math.max(4, ...rows.map((r) => r.name.length));
  for (const r of rows)
    console.log(`  ${r.status === "ok" ? "ok      " : r.status === "foreign" ? "foreign " : "BROKEN  "}${r.name.padEnd(w)}  -> ${r.target ?? "(not a symlink)"}`);
  console.log("");
}

for (const r of bad) {
  console.error(`BROKEN: ${r.name} [${r.status}] — ${r.detail}`);
  // `-n` matters: without it, `ln -sf` onto an existing symlink-to-a-directory creates the new link
  // INSIDE the target instead of replacing it (farm-contract.md §4).
  console.error(`  restore:  ${restoreCmd(r.name)}`);
}

const summary = `farm-doctor: ${ok.length}/${ok.length + bad.length} healthy, ${bad.length} broken, ${foreign.length} foreign (unjudged) — ${FARM}`;
if (bad.length) { console.error(summary); process.exitCode = 1; process.exit(1); }
console.log(summary);
process.exit(0);
```

---

## 2. INSERT into `skills/threadmill/bin/safe-selftest.mjs`

**Anchor:** the literal `\n// ---- summary ----\n`. It occurs **exactly once** in the file, directly
after the closing `});` of case S90. Insert the block below immediately BEFORE that anchor, so the
new cases run before the totals are printed.

The block uses only helpers already defined in that file (`check`, `ok`, `eq`, `BIN`, `NODE`, `tmp`,
`path`, `fs`, `spawnSync`) and declares no name that collides with an existing one.

```javascript
// ════════════════════════════════════════════════════════════════════════════════════════════
// S92–S95 — farm-doctor.mjs, the durable guard for the `~/.claude/skills` FARM (rr4; spec in
// docs/farm-contract.md §4). The farm is MACHINE state: nothing merged into this repo can create,
// repair or observe it, so what CI can pin is the doctor's verdicts, not the machine. Every case
// below builds its own throwaway farm and asserts the exit status, because that status is what
// gates an install.
//
// The fixture lives under os.tmpdir(), which the doctor would otherwise (correctly) score
// `ephemeral` — so the cases that exercise halves (a)/(b) set FARM_DOCTOR_ALLOW_EPHEMERAL=1, and
// S94 pins that the seam does NOT relax those halves.
const FARMDOC = path.join(BIN, "farm-doctor.mjs");
const farmDoctor = (args, env = {}) =>
  spawnSync(NODE, [FARMDOC, ...args], { encoding: "utf8", env: { ...process.env, ...env } });

// Build a farm: entries = { name: target|null } (null → dangling). Returns the farm dir.
let farmSeq = 0;
function makeFarm(entries) {
  const root = path.join(tmp, `farm-${++farmSeq}`);
  const farm = path.join(root, "skills");
  fs.mkdirSync(farm, { recursive: true });
  for (const [name, target] of Object.entries(entries))
    fs.symlinkSync(target ?? path.join(root, "gone-" + name), path.join(farm, name));
  return farm;
}
// A "checkout" whose skills/<name>/SKILL.md is real and readable.
function makeCheckout(names) {
  const root = path.join(tmp, `checkout-${++farmSeq}`);
  for (const n of names) {
    fs.mkdirSync(path.join(root, "skills", n), { recursive: true });
    fs.writeFileSync(path.join(root, "skills", n, "SKILL.md"), `---\nname: ${n}\n---\nbody\n`);
  }
  return root;
}

// S92 — half (a): resolution. A dangling entry is the 2026-08-08 incident, and it is SILENT
// (nothing errors; the slash-command simply stops existing). The doctor must fail LOUD, name the
// entry, and hand over the `ln -sfn` restore command — `-n` included, since `ln -sf` without it
// links INSIDE an existing symlink-to-a-directory instead of replacing it.
await check("S92 farm-doctor half (a): a dangling entry fails loud with a `-n` restore command; a whole farm is judged", () => {
  const co = makeCheckout(["threadmill", "t-scr"]);
  const farm = makeFarm({ threadmill: path.join(co, "skills", "threadmill"), "t-scr": null });
  const env = { FARM_DOCTOR_ALLOW_EPHEMERAL: "1" };

  const r = farmDoctor(["--farm", farm, "--checkout", co], env);
  eq(r.status, 1, "a farm with a dangling entry must exit 1: " + r.stderr);
  ok(/BROKEN: t-scr \[dangling\]/.test(r.stderr), "names the dangling entry and its verdict: " + r.stderr);
  ok(r.stderr.includes(`ln -sfn ${path.join(co, "skills", "t-scr")} ${path.join(farm, "t-scr")}`),
    "prints the exact restore command with -n: " + r.stderr);
  ok(!/BROKEN: threadmill/.test(r.stderr), "the healthy entry is not flagged: " + r.stderr);

  // and the same farm, once whole, is green — the verdict tracks the farm, not the code path.
  fs.rmSync(path.join(farm, "t-scr"));
  fs.symlinkSync(path.join(co, "skills", "t-scr"), path.join(farm, "t-scr"));
  const r2 = farmDoctor(["--farm", farm, "--checkout", co], env);
  eq(r2.status, 0, "a whole farm exits 0: " + r2.stderr);
  ok(/2\/2 healthy/.test(r2.stdout), "summary counts both entries: " + r2.stdout);
});

// S93 — half (b), THE ONE PEOPLE SKIP. A symlink to an EMPTY DIRECTORY resolves perfectly: readlink
// succeeds, the target exists, `test -e` is happy. It still serves NO command, because Claude Code
// reads each entry's SKILL.md and there is none. A doctor that stops at half (a) scores this farm
// healthy, which is precisely the "a partial farm looks healthy" property that made the incident
// expensive. This case is the reason the contract spells out BOTH halves.
await check("S93 farm-doctor half (b): a link to an EMPTY dir resolves yet serves nothing — still BROKEN", () => {
  const co = makeCheckout(["threadmill"]);
  const hollow = path.join(tmp, `hollow-${++farmSeq}`);
  fs.mkdirSync(hollow, { recursive: true });                       // exists, readable, and empty
  const farm = makeFarm({ threadmill: path.join(co, "skills", "threadmill"), hollow });
  const env = { FARM_DOCTOR_ALLOW_EPHEMERAL: "1" };

  // Half (a) alone would pass this: prove the premise before asserting the doctor beats it.
  ok(fs.existsSync(fs.readlinkSync(path.join(farm, "hollow"))), "premise: the link DOES resolve");

  const r = farmDoctor(["--farm", farm, "--checkout", co], env);
  eq(r.status, 1, "an entry with no readable SKILL.md must exit 1: " + r.stderr);
  ok(/BROKEN: hollow \[empty\]/.test(r.stderr), "verdict is `empty`, not `dangling`: " + r.stderr);
  ok(/SKILL\.md/.test(r.stderr), "the message names the missing SKILL.md: " + r.stderr);

  // An unreadable-but-present SKILL.md is the same failure — presence is not readability.
  const dir = path.join(tmp, `chmod-${++farmSeq}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "SKILL.md"), "x");
  fs.chmodSync(path.join(dir, "SKILL.md"), 0o000);
  const farm2 = makeFarm({ locked: dir });
  const r2 = farmDoctor(["--farm", farm2, "--checkout", co], env);
  fs.chmodSync(path.join(dir, "SKILL.md"), 0o644);                 // restore so the fixture cleans up
  if (process.getuid && process.getuid() === 0) return;            // root reads anything; nothing to assert
  eq(r2.status, 1, "an unreadable SKILL.md is broken too: " + r2.stderr);
});

// S94 — ENUMERATE, never assume (farm-contract.md §1/§5, and rr3's warning: the farm carried four
// `traktor*` entries while the repo carried seven). Three properties in one case: an entry name the
// repo has never heard of is still judged; a NON-symlink is reported `foreign` and never fails the
// run (other tools share this directory); and the source carries no hardcoded roster to go stale.
await check("S94 farm-doctor enumerates the farm: unknown names are judged, non-symlinks are `foreign`, no hardcoded roster", () => {
  const co = makeCheckout(["threadmill"]);
  const farm = makeFarm({ "some-alias-nobody-declared": null });
  fs.mkdirSync(path.join(farm, "a-real-directory"));               // someone else's skill, not ours
  const env = { FARM_DOCTOR_ALLOW_EPHEMERAL: "1" };

  const r = farmDoctor(["--farm", farm, "--checkout", co, "--json"], env);
  eq(r.status, 1, "the unknown-but-dangling entry still fails: " + r.stderr);
  const rep = JSON.parse(r.stdout);
  const byName = Object.fromEntries(rep.entries.map((e) => [e.name, e]));
  eq(byName["some-alias-nobody-declared"].status, "dangling", "an unlisted name is judged, not skipped");
  eq(byName["a-real-directory"].status, "foreign", "a non-symlink is `foreign`");
  eq(rep.foreign, 1, "foreign entries are counted separately");
  eq(rep.ok + rep.broken, 1, "and are excluded from the healthy/broken tally");

  // A farm of ONLY foreign entries is green — never fail on what is not ours to own.
  const farm2 = makeFarm({});
  fs.mkdirSync(path.join(farm2, "someone-elses-skill"));
  eq(farmDoctor(["--farm", farm2, "--checkout", co], env).status, 0, "foreign-only farm exits 0");

  // The seam relaxes DURABILITY only: with it unset, a tmp target is `ephemeral`; with it set,
  // halves (a)/(b) still bind — so no test can buy a green farm by exporting it.
  const co2 = makeCheckout(["threadmill"]);
  const farm3 = makeFarm({ threadmill: path.join(co2, "skills", "threadmill"), dead: null });
  eq(farmDoctor(["--farm", farm3, "--checkout", co2], {}).status, 1, "unset: tmp targets are ephemeral");
  ok(/\[ephemeral\]/.test(farmDoctor(["--farm", farm3, "--checkout", co2], {}).stderr), "…and say so");
  ok(/BROKEN: dead \[dangling\]/.test(farmDoctor(["--farm", farm3, "--checkout", co2], env).stderr),
    "set: half (a) still fails the dangling entry");

  const src = fs.readFileSync(FARMDOC, "utf8");
  const body = src.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
  for (const name of ["t-scr", "threadmill-resume", "traktor-report"])
    ok(!body.includes(`"${name}"`) && !body.includes(`'${name}'`),
      `farm-doctor hardcodes the entry name ${name} — a roster goes stale silently (§5); enumerate instead`);
});

// S95 — the doctor must not PRESCRIBE THE DISEASE, and must not BE one.
// (1) §3: farm mutation needs the user's explicit go-ahead every time, so this bin is read-only —
//     a run against a broken farm must leave every entry byte-identical.
// (2) A Peasant runs the bins from a WORKTREE, and §2 rules a worktree out as a farm target. The
//     naive default checkout is "wherever this file lives", so an unguarded doctor would print
//     `ln -sfn <worktree>/skills/<name> …` — the very target it flags as broken one screen higher.
await check("S95 farm-doctor never writes to the farm, and never prescribes a non-durable restore target", () => {
  const co = makeCheckout(["threadmill"]);
  const farm = makeFarm({ threadmill: path.join(co, "skills", "threadmill"), dead: null });
  const env = { FARM_DOCTOR_ALLOW_EPHEMERAL: "1" };

  const snapshot = () => fs.readdirSync(farm).sort()
    .map((n) => `${n}=${fs.lstatSync(path.join(farm, n)).isSymbolicLink() ? fs.readlinkSync(path.join(farm, n)) : "(dir)"}`)
    .join("\n");
  const before = snapshot();
  eq(farmDoctor(["--farm", farm, "--checkout", co], env).status, 1, "precondition: the farm is broken");
  eq(snapshot(), before, "the doctor MUTATED the farm — §3 says it may only diagnose and print");

  // A worktree checkout (its `.git` is a FILE) must be refused as a restore target, loudly, inline
  // on the command itself — a warning the operator can miss while copying one line is not enough.
  const wt = path.join(tmp, `wt-${++farmSeq}`);
  fs.mkdirSync(path.join(wt, "skills"), { recursive: true });
  fs.writeFileSync(path.join(wt, ".git"), "gitdir: /nowhere/.git/worktrees/x\n");
  const r = farmDoctor(["--farm", farm, "--checkout", wt], env);
  eq(r.status, 1, "still reports the broken farm: " + r.stderr);
  const restoreLine = r.stderr.split("\n").find((l) => l.includes("restore:"));
  ok(restoreLine && /UNUSABLE AS-IS/.test(restoreLine),
    "the restore command names a WORKTREE and is not marked unusable — that hands over the failure it just flagged: " + restoreLine);
  ok(/--checkout/.test(restoreLine), "…and does not name the flag that fixes it: " + restoreLine);

  // With a durable checkout the same command is clean — the warning is conditional, not decoration.
  const clean = farmDoctor(["--farm", farm, "--checkout", co], env).stderr.split("\n").find((l) => l.includes("restore:"));
  ok(clean && !/UNUSABLE/.test(clean), "a durable checkout must print a clean restore command: " + clean);
});
```

---

## 3. Optional, and it keeps the contract from drifting

**`skills/threadmill/bin/safe-selftest.mjs` header** - extend the scenario roll-call (the comment
block listing S1-S90) with:

```
// + S92-S95 (rr4's farm doctor: both halves of the farm-contract check, enumeration over roster,
//   read-only-ness, and the restore command that must not name a non-durable checkout).
```

**`docs/farm-contract.md` §4** - that section currently inlines two shell loops. They are now a bin,
and the bin adds the durability (§2) and read-only (§3) guarantees the loops cannot express. Replace
the "Two commands." lead-in, or simply append:

```markdown
Both checks are implemented in `skills/threadmill/bin/farm-doctor.mjs` - run it rather than pasting
the loops:

    node skills/threadmill/bin/farm-doctor.mjs --checkout /Users/m/projects/threadmill

It exits 0 only when every symlinked entry resolves AND serves a readable `SKILL.md`, reports
non-symlink entries as `foreign` without failing on them, and prints the `ln -sfn` restore command
for anything broken. It never writes to the farm (§3).
```
