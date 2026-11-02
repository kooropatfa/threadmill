#!/usr/bin/env node
// bootstrap-agents.mjs — prefill .safe/agents/*.json from safe-ready milestone documents, so a
// peasant started against the roadmap has its scope/owns/depends_on/done_when from the moment it loads.
// Portable: macOS + Linux + Windows (pure Node). Optional convenience; the Threadmill can also write the
// agent files directly via safe-write.mjs.
//
//   Usage:  node bootstrap-agents.mjs <milestones-dir> [--ready-gate <tier[,tier]>]
//
// Reads each milestone document's YAML frontmatter (id, slug, depends_on, owns, done_when) and the
// first paragraph under "## Scope" (see the "For planners" shape in references/planning-contract.md). Writes
// .safe/agents/<id>-<slug>.json with planning fields filled, runtime fields blank
// (status=idle, beacon seeded). Does NOT push — review, then commit via safe-write.mjs.
// A list (depends_on, owns, …) may be flow-style `[a, "b"]` or block-style `- a`; a list this
// parser cannot read — or a bare scalar where depends_on/owns needs a list — refuses the WHOLE seed
// before anything is written, naming the key and the file. It is never seeded as [].
//
// The human ready-to-build gate (field-yml-schema.md → "Approvals record"): when field.yml's
// workflow.ready_gate is non-empty (or --ready-gate adds tiers — the flag only ever ADDs, agents
// cannot de-escalate below field.yml), each seeded file also carries
// approval: {required, spec_path, spec_sha} — required = the gate ∪ the milestone's own
// `approval:` escalation (decision 0502), spec_sha = sha256 of the spec file's exact bytes
// (decision 0503). <SAFE>/approvals/<id>-<slug>.json records are cross-checked and every
// milestone without a ready record gets one "UNAPPROVED <id>" line — a warning, never a refusal
// to seed. Knob absent/[] → no approval key, no UNAPPROVED lines (today's behavior).
//
// RECORD LOCATION (decision 1601): this bin STARTS a run, so it resolves the record at `start`
// intent through the shared resolver in lib/record-location.mjs. A repo whose only record is a
// legacy .ledger/ or .agents-hub/ is a HARD ERROR printing the same verbatim --migrate-legacy hint
// safe-write.mjs prints — it is never a silent fallback, and nothing is written on that path.
//
// OWNERSHIP (decision 1001): before seeding, the record is classified by safe-ownership.mjs. An
// INHERITED record — one a fork carried into this checkout, whose run belongs to another branch — is
// ARCHIVED (run.json → run-<base*>-INHERITED.json, agents/ → agents-<base*>-INHERITED/) and seeding
// then proceeds into a fresh record, so two runs' bookkeeping never merge. See the gate below.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { archiveTargets } from "./safe-ownership.mjs";
import { resolveRecordLocation } from "./lib/record-location.mjs";

const die = (m) => { console.error("bootstrap-agents: " + m); process.exit(1); };
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const BIN_DIR = path.dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
let msDir = null;
const cliTiers = [];   // --ready-gate additions (union only — never removes a field.yml tier)
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--ready-gate") {
    const v = args[++i];
    if (v === undefined || v.startsWith("--")) die("--ready-gate needs a value: --ready-gate <tier[,tier]>");
    for (const t of String(v).split(",")) if (t.trim()) cliTiers.push(t.trim());
  }
  else if (!msDir) msDir = args[i];
  else die("unexpected arg: " + args[i]);
}
if (!msDir || !fs.existsSync(msDir) || !fs.statSync(msDir).isDirectory()) die("usage: bootstrap-agents.mjs <milestones-dir> [--ready-gate <tier[,tier]>]");

// ------------------------------------------------------------------------------------------------
// RECORD LOCATION — resolved at `start` intent by the SHARED resolver (lib/record-location.mjs),
// never by a private copy (audit §7.1, decision 1601).
//
// This bin STARTS a run, so it takes the strict write-side intent: on a repo whose only record is a
// legacy `.ledger/` (or `.agents-hub/`) it is a HARD ERROR carrying the same verbatim
// --migrate-legacy hint safe-write.mjs prints on that same repo — the hint has one home
// (lib's MIGRATE_HINT), so the two can no longer drift apart. What stood here was a local copy whose
// comment claimed to "mirror safe-write.mjs's resolveSafeDir" while doing the opposite: it returned
// ".ledger" with no warning at exit 0, and the dead record name then rode into run.json, every
// milestone document and every peasant brief. That copy had already been hand-patched once for a
// different half of the same bug (docs/bugs/2026-07-04-bootstrap-agents-safedir.md) and drifted
// again — which is why it is deleted here rather than re-patched.
//
// The rule is INTENT-SCOPED, not blanket: write/start refuses a legacy-only record, `migrate` may
// read it (that is how --migrate-legacy renames it), and read-only diagnostics may read it loudly.
// Nothing is created on the error path — the refusal happens before the ownership gate and before
// any mkdir, so a refused run leaves no partially-prefilled agents/ behind.
//
// Env-overridable root, unchanged (SAFE_WORKTREE || LEDGER_WORKTREE || HUB_WORKTREE || cwd), and it
// stays HERE on purpose: each adopting bin keeps its own root derivation byte-for-byte, and the lib
// resolves the record dir INSIDE the root it is handed. This is the escape hatch the guard needs: on
// a repo where the current run's .safe/ coexists with a committed/leftover .ledger/ in cwd, resolving
// against cwd would dead-end at the half-migrated die() with no recourse. Pointing the guard at an
// operator-provided worktree — and deriving the OUTPUT dir from that same absolute root — lets the
// operator target the intended run instead of a filesystem workaround. Behavior is unchanged when no
// env is set (falls back to cwd).
// ------------------------------------------------------------------------------------------------
const safeWt =
  process.env.SAFE_WORKTREE ||
  process.env.LEDGER_WORKTREE ||
  process.env.HUB_WORKTREE ||
  process.cwd();
const record = resolveRecordLocation({ intent: "start", root: safeWt });
for (const w of record.warnings) console.error("bootstrap-agents: " + w.message);
if (!record.ok) {
  // "no record directory at all" keeps THIS bin's phrasing — the resolver reports the fact, each bin
  // says it the way its operators already read it (safe-write says "coordination worktree not found
  // at X"). Every other refusal — legacy-only, half-migrated, a declaration that disagrees with the
  // disk — is the shared text, verbatim, so it cannot drift from safe-write's.
  die(record.error.code === "absent"
    ? "run from a repo with .safe/ (or set SAFE_WORKTREE)"
    : record.error.message);
}
const safeRootAbs = record.path;

// ------------------------------------------------------------------------------------------------
// READ EVERY MILESTONE DOC BEFORE ANYTHING IS WRITTEN. A doc carrying a list the parser refuses (see
// flowList below) stops the whole seed HERE — before the ownership gate can archive and before
// agents/ exists — so a refusal leaves the record exactly as it found it: never a half-seeded
// agents/ with one member missing (its own silent hole in the DAG), and never that member seeded
// with no gate at all (backlog 20260911-0140). Every refused doc is named, not just the first.
// ------------------------------------------------------------------------------------------------
const docs = [];   // { doc, bytes, fm, scope } — bytes kept exact: spec_sha hashes them (0503)
{
  const found = [];   // candidate docs: <dir>/*/prompt.md and <dir>/*.md
  for (const e of fs.readdirSync(msDir, { withFileTypes: true })) {
    if (e.isDirectory()) { const p = path.join(msDir, e.name, "prompt.md"); if (fs.existsSync(p)) found.push(p); }
    else if (e.isFile() && e.name.endsWith(".md")) found.push(path.join(msDir, e.name));
  }
  const refused = [];
  for (const doc of found) {
    const bytes = fs.readFileSync(doc);
    try { docs.push({ doc, bytes, ...parseDoc(bytes.toString("utf8")) }); }
    catch (e) { refused.push(`${doc}: ${e.message}`); }
  }
  if (refused.length)
    die(`refusing to seed — nothing was written. Fix the list in each doc below (or write it block-style, one "- item" per line):\n  ${refused.join("\n  ")}`);
}

// ------------------------------------------------------------------------------------------------
// OWNERSHIP GATE (decision 1001 §2.1 — "detect-on-read: INHERITED → archive + continue").
// A record carried into this checkout by a fork/branch that moved on is a GHOST: seeding fresh agent
// files INTO it silently merges two runs' bookkeeping. So before touching anything we ask the
// normative classifier who owns this record, and act on its verdict:
//   owned / unclassified        → leave the record exactly as it is and seed (today's behavior)
//   inherited (branch mismatch) → archive run.json + agents/ under their 1001 names, then seed fresh
//   inherited (unreadable)      → DIE. 1001 is explicit: never archive what we cannot read.
// The VERDICT crosses as a SPAWN (like field-config.mjs) so bootstrap sees byte-for-byte what the
// panel and rb4's write guard see — three consumers of one process boundary cannot drift. The
// archive-NAMING rule crosses as an IMPORT: it is pure string/stat logic with no environment
// dependence, and a second copy of the sanitize/suffix spec here is exactly the drift 1001 forbids.
// Archival is an fs-level rename ONLY — bootstrap still does not commit ("review, then commit via
// safe-write.mjs"), so the operator can inspect the archive before it becomes history.
// ------------------------------------------------------------------------------------------------
{
  const own = spawnSync(process.execPath,
    [path.join(BIN_DIR, "safe-ownership.mjs"), "--safe-root", safeRootAbs, "--cwd", path.resolve(safeWt), "--json"],
    { encoding: "utf8" });
  if (own.status !== 0) die("safe-ownership failed — refusing to seed into an unclassified record: " + ((own.stderr || "").trim() || `exit ${own.status}`));
  let v;
  try { v = JSON.parse(own.stdout); } catch { die("safe-ownership emitted unparseable JSON — refusing to seed: " + own.stdout.slice(0, 200)); }

  if (v.verdict === "inherited") {
    // 1001 edge ruling: an unreadable run.json / missing base_branch is NOT archivable.
    if (v.matched_predicate === "unreadable-run-json" || !v.base_branch)
      die(`${v.reason}\n  ${v.cd_hint || "resolve manually"}`);

    const t = archiveTargets(safeRootAbs, v.base_branch);
    fs.renameSync(path.join(safeRootAbs, "run.json"), t.runJson);
    console.log(`INHERITED record archived — ${v.reason}`);
    console.log(`  run.json → ${path.basename(t.runJson)}`);
    const agentsPath = path.join(safeRootAbs, "agents");
    if (fs.existsSync(agentsPath)) {
      fs.renameSync(agentsPath, t.agentsDir);
      console.log(`  agents/  → ${path.basename(t.agentsDir)}/`);
    }
    console.log(`  the run that owns the archived record: ${v.cd_hint}`);
    console.log("  seeding a fresh record below (nothing is committed — review, then commit via safe-write.mjs).");
  }
}

const agentsDir = path.join(safeRootAbs, "agents");
fs.mkdirSync(agentsDir, { recursive: true });

// field.yml is read through the canonical helper field-config.mjs (FIELD_YML env, repo-root
// resolution, comment/CRLF handling) — a second regex parser here is exactly the drift class that
// helper exists to end.
function fieldConfig(cfgArgs) {
  return spawnSync(process.execPath, [path.join(BIN_DIR, "field-config.mjs"), ...cfgArgs], { encoding: "utf8" });
}

// allowed tier names come from the SCHEMA registry row (single source with the Config UI)
let _allowedTiers = null;
function allowedTiers() {
  if (_allowedTiers) return _allowedTiers;
  const r = fieldConfig(["--schema", "--json"]);
  if (r.status !== 0) die("field-config --schema failed: " + (r.stderr || "").trim());
  const row = JSON.parse(r.stdout).find((k) => k.path === "workflow.ready_gate");
  if (!row || !Array.isArray(row.enum)) die("workflow.ready_gate missing from the SCHEMA registry");
  return (_allowedTiers = row.enum);
}

// normalize a tier value (scalar "product", array, or a record's escalated list) → clean, validated
// list. strict=true dies on an unknown tier (config/CLI input — a typo must fail at seed time, not
// derive `pending` forever); strict=false drops it with a warning (human-written approvals records
// must not kill seeding of every other milestone).
function tierList(v, source, strict) {
  const raw = Array.isArray(v) ? v : v == null || v === "" ? [] : [v];
  const tiers = raw.map((t) => String(t).trim().replace(/^["']|["']$/g, "").toLowerCase()).filter(Boolean);
  const bad = tiers.filter((t) => !allowedTiers().includes(t));
  if (bad.length && strict) die(`unknown ready-gate tier(s) from ${source}: ${bad.join(", ")} (allowed: ${allowedTiers().join(", ")})`);
  if (bad.length) console.error(`bootstrap-agents: ignoring unknown tier(s) in ${source}: ${bad.join(", ")}`);
  return [...new Set(tiers.filter((t) => allowedTiers().includes(t)))];
}

// workflow.ready_gate via the canonical reader. Absent file/knob or [] / null → gate OFF. Any other
// non-list shape dies loudly — the gate must never fail OPEN on a malformed knob.
function readReadyGate() {
  const r = fieldConfig(["--get", "workflow.ready_gate"]);
  if (r.status === 3) return [];                       // no field.yml, or knob absent → gate OFF
  if (r.status !== 0) die("field-config --get workflow.ready_gate failed: " + (r.stderr || "").trim());
  const out = r.stdout.trim();
  if (out === "[]" || out === "null") return [];
  if (out === "") die("workflow.ready_gate is present but empty — use `ready_gate: [engineer]` (inline list) or `[]` to disable; block lists are not supported by field.yml tooling");
  let v; try { v = JSON.parse(out); } catch { v = out; }   // bare scalars print unquoted
  if (typeof v === "object" && !Array.isArray(v)) die("workflow.ready_gate must be an inline list like [engineer] — block lists are not supported by field.yml tooling");
  return tierList(v, "field.yml workflow.ready_gate", true);
}
const gateTiers = [...new Set([...readReadyGate(), ...tierList(cliTiers, "--ready-gate", true)])];

// cross-check <SAFE>/approvals/<id>-<slug>.json (shape: field-yml-schema.md → "Approvals record").
// Status is DERIVED, never stored: ready iff EVERY effective-required tier (stamped required ∪ the
// record's escalated list) has an entry whose spec_sha matches the current spec's sha256; stale
// iff any entry mismatches; else pending. Returns null when ready, else a one-line reason.
// <SAFE> is the RESOLVED record (safeRootAbs) — the same one the agents are seeded into — never
// cwd + the relative record dir name: that read the approvals of whatever `.safe/` sat under cwd,
// so with SAFE_WORKTREE pointing elsewhere an approved milestone printed UNAPPROVED and a stale one
// printed "no approvals record" (backlog 20260808-0300).
function approvalGap(required, id, slug, specSha) {
  const recPath = path.join(safeRootAbs, "approvals", `${id}-${slug}.json`);
  if (!fs.existsSync(recPath)) return `no approvals record at ${recPath} (required: ${required.join(", ")})`;
  let rec;
  try { rec = JSON.parse(fs.readFileSync(recPath, "utf8")); } catch { return `unreadable approvals record at ${recPath}`; }
  const effective = [...new Set([...required, ...tierList(rec.escalated || [], `approvals record ${id}-${slug}`, false)])];
  const entries = rec.approvals || {};
  const stale = effective.filter((t) => entries[t] && entries[t].spec_sha !== specSha);
  const missing = effective.filter((t) => !entries[t]);
  if (stale.length) return `stale approval (spec edited since sign-off): ${stale.join(", ")}`;
  if (missing.length) return `missing tier(s): ${missing.join(", ")}`;
  return null;
}

// ONE LIST, ONE MEANING (backlog 20260911-0140). A frontmatter value that opens with `[` is a YAML
// flow sequence, and it is read as one: `[a, b]`, `[x/**, y/*.md]`, `["a", 'b']`, `[]` — plain or
// quoted scalars, an optional trailing comma, an optional `# comment` after the `]`. What stood here
// was JSON.parse, keeping the raw STRING when that failed: `[cs1, cs3, cs4]` is valid YAML but not
// JSON, so it survived as a string, the seed read that string as no list at all, and a member gated
// on three others was seeded `depends_on: []` — launchable in wave 1 beside them. A value this reader
// cannot take as exactly a list of scalars (a nested collection, an unclosed bracket or quote, an
// empty item, a `key: value` item, text after the `]`) THROWS, and the seed refuses the doc naming
// the key and the file. There is deliberately no fallback: a misread list must stop the seed, never
// shrink the gate. Still not a YAML parser — zero dependencies is the point.
function flowList(v) {
  const ITEM = /\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^,[\]{}"'#\s](?:[^,[\]{}#]*[^,[\]{}#\s])?))?\s*([,\]])/y;
  const out = [];
  ITEM.lastIndex = 1;                                   // just past the opening `[`
  for (;;) {
    const at = ITEM.lastIndex;
    const m = ITEM.exec(v);
    if (!m) throw new Error(`cannot read ${v} as a flow list of scalars — stuck at "${v.slice(at).trim() || "end of line"}"`);
    const [, dq, sq, plain, sep] = m;
    if (dq !== undefined) {
      try { out.push(JSON.parse(`"${dq}"`)); } catch { throw new Error(`cannot read the quoted item "${dq}" in ${v}`); }
    } else if (sq !== undefined) out.push(sq.replace(/''/g, "'"));
    else if (plain !== undefined) {
      if (/:(\s|$)/.test(plain)) throw new Error(`the item "${plain}" in ${v} is a key: value pair, not a scalar`);
      out.push(plain);
    } else if (sep === ",") throw new Error(`${v} has an empty item`);   // `[]` and `[a,]` end on `]`
    if (sep === "]") {
      if (!/^\s*(#.*)?$/.test(v.slice(ITEM.lastIndex))) throw new Error(`${v} carries text after its closing ]`);
      return out;
    }
  }
}

// minimal frontmatter parser: the YAML block between the first two '---' lines (scalars, flow lists,
// simple block lists). Throws on a list it cannot read — see flowList above.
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
        else if (v.startsWith("[")) {
          try { fm[key] = flowList(v); } catch (e) { throw new Error(`${key}: ${e.message}`); }
        }
        else fm[key] = v;
      } else if (item && key && Array.isArray(fm[key])) {
        fm[key].push(item[1].trim());
      }
    }
  }
  // the keys the seed stores as LISTS: a present value that is not a list is refused, never read as []
  for (const k of ["owns", "depends_on"])
    if (fm[k] !== undefined && !Array.isArray(fm[k])) throw new Error(`${k}: "${fm[k]}" is not a list — write [a, b] or one "- item" per line`);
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

let count = 0;
for (const { doc, bytes, fm, scope } of docs) {
  if (!fm.id || !fm.slug) { console.error(`bootstrap-agents: skipping ${doc} (no id/slug)`); continue; }
  const out = path.join(agentsDir, `${fm.id}-${fm.slug}.json`);
  const t = nowISO();
  // gate ON → stamp the approval contract: required = gate ∪ the milestone's own `approval:`
  // escalation (tiers only ever add — 0502); gate OFF → no approval key (today's behavior).
  const approval = gateTiers.length ? {
    required: [...new Set([...gateTiers, ...tierList(fm.approval)])],
    spec_path: path.relative(process.cwd(), path.resolve(doc)),
    spec_sha: crypto.createHash("sha256").update(bytes).digest("hex"),
  } : null;
  const agent = {
    id: fm.id, name: `${fm.id}-${fm.slug}`, milestone: fm.slug, worktree: null, branch: `${fm.id}/${fm.slug}`,
    scope, owns: fm.owns || [], depends_on: fm.depends_on || [],   // parseDoc refused any non-list
    done_when: fm.done_when || null,
    ...(approval ? { approval } : {}),
    // epoch = the incarnation fence (I2): bumped by every `safe-write.mjs --claim`; folds with a
    // stale epoch are refused. resume = the successor's compact state, folded from the local
    // resume mirror at material transitions (see references/safe-protocol.md).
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
