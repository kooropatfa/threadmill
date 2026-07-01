---
id: m-ux-chatlayout
slug: chat-fits-one-screen
depends_on: []
owns:
  - "skills/traktor/bin/panel/styles.css"
done_when: "With ~90 sidebar targets, the Chat header AND the Send button are both visible with no page scroll; the runs sidebar and the conversation stream each scroll internally; no horizontal scroll; prefers-reduced-motion unaffected."
---

## Scope
Bound the Chat tab's height so the sidebar and conversation scroll INTERNALLY and the composer/Send row is always visible. Root cause: `.chat{display:grid;height:100%}` (styles.css:122) sits in a `.scene` parent (~styles.css:252) that has no height constraint, so the grid grows past the viewport instead of scrolling within. The `overflow-y:auto;min-height:0` chain on `.chat-side-list` (:125) and `.chat-stream` (:130) is already correct — it just never gets a bounded parent. Give `.scene`/`.chat` a real bounded height (e.g. the scene caps to the viewport minus header+tabs, or becomes a flex column that constrains its children), honoring the existing min-height:0 chain so the composer stays pinned.

## Out of scope
- The sidebar content / project grouping / relabeling (m-ux-chatside owns chat.js).
- The chat send transport or any `.js` file.
- The Dashboard tab layout or any non-chat scene.

## Expected coordination
Owns styles.css alone in Track A's Wave 1 (disjoint from chat.js/dashboard.js/traktor-panel.mjs). m-reb-ui already renamed `--traktor`→`--brand`; reuse the existing tokens, don't re-introduce the old var.
