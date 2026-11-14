---
id: view3
slug: the-panel-tab
owns:
  - skills/threadmill/bin/lib/wtmap/view/panel/**
  - skills/threadmill/bin/panel/worktrees.js
  - skills/threadmill/bin/panel/index.html
  - skills/threadmill/bin/panel/app.js
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/panel-selftest.mjs
depends_on: [view2]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case listed under `## Gate` in this document and `node skills/threadmill/bin/panel-selftest.mjs` exits 0 with its Worktrees block run, not skipped.
out_of_scope:
  - Starting a scan or `map` from the panel - the tab serves the last page `map` wrote; a scan takes minutes, the panel has overheated this machine before, and `map` writes to the registry.
  - Any action - no park, slim, plan or apply button and no POST route; the tab copies the same dry-run request as the page (decision 0001).
  - Rendering, validating or even reading the inventory - the route serves the page file as written; the long-lived server loads no renderer, reader or validator.
  - A live overlay of run beats on the rows, an SSE subscription, a timer, polling, or a watch on the state directory.
  - Edits to styles.css, any other tab, the server's discovery, any other route, or any existing block of panel-selftest.mjs.
  - Changing what inv1 or view2 do - a missing export is a thread to its owner.
expected_coordination:
  - view2 - writes the page into the state directory, whole and owner-only. This milestone serves that file as written, so the tab and `map` show the same bytes by construction. The browser session under `## Gate` measures view2's page as well.
  - inv1 - its `stateDir(home, env)` leaf module (orchestrator ruling 6, C13) is the one module under `bin/lib/wtmap/` the server imports: it imports only `node:path` and `node:os`, runs no git and refuses nothing (the inside-a-work-tree refusal is `writeStateFile`'s, at write time), so the route needs no lazy load and no error isolation. The cases point it at a fake directory through its environment override, never through the panel's discovery seams.
  - The three shell files are claimed here and by no other milestone - `panel/index.html` (one tab button after Backlog and one scene), `panel/app.js` (the tab name and the module in the loader list), `threadmill-panel.mjs` (one GET route, its handler, one line in the route-table comment). Touch nothing else in them; anything beyond that is a thread to the orchestrator.
  - `panel-selftest.mjs` is claimed here for one added block that reuses its `startPanel`, its hermetic environment and its cleanup; no second boot, and its existing assertions stay as they are.
  - Decision 0001 is `both`: the tab shows the last saved map, read-only, with a reload button.
  - life2 names the tab in one line of the skill and one of the catalog.
---
## Scope

You own the Worktrees tab of the Threadmill panel: it shows the last page `map` wrote, framed, with that page's own copy-plan, the time it was written, a reload button that re-reads the file, and the command for a fresh scan. You add one read-only route that serves the page file as written, three small edits to the panel shell and one block in `panel-selftest.mjs`. The tab never scans, renders, writes or acts.

## Why a framed page, not a second renderer

Measured in the checkout: the panel server serves only flat files under `bin/panel/` (any path with
a slash other than `fonts/` is a 404), so a browser cannot load the page's script from
`bin/lib/wtmap/`. A tab that drew rows itself would be a second set of labels, filters, sums and
copy logic, drifting from the page from day one. `map` already writes the whole page into the state
directory; the route returns that file and the tab shows it in a frame. One renderer, one "Kopiuj
plan", identical bytes by construction, and nothing in the long-lived server that can fail to load.

The frame allows scripts and withholds same-origin. Inventory text is untrusted (branch names,
commit subjects, prompt excerpts), and the panel has routes that write and delete
(`/api/runs/archive`, `/api/config/set`, `/api/messages/send`). Even if escaping failed somewhere, a
script inside the frame must not be able to reach them. The page's own content-security policy (no
network) stays in force inside the frame. The clipboard is delegated to the frame; when the browser
refuses it, the page's own dialog with the text is the path, as on a `file://` page.

## What the owner sees

- A tab "Worktrees" after "Backlog". The label is English like its siblings in the nav; everything
  inside the tab is Polish, like the page.
- A bar: "Ostatnia zapisana mapa - tylko do odczytu", when the page was written, "Wczytaj ponownie",
  and "Nowy skan trwa kilka minut. Uruchom w terminalu:" with the command and "Kopiuj". The page
  itself carries "Stan na <date of the scan>" in its head.
- Below it, the page itself, full width.
- Nothing written yet: the bar with the command and one sentence; no frame.
- A page file that cannot be read: one line naming the file; no frame. Every other tab keeps
  working.

The bar's few Polish strings live in `worktrees.js`; no inventory label is among them.

## The route

`GET /api/worktrees` stats and reads one file, the page in the state directory, and answers JSON
like every other `/api/*` route in one of three states: nothing written (with the scan command), an
error naming the file, or the page text with its modification time and the scan command. No spawn,
no scan, no render, no cache, no watch, no timer. The answer carries what the local page file
already holds, on the panel's existing loopback bind; no listener is added.

The tab asks for the page when it is first shown (a click on the tab or the `#worktrees` deep link)
and on each "Wczytaj ponownie", never at panel boot - `app.js` loads every tab module at boot, and
the answer carries a whole page.

## Gate

Static cases under `bin/lib/wtmap/view/panel/`, run by `worktree-map.mjs --selftest`:
- the served `worktrees.js`, imported by value, renders the three answers: the bar with the
  command and no frame when nothing is written; one line naming the file and no frame on an
  error; the page in a frame whose `sandbox` allows scripts and does not allow same-origin;
- `worktrees.js` holds no timer, interval or `EventSource`, and requests the route only from the
  tab's show handler and the reload button;
- `index.html` carries the tab button after Backlog and one scene; `app.js` lists the module;
- `threadmill-panel.mjs` imports nothing from `bin/lib/wtmap/` except inv1's `stateDir` leaf
  module, and that module's own import list is only `node:path` and `node:os`, so nothing the
  server loads at boot can pull in git, the reader or the validator.

The Worktrees block in `panel-selftest.mjs`, on the server it already boots from this checkout on
an ephemeral port (never 4317) with a fake state directory:
- `/worktrees.js` is served;
- `GET /api/worktrees` answers the empty state with the scan command when no page is written;
  after a page file is written, its exact bytes and its modification time; for a page file that
  cannot be read, an error naming the file while `/api/runs` still answers;
- every existing assertion of the file still passes.

A sandbox that denies the bind makes `panel-selftest.mjs` fail, not skip: run it where it can bind
and put its summary line in the handoff.

**One browser session, by hand, for page and tab together.** No gate in this repo sees geometry or
a real clipboard. Before reporting done, on an inventory already saved by `map` with at least 300
real rows (its data stays out of the repo), in one session: the page file at 1440 and 390 px
(horizontal overflow 0, console errors 0, the filter, a bulk tick and the copy dialog exercised);
then the panel started from this checkout on a free port: rows in the tab equal rows in the
inventory, "Kopiuj plan" works through the clipboard or the dialog, "Wczytaj ponownie" after a
fresh `map` shows the new time, console errors 0. Numbers in the handoff. A number that is not
zero is a defect to fix, not to report.

No mutation campaign: nothing here deletes or moves anything.

## Cut

Scanning from the panel, action buttons, rendering in the server, live run state drawn onto rows
(the Dashboard tab beside it already shows live runs), a panel-styled native renderer, a deep link
to one worktree.
