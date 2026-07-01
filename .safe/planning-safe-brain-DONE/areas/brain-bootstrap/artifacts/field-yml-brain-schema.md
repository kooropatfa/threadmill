# Artifact — the `field.yml` `brain:` key (proposed schema)

The persisted answer to the solo-vs-Brain bootstrap question. Recommended shape (decision `0301`
owns the final key name/shape; this is the recommendation both this area and `brain-bridge`
coordinate on — see the cross-area seam).

## Proposed block in `field.yml`

```yaml
# ── brain: the once-asked solo-vs-Brain choice (Phase 1 bootstrap). Persisted so it is
#    never re-asked. NOT a hard dependency — `solo` is fully supported and the default. ──
brain:
  choice: solo            # solo | <bound-brain-name>   (the .brains.yml `use:` basename when connected)
```

- `choice: solo` — local safe only; no Brain bound. The decline/default state.
- `choice: <name>` — a Brain is bound; `<name>` is the clone basename under `~/.brain/<name>`,
  matching the `.brains.yml` `use: [<name>]` entry. This is the single key `brain-bridge` reads to
  decide whether run-distillate → Brain is even possible.
- **Unset** (key absent) — never asked yet → Phase 1 runs the explain+ask dialogue.

## Why a single scalar `choice` (not a nested object)

The whole truth is "solo, or which Brain" — one value. A scalar keeps it trivially readable by both
`field-config.mjs --get brain.choice` and a human, and avoids over-modeling before a second sub-key
is actually needed. (`.brains.yml` `use:` can hold multiple names; if multi-Brain binding ever needs
mirroring into `field.yml`, promote `choice` to a list then — out of scope now.)

## Reader/writer plumbing (the constraint that drives decision 0301)

`bin/field-config.mjs` is the single read/write helper. Two facts shape this:

1. **The SCHEMA array** (`field-config.mjs` lines ~220–286) is the single source the Control Panel
   renders from. Adding a `{ path: "brain.choice", type: "enum"/"string", default: "solo",
   group: "brain", reader: "agent", help: "…" }` row makes the knob appear in the panel with NO UI
   change.

2. **`--set` cannot create a brand-new TOP-LEVEL path** — it returns exit 3 ("we never invent
   structure we can't place safely"); it only appends a child under an *existing* parent map. So a
   `field.yml` that predates this feature has no `brain:` parent, and
   `field-config.mjs --set brain.choice solo` would fail. Options to resolve (decision `0301`):
   - **(A)** Add `brain:\n  choice: solo` to the field.yml TEMPLATE / the Phase-1 writer, so every
     newly-written `field.yml` already carries the parent → `--set` works thereafter, and the
     bootstrap question itself writes the block when it first creates/updates the profile.
   - **(B)** Teach `--set` to create a missing single top-level parent (small, scoped change). This
     is a `field-config.mjs` edit → flag as a CROSS-AREA note (safe-branch / panel area owns that
     bin), not claimed here.
   - Recommended: **(A)** for the common path (new profiles get the block at creation), and treat
     pre-existing field.yml without the parent as "key absent" → ask once, then write the whole
     `brain:` block via a normal in-repo edit at that moment (not `--set`).

## Reading it on later runs (skip the ask)

```bash
node ~/.claude/skills/traktor/bin/field-config.mjs --get brain.choice 2>/dev/null
# prints "solo" or "<name>"  → skip the ask
# exit 3 (absent)            → run the explain+ask dialogue, then write the block
```
