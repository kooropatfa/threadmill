---
id: tz11
slug: the-watcher-earns-the-word-stale
area: tools
depends_on: []
owns:
  - tools/fleet-watch.mjs
done_when: An agent that has NEVER reported renders as such, with no arithmetic performed on a missing baseline and no `Infinity` presented as a count of minutes; a `FRESH`/`STALE` transition is never emitted on the strength of an orchestrator record write alone; an operator-parked or otherwise non-dying status is not reported as staleness; and the first-tick behaviour matches whatever the header promises — verified independently, since that claim came from a review and not from observation. R4 itself is CORRECT and must not be restructured. Proven against a fixture fleet, not by reading the code.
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

**CORRECTED 2026-09-17 — the orchestrator was wrong about R4.** The conjunct is implemented
correctly (`age > STALE_MS && cAge > STALE_MS`), and `last commit 19 min ago` is over the threshold,
so that message was accurate. **Do not restructure R4.** The defect is the rendering: `age` is
baselined on the later of the last beat and the dispatch stamp, so with neither it is `Infinity`
printed as minutes. "Has never reported" must not be rendered as an age. Also in scope: only `done`
is excluded from staleness, so a deliberately parked agent reads as dying; and `FRESH … beating
again` can be triggered by the ORCHESTRATOR rewriting `waves.launched`, reporting a record write as
the agent's heartbeat. The first-tick claim came from a code review and is NOT independently
verified — check it before fixing it.

## The finisher — read it twice, it is not boilerplate

Your review range comes from THIS BRIEF, never from the session's cwd. Your shell cwd resets to the
session root after every Bash call, so an unscoped `/code-review` reviews **another lane's branch**
and hands you real-looking findings about code you never wrote. Five other lanes are live right now.

- `git push gh tz11/the-watcher-earns-the-word-stale` (the one permitted push), then
  `/code-review high gh/main...gh/tz11/the-watcher-earns-the-word-stale` — remote on BOTH sides.
- **Read back the declared scope** before acting on any finding; discard anything outside your `owns`.
- `/simplify` takes no range — afterwards check every touched file against `owns` and revert the rest.
