---
id: 20260910-0110-safe-write-guard-comment-describes-a-fixed-defect
title: safe-write.mjs's write post-condition still documents the resolver defect rl5 fixed — a comment claiming a live bug
status: fixed
type: chore
origin: "run:open-pr-repair · rl5, immediately after landing decision 1505's lib fix"
priority: low
fixed_by: fc3  # run finish-the-class, PR #47
created: 2026-09-10T01:10:00Z
updated: 2026-09-10
tracked_by: null
cites: ["decision:1505", "decision:1602"]
---
# The guard is right. Its comment is now false.

`skills/threadmill/bin/safe-write.mjs`, in `resolveSafeDir()`, carries rl2's post-condition guard —
"a write must never be pointed at a record dir that is not there" — above a comment that reads:

> Today it can be — threaded to rl5/threadmill against the lib: when `SAFE_WORKTREE` names the root
> AND `field.yml safe.dir` declares a dir the disk does not carry, `resolveRecordLocation` promotes
> `tier` to `env` and derives `overridden` from the PROMOTED tier, which switches off its own
> declaration-conflict check and returns the declared dir as if it existed.

That was true when rl2 wrote it and correct to record. It is no longer true: decision **1505** gave
the lib to `rl5`, which captured `dirTier` before the promotion. On that exact repo the lib now
returns `declaration-conflict` with the migrate hint, and rl2's own fixture leg (`D2`) observes the
lib's error rather than the guard's.

**The guard itself should stay.** It is a cheap post-condition on a write path, it is unreachable
without a declaration, and defence in depth on "never write into a record that is not there" is worth
one `existsSync`. Only the comment needs to move from "today it can be" to "the lib refuses this
state as of decision 1505; this is the belt to that pair of braces".

`safe-write.mjs` is `rl2`'s file and `rl2` is collected; `rl5` is scoped to assert, not to edit other
milestones' bins, so the correction is recorded here rather than smuggled in. It is a comment-only
edit for whoever next has that file open.

## Fixed

Closed by `fc3` in run `finish-the-class` (PR #47). rl2's guard KEPT, only its words changed; rg 'post-condition' now yields one hit describing the write-lock index post-condition, no resolver defect.

Stamped by the orchestrator at run close, after verifying the evidence on `main` — the previous
close left every one of these reading `open` while the code was already merged, which is the exact
`tracked_by:`/`fixed_by:` discipline this run locked and then failed to apply to itself.
