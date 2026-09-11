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
// Two modes over one policy — "durable" = inside a git checkout AND under no temporary root:
//
//   --source <checkout>       the installers' link-time gate, run BEFORE anything is linked.
//                             exit 0 = durable, link away (one line says so). exit 3 = REFUSED:
//                             the message names the source, the reason and the fix.
//   --doctor <farm>… [--source <checkout>]
//                             read-only audit. Names every farm entry that DANGLES (its target is
//                             gone) or is TEMPORARY (alive, but under a temporary root, so it
//                             dangles on the next cleanup), then prints the restore command.
//                             exit 0 = clean · 1 = findings. Never writes, never repairs.
//
// Temporary roots: os.tmpdir(), $TMPDIR, %TEMP%, %TMP%, and on POSIX /tmp, /var/tmp and
// /var/folders plus their /private twins. Compared on the literal AND the real path, so a symlink
// into a temp dir is caught either way. THREADMILL_EPHEMERAL_ROOTS (path.delimiter-separated),
// when SET, REPLACES that list — the selftest hook, same contract as scr-audit.mjs's
// SCR_EPHEMERAL_ROOTS.
//
// Exit codes: 0 durable / clean · 1 doctor findings · 2 usage · 3 source refused.
// NO entrypoint guard (scr-audit.mjs §11.2 — a main-module guard silently no-ops when the file is
// invoked through a symlink); this is a pure CLI. Zero deps, portable Node.
// Pinned by farm-guard-selftest.mjs (fixture farms only).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const WIN = process.platform === "win32";
const FOLD = WIN || process.platform === "darwin";            // case-insensitive filesystems
// Entries the installers link on top of skills/* (install.sh and install.ps1 carry the same pair).
const COMPAT = { traktor: "threadmill" };

const USAGE = `usage: farm-guard.mjs --source <checkout>
       farm-guard.mjs --doctor <farm-dir>... [--source <checkout>]`;
const usageError = (msg) => { console.error(`farm-guard: ${msg}\n${USAGE}`); process.exit(2); };

// ── args ───────────────────────────────────────────────────────────────────────────────────────
let mode = null, source = null;
const farms = [];
{
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (a[i] === "--source") {
      source = a[++i];
      if (!source) usageError("--source needs a directory");
      mode ??= "source";
    } else if (a[i] === "--doctor") mode = "doctor";
    else if (a[i] === "-h" || a[i] === "--help") { console.log(USAGE); process.exit(0); }
    else if (a[i].startsWith("-")) usageError(`unknown option ${a[i]}`);
    else if (mode === "doctor") farms.push(a[i]);
    else usageError(`unexpected argument ${a[i]}`);
  }
  if (!mode) usageError("choose --source or --doctor");
  if (mode === "doctor" && !farms.length) usageError("--doctor needs at least one farm dir");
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

// ── --doctor: the read-only audit ──────────────────────────────────────────────────────────────
const srcProblem = source ? sourceProblem(source) : { why: "no --source was given" };
const srcReal = source ? real(source) : null;
let shipped = null;                            // names an install from the source links; null = unknown
if (srcReal) {
  const skills = path.join(srcReal, "skills");
  let dirs = [];
  try { dirs = fs.readdirSync(skills); } catch { /* not a Threadmill checkout — unknown */ }
  if (dirs.length) {
    shipped = new Set(dirs.filter((d) => fs.existsSync(path.join(skills, d, "SKILL.md"))));
    for (const [alias, target] of Object.entries(COMPAT)) if (shipped.has(target)) shipped.add(alias);
  }
}

let findings = 0;
for (const farm of farms.map((f) => path.resolve(f))) {
  let names;
  try { names = fs.readdirSync(farm).sort(); } catch (e) {
    if (e.code === "ENOENT") { console.log(`farm-guard: ${farm} — no farm here (nothing installed)`); continue; }
    console.log(`farm-guard: ${farm} — cannot read it (${e.code || e.message})`);
    findings++;
    continue;
  }
  const bad = [];
  let links = 0;
  for (const name of names) {
    const entry = path.join(farm, name);
    let st;
    try { st = fs.lstatSync(entry); } catch { continue; }
    if (!st.isSymbolicLink()) continue;        // a real dir or file cannot dangle
    links++;
    const target = path.resolve(farm, fs.readlinkSync(entry));
    const alive = fs.existsSync(entry);
    const root = temporaryRootOf(target, real(entry));
    if (alive && !root) continue;
    bad.push({ name, target, dangling: !alive, root, shipped: !shipped || shipped.has(name) });
  }
  if (!bad.length) {
    console.log(`farm-guard: ${farm} — clean: ${links} link${links === 1 ? "" : "s"}, none dangling, none under a temporary directory`);
    continue;
  }
  findings += bad.length;
  const nDangling = bad.filter((b) => b.dangling).length;
  console.log(`farm-guard: ${farm} — ${bad.length} of ${links} links need attention `
    + `(${nDangling} dangling, ${bad.length - nDangling} under a temporary directory):`);
  const w = Math.max(...bad.map((b) => b.name.length));
  for (const b of bad) {
    const state = b.dangling ? "dangling: its target is gone" : `temporary: under ${b.root}, dangles when that is cleaned`;
    console.log(`  ${b.name.padEnd(w)} -> ${b.target}   ${state}${b.shipped ? "" : `; not shipped by ${srcReal}`}`);
  }
  if (bad.some((b) => b.shipped)) {
    if (!srcProblem) console.log(`restore (relinks every entry ${srcReal} ships):`);
    else console.log(`restore, from a durable git clone of Threadmill — not ${srcReal || source || "this checkout"}: ${srcProblem.why}:`);
    console.log(`  ${installCmd(srcProblem ? null : srcReal, farm)}`);
  }
  const stale = bad.filter((b) => !b.shipped && b.dangling);
  if (stale.length) {
    console.log(`remove — not shipped by ${srcReal}, so no install restores ${stale.length === 1 ? "it" : "them"}; confirm, then:`);
    for (const b of stale) console.log(`  ${removeCmd(path.join(farm, b.name))}`);
  }
}
process.exit(findings ? 1 : 0);
