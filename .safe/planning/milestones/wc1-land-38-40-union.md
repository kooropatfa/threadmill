---
id: wc1
slug: land-38-40-union
area: workflow-contract
depends_on: []
owns:
  - skills/threadmill/SKILL.md
  - skills/threadmill/references/launch-modes.md
done_when: `skills/threadmill/SKILL.md`'s Regime-3 bullet is a single line carrying both mandates verbatim — the `commit_granularity` commit clause and the per-member-port sentence — `launch-modes.md` carries both new sections, no `-B safe` or bare `worktree add <path> safe` literal survives anywhere in `SKILL.md`, `git merge-base --is-ancestor gh/feat/commit-granularity-knob HEAD` and `git merge-base --is-ancestor gh/feat/port-is-a-shared-resource HEAD` both exit 0 (verified: both exit 1 on the unmerged baseline, where `merge-tree --write-tree` already exits 0 and so could never have failed), and `safe-selftest.mjs` stays green.
cites:
  - "§4.2 — exactly one merge conflict exists, and it is a trivial union (#38 ∩ #40, SKILL.md, the Regime-3 bullet)"
  - "§3.7 — #38 `commit_granularity`: briefs say commit atomically without saying how often"
  - "§3.8 — #40 a local port is a shared resource; the exit 1 / exit 2 split is the real contribution"
  - "§6 — recommended landing order, item 5: #38 + #40 together, the union resolved in one commit"
  - "§7.6 — the SAFE_BRANCH doc drift: SKILL prose still hardcodes `git worktree add -B safe`"
  - "§3.2 — #41 fixes all four hardcoded coordination-branch sites in code and explicitly declines the docs"
  - "decision:1901"
---
## Scope
Own the top-level contract prose. First, land #38 and #40 together as one merge whose single conflicted hunk — the Regime-3 bullet — is resolved as the union of both edits, preserving #40's `exit 1` / `exit 2` split and #38's per-file default as written. Then close §7.6 in the same file: the three hardcoded `safe` branch targets #41 deliberately left in the prose while fixing all four code sites.

- The landing probe is `git merge-base --is-ancestor`, not `git merge-tree --write-tree`: measured on the unmerged baseline, both `merge-tree` probes exit **0** (the branches merge cleanly — that is §4.2's point), so the clause as originally written could not fail. `is-ancestor` exits 1 until the branch is actually in `HEAD`.
- **The post-collection check on `skills/threadmill/SKILL.md` is the ORCHESTRATOR's, not this peasant's.** Nothing else in this plan asserts that file's post-collection state, so it still has to be checked — but it cannot be checked *here*: #37's two `--cli <claude|codex|agy>` lines exist only on `ca1`'s branch, which is the same wave with no edge to this one. Measured on a `wc1` tree (baseline + #38 + #40): **0 matches**; on `gh/codex/confer-claude-cli`: 2. So the clause was removed from this milestone's `done_when` by the `/code-review` finisher, and the orchestrator instead verifies, once both `wc1` and `ca1` are collected onto the run branch, that `skills/threadmill/SKILL.md` carries BOTH of #37's `--cli <claude|codex|agy>` lines AND the #38/#40 union bullet. The `wc1` peasant asserts only what a `wc1` tree can show.
- The union line is already derived and byte-checked — `areas/workflow-contract/artifacts/38-40-union-sentence.md` §2. Paste it; do not re-derive it. It records the two typography normalisations (ASCII `-` → em dash, `->` → `→`) that are the only edits to either author's words.
- Land the union as **two merges producing one resolved commit**, not a retyped edit, so both PRs close as *merged* rather than *superseded* (§6). Then the §7.6 wording as its own commit.
- §7.6's targets are verified at `SKILL.md:248`, and there are **three**, not two: the abstract form `git worktree add -B safe <wtpath> <base>`, the worked example `(e.g. git worktree add -B safe ../<project>-worktrees/_safe main)` and the reuse form `git worktree add <wtpath> safe`. Two carry `-B safe`; the third is the bare reuse form. The `done_when` already demands that none survive. `plan-record-location`'s rl4 hands the replacement wording naming the declared key; absent that thread, use decision 1902's `safe.branch` with `SAFE_BRANCH` as its env tier.

## Out of scope
- Registering `workflow.commit_granularity` in any schema surface, correcting #38's `field-yml-schema.md` section placement, or touching `field.yml.example` — all `wc2`.
- Authoring **any** content in `skills/threadmill-parallel-planning/SKILL.md` or `skills/t-pp/SKILL.md`. #38's intake hunks land verbatim through the merge and those files stay `plan-record-location`'s to author (decision 1901).
- The same §7.6 drift in `references/safe-protocol.md` and `references/field-yml-schema.md:144` — rl4's and `wc2`'s respectively; only `SKILL.md`'s two literals are closed here.
- Fixing `panel-selftest.mjs`'s conflation of "could not run" with "assertion failed", even though §3.8's rule is what this milestone lands as prose — that file is `plan-panel`'s (decision 1904).
- Adding a `SKILL.md` cross-reference to the copy-versus-import rule (`wc3`'s document); decision 1905 accepts that no pointer lands this run.
- Renaming the `safe/<slug>-planning` branch convention (a locked non-goal), and re-litigating either PR's reasoning — §3.7 and §3.8 confirm both gaps are real.

## Expected coordination
- `plan-record-location`: this merge moves `skills/threadmill-parallel-planning/SKILL.md` and `skills/t-pp/SKILL.md` without authoring them, so their prose-resolver milestone should take `depends_on: [wc1]` rather than discover the hunks landed (decision 1901, thread sent). Their rl4 also hands the §7.6 replacement wording so the same key is named in both areas' prose.
- `plan-confer-adapter`: #37 edits three other `SKILL.md` lines (§4.2 verified #37 ∩ #38 and #37 ∩ #40 auto-merge and are semantically independent of the union hunk) — confirm on landing. If their ca4 records BLOCKED, the `--cli claude` sentence in this file needs their unproven qualifier; they publish the verdict, this milestone carries the wording.
- `wc2` depends on this milestone: #38's `field-yml-schema.md` and `field.yml.example` hunks arrive here and are corrected there.
- Wave 0 (orchestrator) rehearses the union first. Depend on the rehearsal; do not redo it.
