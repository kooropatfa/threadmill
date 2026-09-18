#!/usr/bin/env node
// claude-md.mjs — the single, idempotent path for Threadmill's self-install of its meta-instruction
// into a CLAUDE.md file (the user's global ~/.claude/CLAUDE.md, or a project's .claude/CLAUDE.md).
// Portable: macOS + Linux + Windows (pure Node — no jq, no sed, no bash). The marker block below is
// the ONE source of truth, shared by --install and --uninstall so they can never drift apart.
//
// Why a bin tool and not in-prose edits: the skill's philosophy is that mutations go through a
// tested, idempotent helper (cf. safe-write.mjs). Inserting/removing a fenced block by hand risks
// duplicate blocks, clobbered user content, or partial writes. This tool guarantees: detect by
// marker, insert ONCE at the top (after a leading H1 if present), atomic temp-file-then-rename,
// never reorder or rewrite the user's existing content, and remove EXACTLY the fenced block.
//
// Modes (exactly one):
//   --check <path>        exit 0 if the meta-block is present, exit 3 if absent. With --json, prints
//                         {path, exists, present, declined}. Never writes.
//   --install <path>      insert the meta-block at the top (idempotent: present → no-op). REPLACES a
//                         pre-rebrand block rather than appending beside it. Clears any decline
//                         sentinel. Creates the file (and parent dir) if absent.
//   --uninstall <path>    remove the meta-block (pre-rebrand one included) AND the decline sentinel
//                         (idempotent: absent → no-op).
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
// ONE stem is ever WRITTEN — THREADMILL-META. The pre-rebrand stem is READ, and only so that a block
// installed before the rebrand can be REPLACED by the canonical one. That distinction is the whole
// design, and it is not a compat alias: an alias would let the old name keep working forever, which
// the R5 split killed; a MIGRATION READ finds legacy state, converts it once, and then the state is
// gone. `tz3` kept `tools/migrate-legacy-orch-artifacts.mjs` on exactly that reasoning and then
// deleted this one, on an inventory of a SINGLE machine — the operator's. This skill ships to other
// machines through install.sh and the plugin marketplace, and on any CLAUDE.md written by a
// pre-rebrand install the deletion made `--check` report ABSENT (so the boot step re-asks a user who
// already said yes), `--install` append a SECOND block beside the first, and `--uninstall` leave the
// old one behind. That is corruption of a file the USER owns, so the read is back. Pinned by S54b,
// whose last leg asserts the retired stem appears in nothing this tool writes.
//
// Detection/stripping match on the STABLE STEM, not the full marker prose, so editing the
// human-readable text never makes a previously-installed block undetectable.
const MARKER_ID = "THREADMILL-META v1";                    // what installs write — the ONLY written stem
const LEGACY_MARKER_ID = "TRAKTOR-META v1";                // pre-rebrand stem — read + replaced, never written
const OPEN_MARKER = `<!-- ${MARKER_ID} — managed by the threadmill skill; edit via /threadmill or /threadmill-uninstall -->`;
const CLOSE_MARKER = "<!-- /THREADMILL-META -->";
const LEGACY_CLOSE_MARKER = "<!-- /TRAKTOR-META -->";
const DECLINE_MARKER = `<!-- ${MARKER_ID} declined-by-user — threadmill will not re-ask; run /threadmill to enable -->`;
// The stem `<!-- <ID> v1` opens both the active and the decline marker; the decline variant is told
// apart by the ` declined-by-user` discriminator. Each predicate reads EITHER stem.
const OPEN_STEM = `<!-- ${MARKER_ID}`;                     // matches any prose after the stem
const DECLINE_STEM = `<!-- ${MARKER_ID} declined-by-user`;
const LEGACY_OPEN_STEM = `<!-- ${LEGACY_MARKER_ID}`;
const LEGACY_DECLINE_STEM = `<!-- ${LEGACY_MARKER_ID} declined-by-user`;
const hasOpenStem = (t) => t.includes(OPEN_STEM) || t.includes(LEGACY_OPEN_STEM);
const hasDeclineStem = (t) => t.includes(DECLINE_STEM) || t.includes(LEGACY_DECLINE_STEM);
// Any pre-rebrand marker at all — one predicate covers both, because the decline sentinel's stem
// IS the block opener's stem plus a discriminator.
const hasLegacyStem = (t) => t.includes(LEGACY_OPEN_STEM);

const META_BLOCK = [
  OPEN_MARKER,
  "> ⚠️ **VERY IMPORTANT META-FRAMEWORK INSTRUCTION.** For any non-trivial build/dev work on a repo,",
  "> use the **`threadmill`** skill — read how",
  "> it's built and follow it. It forces a persistent & shareable workflow (the git-backed safe →",
  "> peasants-by-wave → PR, handoffs, atomic commits), so work survives restarts and reaches",
  "> teammates instead of being stranded in one chat.",
  CLOSE_MARKER,
].join("\n");

// ── atomic write (same discipline as safe-write.mjs writeJSON) ─────────────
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
  // stem-anchored: <!-- (THREADMILL|TRAKTOR)-META v1 … --> … <!-- /(THREADMILL|TRAKTOR)-META -->
  // (any prose in the opener). Matches a canonical block, a pre-rebrand one, or a cross-mix — the
  // legacy alternation is the removal half of the migration read.
  //
  // THE OPENER MUST REFUSE A DECLINE SENTINEL, and this is not a nicety — it is the difference
  // between stripping a block and eating the user's file. The sentinel's stem IS the block opener's
  // stem plus a discriminator, so an unanchored opener matches a SENTINEL too, and `[\s\S]*?` then
  // runs from that sentinel to the next close marker, deleting every line in between.
  //
  // The file that triggers it is one the SHIPPED tool produced: --decline on a CLAUDE.md that already
  // carried a pre-rebrand block wrote the canonical sentinel ABOVE the block (the detection-less
  // version could not see the block, so `present` was false). A later --install then matched sentinel
  // → …user's H1 and prose… → `<!-- /TRAKTOR-META -->` and threw the middle away. Pinned by S52b.
  // THE BODY MUST REFUSE A NESTED OPENER. Lazy is not enough: `[\s\S]*?` will happily run PAST another
  // opening fence to reach the first closer it can find. So an ORPHANED opener (one whose own closer
  // was deleted) paired with the NEXT block's closing fence and deleted everything in between — the
  // user's own prose included, silently, exit 0, on both write paths.
  //
  // This is the sibling of the decline-sentinel bug above, and it is the same shape the retired
  // runbook produced: "delete the two fence lines by hand", done imperfectly so one survives, then a
  // re-install. The tempered body below cannot cross an opener, so an orphan never reaches a foreign
  // closer; it falls through to `stripOrphanFences`, which removes the LINE and nothing else.
  const body = "(?:(?!" + OPEN_FENCE + ")[\\s\\S])*?";
  return text.replace(new RegExp("\\n*" + OPEN_FENCE + body + CLOSE_FENCE + "\\n*", "g"), "\n\n");
}

// A managed fence line with NO PARTNER. `stripBlock` only ever removes a matched pair, and detection
// (`hasOpenStem`) only ever needs an opener — so a file whose block was half-deleted by hand sat in a
// state the tool could see but not clean: `--check` said PRESENT, `--uninstall` said "nothing to
// remove" and exited 0, and the next `--check` STILL said PRESENT. That last step is the read-back
// assertion threadmill-uninstall's runbook tells the agent to make, so the uninstall reported success
// and failed its own verification. `--install` was worse: it left the orphan sitting beside the newly
// written canonical block — a second block beside the first, which is the corruption this milestone
// exists to prevent — and, because `legacy` stayed true forever, rewrote the user's file on every
// boot instead of being idempotent.
//
// The half-done hand edit is not hypothetical: it is what the retired runbook ASKED users to do
// ("the two fence lines are plain Markdown and the user deletes them by hand").
//
// ONLY THE FENCE LINE GOES. Where an orphaned opener's prose ends is unknowable — the closing fence
// was the only thing that said so — and deleting a span we cannot attribute is exactly how a tool
// eats a file its user owns. The orphaned meta-prose is left as the plain Markdown it now is.
function stripOrphanFences(text) {
  return text
    .replace(new RegExp("\\n*" + OPEN_FENCE + "\\n*", "g"), "\n\n")
    .replace(new RegExp("\\n*" + CLOSE_FENCE + "\\n*", "g"), "\n\n");
}

function stripDecline(text) {
  // stem-anchored decline sentinel (single-line comment ending in -->), either stem
  const re = new RegExp("\\n*" + alt(DECLINE_STEM, LEGACY_DECLINE_STEM) + "[^\\n]*?-->\\n*", "g");
  return text.replace(re, "\n");
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
// The discriminator that tells a decline sentinel from a block opener, as a negative lookahead. Built
// from the constants themselves, so renaming it moves every stripper at once.
const NOT_DECLINE = "(?!" + escapeRe(DECLINE_STEM.slice(OPEN_STEM.length)) + ")";
// One escaped alternation of literals — the canonical marker and the pre-rebrand one it migrates.
const alt = (...lits) => "(?:" + lits.map(escapeRe).join("|") + ")";

// WHAT A MANAGED FENCE IS, defined once because TWO strippers have to agree on it: `stripBlock`
// removes a matched pair, `stripOrphanFences` removes whichever half is left over. If their idea of
// an opener ever drifted apart, a fence would be visible to one and invisible to the other — which is
// exactly the defect S52c exists for, wearing a different costume. Sharing the definition makes that
// divergence unexpressible rather than merely unlikely.
// The `-->` terminator is NOT required, and that is the point. Requiring it made this a THIRD
// definition of an opener, looser in detection (`hasOpenStem` is a bare substring test) than in
// removal — so a fence line that lost its terminator in the same hand edit this guard is about
// (`<!-- TRAKTOR-META v1 — managed by the traktor skill`, no `-->`) was PRESENT to --check and
// invisible to both strippers: --uninstall printed "nothing to remove", exit 0, and the read-back
// --check the uninstall runbook mandates still said PRESENT. The sibling costume, one level over.
// An opener is now the stem plus the REST OF ITS LINE, which is what detection already believed.
const OPEN_FENCE = alt(OPEN_STEM, LEGACY_OPEN_STEM) + NOT_DECLINE + "[^\\n]*";
const CLOSE_FENCE = alt(CLOSE_MARKER, LEGACY_CLOSE_MARKER);

// Insert `block` at the TOP of `text` — after a single leading H1 line if the file opens with one
// (so the block sits under the document title), else at the very top.
function insertAtTop(text, block) {
  // Leading blank lines are NOT this function's problem: tidy() strips them for every write path, so
  // the H1 search below may fold anything above the title into `head` and let tidy clear it.
  // Normalizing here as well would be the same fix at a level that covers only --install.
  const lines = text.length ? text.split("\n") : [];
  // find a leading H1 (skipping only blank lines before it)
  let i = 0;
  while (i < lines.length && lines[i].trim() === "") i++;
  if (i < lines.length && /^#\s+\S/.test(lines[i])) {
    const head = lines.slice(0, i + 1).join("\n");
    const rest = lines.slice(i + 1).join("\n").replace(/^\n+/, "");
    return head + "\n\n" + block + "\n" + (rest ? "\n" + rest : "");
  }
  return block + "\n" + (text ? "\n" + text : "");
}

// Normalize the EDGES of a managed write: no leading blank lines, no run of 3+ blank lines inside,
// exactly one final newline.
//
// The head strip lives HERE, and here is the only level that is not a bandaid. tidy() is the single
// funnel all four write paths pass through (--install, --uninstall, --decline, and the decline-clear
// in the install branch); every shallower home fixes one path and lets the next regress — which had
// already happened. --uninstall was the proof: stripping a block that sat at the very TOP of a file
// with NO leading H1 leaves "\n\n" behind, and that reached the user's CLAUDE.md as two blank lines,
// once per install/uninstall cycle. S52 and S54b both used an H1-led fixture, so nothing caught it.
//
// `^\n+` and deliberately NOT `^(?:[ \t]*\n)+`: the rule is that this tool removes only what it
// ADDED. A first line of spaces or tabs is the USER's, and a file carrying one round-trips clean
// today — widening the class to "looks blank" would silently delete it. The blank lines a strip
// leaves behind are ours, and they are pure newlines.
function tidy(text) {
  return text.replace(/^\n+/, "").replace(/\n{3,}/g, "\n\n").replace(/\s*$/, "") + "\n";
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
// stem-based detection, EITHER stem (the header says what that buys). The decline sentinel shares
// the block's stem, so to test for an ACTIVE block we look for a stem in the text with all decline
// sentinels removed.
const declined = existing != null && hasDeclineStem(existing);
// PRESENT MEANS A MATCHED BLOCK, not a stem. `hasOpenStem` is a bare substring test, so it was true
// of a bare orphaned opener with no closer — and `--check` therefore reported PRESENT (exit 0) for a
// file carrying only debris. The boot step reads exit 0 as "already installed, do nothing"
// (references/safe-protocol.md Phase 0 step 1a), so a user whose CLAUDE.md had a half-deleted fence
// never got the meta-block back, and `--install` — the path that now REPAIRS exactly that file — was
// never reached. The repair existed and was unreachable.
//
// A matched pair is the only thing `--uninstall` can remove and the only thing that makes "already
// installed" true, so it is what every surface here now means by present. This is also the single
// definition the install branch reports on, rather than a second copy of the same predicate.
const present = existing != null && stripBlock(existing) !== existing;
// Is there anything pre-rebrand here at all — block or sentinel — for --install to convert?
const legacy = existing != null && hasLegacyStem(existing);

function emit(extra = {}) {
  if (opt.json) console.log(JSON.stringify({ path: file, exists: existing != null, present, declined, ...extra }, null, 2));
}

if (opt.mode === "check") {
  emit();
  if (!opt.json) console.log(present ? "PRESENT" : (declined ? "ABSENT (declined)" : "ABSENT"));
  process.exit(present ? 0 : 3);
}

if (opt.mode === "install") {
  // Strip every marker flavour, then insert the canonical block. That ORDER is the repair for a file
  // carrying both flavours at once — the damage a run of the detection-less version did to a machine
  // that had a pre-rebrand block.
  const base = existing == null ? "" : stripOrphanFences(stripDecline(stripBlock(existing)));
  const next = tidy(insertAtTop(base, META_BLOCK));
  // IDEMPOTENCE BY CONSTRUCTION: compute the canonical form first, write only if it differs. The old
  // guard asked `present && !legacy` and returned early on ANY active canonical block, so debris
  // sitting BESIDE a correct block was never repaired — and the debris a future install can actually
  // produce is canonical-stemmed, since canonical is now the only stem this tool writes. Comparing
  // the canonical form cannot miss a case the way a hand-listed condition can.
  if (existing != null && next === tidy(existing)) {
    emit({ action: "noop-present" });
    if (!opt.json) console.log("already installed");
    process.exit(0);
  }
  writeAtomic(file, next);
  // The JSON surface says the same thing as the line below it: `repaired` when the block was already
  // here and something beside it changed, `installed` when the block is new. ONE predicate, `present`,
  // because two copies of it is precisely how two surfaces drift apart.
  emit({ action: legacy ? "migrated" : present ? "repaired" : "installed" });
  // Which pre-rebrand shape was actually here: a managed BLOCK (replaced) or a lone decline sentinel
  // (merely cleared)? Ask about the LEGACY stem, with the sentinels removed so only a block answers.
  //
  // `present` was the wrong question. It is true of ANY active block, canonical included, so a file
  // carrying a canonical block beside a pre-rebrand decline sentinel is `present` AND `legacy`, and
  // this line claimed a block had been replaced when all that was cleared was a sentinel. That file
  // is not hypothetical — it is exactly what the detection-less version produced on a machine whose
  // CLAUDE.md had been declined before the rebrand: its `stripDecline` did not know the old stem, so
  // --install added a canonical block and left the sentinel sitting there.
  const legacyBlock = existing != null && hasLegacyStem(stripDecline(existing));
  // "already installed" means a BLOCK was already here — `present`, which is now the matched-pair
  // predicate defined once above and shared with `emit()`. It used to be `hasOpenStem`, true of a bare
  // orphaned opener, so a file carrying only an orphan got a block genuinely written while stdout said
  // "already installed" and `--json` said `installed`: a human reading the line and a script reading
  // the JSON drew opposite conclusions from the same call. (Inside this branch `legacy` is false, so
  // any pair found is canonical.)
  if (!opt.json) console.log(
    legacy ? (legacyBlock ? "installed (replaced a pre-rebrand block)" : "installed (cleared a pre-rebrand marker)")
    : present ? ("already installed" + (declined ? " (cleared decline)" : " (repaired stray markers)"))
    : "installed");
  process.exit(0);
}

if (opt.mode === "uninstall") {
  if (existing == null) { emit({ action: "noop-absent-file" }); if (!opt.json) console.log("nothing to remove (no file)"); process.exit(0); }
  let next = stripBlock(existing);
  next = stripDecline(next);
  next = stripOrphanFences(next);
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
  // append the sentinel at the very top so the next --check finds it cheaply (above any H1: this is
  // a "never ask again" marker, not document content)
  const body = base.replace(/^\n+/, "");
  const next = tidy(DECLINE_MARKER + "\n" + (body ? "\n" + body : ""));
  writeAtomic(file, next);
  emit({ action: "declined" });
  if (!opt.json) console.log("declined recorded");
  process.exit(0);
}

die("unreachable");
