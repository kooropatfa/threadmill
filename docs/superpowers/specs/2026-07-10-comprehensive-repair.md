# Spec — comprehensive repair run (2026-07-10)

Source-of-truth document for the `repair/comprehensive` run. Compiled from live-run bug reports,
open PRs, and user directives (sessions 2026-07-02 → 2026-07-10). The pp planning anchors to THIS
file; every milestone must cite the section it implements (`cites:`). Work not covered here goes
to the decision queue / backlog — never silently built.

## §1 Fix A — /clear leaves the wrong cwd (hit live, confer-plan-panel run)

After /clear the shell resets to the session's original cwd (e.g. a superset worktree), not the
repo the run lives in. The next command then reads/writes a WRONG checkout.

Required behavior:
- **§1.1** `/t-scr` (threadmill-save) writes every handoff with a `## Filesystem context` section
  at the TOP: repo ABS path + hard `cd <repo-abs>` as the first instruction of next_step + the
  sibling worktrees that MUST NOT be written.
- **§1.2** `/threadmill-resume` guard: when the handoff's repo-abs ≠ the current repo, print the
  exact `cd <repo-abs>` and ABORT (report-only, zero writes). No auto-cd. (USER DECISION, locked
  2026-07-02.)
- **§1.3** The 2026-07-01 confer-plan-panel handoff demonstrates the target shape.

## §2 Fix B — fork inherits committed .safe/run.json (hit live, confer-plan-panel run)

A branch forked from a run branch inherits `.safe/run.json` + `agents/` of a COMPLETED run; the
panel then counts ghost Peasants (15 instead of 5) and shows a ghost run.

Required behavior (USER DECISION, locked 2026-07-02 — BOTH mechanisms):
- **§2.1 Detect-on-read:** bootstrap AND resume treat a `run.json` whose `base_branch` ≠ current
  branch as INHERITED → archive it (e.g. `run-<base>-INHERITED.json` + `agents-<base>-INHERITED/`)
  and continue with a fresh record, instead of today's "not this run → stop".
- **§2.2 Fork-time archival:** the documented fork/branch ritual archives `run.json` + `agents/`
  (mirror of commits `191209f`/`0304636` which archived `planning/`).
- **§2.3** `safe-write.mjs` already carries defensive base_branch reads (~l.188-225) — extend,
  do not replace.

## §3 Fix C — Agent `isolation: worktree` detaches Peasants from the run branch (reported by the familyhub/two-rooms-calendar run, 2026-07-10)

Harness `isolation: worktree` creates the agent worktree from the repo's DEFAULT branch, not from
`run.json.base_branch`. Six W0 Peasants landed on wrong-base branches; uncommitted work of one was
destroyed at TaskStop; PRs were unmergeable into the run branch.

Required behavior:
- **§3.1** `skills/threadmill/SKILL.md` (Phase 2) + `references/launch-modes.md`: EXPLICIT ban —
  never use Agent `isolation: worktree` for Peasants.
- **§3.2** Mandatory pattern: the orchestrator itself runs
  `git worktree add <worktrees_root>/<slug> -b <id>/<slug> <base_branch>` and passes the READY
  path + branch in the Peasant's prompt.
- **§3.3** Original report preserved verbatim below (Appendix A).

## §4 Open PRs — absorb or merge (all three; none has review comments)

- **§4.1 PR #21** `fix/bootstrap-agents-safe-worktree` (MERGE + VERIFY): bootstrap-agents.mjs
  honors `SAFE_WORKTREE`/`LEDGER_WORKTREE`/`HUB_WORKTREE` env override (escape hatch for
  half-migrated repos); selftest S1b + adjusted S1; docs/bugs writeup + audit JSON + artifact.
  Claims to verify locally: selftest 62/62; S1b rescue works; guard still bites without env.
- **§4.2 PR #22** `proposal/t-scr-completeness-audit` (IMPLEMENT — proposal doc only): add
  Step 1.5 completeness audit + `scr-audit.mjs` gating /clear: handoff/resume/checklist non-empty
  with concrete next_step; grep staged safe files for skeleton markers (`_Fill from`, `TODO`,
  `_(...)_`) → FAIL; detect scratchpad//tmp/off-git-beats content without committed distillate →
  WARN + ack; "type /clear" printed only after exit 0. (Same failure family as §1 — one area.)
- **§4.3 PR #24** `fix/peasant-must-commit` (MERGE): launch-modes anti-pattern section "the
  peasant MUST commit — never tell it not to" (uncommitted work is invisible to `git merge`;
  empty merge is green); brief wording "commit atomically on your branch, do NOT push"; recovery
  via grep-for-introduced-string, never "build green" alone. SKILL.md one-line rule at wave launch.

## §5 Ledger purge — "always safe" (USER DIRECTIVE)

- **§5.1** No live "ledger" wording anywhere: 52 live files on the base (skills texts, bins'
  messages/comments, field.yml, README, docs). Generated aliases (`skills/_aliases/`) covered by
  regeneration.
- **§5.2** Renames with all-callers sweep: `references/ledger-protocol.md` → `safe-protocol.md`;
  `threadmill-parallel-planning/references/planning-ledger.md` → `planning-safe.md`; drop the 5
  `ledger-*.mjs` symlinks in bin/ and update every caller (resume/pp/save skills call
  `~/.claude/skills/traktor/bin/ledger-write.mjs`; check the ~/.claude/skills symlink farm).
- **§5.3** Decisions to queue (recommendations): `LEDGER_*` env aliases — code accepts silently,
  docs stay silent; `.ledger` resolver fallback — hard error + `--migrate-legacy` hint instead of
  silent fallback; `.ledger.bak/` — stays (user backup, not live usage).
- **§5.4** Machine-wide sweep: any live `.ledger/` in other repos → migrate (`--migrate-legacy`)
  / copy to `.safe`.

## §6 Instructions cleanup — no more heat gating (USER DIRECTIVE)

- **§6.1** The heat/"ask before burning resources" clauses live ONLY in global
  `~/.claude/CLAUDE.md` (l.92-105). Remove heat/overheating language and the ask-before-heavy-
  fan-out gate; keep naming the scale factually (no permission asks). Rationale: the heat came
  from an unoptimized dashboard, since rewritten; user declared it a non-risk and ordered the
  cleanup.
- **§6.2** Record the preference in agent memory (feedback type).

## §7 Safe architecture — audit + optional remote (USER DIRECTIVE)

- **§7.1** Revisit the ORIGINAL design assumptions of the safe (how it was first conceived:
  commit/merge logic, branch model — README, protocol reference, early docs/commits) and assess
  the current implementation against them. Deliverable: written assessment.
- **§7.2** Safes must persist across sessions (today: commits on the run branch, local-only) and
  OPTIONALLY push to the remote — a `field.yml` knob (e.g. `safe.push`) + a dashboard toggle.
  Design the push path safely (multi-machine, beat conflicts, force-with-lease considerations).
- **§7.3 Backlog as a first-class safe citizen:** every project has a safe-level backlog
  (`.safe/backlog/` — embryo already exists on run branches). Formalize the ticket format +
  write/read contract (deferred items from runs and "defer-to-backlog" anchoring decisions land
  there).

## §8 Comms + context-fill (USER DIRECTIVE — audit existing, then delta)

Already exists: `--send/--reply` git threads (peasant↔peasant); panel chat tab (v7 m-b1…b5, SSE);
context-fill on every beat (f5) + metrics.jsonl.
- **§8.1** User↔Peasant communication live from the dashboard — audit the chat tab end-to-end;
  fix/finish so a message from the panel reaches the Peasant (inbox) and the reply renders live.
- **§8.2** Context-fill thresholds → dashboard alert + recommendation "/clear now" vs "/t-scr
  now"; Peasants AND the orchestrator report their own fill.
- **§8.3** Backlog list rendered in the dashboard (ticket format from §7.3).
- **§8.4** Optional auto-nudge via inbox when an agent crosses the fill threshold.

## §9 Durable capture — automatic, never ask-first (meta-issue from PR #21; user flagged repeatedly)

- **§9.1** Skill-level contract: any bug, audit result, artifact, memory-derived rationale or
  decision an agent produces is written to the durable tier (repo file + handoff entry; tool-repo
  PR for tooling bugs) IN THE SAME STEP that produces it. The transcript and /tmp are not records.

## §10 Run mechanics (this run itself)

- **§10.1** Base `gh/main` @ e0289c7; run branch `repair/comprehensive`; worktree
  `../threadmill-worktrees/comprehensive-repair`; record `.safe/` created fresh by bootstrap.
- **§10.2** Planning: full /t-pp contract with P1.5 three-way confer
  (codex=gpt-5.5:high, agy="Gemini 3.1 Pro (High)"; agy runs OUTSIDE the sandbox — it binds a
  local port) and P6 finisher /simplify → /code-review. USER DECISIONS locked 2026-07-09/10.
- **§10.3** Execution honors the NEW live contract from PR #23: ready-to-build approvals
  (`.safe/approvals/<id>.json`) before any Peasant starts; milestones carry `cites:` to this spec.
- **§10.4** /t-scr checkpoint between P7 and execution (user request).
- **§10.5** Dev repo = live-skills source (symlinks read it live) → repo writes need
  dangerouslyDisableSandbox; commits plain local `--no-verify` + trailers until the branch gets a
  remote; promote to main = ask-each-time.

## §11 Fix D — confer.mjs entrypoint guard silently no-ops under symlinked invocation (HIT LIVE IN THIS RUN, 2026-07-10)

The f1 "importable entrypoint" guard compares `import.meta.url` (Node resolves the CLI entry
through realpath) with `pathToFileURL(process.argv[1])` (the literal, symlinked argv path).
Invoked via the documented install path `~/.claude/skills/traktor/bin/confer.mjs` — a symlink
farm pointing into the repo — the two URLs differ, `main()` never runs, and the process exits
**0 with no output and no error**. Every skill runbook cites the symlink path, so after e0289c7
landed on the main checkout, EVERY confer.mjs CLI call machine-wide became a silent no-op
(discovered when this run's P1.5 `--open` "succeeded" without creating the thread).

- **§11.1** Fix: realpath both sides before comparing (e.g. `fs.realpathSync(process.argv[1])`),
  keeping the import-without-side-effects property intact.
- **§11.2** Regression: a selftest case MUST invoke confer.mjs THROUGH a symlink and assert
  non-empty output (silent-success is the worst failure mode).
- **§11.3** Audit result (2026-07-10): `pathToFileURL` guard exists ONLY in confer.mjs — no other
  bin affected; keep the audit assertion in the selftest anyway.
- **§11.4** Interim workaround used by this run: invoke confer.mjs via its real path in the run
  worktree.

## §12 Handoff completeness standard + STOP-and-document escalation (PRs #25/#26, added 2026-07-11 by user directive)

Absorb PRs #25 (`docs/handoff-completeness-standard`) and #26 (`fix/tscr-completeness-impl`) —
both INTENTIONALLY overlap area A and PR #22; their own instruction: "merging agent distills/
unifies; do not fork; do not drop detail". Origin: real familyhub failures 2026-07-11
(empty-skeleton records, untracked briefs vanishing on /clear, deliverables left as TODO prose,
local commits never pushed — invisible to a successor on another machine).

- **§12.1 Completeness is MANDATORY** (→ `references/handoffs.md`, distill with #25): a handoff
  is real, committed, **PUSHED** files — never TODO/skeleton/instruction deliverables; every
  field filled verbatim (ABS paths; dispatched agents = worktree→branch→PR; ephemeral =
  recoverable yes/no + verbatim if no).
- **§12.2 Dual-level detail + per-CLI mapping** (→ handoffs.md): `↳ DETAIL:` sub-bullets so a
  low-effort model executes without guessing; action→tool mapping per CLI (Claude/Codex/
  Antigravity — AGY has no `Skill`, loads via `view_file`, edits via `write_to_file`/
  `replace_file_content`, subagents via `invoke_subagent`).
- **§12.3 Hard 5-point verify-before-clear gate** (→ `skills/threadmill-save/SKILL.md`, distill
  with #26): (1) `git status --porcelain` empty; (2) branch NOT ahead of remote —
  `git rev-list @{u}..HEAD` empty (PUSH mandatory); (3) every promised deliverable is a real
  pushed file (grep TODO/skeleton); (4) `scr-audit.mjs` exit 0 if present; (5) beacon epoch
  fence ok. Any fail → STOP, fix, re-verify.
- **§12.4 Pre-write checklist additions** (→ threadmill-save SKILL.md): promised deliverables
  become real committed+pushed files; per-CLI mapping included; out-of-repo sources (e.g.
  `~/Downloads` assets) flagged as needing read access (a sandboxed successor is blocked).
- **§12.5 STOP-and-document escalation obligation** (→ handoffs.md + cross-ref rc4/§9): any
  agent hitting something wrong/suspicious MUST stop, document the cause precisely, open the
  most detailed possible PR to kooropatfa/threadmill (engine) or kooropatfa/brain (Brain), and
  tell the human. Over-reporting is fine; under-reporting is the failure.
- **§12.6 This run's own /t-scr follows §12** — including PUSHING `repair/comprehensive` to the
  gh remote before /clear (supersedes §10.5's "no remote push" for the handoff gate; plain
  `--no-verify` commits stay).
- **§12.7 muzg-knowledge PR #16** — Brain capture of this principle; NO repo action here (Brain
  PRs are human-merged; the ingestion pipeline classifies). Recorded for provenance only.

---

## Appendix A — original familyhub report (verbatim copy)

# THREADMILL BUG — isolation:worktree odkleja Peasantów od gałęzi runu

Zapisane 2026-07-10 podczas egzekucji two-rooms-calendar. Do naprawy w projekcie Threadmill.

## Co się zjebało

Dispatchując 6 Peasantów W0 użyłem parametru **`isolation: worktree`** w narzędziu Agent. Ten
mechanizm harnessa tworzy świeży git worktree z **domyślnej gałęzi bazowej repo** (main/flaxen-course
@ 7d1d234), a NIE z gałęzi mojego runu `safe/two-rooms-calendar-planning`. Efekt:

- Każdy Peasant dostał worktree pod `/Users/m/projects/familyhub/.claude/worktrees/agent-<id>` na
  gałęzi `worktree-agent-<id>` startującej od 7d1d234.
- Ich praca była ODKLEJONA od mojego planu/runu: cr-overlap (17 testów zielonych) i cr-legacy
  (features.ts+index.astro) niezacommitowane na złej bazie; pc-assets worktree usunięty przy TaskStop
  (praca przepadła).
- Nie dało się zebrać ich PR-ów w kontekście gałęzi runu — bo nie wyrastały z niej.

## Dlaczego to błąd (Threadmill contract)

Threadmill Phase 2 mówi: **Threadmill (orchestrator) tworzy worktree per-milestone z gałęzi runu**,
na predefiniowanych gałęziach (`m3/<slug>`), i przekazuje Peasantowi GOTOWĄ ścieżkę. Peasant NIE
tworzy własnego worktree i NIE używa harnessowego isolation. Ja zrzuciłem tworzenie worktree na
harness (`isolation: worktree`), który nie wie nic o `base_branch` z run.json — złamałem izolację runu.

## Jak naprawić (poprawny wzorzec)

Zamiast `isolation: worktree` w Agent, orchestrator ROBI SAM przed dispatchem:
```
git worktree add <worktrees_root>/<milestone-slug> -b <milestone-id>/<slug> safe/two-rooms-calendar-planning
```
i przekazuje Peasantowi w prompcie GOTOWĄ ścieżkę + gałąź. Peasant `cd` tam, pracuje, commituje na
tej gałęzi (wyrasta z gałęzi runu), pushuje, otwiera PR. Wtedy wszystkie PR-y są mergowalne do
gałęzi runu / main w kontekście planu.

## Fix docelowy w skillu Threadmill

Skill Threadmill / launch-modes powinien JAWNIE ostrzegać: **NIE używaj Agent isolation:worktree do
Peasantów** — bo tworzy worktree z domyślnej bazy, nie z base_branch runu. Zamiast tego orchestrator
tworzy worktree ręcznie z `run.json.base_branch`. Zgłosić jako human-escalation do skilla (nie
edytować skilla samemu — user-facing). Powiązane: [[project_threadmill_planning_base_setup]]
[[project_ledger_safe_collision_infra_debt]].

## Uratowanie pracy zatrzymanych Peasantów
- cr-overlap-per-room: diff w /Users/m/projects/familyhub/.claude/worktrees/agent-ab7ea8daa3048dd8c
  (M src/lib/class-overlap.ts + test, 17 testów). PRZENIEŚĆ na gałąź runu.
- cr-legacy-calendar-on: diff w agent-a8e9db45efcde2f13 (M features.ts + index.astro). PRZENIEŚĆ.
- pc-assets-brands: worktree usunięty — POWTÓRZYĆ (tylko kopiowanie/resize logo, tanie).
