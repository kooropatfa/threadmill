---
id: m-flk-2
slug: per-run-detail-ttl-stay-loaded
owns:
  - skills/traktor/bin/panel/dashboard.js
depends_on: ["m-flk-1"]
done_when: "With a run expanded, a loaded agent table is NOT re-fetched on every 1.5s beat (Network shows at most one /api/ledger/run per run per 6s window) and rows never blank or flicker between beats."
---

## Scope
Stop re-fetching every loaded+expanded run on every SSE beat (refresh()). Add RUN_DETAIL_TTL_MS=6000 (mirroring the SERIES_TTL idiom): a beat only force-refetches a run whose cache entry is older than the TTL; fresher entries are left as-is so loaded agents STAY loaded. Keep the existing last-good-rows-visible behavior in fetchRunDetail (ent.detail preserved during refetch). The TTL constant lives in dashboard.js where refresh()/fetchRunDetail live (NOT app.js).

## Out of scope
- the structureSig change (m-flk-1)
- CSS transitions (m-flk-3)
- server-side detail cache (m-flk-4)
- changing SSE poll/heartbeat cadence in traktor-panel.mjs
- collapsed-run behavior (still never fetched)

## Expected coordination
SEQUENCED strictly after m-flk-1 (same file dashboard.js). Depends on m-flk-1 having removed loading from the signature.
