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
// dirs are overwritten. Idempotent: re-running produces identical output. Installation is a
// separate concern handled by the repository-level runtime installers.
//
// Reference links. A canonical body cites its OWN reference files as `references/<file>`. An alias
// dir has no `references/` of its own, so a verbatim copy would cite a file that does not exist next
// to it. The generator rewrites each such citation to `../<canonicalDir>/references/<file>`, which
// resolves both in this repo and in an installed skills dir (install.sh links every skills/* dir as
// a sibling, so `<skills>/t-pp/../threadmill-parallel-planning/` exists in both layouts). Only files
// that really exist in the canonical's `references/` are rewritten; a citation of another skill's
// reference (e.g. "the `threadmill` skill, `references/handoffs.md`") is left as written.
//
// Pure Node stdlib. Run from anywhere:  node skills/_aliases/generate-aliases.mjs
// Drift check (writes nothing; exit 1 if any mirror differs from what would be generated):
//   node skills/_aliases/generate-aliases.mjs --check

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = resolve(__dirname, "..");        // <repo>/skills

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
      "Alias of /threadmill-resume — revive a Threadmill run after restart/sleep/crash/usage-limit. Triggers on /t-resume, t-resume. Carries the FULL resume contract inline.",
  },
  "t-r": {
    canonicalDir: "threadmill-resume",
    canonicalName: "threadmill-resume",
    description:
      "Alias of /threadmill-resume — revive a Threadmill run after restart/sleep/crash/usage-limit. Triggers on /t-r, t-r. Carries the FULL resume contract inline.",
  },
  "threadmill-r": {
    canonicalDir: "threadmill-resume",
    canonicalName: "threadmill-resume",
    description:
      "Alias of /threadmill-resume — revive a Threadmill run after restart/sleep/crash/usage-limit. Triggers on /threadmill-r, threadmill-r. Carries the FULL resume contract inline.",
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
      "Alias of /threadmill-parallel-planning — turn a large goal into a safe-ready plan via parallel cooperating planners. Triggers on /t-pp, t-pp. Carries the FULL parallel-planning contract inline.",
  },

  // threadmill-report
  "t-report": {
    canonicalDir: "threadmill-report",
    canonicalName: "threadmill-report",
    description:
      "Alias of /threadmill-report — read-only Peasant status table for a Threadmill run, from any session. Triggers on /t-report, t-report. Carries the FULL report contract inline.",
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

const HEADER_FOR = (canonicalDir) =>
  `<!-- GENERATED MIRROR of skills/${canonicalDir}/SKILL.md — regenerated by _aliases/generate-aliases.mjs; do not hand-edit -->`;

// Rewrite `references/<file>` (not already part of a longer path) to the canonical skill's copy.
function rewriteOwnReferences(body, canonicalDir) {
  const refsDir = join(SKILLS_DIR, canonicalDir, "references");
  if (!existsSync(refsDir)) return body;
  let out = body;
  for (const file of readdirSync(refsDir)) {
    const escaped = file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?<![\\w./-])references/${escaped}`, "g");
    out = out.replace(re, `../${canonicalDir}/references/${file}`);
  }
  return out;
}

function buildAliasContent(alias, spec, body) {
  const header = HEADER_FOR(spec.canonicalDir);
  const frontmatter = ["---", `name: ${alias}`, `description: ${spec.description}`, "---"].join("\n");
  // Frontmatter FIRST (so `---` is line 1 and the skill picker parses the YAML and
  // shows the description), THEN the GENERATED-MIRROR comment, THEN the canonical body
  // (body already begins with a leading newline from the slice, giving a clean blank
  // line before the first heading).
  return `${frontmatter}\n${header}\n${body}`;
}

const CHECK = process.argv.includes("--check");
const drift = [];

function main() {
  const results = [];
  for (const [alias, spec] of Object.entries(ALIASES)) {
    const canonicalPath = join(SKILLS_DIR, spec.canonicalDir, "SKILL.md");
    if (!existsSync(canonicalPath)) {
      throw new Error(`canonical not found: ${canonicalPath}`);
    }
    const canonicalText = readFileSync(canonicalPath, "utf8");
    const { body: rawBody } = splitFrontmatter(canonicalText, spec.canonicalDir);
    const body = rewriteOwnReferences(rawBody, spec.canonicalDir);

    const aliasDir = join(SKILLS_DIR, alias);
    const aliasFile = join(aliasDir, "SKILL.md");
    const content = buildAliasContent(alias, spec, body);
    if (CHECK) {
      const current = existsSync(aliasFile) ? readFileSync(aliasFile, "utf8") : null;
      if (current !== content) drift.push(alias);
    } else {
      mkdirSync(aliasDir, { recursive: true });
      writeFileSync(aliasFile, content);
    }

    const lineCount = content.split("\n").length;
    results.push({ alias, canonical: spec.canonicalName, dir: spec.canonicalDir, lines: lineCount });
  }

  if (CHECK) {
    if (drift.length) {
      console.error(`alias mirrors out of date: ${drift.join(", ")} — run: node skills/_aliases/generate-aliases.mjs`);
      process.exit(1);
    }
    console.log(`all ${results.length} alias mirrors are in sync with their canonical skills.`);
    return;
  }

  // Report
  console.log("Generated alias mirrors (alias -> canonical):");
  for (const r of results) {
    console.log(
      `  ${r.alias.padEnd(14)} -> ${r.canonical.padEnd(30)} [body from ${r.dir}]  lines=${r.lines}`,
    );
  }
  console.log(`\nDone. ${results.length} alias mirrors written under ${SKILLS_DIR}.`);
}

main();
