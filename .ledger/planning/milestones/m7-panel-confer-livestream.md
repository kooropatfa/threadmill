---
id: m7
slug: panel-confer-livestream
owns:
  - skills/traktor/bin/panel/confer.js
depends_on:
  - m1
  - m2
done_when: "Selecting an active confer (or a fixture <beats_dir>/confer/<id>.{jsonl,md}) streams its turns into the panel as new .jsonl lines append, visibly marking a newly-joined participant and the judge verdict, and renders the transcript .md on request; the tab can be opened to a specific confer by confer-id (deep-link from the plan in m6)."
---

## Scope
I own the live confer view — the second wow: watching the AI discussion unfold (Claude, the main model, talking to invited models — Codex, Gemini, …) and seeing a model JOIN live. I render confer turns as chat bubbles (you/agent/via-hub styles) streamed over m1's SSE as new .jsonl lines append, surface convergence + judge-verdict + attention (LOOPING/ESCALATE/CONSENSUS/NEED-USER), detect participant-joined (a turn whose `from` differs from the prior), and render the .md transcript on demand via m1's route. I expose a way to open a specific confer by confer-id (deep-link target from m6's plan view). I render into the shell's confer mount. I own this one served file.

## Out of scope
- The dashboard agent table (m4), config form (m5), and comments/messaging/plan-gate (m6).
- Reimplementing confer reply/turn logic — m1's route shells to confer.mjs; I render the data.
- The send-message composer and plan comments (m6).
- The SSE/transport and asset-routing primitives (m1 owns) and the shell/palette (m2).
- Remote / multi-repo confer aggregation.
- I never edit traktor-panel.mjs; a missing route → a thread to m1.

## Expected coordination
m1: I need the confer-stream SSE event contract (turn shape + judge/attention fields), the confer-list route, and the transcript-.md read route — open a thread. m2: I need the confer mount point and the SSE event-dispatch hook — open a thread. m6: I expose how to open a specific confer by confer-id (deep-link from the plan view -> switch to the confer tab and show that discussion) — open a thread for the linking contract.
