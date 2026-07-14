---
id: m-flk-1
slug: detail-land-is-data-not-structure
owns:
  - skills/traktor/bin/panel/dashboard.js
depends_on: []
done_when: "Expanding a run whose detail is not yet cached shows skeleton rows that morph into the agent table in place, with no whole-section destroy/rebuild and no layout jump (lastStructSig unchanged across the load to table transition)."
---

## Scope
Drop the per-run loading/loaded state from structureSig() so a detail-land is a DATA event (patchData), NOT a structural rebuild. The signature encodes an expanded+loaded run body as a stable shape regardless of the cache loading flag; only true shape changes (run added/removed, section move, collapse toggle, agent-id set change, banner-id set change) flip it. Teach patchData to swap a loaded run's body skeleton placeholder into the real table IN PLACE (find .run-body, build thead+tbody once, replace the skeleton node — no clear/rebuild of the section). Do NOT regress drawer/ack/sparkline survival.

## Out of scope
- CSS transition styling of cells/dots/badges (m-flk-3)
- per-run refetch TTL / stopping the per-beat force-refetch (m-flk-2)
- server-side /api/ledger/run cache (m-flk-4)
- brand-string renames in dashboard.js (Wave 3)

## Expected coordination
Sequenced BEFORE m-flk-2 (same file dashboard.js — one writer at a time). Skeleton DOM classes here must match the CSS class names m-flk-3 defines in styles.css — agree names up front.
