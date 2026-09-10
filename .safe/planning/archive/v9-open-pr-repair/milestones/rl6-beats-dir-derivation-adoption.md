---
id: rl6
slug: beats-dir-derivation-adoption
area: record-location
depends_on:
  - rl1
  - wc3
owns:
  - skills/threadmill/bin/safe-run.mjs
  - skills/threadmill/bin/safe-beat.mjs
  - skills/threadmill/bin/safe-table.mjs
  - skills/threadmill/bin/panel-metrics.mjs
  - skills/threadmill/bin/safe-ownership.mjs
  - skills/threadmill/bin/scr-audit.mjs
done_when: A grep for local_beats_dir across skills/threadmill/bin/safe-run.mjs, safe-beat.mjs, safe-table.mjs and panel-metrics.mjs shows every recorded-beats-dir read coming from rl1's lib helper, all four bins resolve the same directory when run from the main clone, from a linked worktree and from the coordination worktree of one run, panel-metrics.mjs honours a run's recorded dir where it previously ignored it, safe-ownership.mjs:106's exported resolveSafeDir and scr-audit.mjs:390's resolveSafeDirName are each migrated or dispositioned, and every copy left standing anywhere carries its disposition in wc3's references/bin-architecture.md rather than as text written inside a file this milestone does not own.
cites:
  - "§4.6 — one bin importing a sibling and four carrying copies of the same derivation, with no written rule (corrected by §8.1-6: only two files name recordedBeatsDirFor, and five materially different variants exist)"
  - "§7.7 — a written rule on copy-versus-import for bin helpers, so the next helper has a policy instead of a precedent on each side"
  - "confer: the lib-extraction milestone is accountable for every existing copy — each migrated or carrying a written justification — so temporary cannot become undocumented convention"
  - "decision:1603-record-location-beats-dir-derivation"
  - "decision:1602-record-location-glob-boundaries"
---
## Scope
Discharge the price the confer put on landing #43 as-is: every existing copy of the beats-dir derivation is migrated to rl1's lib helper or carries a recorded disposition for staying. Also make these bins' record reads loud at read intent, since they resolve the record dir silently today and they are the ones the enumeration gate will assert.

- The brief's premise needs correcting and decision 1603 records why: only two files mention
  `recordedBeatsDirFor` (`safe-run.mjs:54` defines it, `confer.mjs:88` is the call #43 fixes). The
  other bins carry materially different derivations — `safe-beat.mjs:70` defines its own
  `recordedBeatsDir()`, which at `:73` also scans `<repo>-worktrees/{_safe,_ledger,_hub}` and flips
  candidate order inside a linked worktree (*line corrected 2026-09-09 by the `/code-review` finisher:
  this bullet cited `safe-beat.mjs:71`, which is off by one — `:71` is the `repoName` line*),
  `safe-table.mjs:122` reads only the record it already resolved, `panel-metrics.mjs` honours no
  recorded dir at all. Five variants collapsing into one, not four copies of one function.
- So this is a behaviour change, gated, not cleanup: `panel-metrics.mjs` gaining recorded-dir
  honouring and `safe-run.mjs` gaining the worktree-sibling scan are the two intended changes, and
  both must be visible in the diff's own comments.
- The one invariant that must not move: one beats dir per **run**, never one per worktree. That is
  what fragmented the tier and made working agents classify DEAD (S88 already guards it) — every bin
  must still agree from the main clone, a peasant worktree and the coordination worktree.
- `safe-ownership.mjs` and `scr-audit.mjs` are claimed here because this is the *every existing copy*
  milestone and nothing else was scheduled to touch them: `safe-ownership.mjs:106` exports a
  `resolveSafeDir` that `die()`s internally, so it cannot move into `bin/lib` unchanged (the lib is
  inert by rl1's contract — the `die` becomes the caller's), and `scr-audit.mjs:390`'s
  `resolveSafeDirName` is a sixth variant. rl5 asserts both bins in its enumeration table while owning
  neither; that gap closes here.
- `confer.mjs` (`plan-confer-adapter`, ported by ca1 as a follow-on) and `threadmill-panel.mjs`
  (`plan-panel`) keep their copies for now. The deliverable there is a **thread plus a per-site
  disposition recorded in wc3's `references/bin-architecture.md`** — not text written into a peer's
  file, which this milestone (**Wave 2**) cannot supply to `ca1` (**Wave 1**) anyway.
- **The disposition FORMAT is `wc3`'s, the per-site OUTCOMES are this milestone's.** `wc3` writes
  `references/bin-architecture.md` in **Wave 1** and owns the file, including the shape a per-site
  disposition takes and the operational definition of side-effect-free it is judged against. This
  milestone runs in **Wave 2** and fills that shape in for the sites it actually touched — migrated,
  or standing with a written justification. Hence `depends_on: wc3`: without the published format
  there is nothing to write into, and this milestone's `done_when` requires content inside that file.

## Out of scope
- The lib itself (rl1) — this milestone adopts the helper and must not widen its contract locally.
- `confer.mjs` and `threadmill-panel.mjs`: peer-owned. Threads and justification comments only, and
  the comments land in the peer's file only with the peer's agreement — otherwise the thread stands
  alone.
- `safe-write.mjs` and `bootstrap-agents.mjs` (rl2/rl3).
- The written copy-vs-import *policy prose* (§7.7) — `plan-workflow-contract` owns that document;
  this milestone supplies the implementation and the evidence, not the rule.
- Changing the beat cadence, the beat line schema, the metrics series filename, or the read-both
  `/tmp/claude/safe` ⇄ `/tmp/claude/ledger` root behaviour (S59b guards it).

## Expected coordination
- depends_on rl1: the union helper and its options object are rl1's deliverable; this milestone is
  its consumer and the proof that the union is adoptable.
- depends_on wc3 (**Wave 1** → **Wave 2**, no cycle: `wc3` has no dependencies): it publishes the
  per-site disposition format in `references/bin-architecture.md`, and this milestone's `done_when`
  asserts content inside that file. It supplies the outcomes; it does not invent the format, and it
  does not restructure a document `wc3` owns.
- rl5 asserts these four bins in the enumeration table, so hand it the final per-bin intent list.
- `plan-confer-adapter` states that its ca1 explicitly does NOT migrate `confer.mjs`'s copy and that
  the copy is this area's to migrate or justify — while `bin/confer.mjs` remains in their owns hint.
  Two areas cannot own one file: either they apply the justification text this milestone supplies
  inside their own file, or the orchestrator moves that one glob to rl6. Resolve before execution; the
  thread carries both options.
- Thread to `plan-panel` (`threadmill-panel.mjs`, whose scan is a different derivation and may
  legitimately stay) requesting adoption or a recorded justification in their own wave.
- Decision 1602 records that these four globs sit outside this area's charter prefix; if the
  orchestrator reassigns them, this milestone moves with them intact.
