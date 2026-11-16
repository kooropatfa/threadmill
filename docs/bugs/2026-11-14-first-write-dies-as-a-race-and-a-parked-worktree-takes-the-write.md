# The record's first write dies as a "race", and a parked `_safe` takes the write

**A problem report with a proposal. Nothing in the tool is changed by this document or its PR.**

Found 2026-11-14 while running a planning record and six Peasants in a repo that carries
`safe/<slug>-planning` branches, gitignores `.safe/` on its feature branches and keeps a parked
record in the default `_safe` worktree. Every state below was reproduced on the live tree
(`e2c49f2`, git 2.45.2) in a scratch repository.

## What happens

Four defects in `safe-write.mjs` and its ownership rule. Each one, alone, stops a run from keeping
its record; together they are why that repo's sessions gave up on the tool and committed the
record with plain git.

1. **The first write of a record dies, and blames a race.** `ensureSafeWorktree()` calls a
   worktree "ready" only when a record dir is checked out in it. A base branch that carries no
   record (a new repo, or one that gitignores the record dir) yields a worktree that is complete
   and empty of it, so the loop waits ten times for a racer that does not exist and dies with
   `could not create/populate the coordination worktree … (concurrent create race did not settle)`.
   The worktree it created stays behind, so every later call takes the same path.

2. **A write lands on a branch nobody named, exit 0.** The default `_safe` is reused across runs,
   and nothing compares the branch it sits on with the coordination branch the call resolved. With
   `_safe` on `safe-record`, `SAFE_BRANCH=other-record … --stage` exits 0 and commits to
   `safe-record`; `other-record` is never created. In the repo above the default `_safe` holds
   another run's record, so a session that follows the ref-collision message's own advice
   (`SAFE_BRANCH=safe-record`) writes into that other run.

3. **A record path under an ignore rule fails in git's words only.** With `.safe/` in the base's
   `.gitignore`, `git add` answers `The following paths are ignored by one of your .gitignore files`
   and the tool passes it on as `git add failed`. It names neither the rule nor the repair.

4. **A second record's own worktree is refused as INHERITED.** The coordination-record rule of the
   ownership classifier matches three bare names (`_safe`, `_ledger`, `_hub`). A repo that keeps
   several records keeps each in `_safe_<slug>`; pointed at one with `SAFE_WORKTREE`, the write
   guard refuses it as inherited. So the way out of defect 2 is closed too.

## Repro (scratch repo, bare remote, `SAFE_BASE=main AGENT_ID=planner SAFE_PUSH=0`)

```sh
git init -q -b main repo && cd repo && printf '.safe/\n' > .gitignore && git add .gitignore \
  && git commit -q -m init && git branch safe/alpha-planning
SW=~/.claude/skills/threadmill/bin/safe-write.mjs
STAGE() { node $SW --stage "$1" --edit-cmd "mkdir -p $(dirname $1) && echo x > $1" --message probe; }

SAFE_BRANCH=safe-record STAGE .safe/planning/index.md      # 1: "race did not settle", exit 1
mkdir -p ../repo-worktrees/_safe/.safe                      #    (the manual marker sessions learned)
SAFE_BRANCH=safe-record STAGE .safe/planning/index.md      # 3: "git add failed: … ignored", exit 1
#    remove the rule on safe-record, commit, write once so the record exists, then:
SAFE_BRANCH=other-record STAGE .safe/planning/t4.md        # 2: exit 0, t4.md is on safe-record
SAFE_BRANCH=third SAFE_WORKTREE=$PWD/../repo-worktrees/_safe_x STAGE .safe/planning/t5.md   # 1 again
```

## Proposal (for the tool's owner to accept, change or reject)

- **First write.** Treat a complete checkout with no record as the first write: create the record
  dir (`field.yml safe.dir`, else `.safe`), proceed, and say on stderr that a record was started
  and where. Read completeness from git's own files (HEAD resolves, the index exists, `index.lock`
  is not held), so a racer who peeks mid-checkout still waits. Start a record only in a linked
  worktree; a repository of its own in that place (a clone, a feature checkout the env points at
  by mistake) stays refused, which is what S84 pins today.
- **The terminal error** names what is at the path (no path / not a checkout / a repository of its
  own / an unfinished checkout) instead of a race nobody observed.
- **Parked worktree.** For the default `_safe` only: when it sits on a named branch that is neither
  the resolved coordination branch nor the base, refuse a call that NAMED its branch (env or
  `field.yml`), with both branches and the ways out. A call that named nothing keeps today's
  behaviour and says so, with the declaration to add. **This is the one behaviour change:** an
  invocation that exits 0 today would exit 1. Repos exist whose `_safe` sits on a branch they never
  declared, which is why the unnamed case is proposed as a warning and not a refusal.
- **Ignored record path.** Refuse before `git add`, naming the rule with its file and line and the
  one-time repair on the coordination branch. Not `add -f`: on a coarse stage it would walk
  through every other ignore rule under the record.
- **Named record worktrees.** Count `_safe_<slug>` and `_safe-<slug>` as coordination worktrees.

## Material, if useful

A working implementation of the proposal with three selftest cases exists on the branch
`proposal/first-write-and-wrong-branch-worktree-code` (commit `66da5e1`, not part of this PR):
`safe-selftest.mjs` passes 153/153 there, and on the unchanged bins exactly the three new cases
(S123 first write, S124 parked worktree, S125 ignored path) fail. It was written before the owner
said that a project session should report and propose, not change the tool; take it, change it or
ignore it.

## Related

- A new file inside a not-yet-tracked directory of an existing record can be dropped with
  `nothing to commit` on git 2.45. PR #62 covers that; the proposal above does not touch that line.
- Sandboxed sessions cannot write a worktree outside their own directory at all, so there the
  record tools need a sandbox exception per call. Not a defect of this bin.
