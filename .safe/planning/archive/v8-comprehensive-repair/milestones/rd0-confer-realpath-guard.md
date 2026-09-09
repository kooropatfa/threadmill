---
id: rd0
slug: confer-realpath-guard
depends_on: []
owns:
  - skills/threadmill/bin/confer.mjs
done_when: confer.mjs invoked through a symlink (create a temp one for the drill) runs main() — exit 0 WITH non-empty stdout for a real command and non-zero for `--badflag` — while importing confer.mjs as a module still produces no output and no side effects; the EXISTING safe-selftest suite run from this worktree's REAL path stays green after the guard edit (wave-0 regression gate — e.g. realpathSync must not throw when argv[1] is absent); the committed audit note confirms no other bin/*.mjs carries an unrealpathed pathToFileURL entrypoint guard (§11.3); and the symlink + audit regression-case SPECS are handed to rb5 via thread (rb5 owns safe-selftest.mjs and lands both permanent cases).
cites:
  - "§11.1 — realpath both sides of the entrypoint compare"
  - "§11.2 — the regression case invokes confer.mjs through a symlink and asserts non-empty output (implemented by rb5 from this milestone's spec)"
  - "§11.3 — audit: pathToFileURL guard exists only in confer.mjs; keep the assertion anyway"
  - "§11.4 — retires this run's real-path interim workaround"
  - "decision:1205"
---
## Scope
Fix the confer.mjs entrypoint guard so CLI invocation through the documented `~/.claude/skills` symlink farm works again. Today the guard compares `import.meta.url` (realpath-resolved by Node) with `pathToFileURL(process.argv[1])` (the literal symlink path); through a symlink they differ, `main()` never runs, and the process exits 0 with no output — the worst failure mode. Realpath the argv side before comparing and keep the import-without-side-effects property (other tools import `mintGroupId`). Consume PR #28's handoff (docs/handoffs/2026-07-12-ledger-eradication-and-silent-entrypoint-guard.md, decision 1205) — it carries the verified repro, the only-confer-affected audit, a ready patch, and the symlink regression-test spec. Owns note: the entrypoint-guard block of confer.mjs ONLY — area B owns other bins' logic; the permanent selftest case is rb5's (single-writer on safe-selftest.mjs — this milestone hands over the spec, it does not edit that file).

## Out of scope
- Any other change to confer.mjs (transport, judge, schema, commands) — the guard block only.
- Other bins' entrypoint logic — §11.3 audit confirmed only confer.mjs is affected; area B owns bin internals.
- Editing safe-selftest.mjs (rb5 owns it and lands the §11.2 regression case from this milestone's spec + PR #28's).
- The ledger→safe renames and text purge (rd1/rd2a).

## Expected coordination
Wave 0 — no dependencies; lands IMMEDIATELY because it breaks this run's own tooling (§11.4 workaround currently in force). Thread to rb5 with the regression-case spec (symlink invocation → exit 0 + non-empty stdout; module import → silent); rb5 depends_on rd0 so the case lands against the fixed guard. rd2a depends on this landing so the post-purge toolchain check exercises the fixed guard.
