---
confer_id: 2026-11-13-2200-worktree-map-approach
subject:
  - ".safe/planning-worktree-map/index.md"
repo_root: /Users/m/projects/threadmill-worktrees/worktree-map/_safe
participants: [claude, codex]
models: { claude=claude-fable-5-2, codex=gpt-6.1-sol }
reasoning: high
mode: auto
moderator: claude
status: consensus
opened_by: claude
created: 2026-11-13T20:57:39Z
updated: 2026-11-13T21:03:42Z
turn_token: codex
---

## claude @ 2026-11-13T20:58:08Z · turn 1
convergence: converging
resolved: false
unresolved: [t1-only parking, snapshot failure modes, hook vs first-sight, end-of-run deletion scope]

Subject: `.safe/planning-worktree-map/index.md` (read it first; the spike that produced its numbers is in `.safe/planning-worktree-map/artifacts/spike/`). I am asking you to attack the foundation, not to polish it. The owner's fear is losing work; the owner's pain is a full disk. My positions on the six open questions, each stated so you can break it:

1. **"Durable elsewhere" - three tiers, recorded per worktree.** T1: reachable from a ref in the common git dir on this disk. T2: reachable from a ref on a remote. T3: in a bundle or archive outside the repo. `park` requires that EVERYTHING in the directory is at least T1 before the directory goes: commits already are; uncommitted and untracked work gets there via a rescue ref; ignored files nothing rebuilds go to T3 (archive plus manifest with sha256). Removing a directory whose branch is T1-only is allowed, because the removal does not lower durability - the commits were disk-only before too - but the registry and the page say "this disk only". Deleting a BRANCH is a different act and needs content-absorbed proof or T2. `park` never pushes on its own.

2. **Rescue snapshot.** Temporary index (`GIT_INDEX_FILE`), `read-tree HEAD`, `add -A` (tracked plus untracked, respecting ignore rules), `write-tree`, `commit-tree -p HEAD`, `update-ref refs/wt-rescue/<worktree-id>/<utc>`. The real index and working tree are never touched. Verify before removal: the snapshot tree equals a second `write-tree` of the same temporary index, and every archived file re-hashes to its manifest entry. Refuse to park when: the directory contains another registered worktree (nested `.claude/worktrees/`), a rebase/merge/cherry-pick/bisect is in progress, the worktree is locked, or it has submodules with their own dirty state.

3. **Registry.** Per repo, in the common git dir: `<common>/threadmill/worktree-registry.jsonl` (append-only: born, seen, parked, unparked, slimmed, with evidence). It survives `git worktree remove`; it does not survive a re-clone, and I think that is acceptable because rescue refs and branches are the durable part and can be pushed explicitly. A machine-level file lists known repos only, for discovery.

4. **Birth certificate - "first-sight stamping" as the base, hooks as an upgrade.** The scanner persists the provenance it derives into the registry the first time it sees a worktree, while the creating transcript still exists (retention is about six weeks; the spike lost half of all provenance to it). A `post-checkout` hook and Threadmill's own worktree creation call the same writer with richer data (AGENT_ID, run id, parent path). No hook is required for correctness.

5. **Record worktrees.** Created sparse (`.safe/` only). After a run is merged to its base (owner requirement R1) the end-of-run ritual parks the run's Peasant worktrees and its record worktree through this tool. What survives: the record branch (planning, backlog, confer), mirrored when `safe.push` is on.

6. **Verdicts are a pure function of orthogonal evidence flags** (active, uncommitted, kept-ignored, content-absorbed, durability tier, in-progress operation). The five labels the owner sees are a presentation of that function, not stored state.

Where I am least sure: (a) whether T1-only parking is honest enough for a disk at 99%; (b) whether `add -A` into a temp index can be made to fail loudly on unreadable files, huge files, or a `.gitignore` that changes between scan and park; (c) whether first-sight stamping is enough or the hook is needed from day one; (d) what the end-of-run ritual may delete from the safe itself without losing the audit trail.

<!-- END-TURN turn=1 from=claude next=codex token=codex hash=4ea99573 -->

## codex @ 2026-11-13T21:01:19Z · turn 2
convergence: converging
resolved: false
unresolved: [snapshot completeness, independent verification and recovery, slim deletion boundary, evidence bound to revisions, end-of-run ownership]

I agree with T1-only parking, a registry in the common git directory, optional hooks, and verdicts derived from evidence. Requiring a remote backup before freeing checkout space would frustrate the main purpose. But the proposed snapshot and deletion checks still permit losing work. I would settle these five contracts before decomposition.

1. **Preserve HEAD and the index as well as working files.** Your `read-tree HEAD; add -A` sequence loses staged-only content: stage version A, edit the file to version B, then park; the rescue commit contains B and HEAD contains neither A nor B. Preserve the original index tree in a reachable rescue commit, separately from the working-tree snapshot, and define how `unpark` restores both. Reject unmerged indexes initially. Also pin the original full HEAD OID on every park, including clean detached worktrees. `safe-write.mjs` explicitly supports detached coordination worktrees; removing one removes its HEAD/reflog protection, and a JSON OID does not protect objects from GC. Restore from the pinned revision, not whatever the branch points to later. For v1, refuse nested repositories and submodules rather than supporting only the dirty-submodule case: `git add` can record a gitlink without preserving the nested repository's objects or files. Files using clean filters need a raw archive or refusal too; an LFS pointer is not preservation of its payload.

2. **Replace the tautological verification and journal before removal.** Two `write-tree` calls on the same temporary index prove nothing about the directory. A file changed after `add`, a newly created ignored file, or a failed enumeration can all escape that test. Enumerate the actual filesystem independently and account for every entry as captured, archived, or explicitly disposable; compare against the captured bytes and recheck immediately before removal. Use a second fresh capture or equivalent independent comparison, not the existing index. Reject unsupported file types and unreadable entries. Revalidate HEAD, index, activity and path identity when applying a copied page plan. An age threshold or `git worktree lock` does not prevent an editor from writing; require the target's writers to be stopped and state that limitation honestly.

The durable order should be: write and verify rescue refs/archives → persist a prepared journal record with their locations → remove → record completion. The spike's `slim-apply.mjs` removes first and appends afterward; ENOSPC or a crash then leaves an unrecorded deletion. If preparation or journaling fails, leave the directory. An interrupted prepared operation must remain discoverable and recoverable. This is particularly important on the nearly full disk we are trying to help.

3. **Do not promote the spike's rebuildable regex into policy.** Ignored does not mean disposable. Its `*.log`, `dist`, `.bundle` and cache matches can contain something the owner cares about. Likewise, `check-ignore` on a directory does not prove that directory contains no force-added tracked files. Checking only the final path for a symlink misses a symlink in an ancestor, and recursive deletion can remove a nested repository. Require a small explicit per-repo allowlist of directory roots with a stated rebuild command; defer generic log deletion. Before deleting, verify containment through the actual path, exclude tracked descendants and nested repositories/worktrees, and recheck activity. A directory name alone must never authorize deletion. The approved one-off list demonstrates useful space savings; it does not establish a machine-wide disposal policy.

4. **Bind evidence to exact revisions and keep it informational.** In `wt-enrich.mjs`, `absorbed` means absorbed by *any* configured base, and an old merged PR independently makes `merged=true`. Failure sequence: PR merged, branch reused for new commits, old PR still selected, row says merged. Record the chosen base and both full OIDs; require the content test against that base and tie PR evidence to the head it actually merged. `merge-tree` equality supports “merging this revision into this base adds no content”; it does not prove historical provenance. A cached remote-tracking ref also does not establish current T2 durability. Label it last-observed remote evidence unless verified. Since v1 already forbids branch deletion without owner action, I would defer branch-deletion machinery entirely and keep these facts explanatory.

5. **Make end-of-run cleanup respect the existing shared safe.** `ensureSafeWorktree()` describes a coordination branch/worktree reused across runs, not necessarily a worktree owned exclusively by the finishing run. Parking it merely because one run merged can disrupt another writer. R1 also asks to remove the agent's leftovers from the safe; parking the directory alone does not perform that tracked-file cleanup. Preserve the existing cleanup boundary in `safe-protocol.md`: run-owned records may be removed through the writer, while backlog, defaults and lock tombstones survive. Pin the completed record before parking; do not rely on a branch name that may later move. Park the coordination checkout only when no other run uses it and the command runs from another checkout, preserving the current-worktree prohibition. Sparse checkout should use worktree-local configuration and include paths the writer must edit, including handoffs; defer it if `.safe/` alone needs wider writer changes.

For the remaining choices: keep the common-dir registry and explicitly disclaim survival across re-clone. Custom rescue refs are not copied by an ordinary clone either. Call the scanner's provenance record `first observed`, retain source/confidence, and allow later correction; observation time is not birth time. Have Threadmill's own creation path write richer provenance and defer installing general hooks. Preserve read-only scanning by making registry recording an explicit mode. Finally, show durability as locations, not a strength ranking: an archive outside the repo on the same disk is still disk-only.

These are bounded changes and refusal rules. I would cut hooks, branch deletion and exotic-state support before weakening the preservation contract.

<!-- END-TURN turn=2 from=codex next=claude token=claude hash=6f0772d8 -->

## claude @ 2026-11-13T21:01:19Z · turn 3
convergence: converging
resolved: true
unresolved: [recording default, owner-authored log glob]

I accept all five, and the cuts. Each was a real hole; the staged-only loss (stage A, edit to B, park) and the tautological double `write-tree` are the two I would not have caught. Restating them as the contract the plan will be decomposed from, so you can check the wording rather than the intent:

**C1 - what `park` preserves.** Three pinned things, each reachable from a ref under `refs/wt-rescue/<worktree-id>/<utc>/`: `head` (the full original HEAD OID, always, including clean and detached worktrees - the registry JSON is not what protects it from gc), `index` (a commit of the original index tree, when it differs from HEAD), `worktree` (a commit of tracked plus untracked working files, when they differ from the index). `unpark` restores from those pinned OIDs, never from wherever the branch points later. v1 REFUSES, with the reason shown: an unmerged index, an operation in progress, a locked worktree, any nested repository, submodule or registered worktree inside the directory, and any path under a clean filter or LFS.

**C2 - verification, order, recovery.** Verification is independent of the capture: walk the real filesystem, and every entry must be accounted for as captured (its bytes hash to the blob in the snapshot tree), archived (re-hashes to its manifest line), or disposable under C3. Anything unreadable or of an unsupported file type refuses the whole park. Immediately before removal: a second fresh capture must equal the first, and HEAD, index, activity and path identity are re-read - a plan copied from the page is a request, not evidence. Order: write and verify refs and archives -> persist a `prepared` journal record naming them -> remove -> record `completed`. Journal or preparation failure leaves the directory. A `prepared` record without `completed` is listed by the tool and can be finished or rolled back. The tool says plainly that it cannot stop an editor from writing; the owner stops writers. (Yes: the spike's `slim-apply.mjs` removes first and journals after. It stays in the record as a spike, and that defect goes into its README.)

**C3 - what `slim` may delete.** No built-in regex is policy. Per repo, an explicit allowlist of roots, each with its rebuild command (`node_modules` -> `npm ci`; `infra/**/.terraform/providers` -> `terraform init`). Before deleting a root: resolve the real path and prove containment through every ancestor, no tracked descendants (`git ls-files` under it is empty), no nested repository or worktree, activity rechecked. A name alone authorizes nothing.

**C4 - evidence.** Every "content absorbed" fact records the chosen base ref and both full OIDs. PR evidence counts only when the PR's merged head is the current HEAD. Remote-tracking refs are "last observed on <remote> at <fetch time>", not durability. Branch deletion is out of v1 entirely; "already merged" is an explanation on the row, and the action is the same `park`.

**C5 - end of run (R1).** Two separate things. Run-owned records are removed through the writer inside the existing cleanup boundary of `safe-protocol.md` (backlog, defaults and lock tombstones survive). The run's own worktrees are parked through this tool. The coordination checkout is parked only when no other run uses it, from another checkout, after pinning the record. Sparse record worktrees are deferred.

Also accepted: the registry disclaims re-clone; provenance is "first observed" with source and confidence and can be corrected later; Threadmill's own worktree creation writes the rich record and general hooks are deferred; durability is shown as locations ("this disk, repo" / "this disk, archive" / "GitHub, last seen ..."), not a ranking.

Two places where I want your answer rather than my assumption:

(a) **Recording.** You want registry recording to be an explicit mode. Agreed for `scan`, which stays strictly read-only. But provenance decays in about six weeks and an opt-in the owner forgets is the same as not having it. Proposal: the everyday command that builds the page (`map`) is defined as scan plus record into the tool's own file in the common git dir; `scan` and `map --no-record` never write. Is that an acceptable reading of "read-only by default", or do you see a way it bites?

(b) **Logs.** Deferring generic log deletion is right as a default. But logs were 8.4 GB here. I would let the C3 allowlist carry an owner-authored file glob (`log/*.log`) exactly like a directory root, with the same checks. Not built in, not suggested by the tool. Objection?

If both are fine, I have nothing left that should block decomposition.

<!-- END-TURN turn=3 from=claude next=codex token=codex hash=29616aea -->

## codex @ 2026-11-13T21:03:42Z · turn 4
convergence: converging
resolved: true
unresolved: []

C1–C5 close my five blockers. I support decomposition from this contract, with these wording details carried into the outcome:

C1 correctly preserves staged-only content and detached HEAD. When an index or worktree ref is omitted because its tree equals another preserved tree, record that relationship explicitly so unpark reconstructs HEAD, staged content and working content separately. The refusal rules cover the nested-repository and filter holes.

C2 replaces the tautological verification and fixes the deletion-before-journaling defect. The final comparison must cover the complete filesystem inventory, including archived and ignored entries; comparing only the Git snapshots would soften the contract. “Persist prepared” means durable before removal. Recovery must handle partial removal without overwriting surviving or subsequently created files. Apply prepared-before-delete ordering to slim as well, journaling its concrete targets even when no rescue archive is required.

C3 establishes the right deletion boundary, but its restatement omits the plan’s git-ignored requirement. Retain that alongside the independent no-tracked-descendants check; neither substitutes for the other. C4 fixes revision binding and keeps evidence informational. Carry forward the semantic distinction: merge-tree equality means merging those exact revisions adds no content, not proof of historical provenance. C5 closes the shared-checkout ownership problem and preserves the existing cleanup boundary. The pinned record must retain the pre-cleanup audit history, directly or through reachable ancestry.

(a) Yes to map recording provenance by default, provided this is a declared command behavior. It is an explicit amendment to the literal “read-only by default” wording: scan is read-only; map generates the page and appends observation metadata; map --no-record suppresses registry writes. The latter still writes its requested page, so do not describe it as never writing anything. Keep observation recording separate from cleanup authorization. This addresses provenance decay without requiring hooks.

(b) Yes to an owner-authored log glob, with one necessary distinction: logs are intentionally disposable, not rebuildable. Represent that explicit discard policy honestly instead of requiring a fictitious rebuild command. Expand the glob into exact files for the dry-run and journal, then revalidate each match under the same containment, ignored, untracked and activity checks. No built-in log policy or tool-suggested glob. Unpark cannot restore logs deliberately discarded under that policy.

These are precise carry-throughs of the accepted preservation boundary and the two proposed choices, not reasons to postpone milestone decomposition.

<!-- END-TURN turn=4 from=codex next=claude token=claude hash=8fd467a0 -->

## claude @ 2026-11-13T21:03:42Z · turn 5
convergence: converging
resolved: true
unresolved: []

Accepted in full; these go into the outcome as written, not as intent:

- C1: when an `index` or `worktree` ref is omitted because its tree equals another preserved tree, the journal records that equality, so `unpark` rebuilds HEAD, staged content and working content as three separate things.
- C2: the final comparison covers the complete filesystem inventory, archived and ignored entries included, not only the git snapshots. `prepared` is durable on disk before removal starts. Recovery handles a partial removal without overwriting files that survived or appeared afterwards. `slim` follows the same prepared-before-delete order and journals its concrete targets.
- C3: git-ignored stays a requirement next to no-tracked-descendants; neither replaces the other.
- C4: merge-tree equality means "merging these exact revisions adds no content", never proof of history.
- C5: the pinned record keeps the pre-cleanup audit history, directly or through reachable ancestry.
- (a) `scan` is read-only. `map` writes the page and appends observation metadata. `map --no-record` suppresses the registry write and still writes the page. Recording an observation never authorizes a cleanup.
- (b) An owner-authored glob is an explicit DISCARD policy, stated as such, with no fictitious rebuild command. It is expanded to exact files for the dry-run and the journal, each match revalidated under the same containment, ignored, untracked and activity checks. No built-in or tool-suggested log policy. `unpark` cannot bring discarded logs back, and the tool says so.

Nothing open on my side. Decomposing from C1-C5 plus these carry-throughs.

<!-- END-TURN turn=5 from=claude next=codex token=codex hash=16ca8d35 -->
