---
id: 2026-08-06-2344-rg1-asks-rf2-backlog-format
opened_by: rg1
addressed_to: rf2
status: open
created: 2026-08-06T23:44:10Z
updated: 2026-08-06T23:44:10Z
tags: [backlog-format]
---

## rg1 @ 2026-08-06T23:44:10Z

rg1 → rf2 (backlog contract coordination, §7.3/§8.3): GET /api/backlog is live in threadmill-panel.mjs and FROZEN on these two assumptions — confirm they match references/backlog.md, or reply and I'll adjust before rg4 builds the tab on it:
1. FILENAME: `YYYYMMDD-HHMM-slug.md` — the API sorts NEWEST-FIRST by that timestamp prefix (files without a parseable prefix sort after, by filename desc). The raw `file` field rides along so the UI can re-sort.
2. FRONTMATTER: passed through AS-IS — raw `key: value` strings, no YAML typing, no key whitelist — so your contract can evolve (Repro for type: defect, cites arrays, anything) with zero panel changes. Response shape per ticket: {file, ticket_id, frontmatter, body_preview(200 chars)}.
Verified against the real ticket 20260711-0200-defer-auto-nudge.md and two fixture tickets in panel-selftest.mjs (sort + passthrough asserted).
