---
id: 1703-panel-degradation-must-be-loud
area: panel
raised_by: plan-panel
created: 2026-09-09T01:00:00Z
status: confirmed
recommended: loud-on-both-seams
chosen: loud-on-both-seams
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [pn1-coord-record-dedup-and-run-identity, pn2-two-rows-are-legible]
artifact: .safe/planning/areas/panel/artifacts/degradation-seams.md
cites: ["§3.1", "§4.5"]
options:
  - key: loud-on-both-seams
    label: both silent fallbacks carry a machine-readable marker on the response plus one stderr line, and panel-selftest asserts the marker
    tradeoff: closes the class rather than the instance, and reuses a precedent that already exists in this file and this harness (the Layer-2 degraded send path ships {degraded, warning} and panel-selftest asserts it); costs one field on two payloads; recommended
  - key: loud-on-ownership-only
    label: keep #43's ownership.source assertion as the whole answer and leave safeForRun as-is
    tradeoff: fixes the reported instance and leaves the run-detail seam able to answer from a thinner derivation with nobody the wiser — exactly the shape #43 spent a PR proving is dangerous
  - key: defer
    label: log nothing; rely on #43's static audit
    tradeoff: the static audit catches a missing binding, never a fallback that ran on purpose (the locked "necessary and not sufficient" constraint); a green suite over a degraded path is §4.5 repeating itself
---
## Decision
Must the panel's two silent fallbacks announce themselves?

## Why this matters now
The seam inventory found exactly two swallowing sites out of nine (the other seven already answer
`500` or `{ok:false, code, stderr}`):

- **`classifyOwnershipUncached`** (`threadmill-panel.mjs:1149-1179`) — `catch { return {ok:false} }`
  discards the error, a second `catch` swallows an unparseable result, and control falls to
  `classifyOwnershipMirror`. `ownership.source` is the only tell and was never logged or asserted
  before #43. Verified: every fixture row on baseline **and** on #39 reported
  `ownership.source: "panel-mirror"`.
- **`safeForRun`** (`:1456-1477`) — on `!r.ok`, unparseable stdout, or zero rows it substitutes
  `rowsFromAgentFiles(run.safe_path)` (`:798`), a different and thinner derivation. `r.code` and
  `r.stderr` are never read and no response field records which path ran, so "safe-table says there
  are no rows" is indistinguishable from "safe-table could not start".

This is §4.5's lesson moved from tests to runtime: an answer produced by a path nobody chose is not
evidence about the path they thought they were on.

## Recommendation & assumption (planning proceeds under this)
`loud-on-both-seams`, folded into pn1 (both sites are in pn1's file — the area has no second milestone
that could own them). pn2 surfaces the marker in the row so a degraded verdict is visible without
reading JSON.
