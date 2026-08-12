---
id: 1203-ledger-purge-ledger-bak-stays
area: ledger-purge
raised_by: plan-ledger-purge
created: 2026-07-10T23:55:00Z
status: confirmed
recommended: stays
chosen: stays
confirmed_by: confer-consensus
confirmed_at: 2026-07-10T20:52:21Z
affects_milestones: [rd2a, rd2b]
options:
  - key: stays
    label: .ledger.bak/ directories stay — user backup, not live usage
    tradeoff: harmless residue; excluded from "live .ledger" sweeps by name; recommended
  - key: delete
    label: remove .ledger.bak/ during the machine sweep
    tradeoff: cleanest disk; destroys the user's explicit backups — unacceptable
  - key: migrate-into-safe
    label: fold .ledger.bak contents into .safe archives
    tradeoff: one canonical place, but mutates backups and risks collisions with live records
---
## Decision
What happens to `.ledger.bak/` directories during the purge and the machine-wide sweep?

## Why this matters now
rd2b's "zero live .ledger/" criterion needs `.ledger.bak/` explicitly out of the match set; rd2a's allowlist may retain the `.bak` naming convention in migration code.

## Resolution (confer consensus, 2026-07-10-2202)
`.ledger.bak/` stays wherever it exists — it is a user backup, not live usage. The sweep additionally USES this convention: repos holding both `.safe/` and a historical `.ledger/` archive the latter to `.ledger.bak/`. Cites spec §5.3.
