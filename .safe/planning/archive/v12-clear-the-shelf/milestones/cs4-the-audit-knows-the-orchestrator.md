---
id: cs4
slug: the-audit-knows-the-orchestrator
area: handoff-integrity
depends_on: []
owns:
  - skills/threadmill/bin/scr-audit.mjs
  - skills/threadmill/references/handoffs.md
  - docs/proposals/2026-07-05-t-scr-completeness-audit.md
done_when: scr-audit run as the orchestrator (no agent file, no checklist section) passes on a complete handoff plus run.json resume state, while a Peasant save still fails on a missing agent file or checklist section; the Filesystem-context check can be run on any handoff — including a run-complete one — and handoffs.md's end-of-run step names that invocation; the proposals doc's canonical scr-audit invocation resolves — each pinned by a scr-audit --selftest case that is red against main@34a850f.
cites:
  - "backlog:20260811-0200-scr-audit-assumes-the-saver-is-a-peasant"
  - "backlog:20260911-1110-run-complete-handoff-skipped-filesystem-context"
  - "backlog:20260812-0200-code-review-remaining — the proposals-doc invocation item only"
---
## Scope

The completeness audit guards `/clear`, and it cannot pass an orchestrator — nor does anything audit
the one handoff a cold successor reads first.

- **The orchestrator's save.** `scr-audit.mjs` structurally requires `agents/<id>.json` with
  `resume.next_step` and a checklist section named for the agent. An orchestrator has neither; its
  run-level resume state is `run.json`. Give it a role-aware path that holds the orchestrator to the
  run-level record — and keep the Peasant checks exactly as strict.
- **The run-complete handoff.** `close-the-books`' final handoff shipped without `## Filesystem
  context` and the next resume ran with its repo-anchor guard switched off. Make the fs-context check
  runnable on any handoff, and name it in `references/handoffs.md`'s end-of-run step.
- **The proposals doc** still gives the canonical invocation under the deleted `skills/traktor` path —
  following it yields ERR_MODULE_NOT_FOUND, which reads like a structural FAIL of the gate.

Re-verify each repro FIRST.

## Out of scope

- The ephemeral-only heuristic, the severity split and the `--force --reason` bypass log.
- Rewriting historical handoffs.
- Consolidating scr-audit's `.agent-session.md` identity parse into `lib/` — cs8's, in wave 2.
- `handoffs.md`'s branch-model pointer (cb7 settled it) — do not reword it.

## Expected coordination

None required. scr-audit has its own `--selftest`; add cases there.
