#!/usr/bin/env node
// panel-config.mjs — the Control Panel's field.yml read/write bin. Standalone, ZERO deps (Node
// stdlib only: node:fs / node:path / node:os / node:url, plus node:child_process in --selftest,
// which runs the sibling bin's --schema to prove the two schemas still agree). Reads field.yml into JSON, gets/sets values by dotted
// path, and emits the config SCHEMA the Config UI renders from. The whole point of --set is a
// LINE-LEVEL SURGICAL edit: it finds the one line owning the target leaf key (by indentation depth +
// path) and rewrites only the text after `key:` — comments and key order are never disturbed. It
// NEVER re-serializes the file. Swappable later for a Track-A field-config.mjs exposing the SAME CLI,
// so this CLI surface is the firm contract (m1 shells out to it; m5 renders --schema).
//
//   node panel-config.mjs --dump --json                  whole field.yml as a JSON object
//   node panel-config.mjs --get <dotted.path>            value at path (JSON-encoded; null if unset)
//   node panel-config.mjs --set <dotted.path> <value>    surgical line edit; re-reads + prints new value
//   node panel-config.mjs --schema                       the config schema {knobs:[…]} as JSON
//   node panel-config.mjs --selftest                     in-memory PASS/FAIL drill (no file touched)
//
//   --file <path>   override the field.yml path (else env FIELD_YML, else nearest walking up, else ./field.yml)
//
// Value parsing for --set: true/false→bool, numeric→number, [..]/{..}→JSON, else string. Durations
// like 30m / 900s stay strings (not numbers).
//
// --set enforces the knob's OWN declaration: a value outside its enum, or past its min/max, is
// REFUSED and the file is left untouched. An enum that is declared and not enforced is decoration —
// `--set workflow.push totally-invalid` used to exit 0 and write the garbage. Only a REGISTERED path
// is checked (an unregistered one declares nothing); an array knob's enum lists its allowed MEMBERS.
//
// Exit codes, identical to field-config.mjs — the same CLI answering the same question the same way:
//   0 ok · 2 usage · 3 no such line (field.yml missing, or --set on a path the file does not carry,
//   even when that path IS registered) · 4 value refused by the knob's declared enum/min/max.
// (One deliberate difference remains: `--get` on an absent path prints null and exits 0 here, while
// field-config exits 3. The Config UI reads absent-as-null to render a knob's default, so that is a
// UI contract, not schema drift — and the parity gate compares --schema, not --get.)

import { spawnSync } from "node:child_process"; // --selftest only: runs the sibling bin's --schema
import fs from "node:fs";
import path from "node:path";
import os from "node:os"; // (resolution helpers; kept for parity with sibling bins)
import { fileURLToPath } from "node:url";

const die = (m, code = 2) => { console.error("panel-config: " + m); process.exit(code); };

// ───────────────────────────────────────────────────────────────────────────
// A tiny, sufficient YAML reader. field.yml is a constrained subset: 2-space
// nested maps, scalars, inline flow ({}, [], [a, b]), inline `# comments`, no
// block sequences with `- ` (none appear in our schema; arrays are inline flow).
// This is a READER only — writing is the surgical line-edit below, never a dump.
// ───────────────────────────────────────────────────────────────────────────

function stripInlineComment(s) {
  // Remove a trailing `# comment`, but not a `#` inside quotes.
  let inS = false, inD = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'" && !inD) inS = !inS;
    else if (c === '"' && !inS) inD = !inD;
    else if (c === "#" && !inS && !inD) {
      // a comment starts at `#` only when preceded by whitespace or at line start
      if (i === 0 || /\s/.test(s[i - 1])) return s.slice(0, i);
    }
  }
  return s;
}

function parseScalar(raw) {
  let v = raw.trim();
  if (v === "" || v === "~" || v === "null") return null;
  if (v === "true") return true;
  if (v === "false") return false;
  // quoted string → unquote, keep verbatim (durations etc.)
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  // inline flow map / seq → JSON-ish. YAML flow is close enough to JSON for our shapes;
  // first try strict JSON, then a lenient pass that quotes bare keys/words.
  if ((v.startsWith("{") && v.endsWith("}")) || (v.startsWith("[") && v.endsWith("]"))) {
    const parsed = tryFlow(v);
    if (parsed !== undefined) return parsed;
    return v; // give up gracefully, keep raw
  }
  // bare number — but a duration like 30m / 900s / 1.2.3 stays a string
  if (/^-?\d+$/.test(v)) return parseInt(v, 10);
  if (/^-?\d*\.\d+$/.test(v)) return parseFloat(v);
  return v; // bare string (incl. durations 30m/900s, enums, paths)
}

function tryFlow(v) {
  // strict JSON first
  try { return JSON.parse(v); } catch {}
  // lenient: empty flows
  const t = v.trim();
  if (t === "{}") return {};
  if (t === "[]") return [];
  // [a, b, c] of bare scalars
  if (t.startsWith("[") && t.endsWith("]")) {
    const inner = t.slice(1, -1).trim();
    if (inner === "") return [];
    const items = splitTopLevel(inner, ",").map((x) => parseScalar(x));
    return items;
  }
  // {k: v, k2: v2} of bare keys
  if (t.startsWith("{") && t.endsWith("}")) {
    const inner = t.slice(1, -1).trim();
    if (inner === "") return {};
    const obj = {};
    for (const pair of splitTopLevel(inner, ",")) {
      const ci = pair.indexOf(":");
      if (ci < 0) continue;
      const k = pair.slice(0, ci).trim().replace(/^["']|["']$/g, "");
      obj[k] = parseScalar(pair.slice(ci + 1));
    }
    return obj;
  }
  return undefined;
}

function splitTopLevel(s, sep) {
  // split on `sep` but not inside [], {}, "", ''
  const out = [];
  let depth = 0, inS = false, inD = false, cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'" && !inD) inS = !inS;
    else if (c === '"' && !inS) inD = !inD;
    else if (!inS && !inD && (c === "[" || c === "{")) depth++;
    else if (!inS && !inD && (c === "]" || c === "}")) depth--;
    if (c === sep && depth === 0 && !inS && !inD) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  if (cur.trim() !== "" || out.length) out.push(cur);
  return out;
}

// Parse the whole document into a nested object. Indentation = 2 spaces per level
// (we track the actual column of each key and use a stack).
function parseYaml(text) {
  const root = Object.create(null);
  const stack = [{ indent: -1, obj: root }];
  const lines = text.split(/\r?\n/);
  for (let li = 0; li < lines.length; li++) {
    const rawLine = lines[li];
    const noComment = stripInlineComment(rawLine);
    if (noComment.trim() === "") continue;            // blank or comment-only
    if (/^\s*#/.test(rawLine)) continue;              // full-line comment
    const indent = rawLine.length - rawLine.replace(/^\s+/, "").length;
    const m = noComment.match(/^(\s*)([^:]+?):(.*)$/);
    if (!m) continue;                                 // not a key line (shouldn't happen in our subset)
    const key = m[2].trim().replace(/^["']|["']$/g, "");
    const valuePart = m[3];
    // pop stack to the parent at a shallower indent
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack[stack.length - 1].obj;
    if (valuePart.trim() === "") {
      // a nested map opens here
      const child = Object.create(null);
      parent[key] = child;
      stack.push({ indent, obj: child });
    } else {
      parent[key] = parseScalar(valuePart);
    }
  }
  return root;
}

// ───────────────────────────────────────────────────────────────────────────
// Path helpers
// ───────────────────────────────────────────────────────────────────────────
// ── ONE key spelling per knob (rr5 closed the rebrand alias) ───────────────
// rr0's read-both map lived here (a private copy, because this bin has its own reader) so a
// pre-rename field.yml would not silently render defaults in the Config UI. The alias window closed
// with the rest of the mechanical shims: a dotted path now names exactly the line it spells, and a
// path the file does not carry reads null — the same answer as any other absent knob.
function getPath(obj, dotted) {
  const parts = dotted.split(".");
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object" || !(p in cur)) return null;
    cur = cur[p];
  }
  return cur === undefined ? null : cur;
}

// ───────────────────────────────────────────────────────────────────────────
// Surgical --set: walk lines tracking the indent-based path; find the line whose
// leaf key + depth match the target; rewrite ONLY the value text, keeping any
// trailing inline comment. No reordering, no dropping of comments, no re-dump.
// ───────────────────────────────────────────────────────────────────────────
function serializeValue(val, rawArg) {
  // Render a JS value back into a YAML scalar/flow for the value slot.
  if (val === null) return "null";
  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "number") return String(val);
  if (Array.isArray(val) || (typeof val === "object")) return JSON.stringify(val);
  // string: emit bare when it is a "simple" token; quote when it could be
  // misread (has spaces, leading special chars, looks like a number/bool/null).
  const s = String(val);
  const needsQuote =
    s === "" ||
    /^[\s>|&*!%@`,?{}\[\]#"']/.test(s) ||
    /[:#]\s/.test(s) ||
    /\s$/.test(s) ||
    /^(true|false|null|~)$/.test(s) ||
    /^-?\d+(\.\d+)?$/.test(s);
  return needsQuote ? JSON.stringify(s) : s;
}

function setPathSurgical(text, dotted, newValueYaml) {
  const targetParts = dotted.split(".");
  // Split on either EOL style, but remember the file's own newline so a surgical
  // --set rejoins with the SAME ending — a CRLF file stays CRLF (we never convert
  // CRLF→LF and thus never silently touch every line; only the one edited leaf changes).
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const stack = []; // entries: { indent, key }
  for (let li = 0; li < lines.length; li++) {
    const rawLine = lines[li];
    if (/^\s*#/.test(rawLine) || rawLine.trim() === "") continue;
    const noComment = stripInlineComment(rawLine);
    if (noComment.trim() === "") continue;
    const indent = rawLine.length - rawLine.replace(/^\s+/, "").length;
    const m = noComment.match(/^(\s*)([^:]+?):(.*)$/);
    if (!m) continue;
    const key = m[2].trim().replace(/^["']|["']$/g, "");
    // pop to parent
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const curPath = [...stack.map((s) => s.key), key];
    const isThisLineAMap = m[3].trim() === "";
    if (isThisLineAMap) stack.push({ indent, key });

    if (pathsEqual(curPath, targetParts) && !isThisLineAMap) {
      // Found the leaf line. Rebuild it: keep leading whitespace + `key:`,
      // substitute the value, preserve a trailing inline comment if present.
      const leading = rawLine.slice(0, indent);
      const afterColon = rawLine.slice(rawLine.indexOf(":", indent) + 1);
      const comment = extractInlineComment(afterColon);
      const rebuilt = `${leading}${key}: ${newValueYaml}${comment ? "  " + comment : ""}`;
      lines[li] = rebuilt;
      return { text: lines.join(eol), found: true };
    }
  }
  return { text, found: false };
}

function extractInlineComment(afterColon) {
  // Return the `# …` portion (with the leading #) if afterColon has an inline
  // comment outside quotes; else "".
  let inS = false, inD = false;
  for (let i = 0; i < afterColon.length; i++) {
    const c = afterColon[i];
    if (c === "'" && !inD) inS = !inS;
    else if (c === '"' && !inS) inD = !inD;
    else if (c === "#" && !inS && !inD && (i === 0 || /\s/.test(afterColon[i - 1]))) {
      return afterColon.slice(i).trimEnd();
    }
  }
  return "";
}

function pathsEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// ───────────────────────────────────────────────────────────────────────────
// Value-arg parser for --set (per the contract):
//   true/false → bool, numeric → number, [..]/{..} → JSON, durations stay string,
//   else string.
// ───────────────────────────────────────────────────────────────────────────
function parseSetArg(arg) {
  const v = String(arg);
  if (v === "true") return true;
  if (v === "false") return false;
  if (v === "null") return null;
  if ((v.startsWith("[") && v.endsWith("]")) || (v.startsWith("{") && v.endsWith("}"))) {
    const parsed = tryFlow(v);
    return parsed === undefined ? v : parsed;
  }
  // pure integer or float → number; but a duration (digits + trailing letter, e.g. 30m, 900s) stays string
  if (/^-?\d+$/.test(v)) return parseInt(v, 10);
  if (/^-?\d*\.\d+$/.test(v)) return parseFloat(v);
  return v; // string (incl. durations, enums, paths, etc.)
}

// ───────────────────────────────────────────────────────────────────────────
// Path resolution
// ───────────────────────────────────────────────────────────────────────────
function resolveFieldYml(cliFile) {
  if (cliFile) return path.resolve(cliFile);
  if (process.env.FIELD_YML) return path.resolve(process.env.FIELD_YML);
  // walk up from cwd looking for the nearest field.yml
  let dir = process.cwd();
  for (;;) {
    const cand = path.join(dir, "field.yml");
    if (fs.existsSync(cand)) return cand;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.join(process.cwd(), "field.yml"); // fallback (may not exist)
}

// ───────────────────────────────────────────────────────────────────────────
// The config SCHEMA — the single source of truth the Config UI renders from.
// One knob entry per dotted path. Pulled from references/field-yml-schema.md
// (help/enum/min/max) and the milestone contract (groups, basic flags, readers).
//
// ONE schema, two surfaces. field-config.mjs's SCHEMA describes the SAME field.yml, and
// the two were never compared: 63 knobs against 57, nine paths in one and three in the
// other, five group names spelled dotted here and flat there, and `safe.push` — documented
// and live — registered on neither. `--selftest` now carries the parity gate
// (schemaParityFailures below): a knob added on one surface and not the other turns it red, as
// does a shared knob whose type/default/enum/min/max/reader disagrees or a group name spelled two
// ways. Every intentional asymmetry is a NAMED row in PARITY_KNOB_EXCEPTIONS or
// PARITY_FIELD_EXCEPTIONS, never a looser compare.
//
// THE GATE IS THE SINGLE SOURCE — THIS REGISTRY STAYS (backlog 20260812-0100, decided by cs8 in run
// clear-the-shelf). "Remove the parallel registry" was weighed and refused, for reasons that are
// properties of this bin rather than of taste: (1) it is standalone and stdlib-only BY CONTRACT —
// the Control Panel server spawns it for /api/config/{get,set,schema}, and making its schema a
// runtime spawn or import of field-config.mjs couples every Config-UI request to a second bin;
// (2) it carries UI-only data field-config has nowhere to hold (`basic`, and help written as a
// tooltip rather than a terminal row) and one deliberate CLI difference (`--get` absent-as-null,
// exit 0 — a UI contract);
// (3) the drift the ticket measured (12 knobs, both directions) is what the gate now makes
// impossible to land green: `panel-config.mjs --selftest` is one of the five harnesses the
// aggregate `selftest.mjs` runs, and safe-selftest S110-cs8 proves it on copies of the REAL bins —
// a knob on one surface fails and names the knob, the same knob on both passes.
//
// ADDING A KNOB is therefore two rows, one per surface, in the same commit: a `k(path, type,
// default, help, group, reader)` line in buildSchema() below, and the matching
// `{ path, type, default, help, group, reader }` row in field-config.mjs's SCHEMA. Run
// `node panel-config.mjs --selftest`; a red parity line names whatever the two rows disagree on.
//
// Group names are DOTTED (project.stack, multi_agent.confer, …) — the spelling
// safe-selftest S58 pins on field-config's side, so it is the one both can hold.
// ───────────────────────────────────────────────────────────────────────────
const BASIC = new Set([
  "workflow.push", "workflow.promote", "workflow.promote_command", "workflow.pr_gate",
  "notifications.channels", "multi_agent.enabled", "multi_agent.deadlock_policy",
  "project.base_branch", "project.deploy_branch", "project.database.kind",
  "project.database.migrations_serialized", "project.secrets.method",
  "multi_agent.confer.review_plans", "multi_agent.confer.default_cli",
  "multi_agent.confer.default_model", "multi_agent.confer.default_reasoning",
  "multi_agent.confer.default_mode", "threadmill.user_language",
]);

function k(path, type, def, help, group, reader, extra = {}) {
  const entry = { path, type, default: def, help, group, reader, basic: BASIC.has(path) };
  if (extra.enum) entry.enum = extra.enum;
  if (extra.min !== undefined) entry.min = extra.min;
  if (extra.max !== undefined) entry.max = extra.max;
  // order: keep enum/min/max grouped before help for readability of raw JSON, but
  // shape is what matters; reassemble in the canonical key order.
  const ordered = { path: entry.path, type: entry.type, default: entry.default };
  if (entry.enum) ordered.enum = entry.enum;
  if (entry.min !== undefined) ordered.min = entry.min;
  if (entry.max !== undefined) ordered.max = entry.max;
  ordered.help = entry.help;
  ordered.group = entry.group;
  ordered.reader = entry.reader;
  ordered.basic = entry.basic;
  return ordered;
}

function buildSchema() {
  const knobs = [
    // ── meta ──
    k("schema_version", "number", 1, "Profile schema version (bump on breaking field changes).", "meta", "bin"),

    // ── threadmill ──
    k("threadmill.user_language", "enum", "en",
      "Language the Threadmill converses with you in. Work is always done in English (code, commits, safe, plans) — this only changes the language the Threadmill talks to you in.",
      "threadmill", "agent",
      { enum: ["en", "pl"] }),

    // ── workflow ──
    k("workflow.push", "enum", "auto-after-local-green",
      "When to push a feature branch: after local green, only on explicit command, or never.",
      "workflow", "agent",
      { enum: ["auto-after-local-green", "explicit-command", "never"] }),
    k("workflow.promote", "enum", "ask-each-time",
      "How a finished branch reaches the base/deploy target.",
      "workflow", "agent",
      { enum: ["merge-pr-to-base", "merge-to-deploy-branch", "platform-promote", "none", "ask-each-time"] }),
    k("workflow.promote_command", "string", null,
      "Exact command for platform-promote, e.g. \"<deploy-cli> promote <target>\".",
      "workflow", "agent"),
    k("workflow.worktree", "enum", "always",
      "Worktree policy for isolated agent work (default: always).",
      "workflow", "agent",
      { enum: ["always"] }),
    k("workflow.ci_monitoring", "boolean", true,
      "Watch CI after a push and react to its result.",
      "workflow", "agent"),
    k("workflow.pr_gate", "array", [],
      "Optional pre-PR checks to run before a PR is considered done, e.g. [\"/simplify\", \"/code-review\"].",
      "workflow", "agent"),
    k("workflow.commit_granularity", "enum", "per-file",
      "How often a Peasant turns work into a commit: per-file (default \u2014 every file created or finished) | per-unit (one commit per logical change). Asked once in Phase 1.",
      "workflow", "agent",
      { enum: ["per-file", "per-unit"] }),
    k("workflow.ready_gate", "array", [],
      "Human ready-to-build gate: approval tiers that must approve each milestone before its Peasant starts; [] = gate off.",
      "workflow", "bin", { enum: ["engineer", "product"] }),
    k("workflow.profile_committed", "boolean", true,
      "true = field.yml committed (team); false = gitignored (personal).",
      "workflow", "agent"),

    // ── project ──
    k("project.remote", "string", "origin",
      "Git remote to push to (1 remote → use it; many → ask).",
      "project", "agent"),
    k("project.base_branch", "string", "main",
      "The integration branch (git symbolic-ref of remote HEAD).",
      "project", "agent"),
    k("project.deploy_branch", "string", null,
      "Separate deploy branch (e.g. staging) — only if one exists.",
      "project", "agent"),
    k("project.branch_naming", "string", "<type>/<kebab-desc>",
      "Branch-naming convention inferred from history; ask if unclear.",
      "project", "agent"),
    k("project.source_of_truth", "string", null,
      "Optional intake default for a plan's source-of-truth doc (URL/path/link; opaque to tooling); null = unanchored. Seeds the planning index's per-plan binding.",
      "project", "agent"),

    // ── project.stack ──
    k("project.stack.language", "enum", "node",
      "Primary language of the repo (detected from stack markers).",
      "project.stack", "agent",
      { enum: ["node", "ruby", "python", "rust", "go", "other"] }),
    k("project.stack.package_manager", "enum", "npm",
      "Package/dependency manager (matched to the lockfile).",
      "project.stack", "agent",
      { enum: ["npm", "pnpm", "yarn", "bundler", "uv", "poetry", "pip", "cargo", "go", "none"] }),
    k("project.stack.version_manager", "enum", null,
      "Toolchain version manager if present (mise | nvm | rbenv | asdf | null).",
      "project.stack", "agent",
      { enum: ["mise", "nvm", "rbenv", "asdf", null] }),
    k("project.stack.install", "string", null,
      "Install command, e.g. \"npm ci\" (null = nothing to install).",
      "project.stack", "agent"),
    k("project.stack.smoke_test", "string", null,
      "Smallest thing that proves the app boots with deps (+DB).",
      "project.stack", "agent"),
    k("project.stack.lint", "string", null,
      "Lint command (null = no linter configured).",
      "project.stack", "agent"),
    k("project.stack.test", "string", null,
      "Test command for the repo.",
      "project.stack", "agent"),

    // ── project.database ──
    k("project.database.kind", "enum", "none",
      "Database provisioning model for agent worktrees.",
      "project.database", "agent",
      { enum: ["local-per-worktree", "shared", "none"] }),
    k("project.database.engine", "enum", null,
      "Database engine (postgres | mysql | other | null).",
      "project.database", "agent",
      { enum: ["postgres", "mysql", "other", null] }),
    k("project.database.dev_db_name_pattern", "string", null,
      "local-per-worktree only, e.g. \"<repo>_dev_<slug>\".",
      "project.database", "agent"),
    k("project.database.migrations_serialized", "boolean", false,
      "true when shared; the migration lock guards DDL.",
      "project.database", "agent"),

    // ── project.secrets ──
    k("project.secrets.method", "enum", "env_example",
      "How secrets are sourced for the app to boot.",
      "project.secrets", "agent",
      { enum: ["env_example", "gitignored_file", "env_loader", "secrets_manager_cli", "platform_env_pull", "shell_export", "script", "none"] }),
    k("project.secrets.detail", "string", null,
      "Human note on the secrets flow, e.g. \".env.example -> .env.local\".",
      "project.secrets", "agent"),

    // ── notifications ──
    k("notifications.channels", "array", ["agent-session-file"],
      "Channels the user opted into (slack | macos | push | agent-session-file | none).",
      "notifications", "agent",
      { enum: ["slack", "macos", "push", "agent-session-file", "none"] }),

    // ── safe ── the record location + coordination branch a repo DECLARES (decisions
    // 1601/1902). The declaration is one rung of a ladder, never the whole answer:
    // CLI flag → env (SAFE_WORKTREE / SAFE_BRANCH) → these keys → probing. A declaration
    // is not an assertion: declaring a dir the repo does not have is a conflict, not a
    // fallback. (safe.push is documented and live but still unregistered on BOTH bins —
    // pre-existing drift, backlogged by decision 1906, not widened here.)
    k("safe.push", "boolean", false,
      "Mirror every git-tier fold to <remote>/<base_branch> (plain push, never --force). Effective value: SAFE_PUSH env → the beat-tier override file → this key → absent = false. Multi-machine runs REQUIRE it on.",
      "safe", "bin"),
    k("safe.dir", "enum", ".safe",
      "The repo's record directory, declared. Ladder: safe-resolve.mjs --dir \u2192 SAFE_WORKTREE \u2192 this key \u2192 probe. Anything outside the enum reads as unreadable and falls through to the probe.",
      "safe", "bin",
      { enum: [".safe", ".ledger", ".agents-hub"] }),
    k("safe.branch", "string", "safe",
      "The local coordination branch the git tier commits on. Ladder: SAFE_BRANCH \u2192 this key \u2192 the `safe` default; empty/whitespace reads as absent.",
      "safe", "bin"),

    // ── multi_agent ──
    k("multi_agent.enabled", "enum", "auto",
      "Multi-agent mode: auto (on when .safe/ exists) | true | false.",
      "multi_agent", "agent",
      { enum: ["auto", "true", "false"] }),
    k("multi_agent.deadlock_policy", "enum", "auto-break",
      "On a deadlock: auto-break the cycle (and log), or escalate to a human.",
      "multi_agent", "agent",
      { enum: ["auto-break", "escalate"] }),
    k("multi_agent.lock_ttl", "duration", "30m",
      "REQUIRED expiry on every lock (backstop only — liveness does the real detection).",
      "multi_agent", "agent"),
    k("multi_agent.lock_takeover_grace", "duration", "5m",
      "Reclaim gate: state==suspect AND now − suspect_since ≥ this.",
      "multi_agent", "agent"),
    k("multi_agent.local_beats_dir", "string", "/tmp/claude/safe/<repo-slug>/",
      "Beat tier (local, off-git, ephemeral): <id>.jsonl beats, threadmill.jsonl, inbox-<id>.md — never committed.",
      "multi_agent", "bin"),
    k("multi_agent.status_cadence", "duration", "60s",
      "BEAT cadence — local beat lines at step boundaries, ≤60s target. Git folds are NOT on this clock.",
      "multi_agent", "bin"),
    k("multi_agent.safety_fold", "duration", "10m",
      "Max gap between git folds while working — bounds how stale agents/<id>.json and run.json can be.",
      "multi_agent", "agent"),
    k("multi_agent.beacon_cmd_timeout", "duration", "900s",
      "Default wall-clock cap on one foreground command (bin/safe-run.mjs).",
      "multi_agent", "bin"),
    k("multi_agent.context_fill_nudge", "boolean", false,
      "The §8.4 auto-nudge: when an agent's REAL context fill (an explicit --fill — estimates never count) crosses the 75% alert, drop ONE line in its fast lane inbox-<id>.md carrying /threadmill-scr (or /clear per decision 1401-A). One nudge per crossing: re-armed only by a real drop below 75% or an ack. Default OFF.",
      "multi_agent", "bin"),

    // ── multi_agent.timeouts ──
    k("multi_agent.timeouts.T_step_suspect", "duration", "8m",
      "Step frozen this long → suspect.",
      "multi_agent.timeouts", "agent"),
    k("multi_agent.timeouts.T_step_hung", "duration", "15m",
      "Step frozen this long → confirmed hung.",
      "multi_agent.timeouts", "agent"),
    k("multi_agent.timeouts.T_liveness", "duration", "10m",
      "No heartbeat this long (beats are ~1 min) → presumed not-alive.",
      "multi_agent.timeouts", "bin"),
    k("multi_agent.timeouts.T_block_window", "duration", "10m",
      "A legitimate block older than this → escalate the thread/lock (not the peasant).",
      "multi_agent.timeouts", "agent"),
    k("multi_agent.timeouts.T_nudge_grace", "duration", "5m",
      "After a nudge, wait this long for movement before escalating.",
      "multi_agent.timeouts", "agent"),
    k("multi_agent.timeouts.T_threadmill_dead", "duration", "15m",
      "Threadmill beat tail (same-machine) / run.json last_monitor_pass (cross-machine) older than this → presumed dead.",
      "multi_agent.timeouts", "bin"),

    // ── multi_agent.confer ──
    k("multi_agent.confer.loop_window", "number", 6,
      "Participant turns the unresolved set must stay flat to suspect looping (CONFER_LOOP_WINDOW).",
      "multi_agent.confer", "bin",
      { min: 2, max: 40 }),
    k("multi_agent.confer.loop_similarity", "number", 0.8,
      "Mean pairwise Jaccard over turn bodies → repeating arguments (CONFER_LOOP_SIMILARITY).",
      "multi_agent.confer", "bin",
      { min: 0, max: 1 }),
    k("multi_agent.confer.loop_grace", "number", 2,
      "Post-LOOPING-nudge participant turns still looping → escalate (CONFER_LOOP_GRACE).",
      "multi_agent.confer", "bin",
      { min: 0, max: 10 }),
    k("multi_agent.confer.wait_timeout", "number", 1800,
      "Seconds --wait blocks before exit 4 (CONFER_WAIT_TIMEOUT).",
      "multi_agent.confer", "bin",
      { min: 30, max: 7200 }),
    k("multi_agent.confer.foreign_timeout", "number", 600,
      "Seconds of foreign-side silence before --wait exit 5 (CONFER_FOREIGN_SILENT).",
      "multi_agent.confer", "bin",
      { min: 30, max: 3600 }),
    k("multi_agent.confer.poll", "number", 3,
      "Seconds between --wait poll ticks when no file watcher (CONFER_POLL).",
      "multi_agent.confer", "bin",
      { min: 1, max: 60 }),
    k("multi_agent.confer.review_plans", "boolean", false,
      "The thin Threadmill hook: confer a freshly authored plan before executing it. Default OFF.",
      "multi_agent.confer", "agent"),
    k("multi_agent.confer.default_cli", "string", "codex",
      "Which foreign CLI the hook uses (codex verified-headless).",
      "multi_agent.confer", "agent"),
    k("multi_agent.confer.default_participants", "array", [],
      "Extra foreign models invited by default (e.g. [claude, agy]); [] → just the 2-party default_cli.",
      "multi_agent.confer", "agent"),
    k("multi_agent.confer.default_model", "string", "",
      "Pin a model slug (e.g. gpt-5.5) to SKIP the \"which model?\" prompt; blank → ask.",
      "multi_agent.confer", "agent"),
    k("multi_agent.confer.default_reasoning", "enum", "",
      "Pin a reasoning effort to skip that prompt; blank → the model's own default.",
      "multi_agent.confer", "agent",
      { enum: ["", "low", "medium", "high", "xhigh"] }),
    k("multi_agent.confer.default_mode", "enum", "auto",
      "auto (Claude scribes a one-shot codex call/turn) | manual (live).",
      "multi_agent.confer", "agent",
      { enum: ["auto", "manual"] }),
    k("multi_agent.confer.ask_models_on_implement", "boolean", true,
      "Before implementing, ASK whether to invite a cross-model review — never fires a foreign CLI without consent.",
      "multi_agent.confer", "agent"),
    k("multi_agent.confer.live_summary", "boolean", true,
      "Print a concise per-turn line in-session so you watch the discussion live.",
      "multi_agent.confer", "agent"),
    k("multi_agent.confer.live_summary_detail", "enum", "concise",
      "concise (one-line gist) | full (the foreign turn's full prose).",
      "multi_agent.confer", "agent",
      { enum: ["concise", "full"] }),
    k("multi_agent.confer.record_dir_standalone", "string", "docs/confer",
      "Where the agent writes the outcome record when there is no .safe/.",
      "multi_agent.confer", "agent"),
    k("multi_agent.confer.adapters", "map", {},
      "Custom/override foreign-CLI adapters the runbook reads; value {cmd, positional_prompt?, manual_only?, args?[], brief?}.",
      "multi_agent.confer", "agent"),

    // ── brain ──
    k("brain.choice", "string", "solo",
      "Once-asked Brain choice: solo (no Brain) | <name> (a bound Brain's clone basename under ~/.brain/).",
      "brain", "agent"),

    // ── visibility — work in public (references/work-in-public.md) ──
    k("visibility.work_item", "enum", "ask",
      "Resolve the work item at entry: ask once if not found | require one | off.",
      "visibility", "agent",
      { enum: ["ask", "require", "off"] }),
    k("visibility.tracker", "enum", "auto",
      "Where work items live (auto = detect from the link).",
      "visibility", "agent",
      { enum: ["auto", "github", "linear", "jira", "none"] }),
    k("visibility.report_to_origin", "boolean", true,
      "Post status on material transitions back to where the request came from (e.g. the Slack thread).",
      "visibility", "agent"),
    k("visibility.ping_stakeholders", "boolean", true,
      "@-mention waiting people when work is ready for review, use or takeover.",
      "visibility", "agent"),
    k("visibility.sign_off", "string", "{first_name}'s Claude",
      "Signature on every outward message sent on the operator's behalf.",
      "visibility", "agent"),

    // ── models — the run's model plan per role (references/models-and-effort.md) ──
    k("models.ask", "enum", "once_per_run",
      "Ask the model plan once per run (presets + finisher order) | never (use the pins, else inherit).",
      "models", "agent",
      { enum: ["once_per_run", "never"] }),
    k("models.threadmill", "string", "",
      "Model id for the orchestrating session (advice only — it cannot switch itself); blank → ask / inherit.",
      "models", "agent"),
    k("models.threadmill_effort", "enum", "",
      "Effort for the orchestrating session (advice only — it cannot switch itself); blank → ask / inherit.",
      "models", "agent",
      { enum: ["", "low", "medium", "high", "xhigh", "max"] }),
    k("models.planner", "string", "",
      "Model id for parallel-planning subagents; blank → ask / inherit.",
      "models", "agent"),
    k("models.planner_effort", "enum", "",
      "Effort for parallel-planning subagents; blank → ask / inherit.",
      "models", "agent",
      { enum: ["", "low", "medium", "high", "xhigh", "max"] }),
    k("models.peasant", "string", "",
      "Model id for every Peasant (a milestone's model:/effort: frontmatter overrides); blank → ask / inherit.",
      "models", "agent"),
    k("models.peasant_effort", "enum", "",
      "Effort for every Peasant (a milestone's model:/effort: frontmatter overrides); blank → ask / inherit.",
      "models", "agent",
      { enum: ["", "low", "medium", "high", "xhigh", "max"] }),
    k("models.finisher", "string", "",
      "Model id for the simplify + review finisher subagent; blank → ask / inherit.",
      "models", "agent"),
    k("models.finisher_effort", "enum", "",
      "Effort for the simplify + review finisher subagent; blank → ask / inherit.",
      "models", "agent",
      { enum: ["", "low", "medium", "high", "xhigh", "max"] }),
    k("workflow.finisher_order", "enum", "simplify-then-review",
      "Finisher order; review-then-simplify adds a quick re-review of the simplify diff.",
      "models", "agent",
      { enum: ["simplify-then-review", "review-then-simplify"] }),

    // ── panel ──
    k("panel.discovery_roots", "array", [],
      "Extra filesystem roots the Control Panel scans for records (empty = the built-in defaults ~/projects + ~/.superset/worktrees).",
      "panel", "bin"),

    // ── quirks ──
    k("quirks", "map", {},
      "Free-form keyed notes: non-obvious gotchas recorded so the next session handles them; value {[key]: string}.",
      "quirks", "agent"),
  ];
  return { knobs };
}


// ═══════════════════════════════════════════════════════════════════════════════════════════════
// THE PARITY GATE — one schema, two surfaces, and something that notices when they part
//
// field-config.mjs and this bin each described themselves as "the source of truth the Control Panel
// renders from", and nothing ever compared them. Measured before this gate existed: 63 knobs against
// 57, nine paths registered only there and three only here, five group names spelled dotted on one
// side and flat on the other, project.stack.test defaulting to "" against null — and safe.push,
// documented in field-yml-schema.md and live in this repo's own field.yml, registered on NEITHER.
// None of that was a hard bug on any single day. It was drift, and drift is what a gate is for.
//
// What this refuses:
//   • a knob registered on one surface and absent from the other (either direction);
//   • a shared knob whose type, default, enum, min, max or reader disagrees;
//   • a group name spelled differently (project.stack here, stack there);
//   • a knob missing help text on either side;
//   • a NAMED exception that no longer describes reality (a stale excuse is drift too).
//
// EXCEPTIONS ARE DATA, NOT A LOOSER COMPARISON. Every intentional asymmetry is a named row below
// with the reason written out. There is deliberately no "close enough" mode, no field-name pattern,
// no tolerance: if the two surfaces should differ somewhere, that somewhere is named here, one row
// at a time, and the comparison itself stays exact.
// ═══════════════════════════════════════════════════════════════════════════════════════════════

// The fields compared on every shared knob. A field NOT in this list must be named in
// PARITY_FIELD_EXCEPTIONS with its reason — the list and the exceptions together account for every
// field either surface emits, so a newly added field cannot slip through unnoticed.
const PARITY_COMPARED_FIELDS = ["type", "default", "enum", "min", "max", "group", "reader"];

// Fields that exist on one surface only, or are compared for presence rather than value. NAMED,
// with the reason. Anything not listed here and not in PARITY_COMPARED_FIELDS makes the gate fail
// as an unaccounted field.
const PARITY_FIELD_EXCEPTIONS = {
  path: "the identity of the knob — compared as the join key, not as a field.",
  basic: "panel-config ONLY. It is a Config-UI layout hint (which knobs land in the BASIC section); " +
         "field-config is a CLI with no UI section to place a knob in, so there is nothing for it to " +
         "hold. A UI-only field, not a schema disagreement.",
  help: "compared for PRESENCE on both surfaces, never for text. The two write help for different " +
        "readers — a one-line row in a terminal listing vs a tooltip beside a control — and forcing " +
        "the prose to match byte-for-byte would make wording drift look like schema drift.",
};

// Knobs deliberately registered on ONE surface only. Each row names the surface that may carry it
// and why. EMPTY ON PURPOSE, and that emptiness is the point of the reconciliation: every knob one
// bin knew about is now known to both. A row added here must stay true — the gate fails a stale
// exception (one whose knob is present on both surfaces, or on neither) just as loudly as it fails
// an unexplained asymmetry, so this list cannot rot into a list of excuses.
const PARITY_KNOB_EXCEPTIONS = {
  // "some.knob": { surface: "panel", reason: "…" },
};

// The comparison itself. Pure — it takes both knob lists and the exception data and returns the
// failures, so the selftest can drill it on synthetic pairs and prove it actually refuses each
// class rather than merely passing on the real one.
function schemaParityFailures(fieldKnobs, panelKnobs, opts = {}) {
  const compared = opts.comparedFields || PARITY_COMPARED_FIELDS;
  const fieldExceptions = opts.fieldExceptions || PARITY_FIELD_EXCEPTIONS;
  const knobExceptions = opts.knobExceptions || PARITY_KNOB_EXCEPTIONS;
  const fails = [];
  const norm = (v) => JSON.stringify(v === undefined ? null : v);
  const F = new Map(fieldKnobs.map((kn) => [kn.path, kn]));
  const P = new Map(panelKnobs.map((kn) => [kn.path, kn]));

  // ---- 1. every field either surface emits is either compared or named ----
  const accounted = new Set([...compared, ...Object.keys(fieldExceptions)]);
  for (const [surface, list] of [["field-config", fieldKnobs], ["panel-config", panelKnobs]]) {
    for (const kn of list) {
      for (const f of Object.keys(kn)) {
        if (!accounted.has(f)) {
          fails.push(surface + " " + kn.path + ": field \"" + f + "\" is neither compared nor a named " +
            "exception — add it to PARITY_COMPARED_FIELDS or name it in PARITY_FIELD_EXCEPTIONS");
        }
      }
    }
  }

  // ---- 2. one-sided knobs ----
  for (const [path, only] of [...[...F.keys()].filter((p) => !P.has(p)).map((p) => [p, "field-config"]),
                              ...[...P.keys()].filter((p) => !F.has(p)).map((p) => [p, "panel-config"])]) {
    const ex = knobExceptions[path];
    const allowed = only === "field-config" ? "field" : "panel";
    if (ex && ex.surface === allowed) continue;              // named, and it names the right surface
    if (ex) {
      fails.push(path + ": named exception says it lives on " + ex.surface + "-config, but it is " +
        "registered on " + only + " instead");
      continue;
    }
    fails.push(path + ": registered on " + only + " and absent from the other surface. One schema, " +
      "two surfaces — register it on both, or name it in PARITY_KNOB_EXCEPTIONS with the reason");
  }

  // ---- 3. stale exceptions ----
  for (const [path, ex] of Object.entries(knobExceptions)) {
    const onField = F.has(path), onPanel = P.has(path);
    if (onField && onPanel) {
      fails.push(path + ": stale PARITY_KNOB_EXCEPTIONS row — the knob is now on BOTH surfaces, so " +
        "the exception no longer describes anything (" + ex.reason + ")");
    } else if (!onField && !onPanel) {
      fails.push(path + ": stale PARITY_KNOB_EXCEPTIONS row — the knob is registered on NEITHER " +
        "surface (" + ex.reason + ")");
    }
  }

  // ---- 4. shared knobs, field by field ----
  for (const path of [...F.keys()].filter((p) => P.has(p))) {
    const a = F.get(path), b = P.get(path);
    for (const f of compared) {
      if (norm(a[f]) === norm(b[f])) continue;
      if (f === "group") {
        fails.push(path + ": group name spelled two ways — field-config says " + norm(a.group) +
          ", panel-config says " + norm(b.group) + ". One spelling, on both.");
      } else {
        fails.push(path + ": " + f + " disagrees — field-config " + norm(a[f]) + " vs panel-config " + norm(b[f]));
      }
    }
    for (const [surface, kn] of [["field-config", a], ["panel-config", b]]) {
      if (typeof kn.help !== "string" || kn.help.trim() === "") {
        fails.push(path + ": no help text on " + surface + " — a knob the panel renders without a " +
          "description is a knob nobody can safely change");
      }
    }
  }
  return fails;
}

// Read the OTHER surface: run field-config.mjs --schema --json. A sibling that cannot be run is a
// FAILURE, never a skip — "the schemas agree" is a claim, and an unrunnable sibling means nobody
// checked. (--schema touches no file and spawns no git, so this stays hermetic.)
function readFieldConfigSchema() {
  const sibling = path.join(path.dirname(fileURLToPath(import.meta.url)), "field-config.mjs");
  if (!fs.existsSync(sibling)) return { error: "field-config.mjs not found beside this bin (" + sibling + ")" };
  const r = spawnSync(process.execPath, [sibling, "--schema", "--json"], { encoding: "utf8" });
  if (r.error) return { error: "could not run field-config.mjs --schema: " + r.error.message };
  if (r.status !== 0) return { error: "field-config.mjs --schema exited " + r.status + ": " + String(r.stderr || "").trim() };
  try {
    const knobs = JSON.parse(r.stdout);
    if (!Array.isArray(knobs)) return { error: "field-config.mjs --schema did not return an array" };
    return { knobs };
  } catch (e) { return { error: "field-config.mjs --schema is not JSON: " + e.message }; }
}

// ───────────────────────────────────────────────────────────────────────────
// The knob's own declaration, enforced on --set. Mirrors field-config.mjs exactly (same rule, same
// exit 4, same loose scalar comparison): the value from the CLI is coerced before it arrives, so
// `--set multi_agent.enabled true` is the BOOLEAN true against a string "true" enum member, and both
// spell the same line. Only a registered path is checked; an array knob's enum lists its MEMBERS.
// ───────────────────────────────────────────────────────────────────────────
function knobFor(dotted) {
  return buildSchema().knobs.find((kn) => kn.path === dotted) || null;
}
function validateAgainstSchema(dotted, value) {
  const knob = knobFor(dotted);
  if (!knob) return null;                                   // unregistered → nothing declared
  if (Array.isArray(knob.enum)) {
    const members = Array.isArray(value) ? value : [value];
    const bad = members.filter((v) => !knob.enum.some((e) => e === v || String(e) === String(v)));
    if (bad.length) {
      return `${dotted}: ${bad.map((b) => JSON.stringify(b)).join(", ")} ` +
        `${bad.length > 1 ? "are" : "is"} not allowed here — this knob declares ` +
        `[${knob.enum.map((e) => JSON.stringify(e)).join(", ")}]` +
        (knob.type === "array" ? " (an array knob's enum lists the allowed MEMBERS)" : "");
    }
  }
  if (typeof value === "number") {
    if (knob.min !== undefined && value < knob.min) return `${dotted}: ${value} is below this knob's declared min ${knob.min}`;
    if (knob.max !== undefined && value > knob.max) return `${dotted}: ${value} is above this knob's declared max ${knob.max}`;
  }
  return null;
}

// ───────────────────────────────────────────────────────────────────────────
// Self-test (in-memory; touches no file). Run with --selftest.
// ───────────────────────────────────────────────────────────────────────────
function selftest() {
  let fails = 0;
  const ok = (cond, msg) => { if (cond) console.log("  PASS " + msg); else { console.error("  FAIL " + msg); fails++; } };
  const sample = [
    "schema_version: 1",
    "",
    "workflow:",
    "  push:    auto-after-local-green        # autonomous mode comment",
    "  pr_gate: [\"/simplify\", \"/code-review\"] # user requirement",
    "  promote_command: null",
    "multi_agent:",
    "  confer:",
    "    loop_window: 6",
    "    default_model: \"\"",
    "    adapters: {}",
    "quirks: {}",
  ].join("\n");

  const parsed = parseYaml(sample);
  ok(parsed.schema_version === 1, "schema_version parses to number 1");
  ok(parsed.workflow.push === "auto-after-local-green", "nested enum value");
  ok(Array.isArray(parsed.workflow.pr_gate) && parsed.workflow.pr_gate[0] === "/simplify", "inline array value");
  ok(parsed.workflow.promote_command === null, "null scalar");
  ok(parsed.multi_agent.confer.loop_window === 6, "deeply nested number");
  ok(parsed.multi_agent.confer.default_model === "", "empty quoted string");
  ok(JSON.stringify(parsed.multi_agent.confer.adapters) === "{}", "empty flow map");

  // surgical set preserves the comment + the rest of the line structure
  const r1 = setPathSurgical(sample, "workflow.push", serializeValue("explicit-command"));
  ok(r1.found, "set found workflow.push");
  ok(r1.text.includes("push: explicit-command        # autonomous mode comment") ||
     /push: explicit-command\s+# autonomous mode comment/.test(r1.text), "comment preserved on set");
  ok(r1.text.split("\n").length === sample.split("\n").length, "no lines added/removed");
  // only one line differs
  const da = sample.split("\n"), db = r1.text.split("\n");
  let diffCount = 0; for (let i = 0; i < da.length; i++) if (da[i] !== db[i]) diffCount++;
  ok(diffCount === 1, "exactly one line changed on set");

  // set a deeper number
  const r2 = setPathSurgical(sample, "multi_agent.confer.loop_window", serializeValue(12));
  ok(r2.found && /loop_window: 12/.test(r2.text), "set deep nested number");

  // value parsing
  ok(parseSetArg("true") === true, "parse true→bool");
  ok(parseSetArg("42") === 42, "parse 42→number");
  ok(parseSetArg("30m") === "30m", "parse 30m→string (duration stays string)");
  ok(parseSetArg("900s") === "900s", "parse 900s→string (duration stays string)");
  ok(JSON.stringify(parseSetArg("[\"a\",\"b\"]")) === '["a","b"]', "parse JSON array");
  ok(parseSetArg("hello world").length === 11, "parse bare string");

  // schema sanity
  const sch = buildSchema();
  // Window widened 55..58 → 65..69 by cb3, deliberately: the parity reconciliation registered the
  // nine knobs only field-config carried (multi_agent.local_beats_dir / status_cadence /
  // safety_fold, timeouts.T_threadmill_dead, confer.default_participants /
  // ask_models_on_implement / live_summary / live_summary_detail, brain.choice) plus safe.push,
  // which was documented and live and registered on NEITHER surface — 57 → 67. The window stays
  // ±2 around the real count on purpose: it catches an accidental deletion or a duplicated block
  // without turning every deliberate addition red. It is NOT the parity gate — schemaParityFailures below
  // is what makes a one-sided addition fail, and this bound only notices gross damage.
  // Re-centred 65..69 → 66..70 by cs9 for the one knob it registers on both surfaces
  // (multi_agent.context_fill_nudge, 67 → 68), keeping the ±2 the paragraph above promises.
  ok(sch.knobs.length >= 80 && sch.knobs.length <= 84, "schema has ~82 knobs (" + sch.knobs.length + ")");
  ok(sch.knobs.every((kn) => kn.path && kn.type && "default" in kn && kn.help && kn.group && kn.reader && "basic" in kn),
     "every knob has the required fields");
  ok(sch.knobs.filter((kn) => kn.basic).length === 18, "exactly 18 basic knobs (" + sch.knobs.filter((kn) => kn.basic).length + ")");


  // ── THE PARITY GATE ──────────────────────────────────────────────────────────────────────────
  // First the comparator is DRILLED: a gate nobody has watched refuse anything is a gate nobody
  // should trust. Each drill mutates one field of a synthetic pair and demands exactly one failure
  // naming that class — so a comparator that silently returns [] can never pass this selftest.
  const baseKnobs = () => ([
    { path: "g.one", type: "string", default: null, group: "g", reader: "bin", help: "h" },
    { path: "g.two", type: "enum", default: "x", enum: ["x", "y"], min: 1, max: 9, group: "g", reader: "agent", help: "h" },
  ]);
  const noKnobExceptions = { knobExceptions: {} };
  const drill = (label, mutate, expect, opts = noKnobExceptions) => {
    const f = baseKnobs(), p = baseKnobs();
    mutate(f, p);
    const out = schemaParityFailures(f, p, opts);
    const hit = out.length === 1 && out[0].includes(expect);
    ok(hit, "parity gate refuses " + label + (hit ? "" : " — got " + JSON.stringify(out)));
  };

  ok(schemaParityFailures(baseKnobs(), baseKnobs(), noKnobExceptions).length === 0,
     "parity gate passes an identical pair");
  drill("a knob only field-config registers", (f) => { f.push({ path: "g.three", type: "string", default: null, group: "g", reader: "bin", help: "h" }); },
        "registered on field-config and absent from the other surface");
  drill("a knob only panel-config registers", (f, p) => { p.push({ path: "g.three", type: "string", default: null, group: "g", reader: "bin", help: "h" }); },
        "registered on panel-config and absent from the other surface");
  drill("a type that disagrees", (f, p) => { p[0].type = "number"; }, "type disagrees");
  drill("a default that disagrees", (f, p) => { p[0].default = ""; }, "default disagrees");
  drill("an enum that disagrees", (f, p) => { p[1].enum = ["x", "y", "z"]; }, "enum disagrees");
  drill("a min that disagrees", (f, p) => { p[1].min = 2; }, "min disagrees");
  drill("a max that disagrees", (f, p) => { p[1].max = 40; }, "max disagrees");
  drill("a reader that disagrees", (f, p) => { p[0].reader = "agent"; }, "reader disagrees");
  drill("a group name spelled two ways", (f, p) => { p[0].group = "g.dotted"; }, "group name spelled two ways");
  drill("a knob with no help text", (f, p) => { p[0].help = "   "; }, "no help text on panel-config");
  drill("a field that is neither compared nor named", (f, p) => { p[0].surprise = 1; },
        'field "surprise" is neither compared nor a named exception');

  // The exception mechanism itself: it suppresses EXACTLY the knob it names, on EXACTLY the surface
  // it names, and it rots loudly. (PARITY_KNOB_EXCEPTIONS ships empty — this proves the mechanism
  // works before anyone needs to add a row to it.)
  {
    const f = baseKnobs(), p = baseKnobs();
    p.push({ path: "g.panelonly", type: "string", default: null, group: "g", reader: "bin", help: "h" });
    const ex = { "g.panelonly": { surface: "panel", reason: "a drill" } };
    ok(schemaParityFailures(f, p, { knobExceptions: ex }).length === 0,
       "a NAMED exception suppresses the one-sided knob it names");
    const wrong = schemaParityFailures(f, p, { knobExceptions: { "g.panelonly": { surface: "field", reason: "a drill" } } });
    ok(wrong.length === 1 && wrong[0].includes("but it is registered on panel-config"),
       "…and refuses it when the exception names the WRONG surface");
    f.push({ path: "g.fieldonly", type: "string", default: null, group: "g", reader: "bin", help: "h" });
    const still = schemaParityFailures(f, p, { knobExceptions: ex });
    ok(still.length === 1 && still[0].includes("g.fieldonly"),
       "…and suppresses ONLY that knob — a second one-sided knob still fails");
  }
  {
    const stale = schemaParityFailures(baseKnobs(), baseKnobs(), { knobExceptions: { "g.one": { surface: "panel", reason: "a drill" } } });
    ok(stale.length === 1 && stale[0].includes("stale") && stale[0].includes("BOTH surfaces"),
       "parity gate refuses a stale exception whose knob is on both surfaces");
    const ghost = schemaParityFailures(baseKnobs(), baseKnobs(), { knobExceptions: { "g.gone": { surface: "panel", reason: "a drill" } } });
    ok(ghost.length === 1 && ghost[0].includes("registered on NEITHER"),
       "…and one whose knob is on neither");
  }

  // Now the real thing: this bin's schema against field-config.mjs's, through the same comparator
  // and the shipped exception data.
  const other = readFieldConfigSchema();
  ok(!other.error, "field-config.mjs answers --schema" + (other.error ? " — " + other.error : ""));
  if (!other.error) {
    ok(other.knobs.length === sch.knobs.length,
       "both surfaces register the same number of knobs (field-config " + other.knobs.length +
       " · panel-config " + sch.knobs.length + ")");
    const parityFails = schemaParityFailures(other.knobs, sch.knobs);
    if (parityFails.length) for (const pf of parityFails) ok(false, "PARITY: " + pf);
    else ok(true, "one schema, two surfaces: all " + sch.knobs.length + " knobs agree on path, type, " +
                  "default, enum, min, max, group and reader (help present on both)");
  }

  if (fails) { console.error(`\nselftest: ${fails} FAIL`); process.exit(1); }
  console.log("\nselftest: all PASS");
  process.exit(0);
}

// ───────────────────────────────────────────────────────────────────────────
// CLI
// ───────────────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const opt = { mode: null, json: false, file: null, args: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--dump") opt.mode = "dump";
  else if (a === "--get") { opt.mode = "get"; opt.args.push(argv[++i]); }
  else if (a === "--set") { opt.mode = "set"; opt.args.push(argv[++i], argv[++i]); }
  else if (a === "--schema") opt.mode = "schema";
  else if (a === "--selftest") opt.mode = "selftest";
  else if (a === "--json") opt.json = true;
  else if (a === "--file") opt.file = argv[++i];
  else die("unknown arg: " + a);
}
if (!opt.mode) die("no mode (--dump --json | --get <path> | --set <path> <value> | --schema | --selftest)");

if (opt.mode === "selftest") selftest();

if (opt.mode === "schema") {
  process.stdout.write(JSON.stringify(buildSchema(), null, 2) + "\n");
  process.exit(0);
}

const fieldPath = resolveFieldYml(opt.file);

function readDoc() {
  if (!fs.existsSync(fieldPath)) return { text: "", obj: {} };
  let text;
  try { text = fs.readFileSync(fieldPath, "utf8"); }
  catch (e) { die("cannot read " + fieldPath + ": " + e.message); }
  let obj;
  try { obj = parseYaml(text); }
  catch (e) { die("parse failed for " + fieldPath + ": " + e.message); }
  return { text, obj };
}

if (opt.mode === "dump") {
  const { obj } = readDoc();
  process.stdout.write(JSON.stringify(obj, null, opt.json ? 2 : 0) + "\n");
  process.exit(0);
}

if (opt.mode === "get") {
  const dotted = opt.args[0];
  if (!dotted) die("--get needs a <dotted.path>");
  const { obj } = readDoc();
  const val = getPath(obj, dotted);
  process.stdout.write(JSON.stringify(val) + "\n");
  process.exit(0);
}

if (opt.mode === "set") {
  const dotted = opt.args[0];
  const rawValue = opt.args[1];
  if (!dotted || rawValue === undefined) die("--set needs <dotted.path> <value>");
  const parsedValue = parseSetArg(rawValue);
  // Refuse BEFORE touching the file, exactly as field-config does: a value the knob forbids is
  // refused whether or not field.yml carries the line, and never leaves a half-written profile.
  const refusal = validateAgainstSchema(dotted, parsedValue);
  if (refusal) die(refusal, 4);
  if (!fs.existsSync(fieldPath)) die("cannot --set: no field.yml at " + fieldPath, 3);
  const { text } = readDoc();
  const yamlValue = serializeValue(parsedValue, rawValue);
  // One spelling (rr5): --set edits the line the path names, in place, or reports it missing.
  // Exit 3, the same answer field-config gives for the same situation — "no such line", which is
  // NOT the same answer as "no such knob" and must not be confusable with a usage error.
  const res = setPathSurgical(text, dotted, yamlValue);
  if (!res || !res.found) die("no such line (and auto-create of new paths is intentionally unsupported): " + dotted, 3);
  try { fs.writeFileSync(fieldPath, res.text); }
  catch (e) { die("cannot write " + fieldPath + ": " + e.message); }
  // re-read and print the new value (proving the edit round-trips through the parser)
  const after = parseYaml(fs.readFileSync(fieldPath, "utf8"));
  process.stdout.write(JSON.stringify(getPath(after, dotted)) + "\n");
  process.exit(0);
}

die("unhandled mode: " + opt.mode);
