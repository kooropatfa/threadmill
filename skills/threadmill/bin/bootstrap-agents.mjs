#!/usr/bin/env node
// bootstrap-agents.mjs — prefill .safe/agents/*.json from safe-ready milestone documents, so a
// peasant started against the roadmap has its scope/owns/depends_on/done_when from the moment it loads.
// Portable: macOS + Linux + Windows (pure Node). Optional convenience; the Traktor can also write the
// agent files directly via safe-write.mjs.
//
//   Usage:  node bootstrap-agents.mjs <milestones-dir> [--ready-gate <tier[,tier]>]
//
// Reads each milestone document's YAML frontmatter (id, slug, depends_on, owns, done_when) and the
// first paragraph under "## Scope" (see the "For planners" shape in SKILL.md). Writes
// .safe/agents/<id>-<slug>.json with planning fields filled, runtime fields blank
// (status=idle, beacon seeded). Does NOT push — review, then commit via safe-write.mjs.
//
// The human ready-to-build gate (field-yml-schema.md → "Approvals record"): when field.yml's
// workflow.ready_gate is non-empty (or --ready-gate adds tiers — the flag only ever ADDs, agents
// cannot de-escalate below field.yml), each seeded file also carries
// approval: {required, spec_path, spec_sha} — required = the gate ∪ the milestone's own
// `approval:` escalation (decision 0502), spec_sha = sha256 of the spec file's exact bytes
// (decision 0503). <SAFE>/approvals/<id>-<slug>.json records are cross-checked and every
// milestone without a ready record gets one "UNAPPROVED <id>" line — a warning, never a refusal
// to seed. Knob absent/[] → no approval key, no UNAPPROVED lines (today's behavior).

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const die = (m) => { console.error("bootstrap-agents: " + m); process.exit(1); };
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

const args = process.argv.slice(2);
let msDir = null;
const cliTiers = [];   // --ready-gate additions (union only — never removes a field.yml tier)
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--ready-gate") { for (const t of String(args[++i] || "").split(",")) if (t.trim()) cliTiers.push(t.trim()); }
  else if (!msDir) msDir = args[i];
  else die("unexpected arg: " + args[i]);
}
if (!msDir || !fs.existsSync(msDir) || !fs.statSync(msDir).isDirectory()) die("usage: bootstrap-agents.mjs <milestones-dir> [--ready-gate <tier[,tier]>]");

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
const safeDirName = resolveSafeDir(process.cwd());
if (!safeDirName) die("run from a repo with .safe/ (or the _safe worktree)");
const agentsDir = path.join(safeDirName, "agents");
fs.mkdirSync(agentsDir, { recursive: true });

// normalize a tier value (scalar "product", inline "[a, b]", or an array) → clean string list
function tierList(v) {
  if (Array.isArray(v)) return v.map((t) => String(t).trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  if (typeof v !== "string") return [];
  return v.replace(/^\[/, "").replace(/\]$/, "").split(",").map((t) => t.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
}

// workflow.ready_gate from <cwd>/field.yml — flat read in the frontmatter-parser style (inline
// [a, b] or a "- item" block list; no full YAML parse, no deps). Missing file/knob → [] = gate OFF.
function readReadyGate(rootAbs) {
  const fp = path.join(rootAbs, "field.yml");
  if (!fs.existsSync(fp)) return [];
  const lines = fs.readFileSync(fp, "utf8").split("\n");
  let inWorkflow = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (/^\S/.test(line)) { inWorkflow = /^workflow:/.test(line); continue; }   // top-level key
    if (!inWorkflow) continue;
    const m = line.match(/^\s+ready_gate:\s*(.*)$/);
    if (!m) continue;
    const v = m[1].replace(/\s+#.*$/, "").trim();
    if (v) return tierList(v);
    const block = [];                              // empty value → maybe a block list below
    for (let j = i + 1; j < lines.length; j++) {
      const item = lines[j].match(/^\s+-\s+(.*)$/);
      if (!item) break;
      block.push(item[1].trim());
    }
    return tierList(block);
  }
  return [];
}
const gateTiers = [...new Set([...readReadyGate(process.cwd()), ...cliTiers])];

// cross-check <SAFE>/approvals/<id>-<slug>.json (shape: field-yml-schema.md → "Approvals record").
// Status is DERIVED, never stored: ready iff EVERY effective-required tier (stamped required ∪ the
// record's escalated list) has an entry whose spec_sha matches the current spec's sha256; stale
// iff any entry mismatches; else pending. Returns null when ready, else a one-line reason.
function approvalGap(required, id, slug, specSha) {
  const recPath = path.join(safeDirName, "approvals", `${id}-${slug}.json`);
  if (!fs.existsSync(recPath)) return `no approvals record at ${recPath} (required: ${required.join(", ")})`;
  let rec;
  try { rec = JSON.parse(fs.readFileSync(recPath, "utf8")); } catch { return `unreadable approvals record at ${recPath}`; }
  const effective = [...new Set([...required, ...tierList(rec.escalated || [])])];
  const entries = rec.approvals || {};
  const stale = effective.filter((t) => entries[t] && entries[t].spec_sha !== specSha);
  const missing = effective.filter((t) => !entries[t]);
  if (stale.length) return `stale approval (spec edited since sign-off): ${stale.join(", ")}`;
  if (missing.length) return `missing tier(s): ${missing.join(", ")}`;
  return null;
}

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
  const bytes = fs.readFileSync(doc);                  // exact bytes — spec_sha hashes these (0503)
  const { fm, scope } = parseDoc(bytes.toString("utf8"));
  if (!fm.id || !fm.slug) { console.error(`bootstrap-agents: skipping ${doc} (no id/slug)`); continue; }
  const out = path.join(agentsDir, `${fm.id}-${fm.slug}.json`);
  const t = nowISO();
  // gate ON → stamp the approval contract: required = gate ∪ the milestone's own `approval:`
  // escalation (tiers only ever add — 0502); gate OFF → no approval key (today's behavior).
  const approval = gateTiers.length ? {
    required: [...new Set([...gateTiers, ...tierList(fm.approval)])],
    spec_path: path.relative(process.cwd(), path.resolve(doc)) || doc,
    spec_sha: crypto.createHash("sha256").update(bytes).digest("hex"),
  } : null;
  const agent = {
    id: fm.id, name: `${fm.id}-${fm.slug}`, milestone: fm.slug, worktree: null, branch: `${fm.id}/${fm.slug}`,
    scope, owns: Array.isArray(fm.owns) ? fm.owns : [], depends_on: Array.isArray(fm.depends_on) ? fm.depends_on : [],
    done_when: fm.done_when || null,
    ...(approval ? { approval } : {}),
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
  if (approval) {
    const gap = approvalGap(approval.required, fm.id, fm.slug, approval.spec_sha);
    if (gap) console.log(`UNAPPROVED ${fm.id} — ${gap}`);   // warn only — seeding never refuses
  }
  count++;
}

if (count === 0) die(`no milestone documents found in ${msDir} (expected */prompt.md or *.md with id/slug frontmatter)`);
console.log(`bootstrap-agents: prefilled ${count} agent file(s). Review owns/depends_on, then commit via safe-write.mjs.`);
