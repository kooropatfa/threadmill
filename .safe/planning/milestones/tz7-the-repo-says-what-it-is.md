---
id: tz7
slug: the-repo-says-what-it-is
area: docs
depends_on: []
owns:
  - README.md
  - docs/feature-catalog.md
  - docs/farm-contract.md
  - tools/**
done_when: A reader arriving at the repo cold learns what it is and how to install it without meeting a name that no longer exists or a claim that is no longer true; the four programs in `tools/` are documented where a reader looks (README) with one line each saying what they measure or do and the command that runs them; the installers' current behaviour — the ephemeral-source refusal, the read-only doctor, and the reconcile that reports renamed-vs-dropped and removes only under `--prune` — is described as it actually behaves, verified by running each against a FIXTURE farm; and the aggregate selftest exits 0.
cites:
  - "operator 2026-09-15 — update the repo, the README and the install scripts"
  - "backlog:20260808-0700 and 20260911-0640 — the installer work this documents"
---
## Scope

The repo's own front door is the last thing this chain of runs has not caught up with.

- **README.** `tz1` already replaced its false claim about the old slash commands. Read what is there
  now and make the whole document true for the system as it is: five harnesses in the aggregate (not
  four), the installers' real behaviour, the record's shape. Do not inflate — remove a sentence rather
  than decorate it.
- **`tools/` is undocumented and nothing points at it.** Four programs live there and a reader cannot
  discover them: `agent-budget.mjs` (per-agent context fill measured from transcripts, the rolling
  five-hour total, and the exact `resetsAt` from the harness's own `quotaLimits`),
  `collect-milestone.sh` (collection in a throwaway worktree + fast-forward under the write-lock),
  `fleet-watch.mjs` (the orchestrator's watcher, with R4's both-clocks rule),
  `migrate-legacy-orch-artifacts.mjs` (the one-time migration `tz3` ran). One line each and the command
  that runs it. Each file's header already carries the long version — point at it, do not duplicate it.
- **The installers.** They are done and merged; your job is to describe them accurately and to PROVE
  the description by running them against a fixture farm (never the operator's real
  `~/.claude/skills` — `farm-guard-selftest.mjs`'s C13 shows the pattern). Cover: the refusal to link
  from an ephemeral source, `--check` / `-Check`, the reconcile report's renamed-vs-dropped
  distinction, and that nothing is removed without `--prune`.
- If a claim in `README.md`, `docs/feature-catalog.md` or `docs/farm-contract.md` cannot be verified by
  running something, either verify it or delete it. This repo has been burned twice by documents that
  promised behaviour nobody had checked.

## Out of scope

- `.safe/` in any form (the orchestrator sweeps the record's prose through `safe-write`).
- Anything under `skills/` — `tz1`…`tz3` own that surface and it is collected.
- The dated records under `docs/handoffs/`, `docs/rfcs/`, `docs/audits/` — `tz4` finished them.
- New features. If the README cannot describe something because it does not exist, say nothing rather
  than describing a plan.

## Expected coordination

None — `tz5` and `tz6` touch the bins and the panel, not your files. If you find a tool whose header
contradicts its behaviour, fix the DOC and file a ticket against the tool rather than changing it.
