---
id: m6
slug: panel-comments-messaging-plangate
owns:
  - skills/traktor/bin/panel/comments.js
depends_on:
  - m1
  - m2
done_when: "A user can select plan text, attach a margin comment that persists on disk and survives a server restart (re-anchored by quote + heading id, or marked detached), send a message recorded as a durable ledger thread, and see the plan-gate readiness signal plus the post-AI-review verdict + a deep-link to the confer discussion — all without a Save button and without blocking execution."
---

## Scope
I own the wow-factor review tab (human-review, the phase AFTER AI-review): Google-Docs-style plan review (render the plan + decisions from .ledger/planning/, select->comment in the margin with right-rail cards), the comment subsystem (quote + nearest-heading-id anchoring, NO char offsets; re-locate on reload; detached-comment fallback; open/addressed/resolved/wontfix lifecycle) persisting comments durably on disk via m1's route (staged through ledger-write), bidirectional messaging (send to an agent/thread, on behalf of the user), and the plan-review gate (signal readiness via attention/status — NEVER blocks execution). I show the "post-AI-review" status: the confer verdict + a deep-link to the discussion in the confer tab (m7), and "now it's your turn." I own this one served file.

## Out of scope
- Implementing the durable git-thread / inbox transport itself (m1 wraps the ledger-write routes; I call them).
- The dashboard agent table (m4), config form (m5), and confer live-stream (m7).
- The YAML engine (m3) and the shell/palette/SSE client (m2).
- Building a blocking plan-gate protocol; I only render + collect + signal (the blocking knob is future work).
- Remote / multi-repo plan aggregation.
- I never edit traktor-panel.mjs; a missing route → a thread to m1.

## Expected coordination
m1: I need the comment-store read/write route shape, the send-message route (wrapping ledger-write --send/--reply --on-behalf-of user), and the plan/decisions read route (incl. the confer verdict from .ledger/confer/ + the linked confer-id) — open a thread. m2: I need the comments mount point and the shared fetch helper — open a thread. m7: how to link a plan to its confer discussion (confer-id -> switch to the confer tab) — open a thread for the review-linking contract.
