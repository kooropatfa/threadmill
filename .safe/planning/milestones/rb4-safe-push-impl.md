---
id: rb4
slug: safe-push-impl
depends_on:
  - rf1
  - rb2
owns:
  - skills/threadmill/bin/safe-write.mjs
done_when: With f1/safe-write-local-branch's local-first model ported as the substrate (decision 1303 — selective port, never a branch merge; no foreign .safe/** content lands; S63/S64 stay green) and safe.push enabled in field.yml with a reachable remote, every successful local safe-write commit lands on <remote>/<base> (JSON CAS mutations re-run against fetched remote HEAD via the existing I3 loop, --stage content rebased, plain push never --force); with the knob disabled OR absent (decision 1302; 1002's supersession clause fired) no remote ref moves while the local commit still lands; with the remote unreachable the write exits 0 with a one-line warning (retry deferred to the next write); local commit/lock/epoch-validation failures keep their existing non-zero exits; AND (decision 1004 / PR #27) a write attempted from a checkout whose committed run.json classifies INHERITED per safe-ownership.mjs is refused with the classifier's cd_hint printed, an explicit LEDGER_BASE/SAFE_BASE that disagrees with an inherited run.json wins (the write proceeds against the explicit base instead of dying at the base-branch check), and an operator-corrected run.json is never clobbered by the foreign committed copy.
cites:
  - "§7.2 — optional remote push, own knob, safe multi-machine path"
  - "§2.3 — safe-write base_branch defenses extended, not replaced"
  - "decision:1002"
  - "decision:1302"
  - "decision:1303"
  - "decision:1004"
---
## Scope
Implement `safe.push` in safe-write.mjs. SUBSTRATE first (decision 1303, execution note added at finisher): absorb `f1/safe-write-local-branch` as PRIOR ART via SELECTIVE PORT — **NEVER `git merge` the branch**: merge-tree shows ~425 conflicting lines in safe-write.mjs AND f1 carries commit f8ab6b9 adding a FOREIGN `.safe/run.json` (run `safe-brain-and-skill-fixes`) that would merge cleanly and silently — the exact cross-branch leak this run repairs; rb2's classifier would flag this run INHERITED and this milestone's own guard would start refusing writes. Port the local-branch write model from bbfe53a + cb902e7 CONTENT (exclude all `.safe/**` paths), reconciling with HEAD's read-both + worktree-root-resolution behavior (59fc9d6/e0ff412 — NOTE these commits are ALSO contained in f1, so diverging hunks need content-level reconciliation, not ancestry assumptions; the S64 NOTE records that the never-pushed local-only variant is NOT what landed on HEAD) — S63/S64 must stay green. Then layer the push path on top. Knob semantics, conflict path, failure matrix, and retry bounds come from rf1's design doc (the single source — do not re-derive here); the confer-LOCKED conflict path in one line: fetch → if behind, re-run JSON CAS transforms against remote HEAD, rebase `--stage` content, plain push never force; network failures SOFT, local failures hard. Knob read via field-config.mjs (the spawn pattern bootstrap already uses); absent-knob default per decision 1302 (absent = off — decision 1002's supersession clause fired: F's confirmed design supersedes; existing remote-backed selftest fixtures set the knob explicitly, see rb5). ALSO carry decision 1004 (PR #27, RFC docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md, fixes 1+2): add the write-side leak guard — before committing `<SAFE>`, consult rb2's `safe-ownership.mjs`; a checkout that classifies INHERITED is refused with the exact `cd_hint` (symmetric counterpart to the resume-time read guard) — and disambiguate foreign vs owning run.json: when an explicit `LEDGER_BASE`/`SAFE_BASE` names a base that disagrees with a committed run.json that classifies INHERITED (different base_branch/run_id, or DONE), the explicit env wins instead of the current die at ~l.221-222, and the operator's corrected run.json sticks. Base-branch defenses (~l.183-231) are extended per these rules, never weakened for OWNED records.

## Out of scope
- The knob's schema row + docs in `references/field-yml-schema.md` (area F owns the design + schema).
- The dashboard toggle for safe.push (area G).
- The §7.1 original-design assessment and §7.3 backlog contract (area F).
- Selftest cases for push on/off/race/unreachable and the 1004 guard cases (rb5).
- Any generic `pull --rebase` path — explicitly rejected in the confer record (it breaks the reset-and-rerun CAS semantics).
- PR #27 fix 3 (subtree-scoped safe + gitignore of foreign subtrees) — exceeds locked scope; rf3 files the backlog ticket (decision 1004).

## Expected coordination
Depends on rf1 (area F's safe.push design milestone); the thread to F lists exactly what the design must pin: knob path/values, default-when-absent (decision 1302 — absent means off; 1002 superseded per its own clause), retry bounds, and whether fetch-failure counts as "behind". F's thread already carries the f1/safe-write-local-branch prior-art pointer (decision 1303's substrate). Depends on rb2 for `safe-ownership.mjs` — the write-side guard consumes its verdict + cd_hint via the stable CLI/import contract (decision 1004). rb5 consumes this milestone's observable behaviors (four push modes + two guard behaviors) as S-cases; today's `pushWithRetry` hard-die (l.475) becomes the knob-governed soft path only where the design says so.
