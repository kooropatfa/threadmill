---
id: 1801-confer-adapter-live-field-yml-touch
area: confer-adapter
raised_by: plan-confer-adapter
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: keep-comment-thread-example
chosen: keep-comment-thread-example
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [ca1-land-37-on-integration, ca3-confer-docs-truthful]
artifact: .safe/planning/areas/confer-adapter/artifacts/37-verification-inventory.md
options:
  - key: keep-comment-thread-example
    label: Keep #37's one-word live `field.yml` comment; thread `field.yml.example` parity to `plan-workflow-contract`; strip verification wording from the schema doc instead
    tradeoff: "The edit is `built-in codex/agy` → `built-in claude/codex/agy` on a comment beside `adapters: {}` — zero behaviour, and this repo's live profile is also its own dogfood, so a stale comment here misleads the next agent reading it. The real hazard is not the live file, it is `references/field-yml-schema.md:98`'s `verified-headless` grouping, which is a *verification* claim in a peer area's file — thread that. Cost: a feature PR still touches the run's live profile. Recommended."
  - key: revert-live-keep-example
    label: Drop the `field.yml` hunk from the merge; document the adapter only in `field.yml.example` + the schema doc
    tradeoff: "Cleanest rule — feature PRs never touch the repo's live profile, and `field.yml.example` is what people copy (§3.7's own argument). But it makes the merge non-verbatim for a comment, and this repo's `field.yml` is read by its own runs, so the comment goes stale where it is most read."
  - key: accept-silently
    label: Take the whole diff without a decision
    tradeoff: "No cost today, no rule tomorrow. The area brief explicitly asked for a deliberate call, and 'nobody looked' is how the copy-vs-import precedent (§4.6) became convention."
---
## Decision
Should a feature PR edit this repo's own live `field.yml`, or does that belong in `field.yml.example`?

## Why this matters now
#37 changes one comment in the live profile (`field.yml:77`). Harmless in isolation, and exactly the
kind of thing that sets an unexamined precedent — the shape §4.6 warns about. `field.yml.example` and
the `workflow` block of `references/field-yml-schema.md` belong to peer areas, so this area can decide
its own hunk and must **thread** the rest.

## Recommendation & assumption (planning proceeds under this)
`keep-comment-thread-example`. ca1 lands the hunk verbatim as part of an atomic merge. Two threads
carry the parts outside this area's prefix: `plan-workflow-contract` for `field.yml.example` adapter
parity, `plan-record-location` for `field-yml-schema.md:98`'s `verified-headless` wording, which
groups `claude` with two CLIs that really are verified.
