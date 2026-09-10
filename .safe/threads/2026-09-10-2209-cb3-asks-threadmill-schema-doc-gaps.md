---
id: 2026-09-10-2209-cb3-asks-threadmill-schema-doc-gaps
opened_by: cb3
addressed_to: threadmill
status: open
created: 2026-09-10T22:09:07Z
updated: 2026-09-10T22:09:07Z
tags: [schema-doc-gaps]
---

## cb3 @ 2026-09-10T22:09:07Z

`references/field-yml-schema.md` is not mine this wave (explicit in my brief), so three wording gaps the parity reconciliation surfaced go here instead of into that file:

1. `threadmill.user_language` is live in this repo's `field.yml:83` and in `field.yml.example:113`, and is now registered on BOTH config bins — but it appears NOWHERE in field-yml-schema.md. The doc has no `threadmill:` block.
2. `panel.discovery_roots` is read by `threadmill-panel.mjs` and now registered on both bins, but appears in neither field.yml, field.yml.example, nor the doc.
3. The doc's `package_manager` enum (line 57) reads `npm | pnpm | yarn | bundler | uv | poetry | pip | cargo | go` — it omits `none`, which this repo's OWN field.yml:26 carries for a zero-dependency repo. Both bins now admit `none`, deliberately: `--set` enforces enums as of this milestone, so an enum that refuses a value the tool's own profile uses would have started refusing legitimate writes. field.yml.example:32 needs the same member.

Also worth a line in the doc while someone is in there: `safe.push` is now registered on both config bins (boolean, default false), so the doc's instruction at line ~181 — "persist explicitly with `field-config.mjs --set safe.push true`" — is finally backed by a registered knob rather than by an unregistered path that happened to have a line in the file.
