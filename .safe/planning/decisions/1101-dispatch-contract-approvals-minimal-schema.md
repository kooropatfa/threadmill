---
id: 1101-dispatch-contract-approvals-minimal-schema
area: dispatch-contract
raised_by: plan-dispatch-contract
created: 2026-07-10T23:59:00Z
status: confirmed
recommended: view-mapping
chosen: view-mapping
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rc3]
artifact: null
options:
  - key: view-mapping
    label: Minimal schema = required READ interface over the existing PR #23 record
    tradeoff: zero breaking change; keeps spec_sha staleness machinery; cites satisfied via spec_path→milestone doc (optionally an additive `cites` field stamped at approval); recommended
  - key: flatten
    label: Replace the record with literally {status, approver, timestamp, cites}
    tradeoff: matches the locked wording verbatim but breaks the live PR #23 contract, loses spec_sha (staleness detection) and multi-tier escalation
  - key: dual-write
    label: Write both shapes side by side
    tradeoff: no reader breaks either way, but two files per approval drift apart — worst long-term
---
## Decision
How does the confer-LOCKED minimal approvals schema `{status, approver, timestamp, cites}` reconcile with the live PR #23 record — `{schema_version, id, slug, spec_path, escalated, approvals: {<tier>: {by, at, via, spec_sha, note}}}` at `<SAFE>/approvals/<id>-<slug>.json` (`references/field-yml-schema.md` → Approvals record) — and with spec §10.3's `.safe/approvals/<id>.json` path spelling?

## Why this matters now
rc3 documents the approvals schema IN the dispatch contract (launch-modes.md wave gate). The confer locked the four minimal fields but did not say "replace the richer record"; `cites` exists in no current record field, and the path spellings differ (`<id>.json` vs `<id>-<slug>.json`).

## Recommendation & assumption (planning proceeds under this)
`view-mapping`: the dispatch contract documents the four fields as the gate's required fetch-first READ floor — `status` = derived ready/stale/unmet (never stored), `approver` = `approvals.<tier>.by`, `timestamp` = `approvals.<tier>.at`, `cites` = provenance via `spec_path` + `spec_sha` → the milestone doc's `cites:` frontmatter (an additive optional `cites` field MAY be stamped by the approval one-liner). Canonical path stays `<id>-<slug>.json`; spec §10.3's `<id>.json` is read as shorthand. rc3 is scoped assuming this; field-yml-schema.md stays untouched by area C (F owns any record-example edit).
