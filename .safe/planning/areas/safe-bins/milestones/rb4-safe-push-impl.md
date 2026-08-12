---
id: rb4
slug: safe-push-impl
depends_on:
  - "AREA-F-safe-push-design"
owns:
  - "skills/threadmill/bin/safe-write.mjs"
done_when: "With safe.push enabled in field.yml and a reachable remote, every successful local safe-write commit lands on <remote>/<base> (JSON CAS mutations re-run against fetched remote HEAD via the existing I3 loop, --stage content rebased, plain push never --force); with the knob disabled no remote ref moves while the local commit still lands; with the remote unreachable the write exits 0 with a one-line warning (retry deferred to the next write); and local commit/lock/epoch-validation failures keep their existing non-zero exits."
cites:
  - "§7.2 — optional remote push, own knob, safe multi-machine path"
  - "decision:1002"
---

## Scope
Implement `safe.push` in safe-write.mjs per area F's design artifact and the confer-LOCKED conflict path: after each successful local safe commit — fetch; if behind, re-run the JSON state transform (beacon/run/lock/thread CAS) against remote HEAD and rebase only `--stage` content merges; plain push, never force. Network failures are SOFT (warn + retry next write); local commit/lock/validation failures stay hard. Knob read via field-config.mjs (the spawn pattern bootstrap already uses); absent-knob compatibility per decision 1002. Base-branch defenses (~l.183-231) untouched.

## Out of scope
- The knob's schema row + docs in `references/field-yml-schema.md` (area F owns the design + schema).
- The dashboard toggle for safe.push (area G).
- The §7.1 original-design assessment and §7.3 backlog contract (area F).
- Selftest cases for push on/off/race/unreachable (rb5).
- Any generic `pull --rebase` path — explicitly rejected in the confer record (it breaks the reset-and-rerun CAS semantics).

## Expected coordination
Depends on area F's safe.push design milestone (`AREA-F-safe-push-design` is a placeholder id — orchestrator reconciles at synthesis); the thread to F lists exactly what the design must pin: knob path/values, default-when-absent (decision 1002), retry bounds, and whether fetch-failure counts as "behind". No dependency on rb1/rb2 — safe-write.mjs is untouched by both. rb5 consumes this milestone's four observable behaviors as S-cases; today's `pushWithRetry` hard-die (l.475) becomes the knob-governed soft path only where the design says so.
