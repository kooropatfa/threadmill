---
id: m-reb-ui
slug: rebrand-panel-ui-copy
owns:
  - skills/traktor/bin/panel/index.html
  - skills/traktor/bin/panel/favicon.svg
  - README.md
  - skills/traktor/bin/panel/styles.css
depends_on: ["m-flk-3", "m-b1"]
done_when: "Loading the panel shows \"Threadmill Control Panel\" in the tab title, the h1, and the subtitle; rg -i traktor over index.html and favicon.svg returns zero matches outside an intentional historical comment; the panel renders with the brand hue #f4a259 unchanged."
---

## Scope
Replace user-facing "Traktor" strings: index.html <title>, the <h1> "Traktor Control Panel", the subtitle; the favicon.svg identity comment; the README headline; and the styles.css brand token (--traktor -> --brand and the --glow-traktor companion, the .traktor-ic selector, the .app-logo comment). The hue #f4a259 and every rgba(244,162,89,...) literal STAY untouched — only names/copy change. Title becomes "Threadmill Control Panel".

## Out of scope
- renaming the skill slug/triggers (m-reb-slug)
- renaming the bin filename (m-reb-bin-docs)
- the Ledger->Safe rename (m-reb-safe)
- changing the brand hue / rgba literals / logo geometry
- Peasant/parobek/kierat/field/harvest names

## Expected coordination
depends_on m-flk-3 (styles.css settled — the --brand var hunk is disjoint from m-flk-3 transition selectors) and m-b1 (index.html chat-tab settled — brand-copy lines disjoint from the chat-tab insert).
