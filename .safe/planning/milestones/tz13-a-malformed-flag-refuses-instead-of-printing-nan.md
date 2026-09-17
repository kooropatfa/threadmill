---
id: tz13
slug: a-malformed-flag-refuses-instead-of-printing-nan
area: tools
depends_on: []
owns:
  - tools/agent-budget.mjs
done_when: A value-taking flag given no value is a usage error — non-zero exit naming the flag, never a silent `NaN%` in every fill column; a `quotaLimits` rejection lacking `resetsAt` renders as unknown, consistently with the guard the file already has on its other read, never as `Invalid Date`; and both paths are pinned by a case, because both are silent today.
cites:
  - "backlog:20260916-1904-agent-budget-prints-nan-when-window-is-the-last-argument"
  - "decision:1404 — an estimated zero is UNKNOWN, never a number"
  - "milestone:tz5, tz6 — this tool is the verified prototype they are built on"
---
## Scope

`tools/agent-budget.mjs` is **added by this run** — it is not in `main`.

Two silent failures: `arg("--window", …)` returns `undefined` when `--window` is the last argument,
so `WINDOW` is `NaN` and every fill column prints `NaN%` with exit 0; and one `resetsAt` read lacks
the guard its sibling read already has, printing `Invalid Date`.

**Why a small tool gets a milestone.** This is the *verified prototype* behind `tz5` and `tz6` — the
milestones that put context fill and the session budget in front of the operator, and which are
carried to the next run precisely so they get built properly. Decision 1404 is the standing rule that
an estimated zero renders as UNKNOWN rather than as a number. A prototype that answers a malformed
flag with `NaN%` instead of a refusal teaches the exact opposite habit to the milestones being built
on top of it. Fix the habit, not just the arithmetic.

## The finisher — read it twice, it is not boilerplate

Your review range comes from THIS BRIEF, never from the session's cwd. Your shell cwd resets to the
session root after every Bash call, so an unscoped `/code-review` reviews **another lane's branch**
and hands you real-looking findings about code you never wrote. Five other lanes are live right now.

- `git push gh tz13/a-malformed-flag-refuses-instead-of-printing-nan` (the one permitted push), then
  `/code-review high gh/main...gh/tz13/a-malformed-flag-refuses-instead-of-printing-nan` — remote on BOTH sides.
- **Read back the declared scope** before acting on any finding; discard anything outside your `owns`.
- `/simplify` takes no range — afterwards check every touched file against `owns` and revert the rest.
