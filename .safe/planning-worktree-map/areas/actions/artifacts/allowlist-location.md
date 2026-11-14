# Sketch - where your "may be deleted" list lives (decision 0301, withdrawn)

**Not raised.** Settled as an engineering choice in `milestones/act1-rules-and-shapes.md`: option
`machine`. The tool is machine-wide and must work on repos without a `field.yml`; both locations
are guarded by the same C3 checks; the owner never edits the file by hand. Kept as a record of the
options considered.

The tool deletes a folder only when you listed it yourself for that repo, with the command that
rebuilds it. A file pattern with no rebuild command is a separate, labelled list: "discard". The
tool never fills either list in and never suggests an entry. Paths below are placeholders.

## Option `machine` (recommended)

One file on this machine, outside every repo: `~/.config/threadmill/worktree-map.json`

```json
{
  "repos": {
    "/Users/you/projects/repo-b": {
      "rebuildable": [
        { "root": "node_modules",                  "rebuild": "npm ci" },
        { "root": "infra/**/.terraform/providers", "rebuild": "terraform init" },
        { "root": "coverage",                      "rebuild": "the test suite" }
      ],
      "discard": [
        { "glob": "log/*.log" }
      ]
    },
    "/Users/you/projects/repo-a": {
      "rebuildable": [
        { "root": "node_modules", "rebuild": "npm ci" }
      ]
    }
  }
}
```

A repo that is not in the file: nothing in it is ever deleted by `slim`, and `park` copies every
ignored file to the archive instead of dropping it.

## Option `field-yml`

A key in each repo's own `field.yml`, committed with the repo:

```yaml
worktree_map:
  rebuildable: { "node_modules": "npm ci", "infra/**/.terraform/providers": "terraform init" }
  discard: ["log/*.log"]
```

Every worktree carries its own copy of `field.yml`, at whatever commit its branch is on. The tool
would read the copy in the main checkout only.

## Option `both`

`field.yml` when the repo has the key, the machine file for repos without it. When both exist the
machine file wins.
