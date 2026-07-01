---
id: "0102"
area: id-minter
status: confirmed
recommended: in-confer-mjs
chosen: in-confer-mjs
confirmed_by: user (batch review)
affects_milestones: [m-u1]
---

## Question

Where does the `mintGroupId` helper live — inside confer.mjs, or in a new shared bin/module?

## Options

- key: in-confer-mjs
  label: Add `mintGroupId` inside `skills/threadmill/bin/confer.mjs`
  tradeoff: `crypto` is already imported there (confer.mjs:61), the slug charset it must
    match is already defined there (confer.mjs:237), and the file already owns the confer
    id→filename mapping (mdPath/jsonlPath, confer.mjs:86-88). Single owner, no new file,
    no cross-area glob split. Downside: confer.mjs grows slightly; importers pull in a
    ~40KB module.
- key: new-shared-bin
  label: New `skills/threadmill/bin/group-id.mjs` (or lib) that confer.mjs re-exports
  tradeoff: Cleaner import surface for U2/U3 (small module, no CLI side-effects); reusable
    beyond confer. Downside: a NEW owned file → a new area/glob to keep disjoint, more
    surface to test, and duplicates the charset/slug knowledge that already lives in
    confer.mjs unless confer.mjs then imports it too (extra indirection for one function).

## Recommendation

**in-confer-mjs.** The charter names confer.mjs as the primary-owned prefix, `crypto` and
the slug charset already live there, and the spec calls it "confer.mjs / a tiny shared
helper" — favouring the in-file path. Keeps one owner and one source of truth. Revisit
`new-shared-bin` only if decision 0103 shows confer.mjs cannot be imported without running
its CLI (then a tiny extracted module is the clean fix).
