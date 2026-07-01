---
id: f1
slug: confer-mjs-mint-and-render
depends_on: []
owns:
  - skills/threadmill/bin/confer.mjs
done_when: confer.mjs exports mintGroupId(subject) returning <slug>-<6hex> matching ^[a-z0-9-]+-[0-9a-f]{6}$ (1000 mints unique), guards CLI dispatch behind an entrypoint check so it is importable, and --render-record emits a `plan:` frontmatter field.
---
## Scope
Single owner for all confer.mjs changes. (a) Add a pure `mintGroupId(subject)` returning a globally-unique `<slug>-<6hex>` id — slug = subject slugified to `[a-z0-9-]`, 6hex = first 6 hex of `crypto.randomUUID()` (already imported at confer.mjs:61); export it (0103) and guard the CLI dispatch behind an entrypoint check so U2/U3 import without side-effects (0102 in-confer-mjs, 0101 6hex). (b) Emit a `plan:` field in the `--render-record` frontmatter block (confer.mjs:565-577) so a confer record links back to its plan (0201 id-only).

## Done when
`mintGroupId` exports and 1000 mints are unique + regex-valid; confer.mjs is importable without running its CLI; `--render-record` output carries `plan:`.

## Out of scope
- The plan-side `confer_id` field (F2 owns planning-ledger.md).
- The read-both join logic + selftest (F2).
- pp calling mintGroupId (F3).
- The panel reading the link (F4).
- Changing the confer transport (option A stays).

## Expected coordination
ROOT (depends_on []). Publishes `mintGroupId(subject) → "<slug>-<6hex>"` (named export) consumed by F3; publishes the confer-record `plan:` field consumed by F4. F2 adds the matching plan-side `confer_id`.
