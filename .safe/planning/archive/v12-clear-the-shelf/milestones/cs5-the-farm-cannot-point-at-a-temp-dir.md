---
id: cs5
slug: the-farm-cannot-point-at-a-temp-dir
area: install
depends_on: []
owns:
  - install.sh
  - install.ps1
  - skills/_aliases/**
  - skills/threadmill/bin/selftest.mjs
done_when: The installer refuses to link the alias farm from an ephemeral source (a `$TMPDIR`/`/tmp`/`/private/var/folders` path, or a directory that is not a real git checkout), OR a doctor check reports every dangling farm entry and prints the restore command — pinned by a test that builds a FIXTURE farm pointing at a deleted dir and asserts the refusal or report; the real `~/.claude/skills` is never touched by any test.
cites:
  - "backlog:20260808-0700-alias-farm-repointed-to-temp-dir"
---
## Scope

An installer run from an ad-hoc temp checkout repointed all eleven SHORT alias entries in
`~/.claude/skills` at that temp dir; when it was deleted every short slash-command died machine-wide
while the canonical entries kept working — invisible unless you typed a short alias. The farm is
healthy today; make the failure impossible or loud.

- Find where the farm links are made (`install.sh`, and its PowerShell twin) and where
  `generate-aliases.mjs` decides link targets.
- Prefer refusing an ephemeral source at link time; a doctor check that names dangling entries and the
  restore command is the acceptable alternative. Both is best if cheap.
- The test uses a fixture farm in a temp dir. If you add a new harness, register it in
  `skills/threadmill/bin/selftest.mjs` (the aggregate) — that is the only reason that file is yours.

Re-verify the repro shape FIRST (on a fixture, never on the real farm).

## Out of scope

- The alias CONTENT — `generate-aliases.mjs` regenerates bodies correctly.
- The canonical skill entries.
- Restoring or re-linking the real farm on this machine.
- Regenerating the generated mirrors (`skills/t-*/SKILL.md` etc.) unless your change requires it.

## Expected coordination

None required. If you append to `safe-selftest.mjs` instead of adding a harness: it is in nobody's
`owns` — suffixed block, distinct region, never the file tail, never a total count (decision 1802).
