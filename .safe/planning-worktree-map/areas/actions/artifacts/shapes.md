# Sketch - the shapes the actions area reads and writes

Reference for threads A1-A4 in `../threads.md`. Field names are proposals. Where another area
owns the thing (registry envelope, worktree id, the page), its names win. Paths are placeholders.

## 1. The plan request (page -> `plan`)

Agreed with `plan-view` (their sketch `areas/view/artifacts/copied-plan.md`, decision 0401).

```
node /abs/skills/threadmill/bin/worktree-map.mjs plan - <<'WTMAP_PLAN'
{"wtmap_plan":1,"inventory_generated_at":"2026-11-13T20:40:11Z","items":[
{"action":"park","id":"<worktree id>","repo":"/abs/repo-a","path":"/abs/repo-a-worktrees/feat-x","observed":{"head":"<full oid>","branch":"feat/x"}},
{"action":"slim","id":"<worktree id>","repo":"/abs/repo-b","path":"/abs/repo-b-worktrees/infra","observed":{"head":"<full oid>","branch":"infra/tf"}}
]}
WTMAP_PLAN
```

| Field | Read as |
| --- | --- |
| `wtmap_plan` | must be `1`, else the whole plan is refused |
| `items[].action` | `park` or `slim`, anything else refuses the whole plan |
| `items[].id`, `repo`, `path` | the request; each is re-checked against git, absolute paths only |
| `items[].observed.head` | a staleness check: differs from the HEAD read now -> that row is refused |
| `items[].run_end.head` | optional, end-of-run command only (decision 0303, section 6); never written by the page |
| `by` | optional small object (who asked); copied into every event of the run |
| everything else | ignored; it authorizes nothing |

The request never carries targets, sizes or a verdict that the tool trusts. A wrong version, an
unknown action, a duplicate row (same id or same path), a relative path or malformed JSON refuses
the whole plan and saves nothing.

## 2. The two-step run

```
plan <file|->        slim <path>...        park <path>...
        \                  |                  /
         dry run: check every row, print what would happen and what is refused,
         save the checked result under an id, print:   worktree-map apply <id>

apply <id>           re-check every row; do at most what the dry run showed
unpark <op_id> [--to <path>] [--apply]      shows first; acts with --apply
recover [<op_id> --finish|--rollback] [--apply]
```

`apply <id>` is the only command that deletes. There is no `--force` and no flag that overrides a
refusal.

## 3. Action events in the registry

One line per event, appended through the registry writer (provenance). Envelope fields are
theirs; these are mine:

```
{"kind":"action","op":"slim","phase":"prepared","op_id":"...","worktree_id":"...","path":"/abs/wt",
 "targets":[{"path":"/abs/wt/node_modules","rule":"node_modules","kind":"rebuild","rebuild":"npm ci","bytes_upper_bound":412000000},
            {"path":"/abs/wt/log/test.log","rule":"log/*.log","kind":"discard","bytes_upper_bound":90000000}]}
{"kind":"action","op":"slim","phase":"completed","op_id":"...","removed":2,"skipped":[],"tracked_state_unchanged":true}

{"kind":"action","op":"park","phase":"prepared","op_id":"...","worktree_id":"...","path":"/abs/wt",
 "branch":"feat/x","head":"<oid>",
 "refs":{"head":"refs/wt-rescue/<id>/<utc>/head","index":"refs/wt-rescue/<id>/<utc>/index","worktree":null},
 "trees":{"head":"<tree>","index":"<tree>","worktree":"<tree>"},
 "same_tree":{"worktree":"index"},
 "reflog_pins":3,
 "archive":{"dir":"/abs/archive/...","files":4,"bytes":18230,"manifest_sha256":"..."},
 "disposable":[{"path":"/abs/wt/node_modules","rule":"node_modules","rebuild":"npm ci"}]}
{"kind":"action","op":"park","phase":"completed","op_id":"..."}
{"kind":"action","op":"park","phase":"rolled-back","op_id":"...","conflicts":[{"path":"src/a.ts","kept":"on disk","preserved_at":"refs/wt-rescue/<id>/<utc>/worktree:src/a.ts"}]}

{"kind":"action","op":"unpark","phase":"completed","op_id":"<the park's op_id>","path":"/abs/wt","attached":"feat/x"}
```

- `same_tree` is the C1 equality record: a ref that was not written because its tree equals
  another preserved tree. `unpark` reads it to rebuild HEAD, staged content and working content
  as three separate things.
- Derived by two pure functions (`act1`): **parked** = a `park` `completed` with no later
  `unpark` `completed` for the same `op_id`; **interrupted** = a `park` or `slim` `prepared` with
  no later `completed` or `rolled-back` for the same `op_id`. A torn line is never an event.
- They reach the inventory as top-level `interrupted[]` (collector in `act2`) and `parked[]`
  (collector in `act3`), `inventory` scope, one entry per operation with its `repo`. An
  unreadable registry makes the collector throw (an error block, never an empty list).

## 4. Where a parked worktree's work lives

```
this disk, repo      refs/wt-rescue/<worktree-id>/<utc>/head        always
                     refs/wt-rescue/<worktree-id>/<utc>/index       when staged content differs from HEAD
                     refs/wt-rescue/<worktree-id>/<utc>/worktree    when working files differ from the index
                     refs/wt-rescue/<worktree-id>/<utc>/reflog/<n>  commits found only in the worktree's own reflog
                     the branch itself, untouched
this disk, archive   <archive dir>/<repo label>-<short repo id>/<worktree-id>/<utc>/files/<relative path>
                     <archive dir>/<repo label>-<short repo id>/<worktree-id>/<utc>/manifest.jsonl  (path, type, mode, size, sha256)
this disk, registry  the `prepared` and `completed` lines
```

By hand, without the tool: `git for-each-ref refs/wt-rescue/` then
`git worktree add <path> <ref>`; the archive is ordinary files.

## 5. Refusal codes (working list; `act1` exports the closed list with data keys)

Shared spelling with inventory's verdict where the fact is the same: `locked` (git's worktree
lock), `operation-in-progress`, `unmerged-index`, `nested-repository`, `submodules`,
`main-checkout`, `current-session`, `active`, `probe-error`, `verdict-unavailable`,
`directory-missing`, `not-a-worktree`.

| Group | Codes |
| --- | --- |
| whole plan | `plan-malformed`, `plan-version`, `unknown-action`, `duplicate-item`, `relative-path` |
| identity and staleness | `id-mismatch`, `head-moved`, `run-end-head-mismatch`, `caller-inside` |
| frame | `busy` (another acting run holds the repository lock), `interrupted-operation` (data carries the `recover <op_id>` line), `op-unavailable`, `not-writable`, `changed-since-dry-run`, `already-applied`, `unknown-dry-run`, `record-failed` |
| C3 (`slim`, and disposable roots under `park`) | `no-allowlist`, `allowlist-invalid`, `not-ignored`, `tracked-descendants`, `escapes-worktree`, `nested-in-root`, `nothing-to-slim` |
| C1 and C2 (`park`) | `filtered-paths` (LFS, clean filter), `sparse-checkout`, `per-worktree-config`, `per-worktree-refs`, `index-flags`, `unsupported-file-type`, `unreadable`, `conversion-mismatch`, `verify-failed`, `capture-changed`, `archive-too-large`, `insufficient-space` |
| `unpark` and `recover` | `not-parked`, `target-exists`, `refs-missing`, `archive-mismatch`, `unaccounted-entry` |

Outcome per row: `slimmed` | `parked` | `refused` | `failed` (nothing removed) | `interrupted`
(prepared, partly done; `recover <op_id>` printed). Every row carries `head`.

## 6. The end-of-run waiver (decision 0303)

```
{"action":"park","id":"<worktree id>","repo":"/abs/repo","path":"/abs/repo-worktrees/m3",
 "observed":{"head":"<full oid>"},"run_end":{"head":"<full oid>"}}
```

| Activity source (inventory's name) | Without `run_end` | With `run_end` |
| --- | --- | --- |
| last HEAD reflog entry (`head-reflog`) | active within `active_within_days` (3) | ignored |
| index written (`index`) | same | ignored |
| last commit (`last-commit`) | same | ignored |
| newest uncommitted file (`uncommitted-file`) | same | active within `live_within_minutes` (15) |
| session last write, member heartbeat (provenance signals) | same | active within `live_within_minutes` (15) |
| operation in progress, locks, every C1-C3 refusal | refuses | refuses |
| HEAD differs from `run_end.head` (at any read) | - | refuses `run-end-head-mismatch` |

One call either way: `isActive(row, policy, { waive })` from `verdict.mjs`. With the marker the
three git sources are waived and the policy passed in carries the live window as its active
window. Unknown counts as active.

Written only by the end-of-run command (`life1`) for worktrees the run's agent files name. The
page never writes it. Copied into every event of the operation.
