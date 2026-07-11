---
id: rb4
slug: safe-push-impl
depends_on:
  - rf1
  - rb2
owns:
  - skills/threadmill/bin/safe-write.mjs
done_when: With safe.push enabled in field.yml and a reachable remote, every successful local safe-write commit lands on <remote>/<base> (JSON CAS mutations re-run against fetched remote HEAD via the existing I3 loop, --stage content rebased, plain push never --force); with the knob disabled no remote ref moves while the local commit still lands; with the remote unreachable the write exits 0 with a one-line warning (retry deferred to the next write); local commit/lock/epoch-validation failures keep their existing non-zero exits; AND (decision 1004 / PR #27) a write attempted from a checkout whose committed run.json classifies INHERITED per safe-ownership.mjs is refused with the classifier's cd_hint printed, an explicit LEDGER_BASE/SAFE_BASE that disagrees with an inherited run.json wins (the write proceeds against the explicit base instead of dying at the base-branch check), and an operator-corrected run.json is never clobbered by the foreign committed copy.
cites:
  - "§7.2 — optional remote push, own knob, safe multi-machine path"
  - "§2.3 — safe-write base_branch defenses extended, not replaced"
  - "decision:1002"
  - "decision:1004"
---
## Scope
Implement `safe.push` in safe-write.mjs per area F's design artifact and the confer-LOCKED conflict path: after each successful local safe commit — fetch; if behind, re-run the JSON state transform (beacon/run/lock/thread CAS) against remote HEAD and rebase only `--stage` content merges; plain push, never force. Network failures are SOFT (warn + retry next write); local commit/lock/validation failures stay hard. Knob read via field-config.mjs (the spawn pattern bootstrap already uses); absent-knob compatibility per decision 1002. ALSO carry decision 1004 (PR #27, RFC docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md, fixes 1+2): add the write-side leak guard — before committing `<SAFE>`, consult rb2's `safe-ownership.mjs`; a checkout that classifies INHERITED is refused with the exact `cd_hint` (symmetric counterpart to the resume-time read guard) — and disambiguate foreign vs owning run.json: when an explicit `LEDGER_BASE`/`SAFE_BASE` names a base that disagrees with a committed run.json that classifies INHERITED (different base_branch/run_id, or DONE), the explicit env wins instead of the current die at ~l.221-222, and the operator's corrected run.json sticks. Base-branch defenses (~l.183-231) are extended per these rules, never weakened for OWNED records.

## Out of scope
- The knob's schema row + docs in `references/field-yml-schema.md` (area F owns the design + schema).
- The dashboard toggle for safe.push (area G).
- The §7.1 original-design assessment and §7.3 backlog contract (area F).
- Selftest cases for push on/off/race/unreachable and the 1004 guard cases (rb5).
- Any generic `pull --rebase` path — explicitly rejected in the confer record (it breaks the reset-and-rerun CAS semantics).
- PR #27 fix 3 (subtree-scoped safe + gitignore of foreign subtrees) — exceeds locked scope; rf3 files the backlog ticket (decision 1004).

## Expected coordination
Depends on rf1 (area F's safe.push design milestone); the thread to F lists exactly what the design must pin: knob path/values, default-when-absent (decision 1002), retry bounds, and whether fetch-failure counts as "behind". Depends on rb2 for `safe-ownership.mjs` — the write-side guard consumes its verdict + cd_hint via the stable CLI/import contract (decision 1004). rb5 consumes this milestone's observable behaviors (four push modes + two guard behaviors) as S-cases; today's `pushWithRetry` hard-die (l.475) becomes the knob-governed soft path only where the design says so.
