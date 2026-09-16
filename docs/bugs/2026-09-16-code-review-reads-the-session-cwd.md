# `/code-review` reviewed the session's cwd, so four Peasants reviewed each other's branches

**Reported:** 2026-09-16, from the nine-lane Threadmill run on familyhub (payment register) - the same
run as `2026-09-16-finished-agent-repeats-its-handover-item.md`.
**Severity:** a required gate silently produces a review of the WRONG diff. The output is complete and
plausible - Criticals, verification, file:line citations - so an agent can spend a repair round
"fixing" a sibling lane's code, in a worktree whose owner never saw the change. The wasted review is
the smaller half; the cross-lane write is the dangerous one.
**Status:** fixed in the skill text - `skills/threadmill/SKILL.md` (Phase 3 brief contract + Phase 5
finisher gate), `references/launch-modes.md` gains **"A review scope is not the cwd"**, and the
planner's own finisher in `threadmill-parallel-planning` carries the same line.

## What happened

The Threadmill pre-creates each Peasant's worktree and hands it the path + branch in the brief
(`<worktrees_root>/<slug>`, `<id>/<slug>`). The brief ends with the required finisher: `/simplify`
then `/code-review`. Every affected Peasant did exactly what the brief said and invoked
`/code-review` with no target.

The skill resolves "the current diff" against the **session's** working directory, not the worktree
the agent was handed. For a dispatched Peasant those are different directories - the harness even
restates it after every shell call (`Shell cwd was reset to <session root>`). So the review ran on
whatever the orchestrator's checkout happened to be on. Lane `i01` got back a full review of another
lane's `docs/rfc/` diff. Lane `n01` got back a review of the session cwd's diff. Both reviews were
real work, correctly done, about code the lane had never touched.

Four lanes of one run hit it - `f05`, `q02`, `i01`, `n01`, the last three consecutively. Each one
noticed by hand, re-ran the review with an explicit `gh/stg...<branch>`, and paid for the review
twice. The orchestrator ended up writing the workaround into every brief by hand mid-run
("`/simplify` then `/code-review` over `gh/stg...HEAD` - pass the range explicitly, the skills
otherwise read the session cwd"), which is the tell that it belonged in the tool.

The first recorded instance in that repo (2026-09-06, single-agent, same shape: session started in
the repo root, work happened in a worktree) cost ~9 minutes and ~133k tokens on a review of a branch
nobody was working on.

## Why the existing rules did not cover it

- The Phase 5 finisher is a **hard gate** ("a branch that hasn't been through `/simplify` +
  `/code-review` is not ready to push") but it named no target, so the documented invocation was the
  broken one.
- `references/launch-modes.md` already handles "N agents, one machine, one unmanaged resource" for
  **ports**, including the rule that matters most: prove the bytes you measured were yours. The
  reviewer's scope is the same class of resource and had no such rule.
- Nothing told an agent to read back the scope a review declares before acting on its findings. A
  review of someone else's branch does not look like a failure - it looks like a review.
- The local-base variant is adjacent and just as silent: `main...<branch>` with a local `main`
  hundreds of commits behind its remote reviews the base's drift as the agent's own work.

## The fix

`skills/threadmill/SKILL.md` Phase 5 - the finisher gate now carries the invocation:
`/code-review <effort> <remote>/<base_branch>...<branch>`, remote-based on both sides, plus the
read-back: check the scope the result declares, and discard findings that belong to another branch
rather than "fixing" them.

`skills/threadmill/SKILL.md` Phase 3 - the brief contract now requires the range in the brief, in the
same sentence as the per-member port: the Threadmill hands the Peasant its range, the same way it
hands it a port and a worktree.

`references/launch-modes.md` - new section **"A review scope is not the cwd"**, placed next to the
port anti-pattern it mirrors: the measured failure, the three rules (pass the range; read back the
declared scope; for a skill that takes no range, check the files it touched against your `owns`
globs), and the note that a Threadmill whose lanes keep rediscovering this has a brief defect, not an
agent defect.

`skills/threadmill-parallel-planning/SKILL.md` - the planner's own pre-handoff finisher gets the same
line; a planner in a planning worktree is in exactly the same position as a Peasant.

## Related

- `references/launch-modes.md` -> "A local port is a SHARED resource" - the same failure class, and
  the source of rule 2's shape (the unlikely-to-be-broken rule is not the one that saves you).
- `docs/bugs/2026-09-16-finished-agent-repeats-its-handover-item.md`,
  `docs/bugs/2026-09-16-name-based-wait-loops.md` - the other two defects this run surfaced.
