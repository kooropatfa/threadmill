---
id: f7
slug: field-config-brain-key
depends_on: []
owns:
  - skills/threadmill/bin/field-config.mjs
done_when: `field.yml` profiles carry a `brain.choice` scalar (solo | <name>) seeded in the template, `--get brain.choice` works, and a legacy profile lacking the block is handled as "absent → ask once" without a `--set`-creates-parent change.
---
## Scope
Add a `brain:` key to the `field.yml` profile recording the once-asked choice as a scalar `brain.choice` (solo | <name>) (0301). Seed `brain.choice: solo` into the field.yml template/Phase-1 writer so new profiles carry the parent and `--set brain.choice` works after. A legacy field.yml lacking the block is treated as absent → the Phase-1 question writes the block as a normal in-repo edit. Do NOT change `--set` to invent a missing parent. Add one SCHEMA row so it surfaces in the panel.

## Done when
Profiles carry a seeded `brain.choice` scalar, `--get brain.choice` works, and a legacy profile without the block is handled as "absent → ask once" with no `--set`-creates-parent change.

## Out of scope
- The Phase-1 question prose/flow (f5 owns SKILL.md).
- Reading brain.choice to gate the distillate (f6 consumes it).
- Nested brain object (rejected — 0301 scalar).
- Teaching `--set` to create top-level parents (rejected).

## Expected coordination
The key name `brain.choice` is locked so f5 (asks/writes it) and f6 (reads it to gate shipping) agree verbatim. Area root (depends_on []).
