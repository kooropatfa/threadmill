# A beat costs a model turn, and a Peasant in a cloned workspace beats somewhere else

**A problem report with a proposal. Nothing in the tool is changed by this document or its PR.**

Seen 2026-11-14..16 in a run of twelve in-session Peasants (the `Agent` spawn) on one repository,
each in its own workspace. The panel showed nothing for the whole run. Part of that is the
orchestrator's own omission (stated below); the rest is cost and one path rule, and those two will
bite the next run that does everything right.

## What was measured

1. **The beat itself is cheap.** One `safe-beat.mjs` call took 49 ms; twenty in a row took 0.86 s
   (macOS, node 25, sandboxed shell, `SAFE_BEATS_DIR` set). The script is not what slows a run.

2. **What costs is who has to call it.** `references/launch-modes.md` (c) says it plainly: an
   in-session Peasant has no implicit pulse, `safe-run.mjs` beats only around the commands it
   wraps, so the brief must tell the Peasant to beat explicitly at every step boundary, command or
   no command. Each such beat is one extra tool call, and every tool call is one more model turn
   over the Peasant's whole context. The Peasants of this run ended at 290k to 660k tokens of
   context. A beat a minute over a 30 to 45 minute bundle is 30 to 45 extra turns per Peasant,
   spent on saying "still here". The account hit its five-hour usage limit five times in two days
   with three Peasants running at a time; nobody measured how much of that a beat cadence would
   have added, which is the point: the cost lands on the scarcest resource and is invisible.

3. **A Peasant in a cloned workspace derives a different beats dir.** `lib/beats-dir.mjs` keys
   the derived dir on the basename of the main clone: `/tmp/claude/safe/<repo>`. Measured from two
   working directories of one run:
   - the run's worktree of repository `familyhub` -> `/tmp/claude/safe/familyhub`
   - a Peasant's workspace that is a plain clone named `bank` -> `/tmp/claude/safe/bank`
   The panel attaches by repo basename, so beats from the second place belong to a "repo" called
   `bank` that has no record. Cloned workspaces are not exotic here: in a sandboxed session a
   sibling worktree is not writable, a nested clone is, so that is what the orchestrator creates.
   `SAFE_BEATS_DIR` fixes it, and (b) of the same reference says every dispatch passes it - but
   the `Agent` spawn has no way to set an environment variable for the agent it starts. The only
   carrier is a sentence in the brief that the Peasant must then prefix to every beat by hand.

4. **The orchestrator's omission, for the record.** This run was started in a reduced mode and its
   briefs did not carry the mandated beat paragraph at all, so zero beats were written. That is a
   process failure of the orchestrator, not of the tool. It is listed because the reason it is
   tempting to drop that paragraph is finding 2.

## Why it matters

The beat tier is the only minute-grade view of a run: the status table's liveness verdict and the
panel both read it. With in-session Peasants it is fed by the one participant whose every action
is billed in tokens, and it is silently split when workspaces are clones. So the choice in
practice is "pay for a pulse" or "fly blind", and under a usage limit runs pick blind.

## Proposal (for the tool's owner to accept, change or reject)

- **Let the harness beat, not the model.** A Claude Code `PostToolUse` hook that calls
  `safe-beat.mjs <id> "<tool name and a short label>"` would produce a beat on every tool call at
  no model cost, and the "no command at this step boundary" gap disappears because reading and
  editing are tool calls too. The mandated paragraph in the brief could then shrink to the
  attention signal only.
- **Resolve identity and the beats dir without the model.** The hook needs the member id and the
  run's beats dir. Candidates: a small file the orchestrator writes into the Peasant's workspace
  at dispatch (the place `.agent-session.md` already has), read by the hook from the tool call's
  working directory; or the run record's own `local_beats_dir`, which `beats-dir.mjs` already
  reads, made reachable from a cloned workspace.
- **Key the derived beats dir on the run, not on the clone's basename**, at least when the
  workspace is a clone whose `origin` is the run's repository, so a forgotten `SAFE_BEATS_DIR`
  degrades to "right place" instead of "a repo nobody is watching".
- **Say in `launch-modes.md` what a beat costs** for an in-session Peasant, so an orchestrator
  under a usage limit chooses a cadence on purpose instead of dropping the paragraph.

## Not verified

- Whether `PostToolUse` hooks fire for tool calls made by a background subagent, and what in the
  hook's payload identifies that subagent. The proposal stands or falls on this; it was not tested.
- Whether a hook installed for a project also runs for agents working in a nested clone of it.
- The token cost of one beat turn was not measured; finding 2 is arithmetic on turns, not a
  measured bill.
- The panel was not run during this report; finding 3 is the output of `resolveBeatsDir` from the
  two directories, not an observation of the panel missing a row.
