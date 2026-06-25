---
id: m5
slug: panel-config-tab
owns:
  - skills/traktor/bin/panel/config-ui.js
depends_on:
  - m1
  - m2
  - m3
done_when: "The Config tab renders BASIC and ADVANCED groups from the schema with the correct control per knob type (from a fixture field.yml), and changing any control persists the value to field.yml (no Save button) with comments and key order preserved end-to-end."
---

## Scope
I own the Config tab module: a schema-driven form over the whole field.yml with a two-level UX (a BASIC view for the most-changed knobs, ADVANCED for the rest via progressive disclosure / collapsed sections) and NO Save button — edits persist on change. I render controls per type (slider+number for number/duration, toggle for boolean, dropdown for enum, text for string, chips for array, key/value editor for map) driven by the config schema, and write each change through m1's config route. I own this one served file.

## Out of scope
- The comment-preserving write logic itself (m3 owns it; I call the m1 route that wraps it).
- Dashboard rendering (m4), comments/messaging/plan-gate (m6), and confer live-stream (m7).
- Defining the HTTP route for get/set (m1 owns routing); I consume /api/config get/set.
- The shell chrome, palette, or SSE client (m2).
- Editing anything other than the single resolved field.yml.
- I never edit traktor-panel.mjs; a missing route → a thread to m1.

## Expected coordination
m1: I need the /api/config get/set route contract (request/response JSON) — open a thread. m2: I need the config mount point and the shared fetch helper — open a thread. m3: I need the config-schema JSON shape (--schema output: path/type/default/enum/min/max/help/group/basic-advanced) — open a thread.
