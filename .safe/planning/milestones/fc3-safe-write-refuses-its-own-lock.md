---
id: fc3
slug: safe-write-refuses-its-own-lock
area: record-location
depends_on: []
owns:
  - skills/threadmill/bin/safe-write.mjs
done_when: `safe-write.mjs --stage ".safe" --edit-cmd <anything>` commits the record without capturing `.safe/.write-lock/**`, proved by a fixture that stages the whole record dir while the lock is held and then asserts the lock path is absent from the resulting commit AND that a caller naming the lock path explicitly is refused with a message saying why, and `rg -n 'post-condition' skills/threadmill/bin/safe-write.mjs` no longer describes the resolver defect rl5 fixed.
cites:
  - "backlog:20260909-2200-write-lock-committed-by-broad-stage — a directory-wide --stage committed a held lock"
  - "backlog:20260910-0110 — the write post-condition comment still documents the defect rl5 fixed"
  - "decision:1505 — rl5's fix to the tier bug the comment describes"
---
## Scope

Make the write path incapable of committing its own lock, and stop a comment from documenting a defect that no longer exists. Both are small; the first is a real hazard and it was the previous orchestrator's own mistake.

- **The hazard.** `safe-write.mjs` holds `.safe/.write-lock/owner` for the duration of its write, so
  a directory-wide `--stage ".safe"` captures the live lock and commits it. It happened: commit
  `4b0ddff` froze `32973 2026-09-09T21:23:45Z` into version control. A checkout of that commit
  inherits a lock owned by a PID that may not exist, and the liveness recovery that breaks a *stale*
  lock should never have to reason about one that arrived through git. Every release afterwards showed
  as a phantom deletion in a clean tree.
- The untracking and the `.gitignore` rule already landed. **The code half is what is owed:** refuse
  the lock path regardless of what the caller passes, next to where the lock is acquired.
- **The comment.** `rl5` fixed the tier bug (`overridden` read after the env promotion); the guard
  `rl2` added is still correct and must stay, but its comment now describes a defect that is gone.
  Keep the guard, correct the words.

## Out of scope

- Changing what `--stage` accepts beyond the lock path, or narrowing the record dir's layout.
- Removing `rl2`'s post-condition guard itself — it is defence in depth and stays.
- `bin/lib/**` — import it, never edit it.
- `.gitignore` and the backlog ticket's already-landed half.

## Expected coordination

`safe-selftest.mjs` is shared under the decision-1802 waiver — suffixed block, distinct region, no
total asserted. fc1 and fc2 also import `bin/lib`; if the refusal wants a shared predicate, publish it
in your own file and thread the shape rather than editing a peer's.
