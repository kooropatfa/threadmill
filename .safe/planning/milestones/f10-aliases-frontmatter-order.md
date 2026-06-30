---
id: f10
slug: aliases-frontmatter-order
depends_on: []
owns:
  - skills/_aliases/**
  - skills/t-scr/**
  - skills/t-save/**
  - skills/t-s/**
  - skills/t-resume/**
  - skills/t-r/**
  - skills/threadmill-r/**
  - skills/t-confer/**
  - skills/t-c/**
  - skills/threadmill-c/**
  - skills/t-pp/**
  - skills/t-report/**
done_when: `generate-aliases.mjs` emits frontmatter before the GENERATED-MIRROR comment, all 11 regenerated alias files have `---` on line 1, and the skill picker shows each alias's human description, not the generator comment.
---
## Scope
Fix the alias autocomplete bug. In `skills/_aliases/generate-aliases.mjs`, `buildAliasContent` prepends the `<!-- GENERATED MIRROR ... -->` comment BEFORE the `---` frontmatter, breaking YAML parsing so the picker shows the comment instead of the description. Move the comment to AFTER the closing `---` (frontmatter first, then comment, then body), then regenerate all 11 alias mirrors (t-scr, t-save, t-s, t-resume, t-r, threadmill-r, t-confer, t-c, threadmill-c, t-pp, t-report). The generator is idempotent.

## Done when
The generator emits frontmatter first, all 11 regenerated aliases have `---` on line 1, and the picker shows each alias's description, not the generator comment.

## Out of scope
- Any canonical skill body change (aliases mirror canonical verbatim).
- Adding or removing aliases.
- threadmill/SKILL.md or threadmill-save edits (f5/f6).
- The save-clear-resume behavior itself (f6).

## Expected coordination
Fully independent (depends_on []) — no file overlap with any other milestone. Was m-sf4's depends_on [m-sf1] only for sequencing convenience; here it shares no file with f6, so the dependency is dropped.
