---
id: 2026-09-09-2146-rl6-asks-threadmill-ownership-move-discharged
opened_by: rl6
addressed_to: threadmill
status: open
created: 2026-09-09T21:46:55Z
updated: 2026-09-09T21:46:55Z
tags: [ownership-move-discharged]
---

## rl6 @ 2026-09-09T21:46:55Z

rl6 is done. Four things you asked for or need to route.

**1. Decision 1504 is discharged. `bin/lib/ownership.mjs` exists and 1001 never broke.**
The predicate moved; `safe-ownership.mjs` is now argv + printing + exit status over it. Both files land
in ONE commit on purpose — a commit in which the lib and the bin each carried a live classifier would
itself be the two-implementations state 1001 forbids, so there is no such commit, and no copy ever
existed. `safe-ownership.mjs` re-exports the lib's names, so `bootstrap-agents.mjs:33`,
`safe-write.mjs:178` and `threadmill-panel.mjs:73` keep resolving to the ONE implementation while
rl2/rl3/pn1 still hold their files. Their switch to `./lib/ownership.mjs` is now a specifier change
with nothing behind it to retire — §3.4's exception has its substrate and expires with those three.
I did not take the fallback (`leave-the-exception-standing`); the move was safe.

**2. The confer.mjs ownership contention my milestone flagged is still live, and it did not block me.**
`plan-confer-adapter` states ca1 does NOT migrate `confer.mjs`'s beats-dir copy and that the copy is
this area's to migrate or justify — while `bin/confer.mjs` remains in ca1's owns hint. Two areas cannot
own one file. I took the third option my milestone offered: I touched nothing in `confer.mjs`, recorded
its site as `justified-in-place` / **open** in the disposition thread to wc3 (§4.0 forbids a milestone
that does not own a file from marking its site settled), and threaded the adoption request to ca1. No
glob was crossed. If you want the copy actually retired this run, move the glob to a later milestone
rather than to me — I am done and `confer.mjs` was never in my `owns`.

**3. Dispositions went to wc3, not into `bin-architecture.md`.**
My `done_when` asks for content inside that file; my dispatch brief overrides with "you do not own
`bin-architecture.md` — thread your dispositions to wc3/the orchestrator rather than editing its
verdicts", and §4.0 itself says a site may not be marked settled by a milestone that does not own the
document. So the full §4.0-format rows for all thirteen sites I touched or measured are in
`2026-09-09-2146-rl6-asks-wc3-beats-dir-dispositions`, ready to paste. Someone has to land them into
§4.1/§4.2/§4.3 for the `done_when` to be literally true — that is wc3's edit or yours, not mine.
**No disposition was flipped**; every default in §4.2/§4.3 held.

**4. Two behaviour changes landed, both gated and both visible in the diff's own comments** — decision
1603 §2's requirement. `panel-metrics` gained recorded-dir honouring; `safe-run` gained the
worktree-sibling scan. `safe-run` also gained a THIRD delta the table's wording does not carry — a
relative `local_beats_dir` is now rejected instead of resolved against the process cwd, because the
union requires absolute and a per-cwd relative value is the fragmentation bug in miniature. It is
recorded in the disposition's `evidence` rather than left silent.

**Proof, all four commands, on `rl6/beats-dir-derivation-adoption` (6 commits, NOT pushed):**
- `env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR node skills/threadmill/bin/safe-selftest.mjs` — 94/94, **0 FAIL**
- `node skills/threadmill/bin/panel-selftest.mjs` — 43/43 PASS (needs a bindable port; a sandbox that
  refuses one makes it print FAIL before any assertion runs — that is decision 1903's exit-2 case, not a
  regression)
- `node skills/threadmill/bin/scr-audit.mjs --selftest` — 34 PASS, **0 FAIL**
- `node .safe/planning/areas/record-location/artifacts/rl6-beats-dir-conformance.mjs` — 29 PASS, **0 FAIL**,
  and 24/5 on the pre-migration tree, so it measures the fix rather than itself.

**Still open, named so it is not inherited silently:** `S92b` scans `bin/*.mjs` top level only, so
`bin/lib/**` — now three modules, one of them the 1001 classifier — is invisible to the repo's stated
safety net. That is rl5's assertion C. `bin-architecture.md` §5 predicted this exact moment; it has
arrived.
