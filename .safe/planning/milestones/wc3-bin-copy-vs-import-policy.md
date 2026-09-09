---
id: wc3
slug: bin-copy-vs-import-policy
area: workflow-contract
depends_on: []
owns:
  - skills/threadmill/references/bin-architecture.md
done_when: "`references/bin-architecture.md` exists and states the rule, an operational definition of side-effect-free, and a per-site disposition for every existing duplicate — the four `resolveSafeDir` copies and the five beats-dir derivations — each marked migrate-to-lib or justified-in-place, such that a reader can decide any new helper's placement from the document alone without consulting a PR."
cites:
  - "§4.6 — the copy-versus-import tension is unresolved, and it is what drifted; #36 wants sharing, #43 deliberately copies, both defensible"
  - "§7.7 — a written rule on copy-versus-import for bin helpers, so the next helper has a policy instead of a precedent on each side"
  - "§3.1 — confer.mjs calls recordedBeatsDirFor and never defines it; a static audit catches a missing binding"
  - "§3.5 — bootstrap-agents.mjs's copy claims to mirror safe-write.mjs's resolver and does not; semantic drift a static audit cannot see"
  - "decision:1905"
---
## Scope
Write the copy-versus-import rule the audit owes as a reference document: executable bins do not import other executable bins, but they may import side-effect-free `bin/lib` helpers. Define side-effect-free operationally, state why the static undefined-symbol audit is necessary and not sufficient, and hold every existing duplicate of the record-dir and beats-dir derivations to a written disposition, so the next helper has a policy rather than one precedent on each side.

- The rule's content is settled by the confer; this milestone writes it, it does not re-decide it.
- The inventory the document must cover is already verified — `areas/workflow-contract/artifacts/bin-copy-vs-import-inventory.md`: two cross-bin imports (both into `safe-ownership.mjs`, which itself exports the very `resolveSafeDir` both importers duplicate), four implementations of the record-dir resolver, five sites of the beats-dir derivation, one of which was a call with nothing behind it.
- Spawning a sibling bin as a subprocess stays legal and the document must say so — `safe-beat.mjs` spawns `panel-metrics.mjs` with `SAFE_BEATS_DIR` passed explicitly. The rule is about import edges, not process boundaries.

## Out of scope
- Extracting the lib, writing `safe-resolve.mjs`, or migrating any copy. This milestone writes the policy; `plan-record-location` implements under it and is the milestone accountable for each copy's disposition.
- Editing `skills/threadmill/SKILL.md` to cross-reference the new document. Decision 1905 accepts that no pointer lands this run — three of the ten existing reference documents are linked from nowhere in `SKILL.md`, so this is precedent, and `SKILL.md` is `wc1`'s file.
- Shipping the enforcement assertion itself. `safe-selftest.mjs` is a shared append-only surface in this run under decision 1802, and the assertion belongs beside the lib extraction that makes it pass; the document specifies the assertion, `plan-record-location` lands it.
- Changing `safe-ownership.mjs`, `bootstrap-agents.mjs`, `confer.mjs`, `safe-run.mjs`, `safe-beat.mjs`, `safe-table.mjs` or `scr-audit.mjs` — every file named in the inventory belongs to another area or to nobody, and this milestone touches none of them.
- Reworking #43 before it lands. Its copied helper is priced, not reverted (locked constraint); the document records it as a justified copy with the lib extraction accountable for it.

## Expected coordination
- `plan-record-location`: the document licenses the `bin/lib` helper their `rl1` builds and specifies the assertion that protects it; the per-copy dispositions are the accounting list their extraction is answerable to. Thread sent.
- `plan-confer-adapter`: #43's copied `recordedBeatsDirFor` is the document's main worked example, and decision 1802's `per-area-scenario-blocks` convention is adopted here rather than re-raised.
