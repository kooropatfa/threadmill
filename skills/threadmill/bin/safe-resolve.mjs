#!/usr/bin/env node
// safe-resolve.mjs — the CLI surface over bin/lib/record-location.mjs. ONE place to ask "where is
// this repo's record, which branch holds it, and may I do <intent> with what I found?"
//
// This bin owns the two things the lib deliberately does not: EXIT CODES and TEXT. The lib answers
// with data; here an answer becomes a status a shell can branch on and a warning an operator can
// read. That split is the confer's rule made real — executable bins do not import other executable
// bins, but they may import side-effect-free bin/lib helpers.
//
// It replaces the branch-local one-liner that skill prose has been embedding:
//     SAFE=$(test -d .safe && echo .safe || (test -d .ledger && echo .ledger || echo .safe))
// which resolves against whatever tree the agent happens to be standing in, silently answers
// `.safe` for a repo that has no record at all, and cannot see a declaration. Instead:
//     SAFE=$(node ~/.claude/skills/threadmill/bin/safe-resolve.mjs --intent write --print dir) || exit 1
//
// USAGE
//   safe-resolve.mjs --intent write|start|read|migrate [flags]
//
//   --intent <i>     write | start  a run WRITES here: a legacy-only record is a hard error
//                    read           diagnostics: legacy and fallbacks are allowed, and announced
//                    migrate        the escape hatch: it may read the dir it is about to rename
//   --json           the full result on stdout (the shape rl2/rl3/rl4/rl6 build against)
//   --print <field>  ONE bare value on stdout: dir | path | root | branch | tier | branch_tier |
//                    root_tier | target | beats  — for prose and shell substitution
//   --dir <d>        override the record dir      (tier 1: hermetic tests, one-shot recovery)
//   --branch <b>     override the coordination branch                        (tier 1)
//   --root <p>       the directory the record sits IN; default: SAFE_WORKTREE, else a search
//   --cwd <p>        where the field.yml declaration is resolved from     [process.cwd()]
//   --beats          also resolve the beat tier (adds a `beats` block; implies a second git spawn)
//   --no-declaration skip the field.yml read entirely (proves the absent-declaration path)
//   --quiet          do not render warnings on stderr (they stay in --json)
//
// EXIT
//   0  resolved
//   2  usage
//   3  no record directory found at all
//   4  the intent refuses this state — legacy-only at write/start, a half-migrated repo with
//      nothing selecting a dir, or a declaration that disagrees with the disk
//
// Env: SAFE_WORKTREE / LEDGER_WORKTREE / HUB_WORKTREE (the root), SAFE_BRANCH (the branch),
//      SAFE_BEATS_DIR / LEDGER_BEATS_DIR (with --beats), FIELD_YML (the declaration file).

import path from "node:path";
import { resolveRecordLocation, INTENTS, RECORD_DIR_NAMES } from "./lib/record-location.mjs";
import { resolveBeatsDir } from "./lib/beats-dir.mjs";

const PRINTABLE = ["dir", "path", "root", "branch", "tier", "branch_tier", "root_tier", "target", "beats"];

const die = (m, code = 2) => { console.error("safe-resolve: " + m); process.exit(code); };

const argv = process.argv.slice(2);
const opt = { cli: {} };
for (let i = 0; i < argv.length; i++) {
  const k = argv[i];
  const val = () => {
    const v = argv[++i];
    if (v === undefined || v.startsWith("--")) die(`${k} needs a value`);
    return v;
  };
  if (k === "--intent") opt.intent = val();
  else if (k === "--json") opt.json = true;
  else if (k === "--print") opt.print = val();
  else if (k === "--dir") opt.cli.dir = val();
  else if (k === "--branch") opt.cli.branch = val();
  else if (k === "--root") opt.cli.root = val();
  else if (k === "--cwd") opt.cwd = val();
  else if (k === "--beats") opt.beats = true;
  else if (k === "--no-declaration") opt.noDeclaration = true;
  else if (k === "--quiet") opt.quiet = true;
  else if (k === "-h" || k === "--help") {
    // The header above IS the help text; keep them one document rather than two that drift.
    console.log([
      "safe-resolve.mjs --intent write|start|read|migrate [flags]",
      "",
      "  --json                 the full result on stdout",
      `  --print <field>        one bare value: ${PRINTABLE.join(" | ")}`,
      `  --dir <d>              override the record dir (${RECORD_DIR_NAMES.join(" | ")})`,
      "  --branch <b>           override the coordination branch",
      "  --root <p>             the directory the record sits IN",
      "  --cwd <p>              where the field.yml declaration is resolved from",
      "  --beats                also resolve the beat tier",
      "  --no-declaration       skip the field.yml read entirely",
      "  --quiet                do not render warnings on stderr",
      "",
      "exit: 0 resolved · 2 usage · 3 no record found · 4 the intent refuses this state",
    ].join("\n"));
    process.exit(0);
  }
  else die(`unexpected arg: ${k}`);
}

if (!opt.intent) die(`--intent is required (one of ${INTENTS.join(", ")})`);
if (!INTENTS.includes(opt.intent)) die(`unknown intent '${opt.intent}' (expected one of ${INTENTS.join(", ")})`);
if (opt.print && !PRINTABLE.includes(opt.print)) die(`--print ${opt.print} is not a field (expected one of ${PRINTABLE.join(", ")})`);
if (opt.print && opt.json) die("--print and --json are mutually exclusive");
if (opt.print === "beats" && !opt.beats) opt.beats = true;

const cwd = opt.cwd ? path.resolve(opt.cwd) : process.cwd();
const result = resolveRecordLocation({
  intent: opt.intent,
  cwd,
  cli: opt.cli,
  declaration: opt.noDeclaration ? false : undefined,
});

if (opt.beats) {
  const b = resolveBeatsDir({ cwd });
  result.beats = { dir: b.dir, tier: b.tier, source: b.source };
}

// LOUDNESS IS THE POINT on the read side (confer: a read may resolve legacy and a fallback ref, but
// must say so loudly and name what it resolved). Warnings go to stderr so --print/--json stdout
// stays a clean value, and they are ALSO in the JSON so a machine consumer never has to scrape.
if (!opt.quiet) for (const w of result.warnings) console.error(`safe-resolve: ${w.message}`);

const EXIT = { absent: 3, "half-migrated": 4, "legacy-only": 4, "declaration-conflict": 4, "cli-invalid": 2, "unknown-intent": 2 };

if (opt.json) {
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : (EXIT[result.error.code] ?? 1));
}

if (!result.ok) {
  console.error(`safe-resolve: ${result.error.message}`);
  process.exit(EXIT[result.error.code] ?? 1);
}

if (opt.print) {
  const v = opt.print === "beats" ? result.beats.dir : result[opt.print];
  console.log(v === null || v === undefined ? "" : String(v));
  process.exit(0);
}

console.log(`dir     ${result.dir}   (tier: ${result.tier})`);
console.log(`path    ${result.path}`);
console.log(`root    ${result.root}   (tier: ${result.root_tier})`);
console.log(`branch  ${result.branch}   (tier: ${result.branch_tier})`);
console.log(`present ${result.present.join(", ")}`);
if (result.declared) console.log(`declared dir=${result.declared.dir ?? "-"} branch=${result.declared.branch ?? "-"}`);
if (opt.beats) console.log(`beats   ${result.beats.dir}   (tier: ${result.beats.tier})`);
process.exit(0);
