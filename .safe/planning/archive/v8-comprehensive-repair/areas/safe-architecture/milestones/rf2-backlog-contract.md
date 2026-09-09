---
id: rf2
slug: backlog-contract
owns:
  - skills/threadmill/references/backlog.md
depends_on: []
done_when: "references/backlog.md fully specifies naming, frontmatter, lifecycle, and the write/read contract such that the seeded example ticket (.safe/backlog/20260711-0200-defer-auto-nudge.md) and remediation.md's updated template pointer both conform, verifiable by reading the files side by side."
out_of_scope:
  - Rendering the backlog list in the dashboard (Area G, §8.3)
  - Migrating old-format tickets on historical run branches (never rewritten, per consensus)
  - Adding backlog CLI modes to safe-write.mjs (tickets are plain --stage writes; no new tooling)
  - Writing further backlog tickets (the one seeded example is the format fixture)
expected_coordination: "G renders this format (§8.3) — format details in the thread already sent (timestamp-prefix sort, frontmatter keys). D: file is NEW and born safe-named (decision 1301) — excluded from rename scope; the small remediation.md template-pointer edit must land before D2's final sweep (D2 already depends_on all areas). Uses <SAFE>/backlog/ resolver wording, never hardcoded .safe/."
cites:
  - "§7.3"
  - "§8.4"
  - "confer:2026-07-10-2202-comprehensive-repair-approach"
  - "decision:1301"
---
## Scope
Own the backlog contract. Write `skills/threadmill/references/backlog.md` formalizing
`<SAFE>/backlog/`: per-ticket files `YYYYMMDD-HHMM-slug.md` (UTC creation timestamp — no central
allocator, multi-machine safe), frontmatter `id/title/status/type/origin/priority/created/updated/
cites`, `Repro` section mandatory only for `type: defect`, ticket lifecycle (open → in-progress →
done/rejected), and the write/read contract: any agent creates a ticket as one atomic safe write;
deferred run items and defer-to-backlog anchoring decisions land here; the panel sorts by timestamp
prefix. Update `references/remediation.md`'s discovered-ticket template section to defer to the new
reference.
