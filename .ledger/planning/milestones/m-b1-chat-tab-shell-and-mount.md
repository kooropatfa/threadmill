---
id: m-b1
slug: chat-tab-shell-and-mount
owns:
  - skills/traktor/bin/panel/chat.js
  - skills/traktor/bin/panel/index.html
  - skills/traktor/bin/panel/app.js
depends_on: []
done_when: "Opening the panel shows a new \"Chat\" tab that switches to a two-pane layout (sidebar + conversation area) with proper empty states and no console errors."
---

## Scope
Add a new dedicated "Chat" tab + a chat.js feature module that mounts into it (panel.mount('chat', render)). Two-pane shell: left sidebar (runs to agents tree, placeholder until m-b3) + right conversation area, with proper empty states. Wire ONE tab button + ONE scene in index.html, ONE module-map entry + ONE FEATURE_MODULES entry in app.js. No data wiring yet.

## Out of scope
- live SSE thread-update subscription (m-b4)
- reading/listing real thread data (m-b2/m-b3)
- modifying dashboard/config/confer/comments modules
- the remote resolver (m-b5 notes the seam)
- sending messages (reuses /api/messages/send, m-b3)

## Expected coordination
Owns chat.js fully + chat-specific additive lines in index.html (one button, one scene) and app.js (module map + FEATURE_MODULES). index.html chat-tab insert sequenced with the Wave-3 brand-copy rewrite (disjoint lines).
