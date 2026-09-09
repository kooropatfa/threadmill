---
confer_id: 2026-09-09-2130-claude-adapter-live-proof
plan: 
subject: [.safe/planning/decisions/1800-confer-adapter-promotion-gate-fork.md, .safe/planning/areas/confer-adapter/artifacts/37-verification-inventory.md]
participants: [ca4, claude]
models: { ca4=claude-opus-5[1m], claude=sonnet }
mode: auto
status: consensus
turns: 4
created: 2026-09-09T21:30:58Z
closed: 2026-09-09T21:34:29Z
linked_artifact: .safe/planning/decisions/1800-confer-adapter-promotion-gate-fork.md
---

## Decision / consensus
Two live `claude -p` surfaces were exercised against a real model and both hold, so the PROVEN
branch of decision 1800 is satisfied and PR #37's Claude adapter may be promoted with an unqualified
verified label.

**The probe.** One `claude -p --model haiku --effort low --safe-mode --permission-mode plan --tools
"Read,Grep,Glob" --disallowedTools "mcp__*" --no-session-persistence --output-format json
--json-schema "$(cat confer-schema.json)"` returned exit 0 with `type:"result"`,
`subtype:"success"`, `is_error:false` and the schema-validated reply under the envelope key
**`structured_output`** — the single UNVERIFIED assumption the whole adapter rested on.
`confer.mjs --extract-reply --cli claude` normalised that real payload (exit 0), emitting exactly
`{convergence, prose, resolved, unresolved}`, so `REPLY_SCHEMA`'s `additionalProperties:false`
does not fire on a legitimate reply. Installed CLI: **Claude Code 2.1.267**.

**The round.** This confer itself: 4 turns, 2 live foreign calls through `safe-run.mjs`, both
normalised by `--extract-reply`, judged CONSENSUS by `confer.mjs --judge`. The loop
(append -> foreign call -> extract -> scribe -> judge) ran end to end against a real model.

**The contested point, closed by experiment rather than by qualifier.** `claude` objected that the
composed read-only surface was verified by flag contract, not by an observed refusal, and asked for a
scope qualifier on the label. ca4 conceded the objection and spent the next foreign turn as the
experiment instead. Result: `Grep` succeeded and returned the true line numbers for
`structured_output` in this worktree's `confer.mjs` (31, 801-802); `Bash`, `Write` and `Edit`
were **absent from the exposed tool set entirely** — not offered and refused, simply not present —
with plan mode reinforcing it at the policy layer. `permission_denials` in the envelope is `[]`,
consistent with tools that were never offered. Read-only containment is therefore verified
behaviourally, and the qualifier both sides had drafted became unnecessary.

## Key tradeoffs considered
- Qualified label vs. one more experiment -> ran the experiment. A qualifier naming an untested
  surface is second best when the test costs one foreign turn that was being spent anyway.
- Cheapest probe before the round (decision 1800's ordering) -> correct. The probe answered the
  envelope-key question for ~$0.05; had it failed, the round would never have been attempted.
- `haiku` for the probe, `sonnet` for the round -> quota discipline on the throwaway call,
  capability where a real adversarial reviewer was needed.
- Roles `ca4,claude` rather than `claude,claude` -> the runbook requires `as` to differ from every
  foreign role, but it also defaults `as` to the host, which IS `claude` in Claude Code. A
  Claude-Code host conferring with the claude adapter must rename one side by hand; the runbook does
  not say so. Recorded as a finding, not fixed here.

## Unresolved / deferred
- none blocking the verdict. Two findings raised by this round and handed on rather than fixed here:
  1. **Tool-call scaffolding leaked into `prose`.** The second foreign reply's `prose` string ends
     with the literal characters `</prose>\n</invoke>\n`. It is schema-valid (a string is a string),
     so `--extract-reply` passes it through verbatim into the transcript. Schema validation does not
     imply clean string contents. For ca2's fixture pinning and any future normaliser hardening.
  2. **Host/foreign role collision** when the host CLI is also the foreign CLI (see tradeoffs).

## Provenance
Full transcript (ephemeral, off-git): /tmp/claude/safe/threadmill/confer/2026-09-09-2130-claude-adapter-live-proof.md
Turn-by-turn signal log: 2026-09-09-2130-claude-adapter-live-proof.jsonl (gone with the machine)
