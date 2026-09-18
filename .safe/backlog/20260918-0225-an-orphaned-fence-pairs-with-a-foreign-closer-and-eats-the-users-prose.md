---
id: 20260918-0225-an-orphaned-fence-pairs-with-a-foreign-closer-and-eats-the-users-prose
title: "`stripBlock`'s lazy body does not refuse a nested opener, so an UNPAIRED fence above an intact block pairs with THAT block's closer and deletes the user's own prose between them — silently, exit 0, on both write paths"
status: open
tracked_by: "tz8 — queued, dispatch when a lane slot frees"
type: defect
priority: high
created: 2026-09-18T02:25:00Z
updated: 2026-09-18T02:25:00Z
origin: "run:traktor-zero · tz14 reproduced it while correcting the documents tz8's fix falsified"
cites:
  - "milestone:tz8 — owns claude-md.mjs; caught the sibling bug (decline sentinel as opener, S52b) and this one survived it"
  - "milestone:tz9 — the other vacuous fixture this run found"
---

## The defect

`stripBlock`'s regex is `OPEN_FENCE + "[\s\S]*?" + CLOSE_FENCE`. The lazy body **does not refuse an
intervening opener**, so an orphaned opening fence above an intact block pairs with *that block's*
closing fence and deletes everything between them.

Reproduced on a fixture by tz14. Both write paths, both silent, both exit 0:

```
# Notes
<!-- <legacy> META v1 ... -->            <- orphaned opener, no closer
> legacy meta prose.
IMPORTANT USER CONTENT THE USER WROTE    <- destroyed
<!-- THREADMILL-META v1 ... -->
> canonical prose.
<!-- /THREADMILL-META -->
Tail.

--uninstall -> "uninstalled", exit 0, file becomes "# Notes\n\nTail.\n"
--install   -> "installed (replaced a pre-rebrand block)", same loss
```

## Why this shape is not synthetic

It is **exactly** what the retired runbook instructed: *"delete the two fence lines by hand"* — done
imperfectly, leaving one — followed by a re-install from the detection-less version. That is the
precise population `tz8` exists to protect.

A milestone about not corrupting the user's `CLAUDE.md` would have shipped a **worse** corruption
than the one it fixed, in the same file where `tz8` had already caught one of these (the
decline-sentinel-as-opener bug, S52b).

## The part that should alarm a reader most

**`safe-selftest` stays 153/153 GREEN over this.** S52c tests an orphan fence **alone in a file**,
where there is no foreign closer to pair with. The fixture exercises the safe shape and never the
dangerous one — the third vacuous fixture this run has found, after tz9's legacy-key blob and
tz13's `0.0M` estimate.

The gate being green is not evidence. It was green over a bug that eats user data.

## Fix direction (from tz14's review; NOT applied — outside its owns)

Forbid a nested opener in the body:

```js
OPEN_FENCE + "(?:(?!" + OPEN_FENCE + ")[\s\S])*?" + CLOSE_FENCE
```

so an orphan opener never reaches a foreign closer and falls through to `stripOrphanFences`, which
correctly removes only the line.

**S52c must be given the MIXED fixture** — orphan opener above an intact block — and proven
non-vacuous by restoring the current regex and watching it fail. Fixing the regex without fixing the
fixture leaves the next instance of this class undetectable again.

## Also tz8's, LOW

`docs/feature-catalog.md:110` still claims the round trip is byte-for-byte, caveating only "leading
blank lines". `tidy()` does three things: `^\n+`, `\n{3,}` → `\n\n`, and `\s*$` → one final newline.
Verified: `# T\n\nalpha\n\n\n\nbeta\n   \n\n` → install → uninstall yields `# T\n\nalpha\n\nbeta\n`.
tz14 found the same overstatement in its own two files and corrected it there; the catalog is the one
surface left.

## What tz14 did inside its own owns, pending this fix

It touched neither file. It **bounded** its own step-2 sentence, which asserted the tool "never
rewrites a line of the user's own text" — falsified by this bug — and added a pre-flight grep to the
uninstall runbook's edge cases so an agent can detect the unpaired-fence shape before pointing
`--uninstall` at a file it has not read. The warning is written to be deletable once the bin is fixed.
