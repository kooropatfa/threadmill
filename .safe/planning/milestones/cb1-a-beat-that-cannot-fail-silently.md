---
id: cb1
slug: a-beat-that-cannot-fail-silently
area: liveness
depends_on: []
owns:
  - skills/threadmill/bin/safe-beat.mjs
  - skills/threadmill/bin/safe-run.mjs
done_when: A beat invoked from a Peasant worktree under the default Bash sandbox either succeeds or prints one line naming the failure and what to do about it — never exits silently — proved by a fixture that makes the beacon temp path unwritable and asserts both the exit status and the message, and `safe-run.mjs` on a legacy-only record names the record it resolved with the verbatim migrate hint the other five read-intent bins already print.
cites:
  - "backlog:20260910-1700-beat-dies-silently-on-the-sandbox-and-never-retries"
  - "backlog:20260910-0030 (fixed by fc5) — the tree's second liveness input assumes a beat that lands"
  - "thread:2026-09-10-2051 — fc2's follow-up: safe-run.mjs still owes the read-intent loudness"
---
## Scope

Make the beat's failure impossible to miss, and finish the loudness `fc2` left owed in this file. `safe-beat.mjs` writes `.agent-beacon.local.json.tmp` inside the Peasant's worktree, which is outside the sandbox write allowlist, so the call `EPERM`s. A member that hits it once and does not retry **goes silent for the rest of its run** — and then looks exactly like the false-dead case `fc5` just fixed.

- **This removes the redundancy `fc5`'s fix depends on.** R4 now requires two stale clocks before
  declaring death. If the first beat dies silently the member has ONE honest clock (commits) instead
  of two, and a long non-committing stretch of reading is once again indistinguishable from a corpse.
- The cheapest correct fix is likely to move the temp file into `local_beats_dir` — already outside
  the repo, already writable, already where the beat itself lands. Weigh it against a loud-failure
  path; do both if they are cheap.
- `safe-run.mjs` is the sixth read-intent bin. `fc2` did five and threaded this one.

## Out of scope

- The tree's decision rules (`fc5` landed them; `references/peasant-comms.md` is not yours).
- Re-keying the beat tier per run — that is `cb2`.
- `bin/lib/**` — import it, never edit it.
- Changing the beat cadence or the beacon's schema.

## Expected coordination

`cb2` owns `bin/lib/beats-dir.mjs` and may change what a beats dir resolves to — thread before you
depend on its shape. `safe-selftest.mjs` is in nobody's `owns`: append a suffixed block in a distinct
region, never at the file tail, never assert a total count.
