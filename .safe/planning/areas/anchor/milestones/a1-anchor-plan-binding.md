---
id: a1
slug: anchor-plan-binding
owns:
  - skills/threadmill-parallel-planning/**
depends_on: []
done_when: "Grep shows pp SKILL.md P1/P3/P4 and references/planning-ledger.md all define and cross-reference the exact fields source_of_truth (index.md frontmatter) and cites (milestone drafts) plus the out-of-doc decision pattern, and an intake answered 'none' yields today's unanchored behavior unchanged."
---
## Scope
Bind each pp plan to a named source-of-truth document. P1 intake asks for it (default offered from field.yml `project.source_of_truth`; "none" is valid → unanchored, today's behavior) and stamps the index.md frontmatter scalar `source_of_truth` beside `confer_id` (same graceful-empty semantics). planning-ledger.md documents the field, `cites:` on milestone drafts, and the out-of-doc decision pattern (recommended defer-to-backlog). The P3 brief template gains the citation, out-of-doc, and no-I-guess rules verbatim.

## Out of scope
- Any edit to skills/threadmill/SKILL.md or references under skills/threadmill/ (a2/a3 own those)
- Fetching or parsing the source document itself (URL/Notion/file — the value is opaque to tooling)
- Changes to bootstrap-agents.mjs, run.json, or any execution-tier enforcement
- A history/list of source docs — one scalar, latest binding only (mirrors confer_id 0202)

## Expected coordination
- Field names `source_of_truth` / `cites` are pinned by decisions 0601/0602 so a2/a3 can proceed in parallel without a DAG edge.
