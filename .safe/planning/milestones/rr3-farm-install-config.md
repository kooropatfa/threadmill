---
id: rr3
slug: farm-install-config
depends_on:
  - rr2
owns:
  - field.yml
  - field.yml.example
  - skills/threadmill/bin/claude-md.mjs
  - skills/threadmill/bin/field-config.mjs
done_when: field.yml carries a `threadmill:` top-level key (legacy `traktor:` read-both in field-config until rr5) with the remote corrected to `github.com/kooropatfa/threadmill`, `multi_agent.timeouts.T_threadmill_dead` resolves with `T_traktor_dead` as accepted alias (field-config selftest case), field.yml.example mirrors the new canonical names with zero unallowlisted traktor/ledger tokens, claude-md.mjs writes THREADMILL-META blocks while its uninstall path still detects legacy TRAKTOR-META (both asserted by test), and the full selftest stays green.
cites:
  - "confer:2026-08-06-2324-area-r-rebrand-approach — R3 farm/install/config"
  - "artifact:.safe/planning/areas/rebrand/artifacts/damage-inventory.md §Structural 6,7"
---
## Scope
Configuration + install surface: field.yml top-level `traktor:` key → `threadmill:` (read-both in field-config.mjs), fix the hardcoded `kooropatfa/traktor` remote, `T_traktor_dead` → `T_threadmill_dead` (alias kept), field.yml.example regenerated with canonical names, claude-md.mjs writes THREADMILL-META (keeps TRAKTOR-META detection for uninstall — damage-inventory §7). Document the farm contract: `~/.claude/skills/threadmill*` canonical entries with `traktor*` symlinks kept as mechanical shims until rr5 (rr4 executes the machine-side relink).

## Out of scope
- Machine-side farm relink execution (rr4 — off-repo action).
- Removing the `traktor:` key read-path or TRAKTOR-META detection (rr5).
- Skill prose (done by rr2); bins beyond claude-md/field-config.
- Any change to approvals/ready-gate semantics.

## Expected coordination
Sequential after rr2 so its texts cite the swept names. rr4 consumes the farm contract this milestone documents.
