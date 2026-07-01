---
id: m-ux-chatside
slug: chat-group-by-project-and-relabel
depends_on: []
owns:
  - "skills/traktor/bin/panel/chat.js"
done_when: "The chat sidebar shows collapsible PROJECT groups (dead-run groups collapsed by default) so ~9 flat hooper-api blocks become one expandable group; the orchestrator node reads 'Threadmill', worker entries read 'Peasant'; no visible 'Traktor' string remains in chat.js user-facing copy; selecting any target still loads its conversation."
---

## Scope
Group the chat sidebar by PROJECT — collapsible groups (e.g. hooper-api → its N runs), dead-run groups collapsed by default — so the flat ~9 hooper-api blocks collapse into one expandable group; reuse the /api/runs project field for grouping, keep the per-run target tree on expand. Relabel user-visible strings: `traktorTarget:"Traktor"`→"Threadmill" (chat.js:64); "start a Traktor run"→"…Threadmill run" (:59); "its Traktor"→"its Threadmill" (:61); worker entries read "Peasant". Internal ids (kind:"traktor"/"peasant"), CSS class names, and the localStorage key stay (non-breaking) — only user-visible text changes.

## Out of scope
- The chat tab height/scroll layout (m-ux-chatlayout owns styles.css).
- The send transport and the thread routes.
- The safe rename (Track B) and dashboard.js.

## Expected coordination
Owns chat.js alone (Wave 1, disjoint). The deep-link target shape (run+id) must match what m-ux-needsyou-ui's "Open chat" sends — thread to confirm selectTarget's expected args.
