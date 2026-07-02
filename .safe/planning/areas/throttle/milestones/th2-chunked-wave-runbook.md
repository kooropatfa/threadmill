---
id: th2
slug: chunked-wave-runbook
owns:
  - skills/threadmill/references/launch-modes.md
  - skills/threadmill-resume/SKILL.md
depends_on: ["th1"]
done_when: "A dry-run of the rewritten launch-modes.md wave runbook against a 6-milestone DAG with max_parallel 3 never exceeds 3 concurrently-launched Peasants in either Manual or Auto mode, and the threadmill-resume successor path re-dispatches dead Peasants slot-neutrally without launching past the cap."
---
## Scope
Rewrite the launch-modes.md wave runbook (steps 1–3) as a capped top-up loop: ready set = `idle` agents whose `depends_on` are all `done` (composed with the gate area's approval check), ordered by natural-sorted id (decision 0702); each launch event starts min(cap − running, |ready|); Manual mode prints only that many paste-blocks. Add invariants: "queued (cap)" is healthy, never deadlock; running == 0 with a non-empty queue ⇒ launch now. threadmill-resume: successor re-reads `waves.max_parallel` (absent → unlimited); reviving a dead launched Peasant is slot-neutral.

## Out of scope
- The knob/schema documentation itself (th1)
- Approval-gate mechanics at launch — the gate area owns the approval check; this milestone only composes with it
- Announcement/table/panel surface changes (comms area)
- Throttling Agent Teams, in-session sub-peasants, or external launchers — the cap governs safe-member Peasants only

## Expected coordination
- th1 lands the schema vocabulary first (depends_on)
- gate: the same wave-runbook lines gain the human-approval check — agree the composed launch predicate: deps done ∧ approved ∧ slot free
- comms: optional `queued (cap)` row label in `ledger-table.mjs` so a capped-out agent doesn't render as mysteriously idle
