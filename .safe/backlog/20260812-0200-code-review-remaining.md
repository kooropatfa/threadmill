---
id: 20260812-0200-code-review-remaining
title: "Eleven remaining findings from the 2026-08-12 high-effort code review"
status: fixed
type: defect
priority: medium
created: 2026-08-12T02:00:00Z
updated: 2026-09-11T08:33:32Z
tracked_by: "cs1, cs4, cs6, cs7, cs8"
fixed_by: "cs1, cs4, cs6, cs7, cs8"
triaged: "2026-09-11 · run clear-the-shelf wave 0 · re-checked on main@34a850f"
triage_evidence: "Split by owner: S91 --check-traktor assertion → cs1; safe-write's reconcile ownPaths replay, migrate write-lock orphan and legacy-MIRROR hint → cs8 (wave 2, after cs1 releases safe-write.mjs); the proposals-doc invocation → cs4; the purge allowlist → cs6; panel-metrics `estimated`, safe-beat hasFillSignal contract, safe-beat AGENT_ID=traktor, save-baton wording, run-level fill alert → cs7. Each owner re-verifies its items first; an item already fixed is closed with the commit that fixed it."
---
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

## Partial — cs6, run clear-the-shelf (2026-09-11T06:25:36Z)

**Item closed by `cs6`** (commit `eeb8076`, collected at `f14a160`): the `docs/traktor-purge-allowlist.md` item. Both rr5-falsified assertions corrected, and cs6 re-verified each load-bearing claim empirically rather than trusting the prose — `--check-traktor` really exits 2 with `unknown arg`; the panel's `~/.claude/skills/traktor/bin` probe is gone (only the rr5 comment at `threadmill-panel.mjs:102` remains); both cited commits exist with matching subjects; the two CSS aliases are present as unreferenced zero-cost aliases; `git grep -l -i traktor -- skills/` = 26 files as the file claims. Other items remain with cs1 (S91), cs7 (the five fill-chain findings) and cs8 (three safe-write correctness items).

## Partial — cs4, run clear-the-shelf (2026-09-11T06:25:58Z)

**Item closed by `cs4`** (commit `a0b2c51`, collected at `802fb9e`): `docs/proposals/2026-07-05-t-scr-completeness-audit.md` no longer gives the canonical invocation under the deleted `skills/traktor` path (that path is ENOENT; following it yielded ERR_MODULE_NOT_FOUND, which read like a structural FAIL of the gate that guards `/clear`). Pinned by `T20`. Remaining items: cs1 (S91), cs7 (five fill-chain findings), cs8 (three safe-write correctness items).

## Partial — cs1, run clear-the-shelf (2026-09-11T07:15:04Z)

**Item closed by `cs1`** (`be4c11e`, collected at `b9cbe27`): the alias assertion that compared `--check-threadmill` to itself now asserts what `--check-traktor` actually does. **Correction to this ticket's own text, from cs1:** the item is filed as "S91's alias assertion" but the assertion lives in **S87** — the ticket named the wrong id. Proof is discriminating rather than red→green (an assertion repair): against a scratch copy of `safe-beat.mjs` with the deleted alias re-added, `--check-traktor` answers exit 5; against the real bin it is exit 2 `unknown arg`. The old leg passed in both worlds, which is exactly why it was worthless. Remaining items: cs8's three safe-write correctness items.

## Partial — cs7, run clear-the-shelf (2026-09-11T07:15:13Z)

**All five fill-chain items closed by `cs7`**, collected at `b9cbe27`: (1) `estimated` survives writer→row→render (`6befb8f`, `7cdbeee`, and `12d38b9` — the fixture that let the bug survive is now written by production, not by hand, which is why the old panel-selftest was green on broken code); (2) the `hasFillSignal` contradiction (`0ea13ca` + `c503105`); (3) `safe-beat` refuses `AGENT_ID=traktor` exactly as safe-write does (`d11c11e` — verified on the collected tree: it prints the refusal and exits non-zero); (4) the save baton and `--broadcast-save` now deliver the SAME `/threadmill-scr` instruction (`0f05fa9` — the pre-fix failure printed the defect verbatim, two contradictory instructions in one inbox); (5) the run-level fill alert reaches the operator for an unfetched or stopped run (`1a8a218`). panel-selftest 82 → 90. **The decision cs7 took on (2), recorded because it changed a contract, not just code:** the GATE is the truth and the "every beat grows the series" promise is what changed — a no-signal report writes `{context_fill: 0, estimated: true}`, which decision 1404 makes UNKNOWN at every consumer, so a series of only no-signal points renders identically to an empty one while costing a Node start per beat per agent. Unknown is the ABSENCE of a point, not a zero. `safe-beat.mjs` and `SKILL.md` now agree; `references/peasant-comms.md` is the fourth statement and is threaded for the doc-reconciliation milestone. **Remaining in this ticket: cs8's three safe-write correctness items.**

## Resolution — cs1, cs4, cs6, cs7, cs8, run clear-the-shelf (2026-09-11T08:33:32Z)

**All eleven findings closed** — the last three by `cs8` (`f57b8d9` + `66dc9e4`), collected at `ab7ac82`: (1) `ownPaths` is now the union of the original paths and every re-run's, so a second reconcile cannot replay a thread message into a durable thread — pinned by `S107-cs8`, red-before "got 2, want 1"; (2) the migrate path re-points `writeLockDir` from what is actually on disk before every `die()` after the move — `S108-cs8`, red-before: the lock left behind at `.safe/.write-lock`; (3) the legacy-record error names the file it found the old key in, and `--run --migrate-orch-key` re-keys the run MIRROR too, printing ALREADY-MIGRATED only when both are clean — `S109-cs8`. Red-before measured per item by reverting only that item in scratch clones: exactly one scenario fails each time. `S102-cs1` leg 4 (the opener's idempotency, which depends on `reconcileJson`) stays green.

Ownership of the eleven, for the record: `cs1` the S87 alias assertion (filed as "S91"); `cs4` the proposals-doc invocation; `cs6` the purge allowlist; `cs7` the five fill-chain findings; `cs8` the three safe-write items. Each partial is documented above in its own section.
