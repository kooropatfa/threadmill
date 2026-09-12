#!/usr/bin/env node
// farm-guard.mjs — keep the skill farm pointed at a checkout that will still exist tomorrow.
//
// THE FAILURE (ticket 20260808-0700-alias-farm-repointed-to-temp-dir). The farm is a harness's
// skill dir (~/.claude/skills, ~/.codex/skills, …): one symlink per skill into a Threadmill
// checkout. An install run from an ad-hoc checkout under $TMPDIR repointed those links at it; when
// the temp dir was cleaned every entry dangled and its slash-command died machine-wide — with no
// error anywhere, because nothing reads a farm entry until someone types its command. Today's
// installer links EVERY entry, so the same run would now take the canonical skills down too.
//
// Three modes over one policy — "durable" = inside a git checkout AND under no temporary root:
//
//   --source <checkout>       the installers' link-time gate, run BEFORE anything is linked.
//                             exit 0 = durable, link away (one line says so). exit 3 = REFUSED:
//                             the message names the source, the reason and the fix.
//   --doctor <farm>… [--source <checkout>]
//                             read-only audit. Names every farm entry that DANGLES (its target is
//                             gone) or is TEMPORARY (alive, but under a temporary root, so it
//                             dangles on the next cleanup) — and, given --source, one that lives on
//                             under a name that checkout retired — classing what the checkout no
//                             longer ships exactly as --reconcile does, then prints the restore
//                             command and a remove command for each entry no install restores.
//                             exit 0 = clean · 1 = findings. Never writes, never repairs.
//   --reconcile <farm>… --source <checkout> [--prune]
//                             the other half of a farm's lifecycle (ticket 20260911-0640): an
//                             install only ADDS, so an entry whose skill the checkout renamed or
//                             dropped would dangle forever. Reports every farm entry that points
//                             into <checkout>/skills/ under a name the checkout no longer ships,
//                             classed RENAMED (it ships that skill under a new name — see RENAMED)
//                             or DROPPED (it ships no successor), and removes them ONLY on --prune.
//                             Never judged: an entry pointing anywhere else, a real dir, and a
//                             user's own working alias into this checkout. The installers run it
//                             after linking. exit 0 = nothing stale remains · 1 = stale entries
//                             reported and kept, or a removal failed · 2 = usage (including a
//                             --source that ships no skills: then nothing can be judged).
//
// Temporary roots: os.tmpdir(), $TMPDIR, %TEMP%, %TMP%, and on POSIX /tmp, /var/tmp and
// /var/folders plus their /private twins. Compared on the literal AND the real path, so a symlink
// into a temp dir is caught either way. THREADMILL_EPHEMERAL_ROOTS (path.delimiter-separated),
// when SET, REPLACES that list — the selftest hook, same contract as scr-audit.mjs's
// SCR_EPHEMERAL_ROOTS.
//
// Exit codes: 0 durable / clean / reconciled · 1 doctor findings / stale entries kept · 2 usage ·
// 3 source refused.
// NO entrypoint guard (scr-audit.mjs §11.2 — a main-module guard silently no-ops when the file is
// invoked through a symlink); this is a pure CLI. Zero deps, portable Node.
// Pinned by farm-guard-selftest.mjs (fixture farms only).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const WIN = process.platform === "win32";
const FOLD = WIN || process.platform === "darwin";            // case-insensitive filesystems
// Farm-entry names Threadmill once shipped, mapped to the skill that replaced each. A reconcile
// classes an entry by one of these names RENAMED when this checkout ships its successor (the chain
// is followed, so a later rename of the successor still resolves), and DROPPED otherwise. This is a
// READ path only: a map entry exists so a farm symlink someone's older install left behind can be
// REPORTED by name — as `renamed` rather than `dropped` — and removed on an explicit --prune, never
// silently. A rename lands here in the same commit that renames the skill dir, or its old farm
// entries read as merely "dropped".
//
// THE PRE-REBRAND ORCHESTRATOR NAMES ARE NOT HERE ANY MORE (tz3, 2026-09-12). They were the last
// thing in this repo that recognized the old name, kept deliberately so an install could report such
// an entry accurately. The operator asked for the name to go everywhere, and by then the map had
// nothing left to recognize: the four dangling entries on the machine were removed on the operator's
// decision (2026-09-11), cs11 stopped both installers re-creating the compat link, and the inventory
// tz3 opened with found no such entry in any farm on the machine. THE COST, NAMED: on a machine that
// still has one, a DANGLING pre-rebrand entry is now reported as "dropped: no successor" instead of
// naming the skill that replaced it (a worse message, still reported, still removed by --prune), and
// an ALIVE one — a compat symlink that still resolves into the checkout — is no longer judged at all,
// so reconcile neither reports nor prunes it. It is then treated exactly like a user's own working
// alias, which is what it is indistinguishable from once the name means nothing here.
const RENAMED = {
  // eafe93c (2026-06-05): two skills retired into the one orchestrator skill
  "multi-agent-hub": "threadmill",
  "parallel-work": "threadmill",
};

const USAGE = `usage: farm-guard.mjs --source <checkout>
       farm-guard.mjs --doctor <farm-dir>... [--source <checkout>]
       farm-guard.mjs --reconcile <farm-dir>... --source <checkout> [--prune]`;
const usageError = (msg) => { console.error(`farm-guard: ${msg}\n${USAGE}`); process.exit(2); };

// ── args ───────────────────────────────────────────────────────────────────────────────────────
let mode = null, source = null, prune = false;
const farms = [];
const listsFarms = (m) => m === "doctor" || m === "reconcile";
{
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (a[i] === "--source") {
      source = a[++i];
      if (!source) usageError("--source needs a directory");
      mode ??= "source";
    } else if (a[i] === "--doctor" || a[i] === "--reconcile") {
      const m = a[i].slice(2);
      if (listsFarms(mode) && mode !== m) usageError("choose --doctor or --reconcile, not both");
      mode = m;
    } else if (a[i] === "--prune") prune = true;
    else if (a[i] === "-h" || a[i] === "--help") { console.log(USAGE); process.exit(0); }
    else if (a[i].startsWith("-")) usageError(`unknown option ${a[i]}`);
    else if (listsFarms(mode)) farms.push(a[i]);
    else usageError(`unexpected argument ${a[i]}`);
  }
  if (prune && mode !== "reconcile") usageError("--prune only applies to --reconcile (it removes the entries a reconcile reports)");
  if (!mode) usageError("choose --source, --doctor or --reconcile");
  if (listsFarms(mode) && !farms.length) usageError(`--${mode} needs at least one farm dir`);
  if (mode === "reconcile" && !source) usageError("--reconcile needs --source <checkout>: what that checkout ships is what it judges against");
}

// ── the policy ─────────────────────────────────────────────────────────────────────────────────
const real = (p) => { try { return fs.realpathSync.native(p); } catch { return null; } };
const fold = (p) => (FOLD ? p.toLowerCase() : p);

const ROOTS = (() => {
  const env = process.env.THREADMILL_EPHEMERAL_ROOTS;
  const listed = env !== undefined
    ? env.split(path.delimiter)
    : [os.tmpdir(), process.env.TMPDIR, process.env.TEMP, process.env.TMP,
       ...(WIN ? [] : ["/tmp", "/var/tmp", "/var/folders", "/private/tmp", "/private/var/tmp", "/private/var/folders"])];
  const roots = [];
  for (const r of listed.filter(Boolean)) {
    for (const form of [path.resolve(r), real(r)]) {
      // A filesystem root would make everything temporary — never a meaningful setting.
      if (form && path.parse(form).root !== form && !roots.includes(form)) roots.push(form);
    }
  }
  return roots;
})();

// The temporary root any of `forms` (absolute paths) lives under, or null.
function temporaryRootOf(...forms) {
  for (const f of forms.filter(Boolean)) {
    for (const r of ROOTS) {
      if (fold(f) === fold(r) || fold(f).startsWith(fold(r) + path.sep)) return r;
    }
  }
  return null;
}

// Why `dir` must not be linked from — { kind, why, real, root? } — or null when it is durable.
function sourceProblem(dir) {
  const r = real(dir);
  if (!r) return { kind: "missing", why: "it does not exist", real: null };
  const root = temporaryRootOf(path.resolve(dir), r);
  if (root) return { kind: "temporary", why: `it is under the temporary directory ${root}`, real: r, root };
  const env = { ...process.env };
  for (const k of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR"]) delete env[k];
  const g = spawnSync("git", ["-C", r, "rev-parse", "--show-toplevel"], { encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] });
  if (g.error || g.status !== 0) {
    const said = g.error ? `could not run git (${g.error.code || g.error.message})` : (g.stderr || "").trim().split("\n").pop();
    return { kind: "not-git", why: `it is not inside a git checkout (${said || `git exited ${g.status}`})`, real: r };
  }
  return null;
}

const q = (s) => (WIN ? `'${s.replaceAll("'", "''")}'` : `'${s.replaceAll("'", "'\\''")}'`);
const installCmd = (src, farm) => {
  const at = src ? q(path.join(src, WIN ? "install.ps1" : "install.sh")) : `<your durable clone>${path.sep}${WIN ? "install.ps1" : "install.sh"}`;
  return WIN ? `& ${at} -Target ${q(farm)}` : `${at} --target ${q(farm)}`;
};
const removeCmd = (p) => (WIN ? `Remove-Item -LiteralPath ${q(p)}` : `rm ${q(p)}`);

// ── --source: the link-time gate ───────────────────────────────────────────────────────────────
if (mode === "source") {
  const p = sourceProblem(source);
  if (!p) {
    console.log(`farm-guard: linking from ${real(source)} — a git checkout outside every temporary directory`);
    process.exit(0);
  }
  if (p.kind === "missing") usageError(`--source ${source}: ${p.why}`);
  const shown = fold(p.real) === fold(path.resolve(source)) ? p.real : `${source} (really ${p.real})`;
  const why = p.kind === "temporary"
    ? [`${p.why} — whatever made it will delete it, and every farm entry`,
       "linked to it then dangles: those slash-commands die machine-wide, with no error anywhere."]
    : [`${p.why}.`,
       "The farm must link a clone that `git pull` keeps current; a copied or extracted tree drifts."];
  const clone = WIN ? "$HOME\\projects\\threadmill" : "~/projects/threadmill";
  console.error([
    `farm-guard: REFUSED to link the skill farm from ${shown}`,
    `  why: ${why[0]}`,
    `       ${why[1]}`,
    "  fix: clone Threadmill somewhere durable and run the installer from that clone, e.g.",
    `         git clone <the Threadmill repo> ${clone}`,
    WIN ? `         & ${clone}\\install.ps1 <the same switches>` : `         ${clone}/install.sh <the same flags>`,
    "  Nothing was linked; every farm is exactly as it was.",
  ].join("\n"));
  process.exit(3);
}

// ── what the source ships, and which farm entries it no longer ships (--doctor, --reconcile) ────
const srcProblem = source ? sourceProblem(source) : { why: "no --source was given" };
const srcReal = source ? real(source) : null;
let shipped = null;                            // names an install from the source links; null = unknown
if (srcReal) {
  const skills = path.join(srcReal, "skills");
  let dirs = [];
  try { dirs = fs.readdirSync(skills); } catch { /* not a Threadmill checkout — unknown */ }
  const names = dirs.filter((d) => fs.existsSync(path.join(skills, d, "SKILL.md")));
  if (names.length) shipped = new Set(names);
}
// A farm entry links a skill DIR, so an entry of this checkout's is exactly <checkout>/skills/<x>.
// Compared on the literal path and on the real path of its parent (which exists: the checkout is
// there), so a checkout reached through a symlink still recognises its own entries.
const SKILLS_DIRS = srcReal ? [...new Set([path.join(path.resolve(source), "skills"), path.join(srcReal, "skills")])] : [];
function intoSource(target) {
  const parent = path.dirname(target);
  const forms = [parent, real(parent)].filter(Boolean).map(fold);
  return SKILLS_DIRS.some((d) => forms.includes(fold(d)));
}
function successorOf(name) {
  let n = name;
  for (let hop = 0; hop < 8 && Object.hasOwn(RENAMED, n); hop++) {
    n = RENAMED[n];
    if (shipped.has(n)) return n;
  }
  return null;
}
// null, or { kind: "renamed", successor } / { kind: "dropped" } — an entry the checkout no longer
// ships. Only entries INTO this checkout are judged: a retired NAME (one this repo once shipped, see
// RENAMED) is stale whether or not its target still resolves, because it is ours to clean up; any
// other unshipped name is stale only once it dangles — alive, it is a user's own alias, which works
// and is theirs.
function staleOf(name, target) {
  if (!shipped || shipped.has(name) || !intoSource(target)) return null;
  const successor = successorOf(name);
  if (successor) return { kind: "renamed", successor };
  return fs.existsSync(target) ? null : { kind: "dropped" };
}
const describeStale = (s) => (s.kind === "renamed" ? `renamed: now ${s.successor}` : "dropped: no successor");

// A farm's entries, sorted: null when the dir is absent, { error } when unreadable, else every
// SYMLINK entry with the target it names — a real dir or file cannot dangle and is never judged.
function farmLinks(farm) {
  let names;
  try { names = fs.readdirSync(farm).sort(); } catch (e) {
    return e.code === "ENOENT" ? null : { error: e.code || e.message };
  }
  const links = [];
  for (const name of names) {
    const entry = path.join(farm, name);
    let st;
    try { st = fs.lstatSync(entry); } catch { continue; }
    if (st.isSymbolicLink()) links.push({ name, entry, target: path.resolve(farm, fs.readlinkSync(entry)) });
  }
  return { links };
}

// ── --reconcile: report what this checkout no longer ships; remove it only on --prune ──────────
if (mode === "reconcile") {
  if (!srcReal) usageError(`--source ${source}: it does not exist`);
  if (!shipped) usageError(`--source ${source}: it ships no skill (no skills/*/SKILL.md), so nothing can be judged against it`);
  let remaining = 0;
  for (const farm of farms.map((f) => path.resolve(f))) {
    const read = farmLinks(farm);
    if (!read) { console.log(`farm-guard: ${farm} — no farm here (nothing to reconcile)`); continue; }
    if (read.error) { console.log(`farm-guard: ${farm} — cannot read it (${read.error})`); remaining++; continue; }
    const stale = [];
    for (const l of read.links) {
      const s = staleOf(l.name, l.target);
      if (s) stale.push({ ...l, alive: fs.existsSync(l.entry), ...s });
    }
    if (!stale.length) {
      console.log(`farm-guard: ${farm} — reconciled: no entry points into ${srcReal} under a name it no longer ships`);
      continue;
    }
    const w = Math.max(...stale.map((s) => s.name.length));
    const n = `${stale.length} entr${stale.length === 1 ? "y" : "ies"}`;
    console.log(`farm-guard: ${farm} — ${n} point${stale.length === 1 ? "s" : ""} into ${srcReal} under a name it no longer ships:`);
    let failed = 0;
    for (const s of stale) {
      const how = s.alive ? "still resolves — a retired name" : "dangling";
      const linked = s.kind === "renamed" && !fs.existsSync(path.join(farm, s.successor))
        ? `; ${s.successor} is not linked in this farm — an install links it` : "";
      let fate = "";
      if (prune) {
        const why = removeEntry(s.entry, s.target);
        if (why) { failed++; fate = ` — NOT removed: ${why}`; } else fate = " — removed";
      }
      console.log(`  ${s.name.padEnd(w)} -> ${s.target}   ${describeStale(s)} (${how})${linked}${fate}`);
    }
    if (!prune) {
      remaining += stale.length;
      console.log(`kept — nothing was removed. To remove ${stale.length === 1 ? "it" : "them"}, re-run the installer with --prune`
        + ` (or: farm-guard.mjs --reconcile ${q(farm)} --source ${q(srcReal)} --prune).`);
    } else if (failed) {
      remaining += failed;
      console.log(`${failed} of ${stale.length} could not be removed — see above; everything else is exactly as it was.`);
    } else console.log(`removed ${n}; nothing else in the farm was touched.`);
  }
  process.exit(remaining ? 1 : 0);
}

// Removes one farm symlink, re-checked at the moment of removal: still a symlink, still the target
// the report named. Returns null on success, or why it was left in place.
function removeEntry(entry, expectTarget) {
  try {
    if (!fs.lstatSync(entry).isSymbolicLink()) return "it is no longer a symlink";
    if (path.resolve(path.dirname(entry), fs.readlinkSync(entry)) !== expectTarget) return "it changed since it was read";
    fs.unlinkSync(entry);
    return null;
  } catch (e) { return e.code || e.message; }
}

// ── --doctor: the read-only audit ──────────────────────────────────────────────────────────────

let findings = 0;
for (const farm of farms.map((f) => path.resolve(f))) {
  const read = farmLinks(farm);
  if (!read) { console.log(`farm-guard: ${farm} — no farm here (nothing installed)`); continue; }
  if (read.error) { console.log(`farm-guard: ${farm} — cannot read it (${read.error})`); findings++; continue; }
  const links = read.links.length;
  const bad = [];
  for (const { name, entry, target } of read.links) {
    const alive = fs.existsSync(entry);
    const root = temporaryRootOf(target, real(entry));
    const stale = staleOf(name, target);         // alive + a retired name into this checkout = a finding
    if (alive && !root && !stale) continue;
    bad.push({ name, target, dangling: !alive, root, shipped: !shipped || shipped.has(name), stale });
  }
  if (!bad.length) {
    console.log(`farm-guard: ${farm} — clean: ${links} link${links === 1 ? "" : "s"}, none dangling, none under a temporary directory`);
    continue;
  }
  findings += bad.length;
  const nDangling = bad.filter((b) => b.dangling).length;
  const nTemp = bad.filter((b) => !b.dangling && b.root).length;
  const nRetired = bad.length - nDangling - nTemp;
  console.log(`farm-guard: ${farm} — ${bad.length} of ${links} links need attention `
    + `(${nDangling} dangling, ${nTemp} under a temporary directory${nRetired ? `, ${nRetired} under a retired name` : ""}):`);
  const w = Math.max(...bad.map((b) => b.name.length));
  for (const b of bad) {
    const state = b.dangling ? "dangling: its target is gone"
      : b.root ? `temporary: under ${b.root}, dangles when that is cleaned`
      : "alive, but the installer no longer creates this name";
    const cls = b.stale ? ` — ${describeStale(b.stale)}` : "";
    console.log(`  ${b.name.padEnd(w)} -> ${b.target}   ${state}${b.shipped ? "" : `; not shipped by ${srcReal}`}${cls}`);
  }
  if (bad.some((b) => b.shipped)) {
    if (!srcProblem) console.log(`restore (relinks every entry ${srcReal} ships):`);
    else console.log(`restore, from a durable git clone of Threadmill — not ${srcReal || source || "this checkout"}: ${srcProblem.why}:`);
    console.log(`  ${installCmd(srcProblem ? null : srcReal, farm)}`);
  }
  const stale = bad.filter((b) => !b.shipped && (b.dangling || b.stale));
  if (stale.length) {
    console.log(`remove — not shipped by ${srcReal}, so no install restores ${stale.length === 1 ? "it" : "them"}; confirm, then:`);
    for (const b of stale) console.log(`  ${removeCmd(path.join(farm, b.name))}`);
    const marked = stale.filter((b) => b.stale).length;
    if (marked) console.log(`(or re-run the installer with --prune: it removes the ${marked} marked renamed/dropped — they point into ${srcReal} — and nothing else)`);
  }
}
process.exit(findings ? 1 : 0);
