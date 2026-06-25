---
id: m3
slug: panel-yaml-config-cli
owns:
  - skills/traktor/bin/panel-config.mjs
depends_on: []
done_when: "node skills/traktor/bin/panel-config.mjs --set <path> <value> mutates only the target line of a field.yml (comments and key order unchanged, verifiable by diff), and --dump --json, --get <path>, and --schema each return well-formed JSON for that file."
---

## Scope
I own a standalone, zero-dependency CLI bin that reads and surgically edits field.yml while preserving comments and key order. I implement the documented contract — --dump --json, --schema, --get <path>, --set <path> <value> — where --set does line-level surgical edits (never a full re-serialize). I own the config schema emitted by --schema: the ~51-knob list, each entry {path, type, default, enum?, min?, max?, help, group, reader(bin|agent)} plus a basic/advanced flag, covering workflow / project / project.stack / project.database / project.secrets / notifications / multi_agent / multi_agent.timeouts / multi_agent.confer / quirks. Types: string|number|boolean|enum|duration|array|map. I am swappable later for a Track-A field-config.mjs helper exposing the SAME CLI. I own no HTTP code and no UI.

## Map knob shapes (for the schema)
- adapters value = {cmd, positional_prompt?, manual_only?, args?[], brief?}
- quirks = free-form {[key]: string}

## Out of scope
- Any HTTP server, SSE, or route handling (m1 owns the server; it shells out to me).
- Any DOM/UI rendering of the schema or form controls (m5 owns the Config tab and consumes my --schema output).
- Reading or writing ledger beats, confer transcripts, threads, or comments.
- Multi-file / remote config; I operate on a single resolved field.yml path only.
- Validating runtime correctness of values beyond the type/enum/min/max declared in the schema.

## Expected coordination
None (Wave 1 root). Consumers (m1 wraps me in a route; m5 renders my --schema output) open a thread if they need a new schema field shape.
