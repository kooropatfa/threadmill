# Handoff — run-handoff protocol + 1-minute status cadence (live session log)

> **Live handoff for the session of 2026-06-11.** Updated and committed at every material step so a
> successor agent (or the same agent after a context reset / account switch) can resume with zero
> re-discovery. Read STATUS first, then the task list, then notes.

## STATUS (update on every material transition)

- **Last updated:** 2026-06-11 (session start)
- **Branch:** `hooper/workflow-viz` (traktor repo, `/Users/m/projects/traktor`)
- **Phase:** setup — handoff created, prior-session artifacts being committed
- **Blocked on:** nothing

## The user's ask (verbatim intent, distilled)

1. **Brain capture:** add `docs/agent-env-quirks.md` to the Hooper Brain as an *environment-setup*
   note (name it well). NOTE: the 2026-06-09 handoff locked "env quirks stay in the traktor repo,
   NOT the Brain" — resolution: the file in this repo **stays the canonical home** (the skill keeps
   pointing here); the Brain additionally gets a copy/capture for org-wide visibility. User's
   explicit instruction today overrides the old lock for the *copy*, not for the canonical location.
2. **Fix the traktor skill** (4 changes):
   a. **Run handoff protocol** — a handoff file MUST live in `docs/handoffs/` of the repo the run
      works on (it travels with the project; Traktor keeps no user-home folder — everything lives
      in-repo + `../<project>-worktrees/`). The Traktor (orchestrator) continuously writes the status
      of everything into it, so a successor agent can take over cold.
   b. **Handoff cleanup** — when the work a handoff describes is finished, the agent asks the user,
      then deletes/archives it. Stale handoffs must not accumulate.
   c. **Peasant cadence ~1 min** — every Peasant writes status/heartbeat + "what I'm doing" about
      every minute (not every few minutes), so the run is legible live.
   d. **Traktor cadence ~1 min** — unless busy with a more important supervisory task, the Traktor
      checks all Peasant statuses every ~minute and renders the status table.
3. **Commit every logical step; release** — push the branch when done ("wypuszczuj traktor").
4. **This session itself** follows rule 2a/2c: this very file is the live handoff, updated+committed
   per step.

## Task list

- [x] Read whole skill (SKILL.md + 5 references) — no handoff concept exists anywhere in the skill;
      heartbeat is ~3 min; beacon commits only on material transitions; Traktor triages on wakes.
- [ ] Commit prior-session artifacts: `docs/agent-env-quirks.md`, `docs/handoffs/2026-06-09-*.md`
- [ ] Commit this handoff
- [ ] Brain: sync clone (needs sandbox bypass for `~/.brain` — user approved), write capture to
      `_inbox/`, validate, `contribute`, report PR URL
- [ ] Skill edit A: run-handoff protocol (new `references/handoffs.md` + SKILL.md wiring + cleanup
      ritual) — commit
- [ ] Skill edit B: Peasant 1-minute status cadence (peasant-comms.md + SKILL.md three-clocks) — commit
- [ ] Skill edit C: Traktor 1-minute monitor + status table (peasant-comms.md tree intro + SKILL.md +
      launch-modes runbook) — commit
- [ ] Push `hooper/workflow-viz` to remote (= release; skill is consumed via symlink
      `~/.claude/skills/traktor` → this repo, so local is live immediately)

## Notes for a successor

- Out of scope, do NOT touch: `docs/03-hosting-comparison.html` (untracked, other workstream),
  modified `docs/superpowers/specs/2026-06-08-superset-launch-test-log.md`, local `main` (ahead 4 of
  `gh/main` with hosting-doc commits — separate thread).
- Brain mechanics: config at `~/.brain/hooper-brain/brain.config.yml`; run brain-sync with
  `BRAIN_CONFIG=~/.brain/hooper-brain/brain.config.yml`. Writes to `~/.brain` require sandbox bypass.
- Skill editing pairs with `superpowers:writing-skills` — keep SKILL.md terse, mechanics in
  `references/`, one-line pointers in SKILL.md.
- Commit style: `feat(traktor):` / `docs(traktor):`, atomic, stage by name, Claude co-author trailer.
