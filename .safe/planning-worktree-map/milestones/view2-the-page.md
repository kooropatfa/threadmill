---
id: view2
slug: the-page
area: view
owns:
  - skills/threadmill/bin/lib/wtmap/view/page/**
depends_on: [view1, act1, prov3, inv3]
done_when: Running node skills/threadmill/bin/worktree-map.mjs --selftest exits 0 and its page cases prove, reading only the generated file, that the page references nothing outside itself and carries a content-security policy forbidding every network load, that markup inside inventory text reaches the page only as inert text, that every worktree row shows its about line without being opened, that a row whose verdict offers nothing cannot enter the selection singly or through a bulk button, that the disk-strip shares and the selection totals equal the sums of the fixture, that an interrupted operation in the fixture is announced with its `recover` command, and that the copied block for a mixed park-and-slim selection passes the plan validator of act1 - and prove on the fixture kit's repository that map refuses to write inside a listed worktree, writes the page and the inventory it rendered owner-only into the state directory, records an observation unless --no-record, and that the page rendered again from that saved inventory is byte-identical.
out_of_scope:
  - Doing anything. The page runs no command, deletes nothing, talks to no server and has no execute button - it copies a dry-run request (confer C2 - a plan from the page is a request, not evidence).
  - Any judgement. Verdict, reasons and what a row may be ticked for come from the inventory; slim targets come from the owner's allowlist at run time and are never in the plan.
  - The panel tab (view3; decision 0001 confirmed `both`), a local web server, live refresh. The page is a snapshot of one scan and says its date; nothing here waits for or serves a tab.
  - Model calls or summaries. The page offers a copyable question instead (index, non-goals).
  - Remembering the selection or the filters across reloads; links that encode a filter.
  - Web fonts, images, icon sets, any asset fetched or bundled. System font stack only.
  - A headless browser in the repo or in the selftest; screenshots in the repo.
  - Branch deletion, push, merge or combining work across worktrees (out of v1 by C4 and the index).
  - A redacted variant of the page or of the saved inventory without prompts.
  - The owner's note and a 'yours' marker on a row - decision 0202 is in the backlog.
expected_coordination:
  - view1 owns the reading - names, groups, the about line, labels, locations, sums, the flattened parked and interrupted lists and the fixture inventory; the saved-file reader is inv1's. Import it and resolve everything in Node; never retype a label or a rule into the page script. Thread view1 for its exported names.
  - act1 exports the plan validator and fixes the copied block - one heredoc command ending in plan, absolute paths, the fields in the actions answer to view T5. Thread act1 before changing a field; run the copied block through its validator in your cases.
  - prov3 exports the one recording function map calls after the scan unless --no-record. A recording failure is reported per repository, the page is still written, the exit code is non-zero (provenance T3). prov3 must not depend on this milestone.
  - inv3 delivers the disk block of every row and the top-level volumes (total and free bytes) the strip is drawn against. Thread it before relying on a field name.
  - inv1 owns the CLI context, the schema validator and the contract document. The context carries the entry's own absolute path for the copied command and the state directory, which is inv1's one exported function of home and environment (orchestrator ruling 6). The saved inventory's location and permissions are in the contract inv1 writes; a deviation is a thread to the orchestrator, never an edit of that file.
  - Parked and interrupted operations arrive per repository (act3, act2; orchestrator ruling 1) and reach the page through view1's flattened lists. This milestone does not depend on either; when no repo carries a list the page renders nothing for it and claims nothing. The interrupted banner is always built (C2); decision 0402 (still asked) is `section` or `count` for parked - build under `section`.
  - Decision 0401 was withdrawn as engineering: `command`. Decision 0101 needs nothing from you - the offer arrives in the verdict. Decision 0202 is in the backlog: no note and no 'yours' marker on a row.
  - safe-selftest's S92b reads only bin/**/*.mjs (measured) as Node code, so browser-side code kept in a .js file and inlined by map is outside it; guard that file so importing it in Node touches no DOM (the pattern of panel/backlog.js), because the worktree-map harness checks every module under bin/lib/wtmap/ for inertness. A red in safe-selftest is a finding for a thread, not an edit to safe-selftest.mjs.
---
## Scope

You own the `map` command and what it writes: one self-contained HTML page in Polish built from the inventory - grouped by who commissioned each worktree, the about line on every row, filters, the disk drawn to scale, ticked rows turned into a dry-run request the owner copies out - and, beside it, the inventory it was built from, for every later reader. The page deletes nothing, loads nothing from the network and decides nothing.

## What the owner sees

The form was chosen from a prototype (`artifacts/spike/wt-page.mjs` in the plan record, 325 real
rows). Carry its shape over, not its code:

1. **Head.** Title, one sentence of totals, "Stan na <date of the scan>", the thresholds the
   verdict used (from `policy`), and a visible notice when the inventory is incomplete.
2. **Disk strip, to scale.** Per repo a segment for its worktrees with the ticked share hatched,
   then the rest of the disk and the free space. Every number is repeated as text: now, ticked,
   free after. One strip per volume when worktrees sit on more than one. Totals and free space
   come from the inventory's `volumes`; when they were not collected the strip is not drawn and
   the page says so, it never draws against a guessed disk.
3. **Safe records by age** (R3): count and size, those past the threshold singled out, one click
   to filter to them. Never preselected.
4. **Sticky filter bar.** Repo, verdict state with count and size, records only, minimum idle
   days, sort (largest, longest idle), search over name, branch, about line and commissioner.
5. **Groups by commissioner.** Title, count, size, the commissioner's own ask in two lines.
   An unknown commissioner says why and since when.
6. **Row.** A tick box only when the verdict offers something; name and branch; the about line
   with its source, always visible (R2: a first-class field, not a tooltip); verdict label; idle
   days; size, with its rebuildable part and its discard part named apart. Ticking sets the
   first offered action (the inventory orders `offers`, recommended first); a second offer is a
   choice on the row. What a tick would free is the whole directory for park, the rebuildable and
   discard parts for slim. A row with no about fact says so and is skipped by the bulk buttons -
   it can only be ticked by hand. `missing` and `unregistered` rows are listed and never tickable.
7. **Opened row.** The about facts in full; state and reasons; where the work lives; where it
   came from, with source and confidence; path and branch; "Kopiuj ścieżkę"; "Kopiuj pytanie: co
   tam jest?" (a question for an agent, since the tool calls no model).
8. **Tray.** Count and size of the selection; tick the visible rows for their first offer; tick
   the visible rows for slim only; clear; "Kopiuj plan". A dialog shows the copied text and stays
   usable when the browser refuses the clipboard.
9. **Interrupted operations, always** (contract C2, not subject to decision 0402): announced at
   the top of the page with the command that finishes or undoes each. **Parked** (decision 0402,
   built under `section`): a closed read-only section - name, what it was about, when it was
   parked, where the work lives, a button copying the restore command. Both lists come flattened
   across repositories from view1's reading; a repository whose block is an error is named as
   unreadable, never shown as empty.
10. Light and dark by system setting; usable at 390 px without horizontal scroll; every control
    reachable by keyboard; a status is never carried by colour alone.

## What "Kopiuj plan" copies (decision 0401 withdrawn as engineering: `command`, agreed with actions)

One block: three or four `#` comment lines in Polish (how many worktrees, how much space, the date
of the scan, "To polecenie najpierw tylko pokazuje, co zrobi. Niczego nie usuwa."), then one
command that hands the plan to `plan` on standard input. The plan carries `wtmap_plan: 1`,
`inventory_generated_at` and, per ticked row, the action, the worktree id, the repo, the absolute
path, and the HEAD and branch the scan saw. No prompt, no about text, no size, no verdict. `plan`
is always a dry run and prints the `apply <id>` line itself, so there is no second button that
executes.

## The `map` command

Scan (or read a saved inventory file through view1's reader), record the observation unless
`--no-record`, render, write, print where the page is. Engineering choices made at planning:

- **What it writes.** Two files in the state directory the CLI context names, each replaced on
  every run, owner-only permissions, written whole or not at all (a reader never sees half a
  file): the page, and the inventory it was rendered from. The saved inventory is the contract
  file of the index's foundation 5 - `table` reads it instead of scanning, and any later reader
  opens it without paying for a scan. A flag moves the page elsewhere; the inventory always lands
  in the state directory.
- **Refused inside a worktree.** A page path inside any worktree the inventory lists is refused:
  the file holds session prompts and private paths, and inside a checkout it is one `git add -A`
  away from a push.
- **A saved file in, nothing recorded and nothing re-saved.** `map` over a saved inventory renders
  it and records no observation (nothing was observed now) and leaves the saved inventory as the
  last real scan.
- **A failed write is not hidden.** On a full disk - the situation this tool exists for - each
  file that could not be written is named and the exit code is non-zero.
- **No browser is launched.** `open` is an external binary and `git` is the only one allowed.
  The command prints the path as a `file://` address.
- **Same inventory, same bytes.** No clock and no randomness at render time, and the entry path
  for the copied command is an input of the render step, not read from the CLI context. Two
  renders of one inventory are byte-identical, the cases are stable, and any later caller that
  passes the same entry path gets the same page.
- **What it exports for later readers:** the render step (inventory and entry path in, page text
  out). The saved inventory's location is inv1's state-directory function (orchestrator ruling
  6); `map` writes there and derives no location of its own.

## Self-contained means

One file: styles, script and data inline; the system font stack (the prototype's web-font link
was a request to a third party on every open, so it is dropped); a content-security policy that
allows inline style and script and nothing else. Text from the inventory is data: escaped where
it is inserted, and the embedded JSON cannot close its own script block.

## The gate and its reach

The cases examine the generated file itself - the text `map` wrote for the fixture - in two ways:
static assertions on that text, and the page's own script lifted out of the file and run in bare
Node against the embedded data. The precedents are `panel-selftest.mjs` evaluating `confer.js`'s
DOM-free region from the file the server serves, and importing `backlog.js` by value. So
everything that decides what is listed, selectable, summed and copied sits in a DOM-free part of
the page script; the wiring that touches the DOM stays thin and is outside the gate, stated here
so nobody assumes otherwise. The replay case (the saved inventory rendered again equals the page
byte for byte) proves both that rendering is deterministic and that the saved file is complete.

**Measured once, not gated.** No gate in this repo can see geometry or a real clipboard, and none
is listed for them. Before reporting done, generate the page for at least 300 rows (a real scan
on your machine; its data stays out of the repo), open it in a real browser at 1440 and 390 px,
and put the numbers in the handoff: horizontal overflow 0, console errors 0, the filter, bulk
tick and copy dialog exercised. A number that is not zero is a defect to fix, not to report.

## Traps the prototype and this repo already paid for

- A label map quietly drops what it does not know. Resolve labels through view1 only.
- An unread block is not an empty one: a row with a failed probe has no tick box and says why.
- The clipboard can be refused on a `file://` page. The dialog with the text is the fallback, not
  an error path.
- The page is a snapshot. Its date is on screen, and the copied plan carries the HEAD it saw, so
  the tool refuses a row that moved.
- Sizes are upper bounds where the filesystem shares blocks; the page says so next to the total.

## Cut

Selection that survives a reload, a staleness banner computed from the clock, a redacted page,
web fonts, any in-repo browser test.
