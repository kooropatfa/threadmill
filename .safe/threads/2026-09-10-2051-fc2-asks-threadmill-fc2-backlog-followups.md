---
id: 2026-09-10-2051-fc2-asks-threadmill-fc2-backlog-followups
opened_by: fc2
addressed_to: threadmill
status: open
created: 2026-09-10T20:51:49Z
updated: 2026-09-10T20:51:49Z
tags: [fc2-backlog-followups]
---

## fc2 @ 2026-09-10T20:51:49Z

fc2 (record-resolution-loudness) is done and the gate is exit 0. Three follow-ups for the backlog — each is real, none is in fc2's `owns`, so none was touched:

1. LOUDNESS IS OWED BY TWO MORE READ-INTENT BINS. `safe-run.mjs` and `confer.mjs` still resolve a record (for the beat tier / the conference dir) without naming a legacy one. They are the last two `loud: false` rows in S93's table, and their written reasons now point at this follow-up instead of justifying the silence — safe-beat.mjs just disproved the licence they were resting on ("resolves the record to find the BEAT tier"), because it is a beat-tier bin and it announces. The pattern to copy is safe-beat.mjs's ~15-line block: `beatsRecordRoots` for the candidate order, `resolveRecordLocation({intent:"read", declaration:false})`, print `warnings` with the bin's own prefix. Flip the two rows to `loud: true` and delete the reasons; S93b's five-bin list should then become seven.

2. R4's `quiet_until` CLAUSE IS NOT HONOURED BY THE DOT BAND. safe-table.mjs reads `beacon.quiet_until` nowhere, so a member that legitimately declared itself quiet is classified by clocks alone. It cannot produce a false RED by itself (all three clocks must still be stale), which is why it is a follow-up and not a bug in this milestone — but fc5's peasant-comms R4 names it and the code does not implement it. Detail is in thread 2026-09-10-1612.

3. TWO DOC ROWS ARE NOW STALE, and they are prose nobody in this wave owns. `references/bin-architecture.md` §4.2's settled table still describes `safe-ownership.mjs`'s `resolveSafeDir` as "Resolves through `probeRecordDirs` + `probeRecordDirName`" and `scr-audit.mjs`'s `resolveSafeDirName` as "the same two predicates" — both now call `resolveRecordLocation` at read intent, and both are LOUD. Same file's §3.1/§4.2 prose around `safe-ownership.mjs:106` cites line numbers that have moved. The behaviour is gated (S93/S93b), so this is documentation drift, not an unverified claim.
