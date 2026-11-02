# Why the safe lives on a local, resolved coordination branch

**Rules** (`skills/threadmill/SKILL.md` → The safe, briefly; full text in
`skills/threadmill/references/phases.md` → The safe, in one breath, and `references/safe-protocol.md`
→ *Where the safe lives*):

- the git tier is written on a dedicated **local** coordination branch through a `_safe` worktree,
  under the write-lock;
- its name resolves `SAFE_BRANCH` → `field.yml safe.branch` → `safe`;
- its base resolves `SAFE_BASE` → `run.json.base_branch` → refuse;
- the `safe.push` mirror is off by default.

## Decision trail

| Decision | What it settled |
|---|---|
| 0101-B / 0102-A | The record is written on a dedicated local branch through a `_safe` worktree, never on master and never on a feature branch. |
| 1302 | `safe.push` is one opt-in boolean that adds a mirror step after each local commit. Default off. |
| 1304 | One canonical branch model (`docs/rfcs/2026-07-11-safe-push-design.md` → "Canonical branch model"). It settled a four-document drift recorded in `docs/rfcs/2026-07-11-safe-architecture-assessment.md` §3.2. |
| 1503 | A pushed run branch was the base for an entire 16-milestone run, twice. That is why the base is never assumed to be the remote's default branch, and `safe-write.mjs` refuses rather than fall back. |
| 1601 | The name is a knob with a resolver ladder, never a constant. |

## The ref-lock collision

`/t-pp` creates `safe/<slug>-planning` branches. A repo that holds any `safe/...` branch cannot also
hold `refs/heads/safe`: git refuses with a ref-lock failure. It looked like a race, but it is not one
and never settles on retry. Pointing the knob at a non-colliding name (`SAFE_BRANCH=safe-record`)
completes the write.

## The stale "fresh remote/main" wording

Older text said the Threadmill re-validated "against fresh `<remote>/main` inside the flock", and
that readers should reset `_safe` to the remote. Both were wrong once the record went local-first:
`safe-write.mjs` validates the mutation against the `_safe` worktree's in-lock state, with no fetch
and no reset (`skills/threadmill/bin/safe-write.mjs`, header lines 13-17). With the mirror off,
resetting `_safe` to the remote throws the record away. Fetching first is only right when the record
can arrive from elsewhere: the mirror is on, or you read from another clone.
