# An agent skips the record for hours, and a successor cannot take over a finished run

**Filed:** 2026-12-28
**Reported from:** one Claude Code session on `familyhub`, 2026-12-27/28, working beside and then
after a Codex run.
**Severity:** for about five hours the work could not be handed to another agent without loss.
The documented takeover write failed.
**Status:** OPEN. This report changes no code.

## Setup

Two agents, one repository.

- Codex (another harness) ran `druk-3d-357e3f9f`. Record: local branch `safe/druk-3d-357e3f9f`,
  worktree `familyhub-worktrees/druk-3d-357e3f9f/_safe`. Base: `optimize-3d-skill-357e3f9f`.
  `run.json` status: `done`.
- A Claude Code session was asked by the owner to add work beside it, and later to take over when
  Codex ran out of credits.

The owner had to ask twice (in Polish): "wszystko threadmillem" (all of it through Threadmill) and
"caly czas threadmill, zeby inne agenty mogly przejac robote w razie limitu" (Threadmill all the
time, so other agents can take over at a usage limit). Then: "czemu nie zapisywales?" (why were you
not saving?).

## Problem 1 - the agent skipped the record and nothing stopped it

The Claude session did about five hours of build work (new 3D models, about 12 commits, three
sliced outputs). The only durable trace was a handoff file on its own feature branch. No agent
file, no run record, no thread.

The reasons it gave itself:

1. Its memory notes say `safe-write` collides in this repo with the existing
   `safe/<slug>-planning` branches (a `safe` ref cannot exist next to `safe/*`, and there are 80
   `safe/*` branches), and that working around it costs about an hour. The session relied on the
   note.
2. The single-member rule ("always write a minimal safe record") names one way to do it, through
   `bin/safe-write.mjs`, and no cheap fallback when the tool fails. The agent wrote "I did not
   create the .safe record" in its handoff and moved on.

Result: asked whether another agent could take over losslessly, the honest answer for those five
hours was no. Nothing in the skill forces a check at the moments that matter: before the first
commit, before a push, at the end of a turn.

## Problem 2 - the successor could not perform the takeover write

`SKILL.md` says the takeover write "IS the act of becoming the Threadmill". When Codex stopped, the
Claude session ran:

```
SAFE_WORKTREE=<_safe path> SAFE_BRANCH=safe/druk-3d-357e3f9f \
SAFE_BASE=optimize-3d-skill-357e3f9f SAFE_PUSH=0 AGENT_ID=threadmill \
node ~/.claude/skills/threadmill/bin/safe-write.mjs --run --takeover --predecessor "druk-3d-357e3f9f"
```

Output:

```
safe-write: run mirror not found in <repo>-worktrees/druk-3d-357e3f9f/_safe - looked for .threadmill-run.local.json
```

On the same record `safe-ownership.mjs` returned `owned` (`matched_predicate`:
`coordination-record`). So the record was readable and owned, but the first act of a successor
could not be done. `safe-write.mjs --send` and `--reply` worked there with the same environment
variables.

The agent fell back to plain `git add <file>` and `git commit` inside the `_safe` worktree and
wrote the takeover as a section in `planning/index.md`.

From reading the code and the skill text (not from the run):

- `mutRun` requires the local mirror before it looks at `--takeover`. The mirror supplies the
  successor's own `session_label`.
- The error does not say how to create the mirror. Step 3 of "Successor-Threadmill takeover" in
  `threadmill-resume` gives the command and does not mention the mirror.
- The mirror is local and gitignored, so a successor cannot expect to inherit a usable one from
  another harness.
- `mutRun` builds the new `run.json` from the mirror's contents. A successor that writes a short
  mirror by hand, with only its label, would replace the record's other fields.
- `mutRun` does not check the run's `status`. The measured blocker is the missing mirror, not
  `done`. A takeover with a hand-written mirror was not tried.

## Problem 3 - handover between harnesses depended on the owner pasting chat text

Codex's last lines reached Claude only because the owner pasted them.

What saved the handover was a file Codex had written on its own initiative,
`.safe/planning/presenter-handoff.md` ("cold handoff to Claude"): status, how to recover without
conversation history, the exact environment variables, what is not authorized.

The skill does ask for one live handoff under `docs/handoffs/`, but this file is not it, and no
step requires a cold handoff inside the record. The Claude session wrote the same kind of file
(`vehicles-v3-handoff.md`: where the work is, owner input, a state table per milestone with commit
ids, next steps in order, traps met) only after the owner asked.

## Problem 4 - two agents, one checkout

Codex kept 22 uncommitted files in the session worktree for hours. To avoid touching them, the
Claude session:

1. created its own worktree,
2. copied Codex's uncommitted diff into one "snapshot" commit as a base,
3. later dropped that commit with `git rebase --onto`.

This worked, with two small conflicts. The session found no description of this case: the skill
assumes an agent either owns the worktree or is dispatched into a prepared one.

## Proposal

Directions only, not a design.

- A guaranteed fallback for the minimal record when the tool refuses. A plain commit in the record
  worktree counts, and the skill says so.
- A takeover path for a run whose local mirror is missing, including a run whose status is `done`.
- A mandatory "cold handoff" file with a fixed name and template, kept current at every milestone
  and owner decision.
- An explicit rule for joining a repo where another harness holds uncommitted work.
