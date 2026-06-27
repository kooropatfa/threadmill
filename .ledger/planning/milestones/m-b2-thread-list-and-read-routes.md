---
id: m-b2
slug: thread-list-and-read-routes
owns:
  - skills/traktor/bin/traktor-panel.mjs
depends_on: ["m-flk-4"]
done_when: "curl /api/threads?run=<key> returns a JSON array of that run threads and /api/thread?run=<key>&id=<id> returns the parsed message list, with traversal-bearing ids rejected as 400."
---

## Scope
Add a new CONTIGUOUS route block to traktor-panel.mjs: GET /api/threads?run=<key> lists that run's .ledger/threads/*.md as {thread_id, addressed_to, opened_by, status, updated, last_from, preview}; GET /api/thread?run=<key>&id=<thread_id> reads one and returns parsed messages [{from, ts, message}] from its "## <author> @ <ts>" sections + frontmatter. Resolve the run via discoverRuns() by key. Apply the existing path-traversal guard (/[\\/]|\.\./) on run/id before any fs access. (This milestone OWNS its route hunk — no longer owns:[].)

## Out of scope
- live SSE thread-update events (m-b4)
- any UI rendering (m-b3)
- modifying sendThread/directWriteThread or /api/messages/send
- cross-run aggregation (m-b5)
- writing/mutating thread files

## Expected coordination
ADDS a new contiguous route block + two dispatcher lines — disjoint hunk from m-flk-4 (/api/ledger/run handler) and m-b4 (apiStream). Reuses discoverRuns() + the guard regex UNCHANGED.
