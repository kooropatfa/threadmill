# Handoff — run-handoff protocol + 1-minute status cadence (live session log)

> **Live handoff for the session of 2026-06-11.** Updated and committed at every material step so a
> successor agent (or the same agent after a context reset / account switch) can resume with zero
> re-discovery. Read STATUS first, then the task list, then notes.

## STATUS (update on every material transition)

- **Last updated:** 2026-06-11 — ALL skill edits done (A handoffs, B peasant cadence, C orchestrator
  monitor + table, + successor-Threadmill gap fix e5b6cdf). Pushing branch = release.
- **Branch:** `hooper/workflow-viz` (this repo, `/Users/m/projects/traktor`)
- **Phase:** done — release (push) in progress
- **Blocked on:** nothing. Brain capture parked: committed locally in `~/.brain/hooper-brain` on
  branch `brain-sync/capture-environment-setup-agent-fleet-en-636170`, push failed (DNS) — user said
  skill fix is the priority; push the Brain branch later/on request.

## The user's ask (verbatim intent, distilled)

1. **Brain capture:** add `docs/agent-env-quirks.md` to the Hooper Brain as an *environment-setup*
   note (name it well). NOTE: the 2026-06-09 handoff locked "env quirks stay in the threadmill repo,
   NOT the Brain" — resolution: the file in this repo **stays the canonical home** (the skill keeps
   pointing here); the Brain additionally gets a copy/capture for org-wide visibility. User's
   explicit instruction today overrides the old lock for the *copy*, not for the canonical location.
2. **Fix the threadmill skill** (4 changes):
   a. **Run handoff protocol** — a handoff file MUST live in `docs/handoffs/` of the repo the run
      works on (it travels with the project; Threadmill keeps no user-home folder — everything lives
      in-repo + `../<project>-worktrees/`). The Threadmill (orchestrator) continuously writes the status
      of everything into it, so a successor agent can take over cold.
   b. **Handoff cleanup** — when the work a handoff describes is finished, the agent asks the user,
      then deletes/archives it. Stale handoffs must not accumulate.
   c. **Peasant cadence ~1 min** — every Peasant writes status/heartbeat + "what I'm doing" about
      every minute (not every few minutes), so the run is legible live.
   d. **Threadmill cadence ~1 min** — unless busy with a more important supervisory task, the Threadmill
      checks all Peasant statuses every ~minute and renders the status table.
3. **Commit every logical step; release** — push the branch when done ("wypuszczuj traktor").
4. **This session itself** follows rule 2a/2c: this very file is the live handoff, updated+committed
   per step.

## Task list

- [x] Read whole skill (SKILL.md + 5 references) — no handoff concept exists anywhere in the skill;
      heartbeat is ~3 min; beacon commits only on material transitions; Threadmill triages on wakes.
- [x] Commit prior-session artifacts: `docs/agent-env-quirks.md`, `docs/handoffs/2026-06-09-*.md`
      (e9d6931)
- [x] Commit this handoff (a73ad50)
- [~] Brain: capture written + validated (`schema_ok: true`), committed locally on
      `brain-sync/capture-environment-setup-agent-fleet-en-636170` in `~/.brain/hooper-brain`;
      PUSH PENDING (DNS failure + user deprioritized) — finish with:
      `cd ~/.brain/hooper-brain && git push -u origin brain-sync/capture-environment-setup-agent-fleet-en-636170`
      then report the PR link. NOTE: do this only after the skill work is shipped.
- [x] Skill edit A: run-handoff protocol — new `references/handoffs.md` (location=working repo,
      single writer, shape, cadence, cleanup ritual, anti-patterns) + SKILL.md (Threadmill role, Phase 3,
      new "run handoff" section) + hub-protocol.md (boot ritual step 1b) + launch-modes.md (wave 0)
- [x] Skill edit B: Peasant 1-minute status cadence — peasant-comms.md (clock 1 → ~1 min beats at
      step boundaries, death threshold stays T_liveness; clock 2 → beacon fold every ~60s + material
      transitions) + SKILL.md three-clocks + field-yml-schema.md (new `status_cadence: 60s` knob,
      last_heartbeat/beacon descriptions)
- [x] Skill edit C: Threadmill 1-minute monitor + status table — peasant-comms.md (new "monitor cadence
      ~60s + status table" section with the table format; tree runs on every pass; fold pass doubles
      as peasant ~1-min thread triage) + SKILL.md (monitoring = default activity) + launch-modes.md
      (runbook + nudge latency) + hub-protocol.md (deadlock scan on every pass)
- [ ] Push `hooper/workflow-viz` to remote (= release; skill is consumed via symlink
      `~/.claude/skills/threadmill` → this repo, so local is live immediately)

## Notes for a successor

- Out of scope, do NOT touch: `docs/03-hosting-comparison.html` (untracked, other workstream),
  modified `docs/superpowers/specs/2026-06-08-superset-launch-test-log.md`, local `main` (ahead 4 of
  `gh/main` with hosting-doc commits — separate thread).
- Brain mechanics: config at `~/.brain/hooper-brain/brain.config.yml`; run brain-sync with
  `BRAIN_CONFIG=~/.brain/hooper-brain/brain.config.yml`. Writes to `~/.brain` require sandbox bypass.
- Skill editing pairs with `superpowers:writing-skills` — keep SKILL.md terse, mechanics in
  `references/`, one-line pointers in SKILL.md.
- Commit style: `feat(<skill>):` / `docs(<skill>):`, atomic, stage by name, Claude co-author trailer.
