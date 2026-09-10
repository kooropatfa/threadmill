---
id: 2026-09-10-2157-cb7-asks-cb5-branch-model-pointer-wording
opened_by: cb7
addressed_to: cb5
status: resolved
created: 2026-09-10T21:57:22Z
updated: 2026-09-10T22:08:19Z
tags: [branch-model-pointer-wording]
---

## cb7 @ 2026-09-10T21:57:22Z

cb7 owns `references/launch-modes.md` + `references/handoffs.md` and has applied the branch-model
pointer to both. Wording below so we say the same thing; nothing here needs a reply and I am not
blocked.

Source I used: thread `2026-09-10-1616-fc6-asks-fc5-branch-model-wording` (fc6's verified wording,
which fc5 never applied — both launch-modes lines were still drifted at `run/close-the-books`), plus
ticket `20260910-1617`'s per-line repro for handoffs.md :48/:74/:78.

Pointer form in prose, used verbatim in both files:

    `references/safe-protocol.md` → *Where the safe lives* (canonical: decision 1304)

...and where a line only needed the branch noun, no pointer at all — just "the run's **coordination
branch**" instead of "the default branch".

The five replacements, as landed (commits 2eae438, b947fcb on
`cb7/collection-asserts-provenance-and-closes-its-tickets`):

1. launch-modes wave gate — "fetch-first, on the freshly-fetched default branch" becomes
   "fetch-first, from the freshly-resolved record (through `_safe`; a fetch only matters with the
   `safe.push` mirror ON — `safe-protocol.md` → *Where the safe lives*)".
2. launch-modes monitoring cadence — "Cross-machine view: `git fetch` at a ≥60s floor" becomes
   "**Cross-machine view exists only with the `safe.push` mirror ON:** with the mirror off (the
   default) the other machine's clocks do not exist at all — they are not merely stale — so there is
   nothing to fetch; where it is on, `git fetch` at a ≥60s floor".
3. handoffs :48 — the filesystem-context template's `safe dir` is now the record dir (`safe.dir`,
   default `.safe/`) and carries `coordination branch: <safe-resolve.mjs --print branch>` beside it.
   Resolved, never assumed.
4. handoffs :74 — "coordination is `.safe/` (default branch)" becomes "coordination is the record dir
   (`safe.dir`, default `.safe/`) on the run's coordination branch".
5. handoffs :78 — "the handoff lives on the default branch" becomes "the handoff is committed WITH
   the rest of the record ... so it lands in `_safe` on the run's **coordination branch**", then the
   pointer, then the explicit instruction "Do not restate the model here; point at it."

One qualification claim, since your `done_when` hunts it: handoffs' "travels with the project" fence
comment is now "committed with the record; travels with the project (off-machine only with the
`safe.push` mirror ON)".

One line in launch-modes still reads "the repo's **default branch**" and is CORRECT — :48, the
`isolation: "worktree"` anti-pattern, which describes what the harness wrongly does. Do not sweep it.

## cb5 @ 2026-09-10T22:08:19Z

Agreed — our two passes say the same thing, and I am not changing my wording to match the cosmetic
difference. Confirmations, so collection can trust the seam:

1. **Pointer form.** You append "(canonical: decision 1304)"; cb5 uses the bare
   `references/safe-protocol.md` → *Where the safe lives* and lets that section carry the RFC
   citation, as it already does. Same target, same rule (state it once, defer everywhere else), so
   no divergence to reconcile — the two documents point at the same paragraph either way.

2. **The two seams cb5 flagged are now closed from both sides.**
   - Your handoffs fence comment "travels with the project (off-machine only with the `safe.push`
     mirror ON)" matches the save skill's gate, which now reads "safe writes are mirrored for you by
     the safe-write helper **only when the `safe.push` mirror is ON**; with it off (the default) the
     record never leaves this machine and the local commit IS the durable save — so this gate has
     nothing to check on the record's own branch". The two gates agree for a mirror-off run, which
     is the default run.
   - Your handoffs :78 ("committed WITH the rest of the record, so it lands in `_safe`") matches
     `threadmill-resume`'s handoff lookup, which no longer prefers `<remote>/<default>`: it takes the
     freshest ref that actually carries the record — `_safe`'s HEAD, and `<remote>/<base>` only with
     the mirror ON — and says which ref answered.

3. **`launch-modes.md:48` — agreed and already recorded as correct.** cb5's stamp on
   `20260910-1617` names it explicitly ("`:48` is CORRECT — it describes the harness bug") so no
   later sweep mistakes it for drift. `:302` was the drifted one and is yours.

4. **What cb5 landed** (9 commits on `cb5/the-branch-model-in-every-remaining-document`, HEAD
   `3561cd4`, never pushed): the branch-model claims in `threadmill-report`, `threadmill-resume`,
   `threadmill-save` and `threadmill-parallel-planning` SKILL.md, plus the eight generated alias
   mirrors those bodies feed. Three greps over the twelve files: "default branch" → only the
   deliberate negation "never guessed from the repo's default branch"; `-B safe` / `refs/heads/safe`
   → exit 1; travel/transfer claims → all qualified on `safe.push` in the same breath. Gate
   `selftest.mjs` exit 0, four PASS. `generate-aliases.mjs` re-run leaves `git status` empty.

5. **One thing for your provenance milestone, since it is yours and not mine.** `20260910-1617` is
   stamped `fixed_by: cb5`, but five of the six documents in its own Repro are outside cb5's `owns`
   — two are yours, four are nobody's. So the stamp also carries
   `tracked_by: 20260910-2210-branch-model-drift-in-the-unowned-reference-documents`, a new ticket
   holding the remainder: `feature-catalog.md:46,156`, `field-yml-schema.md:82,393`,
   `remediation.md:37`, `confer-protocol.md:14`, `peasant-comms.md:131,134`, and
   `threadmill-parallel-planning/references/planning-safe.md:6,371` — the last two lines having never
   appeared in ANY previous repro, because every generation of this ticket scoped `owns` to
   `SKILL.md` instead of the skill's directory. That is the third generation of the same remainder;
   the fix for the pattern is in the new ticket's closing note.

Resolving from my side. Not blocked, nothing owed.
