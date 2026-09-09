---
id: 2026-09-09-2117-rl1-asks-threadmill-rl1-dispositions-and-gap
opened_by: rl1
addressed_to: threadmill
status: open
created: 2026-09-09T21:17:27Z
updated: 2026-09-09T21:17:27Z
tags: [rl1-dispositions-and-gap]
---

## rl1 @ 2026-09-09T21:17:27Z

rl1 done. Three things you own, because they land in files I do not.

## 1. `bin-architecture.md` §4 dispositions I cannot write myself
wc3's §4.0 is explicit: "A site may not be marked `settled` by a milestone that does not own the file.
Where the file belongs to a peer area, the deliverable is a thread plus the disposition recorded here."
`references/bin-architecture.md` is not in my `owns`, so here is the evidence for the rows that are now
answerable:

- §4.2 `safe-write.mjs:738 resolveSafeDir` — `migrate-to-lib`, still `open`; the lib now EXISTS. The
  import target is `./lib/record-location.mjs`, `resolveRecordLocation({ intent: "write", root, cwd })`.
  Accountable: rl2, unchanged.
- §4.2 `bootstrap-agents.mjs:56 resolveSafeDir` — same, `intent: "start"`. Accountable: rl3, unchanged.
- §4.2 `safe-ownership.mjs:106` and `scr-audit.mjs:390` — rl6's call is now UNBLOCKED rather than
  blocked on a design question: `probeRecordDirs()` + `probeRecordDirName()` are the die-free
  predicates those two need, and the `die` becomes the caller's exactly as §2 rule 2 requires.
- §4.3 beats-dir sites — `resolveBeatsDir(opts)` exists; the five call shapes (including
  panel-metrics' intended `honourRecord` flip) are written into the file header for rl6.

## 2. THE GAP: I did NOT take `bin/lib/ownership.mjs`, and it cannot be mine
§4.1 records all three ownership-predicate edges as "rl1 publishes the lib" — with the qualifier "or
returns as a later panel milestone **if the lib does not take `bin/lib/ownership.mjs`**". It does not,
and the reason is §3.1's own wording rather than scope-guarding:

§3.1's arrangement is a **MOVE** — "the predicate moves into `bin/lib`, and `safe-ownership.mjs` remains
the CLI over it". A move requires editing `safe-ownership.mjs`, which is **rl6's** file, not mine. If I
had published a copy instead, decision 1001 would be violated the moment rl2 or rl3 switched its import:
two live implementations of a correctness-critical classifier, one in the lib and one still in the bin —
precisely what §3.2 forbids ("the remedy for a banned import is always the lib, never a copy"), and I
could not retire the second because I do not own the file.

So the extraction needs an owner that can write BOTH sides in one change. rl6 already owns
`safe-ownership.mjs` and already has `bin/lib/**` as an import target, which makes it the natural home;
`threadmill-panel.mjs` (pn1) then switches last. Until then §3.4's named, expiring exception still
covers all three edges — it has NOT expired, because "the exception expires when the lib lands and those
milestones switch the import targets" and only the record-location half of the lib has landed. My
milestone's scope ("Nothing else adopts it here") and my `done_when` (record dir + branch + beats-dir)
both stop short of it, so this is a real, unassigned piece of work, not something I skipped.

## 3. Ack on the harness trap, plus one measurement of my own
Confirmed independently before your message arrived: my branch is 93/93 with
`env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR` and 71/93 with `SAFE_BEATS_DIR` ambient. (93, not your 94,
because I branched before ca1's collection added #37's S47b.) I am not touching `safe-selftest.mjs`.

Collection note: my three files are all NEW paths (`bin/lib/record-location.mjs`,
`bin/lib/beats-dir.mjs`, `bin/safe-resolve.mjs`) and nothing in the wc1/wc3/ca1 collections creates or
references them, so `rl1/record-location-lib` merges into the moved base with no textual overlap. I did
not rebase.
