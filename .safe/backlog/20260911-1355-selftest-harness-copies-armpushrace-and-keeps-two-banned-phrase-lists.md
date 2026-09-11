---
id: 20260911-1355-selftest-harness-copies-armpushrace-and-keeps-two-banned-phrase-lists
title: "safe-selftest grew two hand copies of armPushRace, a generalised copy of lockWrite, and a second banned-phrase list for the fill-report contract"
status: open
tracked_by: "unassigned"
type: refactor
priority: low
created: 2026-09-11T13:51:00Z
updated: 2026-09-11T13:51:00Z
origin: "run:clear-the-shelf · cs14 /simplify (reuse + simplification + altitude agents)"
cites: ["backlog:20260911-0912-three-comments-still-promise-the-ungated-fill-report"]
---
id: bk-selftest-harness-copies-armpushrace
slug: selftest-harness-copies-armpushrace-and-keeps-two-banned-phrase-lists
scope: Test-only duplication this run added to skills/threadmill/bin/safe-selftest.mjs.
  (a) S107-cs8 and S117-cs12 each inline ~40 lines of `advance.mjs` + `pre-push` hook — the
      `armPushRace` template (near :188) with a shot counter instead of a one-shot flag; S107 even
      targets the same hub and calls the shared `disarmPushRace()`.
  (b) `cs1Write` (near :1274) is a generalised copy of `lockWrite` (near :1174) with the same
      isolated spawn env.
  (c) S121-cs13 exists because S87f-cs7's FALSE_PROMISE list (near :5431) missed one wording of the
      "every beat grows the series" promise — two lists for one contract, over different file sets.
owns:
  - skills/threadmill/bin/safe-selftest.mjs (the helpers named above and their callers)
done_when: One parametrised push-race helper (shots, clone, branch, hook repo) serves S3-era callers,
  S107-cs8 and S117-cs12; lockWrite is cs1Write with its defaults; one banned-phrase scan with one
  list covers bin/**, SKILL.md and references — and safe-selftest's PASS count is unchanged, 0 FAIL.
out_of_scope:
  - What any scenario asserts.
  - Other harnesses.
  - A total-count assertion (never).

## Repro

`rg -n "pre-push|advance.mjs|function lockWrite|function cs1Write|FALSE_PROMISE" skills/threadmill/bin/safe-selftest.mjs`.

## Proposed fix

`armPushRace(shots, { clone = hub2, branch = "main", hookRepo = hub })` where `shots` is a list of
`{ body, add }`; the counter picks the shot and the GIT_* env is always cleared. Then fold (b) and
(c) the same way.
