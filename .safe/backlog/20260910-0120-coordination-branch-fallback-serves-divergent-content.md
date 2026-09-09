---
id: 20260910-0120-coordination-branch-fallback-serves-divergent-content
title: A read that falls back past the coordination branch serves DIVERGENT record content, not an older copy — decision 1604's unverified half, now verified
status: open
type: bug
origin: "run:open-pr-repair · rl5, the two-branch fixture decision 1604 assigned"
priority: medium
created: 2026-09-10T01:20:00Z
updated: 2026-09-10T01:20:00Z
tracked_by: null
cites: ["decision:1604", "§3.2", "§8.1-4"]
---
# The blast radius decision 1604 declined to assume is real

## What 1604 said

> `UNVERIFIED:` the silent ref fallback can serve a live fleet divergent thread/agent content (a read
> answered from `base` while writers commit to the coordination branch), rather than merely reading
> an older copy of the same tree. Proving it needs a fixture with two branches carrying *different*
> thread state plus a bootstrapped addressee.

It assigned that fixture to `rl5` and ruled: *if it turns out a fallback read can serve divergent
content, that is a finding for the backlog and a candidate escalation to hard-error — recorded, not
pre-decided here.* This is that record.

## What the fixture shows — `safe-selftest.mjs` S97, three legs

A repo, no coordination worktree on disk, `SAFE_BRANCH=safe-record`:

- **A** — the record exists only on `safe-record`: `--inbox` answers from it and names the ref.
- **B** — `main` now also carries a record, with a **different** thread: the same command, same repo,
  same env answers from **`main`**, and the coordination branch's thread is never seen. Two records,
  two contents, and the one the writers are committing to is the one the reader does not get.
- **C** — with nothing naming a branch, that same fallback is silent, by design.

So: divergent, not stale. `resolveReadRef()`'s candidate list puts `<remote>/<base>` ahead of the
coordination branch whenever it resolves a record, so the branch a session explicitly named loses to
the base branch by construction.

## What is already mitigated

`rl2` made it audible at the tiers where someone asserted something: leg B prints
`coordination branch 'safe-record' (SAFE_BRANCH) does not carry this read — fell back to …`. Leg C
stays silent on purpose (a record on the base with no coordination branch is a supported layout, and
warning there would fire on every fold). S97 pins all three, so the loudness cannot regress.

## What is still open — deliberately not decided here

Whether a NAMED coordination branch that exists and carries a record should ever lose to
`<remote>/<base>` at all. 1604 rejected `assume-worst-case` because a hard error on a read path
contradicts the intent-scoped rule; the middle option — when the branch was named by env or
declaration, PREFER it over the base rather than merely warning after the fact — was not on 1604's
option list and needs its own decision. `safe-write.mjs` is not `rl5`'s file either way.
