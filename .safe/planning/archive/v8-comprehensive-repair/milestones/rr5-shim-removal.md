---
id: rr5
slug: shim-removal
depends_on:
  - rr4
owns:
  - skills/**
  - .gitignore
  - field.yml
  - field.yml.example
done_when: the full selftest passes (incl. rr0 resume-smoke and new legacy→hard-error cases) with mechanical shims REMOVED — AGENT_ID=traktor rejected with a hint naming AGENT_ID=threadmill, a `traktor:`-only run.json read produces a hard error naming the one-command migration, `.traktor-run.local.json` is neither read nor gitignore-needed, `--check-traktor` and `T_traktor_dead` aliases are gone, repo `skills/traktor*` symlinks and the traktor-panel.mjs shim are deleted with `git grep -l traktor -- skills/` returning ONLY the trigger-phrase frontmatter lines and THREADMILL-META legacy detection recorded in a final allowlist audit note — and `/traktor-*` trigger phrases are asserted STILL PRESENT (permanent invisible compat).
cites:
  - "confer:2026-08-06-2324-area-r-rebrand-approach — R5 shim/trigger split"
  - "decision:1204-ledger-purge-hard-error-fallback (pattern)"
  - "decision:1503-resume-compat-during-rebrand"
---
## Scope
Terminal shim removal, mirroring rd2a's hard-error pattern: drop every MECHANICAL traktor shim opened by rr0-rr4 (AGENT_ID acceptance, run.json alias write AND legacy-key read → hard error + working migrate hint, old mirror name, `--check-traktor`, `T_traktor_dead`, repo traktor* symlinks, traktor-panel shim, farm traktor* entries via a machine note) while PERMANENTLY keeping `/traktor-*` trigger-phrase recognition (asserted present, never advertised). Runs as the run's LAST content milestone: the alias window closes exactly when this run ends (promote = run-end), satisfying the consensus constraint that the live legacy-key consumer has finished. Final alias regen; second run byte-identical.

## Out of scope
- Trigger-phrase removal — permanent compat, asserted PRESENT not absent.
- Historical docs and `.ledger.bak/**` (1202/1203).
- TRAKTOR-META detection removal in claude-md.mjs uninstall path (stays — pasted legacy installs must uninstall cleanly).
- Any new feature work.

## Expected coordination
Strictly last (fan-in of rr4 → rr3 → rr2 → rr1 → rr0 chain); alone in its wave with broad owns, same legitimacy pattern as rd2a. The orchestrator schedules promote immediately after collecting rr5.
