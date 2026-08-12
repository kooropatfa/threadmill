id: bk-safe-write-send-reply-silent-success
slug: safe-write-send-reply-silent-success
scope: safe-write.mjs --send and --reply print nothing and exit 0 on success, so a caller cannot
  distinguish a landed message from a swallowed one. Every other mode gives a receipt (--claim
  prints CLAIMED epoch=N, --broadcast-save prints BROADCAST-SAVE ...). The asymmetry costs real
  work: an agent that cannot confirm delivery re-sends, and the thread ends up with duplicates.
owns:
  - skills/threadmill/bin/safe-write.mjs
done_when: --send prints `SENT <thread-id>` and --reply prints `REPLIED <thread-id>` on success
  (and --resolve says so), a selftest scenario asserts the receipt line for each, and no existing
  scenario regresses.
out_of_scope:
  - The thread file format and the fast-lane inbox drop.
  - Deduplicating messages already written by earlier runs.
  - Any change to exit codes on failure paths.
Repro: rc4 replied to a thread, saw no output and exit 0, could not tell whether the reply landed,
  re-sent twice and probed once before confirming by reading the _safe copy by hand. The thread
  2026-08-07-2243-ra1-asks-rc4-handoffs-md-ownership now carries two duplicate rc4 entries plus a
  stray probe entry (annotated as noise by rc4; the 23:50:28 entry is the real one).
Proposed fix: one receipt line per mode, mirroring --claim's CLAIMED. Cheap, and it removes the
  whole class of "did it land?" re-sends.
Provenance: found by rc4 (W3) in rb4's file. rb5's selftest spec had already warned about exactly
  this silent-success failure mode.
