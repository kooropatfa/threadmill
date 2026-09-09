---
id: ca3
slug: confer-docs-truthful
area: confer-adapter
depends_on:
  - ca1
  - ca4
owns:
  - skills/threadmill/references/confer-protocol.md
  - skills/threadmill-confer/SKILL.md
  - skills/t-c/SKILL.md
  - skills/t-confer/SKILL.md
  - skills/threadmill-c/SKILL.md
done_when: No `SAFE=$(test -d …)` resolver line survives in the five owned docs (grep for `test -d .ledger` returns nothing there), every remaining `verified`/`verified-headless` wording about the `claude` adapter either cites ca4's committed proof record or reads experimental/unproven with `tracked_by:`, and re-running `node skills/_aliases/generate-aliases.mjs` leaves `git status` clean.
cites:
  - "§7.9 — #37's Claude adapter happy path, never exercised against a live model"
  - "§3.4 — #37's docs claim verified Auto support while its only live evidence was an HTTP 429"
  - "§3.6 — the prose resolver falls back to .ledger/ silently and resolves branch-locally, never saying so"
  - "§7.2 — the silent, branch-local prose resolver is still live after #42 merges"
  - "§4.5 — metadata and green signals must not claim what was never proven"
  - "decision:1800"
  - "decision:1803"
---
## Scope
Make this area's confer docs true. No `verified`/`verified-headless` wording for the `claude` adapter unless ca4's committed record backs it — the runbook's `with` and `mode` bullets, the protocol's adapter table. Drop the branch-local `SAFE=$(test -d …)` one-liner from all four confer docs per decision 1803. Regenerate the three mirrors with `generate-aliases.mjs`; never hand-edit a generated file.

- **Be surgical, and fair to #37.** Verified: it already discloses the limit at
  `references/confer-protocol.md:347` ("verified flags; a live call can still be unavailable under
  account limits"), and its "verified flags (Claude Code 2.1.239)" note is **true** — re-verified
  against the installed 2.1.265. The false claims are localised: the runbook's `with` bullet
  ("`claude` (Claude Code; verified Auto)") and its `mode` bullet ("Default `auto` for `claude`…;
  manual for unverified adapters").
- **Two outcomes, one edit.** PROVEN → the wording stays `verified` and gains a citation to ca4's
  record. BLOCKED → `experimental / unproven` plus `tracked_by:` naming ca4. Write the label once,
  after ca4 reports, rather than churning the docs twice.
- **The resolver line** at `skills/threadmill-confer/SKILL.md:219` (+ the three mirrors at :220) is
  replaced by the snippet `record-location` publishes; absent that, by a pointer to
  `references/safe-protocol.md`'s documented hard-error rule (§4.3). Never a newly invented resolver.
- Mirrors are generated output: edit the canonical, run the generator, commit what it writes.

## Out of scope
- editing `references/field-yml-schema.md:98`'s `verified-headless` grouping — `record-location`'s
  file; threaded, not claimed
- editing `skills/threadmill-parallel-planning/SKILL.md`, `skills/t-pp/SKILL.md` or
  `references/planning-safe.md:116` — the peer areas' resolver sites (the third is unclaimed; reported
  by thread)
- designing the record-location mechanism, the `field.yml` key or `safe-resolve.mjs --intent` — this
  milestone only *calls* what that area publishes
- editing `confer.mjs` (ca1) or `safe-selftest.mjs` (ca2)
- rewriting the codex/agy adapter documentation, both of which are genuinely verified
- hand-editing any file carrying the `GENERATED MIRROR` header

## Expected coordination
- depends on **ca1** (the docs must be merged first) and on **ca4** (its PROVEN/BLOCKED verdict is the
  label this milestone writes).
- thread → `plan-record-location`: the canonical resolver snippet for prose (decision 1803), the
  unclaimed `planning-safe.md:116` site, and `field-yml-schema.md:98`'s `verified-headless` wording.
- thread → `plan-workflow-contract`: `skills/threadmill/SKILL.md` also describes the confer with
  `--list-models --cli <claude|codex|agy>`; if ca4 records BLOCKED, that sentence needs the same
  qualifier and the file is theirs.
