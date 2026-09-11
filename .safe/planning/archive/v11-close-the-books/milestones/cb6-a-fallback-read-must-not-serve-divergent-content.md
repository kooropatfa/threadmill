---
id: cb6
slug: a-fallback-read-must-not-serve-divergent-content
area: record-location
depends_on: []
owns:
  - skills/threadmill/bin/safe-write.mjs
done_when: A read that falls back past the coordination branch to the base either refuses, or serves the fallback while naming it and the divergence — never silently returns content that differs from what the coordination branch holds — asserted in a fixture where the two refs carry DIFFERENT records for the same agent id and the read is required to make that visible in its output or its exit status.
cites:
  - "backlog:20260910-0120-coordination-branch-fallback-serves-divergent-content"
  - "decision:1604 — rl5 settled the empirical half and left the escalation question open"
  - "§8.1-5 — safe-write's read path was already the third silent-legacy offender"
---
## Scope

`rl5` measured this and left the ruling open: a fallback read does not serve a *stale* copy of the same record, it serves a **divergent** one. `resolveReadRef()` walks candidates and takes the first that resolves; when the coordination branch is absent or behind, the base branch's record answers — and the two can legitimately disagree, because the coordination branch is where writes land and the base is where they are mirrored only if `safe.push` is on.

- **This is the same class as the silent legacy fallback, one level up.** That one resolved the wrong
  *directory* quietly; this resolves the wrong *ref* quietly. `fc2` and `rl3` made the directory case
  name itself; the ref case still does not.
- **Refusing is not obviously right** — a read that cannot answer is sometimes worse than one that
  answers with a caveat, and `--inbox` on a fresh clone legitimately has only the base. Decide, state
  the reasoning in the code, and gate whichever you choose. What is not acceptable is silence.
- `rl2` already routed both resolvers through the lib and made the read side loud about the
  *directory*; extend that discipline to the ref.

## Out of scope

- The write path's ref resolution, and `SAFE_BRANCH`'s ladder — both settled and gated.
- `bin/lib/**` — import it, never edit it.
- The `safe.push` mirror's own behaviour.
- `cb1`'s beat work and `cb3`'s schema work, neither of which touches this file.

## Expected coordination

Nobody else owns `safe-write.mjs` this wave. `safe-selftest.mjs` is in nobody's `owns`: suffixed
block, distinct region, never the file tail, no total asserted. If your choice changes what a reader
sees, thread `cb5`, which is propagating the branch model into the remaining documents.
