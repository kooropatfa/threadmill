---
id: rf1
slug: safe-push-design
depends_on: []
owns:
  - docs/rfcs/2026-07-11-safe-push-design.md
  - skills/threadmill/references/field-yml-schema.md
done_when: The RFC contains named sections pinning each of — knob path/values/default (decision 1302), the conflict path per write mode, the network/local failure matrix per mode, retry bounds, whether fetch-failure counts as "behind", multi-machine liveness/fold semantics, and the dashboard-toggle contract — grep-verifiable by section header, with rb4's four thread-asks each answered in one of them (the collection check is the header list + the four answers, not a role-play of the implementer).
cites:
  - "§7.2"
  - "§7.1"
  - "decision:1302"
  - "decision:1303"
---
## Scope
Own the safe.push DESIGN. Write `docs/rfcs/2026-07-11-safe-push-design.md` specifying the optional
remote mirror of the local-first safe: knob shape (top-level `safe:` block — never `workflow.push`),
the LOCKED conflict path (fetch; if behind, re-run JSON CAS transforms against remote HEAD; rebase
plain-content stages; plain push, no force), the fail-SOFT-network / hard-local failure matrix per
write mode, multi-machine liveness/fold semantics (cross-machine clocks exist only when push is on),
and the dashboard-toggle contract. Add the matching `safe.*` section to
`references/field-yml-schema.md`. Implementation belongs to Area B.

## Out of scope
- Implementing any push code in safe-write.mjs or bootstrap-agents.mjs (Area B, per this design)
- Building the dashboard toggle UI or its SSE wiring (Area G)
- Merging or evaluating f1/safe-write-local-branch (Area B; decision 1303)
- Renaming ledger-* docs/bins or sweeping legacy wording (Area D)
- Beat-tier changes (beats stay off-git; only the git tier's remote mirror is in scope)

## Expected coordination
B implements from this doc (rb4 depends_on rf1) — thread already sent with the f1/safe-write-local-branch prior-art pointer. G consumes the toggle contract section (§7.2 "dashboard toggle"). D1 renames land early — cite safe-protocol.md by its new name. field-yml-schema.md is exclusively this milestone's (verified at synthesis: rc3 does NOT own it; C cross-references only — any C-side edit request arrives as a thread, never a direct edit). The confer-LOCKED conflict path (record a600899, stamped on the planning index) is restated in the design doc as its normative source.
