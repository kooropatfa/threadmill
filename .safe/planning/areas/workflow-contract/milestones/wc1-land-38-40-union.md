---
id: wc1
slug: land-38-40-union
area: workflow-contract
depends_on: []
owns:
  - skills/threadmill/SKILL.md
  - skills/threadmill/references/launch-modes.md
done_when: "`skills/threadmill/SKILL.md`'s Regime-3 bullet is a single line carrying both mandates verbatim — the `commit_granularity` commit clause and the per-member-port sentence — `launch-modes.md` carries both new sections, and `git merge-tree --write-tree HEAD gh/feat/commit-granularity-knob` and `… HEAD gh/feat/port-is-a-shared-resource` each report no conflict while `safe-selftest.mjs` stays green."
cites:
  - "§4.2 — exactly one merge conflict exists, and it is a trivial union (#38 ∩ #40, SKILL.md, the Regime-3 bullet)"
  - "§3.7 — #38 `commit_granularity`: briefs say commit atomically without saying how often"
  - "§3.8 — #40 a local port is a shared resource; the exit 1 / exit 2 split is the real contribution"
  - "§6 — recommended landing order, item 5: #38 + #40 together, the union resolved in one commit"
  - "decision:1901"
---
## Scope
Land #38 and #40 together as one merge whose single conflicted hunk — the Regime-3 bullet in `skills/threadmill/SKILL.md` — is resolved as the union of both edits, and preserve #40's `exit 1` / `exit 2` distinction and #38's per-file default exactly as their authors wrote them. `launch-modes.md` auto-merges; take it. Author nothing else: the remaining four files of #38 arrive verbatim and belong to `wc2` and to `plan-record-location`.

- The union line is already derived, byte-checked and recorded — `areas/workflow-contract/artifacts/38-40-union-sentence.md` §2. Paste it; do not re-derive it. The artifact also records the two typography normalisations (ASCII `-` → em dash, `->` → `→`) that are the only edits to either author's words.
- Land it as **two merges producing one resolved commit**, not as a retyped edit, so both PRs close as *merged* rather than *superseded* (§6's "rather than one of them rebasing onto the other's conflict").
- Wave 0 rehearses this union before this milestone runs. Read its rehearsal rather than repeating the merge-tree analysis.

## Out of scope
- Registering `workflow.commit_granularity` in any schema surface, correcting #38's `field-yml-schema.md` section placement, or touching `field.yml.example` — all `wc2`.
- Authoring **any** content in `skills/threadmill-parallel-planning/SKILL.md` or `skills/t-pp/SKILL.md`. #38's intake hunks land verbatim through the merge and those files stay `plan-record-location`'s to author (decision 1901).
- Fixing `panel-selftest.mjs`'s conflation of "could not run" with "assertion failed", even though §3.8's rule is the one this milestone lands as prose — that file is `plan-panel`'s (decision 1904).
- Adding a `SKILL.md` cross-reference to the copy-versus-import rule (`wc3`'s document); decision 1905 accepts that no pointer lands this run.
- Re-litigating either PR's reasoning. §3.7 and §3.8 confirm both gaps are real; the "this repo carries no test suite" sentence in each PR *body* is false (§4.4) but is not prose either branch adds to the repo.

## Expected coordination
- `plan-record-location`: this merge moves `skills/threadmill-parallel-planning/SKILL.md` and `skills/t-pp/SKILL.md` without authoring them; their prose-resolver milestone should take `depends_on: [wc1]` rather than discover the hunks already landed. Thread sent; decision 1901 records the recommendation.
- `wc2` depends on this milestone: #38's `field-yml-schema.md` and `field.yml.example` hunks arrive here and are corrected there.
- Wave 0 (orchestrator) rehearses the union first. Depend on the rehearsal; do not redo it.
