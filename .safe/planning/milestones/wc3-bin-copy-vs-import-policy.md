---
id: wc3
slug: bin-copy-vs-import-policy
area: workflow-contract
depends_on: []
owns:
  - skills/threadmill/references/bin-architecture.md
done_when: `references/bin-architecture.md` exists and states the rule, an operational definition of side-effect-free, and a per-site disposition — migrate-to-lib or justified-in-place — for every site the inventory artifact `areas/workflow-contract/artifacts/bin-copy-vs-import-inventory.md` enumerates, pinning no count anywhere in the document; it covers by name every cross-bin import edge the inventory enumerates, including all three that exist once Wave 0 has landed #43: `bootstrap-agents.mjs:33` importing `archiveTargets`, `safe-write.mjs:178` importing `classify`, and #43's `threadmill-panel.mjs` importing `classify as ownershipClassify`, all three from `safe-ownership.mjs` — with the third given an explicit disposition, since it IS the §8.2-9 violation this document exists to address; and it states in writing how the new rule coexists with in-repo decision 1001 ("shared-bin", LOCKED by confer a600899), which makes `safe-ownership.mjs` the single source of the ownership predicate; such that a reader can decide any new helper's placement from the document alone without consulting a PR.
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
- The inventory the document must cover is already verified — `areas/workflow-contract/artifacts/bin-copy-vs-import-inventory.md`: the cross-bin imports (all into `safe-ownership.mjs`, which itself exports the very `resolveSafeDir` its importers duplicate), the record-dir resolver implementations, and the beats-dir derivation sites, one of which was a call with nothing behind it. **The inventory was written against the baseline's two edges; on the tree this milestone actually starts from there are THREE, because Wave 0 lands #43 and #43 adds `import { classify as ownershipClassify } from "./safe-ownership.mjs"` to `threadmill-panel.mjs`. That third edge is the §8.2-9 violation the document owes a ruling on — it must be enumerated and dispositioned, not counted past.** **Cite the enumeration, never a count.** This plan has had a count corrected twice — §8.1-3 (41, not 42) and §8.1-6 (two files naming `recordedBeatsDirFor`, five materially different variants) — so the document lists sites by file and line and asserts no total.
- **The rule must reconcile with decision 1001, not silently overturn it.** `safe-ownership.mjs`'s own header states that decision 1001 ("shared-bin") is **LOCKED by confer a600899** and makes that file "the single source" for the ownership predicate, with three consumers acting on the same verdict — which is exactly why `bootstrap-agents.mjs:33` and `safe-write.mjs:178` import from an executable bin today. Read that header before writing a line. The document must say how *executable bins do not import other executable bins* and *1001's single source* coexist — whether the classifier moves to `bin/lib` (§8.2-9's option), whether 1001's edges are a named written exception, or both — and it may not imply 1001 is superseded, which only a confer can do.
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
