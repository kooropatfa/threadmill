---
id: 20260911-1720-run-open-archives-a-predecessor-whose-member-was-never-launched
title: "`--run --open` archives a predecessor whose member is still `idle` (seeded, never launched) — TERMINAL_STATUS answers 'nothing to SAVE', which is not 'the run is over'"
status: open
tracked_by: "unassigned"
type: defect
priority: low
created: 2026-09-11T16:48:16Z
updated: 2026-09-11T16:48:16Z
origin: "run:clear-the-shelf · cs14, found by the run's pr_gate /code-review; the fix cs14 wrote was REVERTED at cs14's own independent re-review because it overturned a recorded decision"
cites: ["thread:2026-09-11-0146-cs10-asks-cs1-run-opener-shape", "backlog:20260911-1120-a-reused-record-still-records-the-finished-runs-base-branch", "decision:0403"]
---
id: bk-run-open-archives-a-predecessor-whose-member-was-never-launched
slug: run-open-archives-a-predecessor-whose-member-was-never-launched

scope: >
  `mutRunOpen` gate (1) in skills/threadmill/bin/safe-write.mjs refuses while any `agents/*.json` is
  non-terminal, asking `TERMINAL_STATUS` = {done, merged, abandoned, idle}. That set answers
  decision 0403's question — which statuses hold nothing live to SAVE — and `idle` is in it because
  an unlaunched member has nothing to save. It is also the status bootstrap SEEDS. So between waves
  every later member reads `idle`, and a predecessor in that state is archived (blob-preserving)
  and its run.json replaced without a word, even though its wave-2 members never ran. cs2's
  display band `I` (S85e-cs2, thread 2026-09-11-0148) already recognises this member class
  elsewhere in the protocol: never-launched is its own state, neither alive nor finished.

why_this_is_a_ticket_and_not_a_fix: >
  cs1 enumerated the opener's contract status-by-status when cs10 asked for it —
  ".safe/threads/2026-09-11-0146-cs10-asks-cs1-run-opener-shape.md", cs1 @ 2026-09-11T06:15:24Z:
  "(3) REFUSES, never warns, in BOTH directions: (a) any agents/*.json non-terminal (reusing the
  existing TERMINAL_STATUS set done/merged/abandoned/idle — a LIVE run is never displaced)".
  cs10 published that verbatim into docs/rfcs/2026-09-11-subtree-scoped-safe.md 2.6, where it feeds
  a live operator escalation, and cs1 wrote the rationale into the code itself: "reused here rather
  than restated, because a second list of statuses is a second truth about who is alive."
  cs14 landed a narrowing (af222cb, with S102c-cs14) and then REVERTED it at its own independent
  re-review: narrowing `idle` for the archive case creates exactly the second truth cs1 argued
  against, was pinned only by the scenario the same commit authored, and installs a refusal with no
  sanctioned exit on a CROSS_MACHINE_CRITICAL mode — flipping the member to `abandoned` needs a
  write on the PREDECESSOR's base_branch, which is the dead end backlog 20260911-1120 exists to
  resolve, and safe-write.mjs's own escape hint ("refused while any agent is live") would become
  false for a member that was never live. Whoever owns the opener decides this, not the finisher.

repro: >
  The fixture is written and was green against the reverted-away fix — recover it from af222cb:
  `git show af222cb -- skills/threadmill/bin/safe-selftest.mjs`. In short:
  `cs1Repo("open-idle", { seed: (repo) => cs1PrevRun(repo, { statuses: ["done", "idle"] }) })`, then
  `--run --open cs1` as AGENT_ID=threadmill. Today it exits 0 and archives the predecessor. The
  fixture's opposite legs are the ones any fix must keep: `["done","abandoned"]` still opens (a
  member ended by decision), and a FRESH record (no run.json — nothing is moved and its seeded
  members ARE the run being opened, S102-cs1 leg 7) still opens with every member `idle`.

proposed_fix: >
  Any of these, the owner's call — NOT the bare narrowing cs14 tried:
  (1) leave the behaviour and document it: the opener archives a predecessor with unlaunched
      members by design, said in references/launch-modes.md and safe-protocol.md, since the archive
      is blob-preserving and predecessor_runs keeps the chain — nothing is lost, only moved;
  (2) narrow it AND give it an exit: an explicit opt-in flag on `--open` that retires
      seeded-never-launched members as part of the open, plus a corrected hint at safe-write.mjs's
      base_branch die (:465-469), plus both reference docs, plus a scenario for the exit itself;
  (3) reuse cs2's launch EVIDENCE ladder (S85e-cs2: run.json `waves.launched`, the three clocks, a
      beacon past the seed `booting` phase) so the opener distinguishes never-launched from
      finished without a second status list at all — one definition, asked a different question.

out_of_scope: >
  `TERMINAL_STATUS` itself and `--broadcast-save`'s live set (decision 0403) — unchanged either way.
