---
id: tz12
slug: the-migration-keeps-the-order-it-promises
area: tools
depends_on: []
owns:
  - tools/migrate-legacy-orch-artifacts.mjs
done_when: A merged beat file's order matches what the code says it does — either unparseable lines genuinely keep their place, or the behaviour is deliberate and the comment says so in the same breath; and a fixture containing a TRUNCATED TAIL LINE pins the chosen order, proven non-vacuous by restoring the current sort and watching it fail.
cites:
  - "backlog:20260916-1903-the-beat-migration-hoists-every-unparseable-line-to-the-top"
---
## Scope

`tools/migrate-legacy-orch-artifacts.mjs` is **added by this run** — it is not in `main`.

The comment says an unparseable line "keeps its place". It does not: such a line gets `ts = 0` and
the stable sort hoists **every** one of them above all timestamped beats.

**Why this is not cosmetic.** The line it hits is exactly the one the tolerance exists for — a
truncated tail, which is what `safe-beat`'s own newest-of(last ts, mtime) rule was written to
survive. A beat tier is read to answer *"what was this agent doing when it died"*, and that answer is
read off the tail. A migration that moves damaged lines to the head silently changes what that read
returns, permanently, at the one point the format expects damage.

Nothing crashes and nothing is corrupt, which is why it is easy to wave through. Do not.

## The finisher — read it twice, it is not boilerplate

Your review range comes from THIS BRIEF, never from the session's cwd. Your shell cwd resets to the
session root after every Bash call, so an unscoped `/code-review` reviews **another lane's branch**
and hands you real-looking findings about code you never wrote. Five other lanes are live right now.

- `git push gh tz12/the-migration-keeps-the-order-it-promises` (the one permitted push), then
  `/code-review high gh/main...gh/tz12/the-migration-keeps-the-order-it-promises` — remote on BOTH sides.
- **Read back the declared scope** before acting on any finding; discard anything outside your `owns`.
- `/simplify` takes no range — afterwards check every touched file against `owns` and revert the rest.
