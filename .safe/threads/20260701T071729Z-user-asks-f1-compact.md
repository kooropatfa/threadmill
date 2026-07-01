---
id: 20260701T071729Z-user-asks-f1-compact
opened_by: user
addressed_to: f1
status: open
created: 2026-07-01T07:17:29Z
updated: 2026-07-01T07:17:29Z
tags: [compact]
on_behalf_of: user
---

## user @ 2026-07-01T07:17:29Z

Your context is filling up. At your next clean step boundary, run /threadmill-scr — it saves a resume-ready handoff to the safe (exactly what /threadmill-resume reads), then /clear, then resumes from next_step. Do it the way Threadmill prescribes so the next start is cheap and lossless.
