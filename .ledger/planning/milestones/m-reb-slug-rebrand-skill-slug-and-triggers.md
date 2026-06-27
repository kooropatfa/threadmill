---
id: m-reb-slug
slug: rebrand-skill-slug-and-triggers
owns:
  - skills/traktor/SKILL.md
  - skills/traktor-resume/SKILL.md
  - skills/traktor-report/SKILL.md
  - skills/traktor-confer/SKILL.md
  - skills/traktor-parallel-planning/SKILL.md
  - skills/traktor-uninstall/SKILL.md
  - skills/traktor/bin/claude-md.mjs
depends_on: []
done_when: "Invoking /threadmill (and /threadmill-resume etc.) loads the right skill, /traktor* still resolves during the transition, and ledger-selftest.mjs passes with the marker round-trip green under the preserved stem."
---

## Scope
Rename the canonical skill traktor->threadmill and the five mini-skills (-resume/-report/-confer/-parallel-planning/-uninstall) using a DUAL-TRIGGER transition: the new threadmill skills keep the old /traktor* phrases in their description trigger lists, and a traktor->threadmill dir symlink keeps baked ~/.claude/skills/traktor/bin/... paths + the global CLAUDE.md resolving. Update the injected meta-instruction text in claude-md.mjs but PRESERVE backward-detect of the TRAKTOR-META marker stem (a renamed stem makes prior installs undetectable). The home-dir CLAUDE.md write stays a consented claude-md.mjs-driven op (not a direct edit).

## Out of scope
- directly editing the user global ~/.claude/CLAUDE.md (consented claude-md.mjs op only)
- renaming the skills/traktor dir without the compat symlink
- panel UI copy (m-reb-ui) or the bin filename (m-reb-bin-docs)
- the Ledger->Safe rename (m-reb-safe)
- Peasant/parobek/kierat vocabulary

## Expected coordination
Touches no flicker/chat files — a true root, can run early in Wave 3. The TRAKTOR-META marker stem in claude-md.mjs + ledger-selftest.mjs is load-bearing: keep old-stem detection.
