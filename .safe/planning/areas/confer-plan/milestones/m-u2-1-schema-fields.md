---
id: m-u2-1-schema-fields
slug: schema-fields
area: confer-plan
depends_on: [m-u1-1-mint]
owns:
  - skills/threadmill-parallel-planning/references/planning-ledger.md
  - "~/.claude/skills/traktor/bin/confer.mjs"
---

## Scope
Add the two frontmatter fields that bind a plan to its confer. Document `confer_id: <gid>` in the planning `index.md` schema (planning-ledger.md), and emit `plan: <path-or-slug>` in the durable confer record frontmatter (`confer.mjs --render-record`). The gid is U1's minted id (`slug-a3f9c1`) which is already the confer's own `confer_id`, so both sides share one join key. No reader/join logic here — fields only.

## Done when
- `planning-ledger.md`'s `index.md` schema block documents a `confer_id:` frontmatter field (value = a minted gid, or empty when pp ran solo), with a one-line note on its meaning.
- `confer.mjs --render-record` emits a `plan:` line in the record frontmatter (between the existing `status`/`linked_artifact` lines), value = the bound plan slug/path or empty when unbound.
- Rendering a record for an unbound confer still succeeds and emits `plan:` (empty), no crash.
- Rendering a record for a bound confer emits the same gid on both sides (record `confer_id` == plan `confer_id`), so the value is a usable join key.
- Selftest stays green.

## Out of scope
- The read-both join / resolver logic (that is m-u2-2).
- Minting the gid itself — that is U1 (`mintGroupId`); this milestone consumes the id, never generates it.
- Stamping `confer_id` into a plan at consensus time — that is U3 (pp-hook) behavior; this milestone only defines the field the stamp writes.
- Any panel read/surface/gate — that is U4.
- Changing confer transport, the `.jsonl` turn log, or `--open` frontmatter (only `--render-record` output changes).
- Migrating existing `.safe/confer/<id>.md` records or existing plans (fields are additive; absence = unbound).

## Expected coordination
- **Reads from U1 (id-minter):** the mint signature `mintGroupId(subject) → "slug-a3f9c1"` (regex `^[a-z0-9-]+-[0-9a-f]{6}$`). The gid this milestone stores as `confer_id`/join key is exactly what U1 mints and what `confer --open <gid>` uses as its `confer_id`. Do not redefine the shape here — reference U1.
- **Published for U4 (panel-confer) — read these field names VERBATIM:**
  - On the **plan** side (`.safe/planning/index.md` frontmatter): **`confer_id`** — the gid, or empty/absent when the plan was produced solo (no confer).
  - On the **confer record** side (`.safe/confer/<gid>.md` frontmatter, emitted by `--render-record`): **`plan`** — the bound plan slug/path, or empty/absent when unbound.
  - Join key = the gid: `plan.confer_id === confer.confer_id`. U4 lists confers and joins each to its plan on this key.
