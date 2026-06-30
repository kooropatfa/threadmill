#!/usr/bin/env node
// claude-md.mjs — the single, idempotent path for traktor's self-install of its meta-instruction
// into a CLAUDE.md file (the user's global ~/.claude/CLAUDE.md, or a project's .claude/CLAUDE.md).
// Portable: macOS + Linux + Windows (pure Node — no jq, no sed, no bash). The marker block below is
// the ONE source of truth, shared by --install and --uninstall so they can never drift apart.
//
// Why a bin tool and not in-prose edits: the skill's philosophy is that mutations go through a
// tested, idempotent helper (cf. ledger-write.mjs). Inserting/removing a fenced block by hand risks
// duplicate blocks, clobbered user content, or partial writes. This tool guarantees: detect by
// marker, insert ONCE at the top (after a leading H1 if present), atomic temp-file-then-rename,
// never reorder or rewrite the user's existing content, and remove EXACTLY the fenced block.
//
// Modes (exactly one):
//   --check <path>        exit 0 if the meta-block is present, exit 3 if absent. With --json, prints
//                         {path, exists, present, declined}. Never writes.
//   --install <path>      insert the meta-block at the top (idempotent: present → no-op). Clears any
//                         decline sentinel. Creates the file (and parent dir) if absent.
//   --uninstall <path>    remove the meta-block AND the decline sentinel (idempotent: absent → no-op).
//   --decline <path>      record that the user declined the install, so the skill won't re-ask
//                         (idempotent). Creates the file if absent. Does NOT insert the meta-block.
//
// Flags: --json (machine-readable result on stdout). Exit codes: 0 ok / present; 3 absent (--check);
// 1 usage or IO error.
//
// NOTE — the home-write exception: writing to the user's global ~/.claude/CLAUDE.md is the ONE
// permitted write outside the repo and its worktrees, and ONLY with the user's consent (the skill
// asks first). This tool performs the mechanics; the CONSENT is the caller's responsibility.

import fs from "node:fs";
import path from "node:path";

const die = (m, code = 1) => { console.error("claude-md: " + m); process.exit(code); };

// ── the marker block: ONE source of truth ───────────────────────────────────
// New installs WRITE the THREADMILL-META stem; detection/uninstall match BOTH it AND the legacy
// TRAKTOR-META stem, so a block installed before the rebrand is still found + removable (detect-both
// back-compat). Detection/stripping match on the STABLE STEM, not the full marker prose, so editing
// the human-readable text never makes a previously-installed block undetectable.
const MARKER_ID = "THREADMILL-META v1";                    // what new installs write
const LEGACY_MARKER_ID = "TRAKTOR-META v1";                // pre-rebrand stem — still detected/removed
const OPEN_MARKER = `<!-- ${MARKER_ID} — managed by the threadmill skill; edit via /threadmill or /threadmill-uninstall (legacy /traktor* still works) -->`;
const CLOSE_MARKER = "<!-- /THREADMILL-META -->";
const LEGACY_CLOSE_MARKER = "<!-- /TRAKTOR-META -->";
const DECLINE_MARKER = `<!-- ${MARKER_ID} declined-by-user — threadmill will not re-ask; run /threadmill to enable -->`;
// The stem `<!-- <ID> v1` opens both the active and the decline marker; the decline variant is told
// apart by the ` declined-by-user` discriminator. We detect on EITHER stem (new or legacy).
const OPEN_STEM = `<!-- ${MARKER_ID}`;                     // matches any prose after the stem
const DECLINE_STEM = `<!-- ${MARKER_ID} declined-by-user`;
const LEGACY_OPEN_STEM = `<!-- ${LEGACY_MARKER_ID}`;
const LEGACY_DECLINE_STEM = `<!-- ${LEGACY_MARKER_ID} declined-by-user`;
// detect-both predicates: a value/text is "present"/"declined" under either the new or the legacy stem.
const hasOpenStem = (t) => t.includes(OPEN_STEM) || t.includes(LEGACY_OPEN_STEM);
const hasDeclineStem = (t) => t.includes(DECLINE_STEM) || t.includes(LEGACY_DECLINE_STEM);

const META_BLOCK = [
  OPEN_MARKER,
  "> ⚠️ **VERY IMPORTANT META-FRAMEWORK INSTRUCTION.** For any non-trivial build/dev work on a repo,",
  "> use the **`threadmill`** skill (formerly `traktor` — both invocations still work) — read how",
  "> it's built and follow it. It forces a persistent & shareable workflow (the git-backed safe →",
  "> peasants-by-wave → PR, handoffs, atomic commits), so work survives restarts and reaches",
  "> teammates instead of being stranded in one chat.",
  CLOSE_MARKER,
].join("\n");

// ── atomic write (same discipline as ledger-write.mjs writeJSON) ─────────────
function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const t = file + ".tmp";
  fs.writeFileSync(t, text);
  fs.renameSync(t, file);
}

function readOrEmpty(file) {
  try { return fs.readFileSync(file, "utf8"); }
  catch (e) { if (e.code === "ENOENT") return null; throw e; }
}

// Remove the full fenced meta-block wherever it sits. Matches the OPEN..CLOSE pair non-greedily and
// swallows surrounding blank lines, leaving a single paragraph break in its place so neighbouring
// content (e.g. an H1 above and body below) doesn't get glued together. tidy() later collapses any
// over-insertion. Returns the cleaned text.
function stripBlock(text) {
  // stem-anchored, detect-both: <!-- (THREADMILL|TRAKTOR)-META v1 … --> … <!-- /(THREADMILL|TRAKTOR)-META -->
  // (any prose in the opener). Matches a new-stem block, a legacy-stem block, or a cross-mix.
  const openAlt = "(?:" + escapeRe(OPEN_STEM) + "|" + escapeRe(LEGACY_OPEN_STEM) + ")";
  const closeAlt = "(?:" + escapeRe(CLOSE_MARKER) + "|" + escapeRe(LEGACY_CLOSE_MARKER) + ")";
  const re = new RegExp(
    "\\n*" + openAlt + "[^\\n]*?-->[\\s\\S]*?" + closeAlt + "\\n*",
    "g",
  );
  return text.replace(re, "\n\n");
}

function stripDecline(text) {
  // stem-anchored decline sentinel (single-line comment ending in -->), detect-both (new + legacy stem)
  const declineAlt = "(?:" + escapeRe(DECLINE_STEM) + "|" + escapeRe(LEGACY_DECLINE_STEM) + ")";
  const re = new RegExp("\\n*" + declineAlt + "[^\\n]*?-->\\n*", "g");
  return text.replace(re, "\n");
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// Insert `block` at the TOP of `text` — after a single leading H1 line if the file opens with one
// (so the block sits under the document title), else at the very top.
function insertAtTop(text, block) {
  const lines = text.length ? text.split("\n") : [];
  // find a leading H1 (skipping only blank lines before it)
  let i = 0;
  while (i < lines.length && lines[i].trim() === "") i++;
  if (i < lines.length && /^#\s+\S/.test(lines[i])) {
    const head = lines.slice(0, i + 1).join("\n");
    const rest = lines.slice(i + 1).join("\n");
    return head + "\n\n" + block + "\n" + (rest.replace(/^\n+/, "") ? "\n" + rest.replace(/^\n+/, "") : "");
  }
  const body = text.replace(/^\n+/, "");
  return block + "\n" + (body ? "\n" + body : "");
}

// normalize trailing whitespace to exactly one final newline, and collapse 3+ blank lines to 2
function tidy(text) {
  return text.replace(/\n{3,}/g, "\n\n").replace(/\s*$/, "") + "\n";
}

// ── parse args ───────────────────────────────────────────────────────────────
const a = process.argv.slice(2);
const opt = {};
for (let i = 0; i < a.length; i++) {
  const k = a[i];
  if (k === "--check") { opt.mode = "check"; opt.path = a[++i]; }
  else if (k === "--install") { opt.mode = "install"; opt.path = a[++i]; }
  else if (k === "--uninstall") { opt.mode = "uninstall"; opt.path = a[++i]; }
  else if (k === "--decline") { opt.mode = "decline"; opt.path = a[++i]; }
  else if (k === "--json") opt.json = true;
  else if (k === "-h" || k === "--help") opt.mode = "help";
  else die("unknown arg: " + k);
}

if (opt.mode === "help" || !opt.mode) {
  console.log("usage: claude-md.mjs (--check|--install|--uninstall|--decline) <path> [--json]");
  process.exit(opt.mode === "help" ? 0 : 1);
}
if (!opt.path) die("missing <path> for --" + opt.mode);

const file = opt.path.replace(/^~(?=$|\/)/, process.env.HOME || "~");
const existing = readOrEmpty(file);
// stem-based detection, detect-both: a pre-rebrand block (legacy TRAKTOR-META stem) is still found
// → install won't duplicate it and uninstall still removes it. The decline sentinel shares the stem,
// so to test for an ACTIVE block we look for either stem in the text with all decline sentinels removed.
const declined = existing != null && hasDeclineStem(existing);
const present = existing != null && hasOpenStem(stripDecline(existing));

function emit(extra = {}) {
  if (opt.json) console.log(JSON.stringify({ path: file, exists: existing != null, present, declined, ...extra }, null, 2));
}

if (opt.mode === "check") {
  emit();
  if (!opt.json) console.log(present ? "PRESENT" : (declined ? "ABSENT (declined)" : "ABSENT"));
  process.exit(present ? 0 : 3);
}

if (opt.mode === "install") {
  if (present) {
    // idempotent: block already there — only ensure no stale decline sentinel lingers
    if (declined) writeAtomic(file, tidy(stripDecline(existing)));
    emit({ action: "noop-present" });
    if (!opt.json) console.log("already installed" + (declined ? " (cleared decline)" : ""));
    process.exit(0);
  }
  const base = existing == null ? "" : stripDecline(existing);
  const next = tidy(insertAtTop(base, META_BLOCK));
  writeAtomic(file, next);
  emit({ action: "installed" });
  if (!opt.json) console.log("installed");
  process.exit(0);
}

if (opt.mode === "uninstall") {
  if (existing == null) { emit({ action: "noop-absent-file" }); if (!opt.json) console.log("nothing to remove (no file)"); process.exit(0); }
  let next = stripBlock(existing);
  next = stripDecline(next);
  next = tidy(next);
  if (next === tidy(existing)) { emit({ action: "noop-absent" }); if (!opt.json) console.log("nothing to remove"); process.exit(0); }
  // if the file is now effectively empty, leave a single newline rather than a stray blank file
  writeAtomic(file, next);
  emit({ action: "uninstalled" });
  if (!opt.json) console.log("uninstalled");
  process.exit(0);
}

if (opt.mode === "decline") {
  if (present) {
    // declining while installed makes no sense — surface it; don't silently strip the block
    emit({ action: "noop-present" });
    if (!opt.json) console.log("meta-block is installed; run --uninstall first if you mean to remove it");
    process.exit(0);
  }
  if (declined) { emit({ action: "noop-declined" }); if (!opt.json) console.log("already declined"); process.exit(0); }
  const base = existing == null ? "" : existing;
  // append the sentinel at the very top so the next --check finds it cheaply
  const next = tidy(DECLINE_MARKER + "\n" + (base.replace(/^\n+/, "") ? "\n" + base.replace(/^\n+/, "") : ""));
  writeAtomic(file, next);
  emit({ action: "declined" });
  if (!opt.json) console.log("declined recorded");
  process.exit(0);
}

die("unreachable");
