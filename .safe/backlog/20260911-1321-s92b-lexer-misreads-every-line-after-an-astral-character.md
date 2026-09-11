---
id: 20260911-1321-s92b-lexer-misreads-every-line-after-an-astral-character
title: "S92b's comment/string stripper indexes code points with code-unit offsets — one emoji anywhere in a bin makes the audit report phantom helper calls far below it"
status: fixed
tracked_by: "cs14"
fixed_by: "cs14"
type: defect
priority: low
created: 2026-09-11T13:21:00Z
updated: 2026-09-11T16:38:48Z
origin: "run:clear-the-shelf · cs13, hit while writing S119-cs13"
cites: ["backlog:20260911-0900-three-copies-of-the-fast-lane-append"]
fix_note: "fd98a1f — S92b's stripper indexes ONE sequence, so an astral char no longer shifts every line below it; S119's escape note corrected in 4318e6f"
---
id: bk-s92b-lexer-misreads-every-line-after-an-astral-character
slug: s92b-lexer-misreads-every-line-after-an-astral-character
scope: S92b ("no bin/**/*.mjs calls a helper it neither defines nor imports") blanks comments,
  strings, templates and regex literals with `codeOnly(src)`, which builds `out = Array.from(src)` —
  one element per CODE POINT — and then walks `src[i]` / `blank(i)` by CODE UNIT. Every astral
  character (anything outside the BMP: an emoji, most CJK extension planes) is two code units and one
  code point, so each one shifts `out` against `src` by one from there on: later strings and regex
  literals are blanked one position off, their contents leak back into the "code", and identifiers
  inside them are audited as calls. cs13 met it as `safe-selftest.mjs: SENT()` — a `/^SENT (\S+)/m`
  regex literal inside S105-cs8, ~2,900 lines BELOW the one emoji a new test carried in a string. The file was
  valid JavaScript; the audit said otherwise.
owns:
  - skills/threadmill/bin/safe-selftest.mjs (S92b's codeOnly only, plus one fixture case)
done_when: codeOnly indexes one sequence consistently (code units: `src.split("")`, or a code-point
  walk throughout), and a fixture file carrying an emoji before a regex literal that names a
  capitalised token audits clean — red against today's codeOnly.
out_of_scope:
  - S92b's rules (what counts as defined, imported or called).
  - The emoji cs13's S119 needs — it is written as `\u{1F600}` in source, which sidesteps this and
    stays correct either way.
  - Other harnesses' lexers.

## Repro

Put `const s = "😀";` near the top of any file S92b walks and a regex literal containing `WORD (`
below it; S92b reports `WORD()` as a call that is neither defined nor imported.

## Proposed fix

`const out = src.split("");` — code units, matching every `src[i]` read and `blank(i)` write.
