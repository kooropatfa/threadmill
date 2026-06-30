---
id: m-b5
slug: aggregate-all-runs-unread-and-remote-seam
owns:
  - skills/traktor/bin/panel/chat.js
depends_on: ["m-b3", "m-b4"]
done_when: "The sidebar shows every discovered run grouped with its agents and a has-new badge that lights on an incoming reply and clears when the conversation is viewed, with a visible note distinguishing local-live from the remote horizon."
---

## Scope
Make it "one place for all": the sidebar aggregates threads across ALL discoverRuns() entries, grouped by run, each target showing an unread/has-new indicator driven by m-b4's thread-update events vs a localStorage last-viewed timestamp (per run.key+target), so the user never juggles tabs. Everything keys off the discoverRuns {key,...,origin} shape so a future origin:"remote" run would render in the same chat center with no route change. Add a visible UI label distinguishing local-now from the remote horizon.

## Out of scope
- building the remote/registry resolver (documented SEAM only — origin:"remote" does NOT exist yet)
- any change to discoverRuns() shape or roots
- server-persisted read receipts (client-side last-viewed only)
- cross-machine transport / auth
- new server routes

## Expected coordination
Client-only (chat.js). VISION/SEAM: origin:"remote" + a remote resolver are NOT built — only local aggregation is real; the UI labels this.
