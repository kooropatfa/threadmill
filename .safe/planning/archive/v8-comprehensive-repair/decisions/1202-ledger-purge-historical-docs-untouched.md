---
id: 1202-ledger-purge-historical-docs-untouched
area: ledger-purge
raised_by: plan-ledger-purge
created: 2026-07-10T23:55:00Z
status: confirmed
recommended: untouched
chosen: untouched
confirmed_by: confer-consensus
confirmed_at: 2026-07-10T20:52:21Z
affects_milestones: [rd1, rd2a, rd2b, rg3-fill-reporting-contract-docs]
options:
  - key: untouched
    label: historical handoffs/specs/archives/prior-run records keep "ledger" verbatim
    tradeoff: greps over docs/ keep matching; the historical record stays honest; recommended
  - key: rewrite-all
    label: sweep every file in the repo
    tradeoff: "no live wording" trivially true, but falsifies dated records and prior-run artifacts
  - key: annotate
    label: keep text, prepend a rename banner to each historical doc
    tradeoff: preserves content but touches dozens of dated files for zero operational value
---
## Decision
Does the §5 purge rewrite historical documents (dated docs under `docs/`, `docs/superpowers/specs/**`, handoffs, archives, the committed prior-run `.ledger/` record contents)?

## Why this matters now
Defines the live/historical boundary that rd1's and rd2a's done_when greps exclude.

## Resolution (confer consensus, 2026-07-10-2202)
The purge touches LIVE docs/runbooks/bins only — historical handoffs and archives are not rewritten. Cites spec §5.1 (live files) and the confer record's Area D paragraph.
