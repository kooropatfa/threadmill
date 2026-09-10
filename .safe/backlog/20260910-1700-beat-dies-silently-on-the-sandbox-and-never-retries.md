---
id: 20260910-1700-beat-dies-silently-on-the-sandbox-and-never-retries
title: A Peasant that hits the sandbox EPERM on its first beat goes silent for the rest of its run
status: fixed
type: bug
origin: "run:finish-the-class · reported by fc5 while writing the beat mandate the defect defeats"
priority: high
created: 2026-09-10T17:00:00Z
updated: 2026-09-10T22:20:00Z
fixed_by: cb1
fixed_in: "run:close-the-books"
cites: ["backlog:20260910-0030-beat-clock-reads-healthy-subagent-peasants-as-dead", "§8.3-15"]
---
# The beat mandate is only as good as the beat's ability to run

## What was reported

`fc5` wrote the contract that makes every dispatched Peasant beat at each step boundary — and then
hit the reason it may not work: **every `safe-beat.mjs` call from a Peasant worktree fails under the
default Bash sandbox** with `EPERM` on `.agent-beacon.local.json.tmp`. The worktrees root sits outside
the sandbox's write allowlist (only the primary working directory is in it).

The failure mode is worse than the missing beat it replaces: a member that hits the EPERM **once** and
does not retry unsandboxed **goes silent for the rest of its run**. It then looks exactly like the
false-dead case `20260910-0030` describes — except now the contract says it should have been beating,
so the tree's new commit-recency conjunct is the only thing standing between it and a reclaim.

## Why this is priority-high rather than friction

`fc5`'s fix makes the tree require **two** stale clocks before declaring death, which contains the
damage. But it was written on the assumption that a mandated beat actually lands. If the first beat
of a run dies silently, the member has one honest clock (commits) instead of two — the redundancy the
fix depends on is gone, and a member doing a long non-committing stretch of reading is once again
indistinguishable from a dead one.

It also silently defeats the context-fill reporting that rides the same call.

## Suggested directions

- **Make the beat's failure loud to the member, not silent.** A beat that cannot write should print one
  line saying so, with the retry, rather than failing into nothing. A member that is told will retry.
- **Retry unsandboxed once, automatically**, where the harness allows it — the write target is the
  member's own worktree, which is not a privilege escalation.
- **Or move the beacon temp file** into the beat tier (`local_beats_dir`, already outside the repo and
  already writable) instead of the worktree.
- Independently: the dispatch brief should say that the first beat is a *check* — if it fails, fix it
  before starting work, because a silent clock is worse than a slow one.

## Related friction from the same report

`$TMPDIR` resolves differently inside and outside sandboxed Bash calls. `ca4` lost a live model call to
this in the previous run (an empty `--json-schema` from a `cat` of the wrong path); `fc5` hit it again.
Worth one line wherever briefs tell a member to use `$TMPDIR`.

---

## Fixed by cb1 (run `close-the-books`, milestone `a-beat-that-cannot-fail-silently`)

**Reproduced first, from a Peasant worktree under the default Bash sandbox.** The report was exact:
`writeBeacon` threw `EPERM: operation not permitted, open '.agent-beacon.local.json.tmp'` — and the
throw was UNCAUGHT and raised BEFORE `appendBeat`, so the member got a `node:fs` stack trace, exit 1,
**and no beat line at all**. `safe-run.mjs` was worse: the same write runs at module top level, so
the wrapped command never spawned and the caller read exit 1 as the command's own failure — catalogue
C1, produced by the wrapper built to prevent it.

**What changed** (`safe-beat.mjs`, `safe-run.mjs`):

1. **The beat line goes FIRST.** The beacon is a local mirror; it may never stand between a live
   member and its clock. The old order was `writeBeacon` then `appendBeat`, which is why one
   unwritable temp file cost the whole beat.
2. **An unwritable beacon is a WARNING, not a death** — one line naming the path, the errno and the
   remedy, then exit 0, because the beat landed.
3. **An unwritable beat tier is FATAL and LOUD** — `safe-beat` exits **6** with one line;
   `safe-run` warns once and still returns the wrapped command's real code, because telemetry may
   never change an exit code.
4. **The temp file moves to the beat tier on retry** (the suggested direction): `local_beats_dir` is
   outside the repo, outside the worktree the sandbox fences, and writable by construction. A beacon
   whose `.tmp` sibling alone is unwritable now SUCCEEDS instead of throwing. EXDEV falls back to
   copy+unlink.
5. `safe-run` keeps the beat tier HONEST when the mirror is dead: an in-memory beacon carries the
   truth for the rest of the process, so the close beat reports the current step and the real exit
   code instead of replaying the previous command's.

**Observed** (sandboxed, from `cb1/a-beat-that-cannot-fail-silently`):

    safe-beat: BEACON NOT WRITTEN — …/.agent-beacon.local.json: EPERM. The beat line DID land in
    /tmp/claude/safe/threadmill, so liveness is intact, but the local mirror … is now stale.
    Re-run this beat with the Bash sandbox disabled, or point BEACON_FILE at a writable path.
    EXIT=0    → {"ts":"2026-09-10T21:58:59Z","id":"cb1","step":"sandboxed beat after the fix",…}

**Gated by S88b / S88c** in `safe-selftest.mjs`, appended beside S87/S88 (the beat-tier region) under
the shared-file waiver — suffixed ids, own region, no total asserted. Each property is asserted with
its opposite beside it (a control case demands total silence when nothing is wrong), each failure is
provoked portably AND, where the platform allows, with the production shape itself (`chmod 0555` →
EACCES). **Not vacuous:** both blocks go red against the pre-fix bins with the incident's own
EISDIR/ENOENT stack trace out of `node:fs`. Gate: `selftest.mjs` exit 0, four PASS, safe-selftest
114/114.

### Two directions deliberately NOT taken, and why

* **"Retry unsandboxed once, automatically."** A bin cannot lift its own sandbox — the harness gates
  that, above the process. A bin that tried would be asking for privilege it cannot be granted, and
  the contract "telemetry escalates its own privileges" is worse than the one line that now tells the
  member to re-run it. The member is told; the member retries. That is the fix.
* **"The dispatch brief should say the first beat is a CHECK."** True, and it worked — cb1's own
  first beat is what reproduced this. But the briefs are prose in nobody's `owns` this wave.

### What is NOT closed by this

The report's *Related friction* — `$TMPDIR` resolving differently inside and outside sandboxed Bash
calls — is a documentation change to the briefs, not a change to these two bins. Carried forward as
`20260910-2230-tmpdir-differs-inside-and-outside-sandboxed-bash` so it is not lost with this stamp.
