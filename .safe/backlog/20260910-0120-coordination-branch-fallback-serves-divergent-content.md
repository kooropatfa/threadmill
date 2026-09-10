---
id: 20260910-0120-coordination-branch-fallback-serves-divergent-content
title: A read that falls back past the coordination branch serves DIVERGENT record content, not an older copy — decision 1604's unverified half, now verified
status: fixed
type: bug
origin: "run:open-pr-repair · rl5, the two-branch fixture decision 1604 assigned"
priority: medium
fixed_by: cb6  # run close-the-books
created: 2026-09-10T01:20:00Z
updated: 2026-09-11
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

## Fixed — cb6 ruled the open half: the NAMED branch wins over a ref that FORKED from it

The question this ticket left open was *"whether a NAMED coordination branch that exists and carries
a record should ever lose to `<remote>/<base>` at all"*, and it named the option 1604 never listed:
**prefer it, rather than warn after the fact.** That is the ruling. Not a refusal, and not stderr
alone. `resolveReadRef()` in `skills/threadmill/bin/safe-write.mjs` now demotes a base-derived
candidate (`<remote>/<base>`, `<base>`) BELOW the coordination branch when the branch was NAMED (env
or declaration tier), actually carries a record, and the candidate is **not a descendant of it**.

**Why not refuse.** `--inbox` on a fresh clone legitimately has only the base ref, and a read that
cannot answer is worse than one that answers with a caveat — 1604's own reason for rejecting
`assume-worst-case`. Pinned as S97b leg 3: a named branch that does not exist here still answers from
the base, loudly (`does not exist in this repo — fell back to …`).

**Why loudness alone was not enough.** `--check-lock --fence` is the revived-holder drill run BEFORE
a release or a DDL. On a fixture whose two refs carry the same lock name with different holders and
fences, the verdict INVERTS with the ref:

    # before — the run named safe-record, where it holds `schema` at fence 7
    safe-write: coordination branch 'safe-record' (SAFE_BRANCH) does not carry this read
                — fell back to the remote base 'origin/main'
    LOST (holder=a-rival state=held fence 7->3)              exit 3

    # after
    safe-write: reading .safe/ from the coordination branch 'safe-record'
    safe-write: the remote base 'origin/main' and the base branch 'main' have DIVERGED from the
                coordination branch 'safe-record' (SAFE_BRANCH) — read the branch, because that is
                where writes land. …the safe.push mirror is off, so nothing ever copies them across.
    HELD-BY-YOU fence=7                                      exit 0

A holder who does hold the lock was told it had lost it, to a holder it had never heard of, at a
fence three behind its own — and the only thing saying otherwise was a line on stderr. That is the
whole argument: the divergence is now visible in the **exit status**, not merely in the prose.

**Why not a blanket promotion — rf1 survives.** A base-derived ref that CONTAINS the coordination
branch is strictly fresher, not divergent: that is the mirror doing its job, and rf1's cross-machine
takeover detection depends on reading it. It still wins, and now does so SILENTLY — rl2's warning
compared SHAs for equality, so a mirror one commit ahead was announced as a "fallback" on every read,
and a warning that fires on every mirrored read is not read on the day it matters. Widened to the
same ancestry test: absent-or-record-less still warns, strictly-ahead is silent.

**Three limits, stated in the code.** Only at the NAMED tiers (under the default nobody asserted
anything and a record on the base is a supported layout — leg C is untouched and still silent); only
when the branch actually carries a record; and never for the coordination WORKTREE's own HEAD, which
is the record's local truth rather than a base-derived ref (re-ranking that would be the write path's
ladder, which is settled and out of scope).

### Evidence

- `skills/threadmill/bin/safe-write.mjs` — `resolveReadRef()` (the demotion + the reasoning) and
  `announceRead()` (the `DIVERGED` line; `ahead` no longer mislabelled a fallback). Commits
  `3673926`, `b32c75c`, `c4b5c6e` on `cb6/a-fallback-read-must-not-serve-divergent-content`.
- `skills/threadmill/bin/safe-selftest.mjs` — **S97b**, three legs: the lock drill inverting between
  the refs (exit 0 `HELD-BY-YOU fence=7` on the named branch vs exit 3 `LOST holder=a-rival` on the
  base), rf1's strictly-ahead mirror still winning and saying nothing, and the absent named branch
  still answering from the base loudly. **S97 leg B** re-pinned: the two refs still carry DIFFERENT
  records for the same agent id (that finding is unchanged and is what the ruling rests on), but the
  read now answers from the branch and announces the fork. Commit `8d9ca62`.
- `node skills/threadmill/bin/safe-selftest.mjs` → **113/113 PASS, 0 FAIL, 0 SKIP** (112 before).
- `node skills/threadmill/bin/selftest.mjs` → exit 0, four PASS, unchanged from the baseline measured
  on this tree before the change.
