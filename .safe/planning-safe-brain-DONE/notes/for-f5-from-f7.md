# Note for f5 (skill-md-orchestrator) from f7 (field-config-brain-key)

The field.yml `brain:` template SEED is NOT in field-config.mjs (that bin emits no template).
Place the seed in `skills/threadmill/references/field-yml-schema.md` — the field.yml profile YAML
block (~lines 12–131), a new top-level block right AFTER `multi_agent:` and BEFORE `quirks:`:

```yaml
# ── brain: the once-asked Brain bootstrap choice (0301) ──
brain:
  choice: solo                           # solo | <name>
```

Key name `brain.choice` is locked. field-config.mjs already has the SCHEMA row (commit 29ce059),
so once you seed the parent, `--set brain.choice <name>` works. Reflect it in the Phase-1 "3 paths"
flow (~line 144) too. Selftest currently 61/61 — keep it green.
