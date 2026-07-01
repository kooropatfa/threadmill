---
id: "0103"
area: id-minter
status: confirmed
recommended: export-single-source
chosen: export-single-source
confirmed_by: user (batch review)
affects_milestones: [m-u1]
---

## Question

Do U2 (confer-plan) and U3 (pp-hook) call one exported `mintGroupId`, or does each mint
its own id (duplicated slug+hex logic)?

## Options

- key: export-single-source
  label: Export `mintGroupId` once; U2/U3 import and call it
  tradeoff: One source of truth for the id shape, charset, and suffix length; a change to
    the format propagates everywhere. Requires confer.mjs to be importable without its CLI
    running on import (guard the CLI dispatch behind an `import.meta.main` / entrypoint
    check if it isn't already). Slightly more setup, far safer long-term.
- key: duplicate-inline
  label: Each consumer inlines its own `<slug>-<6hex>` minting
  tradeoff: No import/entrypoint plumbing; each site is self-contained. But three copies of
    the slug rules and suffix length WILL drift (one uses 6hex, another 8, a third slugifies
    differently) — exactly the collision/format-mismatch class the spec is trying to kill.

## Recommendation

**export-single-source.** The spec's whole point (D3) is one collision-safe id format; the
cross-area seam in the planning index explicitly says "id-minter publishes the mint
signature; confer-plan + pp-hook depend on it." Publish one exported `mintGroupId` (signature
in m-u1's `## Expected coordination`) and have U2/U3 import it. If confer.mjs runs its CLI on
import, gate that behind an entrypoint check (or extract per decision 0102's fallback) so the
export is importable. Never duplicate the minting logic.
