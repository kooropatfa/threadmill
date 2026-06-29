# Traktor → Threadmill Rebrand + v9 Finish — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the whole project Traktor → Threadmill (record = "safe") everywhere — prose, triggers, marker/env, file/dir/repo names — without breaking any live run, and finish the v9 context-fill chart by wiring its one missing caller.

**Architecture:** *write-new, read-both, shim-old.* Every old name survives as a symlink (files/dirs) or a detected fallback (marker/env/`.ledger/`). Work in four risk layers: L1 prose, L2 triggers/names, L3 marker/env (all path-safe, run now in parallel), and L4 file/dir/repo renames (touches the shared `~/.claude/skills` symlink under live runs — GATED behind explicit user "można"). The v9 chart is already built end-to-end except for one missing caller in the beat loop.

**Tech Stack:** Pure Node stdlib `.mjs` bins (no deps), a dependency-free inline-HTML/CSS/JS panel, git, `gh` CLI. Repo: `/Users/m/projects/traktor` (symlinked from `~/.claude/skills/traktor*`); work lands on branch `traktor-v7-smooth-chat-rebrand`.

## Global Constraints

- **Reply language with the user: Polish. Code / commits / UI / docs / this plan: English.**
- **Naming law:** orchestrator = **Threadmill** (was Traktor); worker = **Peasant**; record = **safe** (a *sejf*; was the Ledger). Internal `kind:"peasant"` already correct.
- **NEVER delete or migrate any existing `.ledger/` file.** It is the user's backup until he confirms git is fixed. NO `--migrate-ledger`, NO shim removal, NO `.ledger/` deletion in this plan.
- **Shims are additive and permanent (for this plan):** old names stay as symlinks / detected fallbacks. Removing them is a separate later pass.
- **Two human gates:** (1) L4 (Phase 4) waits for the user's explicit "można"; (2) Group C is now small enough to run inline — but if it ever needs a Peasant fan-out, that needs a fresh heat OK at launch. Between gates the run is autonomous.
- **On finish, ASK before launching the dashboard** — never auto-launch.
- **Zero-dependency rule:** no npm packages; bins use only Node stdlib; the panel page is self-contained (inline CSS/JS, no CDN).
- **Atomic commits:** each logical step is its own commit, staged by name, repo style, with the Claude trailer:
  ```
  Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx
  ```
- **Sandbox caveats:** `gh` fails in-sandbox (TLS `x509: OSStatus -26276`) and `kill`/`pkill` are blocked — run those with `dangerouslyDisableSandbox` after explicit OK, or have the user run them via `! …`.
- **`node --check <file>`** is the cheap syntax gate after every bin edit. **`safe-selftest.mjs`** (the renamed `ledger-selftest.mjs`) is the integration gate.

---

## File Structure (what each touched file is responsible for)

**Group A/B — skill prose, triggers, path logic (text edits, no file renames):**
- `skills/traktor-resume/SKILL.md` — resume runbook: rewrite "the git Ledger (`.ledger/`)" → read-both "safe (`.safe/`, fallback `.ledger/` → `.agents-hub/`)".
- `skills/traktor-report/SKILL.md` — same read-both rewrite for the report runbook.
- `skills/traktor-parallel-planning/SKILL.md` — replace literal `.ledger/planning/` staging paths with resolver-derived `<dir>/planning/`; add `/threadmill-pp` trigger.
- `skills/traktor-save/SKILL.md` — drop "compact" from the command name/triggers; add a plan-mode guard.
- `skills/traktor/SKILL.md` + `skills/traktor/references/*.md` — prose "Traktor"→"Threadmill", "Ledger"→"safe".

**Group C — finish the v9 chart (one missing caller + verify):**
- `skills/traktor/bin/ledger-beat.mjs` — add an optional, off-model context-fill report on the beat (the missing caller).
- `skills/traktor/references/peasant-comms.md` — point the existing beat-loop instruction at the new automatic hook.

**Group L4 — file/dir/repo renames (GATED):**
- `skills/traktor/bin/ledger-{beat,run,table,write,selftest}.mjs` → `safe-*.mjs` + relative symlink shims.
- `skills/traktor/bin/traktor-panel.mjs` — update 2 spawn-by-name strings (lines 1202, 1602).
- `skills/traktor/bin/ledger-selftest.mjs` (→ `safe-selftest.mjs`) — update the `run("ledger-*.mjs")` literals.
- `skills/traktor*` (7 skill dirs) → `threadmill-*` + directory symlink shims.
- `/Users/m/projects/traktor` → `projects/threadmill` + path symlink; repoint 4 `~/.claude/skills` symlinks.
- GitHub `kooropatfa/traktor` → `kooropatfa/threadmill` (rename in-place) + `git remote set-url`.

---

## Phase 0 — Preconditions (done / verify)

### Task 0: Confirm panel is off and branch is correct

- [ ] **Step 1: Verify the panel is not running**

Run: `lsof -nP -iTCP:4317 -sTCP:LISTEN`
Expected: no output (port free — panel was killed earlier this session).

- [ ] **Step 2: Confirm the working tree branch**

Run: `cd /Users/m/projects/traktor && git rev-parse --abbrev-ref HEAD`
Expected: `traktor-v7-smooth-chat-rebrand`

- [ ] **Step 3: Confirm no on-disk `.ledger/`/`.safe/` runs outside the repo (backup-safety baseline)**

Run: `fd -H -I -t d '^\.(ledger|safe)$' /Users/m/projects /Users/m/.superset 2>/dev/null | grep -v '/.git/'`
Expected: only the traktor repo's own `_ledger` coordination worktree, if any — no other project's run. (If a NEW one appears later, that project has a live run; do not touch its `.ledger/`.)

---

## Phase 1 — Group A: prose + triggers (L1/L2, path-safe, parallel)

> These are text edits to skill files. They change instructions, not execution paths, so they are safe with live runs and need no quiet window. Each task is one skill file + one commit.

### Task A1: Rewrite the resume runbook to read-both (safe, fallback ledger)

**Files:**
- Modify: `skills/traktor-resume/SKILL.md` (lines 8, 19, 21, 24, 29, 31, 33 carry "the git Ledger" / "`.ledger/` on the default branch" / "no Ledger here")

**Interfaces:**
- Consumes: nothing.
- Produces: a resume runbook that tells the agent to resolve the record dir as **prefer `.safe/`, fallback `.ledger/`, then `.agents-hub/`** — matching the bins' already-built resolver (`ledger-write.mjs:265-272`).

- [ ] **Step 1: Read the file and locate the Ledger-read instructions**

Run: `rg -n 'the git Ledger|\.ledger/ on the default|no Ledger here|the Ledger was' skills/traktor-resume/SKILL.md`
Expected: the lines listed above.

- [ ] **Step 2: Rewrite the "Locate" intro (line 8) to read-both**

Change the sentence that says it "reads the git Ledger (`.ledger/` on the default branch)" to:
> It reads the **safe** — `.safe/` on the default branch, falling back to a legacy `.ledger/` (or `.agents-hub/`) when a run predates the rename — plus the local beat tier and `docs/handoffs/`…

- [ ] **Step 3: Rewrite the "Locate the safe" numbered steps**

In the section that checks `.ledger/` on the default branch, change it to check the record dir in precedence order. Replace the step-2/step-3 text with:
> 2. **The safe dir on the default branch** (`.safe/`, else legacy `.ledger/` → `.agents-hub/`) → continue. Legacy-only (`.ledger/` or `.agents-hub/`) keeps working via fallback — do NOT auto-migrate (the user keeps `.ledger/` as a backup).
> 3. None of `.safe/`/`.ledger/`/`.agents-hub/` → "no safe here — nothing to resume; to start a run, load the `traktor` skill." Stop.

Keep every other instruction (branch-ownership guard, CAS takeover, etc.) verbatim — only the dir-name references change to "the safe (`.safe/`, fallback `.ledger/`)".

- [ ] **Step 4: Sweep remaining `.ledger/`-only mentions in read context**

For lines 24/29/31/33 (branch-ownership guard), change "a `.ledger/` being present" → "a safe dir (`.safe/` or legacy `.ledger/`) being present" and "the Ledger was inherited" → "the safe was inherited". Leave the `--migrate-legacy` command reference intact (it's a legacy helper, still valid).

- [ ] **Step 5: Verify no stale "the git Ledger" remains**

Run: `rg -n 'the git Ledger|reads the git' skills/traktor-resume/SKILL.md`
Expected: no output.

- [ ] **Step 6: Commit**

```bash
cd /Users/m/projects/traktor
git add skills/traktor-resume/SKILL.md
git commit -m "docs(traktor-resume): runbook reads the safe (.safe/, fallback .ledger/) — match the bins

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

### Task A2: Rewrite the report runbook to read-both

**Files:**
- Modify: `skills/traktor-report/SKILL.md` (lines 9, 14, 27, 47 mention Ledger/.ledger as what to read; line 3 description)

**Interfaces:**
- Consumes: nothing. Produces: a report runbook consistent with A1's read-both wording.

- [ ] **Step 1: Locate**

Run: `rg -n 'Ledger|\.ledger' skills/traktor-report/SKILL.md`
Expected: lines 3, 9, 14, 27, 47.

- [ ] **Step 2: Rewrite the read references**

- Line 9 "Zero Ledger writes" → "Zero safe writes" (keep the meaning: never fold/commit/touch run.json/locks/threads/agent files).
- Line 27 "ledger @ `<sha>`" header and "from `.ledger/run.json`" → "safe @ `<sha>`" and "from the safe's `run.json` (`.safe/run.json`, fallback `.ledger/run.json`)".
- Line 47 "No `.ledger/` → 'no Ledger in this repo'" → "No safe dir (`.safe/`/`.ledger/`/`.agents-hub/`) → 'no safe in this repo — nothing to report'".
- Line 3 description "from the Ledger" / "Never writes to the Seif/Ledger" → "from the safe" / "Never writes to the safe".

- [ ] **Step 3: Verify**

Run: `rg -n 'Zero Ledger|from `\.ledger/run|no Ledger in this repo' skills/traktor-report/SKILL.md`
Expected: no output.

- [ ] **Step 4: Commit**

```bash
git add skills/traktor-report/SKILL.md
git commit -m "docs(traktor-report): read the safe (.safe/, fallback .ledger/); drop stale 'Ledger' read wording

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

### Task A3: Drop "compact" from the save skill name + triggers

**Files:**
- Modify: `skills/traktor-save/SKILL.md` (line 3 triggers: `/threadmill-safe-compact-resume`, "compact safely"; title line 6)

**Interfaces:**
- Consumes: nothing. Produces: the save skill advertised as `/traktor-save` / `/threadmill-save` (no "compact" in the command name), triggers still include the old `-scr` text so muscle memory keeps working.

- [ ] **Step 1: Edit the triggers list (line 3)**

Replace the trigger `"/threadmill-safe-compact-resume"` with `"/threadmill-save"`. Keep `"/threadmill-scr"`, `"/traktor-save"`, `"/traktor-scr"` (back-compat). Replace the phrase `"compact safely"` with `"save and clear"` (already present — so just drop the duplicate "compact safely"). The `/compact`-vs-`/clear` explanation in the body (lines 19-31) stays — it explains *why not* compact, which is correct.

- [ ] **Step 2: Confirm the primary command reads save (not compact)**

Run: `rg -n 'compact-resume|compact safely' skills/traktor-save/SKILL.md`
Expected: no output (the only remaining "compact" mentions are in the "Why /clear, not /compact" explanation).

- [ ] **Step 3: Commit**

```bash
git add skills/traktor-save/SKILL.md
git commit -m "docs(traktor-save): primary command is /traktor-save (drop misleading 'compact' from the name)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

### Task A4: Add `/threadmill-pp` alias to parallel-planning

**Files:**
- Modify: `skills/traktor-parallel-planning/SKILL.md` (line 3 triggers)

**Interfaces:**
- Consumes: nothing. Produces: typing `/threadmill-pp` (or `/traktor-pp`) triggers the parallel-planning skill via text match (autocomplete still keys off `name:`).

- [ ] **Step 1: Add the aliases to the Triggers sentence (line 3)**

After `"/threadmill-parallel-planning", "/traktor-parallel-planning",` insert `"/threadmill-pp", "/traktor-pp",`.

- [ ] **Step 2: Verify**

Run: `rg -n '/threadmill-pp' skills/traktor-parallel-planning/SKILL.md`
Expected: line 3 match.

- [ ] **Step 3: Commit**

```bash
git add skills/traktor-parallel-planning/SKILL.md
git commit -m "docs(traktor-parallel-planning): add /threadmill-pp + /traktor-pp short aliases

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

---

## Phase 2 — Group B: path logic + plan-mode guard (safe; no file renames)

### Task B1: Make parallel-planning write to the resolved record dir (`.safe/planning/`)

> The skill hardcodes `.ledger/planning/` in real staging commands (lines 13-14, 35, 81, 92, 118, 132, 137, 142-144, 177-178, 184, 210-211, 221), while its consumer `bootstrap-agents.mjs` already prefers `.safe`. That split-brain makes the bins' half-migrated guard fire. Fix: the skill resolves the record dir name once, then composes `<dir>/planning/…`.

**Files:**
- Modify: `skills/traktor-parallel-planning/SKILL.md` (the path-bearing lines above)

**Interfaces:**
- Consumes: the resolver precedence already built in `ledger-write.mjs` / `bootstrap-agents.mjs` (prefer `.safe`, fallback `.ledger`, then `.agents-hub`).
- Produces: a skill that, on a fresh repo, materializes planning files under `.safe/planning/` and passes `<dir>/planning/milestones` to `bootstrap-agents.mjs`.

- [ ] **Step 1: Add a "resolve the record dir first" instruction near the top of the durability section (around line 35)**

Insert a short step the planner runs before any staging:
> **Resolve the record dir once.** Before staging anything, determine the record dir name: `.safe/` if it exists, else `.ledger/`, else `.agents-hub/`, else (fresh planning) **create `.safe/`**. Call it `<SAFE>` below. All planning files live under `<SAFE>/planning/`. (This matches the resolver the bins use — `ledger-write.mjs` / `bootstrap-agents.mjs`. New planning runs adopt `.safe/`; an existing `.ledger/` planning run keeps writing `.ledger/` so nothing splits.)

- [ ] **Step 2: Replace literal `.ledger/planning/` with `<SAFE>/planning/` in every prose mention**

Lines 13-14, 35, 81, 92, 118, 132, 137, 184, 210-211: change `.ledger/planning/` → `<SAFE>/planning/` (and `.ledger/planning/milestones` → `<SAFE>/planning/milestones`).

- [ ] **Step 3: Rewrite the two real staging command blocks (142-144, 177-178)**

Block at 142-144 becomes:
```sh
SAFE=$(test -d .safe && echo .safe || (test -d .ledger && echo .ledger || echo .safe))
AGENT_ID=plan-<area> node ~/.claude/skills/traktor/bin/ledger-write.mjs \
  --stage "$SAFE/planning/<path>" \
  --edit-cmd "mkdir -p $SAFE/planning/<dir> && cp \"\$CALLER_CWD/<localfile>\" $SAFE/planning/<path>" \
  --message "plan(<area>): <what>"
```
Block at 177-178 (decision file) becomes the same shape with `$SAFE/planning/decisions/0007-…`.

- [ ] **Step 4: Update the bootstrap invocation (line 221)**

Change `node ~/.claude/skills/traktor/bin/bootstrap-agents.mjs .ledger/planning/milestones` to:
```sh
SAFE=$(test -d .safe && echo .safe || echo .ledger)
node ~/.claude/skills/traktor/bin/bootstrap-agents.mjs "$SAFE/planning/milestones"
```

- [ ] **Step 5: Verify no bare `.ledger/planning/` literal remains in a command**

Run: `rg -n '\.ledger/planning' skills/traktor-parallel-planning/SKILL.md`
Expected: only mentions inside the explanatory "fallback `.ledger/`" prose, not in `--stage`/`--edit-cmd`/bootstrap commands.

- [ ] **Step 6: Commit**

```bash
git add skills/traktor-parallel-planning/SKILL.md
git commit -m "docs(traktor-parallel-planning): stage planning under the resolved record dir (.safe/), not literal .ledger/

Fixes the split-brain where the planner wrote .ledger/planning/ while
bootstrap-agents already preferred .safe — which trips the half-migrated guard.

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

### Task B2: Add a plan-mode guard to the save skill

> In plan mode the only writable file is the plan file, so a save→/clear→resume handoff would land in `~/.claude/plans/` instead of the durable `.safe/`. The skill must detect this and refuse to call `/clear`.

**Files:**
- Modify: `skills/traktor-save/SKILL.md` (add a guard subsection before "Step 2 — /clear")

**Interfaces:**
- Consumes: nothing. Produces: a hard precondition that aborts the save→clear→resume contract when the agent cannot write the durable record.

- [ ] **Step 1: Insert a "Plan-mode guard" block right before "## Step 2 — /clear"**

> ## Plan-mode guard (check BEFORE Step 1's writes)
> If you are in **plan mode**, the only file you can write is the plan file — `ledger-write.mjs --stage`
> to `.safe/` will fail or be blocked. The save→`/clear`→resume contract REQUIRES a durable handoff in
> the safe; a handoff stranded in `~/.claude/plans/` is **not** durable and `/threadmill-resume` will not
> find it. So in plan mode: do NOT `/clear`. Either (a) exit plan mode first, then run this skill, or
> (b) explicitly tell the user "I'm in plan mode — the handoff can only go to the plan file, which is not
> the durable safe; clearing now would risk the run." Only proceed to Step 2 once the three Step-1 writes
> are confirmed committed+pushed to the safe (the existing "Verify before clearing" check).

- [ ] **Step 2: Verify**

Run: `rg -n 'Plan-mode guard' skills/traktor-save/SKILL.md`
Expected: one match, before "## Step 2".

- [ ] **Step 3: Commit**

```bash
git add skills/traktor-save/SKILL.md
git commit -m "docs(traktor-save): plan-mode guard — never /clear when the handoff can't reach the durable safe

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

### Task B3: Marker/env read-both (L3)

> Write the new marker/env, still detect the old. Low-risk; touches `ledger-write.mjs` (marker stem) and the env-read sites. The env precedence `SAFE_* || LEDGER_* || HUB_*` already exists per the v9 plan; this task confirms it and adds the marker read-both if not already present.

**Files:**
- Modify: `skills/traktor/bin/ledger-write.mjs` (marker stem `TRAKTOR-META`; env reads)

**Interfaces:**
- Consumes: nothing. Produces: new writes use `THREADMILL-META`/`SAFE_*`; reads still detect `TRAKTOR-META`/`LEDGER_*`/`HUB_*`.

- [ ] **Step 1: Find the marker + env sites**

Run: `rg -n 'TRAKTOR-META|LEDGER_REMOTE|LEDGER_BASE|HUB_' skills/traktor/bin/ledger-write.mjs`
Expected: the marker stem and env-read lines (per v9: ~140, 152, 155, 322).

- [ ] **Step 2: If a marker is WRITTEN as `TRAKTOR-META`, change the write to `THREADMILL-META` and the read to accept both**

Pattern (only where a marker string is emitted): write `THREADMILL-META`; where it is matched on read, match `/(THREADMILL|TRAKTOR)-META/`.

- [ ] **Step 3: Confirm env precedence reads `SAFE_* || LEDGER_* || HUB_*`**

If any env read is still `LEDGER_X || HUB_X` without `SAFE_X` at highest precedence, add `process.env.SAFE_X ||` in front. (Per v9 this is already done — verify and only patch gaps.)

- [ ] **Step 4: Syntax gate**

Run: `node --check skills/traktor/bin/ledger-write.mjs`
Expected: no output (exit 0).

- [ ] **Step 5: Commit (only if a change was needed)**

```bash
git add skills/traktor/bin/ledger-write.mjs
git commit -m "feat(traktor): write THREADMILL-META / SAFE_* ; still detect TRAKTOR-META / LEDGER_* on read

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

### Task B4: Prose sweep "Traktor"→"Threadmill", "Ledger"→"safe" in SKILL.md + references

> Pure prose. The biggest text surface (~88+ refs across SKILL.md + references/*.md). User-facing strings and concept names only — do NOT touch file names (`ledger-*.mjs` literals stay until Phase 4) or `kind:"peasant"`.

**Files:**
- Modify: `skills/traktor/SKILL.md`, `skills/traktor/references/{confer-protocol,field-yml-schema,handoffs,launch-modes,ledger-protocol,peasant-comms,remediation}.md`

**Interfaces:**
- Consumes: nothing. Produces: docs that read Threadmill/safe, with bin-filename references unchanged (those move in Phase 4).

- [ ] **Step 1: Sweep concept words, NOT filenames**

For each file, replace the orchestrator concept "Traktor"→"Threadmill" and record "Ledger"→"safe" in prose, **except**: leave `ledger-{beat,run,table,write,selftest}.mjs` filenames, the `traktor` skill path `~/.claude/skills/traktor/`, and `.ledger/` dir names intact (Phase 4 handles renames; `.ledger/` stays as backup). Use targeted edits, not blind sed, so filenames survive.

- [ ] **Step 2: Verify filenames untouched**

Run: `rg -n 'ledger-(beat|run|table|write|selftest)\.mjs' skills/traktor/SKILL.md skills/traktor/references/ | wc -l`
Expected: the same count as before the sweep (filenames preserved).

- [ ] **Step 3: Commit**

```bash
git add skills/traktor/SKILL.md skills/traktor/references/
git commit -m "docs(traktor): prose rebrand Traktor→Threadmill, Ledger→safe (filenames + .ledger/ dirs unchanged)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

---

## Phase 3 — Group C: finish the context-fill chart (wire the one missing caller)

> Recon finding: the chart is ALREADY built end-to-end — `panel-metrics.mjs --report` writes `<id>.metrics.jsonl` (lines 256-271); `dashboard.js` renders meter+sparkline+baton+banner with `BATON_AT=0.75`/`BANNER_AT=0.95` (lines 69-70, 433-436, 732-751, 833-842, 1000-1023); `/api/agent/beats` serves the series ungated (lines 1866-1899); `continuationCommand()` returns `/threadmill-resume` (lines 348-350); `peasant-comms.md` already instructs the report (lines 53-68). The ONLY missing piece: no automatic caller in the beat loop, so the series never grows and the chart stays empty. This phase adds that one caller. **Small enough to run inline — no Peasant fan-out needed.**

### Task C1: Add an automatic context-fill report to the beat

**Files:**
- Modify: `skills/traktor/bin/ledger-beat.mjs` (add an opt-in `--report-fill` that shells `panel-metrics.mjs --report` off-model)
- Test: `skills/traktor/bin/ledger-selftest.mjs` (add a case; note: in Phase 4 this file becomes `safe-selftest.mjs`)

**Interfaces:**
- Consumes: `panel-metrics.mjs --report [--id <id>]` (existing; sources fill off-model from env `CONTEXT_TOKENS_USED`/`CONTEXT_WINDOW` or `CONTEXT_FILL`, else honest `estimated` placeholder; writes `<beats_dir>/<id>.metrics.jsonl` rows `{ts, context_fill, ...}`).
- Produces: `ledger-beat.mjs <id> "<step>" --report-fill` — appends the normal beat AND fires one `panel-metrics --report --id <id>` so the series grows automatically. Default OFF (no flag = today's behavior, zero risk).

- [ ] **Step 1: Write the failing test (in ledger-selftest.mjs, near the existing beat tests ~line 785)**

```js
// S-fill: a beat with --report-fill grows the metrics series
{
  const id = "ctxfill-test";
  process.env.CONTEXT_FILL = "0.42";
  run("ledger-beat.mjs", [id, "writing", "--report-fill"], { env: process.env });
  const seriesFile = path.join(beatsDirFor(repo), `${id}.metrics.jsonl`);
  assert(fs.existsSync(seriesFile), "S-fill: metrics series file should exist after --report-fill");
  const last = JSON.parse(fs.readFileSync(seriesFile, "utf8").trim().split("\n").pop());
  assert(last.context_fill === 0.42, `S-fill: expected context_fill 0.42, got ${last.context_fill}`);
  delete process.env.CONTEXT_FILL;
}
```
(Adapt `beatsDirFor`/`assert`/`run` to the selftest's existing helpers — match the file's current style.)

- [ ] **Step 2: Run it to confirm it fails**

Run: `cd /Users/m/projects/traktor && node skills/traktor/bin/ledger-selftest.mjs 2>&1 | rg -i 's-fill|fail'`
Expected: FAIL (no `--report-fill` handling yet → series file absent).

- [ ] **Step 3: Implement `--report-fill` in ledger-beat.mjs**

After the beat line is appended (end of the normal beat path), add:
```js
// --report-fill: also fire an off-model context-fill report so the panel's series grows
// automatically on the beat loop. Cheap: panel-metrics sources the number off-model (env) or
// writes an honest `estimated` placeholder. Never blocks the beat; failure is non-fatal.
if (process.argv.includes("--report-fill")) {
  try {
    spawnSync(process.execPath,
      [path.join(BIN, "panel-metrics.mjs"), "--report", "--id", id],
      { stdio: "ignore", env: process.env });
  } catch { /* non-fatal — the heartbeat must never fail on a metrics report */ }
}
```
(Use the same `BIN`/`id` resolution the file already has; `BIN` = the bin dir — so it resolves `panel-metrics.mjs` next to itself, and after Phase 4 the symlink keeps this working.)

- [ ] **Step 4: Run the test to confirm it passes**

Run: `cd /Users/m/projects/traktor && node skills/traktor/bin/ledger-selftest.mjs 2>&1 | rg -i 's-fill'`
Expected: PASS.

- [ ] **Step 5: Syntax gate + full selftest**

Run: `node --check skills/traktor/bin/ledger-beat.mjs && node skills/traktor/bin/ledger-selftest.mjs 2>&1 | tail -3`
Expected: `node --check` clean; selftest reports all PASS (the existing count + 1).

- [ ] **Step 6: Commit**

```bash
git add skills/traktor/bin/ledger-beat.mjs skills/traktor/bin/ledger-selftest.mjs
git commit -m "feat(traktor): ledger-beat --report-fill — auto-feed the panel context-fill series on the beat

The chart was fully built but dead: nothing called panel-metrics --report on the
beat loop, so <id>.metrics.jsonl never grew. --report-fill (opt-in, off-model,
non-fatal) wires that one missing caller.

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

### Task C2: Point the beat-loop instruction at the automatic hook

**Files:**
- Modify: `skills/traktor/references/peasant-comms.md` (lines 53-68, the existing fill-report instruction)

**Interfaces:**
- Consumes: `ledger-beat.mjs --report-fill` from C1. Produces: the Peasant instruction now says to pass `--report-fill` on the beat (every few beats) instead of a separate manual `panel-metrics --report` call.

- [ ] **Step 1: Update the instruction**

In the fill-report paragraph, change the standalone `node …/panel-metrics.mjs --report` example to:
> Fold the report into your beat: pass **`--report-fill`** on your `ledger-beat.mjs` call every few beats (and immediately when you cross ~75%/~95%):
> ```
> node ~/.claude/skills/traktor/bin/ledger-beat.mjs <id> "<step>" --report-fill
> ```
> It is off-model and non-fatal (sources the fill from env `CONTEXT_TOKENS_USED`/`CONTEXT_WINDOW` or `CONTEXT_FILL`, else an honest `estimated` placeholder). Keep the rest (the `/threadmill-scr` → save baton guidance) as is.

- [ ] **Step 2: Verify**

Run: `rg -n 'report-fill' skills/traktor/references/peasant-comms.md`
Expected: the new instruction.

- [ ] **Step 3: Commit**

```bash
git add skills/traktor/references/peasant-comms.md
git commit -m "docs(peasant-comms): report context fill via ledger-beat --report-fill on the beat loop

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

### Task C3: Headless end-to-end verification of the revived chart

> No code change — a verification task proving the pipeline now feeds the chart. Headless only (machine stays cool); the full eyes-on pass is deferred D5.

**Files:** none (verification).

- [ ] **Step 1: Simulate a few fill reports growing a series**

Run:
```bash
cd /Users/m/projects/traktor
export LEDGER_BEATS_DIR="$TMPDIR/ctxtest-beats" && mkdir -p "$LEDGER_BEATS_DIR"
for f in 0.30 0.55 0.80 0.97; do CONTEXT_FILL=$f node skills/traktor/bin/ledger-beat.mjs demo "step $f" --report-fill; done
cat "$LEDGER_BEATS_DIR/demo.metrics.jsonl"
```
Expected: 4 JSONL lines, `context_fill` 0.30 → 0.97 in order.

- [ ] **Step 2: Confirm `/api/agent/beats` would serve them (shape check)**

Run: `node skills/traktor/bin/panel-metrics.mjs --series --id demo` (or read the file) and confirm each row has `ts` + `context_fill`.
Expected: rows match the file; the dashboard's `drawSparkline`/`ctxSev` consume exactly `{ts, context_fill}` so the meter + 75%/95% guides + baton (≥0.75) + banner (≥0.97) will render.

- [ ] **Step 3: Clean up the scratch beats dir**

Run: `rm -rf "$TMPDIR/ctxtest-beats" && unset LEDGER_BEATS_DIR CONTEXT_FILL`
Expected: gone. (This is a throwaway scratch dir, NOT a `.ledger/` — safe to delete.)

- [ ] **Step 4: No commit (verification only).** Record the result in the run handoff.

---

## Phase 4 — Group L4: file/dir/repo renames (⛔ GATED — wait for the user's explicit "można")

> **DO NOT START until the user says "można".** L4 renames files/dirs that the shared `~/.claude/skills` symlink resolves under live runs. Every rename is paired with an immediate backward symlink so old names keep resolving. Order matters: shim before moving on. **`.ledger/` dirs are NOT touched (backup).**

### Task L4-pre: Prove read-both on a scratch repo with BOTH `.ledger/` and `.safe/`

**Files:** none (a scratch repo under `$TMPDIR`).

- [ ] **Step 1: Build a scratch repo holding both record dirs**

```bash
S="$TMPDIR/rebrand-scratch" && rm -rf "$S" && mkdir -p "$S" && cd "$S" && git init -q
mkdir -p .ledger .safe
printf '{"base_branch":"main"}' > .ledger/run.json
# leave .safe empty-ish to simulate half-state, then test the guard
```

- [ ] **Step 2: Confirm the half-migrated guard fires (expected DIE), proving the bins notice both**

Run: `node /Users/m/projects/traktor/skills/traktor/bin/ledger-table.mjs 2>&1 | head` from `$S`.
Expected: a clear "both .safe and .ledger" half-migrated message — proving read-both detection works. (Then remove `.safe` to confirm `.ledger/`-only still resolves cleanly.)

- [ ] **Step 3: Confirm `.ledger/`-only resolves (old runs unbroken)**

Run: `rm -rf "$S/.safe" && cd "$S" && node /Users/m/projects/traktor/skills/traktor/bin/ledger-table.mjs 2>&1 | head`
Expected: resolves `.ledger/` without error.

- [ ] **Step 4: Cleanup**

Run: `rm -rf "$TMPDIR/rebrand-scratch"`

### Task L4-1: Rename the 5 bins to `safe-*.mjs` with symlink shims

**Files:**
- Rename: `skills/traktor/bin/ledger-{beat,run,table,write,selftest}.mjs` → `safe-*.mjs`
- Create (shims): `ledger-*.mjs` → relative symlink to `safe-*.mjs`

- [ ] **Step 1: git mv + relative symlink, per bin**

```bash
cd /Users/m/projects/traktor/skills/traktor/bin
for b in beat run table write selftest; do
  git mv "ledger-$b.mjs" "safe-$b.mjs"
  ln -s "safe-$b.mjs" "ledger-$b.mjs"   # backward shim (relative — survives dir rename)
  git add "ledger-$b.mjs"
done
```

- [ ] **Step 2: Update the 2 spawn-by-name strings in traktor-panel.mjs**

`skills/traktor/bin/traktor-panel.mjs` line 1202 `runBinAsync("ledger-table", …)` → `runBinAsync("safe-table", …)`; line 1602 `runBinAsync("ledger-write", …)` → `runBinAsync("safe-write", …)`. (The shim would cover it, but update the canonical name too.)

- [ ] **Step 3: Update the `run("ledger-*.mjs")` literals in safe-selftest.mjs**

In `safe-selftest.mjs`, change `run("ledger-write.mjs"…)`→`run("safe-write.mjs"…)`, and likewise for `ledger-run.mjs`/`ledger-beat.mjs`/`ledger-table.mjs` at lines 111, 202, 218, 227, 785, 837, 844, 854 (and the new S-fill case's `ledger-beat.mjs` → `safe-beat.mjs`). Leave non-ledger `run("confer.mjs"…)`/`run("bootstrap-agents.mjs"…)` untouched.

- [ ] **Step 4: Syntax gate every renamed bin + the panel**

Run: `cd /Users/m/projects/traktor && for f in skills/traktor/bin/safe-*.mjs skills/traktor/bin/traktor-panel.mjs; do node --check "$f" || echo "FAIL $f"; done`
Expected: no FAIL.

- [ ] **Step 5: Selftest via the NEW name AND the OLD shim**

Run: `node skills/traktor/bin/safe-selftest.mjs 2>&1 | tail -3 && node skills/traktor/bin/ledger-selftest.mjs 2>&1 | tail -3`
Expected: both report all PASS (new name works; old shim resolves to it).

- [ ] **Step 6: Commit**

```bash
git add skills/traktor/bin/
git commit -m "refactor(traktor): rename ledger-*.mjs → safe-*.mjs with backward symlink shims

git mv preserves history; each old ledger-*.mjs stays as a relative symlink so any
live run calling the old name still resolves. Updated the 2 spawn-by-name strings in
traktor-panel.mjs and the run() literals in safe-selftest.mjs.

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

### Task L4-2: Rename skill dirs `traktor-*` → `threadmill-*` with directory symlink shims

**Files:**
- Rename: `skills/{traktor, traktor-resume, traktor-report, traktor-save, traktor-parallel-planning, traktor-confer, traktor-uninstall}` → `threadmill*`
- Create (shims): `skills/traktor*` → directory symlinks to the new names

- [ ] **Step 1: git mv + symlink, per skill dir**

```bash
cd /Users/m/projects/traktor/skills
git mv traktor threadmill ; ln -s threadmill traktor ; git add traktor
for s in resume report save parallel-planning confer uninstall; do
  git mv "traktor-$s" "threadmill-$s" ; ln -s "threadmill-$s" "traktor-$s" ; git add "traktor-$s"
done
```

- [ ] **Step 2: Update each skill's `name:` frontmatter to the new name**

In each `threadmill*/SKILL.md`, set `name: threadmill[-suffix]`. Triggers already include both `/threadmill-*` and `/traktor-*`, so autocomplete now offers the `/threadmill-*` command and the old `/traktor-*` still text-triggers.

- [ ] **Step 3: Update internal references to the skill path**

The skills call bins via `~/.claude/skills/traktor/bin/…`. That path is a `~/.claude/skills` symlink (handled in L4-3) → keep it for now; the in-repo prose can keep `~/.claude/skills/traktor/bin/` because the symlink shim resolves it. (Do NOT mass-rewrite the install path here — the symlink shim covers it; a later cleanup pass updates prose.)

- [ ] **Step 4: Verify the dir symlinks resolve**

Run: `cd /Users/m/projects/traktor/skills && for d in traktor traktor-resume traktor-report traktor-save traktor-parallel-planning traktor-confer traktor-uninstall; do test -e "$d/SKILL.md" && echo "OK $d" || echo "BROKEN $d"; done`
Expected: all OK (old name resolves through symlink to the renamed dir).

- [ ] **Step 5: Commit**

```bash
git add skills/
git commit -m "refactor(threadmill): rename skill dirs traktor-* → threadmill-* with symlink shims + name: fields

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VtpNMNNMKgf6oZGR68aVXx"
```

### Task L4-3: Rename the local repo dir + repoint `~/.claude/skills` symlinks

**Files:** filesystem (outside the repo) — the local repo dir and the 4 install symlinks.

- [ ] **Step 1: Move the repo dir and leave a path shim**

```bash
mv /Users/m/projects/traktor /Users/m/projects/threadmill
ln -s threadmill /Users/m/projects/traktor   # path shim (belt-and-suspenders)
```
(Do this when no process is calling traktor — the user's tax-doc confer is closed. The path shim means the old path still resolves during the next step.)

- [ ] **Step 2: Repoint the 4 install symlinks to the new path + new skill-dir names**

```bash
cd ~/.claude/skills
for s in traktor traktor-resume traktor-report traktor-parallel-planning; do rm "$s"; done
ln -s /Users/m/projects/threadmill/skills/threadmill            threadmill
ln -s /Users/m/projects/threadmill/skills/threadmill-resume     threadmill-resume
ln -s /Users/m/projects/threadmill/skills/threadmill-report     threadmill-report
ln -s /Users/m/projects/threadmill/skills/threadmill-parallel-planning threadmill-parallel-planning
# keep old-named install symlinks too (back-compat) pointing at the renamed dirs via the repo path shim:
ln -s /Users/m/projects/threadmill/skills/traktor              traktor
ln -s /Users/m/projects/threadmill/skills/traktor-resume       traktor-resume
ln -s /Users/m/projects/threadmill/skills/traktor-report       traktor-report
ln -s /Users/m/projects/threadmill/skills/traktor-parallel-planning traktor-parallel-planning
```
(Also add install symlinks for `threadmill-save`, `threadmill-confer`, `threadmill-uninstall` if they were missing before — the recon showed only 4 install symlinks existed; add the new skills so they're invocable.)

- [ ] **Step 3: Verify every install symlink resolves to a SKILL.md**

Run: `for s in ~/.claude/skills/threadmill* ~/.claude/skills/traktor*; do test -e "$s/SKILL.md" && echo "OK $(basename $s)" || echo "BROKEN $(basename $s)"; done`
Expected: all OK.

- [ ] **Step 4: Sanity — a bin runs through the new install path**

Run: `node ~/.claude/skills/threadmill/bin/safe-selftest.mjs 2>&1 | tail -3`
Expected: all PASS.

- [ ] **Step 5: No git commit (filesystem outside the repo).** Record in the handoff that symlinks were repointed.

### Task L4-4: Rename the GitHub repo + update the remote

**Files:** GitHub + local git config. Runs outside the sandbox (`gh` TLS) — with user OK or via `! gh`.

- [ ] **Step 1: Rename on GitHub (GH redirects old URLs)**

Run (outside sandbox / user runs it): `gh repo rename threadmill --repo kooropatfa/traktor`
Expected: confirmation that `kooropatfa/traktor` → `kooropatfa/threadmill`.

- [ ] **Step 2: Update the local remote**

Run: `cd /Users/m/projects/threadmill && git remote set-url gh https://github.com/kooropatfa/threadmill.git`
Expected: no output.

- [ ] **Step 3: Verify fetch works against the new URL**

Run (outside sandbox): `git ls-remote gh -h refs/heads/main`
Expected: a sha for main (proves the remote resolves; GH also redirects the old URL).

- [ ] **Step 4: Push the rebrand branch**

Run (outside sandbox): `git push gh traktor-v7-smooth-chat-rebrand`
Expected: branch updated on the renamed repo.

---

## Phase 5 — Finish: full selftest, then ASK before launching the dashboard

### Task 5: Final verification + dashboard prompt

- [ ] **Step 1: Full selftest green (new names)**

Run: `node ~/.claude/skills/threadmill/bin/safe-selftest.mjs 2>&1 | tail -5`
Expected: 100% PASS.

- [ ] **Step 2: Confirm `.ledger/` backups are intact (nothing deleted)**

Run: `cd /Users/m/projects/threadmill && git status --porcelain | rg -i 'D .*\.ledger' || echo "no .ledger deletions — backup intact"`
Expected: "no .ledger deletions — backup intact".

- [ ] **Step 3: Update the run handoff in `docs/handoffs/` with the rebrand outcome + what's gated (shim removal, `.ledger/` migration await user confirmation).**

- [ ] **Step 4: ASK the user (do NOT auto-launch):**

> "Rebrand done — chcesz, żebym odpalił dashboard (`node ~/.claude/skills/threadmill/bin/traktor-panel.mjs`, port :4317), żebyś sprawdził, czy działa? Po sprawdzeniu możesz potwierdzić, że git jest OK — dopiero wtedy ruszymy usuwanie shimów i migrację `.ledger/→.safe/`."

---

## Self-Review

**Spec coverage:** L1 prose → A3/A4/B4; L2 triggers → A3/A4 + L4-2 name fields; L3 marker/env → B3; L4 file/dir/repo → L4-1..L4-4; resume/report runbook fix (#1/#5) → A1/A2; parallel-planning `.safe/planning` (#2) → B1; save name "compact" (#3) → A3; save plan-mode (#4) → B2; dead chart + resume + baton (#5) → C1/C2/C3 (found already-built except the caller; resume button + baton already exist via `continuationCommand`/baton render — verified, no rebuild). Backup constraint (no `.ledger/` deletion) → enforced in Global Constraints + 5-Step 2. Two gates → Phase 4 header + 5-Step 4. ✓

**Placeholder scan:** every code/edit step shows the actual text or code; verification steps give exact commands + expected output. No TBD/TODO. ✓

**Type/name consistency:** `--report-fill` (C1) is the flag C2/C3 reference; `safe-{beat,run,table,write,selftest}.mjs` is the consistent renamed set across L4-1/L4-3/5; `continuationCommand(repo)`→`/threadmill-resume` matches the recon; `BATON_AT=0.75`/`BANNER_AT=0.95` match dashboard.js; series row `{ts, context_fill}` matches panel-metrics + `/api/agent/beats`. ✓

**Scope:** one end-to-end plan per the user's request; the high-risk L4 is isolated behind a gate; Group C shrank to one caller once recon showed the chart was already built. ✓
