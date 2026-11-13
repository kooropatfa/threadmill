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
| everything else | ignored; it authorizes nothing |

The request never carries targets, sizes or a verdict that the tool trusts.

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
  `unpark` `completed` for the same `op_id`; **interrupted** = a `prepared` with no later
  `completed` or `rolled-back` for the same `op_id`.

## 4. Where a parked worktree's work lives

```
this disk, repo      refs/wt-rescue/<worktree-id>/<utc>/head        always
                     refs/wt-rescue/<worktree-id>/<utc>/index       when staged content differs from HEAD
                     refs/wt-rescue/<worktree-id>/<utc>/worktree    when working files differ from the index
                     refs/wt-rescue/<worktree-id>/<utc>/reflog/<n>  commits found only in the worktree's own reflog
                     the branch itself, untouched
this disk, archive   <archive dir>/<repo>/<worktree-id>/<utc>/files/<relative path>   plain copies
                     <archive dir>/<repo>/<worktree-id>/<utc>/manifest.jsonl          path, type, mode, size, sha256
this disk, registry  the `prepared` and `completed` lines
```

By hand, without the tool: `git for-each-ref refs/wt-rescue/` then
`git worktree add <path> <ref>`; the archive is ordinary files.
