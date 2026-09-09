// rl1 done_when — four fixtures × three intents, driven through safe-resolve.mjs.
// Asserts 0 FAIL, never a hardcoded scenario count. rl5 makes this permanent in safe-selftest.mjs.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

// rl5: point RL1_REPO at any checkout carrying bin/lib + safe-resolve.mjs, or lift the checks
// straight into safe-selftest.mjs as S93-S99 (decision 1602 §1 claims that id range for this area).
// The default resolves from THIS FILE's own checkout, not from rl1's worktree — that worktree was
// removed at collection, which made the drill unrunnable the moment rl1 finished (rl5).
const WT = process.env.RL1_REPO
  || path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..", "..", "..");
const BIN = path.join(WT, "skills/threadmill/bin");
const RESOLVE = path.join(BIN, "safe-resolve.mjs");
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "rl1-fx-"));

let pass = 0, fail = 0;
const results = [];
function check(name, fn) {
  try { fn(); pass++; results.push(`PASS  ${name}`); }
  catch (e) { fail++; results.push(`FAIL  ${name}\n        ${e.message}`); }
}
const eq = (a, b, what) => { if (a !== b) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const has = (hay, needle, what) => { if (!String(hay).includes(needle)) throw new Error(`${what}: ${JSON.stringify(String(hay).slice(0, 400))} does not contain ${JSON.stringify(needle)}`); };

// Every spawn runs with the masking env DELETED, never merely overwritten — a harness that exports
// the mask proves nothing about the unset path (audit §4.5).
const SCRUB = ["SAFE_WORKTREE", "LEDGER_WORKTREE", "HUB_WORKTREE", "SAFE_BRANCH", "SAFE_DIR",
  "SAFE_BEATS_DIR", "LEDGER_BEATS_DIR", "FIELD_YML", "SAFE_BASE", "LEDGER_BASE", "HUB_BASE"];
function cleanEnv(extra = {}) {
  const e = { ...process.env };
  for (const k of SCRUB) delete e[k];
  return { ...e, ...extra };
}
function resolve(cwd, args, env = {}) {
  const r = spawnSync(process.execPath, [RESOLVE, ...args], { cwd, encoding: "utf8", env: cleanEnv(env) });
  let json = null;
  if (args.includes("--json")) { try { json = JSON.parse(r.stdout); } catch { /* non-JSON on error */ } }
  return { code: r.status, out: (r.stdout || "").trim(), err: (r.stderr || "").trim(), json };
}

function mkrepo(name, { dirs = [], fieldYml = null } = {}) {
  const d = path.join(ROOT, name);
  fs.mkdirSync(d, { recursive: true });
  spawnSync("git", ["init", "-q", "-b", "main", "."], { cwd: d });
  for (const rec of dirs) {
    fs.mkdirSync(path.join(d, rec, "threads"), { recursive: true });
    fs.writeFileSync(path.join(d, rec, "run.json"), JSON.stringify({ base_branch: "main" }, null, 2));
  }
  if (fieldYml) fs.writeFileSync(path.join(d, "field.yml"), fieldYml);
  spawnSync("git", ["add", "-A"], { cwd: d });
  spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "-c", "commit.gpgsign=false", "commit", "-qm", "fixture"], { cwd: d });
  return fs.realpathSync(d);
}

// The verbatim hint every legacy refusal must print, read out of the source that DECLARES it so the
// assertion cannot drift from the text it has to match byte-for-byte. rl2 moved that declaration out
// of safe-write.mjs and into the lib — two copies of a string that must stay identical across bins
// IS the drift — so the read follows it there, with safe-write.mjs kept as the fallback for a tree
// that predates the move (rl5).
const HINT = (() => {
  for (const f of [path.join(BIN, "lib", "record-location.mjs"), path.join(BIN, "safe-write.mjs")]) {
    let src; try { src = fs.readFileSync(f, "utf8"); } catch { continue; }
    const m = src.match(/const MIGRATE_HINT = "([^"]+)"/) || src.match(/export const MIGRATE_HINT = "([^"]+)"/);
    if (m) return m[1];
  }
  throw new Error("no MIGRATE_HINT declaration found in bin/lib/record-location.mjs or bin/safe-write.mjs");
})();
const legacyText = (dir, root) =>
  `legacy ${dir}/ record found at ${root} and no .safe/ — the safe toolchain no longer reads ${dir}/.\n`
  + `  migrate it (one command; git mv, so lock fences and thread history survive):\n`
  + `    ${HINT}`;

// ── fixture 1: a .safe/-only repo ───────────────────────────────────────────────────────────────
const f1 = mkrepo("safe-only", { dirs: [".safe"] });
for (const intent of ["write", "start", "read", "migrate"]) {
  check(`F1 .safe-only · --intent ${intent} resolves .safe at exit 0`, () => {
    const r = resolve(f1, ["--intent", intent, "--json"]);
    eq(r.code, 0, "exit");
    eq(r.json.dir, ".safe", "dir");
    eq(r.json.tier, "probe", "tier");
    eq(r.json.root, f1, "root");
    eq(r.json.branch, "safe", "branch");
    eq(r.json.branch_tier, "default", "branch_tier");
    eq(r.json.warnings.length, 0, "warnings");
    eq(r.json.path, path.join(f1, ".safe"), "path");
  });
}
check("F1 --print dir emits one bare value (what prose substitutes)", () => {
  const r = resolve(f1, ["--intent", "write", "--print", "dir"]);
  eq(r.code, 0, "exit"); eq(r.out, ".safe", "stdout");
});

// ── fixture 2: a legacy-only repo ───────────────────────────────────────────────────────────────
const f2 = mkrepo("legacy-only", { dirs: [".ledger"] });
for (const intent of ["write", "start"]) {
  check(`F2 legacy-only · --intent ${intent} REFUSES with the verbatim migrate hint (exit 4)`, () => {
    const r = resolve(f2, ["--intent", intent, "--json"]);
    eq(r.code, 4, "exit");
    eq(r.json.ok, false, "ok");
    eq(r.json.error.code, "legacy-only", "error.code");
    eq(r.json.error.message, legacyText(".ledger", f2), "verbatim message");
  });
}
check("F2 legacy-only · --intent read RESOLVES .ledger but says so LOUDLY on stderr", () => {
  const r = resolve(f2, ["--intent", "read", "--json"]);
  eq(r.code, 0, "exit");
  eq(r.json.dir, ".ledger", "dir");
  eq(r.json.warnings.length, 1, "warning count");
  eq(r.json.warnings[0].code, "legacy-record", "warning code");
  has(r.json.warnings[0].message, HINT, "warning carries the hint");
  has(r.err, ".ledger", "stderr names the record it resolved");
});
check("F2 legacy-only · --intent migrate resolves .ledger silently (the escape hatch)", () => {
  const r = resolve(f2, ["--intent", "migrate", "--json"]);
  eq(r.code, 0, "exit"); eq(r.json.dir, ".ledger", "dir");
  eq(r.json.warnings.length, 0, "warnings"); eq(r.json.target, ".safe", "target");
});
check("F2 legacy-only · the hint is byte-identical to what safe-write.mjs prints on this repo", () => {
  const r = spawnSync(process.execPath, [path.join(BIN, "safe-write.mjs"),
    "--stage", ".ledger/x.md", "--edit-cmd", "true", "--message", "probe"],
    { cwd: f2, encoding: "utf8", env: cleanEnv({ AGENT_ID: "probe", SAFE_PUSH: "0", SAFE_REMOTE: "gh", SAFE_BASE: "main", SAFE_WORKTREE: f2 }) });
  const mine = resolve(f2, ["--intent", "write", "--root", f2, "--json"]).json.error.message;
  has(r.stderr, mine, "safe-write.mjs stderr carries the identical text");
});
check("F2 --print dir at write intent exits non-zero and prints NO dir (prose cannot swallow it)", () => {
  const r = resolve(f2, ["--intent", "write", "--print", "dir"]);
  eq(r.code, 4, "exit"); eq(r.out, "", "stdout empty");
});

// ── fixture 3: a half-migrated repo ─────────────────────────────────────────────────────────────
const f3 = mkrepo("half-migrated", { dirs: [".safe", ".ledger"] });
for (const intent of ["write", "start", "read"]) {
  check(`F3 half-migrated · --intent ${intent} is a hard error (exit 4)`, () => {
    const r = resolve(f3, ["--intent", intent, "--json"]);
    eq(r.code, 4, "exit");
    eq(r.json.error.code, "half-migrated", "error.code");
    eq(r.json.error.message, "both .safe and .ledger exist (half-migrated) — resolve manually", "verbatim message");
  });
}
check("F3 half-migrated · --intent migrate is the one intent that resolves (.safe, lock placement)", () => {
  const r = resolve(f3, ["--intent", "migrate", "--json"]);
  eq(r.code, 0, "exit"); eq(r.json.dir, ".safe", "dir");
});
check("F3 half-migrated · --dir SELECTS one and the repo resolves (tier cli)", () => {
  const r = resolve(f3, ["--intent", "write", "--dir", ".safe", "--json"]);
  eq(r.code, 0, "exit"); eq(r.json.dir, ".safe", "dir"); eq(r.json.tier, "cli", "tier");
  eq(r.json.warnings[0].code, "half-migrated-selected", "warning");
});

// ── fixture 4: field.yml declares a dir AND a branch that disagree with the disk ─────────────────
const f4 = mkrepo("declared-conflict", {
  dirs: [".ledger"],
  fieldYml: "schema_version: 1\nsafe:\n  push: false\n  dir: .safe\n  branch: safe-record\n",
});
check("F4 declared-conflict · write REFUSES: a declaration is not an assertion (exit 4)", () => {
  const r = resolve(f4, ["--intent", "write", "--json"]);
  eq(r.code, 4, "exit");
  eq(r.json.error.code, "declaration-conflict", "error.code");
  has(r.json.error.message, "field.yml safe.dir declares .safe", "names the declaration");
  has(r.json.error.message, legacyText(".ledger", f4), "carries the verbatim migrate hint");
  eq(r.json.branch, "safe-record", "branch from the declaration");
  eq(r.json.branch_tier, "declaration", "branch_tier");
});
check("F4 declared-conflict · read resolves what EXISTS, loudly, and names both", () => {
  const r = resolve(f4, ["--intent", "read", "--json"]);
  eq(r.code, 0, "exit");
  eq(r.json.dir, ".ledger", "dir");
  eq(r.json.tier, "probe", "tier — the disk decided, not the declaration");
  eq(r.json.branch, "safe-record", "branch");
  eq(r.json.branch_tier, "declaration", "branch_tier");
  eq(r.json.declared.dir, ".safe", "declared.dir");
  const codes = r.json.warnings.map((w) => w.code).sort();
  eq(codes.join(","), "declaration-conflict,legacy-record", "both warnings");
  has(r.err, "safe-resolve:", "loud on stderr");
});
check("F4 declared-conflict · migrate takes the declaration as the TARGET and .ledger as the source", () => {
  const r = resolve(f4, ["--intent", "migrate", "--json"]);
  eq(r.code, 0, "exit"); eq(r.json.dir, ".ledger", "source"); eq(r.json.target, ".safe", "target");
});

// ── the ladder itself, asserted rather than described (decision 1601) ────────────────────────────
check("LADDER env SAFE_BRANCH outranks the field.yml declaration", () => {
  const r = resolve(f4, ["--intent", "read", "--json"], { SAFE_BRANCH: "from-env" });
  eq(r.json.branch, "from-env", "branch"); eq(r.json.branch_tier, "env", "branch_tier");
});
check("LADDER --branch outranks env", () => {
  const r = resolve(f4, ["--intent", "read", "--branch", "from-cli", "--json"], { SAFE_BRANCH: "from-env" });
  eq(r.json.branch, "from-cli", "branch"); eq(r.json.branch_tier, "cli", "branch_tier");
});
check("LADDER SAFE_WORKTREE names the root and is credited as the env tier", () => {
  const r = resolve(f1, ["--intent", "read", "--json"], { SAFE_WORKTREE: f2 });
  eq(r.json.root, f2, "root"); eq(r.json.root_tier, "env", "root_tier"); eq(r.json.tier, "env", "tier");
});
check("LADDER a declaration RESOLVES a half-migrated repo (tier declaration)", () => {
  const d = mkrepo("half-declared", { dirs: [".safe", ".ledger"], fieldYml: "schema_version: 1\nsafe:\n  dir: .safe\n" });
  const r = resolve(d, ["--intent", "write", "--json"]);
  eq(r.code, 0, "exit"); eq(r.json.dir, ".safe", "dir"); eq(r.json.tier, "declaration", "tier");
});
check("LADDER an ABSENT declaration reproduces the probe byte-for-byte (--no-declaration is identical)", () => {
  for (const [fx, intent] of [[f1, "write"], [f2, "read"], [f2, "migrate"], [f3, "migrate"]]) {
    const a = resolve(fx, ["--intent", intent, "--json"]).json;
    const b = resolve(fx, ["--intent", intent, "--json", "--no-declaration"]).json;
    eq(JSON.stringify(a), JSON.stringify(b), `${path.basename(fx)}/${intent}`);
  }
});
check("LADDER no record at all is exit 3, distinct from a refusal", () => {
  const d = mkrepo("empty", {});
  const r = resolve(d, ["--intent", "read", "--json"]);
  eq(r.code, 3, "exit"); eq(r.json.error.code, "absent", "error.code");
});

// ── inertness ───────────────────────────────────────────────────────────────────────────────────
check("INERT no process termination and no stdout writes anywhere under bin/lib/", () => {
  const libDir = path.join(BIN, "lib");
  const hits = [];
  for (const f of fs.readdirSync(libDir)) {
    const text = fs.readFileSync(path.join(libDir, f), "utf8");
    text.split("\n").forEach((line, i) => { if (/process\.exit|console\.log/.test(line)) hits.push(`${f}:${i + 1}: ${line.trim()}`); });
  }
  if (hits.length) throw new Error(`grep found:\n${hits.join("\n")}`);
  eq(hits.length, 0, "matches");
});
check("INERT importing the libs runs no side effect and writes nothing", () => {
  const r = spawnSync(process.execPath, ["-e",
    `import("${path.join(BIN, "lib/record-location.mjs")}").then(()=>import("${path.join(BIN, "lib/beats-dir.mjs")}"))`],
    { encoding: "utf8", env: cleanEnv() });
  eq(r.status, 0, "exit"); eq((r.stdout || "").trim(), "", "stdout"); eq((r.stderr || "").trim(), "", "stderr");
});

console.log(results.join("\n"));
console.log(`\n${pass} PASS  ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);
