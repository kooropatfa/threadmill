---
id: m-b3
slug: conversation-view-bubbles-and-send
owns:
  - skills/traktor/bin/panel/chat.js
depends_on: ["m-b1", "m-b2"]
done_when: "Selecting an agent in the sidebar shows its thread history as accented bubbles newest-at-bottom, and typing+sending posts via /api/messages/send and appends the user bubble."
---

## Scope
Flesh out chat.js: sidebar lists runs grouped by run, expanding to agents + synthetic "traktor"/"broadcast" targets, from /api/runs + /api/threads. Clicking a target opens its conversation, fetching /api/thread and rendering messages as bubbles in the confer.js per-speaker-accent idiom (user vs agent vs traktor), newest at bottom, auto-scrolled. A composer posts to the EXISTING POST /api/messages/send {to, topic, message, repo} (topic = the selected thread's topic, default "chat") and optimistically appends the sent bubble.

## Out of scope
- live append of incoming agent replies (m-b4)
- defining a new send route (reuses /api/messages/send)
- modifying confer.js (read-only reference for the bubble idiom)
- the remote resolver (m-b5)
- server-side route changes (m-b2/m-b4)

## Expected coordination
Pure client module (chat.js). Re-implements the confer bubble idiom scoped under .chat (no edit to confer.js). Reuses /api/messages/send + /api/runs.
