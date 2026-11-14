# Inventory contract - planning sketch

A sketch for the planners and the synthesis. `skills/threadmill/references/worktree-map.md`
(milestone `inv1`) becomes the contract and supersedes this file. Field names here are the working
assumption every area plans under; the milestone agent may rename, the meaning may not drift.
The plug-in seam (module names, `ctx`, exit classes, the harness line) is in `../threads.md`,
section "The seams I offer".

## Envelope

```
{
  "schema": "threadmill.worktree-map/1",
  "generated_at": "<ISO>",
  "complete": true,                      // false = a whole repo or root is missing, see errors
  "errors": [ { "where", "code", "message" } ],
  "scope":  { "config": "<file or null>", "roots": [...], "current": "<path or null>",
              "only": null, "blocks": null },        // both null = a full read; else partial
  "policy": { "active_within_days": 3, "record_offer_after_days": 30 },
  "repos":  [ { "id", "label", "path", "common_dir", "remote",
                "bases": [ { "ref", "oid", "observed_at" } ],
                "local_branches": 248, "stashes": 3,
                "allowlist": {...} | null,           // inv3 through act1's loader; null = the owner listed nothing
                "parked": [...], "interrupted": [...] } ],  // repo-scope blocks of the actions area (act3, act2)
  "worktrees": [ <row> ],
  "volumes": [ { "id", "total_bytes", "free_bytes" } ]     // inv3, inventory-scope collector
}
```

A block lands where its collector's scope says. `parked` and `interrupted` are the actions area's
collectors, declared `repo` scope, because the registry they fold is one file per repository.

## A row

Every block is either its value or `{ "error": { "probe", "code", "message" } }`. A block nobody
collected is absent and named in `not_collected`. Nothing is ever defaulted to empty.

| Block | Milestone | Content |
| --- | --- | --- |
| identity | inv1 | `id`, `repo_id`, `path`, `name`, `kind` (`main`, `linked`, `unregistered`), `exists`, `branch`, `head` (full OID), `detached`, `locked`, `current`, `record_checkout` |
| `state` | inv2 | counts of changed tracked, untracked and unmerged paths, a capped sample, `operation` in progress |
| `work` | inv2 | per base: `base_ref`, `base_oid`, `head_oid`, `merge_base`, `ahead`, `behind`, `adds_content` (true, false, or null on conflict), `method` (`ancestor` or `merge-tree`); plus up to five commit subjects and the diffstat against the base |
| `remote` | inv2 | `ref`, `oid`, `has_head`, `unpushed`, `observed_at` - "last observed", never durability |
| `pr` | inv2 | `status` (`not-collected`, `none`, `found`), `number`, `state`, `title`, `base`, `head_oid`, `head_matches` |
| `activity` | inv2 | `signals: [{ source, at }]`, sources from a closed exported list: `head-reflog`, `index`, `last-commit`, `uncommitted-file` |
| `disk` | inv3 | `volume`, `bytes_total`, `bytes_rebuildable`, `rebuildable: [{ root, bytes, rebuild }]`, `bytes_discard`, `discard: [{ glob, files, bytes }]`, `not_rebuildable: [{ root, why }]` (`why` = act1's reason codes, verbatim), `kept: { count, bytes, sample, secret_like }`, `nested: [{ path, kind }]`, `upper_bound` |
| `origin`, `about` | prov2 | theirs (`areas/provenance/artifacts/registry-and-provenance-shapes.md`, sections 3-4); `origin.activity_signals` is the one part the inventory reads |
| `errors` | engine | every block error of this row, by probe |
| `verdict` | inv2 | `state`, `reasons: [{ code, data }]`, `offers` (ordered, first = recommended), `last_activity: { at, source }`, `idle_days` - absent in a partial read |

Evidence blocks are raw. Anything combined across blocks - the one last-activity value, the
state, what may be offered - is in `verdict` or in `isActive`. Idle days are counted against
`generated_at`, never against the clock, so one inventory always reads the same.

Sizes are bytes allocated on disk, measured in-process. They are upper bounds where the
filesystem shares blocks between copies (APFS clones), and the row says so.

The `id` is opaque hex from the common git dir and git's own worktree name. It is stable while
the worktree stays registered and is REUSED when a new worktree takes a removed one's name.

## Active

`isActive(row, policy, { waive })` in `verdict.mjs` (inv2) is the one definition. It reads
`activity.signals` plus the `activity_signals` of every block whose collector declares it carries
them (today `origin`), and answers yes, no or unknown; unknown counts as active for every caller.
`waive` may name only the inventory's own sources; a foreign signal (a live session) is never
waived, and an unknown name throws. Decision 0303 (actions) waives `head-reflog`, `index` and
`last-commit` at the end of a run. Record age is not an input: the 30-day rule below decides
what the page offers, and the actions area never refuses a record checkout for its age.

## Verdict

A pure function of the row plus `policy`. First match wins. No certainty = keep.

| # | State | When | Offers |
| --- | --- | --- | --- |
| 1 | `missing` | registered, directory gone | - |
| 2 | `unregistered` | a directory git does not know | - |
| 3 | `protected` | main checkout, or the current session's worktree | - |
| 4 | `unknown` | any block of the row is an error, or evidence the rule needs is absent | - |
| 5 | `protected` | `isActive` (nothing waived) is yes; or a record checkout idle for less than `record_offer_after_days` (decision 0101 - offers only) | - |
| 6 | `blocked` | idle, but v1 `park` would refuse: locked, operation in progress, unmerged index, nested repository or worktree, submodules | `slim` |
| 7 | `uncommitted` | changed tracked files or untracked files | `park`, `slim` |
| 8 | `files-outside-git` | clean, but holds ignored files that are not disposable by act1's predicate | `park`, `slim` |
| 9 | `absorbed` | clean, nothing unrebuildable outside git, and merging this exact HEAD into this exact base adds no content | `park`, `slim` |
| 10 | `parkable` | clean, nothing unrebuildable outside git, commits that base does not have | `park`, `slim` |

`slim` is offered only when `disk.bytes_rebuildable + disk.bytes_discard` is above zero. Discard
matches are sized apart from rebuildable roots and never called rebuildable (C3). `absorbed` offers
nothing `parkable` does not (C4: an explanation, the same action; no branch deletion).

Reasons are codes with data, never sentences. The states and the codes, each with its data keys,
are exported as closed lists. Working list: `main-checkout`, `current-session`, `active`,
`record-recent`, `probe-error`, `verdict-unavailable`, `directory-missing`, `not-a-worktree`,
`locked`, `operation-in-progress`, `unmerged-index`, `nested-repository`, `submodules`,
`uncommitted-changes`, `files-outside-git`, `secret-like-files`, `allowlist-refused`,
`content-absorbed` (with `base_ref`, `base_oid`, `head_oid`), `pr-merged-at-head`,
`commits-not-on-base`, `not-on-remote`, `unpushed-commits`, `conflicts-with-base`, `no-base`.
Where a blocker names the same fact as a refusal code of the actions area, it takes their spelling.

## Machine file

One JSON file, default `${XDG_CONFIG_HOME:-~/.config}/threadmill/worktree-map.json`, overridable
by flag and by environment (the tests always override it). Read once, by the entry; every area
gets the parsed object, unknown keys kept. The per-repo lists and `archive_dir` are the actions
area's (decisions 0301, 0302); the inventory hands them on and gives them no meaning.

```
{
  "roots": ["~/projects", "~/.paradev/worktrees"],
  "policy": { "active_within_days": 3, "record_offer_after_days": 30 },
  "archive_dir": "~/Archiwum-worktree",
  "repos": {
    "/abs/projects/x": {
      "bases": ["main", "stg"], "remote": "origin",
      "rebuildable": [ { "root": "node_modules", "rebuild": "npm ci" } ],
      "discard": [ { "glob": "log/*.log" } ]
    }
  }
}
```

No file: `scan` covers the repo it is run in, looks for unregistered directories beside that
repo's worktrees, and reports no rebuildable bytes at all (no allowlist = nothing is disposable).

## State directory

One directory for files the tool keeps between runs. Default: next to the machine file
(`${XDG_CONFIG_HOME:-~/.config}/threadmill/worktree-map/`); when the machine file is overridden it
moves with it; it has its own flag. It lies outside every repo: the lookup refuses a path inside
any git work tree. Nothing creates it but a verb that writes, through one helper, owner-only.
`scan` never touches it. Each area writes under its own name:

| Entry | Writer | What |
| --- | --- | --- |
| `inventory.json` | view (`map`) | the last saved inventory - the file the panel tab serves (decision 0001) |
| the page | view (`view2`) | the generated HTML, unless a flag puts it elsewhere outside every worktree |
| `plans/` | actions (`act2`) | saved dry runs that `apply <id>` reads |

**Saved inventory.** A full read (`scope.only` and `scope.blocks` null), written whole (temporary
file, then rename) and owner-only - it holds session prompts and private paths. Every reader goes
through the one reader `inv1` exports: it parses, runs the schema validator, and refuses a partial
read, a newer schema or a malformed file as an error, never as an empty inventory.
