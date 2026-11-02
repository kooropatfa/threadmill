# Why every file is a commit, and every result is captured at once

**Rules** (`skills/threadmill/SKILL.md` → Autonomy contract items 3 and 7, Classifying the request;
full text in `skills/threadmill/references/phases.md`):

- commit after every file by default (`field.yml workflow.commit_granularity: per-file`);
- every Peasant brief tells the Peasant to commit on its own branch, and never says "don't commit,
  I'll collect it";
- any bug, audit result, artifact source or decision is committed in the step that produces it;
- even small work keeps a single-member safe.

## The failure is silent

A session killed mid-milestone (usage limit, crash, machine sleep) leaves an uncommitted worktree.
The orchestrator collects work with `git merge`, and `git merge` sees commits, not a dirty tree. So
the orchestrator collects nothing, the build stays green, and nobody notices the loss. Per-file
commits shrink that window to one file.

The same mechanism defeats the brief "don't commit, I'll collect it": an uncommitted Peasant merges
to nothing — a silent empty result with a green build. Recovery steps live in
`skills/threadmill/references/launch-modes.md` → "The peasant MUST commit".

## The transcript is not a record

Content that lives only in a session scratchpad, a task output, `/tmp` or a chat message cannot be
reached from any other session. It disappears on `/clear`, a crash or an account switch. That is
why the capture is automatic and immediate, never an end-of-run afterthought, and why
`bin/scr-audit.mjs` warns about ephemeral-only content when a handoff is written.

## Why even small work keeps a safe

The operator's standing directive: always keep at least a single-member safe. Skipping the record
for "small" work loses the history of what was done and why, and small work is exactly the work
nobody remembers later.
