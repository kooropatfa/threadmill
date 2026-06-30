---
id: 0102
area: safe-branch
status: confirmed
recommended: A
chosen: A
confirmed_by: user (batch review)
affects_milestones: [m-sb1]
---
## Question
A local-only `safe` branch has no remote to clone its initial state from. Today the seed comes from
the remote (`git fetch <remote> <base>` finds an existing `.safe/` that someone pushed). With no
remote, where does the `safe` branch and its first `.safe/` skeleton come from, and what is it
branched off so it carries the repo's history (for `git mv` blob preservation, lock-fence survival)
versus being an empty orphan?

## Options
- key: A
  label: `safe` is branched off the current base branch (e.g. main) at run start, then NEVER pushed; the `_safe` worktree is created with `git worktree add -B safe <wtpath> <base>`
  tradeoff: `safe` shares history with the project, so blobs/fences from any prior committed record carry over and `git log` shows real context. It diverges locally as the record grows and is simply never pushed. Branch already exists on a re-run → reuse it (`git worktree add <wtpath> safe`). Clean, idiomatic, one branch per repo (not per run — matches "the safe lives on its own branch").
- key: B
  label: `safe` is a true orphan branch (`git switch --orphan safe`) holding ONLY `.safe/`, no project history
  tradeoff: Smallest, cleanest tree (no app code on the branch). But loses shared-history blob preservation, complicates `git mv` migration of legacy `.ledger/`, and makes the panel's project-name derivation (which walks git-common-dir/remote) need a fallback since the branch has no app files. More special-casing.
- key: C
  label: No branch — `.safe/` stays on whatever branch the worktree is on, just gitignored-off-feature and committed only in the `_safe` worktree
  tradeoff: This is the OLD anti-pattern the index.md explicitly rejects (master-record / branch-leak-via-gitignore). Listed only to reject it.

## Recommendation
A. Branching `safe` off the base branch with `git worktree add -B safe <path> <base>` gives a
dedicated branch (the charter's requirement) while preserving shared history — so the one-time
legacy `.ledger/ → .safe/` `git mv` still preserves blobs and lock fences, and the panel's existing
git-based project-name derivation (threadmill-panel.mjs:305-327) keeps working unchanged because the
branch still has the app tree. The branch is created once per repo and reused on later runs; it is
never added to a push refspec. Option B (orphan) is cleaner-looking but breaks blob preservation and
forces panel fallbacks for no real benefit when the branch is local-only anyway. C is the rejected
anti-pattern.
