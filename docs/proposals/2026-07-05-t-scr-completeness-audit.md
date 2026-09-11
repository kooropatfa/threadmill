# Proposal: `/t-scr` completeness audit — stop losing context on `/clear`

**Status:** implemented — by run `comprehensive-repair` (ra3, milestone `scr-audit-bin`): the audit
bin landed as `skills/threadmill/bin/scr-audit.mjs` (canonical invocation per decision 0901:
`node ~/.claude/skills/threadmill/bin/scr-audit.mjs`), with the confer-locked severity split
(consensus a600899): structural checks are non-forceable; heuristic checks accept
`--force --reason`, every bypass appending one JSON line to the single log `.safe/scr-audit.jsonl`.
The Step 1.5 runbook wiring in `skills/threadmill-save/SKILL.md` lands via milestone ra4. PR #22
closes at integration of this run.
**Author:** claude (planner, familyhub analytics-finance run)
**Requested by:** Marek — repeatedly, after `/t-scr` again nearly lost the confer record
**Related:** already-captured meta-issue "durable-capture" (see commit `docs(bugs): capture the
bootstrap-agents safe-dir bug + durable-capture meta-issue`)

## The problem (concrete, happened 2026-07-05)

`/t-scr` (save→clear→resume) relies on the agent **manually deciding** what to write to the safe:
"Write everything /threadmill-resume will look for". There is **no automated verification that the
write is actually complete** before the irreversible `/clear`.

Real failure this run: the confer record (`.safe/planning/confer/<id>.md`) was committed as an
**empty skeleton** — `--render-record` produced the frontmatter + section headers ("_Fill from the
agreed solution_"), but the agent never filled the prose. 8 architectural fixes from a GPT-5.5
cross-model review lived ONLY in the ephemeral `/tmp` transcript (dies with the machine) and,
partially, in the agent's live context (dies with `/clear`). `/t-scr` would have cleared and the
rationale for 8 P0/P1 fixes would have been **permanently lost** — the plan would still list the
fixes but nobody would know *why*.

It was caught ONLY because the user asked "does /t-scr save everything from every source?". That
is the bug: **completeness depends on the agent remembering to be complete, and on the user
double-checking.** Both are unreliable. The user has flagged this repeatedly ("ile razy będę
mówił że miałeś to poprawić").

## Root cause

`/t-scr` is a *manual* externalization ritual with a *manual* verify step ("Re-read your handoff
as if you have zero memory — could you name every worktree..."). There is:
- no enumeration of ALL durable sinks that SHOULD have content,
- no detection of skeleton/placeholder files (a rendered-but-unfilled record passes today),
- no detection of scratchpad/`$TMPDIR` artifacts that exist ONLY ephemerally,
- no hard gate that blocks `/clear` when a sink is empty/stale/placeholder.

The existing "Pre-write checklist" is prose guidance, not an enforced check.

## Proposed fix — an audit that gates `/clear`

Add a **Step 1.5 — completeness audit** to `skills/threadmill-save/SKILL.md`, and a helper
`bin/scr-audit.mjs` that the runbook calls BEFORE telling the user to `/clear`. The audit:

1. **Enumerate durable sinks and assert non-empty/non-placeholder:**
   - `docs/handoffs/<date>-<slug>.md` — exists, has `## STATUS` + a concrete `Next step` line
     (not "TODO"/"vague summary").
   - `agents/<id>.json` `resume.next_step` — set, agrees with handoff Next step.
   - `<safe>/checklist.md` — invoker's section exists, has an unchecked next box.
   - **Every `<safe>/**/*.md` staged this session** — grep for skeleton markers
     (`_Fill from`, `_(point → chosen`, `TODO`, `<placeholder>`, `_(...)_`) and FAIL if found.
     This alone would have caught the empty confer record.

2. **Detect ephemeral-only content:**
   - `ls` scratchpad / `$TMPDIR` and the off-git beats dir (`/tmp/claude/ledger/.../`); for each
     file, check whether its *content* (or a durable distillate of it) exists somewhere committed.
     Confer transcripts, scratchpad drafts, prompt files → warn + require an explicit
     "distillate-committed" acknowledgement per file, or list them so the agent folds them in.

3. **Cross-check counts:** milestone/artifact/record counts in scratchpad vs safe (this run:
   24 vs 24 milestones — good; but 7 vs 10 artifacts — the safe had MORE, which is fine, but a
   scratchpad file with NO safe counterpart is the red flag to surface).

4. **Hard gate:** the runbook must NOT print the "type /clear now" instruction until
   `scr-audit.mjs` exits 0. On any FAIL, print the specific missing/empty/placeholder sink and
   refuse. A WARN (ephemeral content) requires explicit per-item acknowledgement.

## Why this is the right shape

- It moves completeness from "agent remembers" to "tool enforces" — the same philosophy as the
  bootstrap parser lint and the confer output schema (machine-checked, not vibes).
- The skeleton-marker grep is trivial and would have caught THIS run's bug with zero agent
  judgement.
- It respects the existing contract (same 3 files + safe) — it only ADDS a gate, changes nothing
  about resume.

## Out of scope
- Auto-writing the handoff (the agent still authors the distillate — the audit only verifies it).
- Auto-merging this PR (human merges; this is a draft).
- Changing `/threadmill-resume` (read side unchanged).

## Suggested implementation surface
- `skills/threadmill-save/SKILL.md`: new "Step 1.5 — completeness audit (gates /clear)" section.
- `bin/scr-audit.mjs`: the checks above; exit 0/1 + human-readable FAIL/WARN report.
- `skills/threadmill/references/handoffs.md`: note the skeleton-marker convention so records are
  never committed as placeholders.

---

Meta note (self-improvement, per the user's standing ask): this proposal itself is the mechanism
`m-meta-3` describes — a skill flaw observed during a run becomes a draft PR to the owning repo,
opened by the agent, merged by a human. Filed also to the muzg-knowledge brain.
