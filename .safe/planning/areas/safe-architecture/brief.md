# Brief — plan-safe-architecture (Area F)

CHARTER: safe architecture audit vs ORIGINAL design intent + safe.push DESIGN + backlog contract.
Spec cites: §7 (all). Decisions: 13xx range.
PRIMARY OWNS: references/field-yml-schema.md (safe.* section), a written assessment doc
(docs/rfcs/ or .safe/planning/areas/safe-architecture/artifacts/), the backlog contract reference
(new references/backlog.md or a section in the renamed safe-protocol.md — coordinate name with D).
EXPLORE FIRST: how the safe was conceived — README.md, references/ledger-protocol.md (pre-rename),
early docs/rfcs, git log --reverse on .agents-hub/.ledger era; assess current impl against intent
(commit/merge logic, branch model, single-writer, beat tiers).
LOCKED consensus: safe.push = own knob (never workflow.push); fetch→re-run JSON CAS transform
against remote HEAD / rebase plain content; plain push no force; fail-SOFT network, hard local.
Backlog: per-ticket files YYYYMMDD-HHMM-slug.md; frontmatter id/title/status/type/origin/
priority/created/updated/cites; Repro mandatory only for defects; panel sorts by timestamp.
DELIVER: assessment artifact + milestones rf1..rfN (design docs + field-yml schema; safe.push
IMPLEMENTATION belongs to B — hand them the design via thread, mark depends_on). Write the FIRST
backlog ticket as the format example: §8.4 auto-nudge deferral.
