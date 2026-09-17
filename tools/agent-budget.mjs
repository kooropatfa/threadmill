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
//   usage: see USAGE below — one string, so the help and the code cannot drift apart.
//          `--selftest` runs a PASS/FAIL drill over every path this file used to answer silently.
import fs from "node:fs";
import os from "node:os";                          // --selftest only: a throwaway fixture dir
import path from "node:path";
import { spawnSync } from "node:child_process";    // --selftest only: runs THIS file end to end
import { fileURLToPath } from "node:url";          // --selftest only: locates THIS file

const USAGE = "usage: node tools/agent-budget.mjs [--tasks <dir>] [--session <file>] "
  + "[--window <tokens>] [--json] [--selftest]";

// ── arguments ─────────────────────────────────────────────────────────────────────────────────
// Decision 1404: an unknown renders as UNKNOWN, never as arithmetic that looks like an answer. For
// a CLI that means argv itself is the choke point, not three named flags — anything this tool does
// not understand is a usage error, exit 2, naming the token. It ignored them before, and an ignored
// argument is the same silence as the `NaN%` this lane exists to remove: `--window` as the final
// token printed `NaN%` in every column at exit 0, and `--window=500000`, `--windo 500000` and a bare
// path were all discarded just as quietly, reporting a fill against a 1M window nobody asked for.
class UsageError extends Error {}

// Every token argv may carry: flag → [field, kind]. The single place a flag is named.
// Null-prototype, because this object is a LOOKUP over untrusted input: on a plain literal,
// `FLAGS["__proto__"]`, `["constructor"]` and `["toString"]` are all truthy inherited members, so
// those argv tokens sailed past the unknown-token refusal and died destructuring a function — a raw
// stack at exit 1, which is the exact failure this lane exists to remove.
const FLAGS = Object.assign(Object.create(null), {
  "--tasks":    ["tasks",    "string"],
  "--session":  ["session",  "string"],
  "--window":   ["window",   "number"],
  "--json":     ["json",     "boolean"],
  "--selftest": ["selftest", "boolean"],
});

// a positive token count, the only shape `--window` accepts — asked as a question here, answered as
// a refusal in readArgs, so the `=` hint below cannot recommend a command that is itself refused
const isPositiveCount = (raw) => { const n = Number(raw); return Number.isFinite(n) && n > 0; };

const unknownToken = (tok) => {
  const eq = tok.indexOf("=");
  const head = eq > 0 ? tok.slice(0, eq) : "";
  const flag = FLAGS[head];                          // `--window=500000`, the likelier typo of the two
  if (flag) {
    const val = tok.slice(eq + 1);
    if (flag[1] === "boolean")                       // `--json=true`: there is no value to move, at all
      return head + " takes no value — pass it on its own, not as " + JSON.stringify(tok);
    if (flag[1] === "number" && !isPositiveCount(val))
      return head + " takes a positive number of tokens, got " + JSON.stringify(val);
    return head + " takes its value as the next argument, not with `=`: " + head + " " + val;
  }
  return (tok.startsWith("-") ? "unknown flag " : "unexpected argument ") + JSON.stringify(tok);
};

// ONE reader, used by the real run AND by the drill, so a case cannot pin a parse the run does not do.
const readArgs = (argv, env = {}) => {
  const out = { tasks: env.CLAUDE_TASKS_DIR || "", session: "", window: 1_000_000, json: false,
                selftest: false, supplied: new Set() };
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (!FLAGS[tok]) throw new UsageError(unknownToken(tok));
    const [key, kind] = FLAGS[tok];
    out.supplied.add(tok);
    if (kind === "boolean") { out[key] = true; continue; }
    const raw = argv[++i];
    // a missing token, or the next flag: either way this flag was handed no value of its own
    if (raw === undefined || raw.startsWith("--")) throw new UsageError(tok + " takes a value and was given none");
    if (kind !== "number") { out[key] = raw; continue; }
    // a zero or negative window divides every fill by zero or flips its sign — refuse, don't render
    if (!isPositiveCount(raw))
      throw new UsageError(tok + " takes a positive number of tokens, got " + JSON.stringify(raw));
    out[key] = Number(raw);
  }
  return out;
};

// ONE reader for a rejection's `resetsAt`, because the guard lived on the JSON surface and not on
// the text one: a rejection that carried no `resetsAt` did not print `Invalid Date`, it threw a
// RangeError out of `.toISOString()` and dumped a stack where the row belonged. Anything the harness
// did not hand us as a usable epoch is UNKNOWN (decision 1404) — never a date, never a crash.
// The EPOCH is the choke point, not the string. The guard first lived only on the JSON surface, then
// only on the rendered ISO — so JSON still emitted the raw field and answered `resets_at: 0` beside
// `resets_at_iso: null`, contradicting itself for the consumer likelier to read the number. One
// validator, three readers. Only a real epoch counts: a number or a numeric string, because coercion
// is the trap — `0`, `false`, `[]` and `" "` all become 0, which rendered as 1970-01-01 labelled
// EXACT: a date the harness never gave us, which is what decision 1404 forbids.
// The bound is a PLAUSIBLE reset, not merely one Date can hold. `8.64e12` was Date's full range in
// seconds, which happily admits a millisecond epoch: `resetsAt: 1800000000000` rendered
// `+059009-09-24T08:00:00.000Z — EXACT`. A date from the year 59009, labelled as one we are certain
// of, is the exact thing this validator was written to refuse.
const MAX_EPOCH = 4_102_444_800;   // 2100-01-01, far past any rate-limit reset and far below ms
const resetsAtEpoch = (q) => {
  const raw = q?.resetsAt;
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0 || n > MAX_EPOCH) return null;   // 0, negative, "", "nope", not seconds
  return n;
};
const resetsAtIso = (q) => { const n = resetsAtEpoch(q); return n === null ? null : new Date(n * 1000).toISOString(); };
// and one notion of "this rejection has no type", so the two surfaces cannot disagree about that either
const rateLimitTypeOf = (q) => (typeof q?.rateLimitType === "string" && q.rateLimitType.trim() ? q.rateLimitType : null);

// A path the OPERATOR typed must name something. Reporting an empty table for a mistyped path is the
// same silence as reporting `NaN%` for a mistyped window: the tool answers a question it never got
// to ask. The env/default `--tasks` stays soft — nobody typed it, and its absence is not a mistake.
const WANTS = [["--tasks", "tasks", "directory", (st) => st.isDirectory()],
               ["--session", "session", "file", (st) => st.isFile()]];

const checkPaths = (args, statOf) => {
  for (const [flag, key, what, isWanted] of WANTS) {
    if (!args.supplied.has(flag)) continue;
    const st = statOf(args[key]);
    if (!st) throw new UsageError(flag + " names no " + what + ": " + args[key]);
    // existing is not enough: the flags are easy to swap, and each mistake failed its own way —
    // `--tasks <a file>` threw ENOTDIR out of readdirSync, `--session <a dir>` had its EISDIR
    // swallowed and printed the empty table this whole lane exists to stop printing
    if (!isWanted(st)) throw new UsageError(flag + " wants a " + what + ", and this is not one: " + args[key]);
  }
  return args;
};

const statOrNull = (f) => { try { return fs.statSync(f); } catch { return null; } };

let ARGS;
try { ARGS = checkPaths(readArgs(process.argv.slice(2), process.env), statOrNull); }
catch (e) {
  if (!(e instanceof UsageError)) throw e;
  console.error("agent-budget: " + e.message);
  console.error("  " + USAGE);
  process.exit(2);
}

if (ARGS.selftest) selftest();   // exits; never falls through to a real run
const { window: WINDOW, tasks: tasksDir, session: sessionFile, json: JSON_OUT } = ARGS;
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
  // A transcript with no usage turn but a rejection on it is still a transcript that was READ, and
  // its rejection is the exact rate-limit signal this tool exists to surface — a session rejected on
  // its first request has precisely that shape. Dropping it lost the signal AND made the "nothing
  // was scanned" line below assert something untrue about a file we had just parsed.
  if (!turns && !quotas.length) return null;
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
const measured = rows.filter((r) => r.turns);   // only a transcript with usage turns has a fill to show

// the rolling five-hour window is what `five_hour` counts — across every agent, not just one
const now = Date.now();
// `null`, not 0, when NOTHING was scanned. Decision 1404 exactly: an estimated zero is UNKNOWN, never
// a number. Zero rows means no transcript was read, and "0.0M billed in the last 5h" is an answer —
// a reassuring one — to a question this run never got to ask. A zero computed FROM rows is a real
// measurement (turns were read, none of them recent) and stays a number.
const windowTokens = rows.length === 0 ? null
  : rows.reduce((sum, r) => sum + r.stamped.filter(([t]) => now - t < FIVE_H).reduce((a, [, b]) => a + b, 0), 0);
const rejections = rows.flatMap((r) => r.quotas).filter((q) => q.status === "rejected");
// "last rejection" means the one the harness wrote LAST, by its own timestamp — not the one whose
// reset happens to sit furthest in the future. Ordering by `resetsAt` sent a rejection that carries
// no `resetsAt` to the back (it compared as 0), so a stale one outranked it and the operator was
// shown a reset instant already in the past, labelled EXACT, for a rejection that was not the last;
// and a non-numeric `resetsAt` made the comparator return NaN outright, leaving the order
// unspecified. `scan` already records each rejection's own `at`, so read that instead.
const writtenAt = (q) => { const t = Date.parse(q.at ?? ""); return Number.isFinite(t) ? t : 0; };
const newest = rejections.reduce((best, q) => (best === null || writtenAt(q) >= writtenAt(best) ? q : best), null);

if (JSON_OUT) {
  console.log(JSON.stringify({
    window_tokens: WINDOW,
    agents: measured.map(({ file, desc, peak, billed, turns, last }) => ({
      file, desc, peak_context: peak, fill_pct: +(peak / WINDOW * 100).toFixed(1),
      measured: true, billed_total: billed, turns, last_turn: last })),
    five_hour: { billed_last_5h: windowTokens, estimate: true, scanned_agents: rows.length,
      last_rejection: newest && { resets_at: resetsAtEpoch(newest), type: rateLimitTypeOf(newest),
        resets_at_iso: resetsAtIso(newest) } },
  }, null, 2));
} else {
  console.log("  agent                                 peak ctx   fill    left      billed  turns");
  for (const r of measured) {
    const pct = r.peak / WINDOW * 100;
    console.log("  " + (r.desc || r.file).padEnd(36).slice(0, 36)
      + ((r.peak / 1000).toFixed(0) + "k").padStart(9) + (pct.toFixed(0) + "%").padStart(7)
      + ((100 - pct).toFixed(0) + "%").padStart(7) + ((r.billed / 1e6).toFixed(1) + "M").padStart(12)
      + String(r.turns).padStart(7));
  }
  console.log("\n  fill = the largest single turn's input+cache, against a " + (WINDOW / 1e6) + "M window — MEASURED");
  console.log("  billed in the last 5h (all agents): " + (windowTokens === null
    ? "UNKNOWN — no transcript was scanned, so there is no estimate to give"
    : (windowTokens / 1e6).toFixed(1) + "M — an ESTIMATE of what `five_hour` counts"));
  if (newest) {
    const iso = resetsAtIso(newest);
    console.log("  last rejection: " + (rateLimitTypeOf(newest) || "UNKNOWN type") + " · resets "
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

  // the very reader the real run uses — not a copy of it, so a case cannot pin a parse that is not
  // the code path. `env` defaults to {} so the drill never inherits an ambient CLAUDE_TASKS_DIR.
  const parse = (argv, env) => readArgs(argv, env);
  // A non-UsageError is rethrown, never flattened into "". `ok` names it as a FAIL; swallowing it
  // would let an unrelated crash read as "accepted" — a silent green, in the drill whose entire
  // subject is that silence should be impossible.
  const refusal = (argv) => { try { parse(argv); return ""; } catch (e) { if (!(e instanceof UsageError)) throw e; return e.message; } };

  console.log("a value-taking flag given no value is a usage error, not a silent number");
  ok(refusal(["--window"]).includes("--window"), "--window as the last argument refuses, naming the flag");
  ok(refusal(["--window", "--json"]).includes("--window"), "--window followed by another flag refuses, naming the flag");
  ok(refusal(["--window", "banana"]).includes("--window"), "--window with a non-number refuses, naming the flag");
  ok(refusal(["--window", "0"]).includes("--window"), "--window 0 refuses — a zero window divides every fill by zero");
  ok(refusal(["--tasks"]).includes("--tasks"), "--tasks as the last argument refuses — same shape, same answer");
  ok(refusal(["--session"]).includes("--session"), "--session as the last argument refuses — same shape, same answer");
  ok(parse(["--window", "500000"]).window === 500_000, "a well-formed --window still parses");
  ok(parse([]).window === 1_000_000, "an absent --window still defaults to a 1M window");
  ok(parse(["--tasks", "/a/b"]).tasks === "/a/b", "a well-formed --tasks still parses");
  ok(refusal(["--windo", "500000"]).includes("--windo"), "an unknown flag refuses, naming the token it did not understand");
  ok(refusal(["--window=500000"]).includes("--window 500000"), "the `=` form refuses and shows the space form, instead of being discarded");
  ok(refusal(["--json=true"]).includes("takes no value"), "the `=` form on a boolean says there is no value to move, not \"pass --json true\"");
  ok(!refusal(["--json=true"]).includes("--json true"), "…because --json true is itself refused, and advice that fails is not advice");
  ok(refusal(["--window=abc"]).includes("positive number"), "the `=` form with a bad value names the real problem, not the syntax");
  ok(!refusal(["--window=abc"]).includes("--window abc"), "…and does not recommend a command the tool would refuse anyway");
  ok(refusal(["mysession.jsonl"]).includes("mysession.jsonl"), "a bare positional refuses — a forgotten --session is not an empty report");
  for (const tok of ["__proto__", "constructor", "toString", "valueOf", "hasOwnProperty"])
    ok(() => refusal([tok]).includes(tok), "the token " + tok + " refuses like any other unknown — the flag table is a lookup, not a prototype chain");
  ok(parse(["--json"]).json === true && parse([]).json === false, "--json is still read, now through the one reader");
  ok(parse(["--selftest"]).selftest === true, "--selftest is still read, now through the one reader");
  ok(parse([], { CLAUDE_TASKS_DIR: "/from/env" }).tasks === "/from/env", "CLAUDE_TASKS_DIR still supplies the default");
  ok(!parse([], { CLAUDE_TASKS_DIR: "/from/env" }).supplied.has("--tasks"), "…and an env default is not \"the operator supplied it\"");

  console.log("\na path the operator typed must name something");
  const paths = (argv, env, statOf) => { try { checkPaths(readArgs(argv, env), statOf); return ""; } catch (e) { if (!(e instanceof UsageError)) throw e; return e.message; } };
  const missing = () => null;
  const isDir = () => ({ isDirectory: () => true, isFile: () => false });
  const isFile = () => ({ isDirectory: () => false, isFile: () => true });
  ok(() => paths(["--session", "/nope.jsonl"], {}, missing).includes("/nope.jsonl"), "a --session naming no file refuses, quoting the path");
  ok(() => paths(["--tasks", "/nope"], {}, missing).includes("/nope"), "a --tasks naming no directory refuses, quoting the path");
  ok(() => paths(["--session", "/real.jsonl"], {}, isFile) === "", "a --session that names a file is accepted");
  ok(() => paths(["--tasks", "/real"], {}, isDir) === "", "a --tasks that names a directory is accepted");
  ok(() => paths(["--tasks", "/a.jsonl"], {}, isFile).includes("wants a directory"), "a --tasks handed a FILE refuses — existing is not the same as being the right kind");
  ok(() => paths(["--session", "/a/dir"], {}, isDir).includes("wants a file"), "a --session handed a DIRECTORY refuses, instead of printing an empty table");
  ok(() => paths([], { CLAUDE_TASKS_DIR: "/gone" }, missing) === "", "an env-supplied --tasks that resolves to nothing stays soft — nobody typed it");

  // End to end, because an exit code and the absence of `NaN` on the real surface are the contract,
  // and neither is observable from in here.
  const SELF = fileURLToPath(import.meta.url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agent-budget-selftest-"));
  const ENV = { ...process.env, CLAUDE_TASKS_DIR: "" };          // hermetic: no ambient tasks dir
  const run = (...args) => spawnSync(process.execPath, [SELF, ...args], { encoding: "utf8", env: ENV });
  const turn = { timestamp: "2026-09-17T10:00:00.000Z", description: "fixture agent",
    usage: { input_tokens: 1000, cache_read_input_tokens: 200_000, output_tokens: 500 } };
  const rej = (ts, q) => JSON.stringify({ timestamp: ts, quotaLimits: { status: "rejected", ...q } });
  const fixture = (name, ...rejections) => {   // one measurable turn, then the rejections given
    const f = path.join(tmp, name);
    fs.writeFileSync(f, [JSON.stringify(turn), ...rejections].join("\n") + "\n");
    return f;
  };
  try {
    // Five transcripts, and the contrast between them IS the drill: a usable epoch, none at all, one
    // that merely coerces to one, and two that differ only in which rejection was written last.
    const withReset = fixture("with-reset.jsonl", rej("2026-09-17T10:05:00.000Z", { rateLimitType: "five_hour", resetsAt: 1_800_000_000 }));
    const noReset   = fixture("no-reset.jsonl",   rej("2026-09-17T10:05:00.000Z", { rateLimitType: "five_hour" }));
    const zeroReset = fixture("zero.jsonl",       rej("2026-09-17T10:01:00.000Z", { rateLimitType: "five_hour", resetsAt: 0 }));
    const staleWins = fixture("stale-wins.jsonl", rej("2026-09-17T10:01:00.000Z", { rateLimitType: "five_hour", resetsAt: 1_789_000_000 }),
                                                  rej("2026-09-17T10:09:00.000Z", { rateLimitType: "weekly" }));
    const nanSort   = fixture("nan-sort.jsonl",   rej("2026-09-17T10:01:00.000Z", { rateLimitType: "weekly", resetsAt: "nope" }),
                                                  rej("2026-09-17T10:09:00.000Z", { rateLimitType: "five_hour", resetsAt: 1_800_000_000 }));

    console.log("\nend to end: the malformed flag never reaches the table");
    const bad = run("--session", withReset, "--window");   // a transcript that WOULD have printed a table
    ok(bad.status !== 0, "a valueless --window exits non-zero (got " + bad.status + ")");
    ok(/--window/.test(bad.stderr), "…and names the flag on stderr");
    ok(!/NaN/.test(bad.stdout + bad.stderr), "…and prints NaN nowhere");
    ok(bad.stdout === "", "…and prints no table at all — it refused before it read anything");

    console.log("\nnothing scanned is UNKNOWN, not a reassuring zero (decision 1404)");
    const onlyRejection = path.join(tmp, "only-rejection.jsonl");
    fs.writeFileSync(onlyRejection, rej("2026-09-17T10:05:00.000Z", { rateLimitType: "five_hour", resetsAt: 1_800_000_000 }) + "\n");
    const or_ = run("--session", onlyRejection);
    ok(/resets 2027-01-15T08:00:00.000Z — EXACT/.test(or_.stdout),
      "a transcript carrying ONLY a rejection still surfaces it — the rate-limit signal is half this tool's job");
    ok(!/no transcript was scanned/.test(or_.stdout), "…and the five-hour line stops claiming nothing was scanned when something was");
    ok(!/no rejection recorded/.test(or_.stdout), "…and stops claiming no rejection is recorded while printing one");

    const empty = run();                       // no --tasks, no --session: nothing to read at all
    ok(empty.status === 0, "a run with nothing to scan is not an error (got " + empty.status + ")");
    ok(/UNKNOWN/.test(empty.stdout) && !/0\.0M/.test(empty.stdout), "…but its five-hour total is UNKNOWN, never 0.0M");
    ok(JSON.parse(run("--json").stdout || "null")?.five_hour?.billed_last_5h === null, "…and JSON says null, not 0");

    console.log("\nend to end: a well-formed run is untouched");
    const exact = run("--session", withReset);
    ok(exact.status === 0, "a well-formed run still exits 0 (got " + exact.status + ")");
    ok(/20%/.test(exact.stdout), "…and still measures the fill: 201k of a 1M window");
    ok(/resets 2027-01-15T08:00:00.000Z — EXACT/.test(exact.stdout), "…and a rejection that DOES carry resetsAt still prints it, still EXACT");

    console.log("\na rejection with no usable resetsAt renders as UNKNOWN, on BOTH surfaces");
    ok(() => resetsAtIso({ resetsAt: 1_800_000_000 }) === "2027-01-15T08:00:00.000Z", "a real epoch still renders as its ISO instant");
    ok(() => resetsAtIso({ rateLimitType: "five_hour" }) === null, "a rejection with no resetsAt at all is null, not a date");
    ok(() => resetsAtIso({ resetsAt: null }) === null, "an explicitly null resetsAt is null");
    ok(() => resetsAtIso({ resetsAt: "" }) === null, "an empty-string resetsAt is null");
    ok(() => resetsAtIso({ resetsAt: "nope" }) === null, "an unparseable resetsAt is null, not `Invalid Date`");
    ok(() => resetsAtIso({ resetsAt: 1e18 }) === null, "an epoch outside Date's range is null, not a RangeError");
    ok(() => resetsAtIso({ resetsAt: 1_800_000_000_000 }) === null, "a MILLISECOND epoch is null — year 59009 is not an instant, however EXACT it is labelled");
    ok(() => resetsAtIso({ resetsAt: 4_102_444_801 }) === null, "an epoch past 2100 is null — the bound is a plausible reset, not Date's full range");
    ok(() => resetsAtIso({ resetsAt: 4_102_444_800 }) !== null, "…and an epoch just inside it still renders");
    ok(() => resetsAtIso({ resetsAt: 0 }) === null, "a zero resetsAt is null — 1970 is not an instant the harness gave us");
    ok(() => resetsAtIso({ resetsAt: -1 }) === null, "a negative resetsAt is null");
    ok(() => resetsAtIso({ resetsAt: false }) === null, "a false resetsAt is null, not 1970");
    ok(() => resetsAtIso({ resetsAt: [] }) === null, "an array resetsAt is null, not 1970");
    ok(() => resetsAtIso({ resetsAt: " " }) === null, "a blank-string resetsAt is null, not 1970");
    ok(() => resetsAtIso({ resetsAt: "1800000000" }) === "2027-01-15T08:00:00.000Z", "a numeric STRING epoch still renders");
    ok(() => resetsAtIso(null) === null, "no rejection at all is null");
    ok(() => resetsAtEpoch({ resetsAt: 1_800_000_000 }) === 1_800_000_000, "the epoch reader returns the epoch a real rejection carries");
    ok(() => resetsAtEpoch({ resetsAt: 0 }) === null, "…and null for the same values the ISO reader rejects, by construction");
    ok(() => rateLimitTypeOf({ rateLimitType: "weekly" }) === "weekly", "a rejection's type is read once, for both surfaces");
    ok(() => rateLimitTypeOf({}) === null && rateLimitTypeOf({ rateLimitType: "  " }) === null, "…and an absent or blank type is null on both, not the word undefined");

    const txt = run("--session", noReset);
    ok(txt.status === 0, "the text surface survives a resetsAt-less rejection (got " + txt.status + ")");
    ok(/resets UNKNOWN/.test(txt.stdout), "…and says the reset is UNKNOWN");
    ok(!/Invalid Date|RangeError/.test(txt.stdout + txt.stderr), "…and prints neither `Invalid Date` nor a RangeError");
    const tail = txt.stdout.split("last rejection:")[1];   // undefined if the row never printed at all
    ok(tail !== undefined && !/EXACT/.test(tail), "…and prints the row, without calling the unknown instant EXACT");

    const js = run("--session", noReset, "--json");
    ok(js.status === 0, "the JSON surface survives it too (got " + js.status + ")");
    const lastRej = JSON.parse(js.stdout || "null")?.five_hour?.last_rejection;
    ok(lastRej?.resets_at_iso === null, "…and answers resets_at_iso: null — the guard every reader now shares");
    ok(lastRej && lastRej.resets_at === null, "…and resets_at: null beside it, rather than a raw field contradicting its own sibling");

    const z = run("--session", zeroReset);
    ok(/resets UNKNOWN/.test(z.stdout), "a zero resetsAt reports UNKNOWN end to end, never 1970 labelled EXACT");
    const zj = JSON.parse(run("--session", zeroReset, "--json").stdout || "null")?.five_hour?.last_rejection;
    ok(zj && zj.resets_at === null && zj.resets_at_iso === null, "…and JSON agrees with itself about it: both fields null, not 0 beside null");

    console.log("\nthe rejection reported is the LAST one written, not the furthest-future reset");
    const sw = run("--session", staleWins);
    ok(/last rejection: weekly/.test(sw.stdout), "a later rejection carrying no resetsAt still outranks an earlier one that has one");
    ok(/resets UNKNOWN/.test(sw.stdout), "…so the operator sees UNKNOWN, not the older rejection's already-past instant");

    const ns = run("--session", nanSort);
    ok(/last rejection: five_hour · resets 2027-01-15T08:00:00.000Z/.test(ns.stdout),
      "an unparseable resetsAt on some other rejection cannot scramble the pick");
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }

  console.log("\nagent-budget-selftest: " + pass + "/" + (pass + fail) + " PASS" + (fail ? " · " + fail + " FAIL" : ""));
  process.exit(fail ? 1 : 0);
}
