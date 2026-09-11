---
id: cs9
slug: one-nudge-per-crossing
area: context-fill
depends_on:
  - cs6
  - cs7
  - cs8
owns:
  - skills/threadmill/bin/panel-metrics.mjs
  - skills/threadmill/bin/panel-config.mjs
  - skills/threadmill/bin/field-config.mjs
  - skills/threadmill/references/field-yml-schema.md
done_when: With the knob on, an agent crossing the configured context-fill threshold receives exactly one fast-lane inbox nudge per crossing (re-armed only after its fill drops below the threshold or it acks), visible in its next beat ack; with the knob off — the default — nothing is written; the knob is documented in field-yml-schema.md and registered on both config surfaces — each pinned by a selftest case.
cites:
  - "backlog:20260711-0200-defer-auto-nudge"
  - "§8.4"
---
## Scope

Wave 3. Takes `panel-metrics.mjs` from cs7, `field-yml-schema.md` from cs6 and `panel-config.mjs` from
cs8 once collected. Deferred twice as "optional, easy to make noisy, adds no durability" — so it ships
**default OFF** and debounced.

- Reuse existing transports only — no new wire: the §8.2 threshold detection emits one fast-lane
  `inbox-<id>.md` line (same append + ack mechanics as broadcast-save) recommending `/clear` vs
  `/threadmill-scr` per the §8.2 logic, in the `/threadmill-scr` form cs7 unified.
- One crossing = one nudge. Re-arm only after fill drops below the threshold or the agent acks.
- Both Peasants and the orchestrator are nudge-eligible.
- An estimated fill never triggers a nudge (decision 1404 — an estimated zero is unknown, and so is an
  estimated anything).

## Out of scope

- New transports, new files in the beat tier, or git-tier writes per nudge.
- Changing the §8.2 thresholds or the recommendation logic.
- The panel's rendering of fill (cs7's, done by then).

## Expected coordination

None concurrent — you run alone in wave 3. cs6, cs7 and cs8 are collected before you start: cs7 fixed
how `estimated` travels and unified the `/threadmill-scr` instruction, cs8 settled the config-schema
single source, cs6 reworded `field-yml-schema.md` — build on all three, and read any thread they left
addressed to cs9. `safe-selftest.mjs` is in nobody's `owns`: suffixed block,
distinct region, never the file tail, never a total count (decision 1802).
