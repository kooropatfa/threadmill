---
id: m-sf4
slug: alias-frontmatter-order
depends_on: [m-sf1]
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
---
## Scope
Fix the alias autocomplete bug in `skills/_aliases/generate-aliases.mjs`. `buildAliasContent` (line
168) emits `${header}\n${frontmatter}\n${body}`, putting the `<!-- GENERATED MIRROR … -->` comment as
LINE 1, BEFORE the `---` frontmatter — so the YAML parser breaks and the picker shows the comment
instead of the `description:`. Reorder to frontmatter FIRST, then the comment, then the body
(`${frontmatter}\n${header}\n${body}`), then regenerate so every one of the 11 alias mirrors starts
with `---` on line 1. Depends on m-sf1 (the threadmill-save body changes feed t-scr/t-save/t-s).

## Done when
After `node skills/_aliases/generate-aliases.mjs`, `head -1 skills/<alias>/SKILL.md` is `---` for all
11 aliases (t-scr, t-save, t-s, t-resume, t-r, threadmill-r, t-confer, t-c, threadmill-c, t-pp,
t-report), the GENERATED-MIRROR comment now sits AFTER the closing `---`, and the picker shows each
alias's `description:` rather than the comment text.

## Out of scope
- Changing alias NAMES, descriptions, the `ALIASES` map, or which canonical each mirrors.
- Editing the canonical SKILL bodies (`threadmill-save`, `threadmill-resume`, etc.) — only the
  generator's emission ORDER and the regenerated output change.
- Touching the symlink logic (`ensureSymlink`) or the `splitFrontmatter` parser.
- Hand-editing any generated `skills/<alias>/SKILL.md` — they must come only from a generator run.
- Re-running before m-sf1 lands — the t-scr/t-save/t-s bodies must already carry m-sf1's new text.

## Expected coordination
Sequence AFTER m-sf1: m-sf1 rewrites `skills/threadmill-save/SKILL.md`, and this milestone's regen
copies that body verbatim into the t-scr/t-save/t-s mirrors — running first would bake stale text.
The other 8 mirrors (resume/confer/pp/report) are independent of the skill-fixes SKILL.md edits, but
regenerate them in the SAME run for a single consistent commit. No overlap with m-sf2/m-sf3 (those own
`skills/threadmill/SKILL.md`, which has no alias mirror).
