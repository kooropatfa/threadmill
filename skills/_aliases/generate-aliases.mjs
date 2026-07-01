#!/usr/bin/env node
// Generate short slash-aliases for the threadmill skills as INLINE MIRRORS.
//
// Why inline, not a thin stub: skill autocomplete keys off the `name:` in each
// SKILL.md's frontmatter, so a short alias like /t-scr needs its own directory +
// `name:` to be discoverable AND invocable. A thin stub ("now go follow skill X")
// adds a hop that a model can drop — and for the save→/clear→resume flow, dropping
// that hop means running /clear WITHOUT saving first, which is unrecoverable. So
// every alias carries a FULL copy of its canonical runbook body.
//
// To prevent drift, this generator is the single source of truth: it copies the
// body verbatim from each canonical SKILL.md on every run. Hand-edits to alias
// dirs are overwritten. Idempotent: re-running produces identical output and only
// recreates symlinks if needed.
//
// Pure Node stdlib. Run from anywhere:  node skills/_aliases/generate-aliases.mjs

import { readFileSync, writeFileSync, mkdirSync, existsSync, lstatSync, readlinkSync, rmSync, symlinkSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = resolve(__dirname, "..");        // <repo>/skills
const USER_SKILLS_DIR = join(homedir(), ".claude", "skills");

// alias -> { canonicalDir, canonicalName, description }
// canonicalDir   = on-disk directory under skills/
// canonicalName  = the canonical's own `name:` (what the alias points at, for the slash form)
// description    = the alias's OWN description; it must say it's an alias of /<canonicalName>.
const ALIASES = {
  // threadmill-save-clear-resume  (dir: threadmill-save)
  "t-scr": {
    canonicalDir: "threadmill-save",
    canonicalName: "threadmill-save-clear-resume",
    description:
      "Alias of /threadmill-save-clear-resume — the safe save → /clear → resume move. Triggers on /t-scr, t-scr. Carries the FULL save-clear-resume contract inline so it always runs the save BEFORE the irreversible /clear.",
  },
  "t-save": {
    canonicalDir: "threadmill-save",
    canonicalName: "threadmill-save-clear-resume",
    description:
      "Alias of /threadmill-save-clear-resume — the safe save → /clear → resume move. Triggers on /t-save, t-save. Carries the FULL save-clear-resume contract inline so it always runs the save BEFORE the irreversible /clear.",
  },
  "t-s": {
    canonicalDir: "threadmill-save",
    canonicalName: "threadmill-save-clear-resume",
    description:
      "Alias of /threadmill-save-clear-resume — the safe save → /clear → resume move. Triggers on /t-s, t-s. Carries the FULL save-clear-resume contract inline so it always runs the save BEFORE the irreversible /clear.",
  },

  // threadmill-resume
  "t-resume": {
    canonicalDir: "threadmill-resume",
    canonicalName: "threadmill-resume",
    description:
      "Alias of /threadmill-resume — revive a Traktor run after restart/sleep/crash/usage-limit. Triggers on /t-resume, t-resume. Carries the FULL resume contract inline.",
  },
  "t-r": {
    canonicalDir: "threadmill-resume",
    canonicalName: "threadmill-resume",
    description:
      "Alias of /threadmill-resume — revive a Traktor run after restart/sleep/crash/usage-limit. Triggers on /t-r, t-r. Carries the FULL resume contract inline.",
  },
  "threadmill-r": {
    canonicalDir: "threadmill-resume",
    canonicalName: "threadmill-resume",
    description:
      "Alias of /threadmill-resume — revive a Traktor run after restart/sleep/crash/usage-limit. Triggers on /threadmill-r, threadmill-r. Carries the FULL resume contract inline.",
  },

  // threadmill-confer
  "t-confer": {
    canonicalDir: "threadmill-confer",
    canonicalName: "threadmill-confer",
    description:
      "Alias of /threadmill-confer — have a foreign AI CLI discuss a plan/solution with you until consensus. Triggers on /t-confer, t-confer. Carries the FULL confer contract inline.",
  },
  "t-c": {
    canonicalDir: "threadmill-confer",
    canonicalName: "threadmill-confer",
    description:
      "Alias of /threadmill-confer — have a foreign AI CLI discuss a plan/solution with you until consensus. Triggers on /t-c, t-c. Carries the FULL confer contract inline.",
  },
  "threadmill-c": {
    canonicalDir: "threadmill-confer",
    canonicalName: "threadmill-confer",
    description:
      "Alias of /threadmill-confer — have a foreign AI CLI discuss a plan/solution with you until consensus. Triggers on /threadmill-c, threadmill-c. Carries the FULL confer contract inline.",
  },

  // threadmill-parallel-planning
  "t-pp": {
    canonicalDir: "threadmill-parallel-planning",
    canonicalName: "threadmill-parallel-planning",
    description:
      "Alias of /threadmill-parallel-planning — turn a large goal into a Ledger-ready plan via parallel cooperating planners. Triggers on /t-pp, t-pp. Carries the FULL parallel-planning contract inline.",
  },

  // threadmill-report
  "t-report": {
    canonicalDir: "threadmill-report",
    canonicalName: "threadmill-report",
    description:
      "Alias of /threadmill-report — read-only Peasant status table for a Traktor run, from any session. Triggers on /t-report, t-report. Carries the FULL report contract inline.",
  },
};

// Split a canonical SKILL.md into { frontmatter, body }.
// The body is everything AFTER the closing `---` of the YAML frontmatter block.
function splitFrontmatter(text, canonicalDir) {
  const lines = text.split("\n");
  if (lines[0].trim() !== "---") {
    throw new Error(`${canonicalDir}/SKILL.md does not start with a '---' frontmatter fence`);
  }
  let close = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      close = i;
      break;
    }
  }
  if (close === -1) {
    throw new Error(`${canonicalDir}/SKILL.md has no closing '---' frontmatter fence`);
  }
  // body = everything after the closing fence line
  const body = lines.slice(close + 1).join("\n");
  return { body };
}

function symlinkInfo(linkPath) {
  try {
    const st = lstatSync(linkPath);
    if (st.isSymbolicLink()) return { exists: true, isLink: true, target: readlinkSync(linkPath) };
    return { exists: true, isLink: false, target: null };
  } catch {
    return { exists: false, isLink: false, target: null };
  }
}

function ensureSymlink(alias, repoAliasDir) {
  if (!existsSync(USER_SKILLS_DIR)) {
    mkdirSync(USER_SKILLS_DIR, { recursive: true });
  }
  const linkPath = join(USER_SKILLS_DIR, alias);
  const want = repoAliasDir; // absolute path to <repo>/skills/<alias>
  const info = symlinkInfo(linkPath);
  if (info.exists && info.isLink && resolve(info.target) === resolve(want)) {
    return "ok (already correct)";
  }
  if (info.exists) {
    // Remove a wrong symlink or a stale dir/file so we can recreate idempotently.
    rmSync(linkPath, { recursive: true, force: true });
  }
  // Use node:fs symlink synchronously via writeFileSync? No — need symlinkSync.
  symlinkSync(want, linkPath);
  return info.exists ? "recreated" : "created";
}

const HEADER_FOR = (canonicalDir) =>
  `<!-- GENERATED MIRROR of skills/${canonicalDir}/SKILL.md — regenerated by _aliases/generate-aliases.mjs; do not hand-edit -->`;

function buildAliasContent(alias, spec, body) {
  const header = HEADER_FOR(spec.canonicalDir);
  const frontmatter = ["---", `name: ${alias}`, `description: ${spec.description}`, "---"].join("\n");
  // Frontmatter FIRST (so `---` is line 1 and the skill picker parses the YAML and
  // shows the description), THEN the GENERATED-MIRROR comment, THEN the canonical body
  // (body already begins with a leading newline from the slice, giving a clean blank
  // line before the first heading).
  return `${frontmatter}\n${header}\n${body}`;
}

function main() {
  const results = [];
  for (const [alias, spec] of Object.entries(ALIASES)) {
    const canonicalPath = join(SKILLS_DIR, spec.canonicalDir, "SKILL.md");
    if (!existsSync(canonicalPath)) {
      throw new Error(`canonical not found: ${canonicalPath}`);
    }
    const canonicalText = readFileSync(canonicalPath, "utf8");
    const { body } = splitFrontmatter(canonicalText, spec.canonicalDir);

    const aliasDir = join(SKILLS_DIR, alias);
    mkdirSync(aliasDir, { recursive: true });
    const aliasFile = join(aliasDir, "SKILL.md");
    const content = buildAliasContent(alias, spec, body);
    writeFileSync(aliasFile, content);

    const linkStatus = ensureSymlink(alias, aliasDir);
    const lineCount = content.split("\n").length;
    results.push({ alias, canonical: spec.canonicalName, dir: spec.canonicalDir, lines: lineCount, link: linkStatus });
  }

  // Report
  console.log("Generated alias mirrors (alias -> canonical):");
  for (const r of results) {
    console.log(
      `  ${r.alias.padEnd(14)} -> ${r.canonical.padEnd(30)} [body from ${r.dir}]  lines=${r.lines}  symlink=${r.link}`,
    );
  }
  console.log(`\nDone. ${results.length} alias mirrors written under ${SKILLS_DIR}.`);
}

main();
