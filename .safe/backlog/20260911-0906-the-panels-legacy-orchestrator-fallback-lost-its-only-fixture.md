---
id: 20260911-0906-the-panels-legacy-orchestrator-fallback-lost-its-only-fixture
title: "dashboard.js still falls back to a `traktor` orchestrator series, and since cs7 no fixture drives that path"
status: fixed
fixed_by: "cs13"
type: defect
priority: low
created: 2026-09-11T09:06:00Z
updated: 2026-09-11T13:28:18Z
origin: "run:clear-the-shelf · found by cs11 re-measuring docs/traktor-purge-allowlist.md's panel-wire row on the collected tree"
cites: ["thread:2026-09-11-0658-cs7-asks-threadmill-purge-allowlist-panel-row", "commit:12d38b9"]
---
# The fallback outlived its proof

## Repro

```sh
git grep -c -i -a traktor -- skills/threadmill/bin/panel-selftest.mjs   # nothing — cs7's 12d38b9 moved the fixture series onto `threadmill`
rg -n 'var ORCH_IDS' skills/threadmill/bin/panel/dashboard.js            # ["threadmill", "traktor"] — the legacy id is still probed
```

`docs/traktor-purge-allowlist.md` entry 8 used to say that `panel-selftest.mjs`'s `traktor.metrics.jsonl`
and `?id=traktor` request "IS the proof the legacy beat id still resolves". cs7's production-shaped
fixture (12d38b9, correct on its own terms) moved that series onto the canonical id, so the proof is
gone while the code it proved is not: `dashboard.js` still falls back to `?id=traktor` when
`threadmill` has no series, and nothing asserts that fallback works — or that it is still wanted.

## Why it matters, and why only a little

`safe-beat.mjs` has REFUSED the `traktor` beat id since cs7, so no new `traktor.metrics.jsonl` can be
written; one exists only in a beat tier that predates the refusal (ephemeral — wiped on reboot). The
fallback is therefore one of two things, and today it is neither on purpose:

- (a) a read-both worth keeping for an orchestrator still beating under the old id — then it needs a
  fixture again, the way `safe-beat`'s read-both of `traktor.jsonl` has S87;
- (b) a mechanical shim the area-R consensus's R5 split says dies — then `ORCH_IDS` loses its second
  entry, and its per-run "which id answered" cache goes with it.

## Proposed fix

Decide (a) or (b) with the panel's owner. (a): a panel-selftest case that serves ONLY a legacy
`traktor.metrics.jsonl` and asserts the orchestrator meter reads it. (b): drop the fallback, and
`docs/traktor-purge-allowlist.md`'s panel-wire survivors row loses its `dashboard.js` half in the
same commit.

## Out of scope

- `chat.js`'s internal `"traktor"` ids (allowlist entry 8 — a UI refactor, not a shim).
- `safe-beat.mjs`'s read-both of `traktor.jsonl` (entry 3; pinned by S87).
- The `/traktor-*` trigger phrases (R5 — permanent, pinned by S90).

## Resolution — cs13, run clear-the-shelf (2026-09-11T13:28:18Z)

Fixed by `cs13` (`8b1ba4f`), collected at `f788597` — option (a): the R5 read-both fallback STAYS and is driven again. The stopped fixture run carries a legacy `traktor` series and `ensureOrchFill` is exercised against the live server. Discriminating proof: before the change, deleting `traktor` from `ORCH_IDS` left the old suite at 90/90 (the gap); with the fixture that deletion fails, and so does a fallback chain that never falls back. panel-selftest 90 → 93.
