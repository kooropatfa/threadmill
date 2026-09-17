// Orchestrator watcher (written for run clear-the-shelf): emits ONE stdout line per transition
// only — status change, attention raised, beat going stale (>10 min, once per crossing), a new
// thread addressed to threadmill/broadcast, a new human-escalation. Silence = nothing changed.
//
//   usage: node tools/fleet-watch.mjs        # first tick seeds state and is silent by design;
//                                            # ticks every 60s and runs until you stop it
//
// "Silent by design" is true of EVERY transition class, not only STATUS. A tick collects its lines
// and flushes them in ONE gated place, so starting the watcher mid-run seeds state instead of
// replaying it: an attention flag raised an hour ago and a member that was already past both clocks
// are not transitions, and printing them as if they had just happened is how a watcher trains its
// reader to skim. The single exception is WATCHER-ERROR — not a transition but a report that this
// tick could not read the record at all, so it fires whenever it happens.
//
// NOT PORTABLE: REPO, BEATS and SAFE below are this machine's absolute paths. They are DEFAULTS, each
// overridable by the matching FLEET_WATCH_* environment variable — which is what lets the watcher be
// pointed at a FIXTURE fleet and actually proven, instead of only read. Read-only — it never writes
// to the record.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

// R4 (peasant-comms): a member is never called stale on the beat alone — the branch commit clock is
// the second input. A stale beat over a fresh commit is an under-beating member, not a corpse.
const REPO = process.env.FLEET_WATCH_REPO || "/Users/m/projects/threadmill";
const commitAge = (branch) => {
  try {
    const t = execFileSync("git", ["-C", REPO, "log", "-1", "--format=%ct", branch], { encoding: "utf8" }).trim();
    return t ? Date.now() - Number(t) * 1000 : Infinity;
  } catch { return Infinity; }
};

const BEATS = process.env.FLEET_WATCH_BEATS || "/tmp/claude/safe/threadmill";
const SAFE = process.env.FLEET_WATCH_SAFE || "/Users/m/projects/threadmill-worktrees/_safe/.safe";
const STALE_MS = 10 * 60 * 1000;
const state = new Map();           // id -> {status, attention, stale}
const seenThreads = new Set();
const seenEsc = new Set();
let first = true;

const lastBeat = (id) => {
  try {
    const lines = fs.readFileSync(path.join(BEATS, `${id}.jsonl`), "utf8").trim().split("\n");
    return JSON.parse(lines[lines.length - 1]);
  } catch { return null; }
};
const emit = (s) => process.stdout.write(`${new Date().toISOString().slice(11, 19)}Z ${s}\n`);

function tick() {
  const out = [];                  // this tick's transitions; flushed in ONE gated place below
  let agents = [];
  try {
    agents = fs.readdirSync(path.join(SAFE, "agents")).filter((f) => f.endsWith(".json"))
      .map((f) => JSON.parse(fs.readFileSync(path.join(SAFE, "agents", f), "utf8")));
  } catch (e) { emit(`WATCHER-ERROR reading agents: ${e.message}`); return; }
  let launched = {};
  try { launched = JSON.parse(fs.readFileSync(path.join(SAFE, "run.json"), "utf8")).waves.launched || {}; } catch {}
  for (const a of agents) {
    if (a.status === "idle") continue;                     // not dispatched yet
    const prev = state.get(a.id) || {};
    const b = lastBeat(a.id);
    // Baseline = the later of the last beat and the dispatch stamp: a member that has not beaten
    // YET is not stale until T_liveness has passed since it was launched.
    const since = Math.max(b ? Date.parse(b.ts) : 0, launched[a.id] ? Date.parse(launched[a.id]) : 0);
    const age = since ? Date.now() - since : Infinity;
    const cAge = a.branch ? commitAge(a.branch) : Infinity;
    const stale = a.status !== "done" && age > STALE_MS && cAge > STALE_MS;   // BOTH clocks (R4)
    const att = b && b.attention ? String(b.attention) : null;
    if (prev.status !== a.status) out.push(`STATUS ${a.id}: ${prev.status || "?"} -> ${a.status}`);
    if (att && att !== prev.attention) out.push(`ATTENTION ${a.id}: ${att} (step: ${b.step || "-"})`);
    if (stale && !prev.stale) out.push(`STALE ${a.id}: both clocks stale — ${b ? "last beat " + Math.round((Date.now() - Date.parse(b.ts)) / 60000) + " min ago" : "no beat since dispatch " + Math.round(age / 60000) + " min ago"} (status ${a.status}, last commit ${cAge === Infinity ? "never" : Math.round(cAge / 60000) + " min ago"})`);
    if (!stale && prev.stale) out.push(`FRESH ${a.id}: beating again`);
    state.set(a.id, { status: a.status, attention: att, stale });
  }
  for (const [dir, seen, tag] of [["threads", seenThreads, "THREAD"], ["human-escalations", seenEsc, "ESCALATION"]]) {
    let files = [];
    try { files = fs.readdirSync(path.join(SAFE, dir)); } catch { continue; }
    for (const f of files) {
      if (seen.has(f)) continue;
      seen.add(f);
      if (tag === "ESCALATION") { out.push(`ESCALATION new: ${f}`); continue; }
      let head = "";
      try { head = fs.readFileSync(path.join(SAFE, dir, f), "utf8").slice(0, 600); } catch {}
      if (/addressed_to:\s*(threadmill|broadcast|user)/.test(head) || /-asks-(threadmill|user)-/.test(f))
        out.push(`THREAD for orchestrator: ${f}`);
    }
  }
  if (!first) for (const line of out) emit(line);       // the one gate: tick 1 seeds, and is silent
  first = false;
}
tick();
setInterval(tick, 60 * 1000);
