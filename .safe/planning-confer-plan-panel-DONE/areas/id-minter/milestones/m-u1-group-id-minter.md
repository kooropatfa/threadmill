---
id: m-u1
slug: group-id-minter
depends_on: []
owns:
  - skills/threadmill/bin/confer.mjs
area: id-minter
spec_unit: U1
spec: docs/superpowers/specs/2026-07-01-confer-plan-panel-design.md
---

## Scope

Add a pure `mintGroupId(subject)` helper to confer.mjs that returns a globally-unique
group id: a readable slug derived from the subject plus a short unique suffix from
`crypto.randomUUID()` — shape `<slug>-<6hex>` (e.g. `safe-brain-a3f9c1`). Reuse the
already-imported `crypto` (no new dependency). Slugify the subject to the existing
confer-id charset (lowercase `[a-z0-9-]`, no `..`, no traversal) so the minted id is a
valid filename for `mdPath`/`jsonlPath`/`lockPath`. Export it so callers can `import` it.

## Done when

`mintGroupId(subject)` returns a `<slug>-<6hex>` string matching `^[a-z0-9-]+-[0-9a-f]{6}$`, and 1000 mints of the same subject are all unique.

## Out of scope

- Wiring the id into any confer-open flow, `--open` argument default, or CLI surface (that is confer/pp territory, not this milestone).
- Adding `confer_id:`/`plan:` frontmatter links between confer records and plans (U2 / confer-plan area).
- Any change to the pp skill, panel, `/api/confer/*`, or context-fill beat reporting (U3 / U4 / U5).
- Changing the existing confer-id validation regex `^[A-Za-z0-9._-]+$` at confer.mjs:237 or the filename helpers at confer.mjs:86-88.
- Migrating or rewriting the 34 existing human-slug confer ids to the new shape (separate hygiene task, explicitly a non-goal in the spec).
- Introducing a new shared bin/module for the helper (see decision 0102 — recommendation keeps it in confer.mjs).

## Expected coordination

This milestone is the ROOT dependency (`depends_on: []`); confer-plan (U2) and pp-hook
(U3) CONSUME the mint. Published mint signature they import and call:

- **Name:** `mintGroupId`
- **Input:** `subject` — a string (the confer/plan subject line; if callers hold a
  subject array, join first, e.g. `subjects.join(" ")`).
- **Output:** a string `"<slug>-<6hex>"` — slug is the subject slugified to `[a-z0-9-]`
  (lowercased, spaces/punct → `-`, collapsed, trimmed, length-capped), `6hex` is the
  first 6 lowercase hex chars of `crypto.randomUUID()` (dashes stripped). Always matches
  `^[a-z0-9-]+-[0-9a-f]{6}$` and is a valid confer filename.
- **Export:** named export from `skills/threadmill/bin/confer.mjs`, importable without
  triggering CLI execution. If the file's CLI dispatch runs on import, expose via a shape
  U2/U3 can import cleanly (see decision 0103 — recommendation: single exported helper,
  no duplication). U2/U3 must NOT reimplement slug+hex logic — one source of truth here.
