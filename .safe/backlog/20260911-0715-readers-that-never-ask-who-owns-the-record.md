---
id: 20260911-0715-readers-that-never-ask-who-owns-the-record
title: "safe-table renders a foreign finished run's rows green, exit 0, no INHERITED marker — it never asks the ownership classifier"
status: fixed
tracked_by: "unassigned — a later milestone; safe-table.mjs was cs2's this wave and cs2's spec explicitly excluded the classifier"
fixed_by: "cs12"
type: defect
priority: medium
created: 2026-09-11T07:15:00Z
updated: 2026-09-11T09:23:06Z
origin: "run:clear-the-shelf · measured by cs10 while writing the subtree-scoped-safe RFC (§4.2); it is the ONE reader whose fix the RFC's recommendation depends on"
cites: ["decision:1001", "decision:1004", "rfc:docs/rfcs/2026-09-11-subtree-scoped-safe.md"]
---
# The reader everything reads first is the one reader that does not ask

## Repro (read-only)

From the main checkout, which sits on `main` and carries `close-the-books`' merged `.safe/`:

```sh
cd /Users/m/projects/threadmill
node ~/.claude/skills/threadmill/bin/safe-table.mjs
# run close-the-books · wave undefined/undefined · … and SEVEN GREEN ROWS of a finished foreign run,
# exit 0, no INHERITED marker anywhere
node ~/.claude/skills/threadmill/bin/safe-ownership.mjs --safe-root /Users/m/projects/threadmill/.safe --cwd . --json
# {"verdict":"inherited","matched_predicate":"branch-mismatch", …}
```

`safe-table.mjs` imports no ownership classifier at all. The classifier — decision 1001's single
implementation, which bootstrap, the write guard and `/threadmill-resume` all consume — has the right
answer sitting one import away.

## Why it matters more than it looks

This is the reader the orchestrator's silent-peasant decision tree and every resume consult FIRST. A
render that presents a finished foreign run as seven live members, with exit 0 and no marker, is the
worst available shape: not an error a reader would investigate, but a confident wrong answer.

It is also the load-bearing remainder of the subtree-scoped-safe RFC: that RFC recommends closing
PR #27's fix 3 precisely *because* an inherited record is authoritative-looking to exactly ONE reader
today rather than to every reader — and this is that reader. If it is not fixed, the argument for
closing fix 3 weakens.

## A second reader, same class, filed here rather than separately

Both of `safe-write.mjs`'s classifier calls aim at `safeWt` (`:400`, `:986`), and `safeWt` defaults to
the `_safe` worktree (`:314-330`). So when an `_safe` exists, the decision-1004 guard never inspects a
leaked in-repo `.safe/` — predicate 2 answers first. Same boundary as backlog `20260911-1120`, seen
from the outside. No action is implied for the guard's own purpose (it protects the record it is
about to write); it is recorded so the next reader of that code does not mistake its reach.

## Proposed fix

`safe-table.mjs` classifies the record it resolved and says so: an `inherited` verdict prints the
verdict, the reason and the classifier's `cd_hint` above the table (or instead of it), and exits
non-zero under `--dead`. Pin it with a selftest case over a record whose `base_branch` does not match
the rendering checkout.

## Out of scope

- The classifier's rules (decision 1001) — correct.
- `safe-write.mjs`'s guard reach (recorded above, no change implied).
- The row/header work cs2 landed this wave.

## Resolution — cs12, run clear-the-shelf (2026-09-11T09:23:06Z)

Fixed by `cs12` (`cd8f7e2`, pinned by `S116-cs12`), collected at `db86954`. **Re-verified with cs10's exact repro on the collected tree** — from the main checkout, on `main`, against `close-the-books`' merged `.safe/`: the first line is now `INHERITED (branch-mismatch) — this record is NOT this checkout's run: the rows below belong to a foreign run, shown so the ghost stays visible, never to be acted on`, then the classifier's reason, then `→ git checkout run/close-the-books`, all above the header; the rows stay visible (decision 1402-A: shown, never hidden); `--dead` names nobody and exits **10**; `--json` gains an `ownership` field. Owned records render exactly as before (`_safe` verified). **This is the condition backlog `20260807-2245` was closed on as superseded** — the one reader the subtree-scoped-safe RFC measured as still authoritative-looking now asks. The second reader recorded here (`safe-write.mjs`'s guard reach) implied no change and none was made.
