---
id: fc4
slug: archive-targets-a-run-not-a-repo
area: panel
depends_on: []
owns:
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/panel-selftest.mjs
done_when: `POST /api/runs/archive` for one run of a repo that has TWO runs deletes only that run's beat tier and leaves the other's intact — asserted in `panel-selftest.mjs` against the existing two-coordination-record fixture by writing a beat for each run, archiving one by `run_id`, and requiring the surviving run's beat file to still exist and its row to still read `state: active` — and an archive request that cannot resolve to exactly one run is refused rather than served.
cites:
  - "backlog:20260909-2300-archive-deletes-the-shared-beat-tier-of-a-live-run — filed by pn1, threaded and left open by design"
  - "§8.2-7 — archiveOneRun recomputes its target from beatsDirFor(slug) and rmSync's it"
  - "§8.2-8 — after #39 two rows are identical but for `key`; pickRun resolves a basename to matches[0]"
  - "decision:1700 — beats attach to every row of a repo, which removed the INVITATION but not the deletion"
  - "decision:1701 — run_id and record_path are what round-trip through a route"
---
## Scope

Close the one data-loss path this repair left open. `archiveOneRun` recomputes its target from `beatsDirFor(slug)` — the repo basename — and `fs.rmSync(..., {recursive: true})`s it, while `pickRun` only places the log line. With two runs of one repo, archiving either deletes the beat tier both write to. Target the run, and refuse an ambiguous request.

- **`pn1` removed the invitation, not the mechanism.** Before decision 1700 the second row read
  `state: dead` with a fresh beat, which is what made archiving it look reasonable; both rows now read
  `active`, so nobody is *lured* into it. The `rmSync` still takes the whole repo-keyed directory.
- **Ambiguity must refuse, not pick.** `pickRun`'s ladder is key → `run_id` → absolute
  `record_path` → repo basename, and the self-worktree tie-break narrows only when it narrows to one.
  A delete is the one route where falling through to a basename must be an error rather than a guess.
- The fixture you need already exists — `pn1` built a second `_safe` coordination worktree of the same
  main clone, with `pz1` and `pz2` beating into one slug-keyed tier. Extend it; do not rebuild it.

## Out of scope

- Re-keying the beat tier per run (backlog `20260910-0100`) — the design change this fix makes
  survivable, deliberately deferred.
- `bin/panel/dashboard.js` (`pn2`'s) and `bin/panel/confer.js` (`ca1`'s) — thread, never edit.
- The `ID_TRAVERSAL` guard, which is why `record_path` is not an HTTP target and stays that way.
- `panel-config.mjs` and its knob count window (`wc2`'s).

## Expected coordination

You own `panel-selftest.mjs` outright this run, so no waiver applies to it — but never assert an
absolute assertion count in it. fc2 owns the five read-intent bins; if the archive path should resolve
the record through the declared location, thread it rather than reaching into `safe-table.mjs`.
