---
id: tz11
slug: the-watcher-earns-the-word-stale
area: tools
depends_on: []
owns:
  - tools/fleet-watch.mjs
done_when: The watcher emits no non-transitions on its first tick (or its header states exactly which it does and why); an agent that has NEVER beaten renders as such, with no arithmetic performed on a missing file; R4 is structural rather than a message — a fresh commit clock makes the conjunct false so no STALE can be emitted, which makes the observed contradiction unprintable; and an operator-parked or terminal status is never reported as staleness. Proven against a fixture fleet, not by reading the code.
cites:
  - "backlog:20260916-1902-fleet-watch-floods-on-the-first-tick-and-cries-stale-over-a-never-beating-agent"
  - "R4 — a member is stale only when its beat AND its branch commit clock are BOTH stale"
---
## Scope

`tools/fleet-watch.mjs` is **added by this run** — it is not in `main`. Fix it before the PR.

The ticket carries the evidence. The part worth restating, because it is the whole point of the
milestone: the Threadmill watched this thing misfire live on 2026-09-16 and captured the line:

```
STALE tz9: both clocks stale — no beat since dispatch Infinity min ago (status blocked, last commit 19 min ago)
```

Three failures in one sentence. `Infinity` is an age computed from a file that does not exist.
`both clocks stale` is asserted while a **19-minute-old commit** is quoted in the same breath — R4 is
the rule this watcher was specifically written to carry, and it is violated by the sentence that
states it. And the agent was `blocked`: deliberately parked by the operator, not dying.

**The fix that matters is the third one.** Making the message honest is not enough; if the conjunct
is evaluated properly, the contradictory line becomes impossible to emit. Prefer the structural fix
over the cosmetic one, and say in the commit which you chose.

## The finisher — read it twice, it is not boilerplate

Your review range comes from THIS BRIEF, never from the session's cwd. Your shell cwd resets to the
session root after every Bash call, so an unscoped `/code-review` reviews **another lane's branch**
and hands you real-looking findings about code you never wrote. Five other lanes are live right now.

- `git push gh tz11/the-watcher-earns-the-word-stale` (the one permitted push), then
  `/code-review high gh/main...gh/tz11/the-watcher-earns-the-word-stale` — remote on BOTH sides.
- **Read back the declared scope** before acting on any finding; discard anything outside your `owns`.
- `/simplify` takes no range — afterwards check every touched file against `owns` and revert the rest.
