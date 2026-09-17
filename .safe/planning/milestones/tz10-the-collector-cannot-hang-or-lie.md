---
id: tz10
slug: the-collector-cannot-hang-or-lie
area: tools
depends_on: []
owns:
  - tools/collect-milestone.sh
done_when: An orphaned lock no longer hangs the collector — it is broken on the SAME staleness rule `safe-write.mjs` already implements, read from one place so the two cannot drift, and the break says which lock and how old; a bounded wait ends in a diagnosis rather than an indefinite spin; and a conflicting under-lock re-merge is reported AS a conflict, against the tip it was actually attempted onto, never as `_safe moved under us` — with `merge --abort` running inside the loop so every iteration starts clean. Both paths exercised, not reasoned about.
cites:
  - "backlog:20260916-1900-collect-milestone-waits-forever-on-an-orphaned-lock"
  - "backlog:20260916-1901-collect-milestone-misdiagnoses-a-conflict-as-a-moved-tip"
---
## Scope

`tools/collect-milestone.sh` is **added by this run** — it does not exist in `main`. Its two defects
are therefore this run's to fix before its PR, not the next run's.

Read both tickets in `.safe/backlog/`; they carry the evidence and the line numbers. In short:

1. `until mkdir "$LOCK" …; do sleep 0.3; done` has no timeout and no stale break, while
   `safe-write.mjs` deliberately breaks any write-lock older than `STALE_LOCK_MS` **because orphaned
   locks are expected** — a `die()` mid-section, a killed agent, a session the operator stopped. This
   run produced that state twice. The one writer that cannot tolerate it is the collector, and it
   fails silently, at the end of a milestone.
2. A conflicting re-merge falls through to the moved-tip branch, loops, fails its checkout because
   the tree is still mid-merge, and exits naming a tip the conflict did not happen on. A false
   premise twice over.

## Do not

- Re-declare the staleness constant. If it must be shared, share it; two copies that can drift is the
  defect class this repo has filed repeatedly.
- Fix the symptom by shortening the sleep.

## The finisher — read it twice, it is not boilerplate

Your review range comes from THIS BRIEF, never from the session's cwd. Your shell cwd resets to the
session root after every Bash call, so an unscoped `/code-review` reviews **another lane's branch**
and hands you real-looking findings about code you never wrote. Five other lanes are live right now.

- `git push gh tz10/the-collector-cannot-hang-or-lie` (the one permitted push), then
  `/code-review high gh/main...gh/tz10/the-collector-cannot-hang-or-lie` — remote on BOTH sides.
- **Read back the declared scope** before acting on any finding; discard anything outside your `owns`.
- `/simplify` takes no range — afterwards check every touched file against `owns` and revert the rest.
