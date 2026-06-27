---
id: m-b4
slug: thread-update-sse-live-append
owns:
  - skills/traktor/bin/panel/chat.js
  - skills/traktor/bin/traktor-panel.mjs
  - skills/traktor/bin/panel/app.js
depends_on: ["m-b2", "m-b3"]
done_when: "With the chat pane open on a thread, an agent reply appended to that thread .md file appears as a new bubble within one poll cycle without a manual refresh."
---

## Scope
Close the one-way gap. Extend the apiStream tailer in traktor-panel.mjs to ALSO watch each run's .ledger/threads/ dir; when a thread file gains a new "## <from> @ <ts>" section, emit SSE event {event:'thread-update', run, thread_id, from, message, ts}. Track per-file section offsets so only newly-appended sections fire. Add 'thread-update' to SSE_TYPES in app.js; subscribe via panel.on('thread-update') in chat.js and append the bubble live to the open conversation (or set a has-new marker otherwise). Keep the threads-watch as an ADDITIVE block inside apiStream (disjoint from m-flk-4 caching hunk).

## Out of scope
- making agents reply (out of panel scope — a live agent replies on its inbox scan)
- modifying ledger-write.mjs --send/--reply
- the existing beat/confer .jsonl tailing (only ADD threads watching)
- remote-origin thread streaming (m-b5 seam)
- server-persisted unread state (client-side only)

## Expected coordination
Additive block inside apiStream (disjoint from m-flk-4). One SSE_TYPES entry in app.js (coordinate with m-b1 app.js touch — can land together). HONESTY: live two-way is real only when a local agent is actually running to reply.
