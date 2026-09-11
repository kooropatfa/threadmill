---
id: 20260911-0625-bin-architecture-quotes-a-guard-that-changed
title: "bin-architecture.md quotes safe-ownership's entrypoint guard verbatim and cites a line that no longer exists"
status: fixed
tracked_by: "cs11 (moved from cs8 so cs8 stays on the bins — see the handoff)"
fixed_by: "cs11"
type: defect
priority: low
created: 2026-09-11T06:25:00Z
updated: 2026-09-11T09:19:13Z
origin: "run:clear-the-shelf · flagged by cs3 on thread 2026-09-11-0619-cs3-asks-threadmill-cs3-stale-doc-quote; cs3 correctly did NOT touch a file outside its owns"
cites: ["backlog:20260808-0500-safe-ownership-ismain-guard"]
---
# The doc quotes the line the fix replaced

## Repro

On `run/clear-the-shelf` at `802fb9e` (cs3 collected):

```sh
rg -n 'isMain' skills/threadmill/references/bin-architecture.md   # quotes the argv[1] realpath compare, cites :257
rg -n 'import.meta.main' skills/threadmill/bin/safe-ownership.mjs # :132 — the shape that is actually there
```

`bin-architecture.md:89` quotes the guard VERBATIM as
`const isMain = process.argv[1] && realpath(process.argv[1]) === realpath(fileURLToPath(import.meta.url))`
and describes it as the live shape at `:257`. Commit `e81ec06` (cs3, backlog `20260808-0500`) replaced
it: the guard now asks `import.meta.main` and falls back to the realpath compare only on a runtime
that lacks it, suppressed inside an eval process.

## Scope of the staleness

Narrow, and worth saying precisely: the document's §8/§11.3 **argument** is unaffected — the bin is
still the CLI over `bin/lib/ownership.mjs`, and S72 still passes because it keys on
`pathToFileURL(process.argv[1])`, which this file never used. Only the quoted line and its `:257`
citation are wrong.

## Proposed fix

Requote the current shape and fix the citation — or, better, stop quoting a line at all and describe
the guard's contract ("importing this module runs no CLI in any call shape, including
`node -e '<code>' "$MODULE"`"), which is what the module head now states and what cannot go stale on
the next refactor.

## Out of scope

- §8 / §11.3's argument, and the lib/bin split it documents.
- `safe-ownership.mjs` itself (cs3 closed `20260808-0500`).
- Every other quoted snippet in the file — unaudited by this ticket; a sweep for *other* verbatim
  quotes that have drifted would be its own ticket.

## Resolution — cs11, run clear-the-shelf (2026-09-11T09:19:13Z)

Fixed by `cs11` (`5c1356a`, with `f309e89` and `b83c644` alongside), collected at `c23937b`. `bin-architecture.md` now states the guard's CONTRACT — importing `safe-ownership.mjs` runs no CLI in any call shape — instead of quoting the line `e81ec06` replaced; the `:257` citation and the matching "argv[1]-guarded" wording in §3.4 are gone. Re-verified on the collected tree: 0 hits for the stale `realpath(process.argv[1])` quote. §4.4 also records what cs8 landed (the settled `beatsDir`, the renamed `resolveSafeDir`, the identity-parse and panel-config rows), and two citations cs7 moved are now anchored by name rather than line — the ticket's own proposal ("describe the contract, which cannot go stale on the next refactor").
