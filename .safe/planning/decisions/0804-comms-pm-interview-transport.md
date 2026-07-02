---
id: 0804-comms-pm-interview-transport
area: comms
raised_by: plan-comms
created: 2026-07-02T11:00:00Z
status: to-confirm
recommended: github-issue
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [c3]
artifact: null
options:
  - key: github-issue
    label: One batched product-decision-labeled issue per review cycle, PMs @mentioned, answers as keyed replies
    tradeoff: Durable and linkable, the answer lands where the poller already reads; PMs must interact in GitHub (mitigated by a best-effort Slack mirror pointing at the issue).
  - key: slack-first
    label: Post the interview via host Slack MCP tools, issue only as fallback
    tradeoff: Meets PMs where they are, but Threadmill has no Slack API and MCP availability varies per session — the primary channel cannot be guaranteed.
  - key: email-draft
    label: Draft an email via host tooling to the PM list
    tradeoff: Universal reach, but no structured answer-landing — a human must transcribe the chosen option back.
---
## Decision
How does a to-confirm decision file become an interview question to a PM, and where does the answer land?

## Why this matters now
The meeting mandates PM-interview routing for open product decisions; anchor's decision-queue design needs the transport fixed to specify the trigger.

## Recommendation & assumption (planning proceeds under this)
github-issue: batched keyed questions on one labeled issue; replies are polled and folded into the decision files' `chosen`/`confirmed_by`/`confirmed_at`; Slack MCP mirrors a link when available.

## Status note (batch review 2026-07-02)
PARKED — user: "na razie pomiń" (skip the board for now). The whole comms transport package
(decisions 0801–0804, milestones c1–c3) waits until the team board exists (Jonathan, ~Monday).
Approval delivery falls back to the terminal until then. Resume = re-invoke /threadmill-pp
(planning resume keys off index.md).
