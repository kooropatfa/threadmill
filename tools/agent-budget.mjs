#!/usr/bin/env node
// agent-budget.mjs — what every agent has SPENT, measured, never estimated.
//
// Written by the orchestrator of run traktor-zero after the operator asked to see each agent's
// context usage and to have the run watch the session/weekly limit. It is the verified prototype the
// tz5 and tz6 milestones are specified against — kept because the measurement, not the plan, is the
// part that was hard to find.
//
// TWO SOURCES, both on this machine, both exact:
//   1. CONTEXT FILL — every agent session (the orchestrator's and every dispatched member's) has a
//      JSONL transcript, and EVERY turn carries `usage`: input_tokens, cache_read_input_tokens,
//      cache_creation_input_tokens, output_tokens. The largest single turn's INPUT side is that
//      agent's context high-water mark. Measured on run clear-the-shelf: cs13 500k (50% of 1M),
//      cs12 429k, cs14 408k, the orchestrator 862k (86%).
//   2. THE LIMIT — a REJECTED request's line carries
//      quotaLimits: { status:"rejected", resetsAt:<unix>, rateLimitType:"five_hour"|"weekly", … }
//      Exact, but only AFTER a rejection. So "are we heading into it" is arithmetic: sum billed
//      tokens per rolling window. That half is an ESTIMATE and is labelled one (decision 1404).
//
// HARD RULE: never read a transcript INTO an agent's context. This parses in a child process and
// prints only numbers. The files are megabytes of conversation.
//
//   usage: node tools/agent-budget.mjs [--tasks <dir>] [--session <file>] [--window <tokens>] [--json]
//          node tools/agent-budget.mjs --selftest        PASS/FAIL drill over the two silent paths
import fs from "node:fs";
import os from "node:os";                          // --selftest only: a throwaway fixture dir
import path from "node:path";
import { spawnSync } from "node:child_process";    // --selftest only: runs THIS file end to end
import { fileURLToPath } from "node:url";          // --selftest only: locates THIS file

const USAGE = "usage: node tools/agent-budget.mjs [--tasks <dir>] [--session <file>] "
  + "[--window <tokens>] [--json] [--selftest]";

// ── arguments ─────────────────────────────────────────────────────────────────────────────────
// A flag that TAKES a value and is GIVEN none is a usage error: this exits non-zero and names the
// flag. It is never a silent fallback and never a silent number — decision 1404, an unknown renders
// as UNKNOWN, never as an arithmetic result that looks like an answer.
//
// All three value-taking flags had the same shape and the same silence. `--window` as the final
// argument returned `undefined`, so WINDOW was `NaN` and every `fill`/`left` column printed `NaN%`
// against a `NaNM` window, at exit 0. `--tasks` and `--session` as the final argument fell back to
// their defaults and reported on nothing at all, just as quietly. ONE reader for all three, so the
// refusal cannot be present on one flag and missing from another.
class UsageError extends Error {}

const valueOf = (argv, k, d) => {
  const i = argv.indexOf(k);
  if (i === -1) return d;
  const v = argv[i + 1];
  // a missing token, or the next flag: either way this flag was handed no value of its own
  if (v === undefined || v.startsWith("--")) throw new UsageError(k + " takes a value and was given none");
  return v;
};

const numberOf = (argv, k, d) => {
  const raw = valueOf(argv, k, null);
  if (raw === null) return d;
  const n = Number(raw);
  // a zero or negative window divides every fill by zero or flips its sign — refuse, don't render
  if (!Number.isFinite(n) || n <= 0)
    throw new UsageError(k + " takes a positive number of tokens, got " + JSON.stringify(raw));
  return n;
};

if (process.argv.includes("--selftest")) selftest();   // exits; never falls through to a real run

let WINDOW, tasksDir, sessionFile;
try {
  WINDOW = numberOf(process.argv, "--window", 1_000_000);
  tasksDir = valueOf(process.argv, "--tasks", process.env.CLAUDE_TASKS_DIR || "");
  sessionFile = valueOf(process.argv, "--session", "");
} catch (e) {
  if (!(e instanceof UsageError)) throw e;
  console.error("agent-budget: " + e.message);
  console.error("  " + USAGE);
  process.exit(2);
}

const JSON_OUT = process.argv.includes("--json");
const FIVE_H = 5 * 3600 * 1000;

function scan(file) {
  let peak = 0, billed = 0, turns = 0, last = null, desc = null;
  const stamped = [];            // [epochMs, billedTokens] for the rolling window
  const quotas = [];             // every quotaLimits object the harness wrote
  let text; try { text = fs.readFileSync(file, "utf8"); } catch { return null; }
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let j; try { j = JSON.parse(line); } catch { continue; }   // unknown shape ⇒ skip, never guess
    if (!desc && j.description) desc = String(j.description).slice(0, 40);
    if (j.quotaLimits) quotas.push({ at: j.timestamp || null, ...j.quotaLimits });
    const u = j.usage || (j.message && j.message.usage);
    if (!u) continue;
    turns++;
    const ctx = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    const b = ctx + (u.output_tokens || 0);
    if (ctx > peak) peak = ctx;
    billed += b;
    if (j.timestamp) { stamped.push([Date.parse(j.timestamp), b]); last = j.timestamp; }
  }
  if (!turns) return null;
  return { file: path.basename(file), desc, peak, billed, turns, last, stamped, quotas };
}

const rows = [];
if (tasksDir && fs.existsSync(tasksDir))
  for (const f of fs.readdirSync(tasksDir).filter((x) => x.endsWith(".output"))) {
    const r = scan(path.join(tasksDir, f)); if (r) rows.push(r);
  }
const session = sessionFile ? scan(sessionFile) : null;
if (session) { session.desc = "THE ORCHESTRATOR (this session)"; rows.push(session); }
rows.sort((a, b) => b.peak - a.peak);

// the rolling five-hour window is what `five_hour` counts — across every agent, not just one
const now = Date.now();
const windowTokens = rows.reduce((sum, r) => sum + r.stamped.filter(([t]) => now - t < FIVE_H).reduce((a, [, b]) => a + b, 0), 0);
const rejections = rows.flatMap((r) => r.quotas).filter((q) => q.status === "rejected");
const newest = rejections.sort((a, b) => (b.resetsAt || 0) - (a.resetsAt || 0))[0] || null;

if (JSON_OUT) {
  console.log(JSON.stringify({
    window_tokens: WINDOW,
    agents: rows.map(({ file, desc, peak, billed, turns, last }) => ({
      file, desc, peak_context: peak, fill_pct: +(peak / WINDOW * 100).toFixed(1),
      measured: true, billed_total: billed, turns, last_turn: last })),
    five_hour: { billed_last_5h: windowTokens, estimate: true,
      last_rejection: newest && { resets_at: newest.resetsAt, type: newest.rateLimitType,
        resets_at_iso: newest.resetsAt ? new Date(newest.resetsAt * 1000).toISOString() : null } },
  }, null, 2));
} else {
  console.log("  agent                                 peak ctx   fill    left      billed  turns");
  for (const r of rows) {
    const pct = r.peak / WINDOW * 100;
    console.log("  " + (r.desc || r.file).padEnd(36).slice(0, 36)
      + ((r.peak / 1000).toFixed(0) + "k").padStart(9) + (pct.toFixed(0) + "%").padStart(7)
      + ((100 - pct).toFixed(0) + "%").padStart(7) + ((r.billed / 1e6).toFixed(1) + "M").padStart(12)
      + String(r.turns).padStart(7));
  }
  console.log("\n  fill = the largest single turn's input+cache, against a " + (WINDOW / 1e6) + "M window — MEASURED");
  console.log("  billed in the last 5h (all agents): " + (windowTokens / 1e6).toFixed(1) + "M — an ESTIMATE of what `five_hour` counts");
  if (newest) console.log("  last rejection: " + newest.rateLimitType + " · resets "
    + new Date(newest.resetsAt * 1000).toISOString() + " — EXACT, from the harness's own quotaLimits");
  else console.log("  no rejection recorded in these transcripts — the exact ceiling is unknown, and says so");
}

// ── the drill ─────────────────────────────────────────────────────────────────────────────────
// Both defects this pins were SILENT: one printed `NaN%` at exit 0, the other reported on an empty
// set at exit 0. Nothing in the output said anything was wrong, so only a case can hold them down.
// Restore either old behaviour and the matching case goes red — that is the whole point of it.
function selftest() {
  let pass = 0, fail = 0;
  const ok = (cond, what) => { if (cond) { pass++; console.log("  PASS  " + what); } else { fail++; console.log("  FAIL  " + what); } };

  // exactly the parse a real run does, so a case cannot drift from the code path it claims to pin
  const parse = (argv) => ({
    window: numberOf(argv, "--window", 1_000_000),
    tasks: valueOf(argv, "--tasks", ""),
    session: valueOf(argv, "--session", ""),
  });
  const refusal = (argv) => { try { parse(argv); return null; } catch (e) { return e instanceof UsageError ? e.message : null; } };

  console.log("a value-taking flag given no value is a usage error, not a silent number");
  ok((refusal(["--window"]) || "").includes("--window"), "--window as the last argument refuses, naming the flag");
  ok((refusal(["--window", "--json"]) || "").includes("--window"), "--window followed by another flag refuses, naming the flag");
  ok((refusal(["--window", "banana"]) || "").includes("--window"), "--window with a non-number refuses, naming the flag");
  ok((refusal(["--window", "0"]) || "").includes("--window"), "--window 0 refuses — a zero window divides every fill by zero");
  ok((refusal(["--tasks"]) || "").includes("--tasks"), "--tasks as the last argument refuses — same shape, same answer");
  ok((refusal(["--session"]) || "").includes("--session"), "--session as the last argument refuses — same shape, same answer");
  ok(parse(["--window", "500000"]).window === 500_000, "a well-formed --window still parses");
  ok(parse([]).window === 1_000_000, "an absent --window still defaults to a 1M window");
  ok(parse(["--tasks", "/a/b"]).tasks === "/a/b", "a well-formed --tasks still parses");

  // end to end, because the exit code and the absence of `NaN` on the real surface are the contract
  const SELF = fileURLToPath(import.meta.url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agent-budget-selftest-"));
  const run = (...args) => spawnSync(process.execPath, [SELF, ...args],
    { encoding: "utf8", env: { ...process.env, CLAUDE_TASKS_DIR: "" } });   // hermetic: no ambient tasks dir
  try {
    const turn = { timestamp: "2026-09-17T10:00:00.000Z", description: "fixture agent",
      usage: { input_tokens: 1000, cache_read_input_tokens: 200_000, output_tokens: 500 } };
    const plain = path.join(tmp, "plain.jsonl");
    fs.writeFileSync(plain, JSON.stringify(turn) + "\n");

    console.log("\nend to end: the malformed flag never reaches the table");
    const bad = run("--session", plain, "--window");
    ok(bad.status !== 0, "a valueless --window exits non-zero (got " + bad.status + ")");
    ok(/--window/.test(bad.stderr), "…and names the flag on stderr");
    ok(!/NaN/.test(bad.stdout + bad.stderr), "…and prints NaN nowhere");

    console.log("\nend to end: a well-formed run is untouched");
    const good = run("--session", plain);
    ok(good.status === 0, "a well-formed run still exits 0 (got " + good.status + ")");
    ok(/20%/.test(good.stdout), "…and still measures the fill: 201k of a 1M window");
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }

  console.log("\nagent-budget-selftest: " + pass + "/" + (pass + fail) + " PASS" + (fail ? " · " + fail + " FAIL" : ""));
  process.exit(fail ? 1 : 0);
}
