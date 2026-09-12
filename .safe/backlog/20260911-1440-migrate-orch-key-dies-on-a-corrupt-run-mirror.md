---
id: 20260911-1440-migrate-orch-key-dies-on-a-corrupt-run-mirror
title: "`--run --migrate-orch-key` throws on an unparseable run mirror, though its own comment promises an unreadable mirror is never a reason the escape hatch fails"
status: rejected
tracked_by: "unassigned"
type: defect
priority: low
resolution: obsolete
closed_by: "tz3 (the mode it describes was deleted)"
created: 2026-09-11T14:15:00Z
updated: 2026-09-12T00:12:34Z
id_note: "the filename's 1440 is a GUESSED clock (the real time was ~14:15Z); filenames are immutable, so the stem stays and these fields carry the true time"
origin: "run:clear-the-shelf · cs14 pr_gate /code-review (Low)"
cites: ["backlog:20260911-1120-a-reused-safe-worktree-cannot-open-a-new-run"]
---
id: bk-migrate-orch-key-dies-on-a-corrupt-run-mirror
slug: migrate-orch-key-dies-on-a-corrupt-run-mirror
scope: mutMigrateOrchKey (skills/threadmill/bin/safe-write.mjs) reads the orchestrator's run mirror
  with `readJSON(loc.path)` whenever the file exists — a bare `JSON.parse` that throws. The comment
  above it says a mirror that is "absent, unreadable or not an object is nothing to re-key — never a
  reason this escape hatch fails". A truncated or invalid `.threadmill-run.local.json` (or a
  RUN_FILE pointing at a non-JSON file) therefore throws inside withLock: a stack trace, and the
  committed record's legacy `traktor:` key is never migrated — on the one command whose job is to
  get an operator unstuck.
owns:
  - skills/threadmill/bin/safe-write.mjs (mutMigrateOrchKey's mirror read only)
  - skills/threadmill/bin/safe-selftest.mjs (one suffixed case beside S81/S82)
done_when: an unparseable run mirror is treated as nothing to re-key (one stderr line naming it),
  the record's key still migrates, and a scenario with a corrupt mirror is red against today's code.
out_of_scope:
  - The migration itself (rekeyOrchBlock) and the legacy-record hard error.
  - Any other reader of the run mirror.
  - R5's trigger phrases.

## Repro

A pre-rebrand run.json (`traktor:` block), `.threadmill-run.local.json` containing `{"trunc` , then
`AGENT_ID=threadmill node bin/safe-write.mjs --run --migrate-orch-key` → SyntaxError stack trace, exit 1,
run.json unchanged.

## Proposed fix

`let mirror = null; if (loc.exists) try { mirror = readJSON(loc.path); } catch { console.error(`safe-write:
${loc.named} is not valid JSON — nothing to re-key there`); }` — the comment's own contract.

## Obsolete — tz3, run traktor-zero (2026-09-12T00:12:34Z)

Closed as **obsolete, not fixed**: `--run --migrate-orch-key` was deleted in `2d9fbb4`. Its whole purpose was converting a record the code would no longer read, and tz3 migrated every such artifact on this machine first (its inventory is in `docs/traktor-removal.md`). A mode that no longer exists cannot die on a corrupt mirror. The hazard the ticket described is not silently dropped: the legacy record is now refused **by shape** rather than by key name, so a pre-rebrand record still produces a loud refusal naming the offending key and the fix — which is what protects the one artifact tz3 deliberately did not migrate (a paused run in another repository).
