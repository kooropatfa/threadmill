---
id: m2
slug: pp-anchoring
owns:
  - skills/threadmill-parallel-planning/**
depends_on: []
done_when: "pp SKILL.md P1/P3/P4 and references/planning-ledger.md define and cross-reference source_of_truth (index.md frontmatter) and cites: on milestone drafts plus the out-of-doc defer-to-backlog pattern, and an intake answered 'none' leaves today's unanchored behavior unchanged"
cites:
  - "decision:0601-anchor-binding-location"
  - "decision:0602-anchor-cites-shape"
  - "decision:0603-anchor-out-of-doc-default"
  - "decision:0605-anchor-no-guess-enforcement"
  - "decision:0502-gate-complexity-tiering"
---
## Scope
Anchor pp plans to a source of truth: P1 intake asks for the doc (default offered from field.yml `project.source_of_truth`; "none" valid → unanchored, today's behavior) and stamps the index.md frontmatter scalar `source_of_truth` beside `confer_id` (same graceful-empty semantics); planning-ledger.md documents the field, `cites:` on milestone drafts and the out-of-doc defer-to-backlog decision pattern; the P3 brief template carries the citation, out-of-doc and `UNVERIFIED:` no-guess rules by reference to the For-planners contract (one-line summaries, not restatements) and points planners at the `approval:` key (decision 0502).

## Out of scope
- Any edit under skills/threadmill/ (m1/m3/m4 own those files)
- Fetching or parsing the source document itself — the value is opaque to tooling (URL / file path / Notion link)
- Execution-tier enforcement (bootstrap, run.json, Peasant gate)
- A history/list of source docs — one scalar, latest binding only (confer_id precedent)

## Expected coordination
- If m1 renames a frozen field name, m2 follows (no DAG edge — names are pinned by decisions 0601/0602)
