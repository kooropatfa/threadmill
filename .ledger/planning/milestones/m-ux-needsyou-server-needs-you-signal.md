---
id: m-ux-needsyou-server
slug: needs-you-signal
depends_on: []
owns:
  - "skills/traktor/bin/traktor-panel.mjs"
done_when: "/api/runs carries needs_you (bool) + needs_you_reason (short string) per run; a working·stale run whose last beat step says 'awaiting sign-off' → needs_you:true; a finished-unmerged dead run → dead_reason:'finished'; cold dead runs add no content reads (verified headless)."
---

## Scope
Add a cheap per-run `needs_you`+`needs_you_reason` to `/api/runs`, derived from each Peasant's LAST beat line: flag needs_you when the beat carries an `attention` field (e.g. TRAKTOR-STALE) OR its `step` matches a waiting pattern (/await|sign-?off|blocked|waiting|need|your (call|input|review)/i). Refine the dead `dead_reason` set to finished|continued|waiting|abandoned (waiting = needs_you). Reuse `scanAgents` + the existing recent-mtime gate (DEAD_ATTN_MAX_AGE_MS, as in drainDeadAttention) so cold dead runs cost one statSync, and read only the LAST beat line per Peasant — no hot-path cost for live runs beyond that single line.

## Out of scope
- The UI badge / chip / click behavior (m-ux-needsyou-ui owns dashboard.js).
- The resume command (m-ux-resume) and the safe rename (Track B).
- The chat tab.
- The .safe discovery hunk of this same file (m-safe-discovery) — a DIFFERENT function (scanLedgerDirs); sequence so the two never edit the same lines.

## Expected coordination
Shares traktor-panel.mjs with m-safe-discovery (scanLedgerDirs hunk) and m-ctx-baton (apiCompact hunk) — different functions; one-writer-at-a-time. Publishes the needs_you/needs_you_reason/dead_reason shape that m-ux-needsyou-ui consumes.
