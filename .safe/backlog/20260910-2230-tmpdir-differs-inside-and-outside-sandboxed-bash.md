---
id: 20260910-2230-tmpdir-differs-inside-and-outside-sandboxed-bash
title: "$TMPDIR resolves differently inside and outside sandboxed Bash, and the briefs tell members to use it"
status: fixed
tracked_by: "cs6 (+ one line in cs1's launch-modes.md brief template)"
fixed_by: "cs6 + cs1"
type: docs
origin: "run:close-the-books · carved out of 20260910-1700 by cb1 when that ticket was stamped fixed"
priority: low
created: 2026-09-10T22:30:00Z
updated: 2026-09-11T07:15:04Z
cites: ["backlog:20260910-1700-beat-dies-silently-on-the-sandbox-and-never-retries"]
---
# The briefs say "use \$TMPDIR" and \$TMPDIR is not one path

## What was reported

Carried verbatim out of `20260910-1700`'s *Related friction*, which was reported by `fc5` and is not
what that ticket's fix addressed:

> `$TMPDIR` resolves differently inside and outside sandboxed Bash calls. `ca4` lost a live model
> call to this in the previous run (an empty `--json-schema` from a `cat` of the wrong path); `fc5`
> hit it again. Worth one line wherever briefs tell a member to use `$TMPDIR`.

## Why it is a ticket rather than a footnote

Two runs have now lost work to it, and the failure is SILENT in the same shape
`20260910-1700` was: a file written under one resolution and read under the other comes back empty,
and an empty file is not an error. A member that writes a schema, a patch or a fixture in one
sandbox mode and reads it in the other gets no diagnosis at all.

## Suggested direction

One line wherever a brief or a reference tells a member to use `$TMPDIR`: a path written in a
sandboxed call is not necessarily the path a sandbox-disabled call reads, so pin an ABSOLUTE path
when the two modes must meet. The bins are not affected — this is brief and reference prose
(`references/peasant-comms.md`, the dispatch brief template), which was in nobody's `owns` during
`close-the-books` wave 1.

## Partial — cs6, run clear-the-shelf (2026-09-11T06:25:36Z)

**Half closed by `cs6`** (commit `d9eb907`, collected at `f14a160`): `references/peasant-comms.md:199` now tells a member that a file written under `$TMPDIR` in a sandboxed call is not necessarily the path an unsandboxed call reads, and to pin an absolute path where the two must meet. Verified on the collected tree. **Still open:** the dispatch brief template in `references/launch-modes.md`, which is `cs1`'s file — cs6 sent it the exact sentence on thread `2026-09-11-0145-cs6-asks-cs1-tmpdir-brief-line`. Flip to `fixed` only when that half lands.

## Resolution — cs1, run clear-the-shelf (2026-09-11T07:15:04Z)

**Now fixed in full — both halves landed.** `cs6` did the reference half (`d9eb907`, `references/peasant-comms.md:199`, collected at `f14a160`); `cs1` did the dispatch brief template (`f9c0324`, `references/launch-modes.md`, collected at `b9cbe27`) from the exact sentence cs6 sent it on thread `2026-09-11-0145-cs6-asks-cs1-tmpdir-brief-line`. `fixed_by` names both, because neither half alone closes it — the half-state is what this ticket was left in at cs6's collection, deliberately, rather than stamped early.
