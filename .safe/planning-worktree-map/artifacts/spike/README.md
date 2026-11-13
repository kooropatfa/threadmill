# Spike - throwaway prototype, kept as reference

Run on 2026-11-13 against 325 real worktrees (familyhub 91, hooper-api 234). It is NOT the
implementation: it has no tests, hardcodes one disk volume, and two of its first versions gave
wrong answers (see "the traps" in `../../index.md`). It is kept because it shows the whole path
working end to end, and because the traps are encoded in its comments.

| File | What it does | Writes anything? |
| --- | --- | --- |
| `wt-scan.mjs` | one record per worktree: dirty, ignored kept vs rebuildable, sizes, ahead/behind, content-merged test via `merge-tree`, unpushed, own sessions | no (merge-tree objects go to a temp object dir) |
| `wt-enrich.mjs` | adds "about" (plan title, PR, prompts, commits, diffstat), provenance, last real activity, verdict with reasons | no |
| `wt-page.mjs` | one self-contained HTML page from the enriched files | the page |
| `page-test.mjs` | renders the page headless at 1440 and 390 px, exercises filters and selection | screenshots |
| `slim-list.mjs` | exact list of rebuildable paths in non-active worktrees, sized by kind | no |
| `slim-apply.mjs` | the approved one-off deletion: registered, inside its worktree, on the rebuildable list, git-ignored, not a symlink, worktree still idle - or the run stops; journals every path | deletes |

Order: scan -> (PR list via `gh`, transcript mention map) -> enrich -> page; slim-list -> slim-apply.
Private data (scan output, prompts, paths) was never committed; only the code is here.
