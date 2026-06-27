---
id: m-flk-3
slug: skeleton-rows-and-smooth-transitions
owns:
  - skills/traktor/bin/panel/styles.css
depends_on: ["m-flk-1"]
done_when: "On first expand a fixed-height skeleton appears and is replaced by the table with no vertical layout shift, and status/content changes between beats transition smoothly (opacity/color), all disappearing under prefers-reduced-motion:reduce."
---

## Scope
Add fixed-height skeleton placeholder rows on first expand (count = the run header's agent count from /api/runs when known, else 3) so the table height is pre-allocated (no reflow when real rows land); and add tasteful CSS transitions so patched values fade rather than pop: opacity/color on .c-id/.c-task/.c-meta/.c-clocks, the status dot color, and badges — reusing the existing --ease var and the .ctx-fill transition idiom. Honor prefers-reduced-motion via the existing global kill-switch (add nothing that bypasses it). Skeleton markup is emitted by dashboard.js (m-flk-1); the CSS classes are owned here.

## Out of scope
- the render dispatch / structureSig logic (m-flk-1)
- refetch TTL (m-flk-2)
- server-side cache (m-flk-4)
- renaming the --traktor brand var or any brand strings (Wave 3)
- animations beyond opacity/color/height (no transforms)

## Expected coordination
Disjoint selectors from Wave-3 brand token (--traktor :root) and from m-b1 .chat-* block. Class names coordinated with m-flk-1 (which emits the skeleton DOM).
