---
id: m2
slug: panel-shell-runtime
owns:
  - skills/traktor/bin/panel/index.html
  - skills/traktor/bin/panel/styles.css
  - skills/traktor/bin/panel/app.js
depends_on:
  - m1
done_when: "Loading / renders the empty tab containers with the correct dark palette and pill-tab switching, and app.js establishes the SSE connection to m1's /api/stream and exposes named runtime globals (window.panel.mount(name, el), window.panel.on(event, cb), EventSource.readyState === 1) — verifiable in the console with no tab modules present."
---

## Scope
I own the served app shell and the client runtime shared by every tab: index.html (tab chrome, mount points, palette :root wiring), styles.css (the dark Traktor palette — .tab/.tab.on traktor-orange, status dots with glow, chat bubbles you/agent/via-hub, table idiom, sliders/toggles/dropdowns), and app.js (tab switching via classList toggle, the SINGLE SSE client connecting to m1's /api/stream and dispatching events to tab modules, plus a shared fetch helper). I define the mount-point + event-dispatch contract the four feature tabs attach to, exposed as named window globals. I own no tab-specific rendering and no server code.

## Palette (inherit from docs/system-demo.html :root)
--bg:#0e1116 --panel:#161b22 --panel2:#1c2230 --line:#2b3444 --ink:#e6edf3 --dim:#9aa7b8 --faint:#6b7888 --traktor:#f4a259 --peasant:#5fb0e6 --sub:#8b7fd6 --ok:#5ad19a --warn:#f0c54a --bad:#f06d6d --human:#e879c4 --brain:#2bb6a6 --r:14px. Font 15px/1.55 system-ui; mono ui-monospace. Pill tabs (.tab.on = traktor-orange fill #1a1205 text). Dark, glassmorphic panels, 1px --line borders.

## Out of scope
- Any dashboard, config, comment, or confer rendering — I provide only empty mount points and the shared runtime.
- Defining or shaping /api/* payloads — that is m1's route table; I only fetch and dispatch.
- The YAML engine or config schema (m3) and the config form controls (m5).
- Server-side code of any kind (m1 owns the process).
- I never add or edit routes in traktor-panel.mjs; a missing route → a thread to m1 (m1 owns the bin).

## Expected coordination
m1: I need the served-asset path layout and the /api/stream SSE event shape — open a thread for the asset-serving convention and the stream event contract.
