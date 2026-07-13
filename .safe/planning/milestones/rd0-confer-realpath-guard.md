---
id: rd0
slug: confer-realpath-guard
depends_on: []
owns:
  - skills/threadmill/bin/confer.mjs
done_when: node skills/threadmill/bin/safe-selftest.mjs passes end-to-end including a new case that creates a symlink to confer.mjs, invokes it through the symlink, and asserts exit 0 WITH non-empty stdout (plus the audit assertion that no other bin/*.mjs carries an unrealpathed pathToFileURL entrypoint guard), while importing confer.mjs as a module still produces no output and no side effects.
cites:
  - "§11.1 — realpath both sides of the entrypoint compare"
  - "§11.2 — selftest MUST invoke confer.mjs through a symlink and assert non-empty output"
  - "§11.3 — audit: pathToFileURL guard exists only in confer.mjs; keep the assertion anyway"
  - "§11.4 — retires this run's real-path interim workaround"
  - "decision:1205"
---
## Scope
Fix the confer.mjs entrypoint guard so CLI invocation through the documented `~/.claude/skills` symlink farm works again. Today the guard compares `import.meta.url` (realpath-resolved by Node) with `pathToFileURL(process.argv[1])` (the literal symlink path); through a symlink they differ, `main()` never runs, and the process exits 0 with no output — the worst failure mode. Realpath the argv side before comparing (e.g. `fs.realpathSync(process.argv[1])`), keep the import-without-side-effects property (other tools import `mintGroupId`), and add the symlink-invocation selftest case plus the §11.3 no-other-bin audit assertion. Consume PR #28's handoff (docs/handoffs/2026-07-12-ledger-eradication-and-silent-entrypoint-guard.md, decision 1205) — it carries the verified repro, the only-confer-affected audit, a ready realpath-both-sides patch, and the symlink regression-test spec. Owns note: the entrypoint-guard block of confer.mjs ONLY — area B owns other bins' logic.

## Out of scope
- Any other change to confer.mjs (transport, judge, schema, commands) — the guard block only.
- Other bins' entrypoint logic — §11.3 audit confirmed only confer.mjs is affected; area B owns bin internals.
- The ledger→safe renames and text purge (rd1/rd2a).
- Selftest ownership beyond appending this one case (area B owns safe-selftest.mjs).

## Expected coordination
Wave 0 — no dependencies; lands IMMEDIATELY because it breaks this run's own tooling (§11.4 workaround currently in force). Appends exactly ONE case to `skills/threadmill/bin/safe-selftest.mjs`, which area B (safe-bins) owns — rd0 lands before B's first selftest edit; if timing collides, open a thread with B rather than rebase-fight. rd2a depends on this landing so the post-purge toolchain check exercises the fixed guard.
