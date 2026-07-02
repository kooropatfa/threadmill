---
id: a3
slug: anchor-field-default
owns:
  - skills/threadmill/references/field-yml-schema.md
depends_on: []
done_when: "The project block of field-yml-schema.md documents project.source_of_truth (default null, value = URL / file path / Notion link) with the per-plan-override note, and the existing example profiles remain valid without the field."
---
## Scope
Add optional `project.source_of_truth: null` to the field.yml schema in field-yml-schema.md: a long-lived default pointer (a stable board or docs-root URL/path) that pp P1 intake offers as its default answer. The per-plan `index.md` binding governs — sprint docs rotate per sprint while field.yml is the long-lived profile, so field.yml holds only the stable seed. Document backward compatibility: absent or null changes nothing; plans may still run unanchored, and no existing field.yml needs editing.

## Out of scope
- workflow.* changes (gate area) and multi_agent.* changes (throttle area) in the same file
- Any change to field-config.mjs or other bins (the field is a plain documented value)
- Auto-detecting the source doc from the repo (it is a human-supplied value, never guessed)
- run.json schema changes (execution tier; plan_source already exists there)

## Expected coordination
- field-yml-schema.md is shared with gate (workflow.*) and throttle (multi_agent.*) — a3 touches only the `project:` block; synthesis sequences the commits to the shared file.
