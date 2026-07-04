#!/usr/bin/env node
// bootstrap-agents.mjs — prefill .safe/agents/*.json from safe-ready milestone documents, so a
// peasant started against the roadmap has its scope/owns/depends_on/done_when from the moment it loads.
// Portable: macOS + Linux + Windows (pure Node). Optional convenience; the Traktor can also write the
// agent files directly via safe-write.mjs.
//
//   Usage:  node bootstrap-agents.mjs <milestones-dir>
//
// Reads each milestone document's YAML frontmatter (id, slug, depends_on, owns, done_when) and the
// first paragraph under "## Scope" (see the "For planners" shape in SKILL.md). Writes
// .safe/agents/<id>-<slug>.json with planning fields filled, runtime fields blank
// (status=idle, beacon seeded). Does NOT push — review, then commit via safe-write.mjs.

import fs from "node:fs";
import path from "node:path";

const die = (m) => { console.error("bootstrap-agents: " + m); process.exit(1); };
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

const msDir = process.argv[2];
if (!msDir || !fs.existsSync(msDir) || !fs.statSync(msDir).isDirectory()) die("usage: bootstrap-agents.mjs <milestones-dir>");

// Read-both, write-new: prefer .safe, then .ledger, then a legacy .agents-hub (one warning).
// A half-migrated repo (both .safe and .ledger present) → manual resolution, same discipline as
// the older .ledger/.agents-hub both-exist guard. Mirrors safe-write.mjs's resolveSafeDir.
function resolveSafeDir(rootAbs) {
  const hasSafe = fs.existsSync(path.join(rootAbs, ".safe"));
  const hasLedger = fs.existsSync(path.join(rootAbs, ".ledger"));
  const hasLegacy = fs.existsSync(path.join(rootAbs, ".agents-hub"));
  if (hasSafe && hasLedger) die("both .safe and .ledger exist (half-migrated) — resolve manually");
  if (hasSafe) return ".safe";
  if (hasLedger && hasLegacy) die("both .ledger and .agents-hub exist — resolve manually");
  if (hasLedger) return ".ledger";
  if (hasLegacy) {
    console.error("bootstrap-agents: legacy .agents-hub detected — run `node bin/safe-write.mjs --migrate-legacy`");
    return ".agents-hub";
  }
  return null;
}
// Env-overridable root, mirroring safe-write.mjs (SAFE_WORKTREE || LEDGER_WORKTREE || HUB_WORKTREE
// || cwd). This is the escape hatch the guard needs: on a repo where the current run's .safe/
// coexists with a committed/leftover .ledger/ in cwd, resolveSafeDir(cwd) would dead-end at the
// half-migrated die() with no recourse. Pointing the guard at an operator-provided worktree — and
// deriving the OUTPUT dir from that same absolute root — lets the operator target the intended run
// instead of a filesystem workaround. Behavior is unchanged when no env is set (falls back to cwd).
const safeWt =
  process.env.SAFE_WORKTREE ||
  process.env.LEDGER_WORKTREE ||
  process.env.HUB_WORKTREE ||
  process.cwd();
const safeDirName = resolveSafeDir(safeWt);
if (!safeDirName) die("run from a repo with .safe/ (or set SAFE_WORKTREE)");
const agentsDir = path.join(safeWt, safeDirName, "agents");
fs.mkdirSync(agentsDir, { recursive: true });

// minimal frontmatter parser: the YAML block between the first two '---' lines (scalars + simple lists)
function parseDoc(text) {
  const fm = {};
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  if (m) {
    let key = null;
    for (const line of m[1].split("\n")) {
      const li = line.match(/^([A-Za-z_]\w*):\s*(.*)$/);
      const item = line.match(/^\s*-\s+(.*)$/);
      if (li) {
        key = li[1];
        const v = li[2].trim();
        if (v === "" ) fm[key] = [];
        else if (v.startsWith("[") ) { try { fm[key] = JSON.parse(v); } catch { fm[key] = v; } }
        else fm[key] = v;
      } else if (item && key && Array.isArray(fm[key])) {
        fm[key].push(item[1].trim());
      }
    }
  }
  // scope = first non-empty line after a "## Scope" heading
  const lines = text.split("\n");
  let scope = "";
  for (let i = 0; i < lines.length; i++) {
    if (/^##\s+Scope/i.test(lines[i])) {
      for (let j = i + 1; j < lines.length; j++) { if (lines[j].trim()) { scope = lines[j].trim(); break; } }
      break;
    }
  }
  return { fm, scope };
}

// collect candidate docs: <dir>/*/prompt.md and <dir>/*.md
const docs = [];
for (const e of fs.readdirSync(msDir, { withFileTypes: true })) {
  if (e.isDirectory()) { const p = path.join(msDir, e.name, "prompt.md"); if (fs.existsSync(p)) docs.push(p); }
  else if (e.isFile() && e.name.endsWith(".md")) docs.push(path.join(msDir, e.name));
}

let count = 0;
for (const doc of docs) {
  const { fm, scope } = parseDoc(fs.readFileSync(doc, "utf8"));
  if (!fm.id || !fm.slug) { console.error(`bootstrap-agents: skipping ${doc} (no id/slug)`); continue; }
  const out = path.join(agentsDir, `${fm.id}-${fm.slug}.json`);
  const t = nowISO();
  const agent = {
    id: fm.id, name: `${fm.id}-${fm.slug}`, milestone: fm.slug, worktree: null, branch: `${fm.id}/${fm.slug}`,
    scope, owns: Array.isArray(fm.owns) ? fm.owns : [], depends_on: Array.isArray(fm.depends_on) ? fm.depends_on : [],
    done_when: fm.done_when || null,
    // epoch = the incarnation fence (I2): bumped by every `safe-write.mjs --claim`; folds with a
    // stale epoch are refused. resume = the successor's compact state, folded from the local
    // resume mirror at material transitions (see references/ledger-protocol.md).
    epoch: 0, resume: null,
    status: "idle", current_task: null, blocked_on: null, blocked_since: null,
    open_threads: [], last_heartbeat: null, last_commit_on_branch: null, notes_for_other_agents: null,
    beacon: { phase: "booting", step: null, last_tool: null, last_cmd: null, last_exit_code: null,
              last_step_started: t, expected_done_by: null, quiet_until: null, progress_counter: 0, subagents: null },
  };
  fs.writeFileSync(out, JSON.stringify(agent, null, 2));
  console.log("wrote " + out);
  count++;
}

if (count === 0) die(`no milestone documents found in ${msDir} (expected */prompt.md or *.md with id/slug frontmatter)`);
console.log(`bootstrap-agents: prefilled ${count} agent file(s). Review owns/depends_on, then commit via safe-write.mjs.`);
