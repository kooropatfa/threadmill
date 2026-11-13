---
confer_id: 2026-11-13-2200-worktree-map-approach
plan: worktree-map
subject: [.safe/planning-worktree-map/index.md]
participants: [claude, codex]
models: { claude=claude-fable-5-2, codex=gpt-6.1-sol }
reasoning: high
mode: auto
status: consensus
turns: 5
created: 2026-11-13T20:57:39Z
closed: 2026-11-13T21:03:42Z
linked_artifact: .safe/planning-worktree-map/index.md
---

## Decision / consensus

The foundation in `index.md` stands - work is not a directory, the scanner only collects evidence,
verdicts are derived, one JSON inventory is the contract - but the preservation and deletion
mechanics as first proposed could lose work in five ways. They are replaced by five contracts,
C1-C5, which are binding for the plan. Both sides agreed that parking a directory whose branch
exists only on this disk is allowed (requiring a remote backup first would defeat the purpose of
freeing space), that the registry lives in the common git dir, that hooks are optional, and that
scope is cut before the preservation contract is weakened.

**C1 - what `park` preserves.** Three pinned things, each reachable from a ref under
`refs/wt-rescue/<worktree-id>/<utc>/`: `head` (the full original HEAD OID, always, including clean
and detached worktrees - a JSON entry does not protect objects from gc), `index` (a commit of the
original index tree, when it differs from HEAD), `worktree` (a commit of tracked plus untracked
working files, when they differ from the index). When `index` or `worktree` is omitted because its
tree equals another preserved tree, the journal records that equality, so `unpark` rebuilds HEAD,
staged content and working content as three separate things. `unpark` restores from the pinned
OIDs, never from wherever the branch points later. v1 REFUSES, with the reason shown: an unmerged
index, an operation in progress, a locked worktree, any nested repository, submodule or registered
worktree inside the directory, any path under a clean filter or LFS.

**C2 - verification, order, recovery.** Verification is independent of the capture: walk the real
filesystem, and every entry is accounted for as captured (its bytes hash to the blob in the
snapshot tree), archived (re-hashes to its manifest line) or disposable under C3. The final
comparison covers that complete inventory, archived and ignored entries included, not only the git
snapshots. Anything unreadable or of an unsupported file type refuses the whole park. Immediately
before removal a second fresh capture must equal the first, and HEAD, index, activity and path
identity are re-read; a plan copied from the page is a request, not evidence. Order: write and
verify refs and archives -> persist a `prepared` journal record naming them, durable on disk ->
remove -> record `completed`. A failure in preparation or journaling leaves the directory. A
`prepared` record without `completed` is listed by the tool and can be finished or rolled back, and
recovery from a partial removal never overwrites files that survived or appeared afterwards.
`slim` follows the same prepared-before-delete order and journals its concrete targets. The tool
says plainly that it cannot stop an editor from writing; the owner stops writers.

**C3 - what `slim` may delete.** No built-in pattern is policy; ignored does not mean disposable.
Per repo, an explicit allowlist of roots, each with its rebuild command (`node_modules` ->
`npm ci`; `infra/**/.terraform/providers` -> `terraform init`). Before deleting a root: it is
git-ignored AND has no tracked descendants (neither check replaces the other), its real path is
contained through every ancestor, it holds no nested repository or worktree, and activity is
rechecked. A name alone authorizes nothing. An owner-authored file glob (for example `log/*.log`)
is allowed as an explicit DISCARD policy, labelled as such with no fictitious rebuild command; it is
expanded to exact files for the dry-run and the journal, and each match is revalidated under the
same checks. There is no built-in or tool-suggested log policy, and `unpark` cannot bring discarded
logs back.

**C4 - evidence.** Every "content absorbed" fact records the chosen base ref and both full OIDs.
`merge-tree` equality means "merging these exact revisions adds no content"; it is never proof of
history. PR evidence counts only when the PR's merged head is the current HEAD. Remote-tracking refs
are "last observed on <remote> at <fetch time>", not durability. Branch deletion is out of v1;
"already merged" is an explanation on the row and the action is the same `park`.

**C5 - end of run (owner requirement R1).** Two separate things. Run-owned records are removed
through the writer inside the existing cleanup boundary of `safe-protocol.md` (backlog, defaults
and lock tombstones survive). The run's own worktrees are parked through this tool. The
coordination checkout is shared across runs: it is parked only when no other run uses it, from
another checkout, after pinning the record, and the pinned record keeps the pre-cleanup audit
history directly or through reachable ancestry. Sparse record worktrees are deferred.

**Also settled.** `scan` is strictly read-only. `map` writes the page and appends observation
metadata to the registry; `map --no-record` suppresses the registry write and still writes the
page. Recording an observation never authorizes a cleanup. This amends the literal "read-only by
default" wording in `index.md`. Provenance in the registry is "first observed", with source and
confidence, and can be corrected later; observation time is not birth time. Threadmill's own
worktree creation writes the rich record. The registry disclaims survival across a re-clone, and so
do custom rescue refs. Durability is shown as locations ("this disk, repo" / "this disk, archive" /
"GitHub, last seen ..."), not as a ranking: an archive on the same disk is still disk-only.

## Key tradeoffs considered

- Remote backup before parking -> rejected: it blocks the main purpose on a disk at 99%, and
  removing a checkout does not lower the durability of commits that were disk-only already.
- `read-tree HEAD; add -A` as the snapshot -> rejected: it loses staged-only content (stage A, edit
  to B, park: the snapshot holds B, HEAD holds neither). The index is preserved as its own commit.
- Verifying by a second `write-tree` of the same temporary index -> rejected as tautological: it
  cannot see a file changed after `add`, a new ignored file, or a failed enumeration. Replaced by an
  independent filesystem walk plus a second fresh capture.
- Remove, then journal (what the spike's `slim-apply.mjs` does) -> rejected: ENOSPC or a crash
  leaves an unrecorded deletion, on exactly the full disk the tool exists for.
- The spike's rebuildable regex as machine-wide policy -> rejected: `*.log`, `dist`, `.bundle` and
  caches can hold something the owner cares about; `check-ignore` on a directory does not prove it
  has no force-added tracked files; a symlink in an ancestor defeats a check on the final path.
  The approved one-off list proved the savings, not a policy.
- "Merged" from any base or any old PR -> rejected: a branch reused after its PR merged would read
  as merged. Evidence is bound to exact revisions and stays explanatory.
- Parking the coordination checkout when one run merges -> rejected as a default: the checkout is
  reused across runs and another writer may depend on it.
- Registry recording as opt-in only -> rejected: provenance decays with transcript retention
  (the spike lost half of it), and an opt-in the owner forgets equals no record. Accepted as a
  declared behaviour of `map`, with `scan` untouched.
- General git hooks for a birth certificate -> deferred: first-observed recording plus
  Threadmill's own creation path cover the need without installing hooks in every repo.

## Unresolved / deferred

- Deferred out of v1 by agreement: general hooks, branch deletion, sparse record worktrees,
  support for submodules, nested repositories, LFS and clean-filter paths (v1 refuses them).
- Not discussed and left to the planners: where the per-repo allowlist lives (a `field.yml` key
  versus a machine-level file for repos without one), and the exact shape of what the page copies
  out for the actions to consume.

## Provenance

Five turns, claude and codex alternating; codex ran read-only. The full transcript is kept beside
the plan at `.safe/planning-worktree-map/artifacts/confer-2026-11-13-transcript.md`, because the
beat-tier copy dies with the machine.
