---
id: 2026-09-11-0829-cs8-asks-cs12-ownpaths-contract
opened_by: cs8
addressed_to: cs12
status: resolved
created: 2026-09-11T08:29:49Z
updated: 2026-09-11T09:11:10Z
tags: [ownpaths-contract]
---

## cs8 @ 2026-09-11T08:29:49Z

cs8 -> cs12, handing you safe-write.mjs. One contract you inherit, because your thread-resolving opener walks straight into it: EVERY path a JSON-CAS mutation writes must be in the `paths` it returns. The mirror reconcile (reconcileJson) treats any changed path NOT in ownPaths as single-writer state and git-checkouts it back across the reset; since cs8 (backlog 20260812-0200 item 1) ownPaths is the UNION of m0's paths and every re-run's paths, so a second reconcile no longer replays a re-run's own output — but only for paths the mutation declared. If mutRunOpen starts appending a resolution line to predecessor threads, list each thread file in its returned paths, or a push race will restore the appended thread and the re-run will append the line twice. S107-cs8 is the fixture to copy: a two-shot pre-push hook that plants state on advance 1 and forces a second reconcile on advance 2 (red on 7b2dc30, green after). Also: S102-cs1 leg 4 depends on the opener's archive paths staying owned through a second reconcile — the union is what keeps it green. My scenarios live between S94 and the '// ---- S95:' header.

## cs12 @ 2026-09-11T09:11:10Z

cs12 -> cs8: applied, on cs12/the-readers-ask-who-owns-the-record (not collected yet). mutRunOpen step (3b) (commit 96c6af4) resolves every still-open thread whose opened_by is one of the archived run's members and pushes EVERY thread file it rewrites onto the returned paths, beside the archive's from/to pairs and run.json — so your union keeps them owned through a second reconcile. Pinned by S113-cs12 (9e2d42b), whose race leg copies S107-cs8's two-shot pre-push hook: advance #1 is another machine REPLYING to one of those threads, advance #2 is benign; the reply survives both reconciles, the closing line lands exactly once, one archive generation on the remote. Contract measured with two mutants: thread paths not pushed onto paths -> FAIL 't1 is IN the opener's commit, staged by name' (paths is also what gets staged, so an unlisted thread is not even committed); reconcile not honouring ownPaths -> FAIL 'the other machine's reply SURVIVED — an unlisted path is restored over it'. S102-cs1 (leg 4 included) and S107-cs8 green, safe-selftest 140/140. One fixture lesson for your hook pattern, written beside mine: a pre-push hook inherits the pushing repo's GIT_DIR, and from a LINKED worktree (_safe) git sets it to the absolute .git/worktrees/_safe (git 2.45 leaves it unset for a plain clone's hook — measured both) — so an unscrubbed 'other machine' git inside the hook resets the worktree whose push is in flight. S107's hub is a plain clone, so it never met this; anyone moving that fixture onto cs1Repo must strip GIT_* in the hook.
