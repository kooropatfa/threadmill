id: bk-code-review-remaining
slug: code-review-remaining-findings
scope: The high-effort correctness review of the run branch returned 15 findings. The four HIGH
  ones were fixed before the PR (exit-handler order, whole-index commit, the beat-tier half that
  was still missing, the blocking spawn on the panel hot path). These eleven remain.
owns: []
done_when: Each item below is either fixed with a pinning test, or closed with a recorded reason.
Remaining, roughly by value:
  - panel-metrics series rows drop the `estimated` flag, so decision 1404's "an estimated zero is
    UNKNOWN" is inert on real data: an agent at 96% that gets one --report without --fill renders a
    confident 0% and its CRIT alert disappears. panel-selftest passes only because the fixture
    hand-writes a shape production never emits. HIGHEST VALUE of the remainder.
  - safe-beat's new hasFillSignal gate contradicts three live contract statements (its own comment,
    SKILL.md, peasant-comms.md) that still promise every beat grows the series. Either the gate
    documents itself in those three places or the contract changes. My change, my debt.
  - safe-beat still accepts AGENT_ID=traktor while safe-write hard-refuses it: a session on the old
    id keeps a fresh beat file (so the panel reads a live orchestrator) while every git-tier write
    it attempts dies.
  - ownPaths is not refreshed after a reconcile re-run, so a second reconcile can replay a thread
    message into a durable thread.
  - the legacy-record hard error names a migration that cannot fix a legacy MIRROR (--migrate-orch-key
    only rewrites <safe>/run.json), so pasting the command prints ALREADY-MIGRATED and the next --run
    dies identically.
  - S91's alias assertion in safe-selftest compares --check-threadmill to itself; --check-traktor
    now falls into die("unknown arg") → exit 2 on a peasant beat loop, unasserted.
  - docs/proposals/2026-07-05-t-scr-completeness-audit.md gives the canonical scr-audit invocation
    under the deleted skills/traktor path — following it yields ERR_MODULE_NOT_FOUND, which reads
    like a structural FAIL of the gate that guards /clear.
  - docs/traktor-purge-allowlist.md asserts two things rr5 falsified (--check-traktor as a live
    alias; the panel probing the traktor bin path). A future purge audit trusts this file.
  - the migrate path can orphan the write-lock: writeLockDir is re-pointed only after the git mv,
    so a die() in between releases the pre-move path and the real lock waits out the 120s breaker.
  - the per-Peasant save baton delivers a chat-worded fast-lane line while --broadcast-save writes
    the /threadmill-scr form — the same operator intent, two contradictory instructions in one inbox.
  - the run-level fill alert cannot render for a run whose detail was never fetched, and completed
    or dead sections are collapsed by default — so a >=95% agent in a stopped run never raises it.
Provenance: /code-review at high effort, 2026-08-12, over repair/comprehensive vs gh/main.
