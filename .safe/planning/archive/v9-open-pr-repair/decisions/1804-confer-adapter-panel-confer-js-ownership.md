---
id: 1804-confer-adapter-panel-confer-js-ownership
area: confer-adapter
raised_by: plan-confer-adapter
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: file-to-confer-assertion-to-panel
chosen: file-to-confer-assertion-to-panel
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [ca1-land-37-on-integration]
artifact: .safe/planning/areas/confer-adapter/artifacts/37-verification-inventory.md
options:
  - key: file-to-confer-assertion-to-panel
    label: `bin/panel/confer.js` belongs to `confer-adapter` (its brief names the file); the behavioural host-neutral assertion goes to `plan-panel`, who owns `panel-selftest.mjs`
    tradeoff: "Follows each brief as written — `confer-adapter` is named the file explicitly, `panel` claims `bin/panel/**` as a prefix, and the more specific naming wins. The gate lands where the harness lives, so no area writes into another's test file. Cost: the confer view's owner and its gate's owner differ, which needs one thread instead of zero. Recommended."
  - key: whole-panel-dir-to-panel
    label: `bin/panel/**` including `confer.js` goes to `plan-panel`; this area only reviews
    tradeoff: "One owner per directory is simpler to police. But #37's panel change *is* confer semantics (participant zero is the host, so Claude may be the foreign reviewer), and it merges as part of #37 — splitting the merge across areas makes an atomic commit impossible."
---
## Decision
`skills/threadmill/bin/panel/confer.js` appears in two area prefixes, and the gate for #37's change to
it lives in a third file this area does not own.

## Why this matters now
This area's brief names `bin/panel/confer.js`; `plan-panel`'s brief claims `bin/panel/**`. Separately,
#37's only proof of its panel change is a **text** assertion in `panel-selftest.mjs`
(`conferJs.text.includes("state.mainRole")`) — it never renders a confer whose host is not Claude.
Verified here that the behaviour is sound and gateable today: `/api/confer/list` returns
`participants` in frontmatter order (`threadmill-panel.mjs:1688,1768`) and `--open` makes participant
zero the opener, so a `[codex, claude]` fixture must render **codex** as the main bubble and
**claude** as a foreign reviewer.

## Recommendation & assumption (planning proceeds under this)
`file-to-confer-assertion-to-panel`. ca1 owns `bin/panel/confer.js` through the merge; a thread hands
`plan-panel` the behavioural assertion above, with the fixture shape spelled out so they need no
guesswork. If they decline, it becomes backlog with `tracked_by:` — never a silent text-only gate
claimed as verification (§4.5).
