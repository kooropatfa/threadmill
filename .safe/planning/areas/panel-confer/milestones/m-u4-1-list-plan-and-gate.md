---
id: m-u4-1-list-plan-and-gate
slug: list-plan-and-gate
area: panel-confer
depends_on: [m-u2-2-read-both-join]
owns:
  - skills/threadmill/bin/panel/confer.js
  - "skills/threadmill/bin/threadmill-panel.mjs (ONLY the /api/confer/* functions: apiConferList, conferParticipants, apiConferTranscript)"
---

## Scope
Extend `/api/confer/list` to carry the U2 `plan` link and a consensus-derived `review_ready` flag per confer, and render both in the confer tab. The list already includes in-progress confers (every run's beats confer `.jsonl`) and streams live via SSE — this milestone adds the plan link (from U2's `plan:` field on the confer record) so the UI distinguishes in-progress-no-plan from with-plan, and shows a "ready to review" badge ONLY when the bound confer reads CONSENSUS.

## Done when
- `/api/confer/list` entries carry `plan` (from the confer record `.md` `plan:` frontmatter, U2's field; null/absent = in-progress-no-plan) and `review_ready` (true iff the confer's consensus signal is CONSENSUS — read from `last_turn.attention === "CONSENSUS"`, with the record `status: consensus` as the durable fallback).
- The confer tab lists BOTH in-progress confers (no plan yet) AND finished confers with a plan, in one view; an in-progress row is visibly distinct from a with-plan row.
- A plan bound to a NON-consensus confer is NOT flagged review-ready; a plan bound to a CONSENSUS confer IS flagged review-ready (the badge is gated purely on the confer's consensus signal, computed panel-side — decision 0401).
- The live transcript still streams (SSE `confer` push + backfill) unchanged; selecting any listed confer works.
- A confer whose `plan:` names a missing/renamed plan still lists (no crash), just without a working plan link (graceful-missing, per spec error-handling).
- Selftest stays green (add a list-shape scenario: an entry with `plan` + `review_ready` true for a consensus confer, false for a looping one).

## Out of scope
- Minting the group id (U1) and the `confer_id`/`plan` frontmatter FIELDS themselves + the read-both join contract (U2 — this milestone READS those fields verbatim, never defines them).
- Stamping `confer_id` into a plan on consensus (U3 pp-hook) — U4 consumes the stamped link, does not write it.
- Any change to confer TRANSPORT, the SSE hub, the `.jsonl` turn log, or `confer.mjs` (`--judge`/`--status`/`--render-record` are reused, never reimplemented — decision 0403).
- Any change to `threadmill-panel.mjs` OUTSIDE the three `/api/confer/*` functions (the file is shared; do not touch `/api/plan`, the stream hub, config/comments/beats handlers).
- Adding a plan→confer back-scan over planning dirs (decision 0402 chose confer-record-side `plan:` as the source).
- The context-fill chart (U5) — unrelated.

## Expected coordination
- **Reads from U2 (confer-plan) — VERBATIM, do not redefine:** on the confer record `.md` frontmatter, the field is **`plan`** (bound plan slug/path, or absent = unbound); on the plan side it is `confer_id` (the gid). Join key = the gid: `plan.confer_id === confer.confer_id`. `apiConferList`/`conferParticipants` already read the confer record `.md` for `participants` (threadmill-panel.mjs:1468) — read `plan:` from the same block. This milestone hard-depends on m-u2-2 (the fields + join must exist first).
- **Reuses the consensus signal from `confer.mjs` (do NOT reimplement):** CONSENSUS is already produced by `--judge` as the `.jsonl` judge line `attention:"CONSENSUS"` (surfaced today as `last_turn.attention`, threadmill-panel.mjs:1492) and as record frontmatter `status: consensus` (confer.mjs:545). `review_ready` is computed from these; U4 adds no new consensus logic.
- **Shared-file flag:** `threadmill-panel.mjs` is a large shared file. Scope edits to `apiConferList`, `conferParticipants`, and `apiConferTranscript` only. Note for the executor: U5 (context-fill) does NOT touch this file; U2 touches `confer.mjs` + `planning-ledger.md`, not the panel server — so no write contention is expected, but keep the diff surgical.
