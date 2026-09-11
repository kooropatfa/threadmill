---
id: cb3
slug: one-schema-two-surfaces
area: config
depends_on: []
owns:
  - skills/threadmill/bin/field-config.mjs
  - skills/threadmill/bin/panel-config.mjs
done_when: A parity assertion compares both bins' `--schema` output and fails when a knob exists in one and not the other, when a shared knob's type, default or enum disagree, or when a group name is spelled differently — and it passes on the reconciled pair, with every intentional asymmetry carried as a NAMED exception in the assertion's own data rather than by loosening the comparison.
cites:
  - "backlog:20260909-0200-config-schema-parity-drift"
  - "decision:1906 — deferred at planning time; this milestone takes it"
  - "§8.2-13 — 60 vs 54 knobs, 9 paths in one and 3 in the other, five group names spelled differently"
---
## Scope

Two bins each describe themselves as the source of truth the Control Panel renders from, and they disagree: **60 knobs versus 54**, nine paths only in the first and three only in the second, five group names spelled dotted in one and flat in the other, `project.stack.test` defaulting to `""` versus `null`. Nothing gates any of it. Reconcile them and add the gate that keeps them reconciled.

- **`safe.push` is the tell.** It is documented at `field-yml-schema.md:158` and live in this repo's
  own `field.yml`, and it is registered in **neither** bin. `wc2` added the three knobs this repair
  needed and correctly left the rest, because reconciling 60-vs-54 inside a knob addition would have
  hidden a migration inside a feature.
- **Two behaviours found alongside, and they belong with it:** neither bin can `--set` a key whose
  line is absent from `field.yml` even when the key IS registered (`field-config` exits 3,
  `panel-config` exits 2), which contradicts `field-config.mjs`'s own header; and
  `--set workflow.push totally-invalid` exits **0** on both — enums are declared and not enforced.
- `panel-config --selftest` already exists (22 assertions) and `wc4`'s aggregate runs it. That is
  where the parity gate belongs.

## Out of scope

- `references/field-yml-schema.md` — the prose reference is not yours this wave; thread any wording.
- Adding new knobs. This milestone reconciles what exists.
- `field.yml` and `field.yml.example` themselves.
- The `basic === 18` assertion's meaning; widen its bound only if your reconciliation forces it, and
  say why in the commit.

## Expected coordination

Nobody else owns these two bins this wave. If reconciliation forces a change in a knob another
milestone relies on, thread it before landing.
