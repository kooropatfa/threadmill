# Meta-issue — durable capture must be AUTOMATIC and ALWAYS, not on-request

Status: absorbed into SKILL.md contract (2026-08-08, run `comprehensive-repair`, milestone rc4).

Date: 2026-07-04. Raised by: Marek (user directive, emphatic). Severity: **process defect**, higher
leverage than the bootstrap bug it was discovered alongside. This document is a companion to
`2026-07-04-bootstrap-agents-safedir.md`; the bug is the example, this is the pattern.

## The directive (verbatim intent)

> Everything you produce — the bug writeup, the Artifact, findings pulled from memory, the audit,
> the reasoning — must be written into the handoff and into the repo. Always. Automatically. With
> special care. Not only when I ask for it.

The user had to **explicitly instruct** the agent to move a discovered bug into a durable PR, to
include the Artifact, and to carry over the relevant memory context. That instruction should never
have been necessary: the durable record is the whole point of Threadmill's safe/handoff layer, and
it was treated as an optional, ask-first extra.

## Why this matters (the failure it prevents)

Threadmill's entire value proposition is that work becomes **persistent and shareable** instead of
being stranded in one chat window that disappears when the session closes (see the skill's own
"safe is the durable, git-backed record" framing). A discovery that lives only in the transcript —
a confirmed bug, an audit result, a decision, a non-obvious insight surfaced from memory — is
exactly the thing that is lost on `/clear`, on a crash, on an account switch, on the user simply
walking away. The user's memory `feedback_always_local_copy_besides_ledger` already codifies this
for the familyhub project ("every result — confer/research/decision — save to a local repo file
INDEPENDENT of the Ledger/safe"). This meta-issue asks Threadmill to make it a **tool-level default**,
not a per-project convention the user has to re-teach every session.

## What "automatic and always" should mean in the skill

When an agent (Threadmill or Peasant) produces any of the following, it MUST write it to the durable
tier **without being asked**, as part of the same step that produced it — not as a closing
afterthought, not gated behind a "should I save this?" prompt:

1. **A confirmed bug / defect** (in the project OR in the tooling itself) → a `docs/bugs/` entry (or
   the project's equivalent) + a line in the run handoff's `## Review & backlog` section, AND — when
   it is a tooling bug — a PR against the tool's own repo. The agent opens it; a human lands it.
2. **An audit / research / analysis result** (e.g. a workflow's synthesis) → committed as a file, not
   left in a `/tmp` task output that a `/clear` evaporates. The transcript is not a record.
3. **An Artifact** produced for the user → its source file committed to the repo alongside the
   handoff (the Artifact URL is ephemeral relative to git; the HTML source is the durable copy).
   This matches the user memory `feedback_important_docs_as_artifacts` (md source in repo stays as
   the source of truth behind the Artifact).
4. **Context pulled from memory** that shaped a decision → surfaced in the handoff/decision record so
   the next session doesn't have to re-derive it (and so a reader without that memory understands
   the "why").
5. **A decision or a non-obvious insight** → the handoff + (for durable project knowledge) a Brain
   capture PR.

The discipline already half-exists — `resume.next_step` must always be true, the handoff is the
resume contract, the safety-fold folds state on a cadence. The gap is that **content the agent
generates for the user** (bug reports, artifacts, audit outputs, memory-derived rationale) is not
treated with the same "write it durably, now, automatically" reflex as the coordination state.

## Concrete asks for the Threadmill skill

- **SKILL.md / references/handoffs.md:** add an explicit rule under the autonomy/handoff contract:
  *"Durable-capture reflex: any bug, audit result, Artifact, memory-derived rationale, or decision
  the agent produces is written to the durable tier (repo file + handoff entry, and a tool-repo PR
  for tooling bugs) in the same step that produces it — automatically, never gated behind an
  ask-first prompt. The transcript and `/tmp` are not records."*
- **Self-remediation section:** a discovered **tooling** bug should already be first-class (it is:
  "an agent fixes everything it detects … a contract gap → propose a SKILL/references change as a
  human-escalation"). Extend it: the escalation for a tooling bug is a **PR against the tool repo
  with the writeup + fix + regression test**, not just a `human-escalations/` note — and the agent
  does this without waiting to be told.
- **End-of-run / save rituals:** when writing the handoff (`/threadmill-save`, safety-fold), sweep
  for user-facing artifacts produced this session that are NOT yet committed, and commit them.

## Absorbed — what landed, and where (2026-08-08)

All three concrete asks above are now contract text in `skills/threadmill/SKILL.md`; this document
stays as the rationale and the evidence, not as an open ticket.

- **Autonomy contract, item 7 — "Durable-capture reflex — automatic, always, never ask-first."**
  Carries the rule verbatim in intent, including *"the transcript and `/tmp` are not records"*, and
  extends it with the lesson below: a path in a report is not a record either.
- **Autonomy contract, "End-of-run / save sweep."** The handoff-writing sweep for uncommitted
  user-facing artifacts, with the scr runbook's Step 1.5 audit (`bin/scr-audit.mjs`) named as its
  machine check — ephemeral-only content with no committed distillate is a WARN that clears only
  with `--force --reason`.
- **Self-remediation, branch 1.** A tooling bug now escalates as **a PR against the tool's own repo
  with the writeup + the fix + a regression test**, not only a `human-escalations/` note.
- `skills/threadmill/references/handoffs.md` §12.5 cross-references the same reflex from the
  handoff side (prose-only, no duplication of the rule).

### Evidence from the run that absorbed it

The `comprehensive-repair` run reproduced this defect three ways in a single night — the pattern is
not hypothetical:

1. **Uncommitted work dies; committed work does not.** Five of six W1 peasants died to API faults or
   the harness watchdog. Those that had committed lost nothing; two died holding uncommitted work and
   had to be told "commit what exists" before "continue" on revival.
2. **A path in a report is not a record.** Peasant rg4 produced a verified patch block and reported
   its path in its own session scratchpad. That scratchpad was unreachable from the orchestrator's
   session, so the artifact had to be re-requested as inline text — the work existed, the record did
   not.
3. **The 2026-07-05 precedent.** Eight architectural fixes from a cross-model review existed only in
   a `/tmp` transcript and in live context; a `/clear` would have destroyed all eight.

## Traceability — where this was discovered

- The bug: `bootstrap-agents.mjs` half-migrated dead-end (`2026-07-04-bootstrap-agents-safedir.md`).
- The audit that confirmed it: `2026-07-04-bootstrap-agents-safedir-audit.json` (12-bin audit,
  15 agents, adversarial verify).
- The Artifact: `2026-07-04-bootstrap-agents-safedir.html` (now committed here, not only published).
- The user directive that this whole capture had to be *requested* rather than being automatic — is
  itself the evidence for this meta-issue.
