---
id: pn2
slug: two-rows-are-legible
area: panel
owns:
  - skills/threadmill/bin/panel/dashboard.js
depends_on:
  - pn1
done_when: With pn1's panel serving a fixture repo that carries two coordination records, the dashboard renders the two rows as two distinct runs — each labelled by pn1's discriminator rather than a repeated project·branch pair, neither reading as a duplicate of the other — and a row whose ownership verdict or agent rows came from a degraded fallback carries a visible marker; with the decision layer for both carved into a delimited, side-effect-free PURE-CORE region of bin/panel/dashboard.js, the one file this milestone owns, so the assertions need no DOM emulation; and pn2 delivers a ready-to-paste assertion block plus its fixture recipe by thread, demonstrated green against a worktree-hosted panel on an ephemeral port (never 4317). pn2 is complete when the render is correct, the PURE-CORE region is sliceable from the served /dashboard.js, and that block is delivered and shown green — all of which pn2 can prove from what pn2 owns. The ORCHESTRATOR applies the block to pn1's panel-selftest.mjs at collection and runs it there; pn1 is a wave earlier and already collected, so pn2 never edits that file. A manual browser check may accompany the evidence but never substitutes for the block, because a commit message is not runnable.
cites:
  - "§3.3 — un-collapsing the rows is only useful if the rows that appear are legible as different runs"
  - "§7.5 — the regression that proves two rows exist needs a UI in which two rows mean two runs"
  - "§4.5 — a degraded answer that looks identical to a real one is not evidence; the marker must be visible"
  - "§8.2-8 — after #39 two rows are identical but for `key`; pickRun resolves a repo basename to matches[0] at 14 route call sites"
  - "decision:1701"
  - "decision:1703"
---

## Scope

Own the dashboard's render of run identity: two rows of one repo must read as two runs — label each with pn1's discriminator instead of the repeated project·branch pair, keep the existing grouping and sort stable, and surface pn1's degraded marker so a row whose ownership verdict or agent rows came from a fallback says so on screen. Display only — no route, no server-side change, no new API field.

The existing row already renders `project`, `branch` and state off `/api/runs`; after #39 those three
are identical for every run of a repo, so the row template needs one more line of identity and nothing
else. Prefer the smallest change that makes two rows distinguishable at a glance and keeps a
single-run repo looking exactly as it does today — a repo with one run must not grow visual noise for
a case it does not have.

## Out of scope

- Any server-side change. `threadmill-panel.mjs` and `panel-selftest.mjs` are pn1's; supply the
  payload-field request and the harness assertion block by thread, never by editing. **`pn1` is a
  wave earlier and is already collected when this milestone runs, so there is no peer to accept a
  hunk — the orchestrator applies the block at collection.**
- `skills/threadmill/bin/panel/confer.js` — #37 authors it and `confer-adapter` owns it through that
  merge (decision 1705 / peer decision 1804). pn2 does not touch it.
- Deriving identity client-side. pn2 renders exactly the field pn1 ships under decision 1701; it does
  not hash, infer or reconstruct a run's identity in the browser.
- New tabs, new panels, or restructuring the shell. `panel-selftest` asserts the five pre-existing
  tabs plus Backlog are unchanged, and that assertion must stay green untouched.
- Changing the 0.75/0.95 fill thresholds, the ghost/inherited badge rules, or any other existing
  dashboard behaviour — this is an additive identity label plus a degraded marker.

## Expected coordination

- **pn1** must land first: the discriminator field and the degraded marker on `/api/runs` come from
  it. Agree both names in a thread *before* pn1 freezes the payload, then render them verbatim.
- Assertions live in **pn1's** harness, and the **orchestrator applies them at collection** — thread
  them with the fixture shape spelled out. This is exactly this repo's own precedent:
  `archive/v8-comprehensive-repair/milestones/rg2-fill-alerts-dashboard.md` had the identical shape
  (owns = `dashboard.js` only), and thread
  `2026-08-07-2305-rg2-asks-rg1-fill-ghost-selftest-assertions` records how it resolved — rg2 did NOT
  edit `panel-selftest.mjs`, carved a `// >>> PURE-CORE BEGIN` … `// <<< PURE-CORE END` region into
  its own file that the harness can `GET /dashboard.js`, slice and `new Function(...)` from Node, and
  handed over a ready-to-paste block with its fixture, *"the orchestrator is applying the block at
  collection"*. Copy that shape rather than re-deriving one. (Note the static route is
  `/dashboard.js`; `serveStatic` flattens `panel/`.)
- The panel serves `bin/panel/*` as runtime file copies: restart the server and hard-reload the tab
  before verifying anything, and never verify against port 4317 — the machine singleton there serves
  main-checkout code.
