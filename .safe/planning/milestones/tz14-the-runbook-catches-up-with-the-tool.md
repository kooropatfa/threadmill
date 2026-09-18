---
id: tz14
slug: the-runbook-catches-up-with-the-tool
area: install-surface
depends_on:
  - tz8
owns:
  - skills/threadmill-uninstall/SKILL.md
  - skills/threadmill/SKILL.md
  - skills/threadmill/references/safe-protocol.md
done_when: No shipped document tells a user to hand-delete a pre-rebrand managed block that the tool now removes for them; no document describes detection or the uninstall match as canonical-stem-only; every claim is verified by RUNNING the tool against a fixture carrying a real pre-rebrand block rather than by reading the code; any generated mirror of an edited canonical file is regenerated and proven byte-identical on a second run; and the aggregate selftest is exit 0 — including S90, whose survivor accounting these edits may touch.
cites:
  - "milestone:tz8 — restored the migration read; these three documents were true before it and are false after"
  - "tz9, tz13, tz12 — three separate lanes found a comment or doc that outlived the code it described"
---
## Scope

`tz8` restored `claude-md.mjs`'s ability to detect, replace and remove a **pre-rebrand** managed
block. That was the right fix: without it, installing the skill on a machine whose `~/.claude/CLAUDE.md`
came from an older install appends a SECOND managed block and the uninstaller leaves the first behind.

It also falsified three shipped documents. `tz8` found them, correctly refused to touch them as
outside its `owns`, and routed them here.

**1. `skills/threadmill-uninstall/SKILL.md:59` — plainly false, and user-facing.** It reads:

> *"→ this tool no longer detects it; the two fence lines are plain Markdown and the user deletes them
> by hand. None existed on the machine when the detection was retired."*

Every clause is now wrong. The tool detects it, removes it, and the "none existed" justification was
only ever true of **one** machine — which is the reasoning `tz8` exists to correct. This is the
**shipped uninstall runbook**: a user following it is told to hand-edit a file the tool would clean
for them, on exactly the population this work protects.

**2. `skills/threadmill/SKILL.md:53`** describes the canonical substring as "the stem detection and
uninstall match on", which now reads as *only*. Detection matches the legacy stem too.

**3. `skills/threadmill/references/safe-protocol.md:284`** says exit 0 means "the `THREADMILL-META`
block is present". Exit 0 can now also mean a pre-rebrand block is present — a different fact with a
different consequence for step 1a.

## Two interlocks. Neither is optional.

- **Generated mirrors.** `skills/threadmill/SKILL.md` has generated mirrors under `skills/*/SKILL.md`
  (`_aliases/generate-aliases.mjs`). If your edit reaches mirrored content, **regenerate and prove
  byte-identical on a second run** — that identity is what shows the mirror came from the generator
  and not from a hand-edit. `tz1` established this; do not break it.
- **S90.** The survivor audit fails if the retired name appears anywhere unenumerated. `tz8` already
  moved `claude-md.mjs` into the survivor list with its reason. If your corrected prose must NAME the
  pre-rebrand stem to describe what the tool now removes, that is a survivor too — enumerate it with
  its reason in the same commit, and do not weaken the audit to pass.

## The standard this run holds

Do not fix these by reading the code and describing it. Run `claude-md.mjs` against a fixture that
carries a real pre-rebrand block — `--check`, `--install`, `--uninstall`, `--check` — and write what
it does. `tz8` verified its own doc claims that way and caught a **third** false statement nobody had
filed ("round-trips byte-for-byte" fails on leading blank lines). Assume there is a fourth.

## Out of scope

- `claude-md.mjs` itself and `safe-selftest.mjs` — `tz8` owns them and is done; do not reopen its work.
- `docs/feature-catalog.md`, `docs/traktor-removal.md` — also `tz8`'s, already corrected.
- `tools/**` — three lanes are live there.

## The finisher

Your review range is **computed, never quoted**: `/code-review high $(git merge-base run/traktor-zero HEAD)..HEAD`,
or the remote ref on both sides to make it cwd-proof. The orchestrator has handed out three ranges
that each needed narrowing; trust the computed form over anything it quotes by hand.

Read back the declared scope before acting on any finding, and discard anything outside your `owns` —
three sibling lanes are live. `/simplify` takes no range: check what it touched against `owns` after.
