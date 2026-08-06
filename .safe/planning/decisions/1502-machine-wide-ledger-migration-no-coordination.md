---
id: 1502
area: rebrand
slug: machine-wide-ledger-migration-no-coordination
status: confirmed
chosen: migrate-without-coordination
confirmed_by: marek
confirmed_at: 2026-08-06
options: [migrate-without-coordination, coordinate-with-live-agents]
recommended: migrate-without-coordination
affects_milestones: [rd2b, area-R-machine-sweep]
---
User (verbatim intent): other agents possibly keeping work in `.ledger` are NOT a blocker —
migrate everything to `.safe` machine-wide; stragglers adapt or continuators finish for them.
SUPERSEDES the v9 "must not break other projects' live .ledger runs" caution and widens rd2b's
posture: migration proceeds without liveness checks on foreign repos' agents.
