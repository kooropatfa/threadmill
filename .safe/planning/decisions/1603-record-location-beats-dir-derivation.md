---
id: 1603-record-location-beats-dir-derivation
area: record-location
raised_by: plan-record-location
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: lib-plus-written-justifications
chosen: lib-plus-written-justifications
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [rl1, rl6]
artifact: areas/record-location/artifacts/record-dir-resolver-inventory.md
options:
  - key: lib-plus-written-justifications
    label: "extract the union derivation into `bin/lib`, migrate the four in-scope bins, require a written justification for every copy that stays"
    tradeoff: "recommended — discharges the confer's pricing of #43 without smuggling a semantic change into cleanup; two bins stay copies until their areas adopt"
  - key: mechanical-unify-all-seven
    label: "one helper, adopted by all seven bins in one milestone"
    tradeoff: "ends the drift outright; but crosses three areas' globs and silently changes behaviour in `panel-metrics` and `safe-run`/`confer`, which honour different candidate sets today"
  - key: keep-copies-document-rule
    label: "keep every copy, ship only the written copy-vs-import rule and #43's static audit"
    tradeoff: "zero behaviour risk; but leaves five variants of one derivation and the brief's 'temporary cannot become undocumented precedent' unaddressed"
---
## Decision
Is the beats-dir derivation unified into `bin/lib`, and what happens to the copies that remain?

## Why this matters now
The confer priced landing #43 as-is by making the lib extraction "accountable for *every* existing
copy … each migrated or carrying a written justification." Discharging that requires knowing whether
unification is allowed to change behaviour.

## Recommendation & assumption (planning proceeds under this)
**`lib-plus-written-justifications`.**

**The premise the brief inherits is not literally true, and it changes the shape of the work.** The
brief names "every existing copy of `recordedBeatsDirFor` — `safe-run.mjs`, `safe-beat.mjs`,
`safe-table.mjs`, `confer.mjs`". Verified: **only two files mention that identifier** —
`safe-run.mjs:54` (the definition) and `confer.mjs:88` (the call #43 fixes). The other bins carry
*materially different* derivations under other names (artifact §D):

- `safe-beat.mjs:71` also scans `<repo>-worktrees/{_safe,_ledger,_hub}` and flips candidate order
  inside a linked worktree; requires an **absolute** path.
- `safe-table.mjs:122` reads only the record it already resolved, and requires `existsSync`.
- `safe-write.mjs:426` reads only `runInfo.root`.
- `panel-metrics.mjs:105` honours **no** recorded dir at all — env, then derived.
- `threadmill-panel.mjs:194+` scans both roots for *discovery*, a different job.

So "unify the copies" is **five variants collapsing into one**, i.e. a behaviour change: the union
helper would give `safe-run`/`confer` a worktree-sibling scan they lack and give `panel-metrics`
recorded-dir honouring it has never had. Planning proceeds on:

1. **rl1 ships the helper** in `bin/lib` as the **superset** derivation (env → recorded, with
   `safe-beat`'s candidate order and absolute-path requirement, which is the most complete of the
   five), with an options object so a caller can keep a narrower contract explicitly rather than by
   omission.
2. **rl6 migrates the four bins it owns** (`safe-run`, `safe-beat`, `safe-table`, `panel-metrics`) —
   and `panel-metrics` gaining recorded-dir honouring is called out as an intended behaviour change,
   gated, not slipped in.
3. **Two copies stay, each with a written justification in the file**, because their globs belong to
   peer areas: `confer.mjs` (#43's copy, `plan-confer-adapter`) and `threadmill-panel.mjs`
   (`plan-panel`, and its scan is a different derivation). Threads carry the adoption request. A
   justification comment is the deliverable, so "temporary" is on the record instead of becoming
   convention.

**Also on the record:** the confer's bin-import ban is already violated **twice on baseline** —
`safe-write.mjs:178` and `bootstrap-agents.mjs:33` both import `safe-ownership.mjs`, and #43 adds a
third from the panel. `safe-write.mjs:173-177` argues for that import on purpose (per-write latency;
the CLI block is `argv[1]`-guarded, so the import is inert). rl1 therefore moves the *shared
predicates* into `bin/lib` and leaves `safe-ownership.mjs` as the CLI over them, which makes the ban
true instead of aspirational — rather than treating the existing imports as violations to revert.
