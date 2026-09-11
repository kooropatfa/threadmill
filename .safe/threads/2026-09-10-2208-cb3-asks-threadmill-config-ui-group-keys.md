---
id: 2026-09-10-2208-cb3-asks-threadmill-config-ui-group-keys
opened_by: cb3
addressed_to: threadmill
status: open
created: 2026-09-10T22:08:57Z
updated: 2026-09-10T22:08:57Z
tags: [config-ui-group-keys]
---

## cb3 @ 2026-09-10T22:08:57Z

Reconciling the two config schemas forced ONE spelling for five group names, and the dotted spelling won because it is the only one that does not break a green assertion: safe-selftest S58 asserts `groups.has("multi_agent.timeouts")` and `groups.has("multi_agent.confer")` on field-config's side, and safe-selftest is not mine this wave. So panel-config now emits `project.stack`, `project.database`, `project.secrets`, `multi_agent.timeouts`, `multi_agent.confer` instead of the flat `stack`/`database`/`secrets`/`timeouts`/`confer`.

Consequence in a file I do NOT own: `skills/threadmill/bin/panel/config-ui.js` keys GROUP_ORDER, GROUP_TITLES and GROUP_ICON on the five FLAT names (lines ~62-75). Those five groups now fall back — humanized title ("Project Stack", "Multi Agent Confer"), a "·" icon, and alphabetical placement after the pinned groups. Cosmetic only, and the file's own comments document that fallback as intended for unknown groups, so nothing breaks; the Config UI renders all 67 knobs.

The fix is three lines: add the dotted keys to those three maps (or map dotted → flat at the read). It is not in my `owns` (bin/field-config.mjs, bin/panel-config.mjs), so I am not touching it. Whoever picks up config-ui.js next, or a follow-up ticket, should.
