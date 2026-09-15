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
import fs from "node:fs";
import path from "node:path";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const WINDOW = Number(arg("--window", 1_000_000));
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

const tasksDir = arg("--tasks", process.env.CLAUDE_TASKS_DIR || "");
const rows = [];
if (tasksDir && fs.existsSync(tasksDir))
  for (const f of fs.readdirSync(tasksDir).filter((x) => x.endsWith(".output"))) {
    const r = scan(path.join(tasksDir, f)); if (r) rows.push(r);
  }
const sessionFile = arg("--session", "");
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
