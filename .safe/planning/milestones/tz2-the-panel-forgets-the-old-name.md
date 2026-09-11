---
id: tz2
slug: the-panel-forgets-the-old-name
area: panel
depends_on: []
owns:
  - skills/threadmill/bin/panel/**
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/panel-selftest.mjs
done_when: The panel carries no case-insensitive `traktor` except the single `ORCH_IDS` legacy-series read that tz3 owns in wave 2 (named in the report); the chat wire id and its CSS classes are the canonical name; the `--traktor` CSS alias is gone; the `localStorage` key is renamed WITH a one-time migration so an operator's already-viewed state is not reset; panel-selftest passes; and the panel BOOTS for real — `GET /` returns 200 and serves `/styles.css` and `/app.js`, verified against a live server on a free port, not asserted.
cites:
  - "decision:user 2026-09-11 — remove traktor everywhere"
  - "backlog:20260812-0100 — the panel's wire id was named there and deferred as a UI refactor"
---
## Scope

The panel is where the old name survives most (32 hits), and all of it is internal — the served page
mentions it zero times. It is also the one place where a careless rename is visible to the operator.

- **The chat wire id.** `chat.js` calls the orchestrator conversation target `"traktor"`, with CSS
  classes `.is-traktor` / `.from-traktor` and the `traktorTarget` field. Rename to the canonical name
  throughout, keeping the rendered label as it is.
- **`localStorage`.** The key is `traktor-chat-viewed`. Renaming it silently resets the operator's
  "already read" state. Migrate once on read: if the new key is absent and the old one exists, adopt
  its value and drop the old one. Pin that migration with an assertion.
- **The CSS alias.** `--traktor` is kept in `styles.css` purely so a stale `var(--traktor)` resolves.
  Remove it and prove nothing in the repo still reads it.
- **`ORCH_IDS = ["threadmill", "traktor"]`** in `dashboard.js` reads BOTH orchestrator series. It is the
  only panel hit that is a data-compat read rather than a name — **leave it and name it in your
  report**; tz3 removes it in wave 2 after it migrates the artifacts on disk. cs13 gave that fallback
  its only fixture (`20260911-0906`); do not break it.
- **The boot check is part of `done_when`,** because panel-selftest alone was green while the panel's
  sparkline was broken once before.

## Out of scope

- SKILL.md triggers, README, S90, the allowlist doc (`tz1`).
- `ORCH_LEGACY` in the bins and the one-time migration (`tz3`).
- Any dated record (`tz4`), and `.safe/` (the orchestrator's).
- Re-theming: the brand hue and the `--brand` token stay exactly as they are.

## Expected coordination

`tz3` takes `panel/dashboard.js` from you in wave 2 for the `ORCH_IDS` line only — leave it isolated
and easy to delete. `tz1` and `tz4` do not touch your files.
