---
id: "0101"
area: id-minter
status: confirmed
recommended: 6hex
chosen: 6hex
confirmed_by: user (batch review)
affects_milestones: [m-u1]
---

## Question

How long should the unique hex suffix be — 6 hex chars or 8?

## Options

- key: 6hex
  label: 6 hex chars (24 bits) — `safe-brain-a3f9c1`
  tradeoff: Shortest still-readable id; matches the spec's own example (`safe-brain-a3f9c1`)
    and the `done_when` regex `^[a-z0-9-]+-[0-9a-f]{6}$`. 2^24 ≈ 16.7M values; birthday
    collision risk ~50% only near ~4800 ids sharing one slug — far beyond realistic
    per-slug volume. Human-eyeball friendly.
- key: 8hex
  label: 8 hex chars (32 bits) — `safe-brain-a3f9c1e2`
  tradeoff: 256× more space, negligible collision risk even at scale; but longer, uglier
    in the panel/filenames, and does NOT match the spec example or the stated test regex —
    would force changing both. Mismatches the existing `bodyHash` 8-hex precedent only
    superficially (that's a content hash, not a uniqueness token).

## Recommendation

**6hex.** It is what the spec fixes as the example AND the `done_when` regex; `randomUUID`
already gives cryptographic randomness so 24 bits is ample for the intended per-slug
volume, and readability matters for a panel/filename id. Choose 8hex only if a future
multi-machine scale argument overrides readability — but the spec does not ask for it.
