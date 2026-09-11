---
id: 20260808-0500-safe-ownership-ismain-guard
title: "safe-ownership's entrypoint guard is fooled when argv[1] equals the module path"
status: fixed
type: defect
priority: low
created: 2026-08-08T05:00:00Z
updated: 2026-09-11T06:25:47Z
tracked_by: "cs3"
fixed_by: "cs3"
triaged: "2026-09-11 · run clear-the-shelf wave 0 · re-checked on main@34a850f"
triage_evidence: "Not re-run by the orchestrator; cs3 re-verifies the `node -e '...' \"$OWN\"` shape first."
---
id: bk-safe-ownership-ismain-guard
slug: safe-ownership-ismain-guard
scope: NARROW residual issue, and this ticket was WRONG as first filed — see Correction below.
  safe-ownership.mjs's entrypoint guard is already realpath-correct on both sides. What rb3 hit is
  the one invocation shape where argv[1] legitimately EQUALS the module path — `node -e '<code>'
  "$MODULE"` — so no path comparison can distinguish "imported, with my path as the first arg" from
  "run as the entrypoint". The CLI then parses the caller's next argument as a flag.
owns:
  - skills/threadmill/bin/safe-ownership.mjs
done_when: Either the module is documented as requiring the env-passing call shape (and the doc
  is where callers will read it), or the guard uses a signal that does not depend on argv[1]
  matching by coincidence; a selftest scenario pins whichever is chosen.
out_of_scope:
  - The classifier's rules (decision 1001) — behaviour is correct.
  - The exit-code contract (0 on success incl. inherited; --exit-code opt-in) — keep as is.
  - Realpathing the guard — ALREADY DONE at safe-ownership.mjs:257.
Repro: rb3 hit it executing the fork ritual: `node -e '...' "$OWN"` made the module take the CLI
  path and treat the following argument as a flag. Harmless for a real `import` statement.
Priority: low. rb3 documented an env-passing workaround; nothing is silently wrong in normal use.
CORRECTION (orchestrator, 2026-08-08): this ticket originally claimed the guard was unrealpathed
  and proposed the PR #34 fix. That was wrong — I pattern-matched to the confer.mjs bug without
  reading the file. safe-ownership.mjs:257 already realpaths both sides. rb5's S72 now audits the
  whole bin/ directory for genuinely unrealpathed guards and passes, which is the durable answer
  to the "sweep every bin" idea this ticket originally proposed.
Provenance: found by rb3 (W2) in rb2's file; corrected after rb5 (W3) landed the S72 audit.

## Resolution — cs3, run clear-the-shelf (2026-09-11T06:25:47Z)

Fixed by `cs3` (commit `e81ec06` — the salvaged diff from the session-limit death), collected at `802fb9e`. Pinned by `S68b-cs3`. Took the "signal that does not depend on argv[1]" branch of the ticket's own *Correction*: the guard asks `import.meta.main` (`safe-ownership.mjs:132`), keeping the realpath compare only as a pre-`import.meta.main` fallback, suppressed inside `-e/-p/--eval/--print`. The module head now states that importing runs no CLI in any call shape, so rb3's env-passing workaround is unnecessary — the doc half the ticket's `done_when` allowed. S72 is unaffected (it keys on `pathToFileURL(process.argv[1])`, which this file never used).
