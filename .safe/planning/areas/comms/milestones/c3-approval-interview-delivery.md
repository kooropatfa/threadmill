---
id: c3
slug: approval-interview-delivery
depends_on: [c1]
owns:
  - skills/threadmill/references/approval-delivery.md
done_when: "The spec defines exact outbound message shapes, the return-channel observation rule, and the normalized event handed to gate/planning for both the green-tick ask and a PM interview, including the terminal-only fallback when team: is absent."
---
## Scope
Create `references/approval-delivery.md`: the green-tick ask — one marker-tagged comment on the milestone's ticket carrying the spec summary, source citation, `team.approvals` @mentions (engineer handles; product handles when gate flags the milestone complex), and the literal approve token, plus PushNotification — and the return watch: ✅/👍 reaction or an `approve <id>` reply, polled at monitor cadence, normalized into an approval event `{milestone, approver, at, url}` handed to gate. PM-interview routing: one batched `product-decision` issue rendering open `to-confirm` decisions as keyed questions; replies fold back into decision files.

## Out of scope
- The approval RECORD, its enforcement at bootstrap/gate/wave-launch, and resume semantics (gate area) — comms delivers the ask and observes the tick, nothing more.
- The planning decision-queue lifecycle and batching policy (anchor / parallel-planning skill) — comms defines transport only.
- Slack or email bots — `gh` is the transport; host MCP tools mirror best-effort, pointing at the issue.
- Classifying WHICH milestones need a product tick (gate's complexity flag) — comms only routes to configured handles.

## Expected coordination
- gate consumes the normalized approval event and owns record + enforcement (index overlap note: gate=mechanics, comms=channel).
- anchor's parallel-planning skill triggers the interview dispatch when its queue has `to-confirm` decisions — needs one pointer line inside `skills/threadmill-parallel-planning/**` (anchor's prefix).
- The ask embeds anchor's source citation — the citation string must be reachable from the milestone document.
