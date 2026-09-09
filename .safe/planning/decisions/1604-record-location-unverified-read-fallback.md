---
id: 1604-record-location-unverified-read-fallback
area: record-location
raised_by: plan-record-location
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: fixture-settles-it-in-rl5
chosen: fixture-settles-it-in-rl5
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [rl2, rl5]
artifact: areas/record-location/artifacts/record-dir-resolver-inventory.md
options:
  - key: fixture-settles-it-in-rl5
    label: "rl2 makes the read name its ref and warn on fallback; rl5 builds the two-branch fixture that settles the blast radius empirically"
    tradeoff: "recommended — the cheap half of the fix does not wait on the answer, and the answer is produced by a committed gate rather than an argument"
  - key: assume-worst-case
    label: "treat divergent-content reads as proven and make an unresolvable coordination branch a hard error"
    tradeoff: "safest reading; but a hard error on a read path contradicts the intent-scoped rule (read may resolve legacy/fallback, loudly) and could break diagnostics in a repo mid-migration"
  - key: defer
    label: "defer the whole read-side question to the backlog"
    tradeoff: "smallest scope; but leaves a silent fallback on the read side of the same bin whose write side is the canonical hard error"
---
## Decision
How much of the read-side fallback risk is proven, and what does the plan build on the unproven part?

## Why this matters now
The no-guess clause requires the unverified half to be marked and queued rather than asserted, and
rl2's scope depends on which half it is fixing.

## Recommendation & assumption (planning proceeds under this)
**`fixture-settles-it-in-rl5`.**

**Verified, by execution** (artifact §A/§C, commands recorded there):

- `safe-write.mjs --inbox` on a legacy-only repo prints `INBOX EMPTY`, exit 0 — it resolved `.ledger`
  silently while the **same bin's** write path hard-errors on that identical repo.
- With the record on a non-default coordination branch and the `_safe` worktree absent, `--inbox`
  with `SAFE_BRANCH` set and `--inbox` without it both exit 0 with byte-identical output, and
  **neither names the ref it read** — the fallback path is silent.
- #41's collision and its two documented ways out reproduce in a fixture; the audit's "not
  reproducible here" is a property of this repo's zero `safe/*` branches, not of the defect.

**`UNVERIFIED:` the silent ref fallback can serve a live fleet divergent thread/agent content (a read
answered from `base` while writers commit to the coordination branch), rather than merely reading an
older copy of the same tree.** Proving it needs a fixture with two branches carrying *different*
thread state plus a bootstrapped addressee — buildable in `safe-selftest.mjs`, out of proportion as a
planning-time probe.

Planning proceeds on the verified half only, which is already enough to scope both milestones:

- **rl2** makes the read side **name its ref and warn when it falls back** past the declared or
  requested coordination branch — a loudness fix, justified by the verified silence alone, and
  correct under the intent-scoped rule whichever way the blast-radius question lands.
- **rl5** builds the two-branch fixture and asserts the observed behaviour. If it turns out a
  fallback read *can* serve divergent content, that is a finding for the backlog and a candidate
  escalation to hard-error — recorded, not pre-decided here.

No milestone states the unverified claim as fact.
