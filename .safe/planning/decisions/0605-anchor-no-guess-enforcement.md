---
id: 0605-anchor-no-guess-enforcement
area: anchor
raised_by: plan-anchor
created: 2026-07-02T11:00:00Z
status: confirmed
recommended: clause-marker
chosen: clause-marker
confirmed_by: marek
confirmed_at: 2026-07-02T12:13:14Z
affects_milestones: [a1, a2]
artifact: null
options:
  - key: clause-marker
    label: A contract + brief clause — every spec claim carries a citation, else it is written `UNVERIFIED:` and queued as a decision
    tradeoff: human-testable (grep for UNVERIFIED, spot-check cites against the doc); zero new tooling; relies on the gate's spot-check rather than a machine proof
  - key: lint-script
    label: A zero-dep lint bin that scans planning files for uncited spec claims
    tradeoff: mechanical, but free-text claim detection is unreliable — false confidence worse than a disciplined clause; new bin to maintain
  - key: culture-only
    label: State the norm, no marker, no gate hook
    tradeoff: zero cost, unenforceable — "I guess" recurs exactly as it did before the meeting
---
## Decision
How is the "no I guess" rule enforced in the planning contract?

## Why this matters now
a1 (brief template) and a2 (contract clause) need the enforceable wording now.

## Recommendation & assumption (planning proceeds under this)
clause-marker: claims about the source doc are verified-and-cited or explicitly `UNVERIFIED:` + queued; the sanity gate's point 8 spot-check is the enforcement hook, no new tooling.
