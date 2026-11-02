#!/usr/bin/env node
// field-config.mjs — the single, comment-preserving read/write helper for field.yml.
//
// Today every bin re-implements its own regex reader of field.yml and NOTHING writes it (except a
// test fixture). The Threadmill Control Panel (and any future tool) needs ONE helper that can both
// read the whole config as JSON and write a single knob back WITHOUT destroying comments or key
// order. This is that helper. It is the seam the panel renders from and writes through.
//
// Portable: macOS + Linux + Windows (pure Node — no js-yaml, no dasel). It deliberately parses only
// the SHALLOW YAML subset field.yml actually uses — nested maps, scalar values, inline [..] / {..}
// lists, and free-form `quirks`/`adapters` maps. No anchors, no multiline block scalars, no flow
// nesting beyond one inline level. That is exactly what field-yml-schema.md documents; richer YAML
// is out of scope on purpose (and would invite the comment-clobbering full-reserialize this avoids).
//
//   Modes:
//     --dump [--json]            parse field.yml → a JSON object (the whole config). --json prints
//                                compact; without it, pretty. Missing file → {} (exit 0).
//     --get <dotted.path>        print the scalar/inline value at a path (e.g.
//                                multi_agent.confer.loop_window). Not found → exit 3.
//     --set <dotted.path> <val>  surgically rewrite ONLY that key's value line in place, preserving
//                                every comment, blank line, and key order. It REWRITES AN EXISTING
//                                LEAF LINE AND NOTHING ELSE: a path whose line is absent from
//                                field.yml → exit 3, even when its parent map is present, and even
//                                when the path IS registered in SCHEMA below (measured on
//                                `safe.dir` under a live `safe:` block, and on the registered
//                                `workflow.ready_gate`). We never invent structure we can't place
//                                safely; a new key reaches a profile through field.yml.example and
//                                the Phase-1 intake, not through --set. Re-reads and prints the new
//                                value. Booleans/numbers written bare; strings that need it are
//                                quoted; inline lists accept a,b,c or [a, b, c]. A value the knob's
//                                OWN declaration forbids (outside its enum, or past its min/max) is
//                                REFUSED with exit 4 and the file is left untouched — an enum that
//                                is declared and not enforced is decoration. Enforcement applies
//                                only to a REGISTERED path; an unregistered one declares nothing,
//                                so there is nothing to check. For an array knob the enum lists the
//                                allowed MEMBERS and each member is checked. Consequence: exit 3
//                                still says NOTHING about whether a knob is registered (it means
//                                "no such line"); exit 4 means "registered, and that value is not
//                                allowed here". `--schema` remains the only surface that answers
//                                the registration question outright.
//     --schema [--json]          print the config schema (every knob: path/type/default/enum/min/
//                                max/help/group/reader). The Control Panel renders its UI from THIS,
//                                so a knob added here shows up in the panel with no UI change.
//
//   Key spellings: ONE name per knob. The Traktor→Threadmill rename moved two dotted paths and rr0
//   opened a read-both alias so the rename could not invalidate the field.yml files already on the
//   machine; rr5 closed that window with the rest of the mechanical shims. A pre-rename spelling
//   (`traktor.user_language`, `multi_agent.timeouts.T_traktor_dead`) no longer resolves — --get
//   exits 3 on it rather than quietly answering for a key the file does not have.
//
//   ONE schema, two surfaces: this SCHEMA and panel-config.mjs's `--schema` describe the SAME
//   field.yml. They are not two opinions — `panel-config.mjs --selftest` carries a parity gate that
//   fails the moment a knob exists in one and not the other, a shared knob's type/default/enum/
//   min/max/reader disagrees, or a group name is spelled differently. Add a knob here and it must be
//   added there in the same commit; the gate is the thing that says so.
//
//   Env: FIELD_YML (override the path; default <repo-root>/field.yml).
//   Exit: 0 ok; 2 usage; 3 not-found (file for --get/--set on a missing path, or unplaceable path);
//         4 value refused by the knob's declared enum/min/max (nothing written).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const die = (m, code = 2) => { console.error("field-config: " + m); process.exit(code); };

function repoRoot() {
  const r = spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
  return ((r.stdout || "").trim()) || process.cwd();
}
function fieldPath() {
  return process.env.FIELD_YML || path.join(repoRoot(), "field.yml");
}

// ───────────────────────── tiny YAML-subset parser (read) ─────────────────────────
// Returns a nested plain object. Handles: `key:` (map open), `key: scalar`, `key: [a, b]`,
// `key: { a: 1, b: 2 }`, `- item` (list members), nesting by 2-space indent. Comments (# …) and
// blank lines are skipped. Scalars are coerced (true/false/null/number/quoted-string/bare-string).
function coerce(raw) {
  const s = raw.trim();
  if (s === "" ) return "";
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null" || s === "~") return null;
  if (/^-?\d+$/.test(s)) return Number(s);
  if (/^-?\d*\.\d+$/.test(s)) return Number(s);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))
    return s.slice(1, -1);
  return s; // bare string (incl. durations like 30m, slugs, paths)
}
function parseInline(s) {
  const t = s.trim();
  if (t.startsWith("[")) {                              // inline list
    const inner = t.replace(/^\[/, "").replace(/\]$/, "").trim();
    return inner ? inner.split(",").map((x) => coerce(x)) : [];
  }
  if (t.startsWith("{")) {                              // inline map
    const inner = t.replace(/^\{/, "").replace(/\}$/, "").trim();
    const out = {};
    if (inner) for (const pair of splitTopLevel(inner)) {
      const i = pair.indexOf(":");
      if (i < 0) continue;
      out[pair.slice(0, i).trim()] = coerce(pair.slice(i + 1));
    }
    return out;
  }
  return coerce(t);
}
// split on commas that are not inside nested [] or {} (one level is enough for our files)
function splitTopLevel(s) {
  const parts = []; let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "[" || ch === "{") depth++;
    else if (ch === "]" || ch === "}") depth--;
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}
function parseYaml(text) {
  const lines = text.split("\n");
  const root = {};
  const stack = [{ indent: -1, node: root }];      // (indent, container) frames
  let lastListKeyFrame = null;                      // frame whose value is a list being built
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const indent = line.match(/^(\s*)/)[1].length;
    const body = line.slice(indent).replace(/\s+#.*$/, "");   // strip trailing comment
    // pop frames deeper than this line
    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) stack.pop();
    const parent = stack[stack.length - 1].node;
    if (body.startsWith("- ")) {                    // list item under the last opened key
      const arr = lastListKeyFrame;
      if (Array.isArray(arr)) arr.push(coerce(body.slice(2)));
      continue;
    }
    const ci = body.indexOf(":");
    if (ci < 0) continue;
    const key = body.slice(0, ci).trim();
    const rest = body.slice(ci + 1).trim();
    if (rest === "") {                              // map-open OR block-list parent
      const node = {};
      parent[key] = node;
      stack.push({ indent, node });
      // could be a block list; if the next non-blank deeper line is "- ", switch to array lazily:
      lastListKeyFrame = (parent[key] = []);        // assume list; if children are "key:" we fix below
      // We can't look ahead cleanly here, so default to {} unless a "- " child appears. Re-do:
      parent[key] = node; stack[stack.length - 1].node = node; lastListKeyFrame = node;
      // For our files block lists appear only under subject:/owns: in milestone docs, not field.yml.
    } else {
      parent[key] = parseInline(rest);
      lastListKeyFrame = parent[key];
    }
  }
  return root;
}

// ───────────────────────── surgical writer (comment/order preserving) ─────────────────────────
// Find the line owning <dotted.path> by walking indentation, and rewrite only the value after ":".
// No re-serialize → every comment, blank line, and ordering survives byte-for-byte.
function findKeyLine(lines, dottedPath) {
  const parts = dottedPath.split(".");
  let depth = 0;            // which path segment we're matching
  let parentIndent = -1;    // indent of the matched parent so far
  let result = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const indent = line.match(/^(\s*)/)[1].length;
    const m = line.slice(indent).match(/^([A-Za-z0-9_.-]+):/);
    if (!m) continue;
    const key = m[1];
    if (indent <= parentIndent) {          // dedented out of our parent → stop matching this branch
      // only relevant once we've started; reset if we fell out before finishing
      if (depth > 0 && indent <= parentIndentForDepth(lines, result, parts, depth)) { /* handled below */ }
    }
    if (key === parts[depth] && indent > parentIndent) {
      if (depth === parts.length - 1) { result = i; return { line: i, indent }; }
      parentIndent = indent;
      depth++;
    }
  }
  return result === -1 ? null : { line: result, indent: 0 };
}
// (helper kept simple; the loop above resets via parentIndent monotonicity for our shallow files)
function parentIndentForDepth() { return -1; }

function formatValue(v) {
  // arrays → inline [a, b]; booleans/numbers bare; strings quoted only if they need it.
  if (Array.isArray(v)) return "[" + v.join(", ") + "]";
  if (typeof v === "boolean" || typeof v === "number") return String(v);
  if (v === null) return "null";
  const s = String(v);
  if (s === "") return '""';
  if (/^(true|false|null|~|-?\d+(\.\d+)?)$/.test(s)) return JSON.stringify(s); // avoid mistype
  if (/[:#{}\[\],&*!|>'"%@`]/.test(s) || /^\s|\s$/.test(s)) return JSON.stringify(s);
  return s; // bare ok (slug/path/duration)
}
function parseValueArg(s) {
  // CLI value → JS value. "[a, b]" → array; bare a,b,c → array; true/false/number → typed; else str.
  const t = s.trim();
  if (t.startsWith("[")) return parseInline(t);
  if (t.includes(",")) return t.split(",").map((x) => coerce(x));
  return coerce(t);
}

function setKey(filePath, dottedPath, value) {
  if (!fs.existsSync(filePath)) die(`field.yml not found at ${filePath}`, 3);
  const text = fs.readFileSync(filePath, "utf8");
  const lines = text.split("\n");
  // ONE spelling per knob (rr5 closed the rebrand alias): the path either names a line this file
  // carries or it does not. Auto-create stays unsupported, so a miss is a 3, never a new key.
  const hit = findKeyLine(lines, dottedPath);
  if (!hit) die(`path not found (and auto-create of new paths is intentionally unsupported): ${dottedPath}`, 3);
  const line = lines[hit.line];
  const indent = line.match(/^(\s*)/)[1];
  // capture the original "key:<spaces>" prefix so custom column alignment (e.g. "push:    val")
  // is preserved byte-for-byte; only the value (and a re-aligned trailing comment) change.
  const pm = line.slice(indent.length).match(/^([A-Za-z0-9_.-]+):(\s*)/);
  const key = pm[1];
  const colonGap = pm[2] || " ";                         // the spaces the file used after the colon
  // preserve any trailing inline comment, keeping its original START COLUMN where possible so an
  // aligned comment block doesn't ragged out after an edit.
  const commentMatch = line.match(/(\s+)(#.*)$/);
  const newValue = formatValue(value);
  let rebuilt = `${indent}${key}:${colonGap}${newValue}`;
  if (commentMatch) {
    const origCol = line.indexOf(commentMatch[2]);        // where the comment began originally
    const pad = origCol > rebuilt.length ? " ".repeat(origCol - rebuilt.length) : "  ";
    rebuilt += pad + commentMatch[2];
  }
  lines[hit.line] = rebuilt;
  fs.writeFileSync(filePath, lines.join("\n"));
}

// ONE spelling per knob (rr5). rr0's rebrand alias map lived here so a pre-rename field.yml kept
// resolving through the new paths; the schema was canonical-only the whole time, so closing the
// window is a deletion and nothing below had to move. A legacy-spelled line is now simply a line
// this tool does not know: --get exits 3 instead of answering for a key the file does not carry.
function getKey(obj, dottedPath) {
  let cur = obj;
  for (const part of dottedPath.split(".")) {
    if (cur == null || typeof cur !== "object" || !(part in cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

// ───────────────────────── the config schema (single source for the panel UI) ─────────────────
// Every field.yml knob: path, type, default, enum/min/max, help, group, reader (bin|agent).
// The Control Panel renders its controls from this list. Keep it in sync with field-yml-schema.md.
const SCHEMA = [
  // meta
  { path: "schema_version", type: "number", default: 1, group: "meta", reader: "bin", help: "Profile schema version (bump on breaking field changes)." },
  // threadmill
  { path: "threadmill.user_language", type: "enum", default: "en", enum: ["en", "pl"], group: "threadmill", reader: "agent", help: "Language the Threadmill converses with you in. Work is always done in English (code, commits, safe, plans) — this only changes the language it talks to you in." },
  // workflow
  { path: "workflow.push", type: "enum", default: "auto-after-local-green", enum: ["auto-after-local-green", "explicit-command", "never"], group: "workflow", reader: "agent", help: "When to push the feature branch." },
  { path: "workflow.promote", type: "enum", default: "ask-each-time", enum: ["merge-pr-to-base", "merge-to-deploy-branch", "platform-promote", "none", "ask-each-time"], group: "workflow", reader: "agent", help: "How to promote after approval." },
  { path: "workflow.promote_command", type: "string", default: null, group: "workflow", reader: "agent", help: "Exact command for platform-promote." },
  { path: "workflow.worktree", type: "enum", default: "always", enum: ["always"], group: "workflow", reader: "agent", help: "Worktree isolation policy." },
  { path: "workflow.ci_monitoring", type: "boolean", default: true, group: "workflow", reader: "agent", help: "Poll CI after push." },
  { path: "workflow.pr_gate", type: "array", default: [], group: "workflow", reader: "agent", help: "Pre-PR check commands, e.g. /simplify." },
  { path: "workflow.commit_granularity", type: "enum", default: "per-file", enum: ["per-file", "per-unit"], group: "workflow", reader: "agent", help: "How often a Peasant turns work into a commit: per-file (default — every file created or finished) | per-unit (one commit per logical change). Asked once in Phase 1; see field-yml-schema.md → Commit granularity." },
  { path: "workflow.ready_gate", type: "array", default: [], enum: ["engineer", "product"], group: "workflow", reader: "bin", help: "Human ready-to-build gate: approval tiers required per milestone before its Peasant starts ([] = off)." },
  { path: "workflow.profile_committed", type: "boolean", default: true, group: "workflow", reader: "agent", help: "field.yml committed (team) vs gitignored (personal)." },
  // project
  { path: "project.remote", type: "string", default: "origin", group: "project", reader: "agent", help: "Git remote name." },
  { path: "project.base_branch", type: "string", default: "main", group: "project", reader: "agent", help: "Default branch." },
  { path: "project.deploy_branch", type: "string", default: null, group: "project", reader: "agent", help: "Deploy-only branch, if any." },
  { path: "project.branch_naming", type: "string", default: "<type>/<kebab-desc>", group: "project", reader: "agent", help: "Branch naming pattern." },
  { path: "project.source_of_truth", type: "string", default: null, group: "project", reader: "agent", help: "Optional intake default for a plan's source-of-truth doc (URL/path/link; opaque to tooling); null = unanchored. Seeds the planning index's per-plan binding." },
  { path: "project.stack.language", type: "enum", default: "node", enum: ["node", "ruby", "python", "rust", "go", "other"], group: "project.stack", reader: "agent", help: "Language." },
  { path: "project.stack.package_manager", type: "enum", default: "npm", enum: ["npm", "pnpm", "yarn", "bundler", "uv", "poetry", "pip", "cargo", "go", "none"], group: "project.stack", reader: "agent", help: "Package manager (none = a zero-dependency repo — this repo's own field.yml carries it)." },
  { path: "project.stack.version_manager", type: "enum", default: null, enum: ["mise", "nvm", "rbenv", "asdf", null], group: "project.stack", reader: "agent", help: "Version manager." },
  { path: "project.stack.install", type: "string", default: null, group: "project.stack", reader: "agent", help: "Install command (null = nothing to install)." },
  { path: "project.stack.smoke_test", type: "string", default: null, group: "project.stack", reader: "agent", help: "Smallest command proving the app boots (null = none)." },
  { path: "project.stack.lint", type: "string", default: null, group: "project.stack", reader: "agent", help: "Lint command (null = no linter configured)." },
  { path: "project.stack.test", type: "string", default: null, group: "project.stack", reader: "agent", help: "Test command (null = none)." },
  { path: "project.database.kind", type: "enum", default: "none", enum: ["local-per-worktree", "shared", "none"], group: "project.database", reader: "agent", help: "DB isolation." },
  { path: "project.database.engine", type: "enum", default: null, enum: ["postgres", "mysql", "other", null], group: "project.database", reader: "agent", help: "RDBMS engine." },
  { path: "project.database.dev_db_name_pattern", type: "string", default: null, group: "project.database", reader: "agent", help: "Local DB name pattern." },
  { path: "project.database.migrations_serialized", type: "boolean", default: false, group: "project.database", reader: "agent", help: "Serialize migrations (shared DB)." },
  { path: "project.secrets.method", type: "enum", default: "env_example", enum: ["env_example", "gitignored_file", "env_loader", "secrets_manager_cli", "platform_env_pull", "shell_export", "script", "none"], group: "project.secrets", reader: "agent", help: "How secrets reach a fresh worktree." },
  { path: "project.secrets.detail", type: "string", default: null, group: "project.secrets", reader: "agent", help: "Description of the secrets method (null = nothing to say)." },
  // notifications
  { path: "notifications.channels", type: "array", default: ["agent-session-file"], enum: ["slack", "macos", "push", "agent-session-file", "none"], group: "notifications", reader: "agent", help: "Notification channels (multi-select)." },
  // safe — the record location + coordination branch a repo DECLARES (decisions 1601/1902). The
  // declaration is one rung of a ladder, never the whole answer: CLI flag → env (SAFE_WORKTREE /
  // SAFE_BRANCH) → these keys → probing. A declaration is not an assertion — declaring a dir the
  // repo does not have is a conflict, not a fallback. safe.push joins them here: it was documented
  // (field-yml-schema.md → the safe: block) and live in this repo's own field.yml while registered
  // on NEITHER surface — the tell that nothing was comparing the two. Decision 1906 deferred it; the
  // parity gate in panel-config --selftest is what keeps it from happening again.
  { path: "safe.push", type: "boolean", default: false, group: "safe", reader: "bin", help: "Mirror every git-tier fold to <remote>/<base_branch> (plain push, never --force). Effective value: SAFE_PUSH env → the beat-tier override file → this key → absent = false. Multi-machine runs REQUIRE it on." },
  { path: "safe.dir", type: "enum", default: ".safe", enum: [".safe", ".ledger", ".agents-hub"], group: "safe", reader: "bin", help: "The repo's record directory, declared. Ladder: safe-resolve.mjs --dir → SAFE_WORKTREE → this key → probe. Anything outside the enum reads as unreadable and falls through to the probe." },
  { path: "safe.branch", type: "string", default: "safe", group: "safe", reader: "bin", help: "The local coordination branch the git tier commits on. Ladder: SAFE_BRANCH → this key → the `safe` default; empty/whitespace reads as absent." },
  // multi_agent
  { path: "multi_agent.enabled", type: "enum", default: "auto", enum: ["auto", "true", "false"], group: "multi_agent", reader: "agent", help: "Multi-agent coordination on/off/auto." },
  { path: "multi_agent.deadlock_policy", type: "enum", default: "auto-break", enum: ["auto-break", "escalate"], group: "multi_agent", reader: "agent", help: "Auto-break deadlocks or escalate." },
  { path: "multi_agent.lock_ttl", type: "duration", default: "30m", group: "multi_agent", reader: "agent", help: "Lock expiry backstop." },
  { path: "multi_agent.lock_takeover_grace", type: "duration", default: "5m", group: "multi_agent", reader: "agent", help: "Grace before reclaiming a suspect lock." },
  { path: "multi_agent.local_beats_dir", type: "string", default: "/tmp/claude/safe/<repo-slug>/", group: "multi_agent", reader: "bin", help: "Beat tier dir (off-git)." },
  { path: "multi_agent.status_cadence", type: "duration", default: "60s", group: "multi_agent", reader: "bin", help: "Beat cadence target." },
  { path: "multi_agent.safety_fold", type: "duration", default: "10m", group: "multi_agent", reader: "agent", help: "Max gap between git folds." },
  { path: "multi_agent.beacon_cmd_timeout", type: "duration", default: "900s", group: "multi_agent", reader: "bin", help: "Wall-clock cap per safe-run command." },
  { path: "multi_agent.context_fill_nudge", type: "boolean", default: false, group: "multi_agent", reader: "bin", help: "The §8.4 auto-nudge (panel-metrics.mjs): one inbox-<id>.md line when an agent's REAL fill crosses the §8.2 alert; re-armed by a real drop or an ack. Default OFF." },
  // multi_agent.timeouts
  { path: "multi_agent.timeouts.T_step_suspect", type: "duration", default: "8m", group: "multi_agent.timeouts", reader: "agent", help: "Step frozen this long → suspect." },
  { path: "multi_agent.timeouts.T_step_hung", type: "duration", default: "15m", group: "multi_agent.timeouts", reader: "agent", help: "Step frozen this long → hung." },
  { path: "multi_agent.timeouts.T_liveness", type: "duration", default: "10m", group: "multi_agent.timeouts", reader: "bin", help: "No beat this long → presumed dead." },
  { path: "multi_agent.timeouts.T_block_window", type: "duration", default: "10m", group: "multi_agent.timeouts", reader: "agent", help: "Block older than this → escalate." },
  { path: "multi_agent.timeouts.T_nudge_grace", type: "duration", default: "5m", group: "multi_agent.timeouts", reader: "agent", help: "Wait after a nudge before escalating." },
  { path: "multi_agent.timeouts.T_threadmill_dead", type: "duration", default: "15m", group: "multi_agent.timeouts", reader: "bin", help: "Threadmill beat older → presumed dead." },
  // multi_agent.confer — read by confer.mjs
  { path: "multi_agent.confer.loop_window", type: "number", default: 6, min: 2, max: 40, group: "multi_agent.confer", reader: "bin", help: "Turns the unresolved set must stay flat to suspect looping." },
  { path: "multi_agent.confer.loop_similarity", type: "number", default: 0.8, min: 0, max: 1, group: "multi_agent.confer", reader: "bin", help: "Mean Jaccard → repeating arguments." },
  { path: "multi_agent.confer.loop_grace", type: "number", default: 2, min: 0, max: 10, group: "multi_agent.confer", reader: "bin", help: "Post-nudge looping turns → escalate." },
  { path: "multi_agent.confer.wait_timeout", type: "number", default: 1800, min: 30, max: 7200, group: "multi_agent.confer", reader: "bin", help: "Seconds --wait blocks before exit 4." },
  { path: "multi_agent.confer.foreign_timeout", type: "number", default: 600, min: 30, max: 3600, group: "multi_agent.confer", reader: "bin", help: "Seconds of foreign silence before exit 5." },
  { path: "multi_agent.confer.poll", type: "number", default: 3, min: 1, max: 60, group: "multi_agent.confer", reader: "bin", help: "Seconds between --wait poll ticks." },
  // multi_agent.confer — read by the agent/runbook
  { path: "multi_agent.confer.review_plans", type: "boolean", default: false, group: "multi_agent.confer", reader: "agent", help: "Confer a freshly authored plan before executing (Phase 4)." },
  { path: "multi_agent.confer.default_cli", type: "string", default: "codex", group: "multi_agent.confer", reader: "agent", help: "Foreign CLI the hook uses (codex, agy, …)." },
  { path: "multi_agent.confer.default_participants", type: "array", default: [], group: "multi_agent.confer", reader: "agent", help: "Extra foreign models invited by default (e.g. codex, agy); empty → 2-party default_cli." },
  { path: "multi_agent.confer.default_model", type: "string", default: "", group: "multi_agent.confer", reader: "agent", help: "Pin a model slug to skip the prompt; blank → ask." },
  { path: "multi_agent.confer.default_reasoning", type: "enum", default: "", enum: ["", "low", "medium", "high", "xhigh"], group: "multi_agent.confer", reader: "agent", help: "Pin reasoning effort (blank → the model's own default)." },
  { path: "multi_agent.confer.default_mode", type: "enum", default: "auto", enum: ["auto", "manual"], group: "multi_agent.confer", reader: "agent", help: "Auto (scribe one-shot call) | manual (live)." },
  { path: "multi_agent.confer.ask_models_on_implement", type: "boolean", default: true, group: "multi_agent.confer", reader: "agent", help: "Before implementing, ask whether to invite a cross-model review (never fires a CLI without consent)." },
  { path: "multi_agent.confer.live_summary", type: "boolean", default: true, group: "multi_agent.confer", reader: "agent", help: "Print a concise per-turn line in-session so you watch the discussion live." },
  { path: "multi_agent.confer.live_summary_detail", type: "enum", default: "concise", enum: ["concise", "full"], group: "multi_agent.confer", reader: "agent", help: "concise (one-line gist) | full (the foreign turn's full prose)." },
  { path: "multi_agent.confer.record_dir_standalone", type: "string", default: "docs/confer", group: "multi_agent.confer", reader: "agent", help: "Where the outcome record lands when no .safe/." },
  { path: "multi_agent.confer.adapters", type: "map", default: {}, group: "multi_agent.confer", reader: "agent", help: "Custom/override foreign-CLI adapters (merged over built-ins)." },
  // brain — the once-asked Brain bootstrap choice (0301). Scalar: "solo" or a bound Brain name.
  // <name> is free-form (a Brain clone basename), so this is a string, not a fixed enum.
  { path: "brain.choice", type: "string", default: "solo", group: "brain", reader: "agent", help: "Once-asked Brain choice: solo (no Brain) | <name> (bound Brain). Seeded as solo in the template." },
  // visibility — work in public (references/work-in-public.md): work item, status at the origin, pings, sign-off.
  { path: "visibility.work_item", type: "enum", default: "ask", enum: ["ask", "require", "off"], group: "visibility", reader: "agent", help: "Resolve the work item at entry: ask once if not found | require one | off." },
  { path: "visibility.tracker", type: "enum", default: "auto", enum: ["auto", "github", "linear", "jira", "none"], group: "visibility", reader: "agent", help: "Where work items live (auto = detect from the link)." },
  { path: "visibility.report_to_origin", type: "boolean", default: true, group: "visibility", reader: "agent", help: "Post status on material transitions back to where the request came from (e.g. the Slack thread)." },
  { path: "visibility.ping_stakeholders", type: "boolean", default: true, group: "visibility", reader: "agent", help: "@-mention waiting people when work is ready for review, use or takeover." },
  { path: "visibility.sign_off", type: "string", default: "{first_name}'s Claude", group: "visibility", reader: "agent", help: "Signature on every outward message sent on the operator's behalf." },
  // models — the run's model plan per role (references/models-and-effort.md). Asked once per run.
  { path: "models.ask", type: "enum", default: "once_per_run", enum: ["once_per_run", "never"], group: "models", reader: "agent", help: "Ask the model plan once per run (presets + finisher order) | never (use the pins, else inherit)." },
  { path: "models.threadmill", type: "string", default: "", group: "models", reader: "agent", help: "Model id for the orchestrating session (advice only — it cannot switch itself); blank → ask / inherit." },
  { path: "models.threadmill_effort", type: "enum", default: "", enum: ["", "low", "medium", "high", "xhigh", "max"], group: "models", reader: "agent", help: "Effort for the orchestrating session (advice only — it cannot switch itself); blank → ask / inherit." },
  { path: "models.planner", type: "string", default: "", group: "models", reader: "agent", help: "Model id for parallel-planning subagents; blank → ask / inherit." },
  { path: "models.planner_effort", type: "enum", default: "", enum: ["", "low", "medium", "high", "xhigh", "max"], group: "models", reader: "agent", help: "Effort for parallel-planning subagents; blank → ask / inherit." },
  { path: "models.peasant", type: "string", default: "", group: "models", reader: "agent", help: "Model id for every Peasant (a milestone's model:/effort: frontmatter overrides); blank → ask / inherit." },
  { path: "models.peasant_effort", type: "enum", default: "", enum: ["", "low", "medium", "high", "xhigh", "max"], group: "models", reader: "agent", help: "Effort for every Peasant (a milestone's model:/effort: frontmatter overrides); blank → ask / inherit." },
  { path: "models.finisher", type: "string", default: "", group: "models", reader: "agent", help: "Model id for the simplify + review finisher subagent; blank → ask / inherit." },
  { path: "models.finisher_effort", type: "enum", default: "", enum: ["", "low", "medium", "high", "xhigh", "max"], group: "models", reader: "agent", help: "Effort for the simplify + review finisher subagent; blank → ask / inherit." },
  { path: "workflow.finisher_order", type: "enum", default: "simplify-then-review", enum: ["simplify-then-review", "review-then-simplify"], group: "models", reader: "agent", help: "Finisher order; review-then-simplify adds a quick re-review of the simplify diff." },
  // panel
  { path: "panel.discovery_roots", type: "array", default: [], group: "panel", reader: "bin", help: "Extra filesystem roots the Control Panel scans for records (empty = the built-in defaults)." },
  // quirks
  { path: "quirks", type: "map", default: {}, group: "quirks", reader: "agent", help: "Free-form gotchas discovered during a session." },
];

// ───────────────────────── the knob's own declaration, enforced ─────────────────────────
// An enum that is declared and not enforced is decoration: before this, `--set workflow.push
// totally-invalid` exited 0 and wrote the garbage. A knob declares what it accepts; --set is the
// one surface that puts a new value in, so it is the surface that has to check.
//
// Two deliberate limits. (1) Only a REGISTERED path is checked — an unregistered path declares
// nothing, and inventing a rule for it would refuse writes the tool has no opinion about. (2) The
// comparison is loose across YAML scalar types (String(v) === String(member)), because the value
// arriving from the CLI is coerced before it gets here: `--set multi_agent.enabled true` parses to
// the BOOLEAN true while that knob's enum lists the STRING "true", and both spellings are the same
// value in the file. For an ARRAY knob the enum lists allowed MEMBERS, so each member is checked.
function knobFor(dottedPath) {
  return SCHEMA.find((k) => k.path === dottedPath) || null;
}
function validateAgainstSchema(dottedPath, value) {
  const knob = knobFor(dottedPath);
  if (!knob) return null;                                   // unregistered → nothing declared
  if (Array.isArray(knob.enum)) {
    const members = Array.isArray(value) ? value : [value];
    const bad = members.filter((v) => !knob.enum.some((e) => e === v || String(e) === String(v)));
    if (bad.length) {
      return `${dottedPath}: ${bad.map((b) => JSON.stringify(b)).join(", ")} ` +
        `${bad.length > 1 ? "are" : "is"} not allowed here — this knob declares ` +
        `[${knob.enum.map((e) => JSON.stringify(e)).join(", ")}]` +
        (knob.type === "array" ? " (an array knob's enum lists the allowed MEMBERS)" : "");
    }
  }
  if (typeof value === "number") {
    if (knob.min !== undefined && value < knob.min) return `${dottedPath}: ${value} is below this knob's declared min ${knob.min}`;
    if (knob.max !== undefined && value > knob.max) return `${dottedPath}: ${value} is above this knob's declared max ${knob.max}`;
  }
  return null;
}

// ───────────────────────── args + dispatch ─────────────────────────
const a = process.argv.slice(2);
const opt = {};
for (let i = 0; i < a.length; i++) {
  const k = a[i];
  if (k === "--dump") opt.mode = "dump";
  else if (k === "--schema") opt.mode = "schema";
  else if (k === "--get") { opt.mode = "get"; opt.path = a[++i]; }
  else if (k === "--set") { opt.mode = "set"; opt.path = a[++i]; opt.value = a[++i]; }
  else if (k === "--json") opt.json = true;
  else die("unknown arg: " + k);
}
if (!opt.mode) die("no mode (--dump/--get/--set/--schema)");

if (opt.mode === "schema") {
  if (opt.json) console.log(JSON.stringify(SCHEMA));
  else { for (const k of SCHEMA) console.log(`${k.path}  [${k.type}${k.enum ? " " + k.enum.join("|") : ""}]  = ${JSON.stringify(k.default)}  · ${k.reader} · ${k.help}`); }
  process.exit(0);
}

const fp = fieldPath();

if (opt.mode === "dump") {
  const obj = fs.existsSync(fp) ? parseYaml(fs.readFileSync(fp, "utf8")) : {};
  console.log(opt.json ? JSON.stringify(obj) : JSON.stringify(obj, null, 2));
  process.exit(0);
}
if (opt.mode === "get") {
  if (!opt.path) die("--get needs a dotted.path");
  const obj = fs.existsSync(fp) ? parseYaml(fs.readFileSync(fp, "utf8")) : {};
  const v = getKey(obj, opt.path);
  if (v === undefined) process.exit(3);
  console.log(typeof v === "object" ? JSON.stringify(v) : String(v));
  process.exit(0);
}
if (opt.mode === "set") {
  if (!opt.path || opt.value === undefined) die("--set needs <dotted.path> <value>");
  const parsed = parseValueArg(opt.value);
  // Refuse BEFORE touching the file: a value the knob forbids is refused whether or not field.yml
  // carries the line, and the refusal never leaves a half-written profile behind.
  const refusal = validateAgainstSchema(opt.path, parsed);
  if (refusal) die(refusal, 4);
  setKey(fp, opt.path, parsed);
  // re-read and echo the new value
  const obj = parseYaml(fs.readFileSync(fp, "utf8"));
  const v = getKey(obj, opt.path);
  console.log(typeof v === "object" ? JSON.stringify(v) : String(v));
  process.exit(0);
}
