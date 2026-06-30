---
id: m-bbs2
slug: field-yml-brain-key
depends_on: []
owns:
  - skills/threadmill/bin/field-config.mjs
---

## Scope

Add a `brain:` key to the `field.yml` profile that records the once-asked choice: `choice: solo`
(default / declined) or `choice: <bound-brain-name>` (the `.brains.yml` `use:` basename when
connected). Register it in the `field-config.mjs` SCHEMA array so it reads via
`--get brain.choice`, writes via the helper, and surfaces in the Control Panel with no UI change.
Ensure a `brain:` parent block can be written even when a pre-existing `field.yml` lacks it, so the
bootstrap question can persist the answer reliably.

## Done when

`node bin/field-config.mjs --get brain.choice` returns the persisted value on a `field.yml` that has
the key; the key appears in `--schema --json`; and the bootstrap question's documented write path
(per decision 0301) can set `brain.choice` on a `field.yml` that previously had no `brain:` block,
verified by the safe selftest staying green.

## Out of scope

- The SKILL.md Phase-1 prose that asks the question (that is m-bbs1).
- Driving the actual Brain install / `brain-sync connect` / writing `.brains.yml`.
- Changing how any OTHER field.yml key is read or written.
- Multi-Brain binding in `field.yml` (a single `choice` scalar now; list promotion is deferred).
- The Control Panel's visual styling beyond the auto-rendered schema row.
- Reading `.brains.yml` itself (the bootstrap prose references it; this milestone only owns field.yml).

## Expected coordination

Provides the `field.yml.brain` key that m-bbs1 references in its Phase-1 prose; fix the name and the
read/write contract here first (decision 0301). If resolving the "`--set` can't create a new
top-level parent" constraint requires a `field-config.mjs --set` behavior change vs. a field.yml
template seed, settle it in decision 0301 and note any panel-area overlap, since safe-branch/panel
also touches this bin.
