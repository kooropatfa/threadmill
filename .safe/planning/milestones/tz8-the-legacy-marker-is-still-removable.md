---
id: tz8
slug: the-legacy-marker-is-still-removable
area: install-surface
depends_on: []
owns:
  - skills/threadmill/bin/claude-md.mjs
  - skills/threadmill/bin/safe-beat.mjs
  - skills/threadmill/bin/safe-selftest.mjs
  - docs/traktor-removal.md
  - docs/feature-catalog.md
done_when: A `~/.claude/CLAUDE.md` carrying a PRE-REBRAND managed block is detected as present by `claude-md.mjs --check` (exit 0, not 3), is REPLACED — never duplicated — by `--install`, and is removed by `--uninstall`; the legacy stem is only ever READ, never written; a selftest case proves all three against a fixture file that actually contains a legacy block, and is proven non-vacuous by deleting the restored detection and watching it fail; the S90 audit passes with `claude-md.mjs` added to the named survivors WITH its reason; and the two statements in `docs/feature-catalog.md` that this run falsified are true again or gone.
cites:
  - "code-review 2026-09-16 on gh/main...gh/run/traktor-zero — finding 1 (Medium), finding 4 (Low), finding 5 (Low)"
  - "commit:7adc415 — the commit that removed the detect-both back-compat"
  - "tz3 — kept migrate-legacy-orch-artifacts.mjs for exactly this reason: forgetting how to READ legacy state strands it"
---
## Scope

This run introduced the defect, so this run fixes it before its PR.

`tz3` retired `claude-md.mjs`'s detect-both back-compat in `7adc415`, on the stated grounds that
"no CLAUDE.md on the operator's machine still carried one". That is true of ONE machine. The skill
ships to others through `install.sh` and the plugin marketplace. On any machine whose `CLAUDE.md`
was written by a pre-rebrand install:

- `--check` now exits 3 (ABSENT), so the boot step re-asks;
- `--install` appends a **second** managed block beside the first;
- `--uninstall` leaves the old one behind.

That is corruption of a file the USER owns, introduced by a name-removal run.

**The distinction that makes the fix principled.** A compat ALIAS lets the old name keep working —
the area-R R5 split says those die, and the operator reversed even the survivors. A one-way
MIGRATION READ finds legacy state so it can be replaced, and then it is gone. `tz3` itself kept
`tools/migrate-legacy-orch-artifacts.mjs` on exactly that reasoning. Restore the legacy stems as a
migration read: **detected and stripped, NEVER written.** The block that gets installed is always
the canonical one.

## The interlock you must not paper over

`safe-selftest.mjs`'s S90 audit half 1 FAILS if the legacy stem returns to the tree — `tz3` removed
`TRAKTOR-META` from its ALLOWED list and the comment there says the absence is load-bearing. Your fix
requires the string to return. So:

- add `claude-md.mjs` to the named survivors **with its reason** (a one-way migration read: detected
  and removed, never written), in the same commit as the code;
- record it in `docs/traktor-removal.md`, which enumerates every survivor and why — it will become
  the seventh;
- do NOT weaken the audit. It must still fail if the stem appears anywhere it is not enumerated.

## Two more findings from the same review, same class — a claim this run made that is not true

- **`safe-beat.mjs`** — the comment justifying the removal of the by-name refusal says "the git tier
  still refuses that id outright, so such a session can write no record at all." False:
  `isOrchestrator` gates only `--run` and `--broadcast-save`. A session exporting the legacy
  `AGENT_ID` can still `--stage`, `--beacon` and `--reply`, landing legacy-prefixed commits in the
  record. **Make the comment true, or make the code true — decide which, and say why in the commit.**
- **`docs/feature-catalog.md`** — lines ~32 and ~107 still say the uninstaller removes, and
  `--install` replaces, a legacy managed block. This PR falsified both. If you restore the detection
  they become true again; verify that they do, rather than assuming it.

## Out of scope

- The other six review findings — they are filed as backlog tickets for the next run.
- Anything in `panel/` — `tz9` runs beside you and owns the panel's read-state migration.
- Re-opening the R5 trigger-phrase decision. The operator settled it; this is a migration read, not
  a trigger.

## The finisher — read this, it is not boilerplate

Your review range comes from THIS BRIEF, never from the session's cwd. A dispatched Peasant's shell
cwd is reset to the session root after every call, and an unscoped `/code-review` then reviews a
SIBLING LANE's branch and hands you real-looking findings about code you never wrote.

- `/code-review high gh/main...gh/tz8/the-legacy-marker-is-still-removable` — remote on BOTH sides.
- **Read back the scope the result declares** before acting on a single finding. Anything about a
  file outside your `owns` belongs to another lane: discard it, do not "fix" it.
- `/simplify` takes no range at all. After running it, check every file it touched against your
  `owns` globs and revert anything outside them.
