---
id: m-reb-bin-docs
slug: rebrand-bin-filename-and-doc-sweep
owns:
  - skills/traktor/bin/traktor-panel.mjs
  - skills/traktor/references/confer-protocol.md
  - docs/system-demo.html
  - README.md
  - field.yml.example
depends_on: ["m-reb-ui", "m-reb-slug", "m-flk-2", "m-flk-4", "m-b4"]
done_when: "node threadmill-panel.mjs boots the panel, no source/doc references the old filename, and rg -i traktor over skills/ docs/ README.md returns only allowlisted historical/branding-brief mentions."
---

## Scope
git mv traktor-panel.mjs -> threadmill-panel.mjs and update every reference; then sweep remaining "Traktor" brand prose across SKILL.md bodies, references, docs, field.yml.example, and the INTERNAL comments in dashboard.js/styles.css/the panel bin — replacing the orchestrator/product name only, preserving Peasant/kierat/field/harvest and intentional historical mentions (a documented allowlist). NOTE: README.md is shared with m-reb-ui (headline) — m-reb-ui does the headline, this does the body; sequence after m-reb-ui.

## Out of scope
- renaming git branches/worktrees or rewriting history
- the brand hue / rgba literals / Peasant/kierat names
- editing Wave-1/Wave-2 LOGIC in dashboard.js/traktor-panel.mjs (only brand comments on settled files)
- the branding-brief doc historical mentions
- the Ledger->Safe rename (m-reb-safe)

## Expected coordination
The git mv MUST follow every flicker+chat edit to traktor-panel.mjs — depends_on m-flk-2, m-flk-4, m-b4 (and m-reb-ui, m-reb-slug). Runs near-last; I own only the mv + ref-update + brand-comment hunks, never logic.
