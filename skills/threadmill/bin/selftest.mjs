#!/usr/bin/env node
// selftest.mjs — THE test command for this repo: it runs EVERY harness the toolchain ships, in
// full, and reports each one by name (wc4, decisions 1903/1904; audit §4.4, §7.8, §3.8, §8.2-10,
// §8.2-11). `field.yml`'s `project.stack.test` names this file and nothing else.
//
// WHY IT EXISTS. Three independent PRs (#38, #39, #40) each asserted "this repo carries no test
// suite" and each skipped a gate on that belief. The repo ships four harnesses; the profile named
// one, and two of them were invoked by no command, script or document anywhere. An agent that read
// the profile and ran what it named still executed a quarter of the assertions. One command is the
// whole answer now, so the answer cannot be missed by reading the wrong file.
//
//   Usage:  node selftest.mjs [--verbose] [--list] [--help]
//
// WHAT IT RUNS (add a harness by adding ONE entry to HARNESSES below — that is the only place a
// harness is named; `file` is resolved from THIS directory, so one outside it is a relative path):
//   safe-selftest.mjs           the whole safe toolchain, on a hermetic git fixture (the slow one)
//   panel-selftest.mjs          the Control Panel, self-hosted end-to-end over real HTTP
//   panel-config.mjs --selftest the panel's field.yml knob schema + line editor, in memory
//   scr-audit.mjs --selftest    the /threadmill-scr completeness gate, driven through a symlink
//   farm-guard-selftest.mjs     the installers' farm guard, on fixture farms (…/skills/_aliases)
//
// NO COUNTS ANYWHERE, on purpose (decision 1904). Every number this repo ever pinned to a document
// went stale — twice in the audit itself. The gate is "every harness exited green", which is what a
// reader actually wants to know and cannot rot.
//
// IT NEVER SHORT-CIRCUITS. A `&&` chain stops at the first non-zero, and the first harness here is
// the ~1-minute one, so one red would hide the state of everything after it. All harnesses run;
// then the summary; then the exit.
//
// EXIT CONTRACT (audit §3.8 — the whole point of this bin):
//   0  every harness ran and passed.
//   1  an assertion actually FAILED. The suite regressed; fix the code.
//   2  a harness COULD NOT RUN at all — no bindable port, a missing bin, an unwritable fixture, a
//      documented usage/environment exit. Nothing was learned about that harness; nothing regressed.
//   `2` is not reachable by an assertion failure, and `1` is not reachable by an unrunnable harness.
//   When BOTH happen at once the exit is 1 — a proven regression outranks an inconclusive harness —
//   and the summary still names the harness that could not run, so neither fact is hidden.
//
// THE PORT CAVEAT, because this is the case agents hit. `panel-selftest.mjs` self-hosts the panel
// on an ephemeral loopback port. Under a sandbox that denies the bind it prints
// `FAIL     could not start the panel server on any ephemeral port` and exits **1** — the same
// status it uses for a real assertion failure (its file documents only `0 = passed · 1 = failure`;
// splitting that is its owner's call, not this bin's). This runner therefore recognises that
// startup failure ahead of the exit code and reports it as COULD NOT RUN → exit 2. Without that,
// every sandboxed run would tell its reader the panel regressed, and the next agent would "fix" a
// healthy harness. Re-run with a bindable loopback port before concluding anything about the panel.
//
// Zero deps, portable Node, no writes: it spawns siblings resolved from THIS file's directory, so
// it works from any cwd and from an installed skill farm.

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// realpathSync, because a harness is resolved RELATIVE to this directory and one of them lives
// outside it (skills/_aliases): invoked through the skill farm's symlink under --preserve-symlinks,
// an un-resolved dirname would point that relative path into the farm, where it does not exist.
const BIN = path.dirname(fs.realpathSync(fileURLToPath(import.meta.url)));

// ── the harness table — the single place a harness is named ────────────────────────────────────
// green:        the harness's own summary line, matched ONLY on exit 0. A digit run is always
//               `\d+`: matching the shape proves the drill reported, without pinning a count.
// cannot_run:   output signatures that mean the harness never got to evaluate anything. Checked
//               BEFORE the exit code, because a harness may report "I could not run" as exit 1.
// env_exits:    exit codes the harness itself documents as usage/environment errors (never an
//               assertion result).
const HARNESSES = [
  {
    name: "safe-selftest",
    file: "safe-selftest.mjs",
    args: [],
    what: "the whole safe toolchain on a hermetic git fixture",
    green: /^safe-selftest: \d+\/\d+ PASS/m,
    cannot_run: [],
    env_exits: [],
  },
  {
    name: "panel-selftest",
    file: "panel-selftest.mjs",
    args: [],
    what: "the Control Panel, self-hosted end-to-end over real HTTP",
    green: /^panel-selftest: ALL \d+ assertions passed/m,
    cannot_run: [{
      re: /could not start the panel server on any ephemeral port/,
      why: "no bindable loopback port — a sandbox or firewall denied the bind, so the panel was "
         + "never started and no assertion about it was evaluated. NOT a regression: re-run with a "
         + "bindable port before concluding anything about the panel.",
    }],
    env_exits: [],
  },
  {
    name: "panel-config",
    file: "panel-config.mjs",
    args: ["--selftest"],
    what: "the panel's field.yml knob schema + line editor, in memory",
    green: /^selftest: all PASS$/m,
    cannot_run: [],
    env_exits: [2],                 // panel-config.mjs's die() — usage/environment, never a verdict
  },
  {
    name: "scr-audit",
    file: "scr-audit.mjs",
    args: ["--selftest"],
    what: "the /threadmill-scr completeness gate, driven through a symlink",
    green: /^scr-audit selftest: \d+ PASS, \d+ FAIL/m,
    cannot_run: [],
    env_exits: [3],                 // documented: "usage / environment error"
  },
  {
    // Lives in skills/_aliases, beside the guard it pins, not in this bin — hence the relative
    // path. It needs real symlinks, a real git, and bash for the install.sh cases (those SKIP by
    // name where there is no bash; the guard's own cases still run).
    name: "farm-guard",
    file: "../../_aliases/farm-guard-selftest.mjs",
    args: [],
    what: "the installers' farm guard, on fixture farms only",
    green: /^farm-guard-selftest: \d+\/\d+ PASS/m,
    cannot_run: [{
      re: /^farm-guard-selftest: COULD NOT RUN/m,
      why: "the fixture farm could not be built — no git, or no symlinks on this filesystem — so "
         + "no assertion about the guard was evaluated. NOT a regression.",
    }],
    env_exits: [2],                 // documented: "could not run"
  },
  {
    // The 11 alias mirrors are GENERATED; --check writes nothing and fails when any mirror drifted
    // from its canonical skill (a hand-edit, or a canonical edited without regenerating).
    name: "alias-mirrors",
    file: "../../_aliases/generate-aliases.mjs",
    args: ["--check"],
    what: "every generated alias mirror is in sync with its canonical skill",
    green: /^all \d+ alias mirrors are in sync/m,
    cannot_run: [],
    env_exits: [],
  },
];

// ── args ───────────────────────────────────────────────────────────────────────────────────────
const opt = { verbose: false, list: false, help: false };
for (const a of process.argv.slice(2)) {
  if (a === "--verbose" || a === "-v") opt.verbose = true;
  else if (a === "--list") opt.list = true;
  else if (a === "--help" || a === "-h") opt.help = true;
  else { console.error(`selftest: unknown argument ${a} (try --help)`); process.exit(2); }
}

const shown = (f) => {
  const rel = path.relative(process.cwd(), f);
  return rel && !rel.startsWith("..") ? rel : f;
};
const cmdline = (h) => ["node", shown(path.join(BIN, h.file)), ...h.args].join(" ");

if (opt.help) {
  console.log(`selftest.mjs — run every harness this repo ships, report each one, then exit.

  node selftest.mjs [--verbose] [--list] [--help]

    --verbose   stream each harness's own output as it runs (otherwise only the summary lines)
    --list      name the harnesses and their commands, run nothing
    --help      this text

  Harnesses (all of them run; nothing short-circuits):
${HARNESSES.map((h) => `    ${h.name.padEnd(15)} ${h.what}`).join("\n")}

  Exit codes:
    0   every harness ran and passed
    1   an assertion FAILED — the suite regressed
    2   a harness COULD NOT RUN — nothing was learned about it, and nothing regressed
        (both at once exits 1: a proven regression outranks an inconclusive harness)

  Port caveat: panel-selftest self-hosts the panel on an ephemeral loopback port. A sandbox that
  denies the bind makes it print "could not start the panel server on any ephemeral port" and exit
  1; this runner reports that as COULD NOT RUN (exit 2), never as a regression. Re-run with a
  bindable port before concluding anything about the panel.`);
  process.exit(0);
}

if (opt.list) {
  for (const h of HARNESSES) console.log(`${h.name.padEnd(15)} ${cmdline(h)}`);
  process.exit(0);
}

// ── run one harness, capturing (and optionally teeing) everything it says ──────────────────────
function runHarness(h) {
  const file = path.join(BIN, h.file);
  if (!fs.existsSync(file)) {
    return Promise.resolve({ out: "", code: null, signal: null, spawnError: `${h.file} is missing from ${BIN}`, ms: 0 });
  }
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [file, ...h.args], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    const tee = (chunk) => {
      const s = String(chunk);
      out += s;
      if (opt.verbose) process.stdout.write(s.replace(/^/gm, `    [${h.name}] `));
    };
    child.stdout.on("data", tee);
    child.stderr.on("data", tee);
    child.on("error", (e) => resolve({ out, code: null, signal: null, spawnError: e.message, ms: Date.now() - started }));
    child.on("close", (code, signal) => resolve({ out, code, signal, spawnError: null, ms: Date.now() - started }));
  });
}

// ── the classifier: pass · failed · unrunnable ─────────────────────────────────────────────────
// Order matters. A harness that cannot run may say so with ANY exit code (panel-selftest says it
// with 1), so its own words are read before its status.
function classify(h, r) {
  if (r.spawnError) return { verdict: "unrunnable", why: `could not be started: ${r.spawnError}` };
  if (r.signal) return { verdict: "unrunnable", why: `killed by ${r.signal} — it never reached its own summary` };
  for (const c of h.cannot_run) if (c.re.test(r.out)) return { verdict: "unrunnable", why: c.why };
  if (r.code !== 0 && h.env_exits.includes(r.code)) {
    return { verdict: "unrunnable", why: `exit ${r.code} is this harness's documented usage/environment error, not an assertion result` };
  }
  if (r.code === 0) {
    if (!h.green.test(r.out)) {
      return { verdict: "unrunnable", why: "exited 0 without printing its own summary line — a green with no evidence proves nothing" };
    }
    return { verdict: "pass", why: "" };
  }
  return { verdict: "failed", why: `exit ${r.code}` };
}

const lastLine = (out) => {
  const lines = out.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() !== "");
  return lines.length ? lines[lines.length - 1] : "(no output)";
};
const failLines = (out) => out.split("\n").filter((l) => /\bFAIL\b/.test(l)).map((l) => l.trimEnd());

// ── run them all — every one, whatever the ones before it did ──────────────────────────────────
const LABEL = { pass: "PASS         ", failed: "FAIL         ", unrunnable: "COULD NOT RUN" };
const results = [];
const t0 = Date.now();

console.log(`selftest: ${HARNESSES.length} harnesses, all of them, no short-circuit`);
for (const h of HARNESSES) {
  console.log(`\n==> ${h.name} — ${cmdline(h)}`);
  const r = await runHarness(h);
  const c = classify(h, r);
  results.push({ h, r, c });
  const secs = (r.ms / 1000).toFixed(1) + "s";
  console.log(`    ${LABEL[c.verdict]} ${secs.padStart(7)}  ${c.verdict === "pass" ? lastLine(r.out) : c.why}`);
  if (c.verdict === "failed") {
    const fails = failLines(r.out).slice(0, 20);
    for (const l of fails) console.log(`      ${l}`);
    if (!fails.length) console.log(`      ${lastLine(r.out)}`);
    if (!opt.verbose) console.log(`      (re-run '${cmdline(h)}' for the whole transcript)`);
  }
  if (c.verdict === "unrunnable" && !opt.verbose && r.out.trim()) console.log(`      it said: ${lastLine(r.out)}`);
}

// ── one summary line naming every harness and its result, then the verdict ─────────────────────
const failed = results.filter((x) => x.c.verdict === "failed");
const unrunnable = results.filter((x) => x.c.verdict === "unrunnable");
const passed = results.filter((x) => x.c.verdict === "pass");
const WORD = { pass: "PASS", failed: "FAIL", unrunnable: "COULD-NOT-RUN" };

console.log(`\nselftest: ${results.map((x) => `${x.h.name} ${WORD[x.c.verdict]}`).join(" · ")}`);

const code = failed.length ? 1 : (unrunnable.length ? 2 : 0);
const tally = `${passed.length} passed, ${failed.length} failed, ${unrunnable.length} could not run`;
const verdict = code === 0
  ? "every harness ran and passed"
  : code === 1
    ? `an assertion FAILED — the suite regressed${unrunnable.length ? ` (and ${unrunnable.length} harness${unrunnable.length === 1 ? "" : "es"} could not run, so that much is still unknown)` : ""}`
    : "nothing regressed — a harness could not run, so its half of the suite is UNKNOWN; fix the environment and re-run";
console.log(`selftest: exit ${code} — ${tally}, ${((Date.now() - t0) / 1000).toFixed(1)}s. ${verdict}.`);
process.exit(code);
