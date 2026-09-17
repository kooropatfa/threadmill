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

// ONE reader for a rejection's `resetsAt`, because the guard lived on the JSON surface and not on
// the text one: a rejection that carried no `resetsAt` did not print `Invalid Date`, it threw a
// RangeError out of `.toISOString()` and dumped a stack where the row belonged. Anything the harness
// did not hand us as a usable epoch is UNKNOWN (decision 1404) — never a date, never a crash.
const resetsAtIso = (q) => {
  const raw = q ? q.resetsAt : undefined;
  // Only a real epoch counts: a number, or a string that is one. Coercion is the trap — `0`, `false`,
  // `[]` and `" "` all become 0, which rendered as 1970-01-01T00:00:00.000Z labelled EXACT: a date
  // the harness never gave us, which is precisely what decision 1404 forbids.
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;                    // 0, negative, "", "nope"
  if (Math.abs(n) > 8.64e12) return null;                            // outside what Date can hold
  return new Date(n * 1000).toISOString();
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
// "last rejection" means the one the harness wrote LAST, by its own timestamp — not the one whose
// reset happens to sit furthest in the future. Ordering by `resetsAt` sent a rejection that carries
// no `resetsAt` to the back (it compared as 0), so a stale one outranked it and the operator was
// shown a reset instant already in the past, labelled EXACT, for a rejection that was not the last;
// and a non-numeric `resetsAt` made the comparator return NaN outright, leaving the order
// unspecified. `scan` already records each rejection's own `at`, so read that instead.
const writtenAt = (q) => { const t = Date.parse(q && q.at ? q.at : ""); return Number.isFinite(t) ? t : 0; };
const newest = rejections.reduce((best, q) => (best === null || writtenAt(q) >= writtenAt(best) ? q : best), null);

if (JSON_OUT) {
  console.log(JSON.stringify({
    window_tokens: WINDOW,
    agents: rows.map(({ file, desc, peak, billed, turns, last }) => ({
      file, desc, peak_context: peak, fill_pct: +(peak / WINDOW * 100).toFixed(1),
      measured: true, billed_total: billed, turns, last_turn: last })),
    five_hour: { billed_last_5h: windowTokens, estimate: true,
      last_rejection: newest && { resets_at: newest.resetsAt ?? null, type: newest.rateLimitType ?? null,
        resets_at_iso: resetsAtIso(newest) } },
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
  if (newest) {
    const iso = resetsAtIso(newest);
    console.log("  last rejection: " + (newest.rateLimitType || "UNKNOWN type") + " · resets "
      + (iso ? iso + " — EXACT, from the harness's own quotaLimits"
             : "UNKNOWN — this rejection carried no usable resetsAt"));
  }
  else console.log("  no rejection recorded in these transcripts — the exact ceiling is unknown, and says so");
}

// ── the drill ─────────────────────────────────────────────────────────────────────────────────
// Every defect this pins was silent on the surface that had it: `NaN%` in every column at exit 0, a
// report over an empty set at exit 0, and a `resetsAt`-less rejection that crashed the text surface
// while the JSON one answered null. Nothing told the reader anything was wrong, so only a case can
// hold them down. Restore any of the old behaviours and the matching cases go red — that is the
// whole point of them.
function selftest() {
  let pass = 0, fail = 0;
  // a case may be passed as a thunk: a throw is a FAIL, named, never the end of the drill
  const ok = (cond, what) => {
    let good = false, why = "";
    try { good = typeof cond === "function" ? !!cond() : !!cond; }
    catch (e) { why = " — threw " + (e && e.name ? e.name : String(e)); }
    if (good) { pass++; console.log("  PASS  " + what); } else { fail++; console.log("  FAIL  " + what + why); }
  };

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
    console.log("\na rejection with no usable resetsAt renders as UNKNOWN, on BOTH surfaces");
    ok(() => resetsAtIso({ resetsAt: 1_800_000_000 }) === "2027-01-15T08:00:00.000Z", "a real epoch still renders as its ISO instant");
    ok(() => resetsAtIso({ rateLimitType: "five_hour" }) === null, "a rejection with no resetsAt at all is null, not a date");
    ok(() => resetsAtIso({ resetsAt: null }) === null, "an explicitly null resetsAt is null");
    ok(() => resetsAtIso({ resetsAt: "" }) === null, "an empty-string resetsAt is null");
    ok(() => resetsAtIso({ resetsAt: "nope" }) === null, "an unparseable resetsAt is null, not `Invalid Date`");
    ok(() => resetsAtIso({ resetsAt: 1e18 }) === null, "an epoch outside Date's range is null, not a RangeError");
    ok(() => resetsAtIso({ resetsAt: 0 }) === null, "a zero resetsAt is null — 1970 is not an instant the harness gave us");
    ok(() => resetsAtIso({ resetsAt: -1 }) === null, "a negative resetsAt is null");
    ok(() => resetsAtIso({ resetsAt: false }) === null, "a false resetsAt is null, not 1970");
    ok(() => resetsAtIso({ resetsAt: [] }) === null, "an array resetsAt is null, not 1970");
    ok(() => resetsAtIso({ resetsAt: " " }) === null, "a blank-string resetsAt is null, not 1970");
    ok(() => resetsAtIso({ resetsAt: "1800000000" }) === "2027-01-15T08:00:00.000Z", "a numeric STRING epoch still renders");
    ok(() => resetsAtIso(null) === null, "no rejection at all is null");

    const noReset = path.join(tmp, "no-reset.jsonl");
    fs.writeFileSync(noReset, JSON.stringify(turn) + "\n" + JSON.stringify({
      timestamp: "2026-09-17T10:05:00.000Z",
      quotaLimits: { status: "rejected", rateLimitType: "five_hour" } }) + "\n");
    const txt = run("--session", noReset);
    ok(txt.status === 0, "the text surface survives a resetsAt-less rejection (got " + txt.status + ")");
    ok(/resets UNKNOWN/.test(txt.stdout), "…and says the reset is UNKNOWN");
    ok(!/Invalid Date|RangeError/.test(txt.stdout + txt.stderr), "…and prints neither `Invalid Date` nor a RangeError");
    const tail = txt.stdout.split("last rejection:")[1];   // undefined if the row never printed at all
    ok(tail !== undefined && !/EXACT/.test(tail), "…and prints the row, without calling the unknown instant EXACT");

    const js = run("--session", noReset, "--json");
    ok(js.status === 0, "the JSON surface survives it too (got " + js.status + ")");
    ok(JSON.parse(js.stdout || "null")?.five_hour?.last_rejection?.resets_at_iso === null,
      "…and answers resets_at_iso: null — the guard both surfaces now share");

    console.log("\nthe rejection reported is the LAST one written, not the furthest-future reset");
    const rej = (ts, q) => JSON.stringify({ timestamp: ts, quotaLimits: { status: "rejected", ...q } });
    const staleWins = path.join(tmp, "stale-wins.jsonl");
    fs.writeFileSync(staleWins, [JSON.stringify(turn),
      rej("2026-09-17T10:01:00.000Z", { rateLimitType: "five_hour", resetsAt: 1_789_000_000 }),
      rej("2026-09-17T10:09:00.000Z", { rateLimitType: "weekly" })].join("\n") + "\n");
    const sw = run("--session", staleWins);
    ok(/last rejection: weekly/.test(sw.stdout), "a later rejection carrying no resetsAt still outranks an earlier one that has one");
    ok(/resets UNKNOWN/.test(sw.stdout), "…so the operator sees UNKNOWN, not the older rejection's already-past instant");

    const nanSort = path.join(tmp, "nan-sort.jsonl");
    fs.writeFileSync(nanSort, [JSON.stringify(turn),
      rej("2026-09-17T10:01:00.000Z", { rateLimitType: "weekly", resetsAt: "nope" }),
      rej("2026-09-17T10:09:00.000Z", { rateLimitType: "five_hour", resetsAt: 1_800_000_000 })].join("\n") + "\n");
    const ns = run("--session", nanSort);
    ok(/last rejection: five_hour · resets 2027-01-15T08:00:00.000Z/.test(ns.stdout),
      "an unparseable resetsAt on some other rejection cannot scramble the pick");

    const zero = path.join(tmp, "zero.jsonl");
    fs.writeFileSync(zero, [JSON.stringify(turn),
      rej("2026-09-17T10:01:00.000Z", { rateLimitType: "five_hour", resetsAt: 0 })].join("\n") + "\n");
    const z = run("--session", zero);
    ok(/resets UNKNOWN/.test(z.stdout), "end to end: a zero resetsAt reports UNKNOWN, never 1970 labelled EXACT");

    const withReset = path.join(tmp, "with-reset.jsonl");
    fs.writeFileSync(withReset, JSON.stringify(turn) + "\n" + JSON.stringify({
      timestamp: "2026-09-17T10:05:00.000Z",
      quotaLimits: { status: "rejected", rateLimitType: "five_hour", resetsAt: 1_800_000_000 } }) + "\n");
    const exact = run("--session", withReset);
    ok(/resets 2027-01-15T08:00:00.000Z — EXACT/.test(exact.stdout), "a rejection that DOES carry resetsAt still prints it, still EXACT");
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }

  console.log("\nagent-budget-selftest: " + pass + "/" + (pass + fail) + " PASS" + (fail ? " · " + fail + " FAIL" : ""));
  process.exit(fail ? 1 : 0);
}
