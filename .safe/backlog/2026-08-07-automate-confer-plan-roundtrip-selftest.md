id: bk-roundtrip-selftest
slug: automate-confer-plan-roundtrip-selftest
scope: Turn the documented plan<->confer round-trip spec (threadmill-parallel-planning
  references/planning-ledger.md L244-300, scenarios A and B) into an automated selftest
  S-scenario in skills/threadmill/bin/safe-selftest.mjs.
owns:
  - skills/threadmill/bin/safe-selftest.mjs
done_when: A selftest scenario builds a plan index.md with confer_id and a confer render-record
  with matching confer_id + plan, asserts both join directions resolve, and asserts
  graceful-missing (dangling/empty link renders without crash); suite stays green.
out_of_scope:
  - Changing the join contract itself (planning-ledger.md).
  - Panel rendering of the join (f4 delivered).
  - New confer transport.
Repro: f2 delivered the round-trip as a documented spec only (its owns glob was the doc);
  no S-scenario locks the join in.
Proposed fix: one S-scenario using the existing cf()/run() selftest helpers; fixture files in tmp.
Provenance: confer 2026-08-07-0230-confer-plan-panel-delivery-review (deferred item 1).
