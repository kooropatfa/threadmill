---
id: view3
slug: the-panel-tab
area: view
owns:
  - skills/threadmill/bin/lib/wtmap/view/panel/**
  - skills/threadmill/bin/panel/worktrees.js
  - skills/threadmill/bin/panel/index.html
  - skills/threadmill/bin/panel/app.js
  - skills/threadmill/bin/threadmill-panel.mjs
depends_on: [view2]
done_when: Running node skills/threadmill/bin/worktree-map.mjs --selftest exits 0 with none of its panel cases skipped, and those cases prove that the panel server started from this checkout on an ephemeral port against a fake state directory serves the Worktrees tab in its shell and /worktrees.js, and answers GET /api/worktrees with the empty state carrying the scan command when no inventory was saved, an error and no page for a malformed or unknown-schema file, and for a saved fixture inventory a page byte-identical to the one map writes from it; that the served worktrees.js, imported by value, renders those three answers and frames the page with scripts allowed and same-origin withheld; and that node skills/threadmill/bin/panel-selftest.mjs still exits 0.
out_of_scope:
  - Starting a scan or map from the panel. The tab reads the last saved inventory and its reload button re-reads that file - a scan takes minutes, the panel has overheated this machine before, and map writes to the registry; the panel stays a reader.
  - Any action - no park, slim, plan or apply button and no POST route. The tab copies the same dry-run request as the page; action buttons come only after park has proven itself on real directories (decision 0001).
  - A second renderer. No row, label, filter, sum or copy logic in the tab file; the page comes from view2's render step.
  - A live overlay of run beats on the rows, an SSE subscription, a timer, polling, or a watch on the state directory.
  - Edits to styles.css, panel-selftest.mjs, any other tab, the server's discovery or any other route.
  - Changing what inv1, view1 or view2 do - a missing export is a thread to its owner.
expected_coordination:
  - view2 exports the render step (inventory and entry path in, page text out); inv1 exports the state-directory function and the saved-inventory reader (orchestrator ruling 6); view1 exports the fixture inventory and the Polish string table. Call them, never re-derive them; thread the owning milestone if a name changes. Render with the path of worktree-map.mjs in this same bin directory, so the tab's page equals the one map writes.
  - The three shared files are claimed here and by no other milestone of the plan - panel/index.html (one tab button after Backlog and one scene), panel/app.js (the tab name, the module in the loader list, its placeholder file name), threadmill-panel.mjs (one GET route, its handler, one line in the route-table comment). Touch nothing else in them; anything beyond that is a thread to the orchestrator.
  - panel-selftest.mjs is in nobody's owns. It boots this checkout's server and checks the existing tabs by inclusion, so a surgical edit keeps it green; a red there is a finding for a thread, not an edit.
  - The state directory comes from the one function the CLI context also uses (inv1, orchestrator ruling 6). The cases point it at a fake directory through that function's environment override, never through the panel's discovery seams.
  - Decision 0001 is confirmed `both` (2026-11-14); the owner was told the tab shows the last saved map with a reload button, not live state.
  - life2 depends on this milestone and names the tab in one line of the skill and one of the catalog.
---
## Scope

You own the Worktrees tab of the Threadmill panel: it shows the last inventory `map` saved as the very page `map` writes, framed, with that page's own copy-plan, a reload button that re-reads the saved file, and the command for a fresh scan. You add one read-only route and three small edits to the panel shell. The tab never scans, never writes and offers no action; the page's renderer is view2's, never a second one.

## Why a framed page, not a second renderer

Measured in the checkout: the panel server serves only flat files under `bin/panel/` (any path
with a slash other than `fonts/` is a 404), so a browser cannot load the page's script from
`bin/lib/wtmap/`. A tab that drew rows itself would be a second renderer - a second set of labels,
filters, sums and copy logic, drifting from the page from day one. Instead the route renders the
saved inventory with the render step `map` uses and returns the page; the tab shows it in a frame.
One renderer, one "Kopiuj plan", identical bytes by construction.

The frame allows scripts and withholds same-origin. Inventory text is untrusted (branch names,
commit subjects, prompt excerpts), and the panel has routes that write and delete
(`/api/runs/archive`, `/api/config/set`, `/api/messages/send`). Even if escaping failed somewhere,
a script inside the frame must not be able to reach them. The page's own content-security policy
(no network) stays in force inside the frame. The clipboard is delegated to the frame; when the
browser refuses it, the page's own dialog with the text is the path, as on a `file://` page.

## What the owner sees

- A tab "Worktrees" after "Backlog". The label is English like its siblings in the nav;
  everything inside the tab is Polish, like the page.
- A bar: "Ostatnia zapisana mapa - tylko do odczytu", the date of that scan, "Wczytaj ponownie",
  and "Nowy skan trwa kilka minut. Uruchom w terminalu:" with the command and "Kopiuj".
- Below it, the page itself, full width.
- Nothing saved yet: the bar with the command and one sentence; no frame.
- A saved file that is unreadable, malformed or of an unknown schema, or worktree-map modules
  that are missing or fail to load: one line naming the file or the module; no frame and never a
  partial page. Every other tab keeps working.

## The route

`GET /api/worktrees` reads one file, validates it, renders it, and answers JSON like every other
`/api/*` route, in one of three states: nothing saved, error, or the page with the date of its
scan and the command for a fresh one. The bar's Polish text arrives in the answer, resolved from
view1's string table, so the tab file holds no Polish of its own.

- **No spawn, no scan, no cache, no watch, no timer.** One file read and one render per request.
- **The panel cannot be taken down by this.** The handler loads the worktree-map module when the
  route is called, not when the server starts, and a module that is missing or throws turns into
  an error answer for this route only.
- **Nothing new leaves the machine.** The answer carries what the local page file already holds,
  on the panel's existing loopback bind; no listener is added.

## Heat

The tab asks for the page when it is first shown (a click on the tab or the `#worktrees` deep
link) and on each "Wczytaj ponownie", never at panel boot - `app.js` loads every tab module at
boot, and the answer carries a whole page. Nothing in the tab or the route runs periodically.

## The gate and its reach

- **The route over real HTTP.** A case in this prefix starts the panel server from this checkout
  on an ephemeral port, never 4317 (the machine singleton there runs the main checkout's code and
  exits 0 when the port is taken, which would test someone else's server), hermetic the way
  `panel-selftest.mjs` is (its discovery and beat-tier environment seams, a scratch directory, a
  fake state directory), and kills it on every exit path. A sandbox that denies the bind makes the
  case a skip, and a skip does not meet `done_when`: the handoff carries a harness line with 0 SKIP
  from a run that could bind.
- **The tab's own logic.** Its pure functions are imported by value from the served file, the
  pattern `panel-selftest.mjs` uses for `backlog.js`; the DOM wiring around them stays thin and is
  outside the gate.
- **Nothing else broke.** `panel-selftest.mjs` boots this checkout's server and drives every
  existing tab and route; green after the three edits is the regression gate for them.
- **Measured by hand, not gated.** Panel started from this checkout on a free port, a saved
  inventory of at least 300 real rows (its data stays out of the repo): rows in the tab equal rows
  in the inventory; "Kopiuj plan" works through the clipboard or the dialog; "Wczytaj ponownie"
  after a fresh `map` shows the new date; the network panel shows `/worktrees.js` at boot,
  `/api/worktrees` on first show and per reload, and nothing else during 60 idle seconds; console
  errors 0. Numbers in the handoff.

No mutation campaign: nothing here deletes or moves anything.

## Cut

Scanning from the panel, action buttons, live run state drawn onto rows (the Dashboard tab beside
it already shows live runs), a panel-styled native renderer, a deep link to one worktree.
