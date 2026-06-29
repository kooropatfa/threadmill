# Design — Traktor → Threadmill rebrand (safe, shim-backed) + v9 finish

**Date:** 2026-06-29
**Status:** approved in brainstorming; spec under review before writing the implementation plan.
**Reply language with the user:** Polish. **Code / commits / UI / this doc:** English.

## Context — why this work exists

The project is mid-rebrand. The naming law is settled: the orchestrator is **Threadmill**
(formerly Traktor), a worker is a **Peasant**, the run record is the **safe** (a *sejf* — what you
put in the safe *is* safe; formerly the Ledger). v9 already shipped the *behavioral* half of the
record rename (`.safe/` discovery + resolver + `--migrate-ledger` + `SAFE_*` env, all
backward-compatible, on branch `traktor-v7-smooth-chat-rebrand`, 65 commits ahead of `main`).

What is still inconsistent or unbuilt, surfaced when the user hit a wall after a `/clear`:

1. **Skill runbooks lag the bins.** The bins already read `.safe` (read-both), but
   `traktor-resume/SKILL.md` and `traktor-report/SKILL.md` still instruct the agent to look for
   "the git Ledger (`.ledger/`)" — which is why `/traktor-resume` "searched in the Ledger" and
   found nothing. `traktor-save/SKILL.md:17` admits "the rebrand is in progress."
2. **Parallel-planning writes to the wrong tier.** `traktor-parallel-planning/SKILL.md` hardcodes
   `.ledger/planning/` in *real staging commands* (`ledger-write.mjs --stage ".ledger/planning/…"`),
   while its consumer `bootstrap-agents.mjs` already prefers `.safe`. Today that produces a
   split-brain (`.safe/agents/` next to `.ledger/planning/`) the bins flag as half-migrated.
3. **The save skill's name lies.** `name: traktor-save` → the slash command is `/traktor-save`,
   not `/threadmill-scr` (autocomplete keys off `name:`, triggers are only text matches). And the
   alias `-scr` = "save-**compact**-resume" is misleading — the skill never runs `/compact`; it is
   save→`/clear`→resume. The user asked to drop "compact" from the name.
4. **Save in plan-mode lands in cloud-plans.** When the save skill runs while the agent is in plan
   mode, the only writable file is the plan file (`~/.claude/plans/…`), so the handoff lands there
   instead of the durable, git-backed `.safe/`. The skill must detect plan-mode and warn.
5. **The context-fill chart is dead and the resume button + save baton are unbuilt.** v9 Track C
   designed them; the chart infra exists in `dashboard.js`/`panel-metrics.mjs` but nothing feeds it.
6. **The user wants the WHOLE project renamed Traktor → Threadmill, everywhere** — skills, repo,
   file names, paths — without breaking anything live.

### Risk model (verified read-only)

- **One live context that matters:** a Claude session writing a tax document in a worktree
  (`planowanie-dziaalnoci-i-optymalizacja-podatkw-bria`). Its confer **already closed**
  (verdict CONSENSUS, last beat ~18 min before inspection, `next:null`). No Traktor process is
  beating right now.
- **But Traktor IS invoked from other projects** (that confer is proof), all through the shared
  symlink `~/.claude/skills/traktor*` → `/Users/m/projects/traktor/skills/…`. A future invocation
  can fire at any time, so renames touching execution paths MUST be shim-backed.
- **No on-disk `.ledger/`/`.safe/` runs exist outside the traktor repo** (deep scan incl. ignored).
  So migrating `.ledger/→.safe/` on disk in *other* projects is moot — nothing to migrate.

## Guiding principle: *write-new, read-both, shim-old*

Every element gets a new Threadmill/safe name, but the old name never disappears abruptly — it
survives as a **symlink** (files/dirs) or a **detected fallback** (marker/env/on-disk `.ledger/`).
A live process calling an old name always hits its target.

## Hard constraints (user-set)

- **Nothing is deleted from existing `.ledger/` dirs.** They are the user's backup until he
  explicitly confirms git is fixed. So this plan does NOT run `--migrate-ledger` (git mv
  `.ledger`→`.safe`), does NOT remove the symlink shims, and removes no `.ledger/` file. Only
  read-both/write-new + add-new-names-beside-old. Shim removal + on-disk migration = a separate
  later pass, gated on the user's confirmation.
- **One plan, end-to-end, maximally parallel + autonomous.** Not split per phase. The two human
  gates remain: L4 waits for the user's "można"; Group C's Peasant fan-out needs a fresh heat OK at
  launch. Between gates the run proceeds autonomously.
- **On finish, ASK before launching the dashboard** so the user can verify it works — do not
  auto-launch the panel.

## Four layers, by risk

| Layer | What | Risk | Backward shim |
|---|---|---|---|
| **L1 Prose** | "Traktor"→"Threadmill", "Ledger"→"safe" in SKILL.md, references/, code comments, panel UI | none | n/a |
| **L2 Triggers/names** | skill `name:` fields, `/threadmill-*` aliases, `/threadmill-pp` | none (add, never remove triggers) | old triggers stay |
| **L3 Marker/env** | `TRAKTOR-META`→`THREADMILL-META`, `LEDGER_*`/`HUB_*`→`SAFE_*` | low | read-both: still detect old |
| **L4 File/dir names** | bins `ledger-*.mjs`→`safe-*.mjs`; skill dirs `traktor-*`→`threadmill-*`; local repo dir; `~/.claude/skills` symlinks; GitHub repo | **high** (shared symlink under live runs) | **symlink old→new** |

**L1–L3 need no quiet window** — they never touch execution paths. **Only L4 needs a quiet window**
(no process mid-invocation during a git-mv). The user's one live context has its confer closed, so
the window is open — and the symlink shims mean even a brand-new invocation right after L4 still
resolves the old name.

## Execution order

1. ✅ **Panel off.** Kill `traktor-panel.mjs` on :4317 + `caffeinate` (done — frees the panel files
   that Group C edits, and cools the machine).
2. **Group A — prose + triggers (L1/L2), inline, atomic commits:**
   - A1. `traktor-resume/SKILL.md` + `traktor-report/SKILL.md`: rewrite the runbook to "safe
     (`.safe/`, fallback `.ledger/` → `.agents-hub/`)" instead of "the git Ledger". (Fixes #1/#5-search.)
   - A2. Add `/threadmill-*` trigger aliases across resume/report/save/confer; add **`/threadmill-pp`**
     (+`/traktor-pp`) to parallel-planning. (User request.)
   - A3. `traktor-save/SKILL.md`: drop "compact" → primary `/traktor-save` (and `/threadmill-save`
     post-rename); fix the description. (Fixes #3.)
   - A4. Prose "Traktor"→"Threadmill", "Ledger"→"safe" across SKILL.md / references / bin comments / panel UI.
3. **Group B — path logic (safe, not file renames), inline, atomic commits:**
   - B1. `traktor-parallel-planning/SKILL.md`: rewrite the real `--stage`/`--edit-cmd` commands to
     take the dir name from the resolver (prefer `.safe`), so planning writes `.safe/planning/`.
     (Fixes #2 — the split-brain. After this, parallel-planning writes `.safe/planning/`.)
   - B2. `traktor-save/SKILL.md`: detect plan-mode; warn that `.safe/` is unwritable there and the
     handoff is NOT durable. (Fixes #4.)
   - B3. Marker/env read-both (L3): write `THREADMILL-META`/`SAFE_*`, still detect old
     `TRAKTOR-META`/`LEDGER_*`/`HUB_*` on read.
4. **Group C — dead chart + resume button + save baton (v9 Track C/A), as a Threadmill run with
   Peasants** (disjoint files; the only hot/fan-out step). **The fan-out spawns multiple Peasant
   processes (tokens + CPU heat), so it requires a fresh explicit user OK at the moment of launch —
   per the user's hard rule that compute heat is a first-class cost. The plan must pause for that OK
   before dispatching Peasants; it never silently launches the fan-out.**
   - C1. `m-ctx-report`: Peasant reports `context_fill` on the beat loop (cascade
     env `CONTEXT_TOKENS_USED/WINDOW` → session transcript → coarse estimate; cadence every few
     beats + on crossing 75%/95%). `panel-metrics.mjs` + `references/peasant-comms.md` + SKILL.md.
   - C2. `m-ctx-chart`: revive the existing sparkline+meter in `dashboard.js`; confirm
     `/api/agent/beats` serves the series for live runs. Mostly verification of dormant code.
   - C3. `m-ux-resume`: a "Resume" affordance on every stopped run showing the copyable
     `/threadmill-resume` command (reuse `continuationCommand()` dashboard.js:331). No auto-launch (D2).
   - C4. `m-ctx-baton`: a save baton with a sejf icon delivering the save command to the agent;
     yellow ≥75%, red ≥95%.
5. **L4 — GATED, waits for the user's explicit "można":**
   - 5a. Bins `git mv ledger-*.mjs → safe-*.mjs` (beat/run/table/write/selftest), each with a
     **relative symlink** old→new; sweep `runBinAsync("ledger-…")` + `node …/ledger-*.mjs` refs.
   - 5b. Skill dirs `git mv skills/traktor → skills/threadmill` (+ the six `traktor-*` skills),
     each with a directory symlink old→new.
   - 5c. `mv /Users/m/projects/traktor → projects/threadmill`; leave `projects/traktor` as a symlink
     (belt-and-suspenders); then repoint the 4 `~/.claude/skills` symlinks to the new path.
     **Order: mv + path-shim FIRST, then repoint symlinks** — no instant where a symlink dangles.
   - 5d. GitHub `gh repo rename threadmill` (GH redirects old URLs) + `git remote set-url`.

## Safety invariant after L4

Every old name — file, skill dir, repo path, GitHub URL — has a live shim/redirect. A live process
calling `~/.claude/skills/traktor`, `node …/ledger-table.mjs`, or `projects/traktor/…` resolves
through the symlink chain. **Shims and the existing `.ledger/` content stay in place — this plan
removes neither.** Shim removal and on-disk `.ledger/→.safe/` migration are a separate later pass,
gated on the user's explicit confirmation that git is fixed (hard constraint above).

## Components & boundaries (each independently testable)

- **Resolver (already built):** `ledger-write.mjs` `resolveLedgerDir()` (:265-272) + run.json base
  (:162-173) — prefer `.safe`→`.ledger`→`.agents-hub`, half-migrated guard. Skills only *reflect*
  this in prose; they do not reimplement it. Mirror in `bootstrap-agents.mjs:26-41`.
- **Skill runbooks (A/B):** pure text; the unit is "what the agent is told to read/write". Testable
  by grep + a fresh-repo dry run of parallel-planning.
- **Panel chart pipeline (C):** producer (`panel-metrics --report` in the beat loop) → series file
  (`<id>.metrics.jsonl`) → `/api/agent/beats` → renderer (`dashboard.js` sparkline). Each stage
  testable in isolation headless.
- **Rename shims (L4):** the unit is "old name still resolves". Testable by calling every old path
  after the mv and asserting success.

## Verification (end-to-end)

1. **A/B:** `rg 'the git Ledger' traktor-resume traktor-report` = empty; `/traktor-save` autocompletes
   and its text says save→clear→resume (no "compact"); on a fresh repo, parallel-planning creates
   `.safe/planning/` not `.ledger/planning/`; typing `/threadmill-pp` triggers parallel-planning.
2. **C (headless, not eyes-on — machine stays cool; full visual pass is deferred D5):** run the panel
   headless; a Peasant reporting fill grows its `<id>.metrics.jsonl`; its row shows a rising sparkline;
   75%/95% thresholds fire; a Peasant with no metrics shows no chart (graceful); the resume button on
   a stopped run shows the correct copyable `/threadmill-resume` with that run's worktree+branch.
3. **L4 (gated):** a **scratch repo holding BOTH `.ledger/` and `.safe/`** → `safe-selftest.mjs` 100%,
   including: a `.ledger/`-only repo still resolves (old runs unbroken); every old file/skill name
   resolves via shim; `node --check` on all bins. Only after this → repoint symlinks + GitHub rename.
4. **Sandbox caveats:** `gh` fails in the sandbox (TLS `x509: OSStatus -26276`) and `kill`/`pkill`
   are blocked — those steps run with `dangerouslyDisableSandbox` after explicit user OK, or the user
   runs them via `! gh …`.

## Out of scope (deferred — see velvet-knitting-cookie.md D-list)

- D1 per-milestone model & tested-QA economy · D2 panel auto-resume (`/api/resume`) · D4 coupled-Brain
  Threadmill · D5 full eyes-on browser verification · D6 demo refresh for v8/v9 · D7 per-Peasant
  needs-you in chat. Also out (gated on user confirmation, NOT this plan): `--migrate-ledger`
  (`.ledger/→.safe/` on disk), removing the shims, deleting any `.ledger/` file; the global
  `~/.claude/CLAUDE.md` prose edit (mentions "traktor").

## Open dependency

Group C is the v9 finish; it can land on the existing `traktor-v7-smooth-chat-rebrand` branch (which
already carries v9). A/B can land there too. L4 is the riskiest and lands last, gated. Merge of the
whole branch to `main` (so changes are active machine-wide) is a separate, with-the-user step after
the scratch-repo selftest passes.
