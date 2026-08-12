---
id: m-flk-4
slug: server-detail-cache-cheap-refetch
owns:
  - skills/traktor/bin/traktor-panel.mjs
depends_on: []
done_when: "Two /api/ledger/run requests for the same key within the TTL spawn only one ledger-table process and return byte-identical bodies, while the response shape is byte-compatible with the pre-cache version."
---

## Scope
Add a short-TTL (2-3s) in-memory server cache on the GET /api/ledger/run?key= handler, mirroring the existing _runsCache idiom, so a forced client refetch after its TTL is cheap and never spawns a redundant ledger-table process within the window. Cache keyed by run key; invalidated by expiry. Pure read-path optimization — response shape byte-unchanged. Edit ONLY the /api/ledger/run handler hunk (disjoint from m-b2/m-b4 route additions and the Wave-3 brand strings).

## Out of scope
- any client-side change (m-flk-1/2/3)
- caching /api/runs or the discover memo (already cached)
- changing the /api/ledger/run response schema
- the Wave-2 chat/thread routes in this file
- the Wave-3 bin rename

## Expected coordination
Touches traktor-panel.mjs ONLY at the /api/ledger/run handler — disjoint hunk from m-b2 (new route block), m-b4 (apiStream threads-watch), m-reb (brand strings + git mv, which runs LAST).
