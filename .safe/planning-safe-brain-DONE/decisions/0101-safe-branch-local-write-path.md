---
id: 0101
area: safe-branch
status: confirmed
recommended: B
chosen: B
confirmed_by: user (batch review)
affects_milestones: [m-sb1, m-sb3, m-sb4]
---
## Question
Today `safe-write.mjs` writes the committed record by, inside a dedicated `_safe`/`_ledger`
worktree, running `git fetch <remote> <base> && git reset --hard <remote>/<base>` (refreshToBase,
safe-write.mjs:434-437), then committing the mutation and `git push HEAD:<base>` (pushWithRetry /
the reset-and-rerun loop, safe-write.mjs:441-451, 979-998). Every step assumes the base branch's
authoritative copy lives on a REMOTE. The charter says the raw safe must live on a dedicated LOCAL
`safe` branch — never master, never a remote. So how does a local-only branch get its committed
record, keep the cross-process race closed, and stay free of any `<remote>/<base>` reference?

## Options
- key: A
  label: Keep reset --hard but reset to the LOCAL ref `safe` (drop fetch + push)
  tradeoff: Smallest diff — refreshToBase becomes `git reset --hard safe` in the safe worktree, commit, done; but `reset --hard` over a local-only branch with no remote backstop can still nuke an un-replayed concurrent commit if two processes interleave between reset and commit. The existing reset-and-rerun loop assumed push-rejection as the conflict signal; with no push there is no rejection to trigger a re-run.
- key: B
  label: Local-branch commit via a dedicated `_safe` worktree checked out ON the `safe` branch; advance the branch with a normal commit under the write-lock, no fetch/reset/push
  tradeoff: The `_safe` worktree is checked out on `safe` (not detached on `<remote>/<base>`). Under the existing atomic-mkdir .write-lock the helper does: re-read fresh state from the working tree (already at branch tip — no reset needed because the lock serializes writers), run+validate the mutation, `git add <paths>`, `git commit`. The lock IS the serializer, so there is no non-fast-forward to replay. Bigger conceptual change but removes fetch/push/reset entirely and matches "always local" exactly.
- key: C
  label: `git fast-import` / plumbing commit onto refs/heads/safe with no worktree at all
  tradeoff: No worktree to manage; the panel and other readers `git show safe:.safe/...`. Most invasive to the read side (panel currently reads the checked-out dir, not `git show`) and to the mutation code (it builds trees, not files). Highest risk against the 61/61 selftest.

## Recommendation
B. The existing `.write-lock` (atomic mkdir, stale-TTL, exit-hook release; safe-write.mjs:395-425)
already serializes all writers on one machine — which is exactly the "always local, one machine"
world the charter describes. With the lock held, the working tree of a `_safe` worktree checked
out on `safe` is by definition at the branch tip, so the whole `fetch + reset --hard + push +
reset-and-rerun` apparatus exists only to handle the REMOTE race that a local-only branch does not
have. Option B deletes that apparatus and replaces it with read-fresh-from-tree → validate →
add-by-name → commit, keeping the lock, the by-name staging (never -A), the trailer, and every
mutation/validation function unchanged. A is a trap: it keeps a `reset --hard` that the SKILL.md
stop-and-ask list explicitly forbids over un-pushed work, with no push-rejection signal to drive
the re-run loop. C's plumbing rewrite is disproportionate risk for this milestone set.
