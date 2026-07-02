---
id: 0803-comms-config-placement
area: comms
raised_by: plan-comms
created: 2026-07-02T11:00:00Z
status: to-confirm
recommended: team-block
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [c1, c2, c3]
artifact: null
options:
  - key: team-block
    label: New top-level team: block (team.board / announce / approvals / interviews)
    tradeoff: One opt-in home with a single area owner; absent block = today's behavior; costs one new top-level key in field.yml.
  - key: project-notifications-split
    label: project.board plus notifications.announce
    tradeoff: Reads naturally per concern, but splits one feature across two areas' schema blocks (anchor owns project.*) and two opt-in switches.
  - key: notifications-nested
    label: Everything under notifications.team
    tradeoff: Stays inside comms' existing block, but a work-intake board living under "notifications" is semantically misleading.
---
## Decision
Where in field.yml does the board/announcement/approval/interview configuration live?

## Why this matters now
Three areas are editing field-yml-schema.md concurrently; block placement determines ownership boundaries before synthesis.

## Recommendation & assumption (planning proceeds under this)
team-block: one new top-level `team:` block, comms-owned, default absent (= exactly today's behavior); project-specific values (board URL, labels, handles) are field.yml VALUES, never hardcoded.
