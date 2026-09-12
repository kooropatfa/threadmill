#!/usr/bin/env node
// scr-audit.mjs — the /threadmill-scr completeness audit that gates /clear (PR #22, implemented).
//
// /threadmill-scr (save → /clear → resume) writes a handoff, a resume block and a checklist
// section, then clears the context. `/clear` is irreversible, so completeness must NOT depend on
// the agent remembering to be complete: this bin machine-checks the durable sinks BEFORE the
// runbook is allowed to print the "type /clear" instruction (Step 1.5 of the scr runbook).
//
// Severity split (LOCKED — confer consensus a600899):
//   structural — the resume contract itself; NEVER bypassable, no flag rescues it:
//     * the handoff exists, has a concrete `Next step:` line and a non-empty
//       `## Filesystem context` section;
//     * `agents/<id>.json` `resume.next_step` is non-empty and concrete;
//     * the invoker's `checklist.md` section exists and is non-empty;
//     * the ORCHESTRATOR (`threadmill`, no agent file under that id) owns neither of the two above,
//       so it is held to the run-level record instead: `run.json` carries run_id, base_branch,
//       launch_mode and threadmill.session_label, and a non-empty wave roster.
//   heuristic — probably-incomplete signals; bypassable ONLY with `--force --reason "<why>"`:
//     * skeleton markers (`_Fill from` / `TODO` / `_(...)_` / `<placeholder>`) in the handoff or
//       in safe *.md files touched this session (the empty-confer-record class, 2026-07-05);
//     * ephemeral-only content — scratchpad / $TMPDIR / off-git beats (/tmp/claude/safe|ledger)
//       holding recent files the handoff never mentions (no committed distillate).
//   Every bypassed finding appends ONE JSON line to `<safe>/scr-audit.jsonl` (single log for the
//   whole safe — not per-file).
//
// Exit codes (the caller prints "type /clear" ONLY after exit 0 — §4.2):
//   0  pass — including heuristic findings bypassed via --force --reason (logged)
//   1  structural FAIL — the save is incomplete; /clear would lose the run; not bypassable
//   2  heuristic findings present and not bypassed
//   3  usage / environment error (e.g. --force without --reason, no safe dir resolvable)
//
// `--fs-context --handoff <path>` runs ONLY the `## Filesystem context` check, on any handoff, with
// no agent id and no safe — for a handoff written outside /threadmill-scr (the run-complete one).
//
// Canonical invocation (decision 0901): node ~/.claude/skills/threadmill/bin/scr-audit.mjs
// (During a Threadmill run, test via the run-worktree real path — the install farm resolves to
// the main checkout until promote, §11.4.)
//
// NO entrypoint guard, by design (§11.2/§11.3): pathToFileURL-style "am I the main module"
// guards silently no-op when the bin is invoked through a symlink — the worst failure mode a
// gate can have. This file is a pure CLI and always runs. Its --selftest therefore invokes the
// bin THROUGH A SYMLINK and asserts non-empty output on every case.
//
// Env (parity with safe-write.mjs): SAFE_WORKTREE / LEDGER_WORKTREE / HUB_WORKTREE point at the
// checkout that holds .safe/ (or legacy .ledger/). SCR_EPHEMERAL_ROOTS (colon-separated), when
// SET, REPLACES the default ephemeral-root list (empty = scan nothing) — the selftest hook.
// SCR_SCRATCHPAD adds one extra root to the default list. Zero deps, portable Node.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveRecordLocation, readDeclaration } from "./lib/record-location.mjs";
// THE `.agent-session.md` identity parse (backlog 20260812-0100) — one regex, three askers. The
// `--agent → AGENT_ID → session file` ladder is shared with `safe-write.mjs`; the `null` sentinel
// for "no id here" is this bin's own, and the die below is what reads it.
import { resolveAgentId } from "./lib/session-id.mjs";

const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const die = (msg, code = 3) => { console.error("scr-audit: " + msg); process.exit(code); };

// ---- args ----
const opt = { sinceHours: 24 };
{
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    const k = a[i];
    if (k === "--agent") opt.agent = a[++i];
    else if (k === "--handoff") opt.handoff = a[++i];
    else if (k === "--fs-context") opt.fsContext = true;
    else if (k === "--since") opt.sinceHours = Number(a[++i]);
    else if (k === "--force") opt.force = true;
    else if (k === "--reason") opt.reason = a[++i];
    else if (k === "--json") opt.json = true;
    else if (k === "--selftest") opt.selftest = true;
    else if (k === "--help" || k === "-h") opt.help = true;
    else die(`unknown arg: ${k} (see --help)`);
  }
  if (!Number.isFinite(opt.sinceHours) || opt.sinceHours <= 0) die("--since needs a positive number of hours");
}

if (opt.help) {
  console.log(`scr-audit.mjs — /threadmill-scr completeness audit; gates /clear (PR #22)

Usage: node ~/.claude/skills/threadmill/bin/scr-audit.mjs [options]

  --agent <id>      agent id (default: AGENT_ID env, then ./.agent-session.md 'agent-id:' line);
                    'threadmill' with no agent file is the orchestrator, audited against run.json
  --handoff <path>  audit this handoff (default: newest docs/handoffs/*.md across the working
                    repo and the safe worktree)
  --fs-context      run ONLY the \`## Filesystem context\` check on the --handoff file (required);
                    needs no agent id and no safe — for any handoff, e.g. a run-complete one
                    before it is committed. Exit 0 pass | 1 FAIL | 3 usage
  --since <hours>   the "touched this session" window for heuristic scans (default 24)
  --force           bypass HEURISTIC findings — requires --reason; structural findings are
                    never bypassable
  --reason <text>   why the bypass is safe; one JSON line per bypassed finding is appended to
                    <safe>/scr-audit.jsonl
  --json            machine-readable report on stdout (human text moves to stderr)
  --selftest        run the built-in fixture drill (invokes this bin through a symlink,
                    asserts non-empty output; exit 0 iff all cases pass)

Exit codes: 0 pass (bypassed heuristics included) | 1 structural FAIL (non-forceable)
            2 heuristic findings, not bypassed    | 3 usage/environment error

The scr runbook prints "type /clear" ONLY after exit 0.`);
  process.exit(0);
}

// ---- tiny helpers ----
function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { code: r.status ?? 1, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const readText = (p) => { try { return fs.readFileSync(p, "utf8"); } catch { return null; } };

function walk(root, cb, maxDepth = 8, depth = 0) {
  let entries;
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name === ".git" || e.name === ".write-lock") continue;
    const p = path.join(root, e.name);
    if (e.isDirectory()) { if (depth < maxDepth) walk(p, cb, maxDepth, depth + 1); }
    else if (e.isFile()) {
      let st; try { st = fs.statSync(p); } catch { continue; }
      cb(p, st);
    }
  }
}

// ---- skeleton markers (§4.2 — the empty-confer-record class) ----
const MARKERS = [
  { name: "_Fill from", re: /_Fill from/ },
  { name: "TODO", re: /(^|[^\w])TODO([^\w]|$)/ },
  { name: "_(…)_ skeleton", re: /_\([^()\n]*\)_/ },
  { name: "<placeholder>", re: /<placeholder>/i },
];
function firstMarker(text) {
  for (const m of MARKERS) if (m.re.test(text)) return m;
  return null;
}
function scanFileForMarkers(file) {
  const text = readText(file);
  if (text === null) return [];
  const hits = [];
  text.split(/\r?\n/).forEach((ln, i) => {
    const m = firstMarker(ln);
    if (m) hits.push({ file, line: i + 1, marker: m.name, excerpt: ln.trim().slice(0, 100) });
  });
  return hits;
}

// "Concrete" for the two next-step fields: non-empty, not a stub, no skeleton marker,
// not an unfilled <template token>.
function concretenessObjection(raw) {
  const t = (raw ?? "").replace(/\*\*/g, "").trim();
  if (!t) return "empty";
  if (t.length < 8) return `too short to be concrete ("${t}")`;
  if (/^(TODO|TBD|tbd|n\/a|none|\.{2,}|\?+|-+)$/i.test(t)) return `a stub ("${t}")`;
  if (/^<[^<>]*>$/.test(t)) return `an unfilled template token ("${t}")`;
  const mk = firstMarker(t);
  if (mk) return `contains skeleton marker ${mk.name}`;
  return null;
}

// Extract a markdown section body: first heading whose text matches `titleRe`, body until the
// next heading of the same or higher level.
function sectionBody(text, titleRe) {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s+(.*?)\s*$/);
    if (!m || !titleRe.test(m[2])) continue;
    const lvl = m[1].length;
    const body = [];
    for (let j = i + 1; j < lines.length; j++) {
      const h = lines[j].match(/^(#{1,6})\s/);
      if (h && h[1].length <= lvl) break;
      body.push(lines[j]);
    }
    return body.join("\n");
  }
  return null;
}

// ================================ built-in selftest ================================
// §11.2: invoke the bin THROUGH A SYMLINK (the silent-success failure mode) and assert
// non-empty output on every case. Fixtures are throwaway git-inited dirs under os.tmpdir().
if (opt.selftest) {
  const REAL_BIN = fs.realpathSync(fileURLToPath(import.meta.url));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "scr-audit-selftest-"));
  const link = path.join(tmp, "scr-audit-via-symlink.mjs");
  fs.symlinkSync(REAL_BIN, link);

  let nPass = 0, nFail = 0, caseNo = 0;
  const check = (name, cond, info = "") => {
    if (cond) { nPass++; console.log(`PASS ${name}`); }
    else { nFail++; console.log(`FAIL ${name}${info ? " — " + info : ""}`); }
  };

  const HANDOFF_OK = (dir) => `# Handoff — scr-audit selftest fixture

## STATUS
- Last updated: ${nowISO()} by t1
- Phase/wave: selftest drill
- Next step: cd ${dir} && rerun the audit drill from case 3 and verify exit 0

## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)
- **Repo (ABS):** \`${dir}\` — cd here before ANY command.
- safe dir: ${dir}/.safe
- base_branch: main

## Ephemeral state folded in
- nothing lived outside this fixture
`;
  const CHECKLIST_OK = `# Checklist — selftest run

### t1 — selftest
- [x] fixture built
- [ ] audit passes
`;

  function buildFixture() {
    const dir = path.join(tmp, `fx${++caseNo}`);
    fs.mkdirSync(path.join(dir, "docs", "handoffs"), { recursive: true });
    fs.mkdirSync(path.join(dir, ".safe", "agents"), { recursive: true });
    spawnSync("git", ["init", "-q", dir], { encoding: "utf8" });   // isolation from any enclosing repo
    const handoff = path.join(dir, "docs", "handoffs", "2026-08-07-selftest.md");
    fs.writeFileSync(handoff, HANDOFF_OK(dir));
    fs.writeFileSync(path.join(dir, ".safe", "agents", "t1-selftest.json"), JSON.stringify({
      id: "t1",
      resume: { next_step: `cd ${dir} && continue the selftest drill from step 3`, updated: nowISO() },
    }, null, 2));
    fs.writeFileSync(path.join(dir, ".safe", "checklist.md"), CHECKLIST_OK);
    return { dir, handoff, log: path.join(dir, ".safe", "scr-audit.jsonl") };
  }

  function run(fx, args = [], env = {}) {
    const r = spawnSync(process.execPath, [link, ...args], {
      cwd: fx.dir, encoding: "utf8",
      env: {
        ...process.env, AGENT_ID: "t1", SAFE_WORKTREE: fx.dir,
        LEDGER_WORKTREE: "", HUB_WORKTREE: "", SCR_EPHEMERAL_ROOTS: "", SCR_SCRATCHPAD: "",
        ...env,
      },
    });
    return { code: r.status ?? -1, out: r.stdout || "", err: r.stderr || "" };
  }
  // §11.2 — every invocation (through the symlink) must produce output; silent success/failure
  // is itself a FAIL.
  const nonEmpty = (name, r) => check(`${name} [non-empty output]`, (r.out + r.err).trim().length > 0,
    `exit=${r.code} with empty stdout+stderr`);

  // T1 — complete save → pass
  {
    const fx = buildFixture();
    const r = run(fx);
    check("T1 complete-save passes (exit 0)", r.code === 0, `exit=${r.code}\n${r.out}${r.err}`);
    check("T1 reports PASS", /RESULT: PASS/.test(r.out), r.out.slice(0, 300));
    nonEmpty("T1", r);
  }

  // T2 — skeleton marker in a safe file touched this session → heuristic refuse (exit 2)
  {
    const fx = buildFixture();
    fs.mkdirSync(path.join(fx.dir, ".safe", "planning"), { recursive: true });
    fs.writeFileSync(path.join(fx.dir, ".safe", "planning", "confer-record.md"),
      "# Record\n\n_Fill from the agreed solution_\n");
    const r = run(fx);
    check("T2 skeleton marker refuses (exit 2)", r.code === 2, `exit=${r.code}\n${r.out}${r.err}`);
    check("T2 names the marker + file", /skeleton-marker/.test(r.out) && /confer-record\.md/.test(r.out), r.out.slice(0, 400));
    nonEmpty("T2", r);

    // T3 — --force without --reason → usage error, NOT a bypass
    const r3 = run(fx, ["--force"]);
    check("T3 --force without --reason is a usage error (exit 3)", r3.code === 3, `exit=${r3.code}`);
    nonEmpty("T3", r3);

    // T4 — heuristic-only + --force --reason → pass, exactly ONE JSON line in the bypass log
    const r4 = run(fx, ["--force", "--reason", "selftest bypass drill"]);
    check("T4 heuristic-only passes with --force --reason (exit 0)", r4.code === 0, `exit=${r4.code}\n${r4.out}${r4.err}`);
    const logText = readText(fx.log);
    const lines = (logText || "").split("\n").filter(Boolean);
    check("T4 bypass appended exactly one JSON line to .safe/scr-audit.jsonl", lines.length === 1, `lines=${lines.length}`);
    let rec = null; try { rec = JSON.parse(lines[0] || "null"); } catch { /* unparseable */ }
    check("T4 bypass line carries check+reason+agent",
      !!rec && rec.check === "skeleton-marker" && rec.reason === "selftest bypass drill" && rec.agent === "t1",
      lines[0] || "(no line)");
    nonEmpty("T4", r4);
  }

  // T5/T6 — empty resume.next_step → structural refuse; --force --reason does NOT rescue it
  {
    const fx = buildFixture();
    fs.writeFileSync(path.join(fx.dir, ".safe", "agents", "t1-selftest.json"),
      JSON.stringify({ id: "t1", resume: { next_step: "", updated: nowISO() } }, null, 2));
    const r = run(fx);
    check("T5 empty next_step refuses (exit 1)", r.code === 1, `exit=${r.code}\n${r.out}${r.err}`);
    nonEmpty("T5", r);
    const r6 = run(fx, ["--force", "--reason", "trying to bypass a structural fail"]);
    check("T6 structural fail accepts NO bypass (exit 1 despite --force --reason)", r6.code === 1, `exit=${r6.code}`);
    check("T6 no bypass line was logged", !isFile(fx.log), "scr-audit.jsonl written on a refused bypass");
    nonEmpty("T6", r6);
  }

  // T7 — handoff without a `## Filesystem context` section → structural refuse
  {
    const fx = buildFixture();
    fs.writeFileSync(fx.handoff, HANDOFF_OK(fx.dir).replace(/## Filesystem context[\s\S]*?(?=## Ephemeral)/, ""));
    const r = run(fx);
    check("T7 missing Filesystem context refuses (exit 1)", r.code === 1, `exit=${r.code}\n${r.out}${r.err}`);
    nonEmpty("T7", r);
  }

  // T8 — skeleton marker in the handoff's Next step line → STRUCTURAL (concreteness), not forceable
  {
    const fx = buildFixture();
    fs.writeFileSync(fx.handoff, HANDOFF_OK(fx.dir).replace(/- Next step: .*$/m, "- Next step: TODO"));
    const r = run(fx, ["--force", "--reason", "should not help"]);
    check("T8 skeleton Next step is structural (exit 1 despite --force)", r.code === 1, `exit=${r.code}\n${r.out}${r.err}`);
    nonEmpty("T8", r);
  }

  // T9 — empty checklist section → structural refuse
  {
    const fx = buildFixture();
    fs.writeFileSync(path.join(fx.dir, ".safe", "checklist.md"), "# Checklist — selftest run\n\n### t1 — selftest\n");
    const r = run(fx);
    check("T9 empty checklist section refuses (exit 1)", r.code === 1, `exit=${r.code}\n${r.out}${r.err}`);
    nonEmpty("T9", r);
  }

  // T10 — no handoff at all → structural refuse
  {
    const fx = buildFixture();
    fs.rmSync(fx.handoff);
    const r = run(fx);
    check("T10 missing handoff refuses (exit 1)", r.code === 1, `exit=${r.code}\n${r.out}${r.err}`);
    nonEmpty("T10", r);
  }

  // T11 — ephemeral-only content: unmentioned → exit 2; mentioned in the handoff → pass;
  //        forced → pass + logged
  {
    const fx = buildFixture();
    const eph = path.join(tmp, `eph${caseNo}`);
    fs.mkdirSync(eph, { recursive: true });
    fs.writeFileSync(path.join(eph, "confer-transcript.txt"), "8 architectural fixes live only here\n");
    const r = run(fx, [], { SCR_EPHEMERAL_ROOTS: eph });
    check("T11 unmentioned ephemeral content refuses (exit 2)", r.code === 2, `exit=${r.code}\n${r.out}${r.err}`);
    check("T11 names the ephemeral root", r.out.includes(eph), r.out.slice(0, 400));
    nonEmpty("T11", r);
    const rF = run(fx, ["--force", "--reason", "transcript distilled elsewhere"], { SCR_EPHEMERAL_ROOTS: eph });
    check("T11f forced ephemeral passes + logs (exit 0)", rF.code === 0 && (readText(fx.log) || "").split("\n").filter(Boolean).length === 1,
      `exit=${rF.code}`);
    nonEmpty("T11f", rF);
    fs.appendFileSync(fx.handoff, `\n- Scratchpad abs path: ${eph} (folded in above)\n`);
    fs.rmSync(fx.log, { force: true });
    const rM = run(fx, [], { SCR_EPHEMERAL_ROOTS: eph });
    check("T11m handoff-mentioned ephemeral content passes (exit 0)", rM.code === 0, `exit=${rM.code}\n${rM.out}${rM.err}`);
    nonEmpty("T11m", rM);
  }

  // T12 — --json emits a parseable machine report
  {
    const fx = buildFixture();
    fs.mkdirSync(path.join(fx.dir, ".safe", "planning"), { recursive: true });
    fs.writeFileSync(path.join(fx.dir, ".safe", "planning", "note.md"), "_Fill from the agreed solution_\n");
    const r = run(fx, ["--json"]);
    let rep = null; try { rep = JSON.parse(r.out); } catch { /* unparseable */ }
    check("T12 --json is parseable and carries the finding",
      !!rep && rep.result === "fail" && Array.isArray(rep.findings) && rep.findings.some((f) => f.check === "skeleton-marker"),
      r.out.slice(0, 300));
    nonEmpty("T12", r);
  }

  // T13–T15 — BOTH ROLES (backlog 20260811-0200). The orchestrator owns no agent file and no
  // checklist section (one section per milestone), so its run-level resume state is run.json.
  // The fixture's safe carries run.json, t1's agent file and t1's checklist section — nothing
  // under the orchestrator's id.
  const RUN_OK = () => ({
    run_id: "selftest-run", base_branch: "main", launch_mode: "auto",
    waves: { current: 1, total: 1, members: { "1": ["t1"] } },
    threadmill: { session_label: "selftest-orchestrator", last_monitor_pass: nowISO(), takeover_at: null, predecessor: null },
  });
  const writeRun = (fx, run) => fs.writeFileSync(path.join(fx.dir, ".safe", "run.json"), JSON.stringify(run, null, 2));
  const ORCH_ENV = { AGENT_ID: "threadmill" };
  const ORCH_ROLE = /agent 'threadmill' \(orchestrator/;   // the report's role marker

  // T13 — the orchestrator passes on a complete handoff + run.json; the SAME safe still refuses a
  //        Peasant with no agent file and no checklist section (run.json rescues nobody but the
  //        orchestrator).
  {
    const fx = buildFixture();
    writeRun(fx, RUN_OK());
    const r = run(fx, [], ORCH_ENV);
    check("T13 orchestrator save passes on handoff + run.json (exit 0)", r.code === 0, `exit=${r.code}\n${r.out}${r.err}`);
    check("T13 the report names the orchestrator role", ORCH_ROLE.test(r.out), r.out.slice(0, 300));
    nonEmpty("T13", r);
    const rp = run(fx, [], { AGENT_ID: "t2" });
    check("T13p a Peasant with no agent file still refuses (exit 1) on the same safe", rp.code === 1, `exit=${rp.code}\n${rp.out}${rp.err}`);
    check("T13p the Peasant fails BOTH role checks, not the run-level ones",
      /FAIL \[structural\] resume-next-step/.test(rp.out) && /FAIL \[structural\] checklist-section/.test(rp.out)
        && !/run-resume-state|run-wave-state/.test(rp.out), rp.out.slice(0, 500));
    nonEmpty("T13p", rp);
  }

  // T14 — the orchestrator's run-level record is held as strictly as a Peasant's: no run.json, a
  //        run.json naming no run writer, or one with no wave roster → structural (exit 1),
  //        not forceable.
  {
    const fx = buildFixture();
    const r = run(fx, [], ORCH_ENV);
    check("T14a orchestrator with no run.json refuses (exit 1) on run-resume-state",
      r.code === 1 && /FAIL \[structural\] run-resume-state/.test(r.out), `exit=${r.code}\n${r.out}`);
    nonEmpty("T14a", r);
    const noLabel = RUN_OK(); delete noLabel.threadmill.session_label;
    writeRun(fx, noLabel);
    const rl = run(fx, ["--force", "--reason", "should not help"], ORCH_ENV);
    check("T14b run.json naming no run writer refuses (exit 1 despite --force)",
      rl.code === 1 && /run-resume-state — .*threadmill\.session_label/.test(rl.out), `exit=${rl.code}\n${rl.out}`);
    nonEmpty("T14b", rl);
    const noWaves = RUN_OK(); noWaves.waves = { current: 1, total: 1, members: {} };
    writeRun(fx, noWaves);
    const rw = run(fx, [], ORCH_ENV);
    check("T14c run.json with an empty wave roster refuses (exit 1) on run-wave-state",
      rw.code === 1 && /FAIL \[structural\] run-wave-state/.test(rw.out), `exit=${rw.code}\n${rw.out}`);
    nonEmpty("T14c", rw);
  }

  // T15 — an agent file under the orchestrator's id is audited as the Peasant file it is: an empty
  //        resume.next_step there still refuses, and a complete run.json does not rescue it.
  {
    const fx = buildFixture();
    writeRun(fx, RUN_OK());
    fs.writeFileSync(path.join(fx.dir, ".safe", "agents", "threadmill-solo.json"),
      JSON.stringify({ id: "threadmill", resume: { next_step: "", updated: nowISO() } }, null, 2));
    const r = run(fx, [], ORCH_ENV);
    check("T15 an agent file under the orchestrator's id keeps the Peasant checks (exit 1, resume-next-step)",
      r.code === 1 && /FAIL \[structural\] resume-next-step/.test(r.out) && !ORCH_ROLE.test(r.out), `exit=${r.code}\n${r.out}`);
    nonEmpty("T15", r);
  }

  // T16–T18 — --fs-context on ANY handoff (backlog 20260911-1110). A run-complete handoff is written
  // directly, never through /threadmill-scr, and it is the one a cold successor reads first. The
  // fixture is shaped like close-the-books' final handoff (a `## Next step` HEADING, no
  // `Next step:` line) in a bare repo: no safe, no agent id — the mode must need neither.
  const RUN_COMPLETE = `# Handoff — run \`selftest\` (run complete)

## STATUS

**COMPLETE.** 3/3 collected onto the run branch, every agent record done.

## Next step

Merge the run PR.
`;
  const withFs = (dir, anchor) => RUN_COMPLETE.replace("## STATUS",
    `## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)\n- **Repo (ABS):** \`${anchor ?? dir}\` — cd here before ANY command.\n\n## STATUS`);
  function bareHandoff(text) {
    const dir = path.join(tmp, `fx${++caseNo}`);
    fs.mkdirSync(path.join(dir, "docs", "handoffs"), { recursive: true });
    spawnSync("git", ["init", "-q", dir], { encoding: "utf8" });
    const handoff = path.join(dir, "docs", "handoffs", "2026-09-11-selftest-run-complete.md");
    fs.writeFileSync(handoff, typeof text === "function" ? text(dir) : text);
    return { dir, handoff };
  }
  const BARE_ENV = { AGENT_ID: "", SAFE_WORKTREE: "" };

  // T16 — a run-complete handoff WITHOUT the section → structural (exit 1), named
  {
    const fx = bareHandoff(RUN_COMPLETE);
    const r = run(fx, ["--fs-context", "--handoff", fx.handoff], BARE_ENV);
    check("T16 --fs-context refuses a run-complete handoff with no Filesystem context (exit 1)",
      r.code === 1 && /FAIL \[structural\] handoff-fs-context/.test(r.out), `exit=${r.code}\n${r.out}${r.err}`);
    nonEmpty("T16", r);
  }

  // T17 — the same handoff WITH the section passes (exit 0) — no safe, no agent id, and the
  //        save-only checks (the `Next step:` line) are not applied; a tilde anchor still refuses,
  //        so the mode runs the whole anchor check, not a presence grep.
  {
    const fx = bareHandoff((dir) => withFs(dir));
    const r = run(fx, ["--fs-context", "--handoff", fx.handoff], BARE_ENV);
    check("T17 --fs-context passes a run-complete handoff that carries the anchor (exit 0)",
      r.code === 0 && /RESULT: PASS/.test(r.out), `exit=${r.code}\n${r.out}${r.err}`);
    nonEmpty("T17", r);
    fs.writeFileSync(fx.handoff, withFs(fx.dir, "~/projects/selftest"));
    const rt = run(fx, ["--fs-context", "--handoff", fx.handoff], BARE_ENV);
    check("T17t --fs-context refuses a tilde Repo (ABS) anchor (exit 1)",
      rt.code === 1 && /handoff-fs-context — .*not absolute/.test(rt.out), `exit=${rt.code}\n${rt.out}${rt.err}`);
    nonEmpty("T17t", rt);
  }

  // T18 — --fs-context audits ONE NAMED handoff: without --handoff it is a usage error that says so
  {
    const fx = bareHandoff(RUN_COMPLETE);
    const r = run(fx, ["--fs-context"], BARE_ENV);
    check("T18 --fs-context without --handoff is a usage error naming --handoff (exit 3)",
      r.code === 3 && /--fs-context[^\n]*--handoff/.test(r.err), `exit=${r.code}\n${r.out}${r.err}`);
    nonEmpty("T18", r);
  }

  // T19–T20 — the documents that tell an agent HOW to run this gate. A missing doc is a FAIL,
  // never a skip. `~/.claude/skills/<name>/` is the install farm's link to this repo's
  // `skills/<name>/`, so an invocation "resolves" iff that path, taken in this tree, is this bin.
  {
    const SKILL_ROOT = path.dirname(path.dirname(REAL_BIN));
    const REPO_ROOT = path.dirname(path.dirname(SKILL_ROOT));
    const docs = {
      handoffs: path.join(SKILL_ROOT, "references", "handoffs.md"),
      proposal: path.join(REPO_ROOT, "docs", "proposals", "2026-07-05-t-scr-completeness-audit.md"),
    };
    const text = Object.fromEntries(Object.entries(docs).map(([k, p]) => [k, readText(p)]));
    for (const [k, p] of Object.entries(docs)) check(`T19 ${k} doc resolves from the bin`, text[k] !== null, p);

    // T19 — the end-of-run step (from its first `**End-of-run` paragraph to the next `## `) names
    //        the --fs-context invocation, so the orchestrator runs it before committing a final handoff
    const h = text.handoffs ?? "";
    const iEnd = h.indexOf("**End-of-run");
    const endStep = iEnd < 0 ? "" : h.slice(iEnd).split(/^## /m)[0];
    check("T19 handoffs.md's end-of-run step names the --fs-context invocation",
      /node ~\/\.claude\/skills\/threadmill\/bin\/scr-audit\.mjs --fs-context --handoff /.test(endStep),
      iEnd < 0 ? "no **End-of-run paragraph" : endStep.slice(0, 300));

    // T20 — every canonical scr-audit invocation in both docs resolves to THIS bin (the proposals
    //        doc once named a since-deleted skills/<name> path: ERR_MODULE_NOT_FOUND, which reads
    //        like a structural FAIL of the gate that guards /clear)
    for (const k of Object.keys(docs)) {
      const names = [...(text[k] ?? "").matchAll(/~\/\.claude\/skills\/([\w.-]+)\/bin\/scr-audit\.mjs/g)].map((m) => m[1]);
      const resolvesHere = (n) => { try { return fs.realpathSync(path.join(SKILL_ROOT, "..", n, "bin", "scr-audit.mjs")) === REAL_BIN; } catch { return false; } };
      const dead = names.filter((n) => !resolvesHere(n));
      check(`T20 ${k} doc: every canonical scr-audit invocation resolves to this bin`,
        names.length > 0 && dead.length === 0,
        names.length ? `unresolvable: ${dead.map((n) => `~/.claude/skills/${n}/bin/scr-audit.mjs`).join(", ")}` : "no canonical invocation found");
    }
  }

  console.log(`\nscr-audit selftest: ${nPass} PASS, ${nFail} FAIL (fixtures: ${tmp}${process.env.KEEP_TMP ? " — kept" : ""})`);
  if (!process.env.KEEP_TMP) fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(nFail === 0 ? 0 : 1);
}

// ================================ the audit ================================
if (opt.force && !opt.reason) die("--force requires --reason \"<why the bypass is safe>\" — every bypass is logged");

// ---- collect findings ----
const findings = [];   // { check, severity: "structural"|"heuristic", detail, file?, line? }
const structural = (check, detail, file) => findings.push({ check, severity: "structural", detail, ...(file ? { file } : {}) });
const heuristic = (check, detail, file, line) =>
  findings.push({ check, severity: "heuristic", detail, ...(file ? { file } : {}), ...(line ? { line } : {}) });

// The `## Filesystem context` anchor — ONE check, two callers: S1 inside the save audit, and
// --fs-context, which runs it alone on any handoff.
function checkFsContext(text, file) {
  // The heading match is a PREFIX (\b, not $): ra1's canonical template carries a parenthetical
  // suffix — "## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)" — and an
  // anchored match rejected the very template this gate is supposed to enforce.
  const fc = sectionBody(text, /^filesystem context\b/i);
  if (fc === null) {
    structural("handoff-fs-context", "handoff lacks a `## Filesystem context` section (verbatim absolute paths — repo root, safe dir, worktrees)", file);
  } else if (!fc.replace(/<!--[\s\S]*?-->/g, "").trim()) {
    structural("handoff-fs-context", "handoff `## Filesystem context` section is empty (template comments only)", file);
  } else {
    // Existence is not enough: a tilde anchor makes the resume repo-anchor guard go inert instead
    // of catching a real mismatch, and it used to sail through this gate.
    const anchor = fc.match(/^[\s>*-]*(?:\*\*)?Repo \(ABS\)(?:\*\*)?\s*:\s*(?:\*\*)?\s*`?([^`\s]+)/mi);
    if (!anchor) {
      structural("handoff-fs-context", "handoff `## Filesystem context` has no `- **Repo (ABS):**` bullet — the resume repo-anchor guard reads that exact bullet and goes inert without it", file);
    } else if (!anchor[1].startsWith("/")) {
      structural("handoff-fs-context", `handoff \`Repo (ABS)\` is not absolute: ${anchor[1]} — a tilde or relative anchor cannot be resolved, so the resume repo-anchor guard degrades instead of catching a real mismatch`, file);
    }
  }
}

// ---- --fs-context: the anchor check ALONE, on one named handoff (backlog 20260911-1110) ----
// The save audit runs only on the /threadmill-scr path, so a handoff written directly — the
// run-complete one above all, the first thing a cold successor reads — was never audited:
// close-the-books' final handoff shipped without `## Filesystem context` and the next resume ran
// with its repo-anchor guard off. This mode needs no agent id and no safe, and applies none of the
// save-only checks. references/handoffs.md's end-of-run step names the invocation.
if (opt.fsContext) {
  if (!opt.handoff) die("--fs-context audits one named handoff — pass --handoff <path>");
  const file = path.resolve(process.cwd(), opt.handoff);
  const text = isFile(file) ? readText(file) : null;
  if (text === null) structural("handoff-exists", `handoff not found: ${opt.handoff}`);
  else checkFsContext(text, file);
  const out = opt.json ? console.error : console.log;
  out(`scr-audit: --fs-context | handoff ${file}`);
  for (const f of findings) out(`FAIL [structural] ${f.check} — ${f.detail}`);
  out(findings.length
    ? "RESULT: FAIL — this handoff cannot anchor a resume; fix it and re-run before committing it."
    : "RESULT: PASS — the handoff's `## Filesystem context` anchors a resume.");
  if (opt.json) console.log(JSON.stringify({ mode: "fs-context", handoff: file, findings, result: findings.length ? "fail" : "pass" }, null, 2));
  process.exit(findings.length ? 1 : 0);
}

// ---- who is being audited ----
const agentId = resolveAgentId({ explicit: opt.agent });
if (!agentId) die("cannot determine the agent id (--agent, AGENT_ID, or ./.agent-session.md 'agent-id:' line)");

// ---- where the safe lives (parity with safe-write.mjs, plus an in-tree fallback for
//      single-agent runs whose .safe/ is committed in the working repo itself) ----
const callerCwd = process.cwd();
const topRes = git(["rev-parse", "--show-toplevel"], callerCwd);
const repoTop = topRes.code === 0 ? topRes.out : callerCwd;
const commonRes = git(["rev-parse", "--path-format=absolute", "--git-common-dir"], callerCwd);
const mainCloneDir = (commonRes.code === 0 && commonRes.out) ? path.dirname(path.resolve(callerCwd, commonRes.out)) : repoTop;

// RESOLVED THROUGH bin/lib/record-location.mjs AT READ INTENT (bin-architecture.md §4.2, this
// site's disposition; decision 1601's ladder). rl6 migrated the sixth copy of the *probe* here —
// which dirs are present, which one read-both prefers — and that answered only half the question:
// this bin still honoured no `field.yml safe.dir` declaration, and it resolved a legacy `.ledger/`
// record and audited against it in SILENCE. That is the gap S93 recorded as a `loud: false` row and
// backlog 20260910-0100 filed against all five read-intent bins. The whole resolver closes both
// halves: the ladder decides, and the legacy resolution comes back as a warning this bin PRINTS.
//
// TWO NARROWINGS STAY EXPLICIT, at the `io` seam, rather than being inherited by omission — both are
// this bin's contract and neither is the lib's default:
//   - THE NARROW DIR SET. scr-audit has only ever recognised .safe and .ledger; a lone .agents-hub
//     is "no safe here", not a record to audit against. So `.agents-hub` is INVISIBLE to this bin's
//     probe, and the narrowing is a visible line of code instead of a silent omission. (Widening it
//     would make the sibling-worktree loop below select a record this bin has never selected.)
//   - THE `isDir` PREDICATE. `resolveSafe()` walks candidate sibling worktrees, where a stray FILE
//     named `.safe` must not count as a record; the lib's default `exists` would accept one.
// The die() stays in this bin (§2 rule 2: a lib never terminates its host) and keeps its message
// verbatim, root and all — the loop below calls this per candidate and the root is what tells an
// operator WHICH candidate is half-migrated. With `.agents-hub` masked off, `.safe`+`.ledger` is the
// only pair that can be half-migrated here, which is why the message names them literally.
const RECORD_IO = {
  exists: (p) => path.basename(p) !== ".agents-hub" && isDir(p),
  isDir: (p) => path.basename(p) !== ".agents-hub" && isDir(p),
};
// Read ONCE and reused for every candidate: `readDeclaration` spawns `field-config.mjs --get`
// (exit 3 = absent) and the loop below asks about up to four roots.
const recordDeclaration = readDeclaration({ cwd: callerCwd });
function resolveRecordAt(rootAbs) {
  const r = resolveRecordLocation({
    intent: "read", root: rootAbs, cwd: callerCwd, io: RECORD_IO, declaration: recordDeclaration,
  });
  if (r.error) {
    if (r.error.code === "absent") return null;               // no record here — try the next candidate
    if (r.error.code === "half-migrated") die(`both .safe and .ledger exist under ${rootAbs} (half-migrated) — resolve manually`);
    die(r.error.message);
  }
  return r;
}
// LOUDNESS IS THE CALLER'S HALF of the intent contract (safe-protocol.md): the lib is inert and
// returns warnings as DATA, so this bin prints them — with its own prefix, and only for the
// candidate that WON, because a warning about a root this audit then walked past is noise.
function announce(r) {
  for (const w of r.warnings) console.error("scr-audit: " + w.message);
  return { wt: r.root, dirName: r.dir };
}
function resolveSafe() {
  const envWt = process.env.SAFE_WORKTREE || process.env.LEDGER_WORKTREE || process.env.HUB_WORKTREE;
  if (envWt) {
    const r = resolveRecordAt(envWt);
    if (!r) die(`SAFE_WORKTREE=${envWt} has no .safe/ (or .ledger/) inside`);
    return announce(r);
  }
  const wtRoot = path.join(path.dirname(mainCloneDir), `${path.basename(mainCloneDir)}-worktrees`);
  for (const sib of ["_safe", "_ledger", "_hub"]) {
    const p = path.join(wtRoot, sib);
    if (!isDir(p)) continue;
    const r = resolveRecordAt(p);
    if (r) return announce(r);
  }
  const r = resolveRecordAt(repoTop);             // single-agent run: safe committed in-tree
  if (r) return announce(r);
  die("no safe found: no SAFE_WORKTREE, no sibling _safe/_ledger worktree, no .safe/ in the repo — nothing to audit against");
}
const { wt: safeWt, dirName: safeDirName } = resolveSafe();
const safeDir = path.join(safeWt, safeDirName);
const sinceMs = opt.sinceHours * 3600 * 1000;

// ---- the durable sinks ----
function newestHandoff() {
  if (opt.handoff) {
    const p = path.resolve(callerCwd, opt.handoff);
    return isFile(p) ? p : null;
  }
  const cands = [];
  for (const base of new Set([repoTop, safeWt])) {
    const hd = path.join(base, "docs", "handoffs");
    if (!isDir(hd)) continue;
    for (const f of fs.readdirSync(hd)) {
      if (!f.endsWith(".md")) continue;
      const p = path.join(hd, f);
      let st; try { st = fs.statSync(p); } catch { continue; }
      const dm = f.match(/^(\d{4}-\d{2}-\d{2})/);
      cands.push({ p, date: dm ? dm[1] : "0000-00-00", mtime: st.mtimeMs });
    }
  }
  cands.sort((a, b) => b.date.localeCompare(a.date) || b.mtime - a.mtime);
  return cands.length ? cands[0].p : null;
}

function agentJsonPath(id) {
  const dir = path.join(safeDir, "agents");
  if (!isDir(dir)) return null;
  const hit = fs.readdirSync(dir).find((f) => f === `${id}.json` || (f.startsWith(id + "-") && f.endsWith(".json")));
  return hit ? path.join(dir, hit) : null;
}

// S1 — the handoff story
const handoffPath = newestHandoff();
let handoffText = "";
if (!handoffPath) {
  structural("handoff-exists", opt.handoff
    ? `handoff not found: ${opt.handoff}`
    : `no docs/handoffs/*.md found in ${repoTop} or ${safeWt} — write the handoff first (scr Step 1)`);
} else {
  handoffText = readText(handoffPath) ?? "";
  const nx = handoffText.match(/^[\s>*-]*(?:\*\*)?Next step(?:\*\*)?\s*:\s*(.*)$/mi);
  if (!nx) {
    structural("handoff-next-step", "handoff has no `Next step:` line — the single most important line of the save", handoffPath);
  } else {
    const obj = concretenessObjection(nx[1]);
    if (obj) structural("handoff-next-step", `handoff \`Next step\` is not concrete — ${obj}`, handoffPath);
  }
  checkFsContext(handoffText, handoffPath);
}

// ---- whose record carries the resume state (backlog 20260811-0200) ----
// run.json has ONE writer, the Threadmill, under the fixed id `threadmill` (safe-write.mjs's ORCH).
// It owns no agent file, and the checklist has one section per MILESTONE and none for it — so S2/S3
// can never pass an orchestrator's save: its resume state is run-level. The orchestrator role takes
// BOTH its id AND no agent file under that id. Every other id — every Peasant — and an agent file
// under the orchestrator's id get S2/S3 exactly as strict as before.
const ORCH = "threadmill";
const aj = agentJsonPath(agentId);
const role = agentId === ORCH && !aj ? "orchestrator" : "peasant";

if (role === "orchestrator") {
  // S2o/S3o — the run-level equivalents. S2o: what a successor Threadmill's takeover reads from
  // run.json (the base branch its anchor guard compares, the launch mode, and the session label its
  // CAS names as --predecessor). S3o: the wave roster, which stands where a Peasant's checklist
  // section would. The orchestrator's next-step pointer is the handoff's `Next step:` (S1).
  const runPath = path.join(safeDir, "run.json");
  const runText = readText(runPath);
  let run = null;
  try { run = JSON.parse(runText ?? ""); } catch { /* unparseable */ }
  if (runText === null) {
    structural("run-resume-state", `no run.json under ${safeDir} — the orchestrator's resume state is run-level; fold it (AGENT_ID=${ORCH} safe-write.mjs --run) before /clear`);
  } else if (!run || typeof run !== "object") {
    structural("run-resume-state", `unparseable JSON: ${runPath}`, runPath);
  } else {
    const blank = (v) => typeof v !== "string" || !v.trim();
    const missing = ["run_id", "base_branch", "launch_mode"].filter((k) => blank(run[k]));
    if (blank(run[ORCH]?.session_label)) missing.push(`${ORCH}.session_label`);
    if (missing.length) structural("run-resume-state", `run.json lacks ${missing.join(", ")} — a successor's takeover reads these; fold your run mirror (AGENT_ID=${ORCH} safe-write.mjs --run) before /clear`, runPath);
    // Ids are the strings that sit in arrays, whatever the shape: `{w1: [ids]}` (older runs) or the
    // schema's `{current, total, members: {"1": [ids]}, launched: {id: ts}}`.
    const roster = (w) => Array.isArray(w) ? w.filter((x) => typeof x === "string" && x.trim())
      : (w && typeof w === "object") ? Object.values(w).flatMap(roster) : [];
    if (!roster(run.waves).length) structural("run-wave-state", "run.json carries no wave roster (`waves`) — the orchestrator has no checklist section; the roster is its progress record", runPath);
  }
} else {
  // S2 — agents/<id>.json resume.next_step
  if (!aj) {
    structural("resume-next-step", `no agents/${agentId}*.json under ${safeDir}/agents/`);
  } else {
    let parsed = null;
    try { parsed = JSON.parse(readText(aj) ?? ""); } catch { /* unparseable */ }
    if (!parsed) {
      structural("resume-next-step", `unparseable JSON: ${aj}`, aj);
    } else {
      const obj = concretenessObjection(parsed?.resume?.next_step);
      if (obj) structural("resume-next-step", `resume.next_step is not concrete — ${obj} (fold your resume block before /clear)`, aj);
    }
  }

  // S3 — the invoker's checklist section
  const checklistPath = path.join(safeDir, "checklist.md");
  const checklistText = readText(checklistPath);
  if (checklistText === null) {
    structural("checklist-section", `no checklist.md under ${safeDir}`);
  } else {
    const idRe = new RegExp(`(^|[^\\w])${agentId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\w]|$)`);
    const body = sectionBody(checklistText, idRe);
    if (body === null) structural("checklist-section", `checklist.md has no section heading mentioning '${agentId}'`, checklistPath);
    else if (!body.trim()) structural("checklist-section", `checklist section for '${agentId}' is empty — tick what's done, leave the next box unchecked`, checklistPath);
  }
}

// H1 — skeleton markers in the handoff + safe *.md files touched this session
{
  const files = new Set();
  if (handoffPath) files.add(handoffPath);
  const st = git(["status", "--porcelain", "--", safeDirName], safeWt);   // dirty/untracked safe files
  if (st.code === 0 && st.out) {
    for (const l of st.out.split("\n")) {
      const rel = l.slice(3).trim().replace(/^.* -> /, "");
      if (rel.endsWith(".md")) files.add(path.join(safeWt, rel));
    }
  }
  walk(safeDir, (f, s) => { if (f.endsWith(".md") && Date.now() - s.mtimeMs <= sinceMs) files.add(f); });
  let hits = [];
  for (const f of files) hits = hits.concat(scanFileForMarkers(f));
  const CAP = 20;
  for (const h of hits.slice(0, CAP))
    heuristic("skeleton-marker", `${h.marker} in ${h.file}:${h.line} — "${h.excerpt}"`, h.file, h.line);
  if (hits.length > CAP) heuristic("skeleton-marker", `…and ${hits.length - CAP} more marker hit(s) (same session window)`);
}

// H2 — ephemeral-only content (scratchpad / $TMPDIR / off-git beats) without a handoff mention
{
  let roots;
  if (process.env.SCR_EPHEMERAL_ROOTS !== undefined) {
    roots = process.env.SCR_EPHEMERAL_ROOTS.split(":").filter(Boolean);
  } else {
    roots = [];
    for (const base of ["/tmp/claude/safe", "/tmp/claude/ledger"]) {         // off-git beat tiers
      if (!isDir(base)) continue;
      for (const d of fs.readdirSync(base)) { const p = path.join(base, d); if (isDir(p)) roots.push(p); }
    }
    const tmpdir = process.env.TMPDIR;
    if (tmpdir && isDir(tmpdir)) {
      for (const d of fs.readdirSync(tmpdir)) {
        // Scratchpad-directory prefixes. The pre-rebrand orchestrator prefix went with tz3, after
        // the inventory found no such directory in any temp root on the machine; a scratchpad minted
        // under it would now simply not be swept, which is what an unrecognised prefix has always
        // meant here.
        if (!/^(claude|scratch|threadmill)/i.test(d)) continue;
        const p = path.join(tmpdir, d);
        if (isDir(p)) roots.push(p);
      }
    }
    if (process.env.SCR_SCRATCHPAD) roots.push(process.env.SCR_SCRATCHPAD);
  }
  const mentioned = (root) => {
    const variants = new Set([root]);
    try { variants.add(fs.realpathSync(root)); } catch { /* gone */ }
    variants.add(root.replace(/^\/private(\/tmp\/)/, "$1"));
    variants.add(root.startsWith("/tmp/") ? "/private" + root : root);
    for (const v of variants) if (v && handoffText.includes(v)) return true;
    return false;
  };
  for (const root of roots) {
    if (!isDir(root)) continue;
    let n = 0, sample = null;
    walk(root, (f, s) => { if (Date.now() - s.mtimeMs <= sinceMs) { n++; if (!sample) sample = f; } }, 3);
    if (n === 0 || mentioned(root)) continue;
    heuristic("ephemeral-only",
      `${root} holds ${n} recent file(s) (e.g. ${sample}) and the handoff never mentions this path — `
      + `fold a distillate in (\`## Ephemeral state folded in\`) or bypass with --force --reason`, root);
  }
}

// ---- verdict ----
const sFind = findings.filter((f) => f.severity === "structural");
const hFind = findings.filter((f) => f.severity === "heuristic");
const out = opt.json ? console.error : console.log;   // --json keeps stdout machine-clean

out(`scr-audit: agent '${agentId}'${role === "orchestrator" ? " (orchestrator — resume state is run-level: run.json)" : ""} | safe ${safeDir} | handoff ${handoffPath ?? "(none)"} | window ${opt.sinceHours}h`);
for (const f of findings) out(`${f.severity === "structural" ? "FAIL" : "WARN"} [${f.severity}] ${f.check} — ${f.detail}`);

let result, code, bypassed = 0;
if (sFind.length) {
  if (opt.force) out("NOTE: --force ignored — structural findings are NEVER bypassable (LOCKED severity split); no bypass logged.");
  out(`RESULT: FAIL (${sFind.length} structural, ${hFind.length} heuristic) — the save is incomplete; /clear would lose the run. Fix the structural findings and re-run.`);
  result = "fail"; code = 1;
} else if (hFind.length && !opt.force) {
  out(`RESULT: FAIL (0 structural, ${hFind.length} heuristic) — bypass with --force --reason "<why>" ONLY if each finding is genuinely safe; every bypass is logged to ${path.join(safeDirName, "scr-audit.jsonl")}.`);
  result = "fail"; code = 2;
} else {
  if (hFind.length) {   // --force --reason: log ONE JSON line per bypassed finding
    const logPath = path.join(safeDir, "scr-audit.jsonl");
    const lines = hFind.map((f) => JSON.stringify({
      ts: nowISO(), agent: agentId, check: f.check, severity: f.severity,
      detail: f.detail, reason: opt.reason, handoff: handoffPath, bin: "scr-audit",
    }));
    try { fs.appendFileSync(logPath, lines.join("\n") + "\n"); }
    catch (e) { die(`cannot append the bypass log ${logPath} (${e.code}) — an unlogged bypass does not count; refusing`, 3); }
    bypassed = hFind.length;
    out(`BYPASS: ${bypassed} heuristic finding(s) forced — ${bypassed} JSON line(s) appended to ${logPath} (commit it with your safe writes).`);
  }
  out(`RESULT: PASS${bypassed ? ` (${bypassed} heuristic finding(s) bypassed, logged)` : ""} — the save is complete; the runbook may now print the /clear instruction.`);
  result = "pass"; code = 0;
}

if (opt.json) console.log(JSON.stringify({
  agent: agentId, role, safe_dir: safeDir, handoff: handoffPath, since_hours: opt.sinceHours,
  findings, forced: !!opt.force, bypassed, result,
}, null, 2));
process.exit(code);
