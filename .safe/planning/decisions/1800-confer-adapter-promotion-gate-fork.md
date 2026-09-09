---
id: 1800-confer-adapter-promotion-gate-fork
area: confer-adapter
raised_by: plan-confer-adapter
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: probe-then-round-then-label
chosen: probe-then-round-then-label
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [ca1-land-37-on-integration, ca2-unmasked-confer-gates, ca3-confer-docs-truthful, ca4-claude-round-live-proof]
artifact: .safe/planning/areas/confer-adapter/artifacts/37-verification-inventory.md
options:
  - key: probe-then-round-then-label
    label: Cheapest probe first, then one short round, then label the docs to match the outcome — promotion allowed either way
    tradeoff: "One tiny `claude -p` call proves the two things the adapter actually depends on (the envelope key `structured_output` and `--extract-reply` normalising a real payload) before any multi-turn spend; a short `--with claude` round then proves the loop. PROVEN → the docs say verified and cite the committed record. BLOCKED (429/limit) → the docs say experimental/unproven with `tracked_by:` and #37 still promotes, because its other half (host-neutral role derivation, the `--cli` allowlist that stops baseline silently serving codex models as claude, `$THREADMILL_SKILL_ROOT`) is verified and valuable. Cost: `main` can carry an unproven adapter — mitigated by the label being the gate, not the merge. Recommended."
  - key: hold-until-proven
    label: Hold #37 off `main` entirely until a live round succeeds
    tradeoff: "Strongest honesty guarantee — nothing unproven reaches `main`. But the blocker is an account quota nobody in this run controls, so the hold has no deadline, and it also strands the verified, unrelated fixes in the same branch (host-neutral roles, the allowlist, the skill-root rewrite, the panel host derivation). Turns a labelling problem into an indefinite freeze."
  - key: merge-as-filed
    label: Promote #37 with its current wording
    tradeoff: "Zero work. It also ships `verified Auto` for a path whose only live evidence is an HTTP 429 — precisely §4.5's failure mode (a green signal that proved nothing) transposed into docs, and precisely what this area was chartered to prevent. Rejected on the charter."
---
## Decision
#37's Claude adapter has never run against a live model. What is the gate for promoting it to `main`,
and what happens when the account quota blocks the proof?

## Why this matters now
The confer record locks two halves of one rule: #37 lands on an **integration branch**, and it is
**not promoted** until one real successful `--with claude` round is recorded — *"if quota blocks the
live proof, the docs get downgraded to unproven before any promotion."* That is a fork with two live
branches, and the plan must carry both as real work rather than as an aside. `promote:
ask-each-time` means the human holds the final trigger either way; this decision only fixes what the
trigger is allowed to be pulled on.

## Recommendation & assumption (planning proceeds under this)
`probe-then-round-then-label`. Sequenced as ca1 (land on the integration branch) → ca4 (probe, then
round, then commit the evidence record under `docs/confer/`) → ca2 (pin the real envelope as a
selftest fixture) and ca3 (write the label the outcome earns). Promotion to `main` is the human's
call afterwards, and is legal in **both** outcomes — PROVEN with a cited record, or BLOCKED with an
honest `experimental / unproven` label plus `tracked_by:` naming the owed proof. Metadata never
claims a closure that has not happened (`tracked_by:` before `fixed_by:`).

## Open sub-questions folded into the recommendation
- `UNVERIFIED: claude -p --output-format json --json-schema places the reply under structured_output.`
  The probe is designed to answer exactly this first, because every other Claude-adapter claim depends
  on it.
- One retry maximum on a 429, then record BLOCKED. A second attempt is not evidence-gathering, it is
  quota-burning.
