---
id: ca4
slug: claude-round-live-proof
area: confer-adapter
depends_on:
  - ca1
owns:
  - docs/confer/**
done_when: `docs/confer/` carries one committed proof record naming the installed Claude CLI version, the exact `claude -p` invocation, and either the captured envelope plus the `--extract-reply` output and the confer id of a completed `--with claude` round (outcome PROVEN) or the verbatim error, exit code and envelope that stopped it (outcome BLOCKED).
cites:
  - "§7.9 — #37's Claude adapter happy path, never exercised against a live model (HTTP 429)"
  - "§3.4 — #37's second verification gap: the live model call hit 429, so the adapter's happy path was never proven"
  - "§4.5 — a harness that exports the mask proves nothing; evidence must walk the real path"
  - "decision:1503"
  - "decision:1800"
---
## Scope
Settle the promotion fork with evidence, cheapest probe first: capture one real `claude -p --output-format json --json-schema` envelope and confirm `--extract-reply` normalises it, then run one short `--with claude` Auto round to consensus. Commit the record under `docs/confer/` — invocation, CLI version, exit codes, envelope, normalised reply, confer id, or the verbatim blocker. One retry maximum; a quota block is a recorded outcome, not a failure.

- **Two artefacts, one milestone, in this order.** (1) The probe answers the one unverified claim
  everything else rests on (queued in decision 1800 and the inventory artifact's UNVERIFIED list) —
  that a schema-validated reply arrives under the envelope key
  `structured_output`. (2) The round proves the loop (append → foreign call → extract → scribe →
  judge). If (1) fails, (2) is not attempted and the record says so.
- **Invoke the worktree's own bin.** Verified: `~/.claude/skills/threadmill` is a symlink to the main
  clone, so `~/.claude/...` on a run-branch worktree executes `main`'s bin (decision 1503: the run's
  base is `planning/open-pr-audit`). Use
  `$THREADMILL_SKILL_ROOT` pointing at this worktree — #37's own rewrite exists for this.
- **Quota discipline is part of the deliverable.** One retry on a 429/limit, then stop and record
  BLOCKED with the verbatim envelope. A second attempt gathers no new evidence.
- **A real subject, not a smoke prompt.** Confer something this area actually owes — decision 1800
  or the verification inventory — so the round is a genuine turn exchange rather than a ping.
- The record is what ca2 and ca3 read: ca2 pins the envelope as a fixture, ca3 writes the label the
  outcome earns. Both outcomes are legal (decision 1800); neither is a failure of this milestone.
- Also capture, cheaply, whether the `opus|sonnet|haiku|fable` aliases the adapter offers are accepted
  (`--help` documents three of the four by example; `haiku` is #37's assertion alone).

## Out of scope
- promoting #37 to `main` — the human's call afterwards, `promote: ask-each-time`
- editing `safe-selftest.mjs` (ca2's file) or any confer doc (ca3's files)
- changing `confer.mjs` to fit whatever the envelope turns out to be — a mismatch is a **finding**
  recorded here and handed to ca2/ca3, not a silent adapter rewrite
- retrying past one attempt, or trying a second account/model family to dodge a limit
- proving the codex or agy adapters — both already verified (§3.4, protocol doc)
- writing the confer's own durable outcome record anywhere but where the protocol puts it
  (`safe-write.mjs --stage` into `.safe/confer/`, single-writer)

## Expected coordination
- depends on **ca1**: the adapter must be merged and runnable (post-#43) before any live call.
- ca2 depends on this milestone's captured envelope; ca3 depends on its PROVEN/BLOCKED verdict for the
  label it writes. Publish the outcome as soon as it is committed rather than at milestone end.
- decision 1800 records the fork; this milestone is the half that resolves it with evidence.
- if BLOCKED, open a backlog entry with `tracked_by:` naming this milestone — never `fixed_by:`.
