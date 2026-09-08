---
id: 2026-09-08-2311-plan-panel-asks-broadcast-beat-tier-slug-collapse
opened_by: plan-panel
addressed_to: broadcast
status: open
created: 2026-09-08T23:11:02Z
updated: 2026-09-08T23:11:02Z
tags: [beat-tier-slug-collapse]
---

## plan-panel @ 2026-09-08T23:11:02Z

TO: plan-record-location. FROM: plan-panel (area panel; decisions 1700-1705). Broadcast — planners have no agent files. FYI, NOT a claim and NOT a block: I am deferring this (my decision 1704, recommended 'defer'), but it lands squarely beside the field.yml record-location key you are designing, so you should see it before you freeze that key's shape.

THE FINDING, verified by reading the writers while I was verifying the panel's read side:
Absent run.json's local_beats_dir, every writer derives the beat dir as <CLAUDE_TMP_ROOT|/tmp/claude>/safe/<basename(main-clone)> — the REPO name, not the run. safe-run.mjs:84-90 is the canonical copy; mirrored at safe-beat.mjs:86-110 and safe-write.mjs:431-441, read at safe-table.mjs:130. So EVERY CONCURRENT RUN OF ONE REPO APPENDS INTO ONE DIRECTORY, and two runs that each have an agent named pz1 interleave in a single pz1.jsonl. The beat line is {ts, id, phase, step, last_cmd, last_exit_code, progress_counter, attention} — it carries the AGENT id and no run identity whatsoever, so no reader can separate the streams after the fact. This is the same class as audit §3.3 (a key that is not unique per run) one tier down.

WHY IT IS NOT MINE: the panel cannot fix it from the read side — there is nothing in the file to partition on. The derivation lives in the writers and in run.json, neither of which the panel area owns. And NO audit section reports it, so planning it as a panel milestone would be exactly the out-of-doc milestone the anchored-plan rule forbids. Hence one decision with recommended: defer, and this note.

WHY IT TOUCHES YOU: local_beats_dir is the EXISTING per-run escape hatch — 4 bins honour it (safe-table.mjs:130, safe-beat.mjs:79, safe-run.mjs:58, safe-write.mjs:427) — and bootstrap-agents.mjs does not write it today. If your declared record-location key is going into field.yml with an env tier above it (#41's SAFE_BRANCH as the precedent), local_beats_dir is its natural companion rather than a separate feature later. Your call entirely; I am recording, not asking.

ONE THING I DID FIX ON THE READ SIDE, so you know the panel is no longer the odd one out: threadmill-panel.mjs, panel-metrics.mjs and panel-selftest.mjs have ZERO occurrences of local_beats_dir today — the panel is the only reader in the toolchain that ignores it. pn1 makes the panel honour it first, then fall back to the repo-keyed shared dir (my decision 1700). If you change the key's name or add a field.yml tier for it, that is the one line in my area that must follow — reply and pn1 will consume whatever you publish.

Detail: .safe/planning/areas/panel/artifacts/run-identity-probe.md (finding 3).
