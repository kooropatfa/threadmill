---
id: tz9
slug: the-read-state-really-survives
area: panel
depends_on: []
owns:
  - skills/threadmill/bin/panel/chat.js
  - skills/threadmill/bin/panel-selftest.mjs
done_when: An operator who had read the orchestrator conversation before the rename still sees it as READ after upgrading — proven by a fixture whose legacy `localStorage` blob is keyed the way REAL pre-rename state was keyed (the legacy target id inside the composite key, not the canonical one), which FAILS against today's `migrateViewed()` and passes after the fix; the existing assertion is either corrected or kept alongside, never left as the only proof; and a live panel boot shows the orchestrator thread not lighting up unread.
cites:
  - "code-review 2026-09-16 on gh/main...gh/run/traktor-zero — finding 6 (Low, but it defeats the migration's whole purpose)"
  - "tz2 — the milestone that introduced the migration and recorded read-state survival as verified"
  - "run traktor-zero checklist, tz2 — 'a one-time migration so the operator's read-state survives'"
---
## Scope

`tz2` renamed the panel's chat wire id, CSS classes and `localStorage` key, and shipped
`migrateViewed()` specifically so the operator's read-state would survive the rename. The run's
checklist records that as done.

The review found it does not work. `migrateViewed()` moves the legacy blob **verbatim**, but the
entries inside it are keyed `tgKey(runKey, to)` — and `to`, the conversation target, was renamed from
the legacy id to the canonical one in the same commit. So every migrated entry is filed under a key
nothing will ever look up. The orchestrator conversation lights up unread on first load after the
upgrade: exactly the outcome the migration exists to prevent.

**Why the selftest did not catch it — this is the part that matters.** `panel-selftest.mjs`'s
`LEGACY_VALUE` is keyed with the CANONICAL target id inside the composite key. That key could never
have existed in real legacy state, because before the rename the target id was the legacy one. The
fixture tests the migration against data the old code never wrote. It is a vacuous assertion that
reads as coverage.

## What to do

1. **Write the failing fixture FIRST**, keyed the way real pre-rename state was keyed. Watch it fail
   against today's code. A fix whose test never failed proves nothing.
2. Migrate the entries, not just the blob: rewrite the target segment of each composite key as it
   moves. Decide what to do with a key you cannot parse — carrying it unchanged is defensible,
   silently dropping it is not — and say which you chose in the commit.
3. Keep the migration one-way and idempotent: running it twice must not resurrect or duplicate.
4. **Boot the panel and look.** This defect is invisible to unit assertions and obvious on screen:
   with legacy state seeded, the orchestrator thread must not appear unread.

## Out of scope

- `tz8` runs beside you and owns `claude-md.mjs`, `safe-beat.mjs`, `safe-selftest.mjs` and the two
  docs. Do not touch them.
- The panel's other legacy read (`ORCH_IDS`) — settled by `tz3`, and the review found it clean.
- Any rename. The canonical names are correct; only the migration between them is broken.

## The finisher — read this, it is not boilerplate

Your review range comes from THIS BRIEF, never from the session's cwd. A dispatched Peasant's shell
cwd is reset to the session root after every call, and an unscoped `/code-review` then reviews a
SIBLING LANE's branch and hands you real-looking findings about code you never wrote.

- `/code-review high gh/main...gh/tz9/the-read-state-really-survives` — remote on BOTH sides.
- **Read back the scope the result declares** before acting on a single finding. Anything about a
  file outside your `owns` belongs to another lane: discard it, do not "fix" it.
- `/simplify` takes no range at all. After running it, check every file it touched against your
  `owns` globs and revert anything outside them.
