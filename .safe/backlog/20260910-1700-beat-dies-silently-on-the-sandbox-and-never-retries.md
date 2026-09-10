---
id: 20260910-1700-beat-dies-silently-on-the-sandbox-and-never-retries
title: A Peasant that hits the sandbox EPERM on its first beat goes silent for the rest of its run
status: open
type: bug
origin: "run:finish-the-class · reported by fc5 while writing the beat mandate the defect defeats"
priority: high
created: 2026-09-10T17:00:00Z
updated: 2026-09-10T17:00:00Z
cites: ["backlog:20260910-0030-beat-clock-reads-healthy-subagent-peasants-as-dead", "§8.3-15"]
---
# The beat mandate is only as good as the beat's ability to run

## What was reported

`fc5` wrote the contract that makes every dispatched Peasant beat at each step boundary — and then
hit the reason it may not work: **every `safe-beat.mjs` call from a Peasant worktree fails under the
default Bash sandbox** with `EPERM` on `.agent-beacon.local.json.tmp`. The worktrees root sits outside
the sandbox's write allowlist (only the primary working directory is in it).

The failure mode is worse than the missing beat it replaces: a member that hits the EPERM **once** and
does not retry unsandboxed **goes silent for the rest of its run**. It then looks exactly like the
false-dead case `20260910-0030` describes — except now the contract says it should have been beating,
so the tree's new commit-recency conjunct is the only thing standing between it and a reclaim.

## Why this is priority-high rather than friction

`fc5`'s fix makes the tree require **two** stale clocks before declaring death, which contains the
damage. But it was written on the assumption that a mandated beat actually lands. If the first beat
of a run dies silently, the member has one honest clock (commits) instead of two — the redundancy the
fix depends on is gone, and a member doing a long non-committing stretch of reading is once again
indistinguishable from a dead one.

It also silently defeats the context-fill reporting that rides the same call.

## Suggested directions

- **Make the beat's failure loud to the member, not silent.** A beat that cannot write should print one
  line saying so, with the retry, rather than failing into nothing. A member that is told will retry.
- **Retry unsandboxed once, automatically**, where the harness allows it — the write target is the
  member's own worktree, which is not a privilege escalation.
- **Or move the beacon temp file** into the beat tier (`local_beats_dir`, already outside the repo and
  already writable) instead of the worktree.
- Independently: the dispatch brief should say that the first beat is a *check* — if it fails, fix it
  before starting work, because a silent clock is worse than a slow one.

## Related friction from the same report

`$TMPDIR` resolves differently inside and outside sandboxed Bash calls. `ca4` lost a live model call to
this in the previous run (an empty `--json-schema` from a `cat` of the wrong path); `fc5` hit it again.
Worth one line wherever briefs tell a member to use `$TMPDIR`.
