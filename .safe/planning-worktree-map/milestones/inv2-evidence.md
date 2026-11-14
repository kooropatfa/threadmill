---
id: inv2
slug: evidence
owns:
  - skills/threadmill/bin/lib/wtmap/inventory/git/**
  - skills/threadmill/bin/lib/wtmap/inventory/record/**
  - skills/threadmill/bin/lib/wtmap/verdict.mjs
depends_on: [inv1]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case and mutation listed under `## Gate`, and `node skills/threadmill/bin/safe-selftest.mjs` reports 0 FAIL.
out_of_scope:
  - PR evidence from anything but a supplied list file - without one `pr` is `not-collected`, never "no PR".
  - A "merged" claim from the ancestry of some base or from an old PR of the same branch name (C4) - `absorbed` enables nothing that `parkable` does not.
  - Sizes and the classification of ignored files (inv3); who started a worktree, transcripts and liveness (prov2) - their facts reach the verdict by the documented shapes only.
  - An age rule in `isActive` - record age decides what the verdict offers, never what an action refuses.
  - `git cherry` patch counts, per-commit analysis, overlap between worktrees.
  - LFS or clean-filter detection - act3's park refusal is the authority; `blocked` is a forecast from what the scan sees for free.
  - Sentences - a reason is a code with data; the wording is the view's.
  - Deciding what `apply` or the end-of-run command may do - act2 and life1 own their conditions; the `record` block and the record reader report facts and write nothing.
expected_coordination:
  - inv1 - plugs in through the collector seam (`state`, `activity` and `record` declare `light`; `work`, `remote` and `pr` do not), the verdict hook, the git runner and its process count. The contract document and the schema validator are the spec; a field or reason-code change is a thread to inv1, or to the orchestrator once inv1 is collected.
  - inv3 - the verdict reads `disk` by its documented shape and is tested on handcrafted evidence; no build dependency.
  - prov2 - its light `liveness` collector declares the activity signals, each tagged `live`; `origin` declares none. The verdict reads `about.headline` for `about-unknown`; the fallback (PR title, then commit subject) is in prov2's precedence table, not here. prov2 calls three exports of this milestone instead of reading blocks: the record reader, the record-checkout decision and the PR-list reader (`origin.role` is gone; a member is `about.member` set).
  - act2 - calls `isActive(row, policy, { runEnd: true })` on a light read and names no source; reads the marker's agent file through the record reader and `FINISHED_STATUSES`; refuses `record-in-use` from the `record` block of that read (the code's spelling is act1's).
  - life1 - reads run and agent files through the record reader, never through `ownership.mjs`, `beats-dir.mjs` or `safe-write.mjs`'s `TERMINAL_STATUS`.
  - view1 and view2 render the verdict's offers and reasons as given (`about-unknown` included); neither re-applies the record threshold.
  - life2 - widens S94's import regex and adds one exemption row for the record reader (its one record-lib import: the name constants of `record-location.mjs`); send it the reader's path and the reason by thread.
---

## Scope

You own what git and the record say about each worktree and the judgment over it: uncommitted and unmerged state, operations in progress, content-absorbed evidence bound to exact revisions (C4), the remote as last observed, PR evidence from a supplied list, last activity, the one fail-closed reader of a safe record and whether a checkout is a record checkout in use, `isActive`, and `verdict.mjs` - evidence to state, reasons and offers; missing certainty means keep.

## Settled for the agent (engineering choices, already made)

- **Blocks**: `state`, `work`, `remote`, `pr`, `activity`, `record` (every row) and the
  `verdict`. Shapes, the state table and the working reason codes: the contract document from
  inv1 (planning sketch: `.safe/planning-worktree-map/areas/inventory/artifacts/inventory-contract.md`).
- **Batched git.** Per repo: one `git for-each-ref` (object name, upstream, track, committer
  date, ahead-behind against each base) and one `git merge-tree --write-tree --stdin -z` for every
  HEAD/base pair with something ahead, pairs deduplicated by OID. Per worktree: only
  `git status --porcelain=v2 --branch -z`; the last reflog entry is read from the tail of that
  worktree's `logs/HEAD`, the index time by stat. A detached HEAD has no ref line and takes the
  per-worktree path inside the same budget. The handoff states the budget the gate enforces: at
  most so many git processes per worktree plus so many per repo.
- **Absorbed (C4).** `ahead == 0` is ancestry and is recorded as such. Otherwise
  `tree(merge-tree(base, HEAD)) == tree(base)`, recorded with the base ref and both full OIDs:
  "merging these exact revisions adds no content", nothing more. A conflict is
  `adds_content: null`, not false. A stale base errs towards "not absorbed"; the row shows when
  the base was last observed.
- **`merge-tree` writes objects.** One private temporary object directory per repo, outside every
  repo, with the repo's store as an alternate, removed before exit. A full disk there is an
  `error` block, never "not absorbed".
- **Activity signals** are `{ source, at, tag }`, `tag` being `live` or `history`. The own
  sources are exported with their tags: `head-reflog`, `index`, `last-commit` are `history`;
  `uncommitted-file` (the newest file among the uncommitted paths) is `live`. Never the reflog
  file's mtime: `gc` rewrites them all at once.
- **`isActive(row, policy, { runEnd })`** is the one definition of "active", exported from
  `verdict.mjs` beside the source list. By default it reads every signal of the row - its own and
  those of every block `scope.activity_blocks` names - against `policy.active_within_days` and
  the scan time, and answers yes, no or unknown. Unknown (a declaring block failed or is absent)
  counts as active for every caller. With `runEnd: true` (decision 0002) it keeps only `live`
  signals and judges them against a 15-minute constant inside `verdict.mjs`; a signal with a
  missing or unknown tag counts as `live`. No waiver by name, no window parameter, no policy key.
  Record age is not an input.
- **The record reader** (`inventory/record/**`) is the only reader of a safe record: at a named
  revision, through git objects, `run.json`, the agent files and the locks; from the checkout,
  the writer's lock and uncommitted record paths. Record-directory names come from the constants
  of `bin/lib/record-location.mjs`, no resolver is called; file shapes are those of
  `references/safe-protocol.md`. A parse or read error throws: it never reads as "no agent" or
  "no run". It exports `FINISHED_STATUSES` = `done`, `merged`, `abandoned`; `idle` means never
  started and is NOT finished. It also exports the record-directory names it uses, so prov2's
  history walk imports no record lib of its own (finisher C4: one S94 row per importing module). `ownership.mjs` and `beats-dir.mjs` read fail-open and
  `safe-write.mjs` is a bin whose `TERMINAL_STATUS` includes `idle`: none of them is reused.
- **Is it a record checkout** is the `record` block's verdict, by content: its folder name is in
  `COORDINATION_WORKTREE_NAMES`, OR this branch's own commits against its base change a record
  directory (a branch with nothing ahead is skipped). A false positive only makes the row
  stricter. The decision is an exported function, memoized per scan in `ctx.memo`, so prov2 asks
  the same question without reading the block. inv1's name flag is a grouping hint. For a record
  checkout the block also carries
  the in-use facts: `run.json` at HEAD, agent files and their statuses, unreleased locks, the
  writer's lock, uncommitted record paths. A failed read is an error block, so the row is
  `unknown`.
- **Record offer** (decision 0101). A record checkout is offered only when idle past
  `record_offer_after_days` (default 30) AND its `record` block shows no run using it; otherwise
  `record-recent` or `record-in-use`. Never on age alone.
- **About unknown** (owner requirement R2). A row whose `about` has no headline, or whose `about`
  was not collected, carries reason `about-unknown`. Its offers stand, and the reason itself is
  the rule: such a row is ticked one by one only, never by a bulk control or any later selector.
  Readers key on the reason; nobody re-derives it.
- **PR list.** The format `gh pr list --state all --json
  number,state,title,url,baseRefName,headRefName,headRefOid,mergedAt` prints, read by one
  exported reader (prov2 takes PR titles through it). A malformed file is exit 2. A PR is merged
  evidence only when its head OID is the current HEAD; otherwise it is shown as a PR of this
  branch name whose head differs.
- **Verdict.** Pure: evidence and policy in, `{ state, reasons, offers }` out, no I/O, no
  clock read. First match wins in the order of the state table; its "active" rule calls
  `isActive` without `runEnd`. Defaults: 3 days for "active" (the approved cleanup of 2026-11-13),
  30 days for records. The record threshold decides only what the page offers.
- **Mutations, and why here.** act2 refuses on `isActive` and the record reader, so a bug in
  either parks live work. Three single changes in `## Gate`; one that leaves the gate green is a
  finding to report.

## Gate

Cases under `bin/lib/wtmap/inventory/git/` and `bin/lib/wtmap/inventory/record/`, on fixtures:

1. A squash-merged branch reads `absorbed` with the base ref and both full OIDs; the same branch
   with one later commit does not; a conflict reads `adds_content: null`.
2. A merged PR whose head OID differs from HEAD is not merged evidence.
3. Rewriting the mtime of every reflog file leaves an idle worktree idle.
4. A scan leaves a stat-dirty index and the repo's object store byte-identical.
5. A failing git probe gives that row the state `unknown`.
6. A scan of the fixture kit spawns no more git processes than the stated budget per worktree
   plus per repo, counted through inv1's runner, and one `merge-tree --stdin` per repo whatever
   the number of pairs.
7. By default, `isActive` answers yes for a fresh signal from a declaring block, and unknown when
   that block failed or is absent.
8. With `runEnd: true`, a commit, an index change and a reflog entry from a minute ago and a
   session that wrote an hour ago answer no; a session or an uncommitted file written a minute
   ago answers yes; an untagged signal from a minute ago answers yes.
9. The record reader returns, at a named revision, `run.json`, the agent files with their
   statuses and the unreleased locks; a malformed agent file or `run.json` throws; `idle` is not
   in `FINISHED_STATUSES`.
10. The `record` block calls a checkout named after a coordination worktree a record checkout,
    and one whose branch committed to a record directory; a feature worktree that only inherited
    `.safe/` from its base is not one.
11. A record checkout idle past `record_offer_after_days` is offered only while its record holds
    no `run.json`, no agent file with an unfinished status, no held lock, no writer's lock and no
    uncommitted record path.
12. A row with no `about` headline, and one with no `about` block, carries `about-unknown` and
    keeps its offers.
13. The verdict truth table holds one evidence row per state plus one per protection rule (main
    checkout, current session, active, probe error, record younger than its threshold, record in
    use).

Mutations, run once by the building agent (`--selftest --only inventory/ --bail`) and listed in
its handoff; the harness exits 1 after each: the record reader returning "no agent" on a parse
error; `idle` counted in `FINISHED_STATUSES`; `runEnd` dropping a foreign `live` signal.
