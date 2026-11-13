# Sketch - what "Kopiuj plan" puts on the clipboard (decision 0401)

Three worktrees ticked on the page: two to park, one to slim. Paths, ids and hashes are
placeholders. The command spelling and the fields are agreed with `plan-actions`
(`areas/actions/artifacts/shapes.md`, section 1).

## Option `command` (recommended)

```
# Plan z mapy worktree. Stan na 2026-11-13 21:40.
# 3 worktree, do odzyskania około 4,1 GB. Zaparkuj: 2. Odchudź: 1.
# To polecenie najpierw tylko pokazuje, co zrobi. Niczego nie usuwa.
node /abs/skills/threadmill/bin/worktree-map.mjs plan - <<'WTMAP_PLAN'
{"wtmap_plan":1,"inventory_generated_at":"2026-11-13T20:40:11Z","items":[
{"action":"park","id":"<worktree id>","repo":"/abs/repo-a","path":"/abs/repo-a-worktrees/feat-x","observed":{"head":"<full oid>","branch":"feat/x"}},
{"action":"park","id":"<worktree id>","repo":"/abs/repo-a","path":"/abs/repo-a-worktrees/old-run/_safe","observed":{"head":"<full oid>","branch":"safe/old-run"}},
{"action":"slim","id":"<worktree id>","repo":"/abs/repo-b","path":"/abs/repo-b-worktrees/infra","observed":{"head":"<full oid>","branch":"infra/tf"}}
]}
WTMAP_PLAN
```

Paste it into a terminal or into a conversation with an agent. Either way the same command runs.
`plan` only checks and shows: what would happen, what is refused and why. Its last line is the
one short command that carries it out (`worktree-map apply <id>`). The page has no button that
executes anything. `observed` is what the page saw at scan time: a worktree that moved since is
refused, the rest go on.

## Option `text` (what the prototype did)

```
Plan sprzątania z mapy worktree (2026-11-13)

repo-a
  Zaparkuj, gałąź zostaje (2):
    /abs/repo-a-worktrees/feat-x
    /abs/repo-a-worktrees/old-run/_safe
repo-b
  Tylko odchudź (1):
    /abs/repo-b-worktrees/infra

Razem: 3 katalogi, 4,1 GB
```

Works only through an agent, which has to turn the list into commands itself.

## Option `file`

The page saves `plan-worktree-2026-11-13-2140.json` to Downloads and shows one short line to copy:

```
node /abs/skills/threadmill/bin/worktree-map.mjs plan ~/Downloads/plan-worktree-2026-11-13-2140.json
```

Nothing long to paste, but plan files pile up in Downloads.
