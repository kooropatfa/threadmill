---
id: ca3
slug: confer-docs-truthful
area: confer-adapter
depends_on:
  - ca1
  - ca4
owns:
  - skills/threadmill/references/confer-protocol.md
  - skills/threadmill/SKILL.md
  - skills/threadmill-confer/SKILL.md
  - skills/t-c/SKILL.md
  - skills/t-confer/SKILL.md
  - skills/threadmill-c/SKILL.md
done_when: No `SAFE=$(test -d …)` resolver line survives in the five owned docs (grep for `test -d .ledger` returns nothing there), every remaining `verified`/`verified-headless` wording about the `claude` adapter either cites ca4's committed proof record or reads experimental/unproven with `tracked_by:`, when ca4 records BLOCKED the two `--cli <claude|codex|agy>` lines #37 writes into `skills/threadmill/SKILL.md` carry that same qualifier — written directly, since this milestone now owns that file for exactly this edit: `wc1` authors it in **Wave 1** and has been collected before this milestone starts in **Wave 3**, so the file has exactly one live writer at that point — and re-running `node skills/_aliases/generate-aliases.mjs` leaves `git status` clean.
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
  account limits"), and its "verified flags (Claude Code 2.1.239)" note was **true** when
  measured. **Do not carry a version number out of this plan: run `claude --version` at execution and
  cite what it returns.** The planning run read `2.1.265`; the `/code-review` finisher read `2.1.266`.
  The number moves, and a pinned one is the same rot this milestone exists to remove. The false claims
  are localised: the runbook's `with` bullet
  ("`claude` (Claude Code; verified Auto)") and its `mode` bullet ("Default `auto` for `claude`…;
  manual for unverified adapters").
- **Two outcomes, one edit.** PROVEN → the wording stays `verified` and gains a citation to ca4's
  record. BLOCKED → `experimental / unproven` plus `tracked_by:` naming ca4. Write the label once,
  after ca4 reports, rather than churning the docs twice.
- **The resolver line** at `skills/threadmill-confer/SKILL.md:219` (+ the three mirrors at :220) is
  replaced by the snippet `record-location` publishes; absent that, by a pointer to
  `references/safe-protocol.md`'s documented hard-error rule (§4.3). Never a newly invented resolver.
- Mirrors are generated output: edit the canonical, run the generator, commit what it writes.
- **`skills/threadmill/SKILL.md`'s two `--cli <claude|codex|agy>` lines are this milestone's obligation
  on the BLOCKED branch, and the file is in this milestone's `owns` for that reason.** `wc1` authors it
  in **Wave 1** — before `ca4` (**Wave 2**) has a verdict — so `wc1` cannot carry the qualifier; this
  milestone is **Wave 3**, already `depends_on: ca4`, and already writes the identical label into the
  four confer docs, so writing it once more in the same commit is the cheapest honest home for it.
  **`wc1` has been collected by then, so `skills/threadmill/SKILL.md` has exactly one live writer at
  this point** — the glob appears in two milestones' `owns`, never in two concurrent ones. On PROVEN
  nothing is written to that file at all.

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
  `--list-models --cli <claude|codex|agy>` in two places; `wc1` authors that file in **Wave 1**, but
  `ca4`'s verdict does not exist until **Wave 2** closes, so **this milestone carries the
  BLOCKED-branch qualifier there in Wave 3, as the file's second and by then only live writer**
  (agreed with `wc1`). The orchestrator's own collection-time check on that file — that both `--cli`
  lines and the #38/#40 union bullet survived — runs after `ca1` and `wc1` are collected; this edit
  amends those lines rather than removing them, so the check still holds afterwards.
