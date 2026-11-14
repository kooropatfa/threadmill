---
id: view2
slug: the-page
owns:
  - skills/threadmill/bin/lib/wtmap/view/page/**
depends_on: [view1, prov3, inv3]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case listed under `## Gate` in this document.
out_of_scope:
  - Doing anything - the page runs no command, deletes nothing, talks to no server and has no execute button; it copies a dry-run request (confer C2 - a plan from the page is a request, not evidence).
  - Any judgement - verdict, reasons, offers and the about fallback come from the inventory; slim targets come from the owner's allowlist at run time and are never in the plan.
  - The panel tab, a local web server, live refresh - view3; the page is a snapshot of one scan and says its date.
  - Measuring the page in a browser - view3 measures page and tab in one session; no headless browser in the repo or the selftest, no screenshots in the repo.
  - Writing the page anywhere but the state directory - there is no flag to move it.
  - Model calls or summaries - the page offers a copyable question instead.
  - Remembering the selection or the filters across reloads; links that encode a filter.
  - Web fonts, images, icon sets, any asset fetched or bundled - system font stack only.
  - A redacted variant of the page or of the saved inventory without prompts.
expected_coordination:
  - view1 - owns the reading (names, groups, the about line, labels, locations, sums, the flattened parked and interrupted lists) and the fixture inventory. Import it and resolve everything in Node; never retype a label or a rule into the page script. Thread view1 for its exported names.
  - prov3 - exports the one recording function `map` calls after the scan unless `--no-record`. A recording failure is reported per repository, the page is still written and the exit code is non-zero. prov3 must not depend on this milestone.
  - inv3 - delivers the disk block of every row and the top-level `volumes` (total and free bytes) the strip is drawn against. Thread it before relying on a field name.
  - inv1 - the CLI context (the entry's absolute path, `ctx.stateDir`), `refuseInsideWorkTree` and `writeStateFile` for both files, the schema validator, the saved-inventory reader and the contract document that names both files. A deviation is a thread to the orchestrator, never an edit of that file.
  - inv2 - the verdict carries `state`, `reasons` and `offers` and no `bulk` flag. A row whose `reasons` contain `about-unknown` may be ticked one by one and is never selected by a bulk control; the page keys on that reason alone, through view1's hand-only mark, and re-derives nothing.
  - act1 - fixes the copied block (one heredoc command ending in `plan`, absolute paths, the fields in the actions answer to view T5) and exports the plan validator the cases run it through. Thread act1 before changing a field.
  - act2 and act3 - interrupted and parked entries arrive through view1's flattened lists; no dependency on either. When no repo carries a list the page renders nothing for it and claims nothing.
  - view3 serves the page file this milestone writes, byte for byte, and measures it in a browser together with the tab.
---
## Scope

You own the `map` command and what it writes into the state directory: one self-contained Polish HTML page built from the inventory - grouped by who commissioned each worktree, the about line on every row, filters, the disk drawn to scale, ticked rows turned into a dry-run request the owner copies out - and beside it the inventory it was rendered from, for every later reader. The page deletes nothing, loads nothing from the network and decides nothing.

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
3. **Record checkouts by age** (R3): count and size, those the verdict offers singled out (view1's
   reading), one click to filter to them. Never preselected.
4. **Sticky filter bar.** Repo, verdict state with count and size, records only, minimum idle
   days, sort (largest, longest idle), search over name, branch, about line and commissioner.
5. **Groups by commissioner.** Title, count, size, the commissioner's own ask in two lines. An
   unknown commissioner says why and since when.
6. **Row.** A tick box only when the verdict offers something; name and branch; the about line
   with its source, always visible (R2: a first-class field, not a tooltip); verdict label; idle
   days; size, with its rebuildable part and its discard part named apart. Ticking sets the first
   offered action (the inventory orders `offers`, recommended first); a second offer is a choice
   on the row. What a tick would free is the whole directory for park, the rebuildable and discard
   parts for slim. A row whose `reasons` contain `about-unknown` (view1's hand-only mark) says
   that nobody knows what it is about and can be ticked only by hand; no bulk control selects it.
   `missing` and `unregistered` rows are listed and never tickable.
7. **Opened row.** The about facts in full; state and reasons; where the work lives; where it came
   from, with source and confidence; path and branch; "Kopiuj ścieżkę"; "Kopiuj pytanie: co tam
   jest?" (a question for an agent, since the tool calls no model).
8. **Tray.** Count and size of the selection; tick the visible rows for their first offer; tick the
   visible rows for slim only; clear; "Kopiuj plan". A dialog shows the copied text and stays
   usable when the browser refuses the clipboard.
9. **Interrupted operations, always** (contract C2): announced at the top of the page with the
   command that finishes or undoes each. **Parked** (decision 0402: a section): a closed read-only
   section - name, what it was about, when it was parked, where the work lives, a button copying
   the restore command. Both lists come flattened across repositories from view1's reading; a
   repository whose block is an error is named as unreadable, never shown as empty.
10. Light and dark by system setting; usable at 390 px without horizontal scroll; every control
    reachable by keyboard; a status is never carried by colour alone.

## What "Kopiuj plan" copies (decision 0401: a command)

One block: three or four `#` comment lines in Polish (how many worktrees, how much space, the date
of the scan, "To polecenie najpierw tylko pokazuje, co zrobi. Niczego nie usuwa."), then one
command that hands the plan to `plan` on standard input. The plan carries `wtmap_plan: 1`,
`inventory_generated_at` and, per ticked row, the action, the worktree id, the repo, the absolute
path, and the HEAD and branch the scan saw. No prompt, no about text, no size, no verdict. `plan`
is always a dry run and prints the `apply <id>` line itself, so there is no second button that
executes.

## The `map` command

Scan (or read a saved inventory file through inv1's reader), record the observation unless
`--no-record`, render, write, print where the page is. Engineering choices made at planning:

- **What it writes.** Two files in the state directory, each replaced on every run through inv1's
  `writeStateFile` (owner-only, written whole or not at all, errno thrown): the page, and the
  inventory it was rendered from. The saved inventory is the contract file of the index's
  foundation 5 - `table` reads it by default and any later reader opens it without paying for a
  scan. There is no flag that moves either file.
- **Never inside a work tree.** Before writing, `map` passes the target through inv1's
  `refuseInsideWorkTree`: the page holds session prompts and private paths, and inside a checkout
  it is one `git add -A` away from a push.
- **A saved file in, nothing recorded and nothing re-saved.** `map` over a saved inventory renders
  it, records no observation (nothing was observed now) and leaves the saved inventory as the last
  real scan.
- **A failed write is not hidden.** On a full disk - the situation this tool exists for - each file
  that could not be written is named and the exit code is non-zero.
- **No browser is launched.** `open` is an external binary and `git` is the only one allowed. The
  command prints the path as a `file://` address.
- **Same inventory, same bytes.** No clock and no randomness at render time; the entry path for
  the copied command is an input of the render step, not read from the CLI context. Two renders of
  one inventory are byte-identical. The render step is a pure function (inventory and entry path
  in, page text out); in v1 only `map` calls it.

## Self-contained means

One file: styles, script and data inline; the system font stack (the prototype's web-font link was
a request to a third party on every open, so it is dropped); a content-security policy that allows
inline style and script and nothing else. Text from the inventory is data: escaped where it is
inserted, and the embedded JSON cannot close its own script block. The browser-side code lives in a
`.js` file that `map` inlines and that Node can import without touching the DOM (the pattern of
`panel/backlog.js`), so the cases run its decision part by value.

## Gate

The cases examine the generated file itself - the text `map` wrote for the fixture inventory - in
two ways: static assertions on that text, and the page's own script lifted out of the file and run
in bare Node against the embedded data (precedents: `panel-selftest.mjs` evaluating `confer.js`'s
DOM-free region, and importing `backlog.js` by value). Everything that decides what is listed,
selectable, summed and copied sits in that DOM-free part; the DOM wiring stays thin and outside the
gate, stated here so nobody assumes otherwise.

Cases on the generated file:
- the page references nothing outside itself and carries a content-security policy forbidding
  every network load;
- markup inside inventory text reaches the page only as inert text;
- every worktree row shows its about line without being opened;
- a row whose verdict offers nothing cannot enter the selection, singly or through a bulk
  control; a row whose `reasons` contain `about-unknown` can be ticked singly and is skipped by
  every bulk control;
- the page's script reads no `bulk` property of a verdict: bulk controls key on the
  `about-unknown` reason through view1's mark and on nothing else;
- the disk-strip shares and the selection totals equal the sums of the fixture;
- an interrupted operation is announced with its `recover` command, and every parked entry is
  listed with its `unpark` command;
- the copied block for a mixed park-and-slim selection passes act1's plan validator.

Cases on the fixture kit's repository:
- `map` writes the page and the inventory it rendered owner-only into the state directory;
- with the state directory pointed inside a git work tree, `map` writes nothing and exits 2;
- `map` records an observation unless `--no-record`, and over a saved inventory records nothing
  and leaves the saved file unchanged;
- an injected write failure names the file and makes the exit code non-zero;
- the page rendered again from the saved inventory is byte-identical to the one `map` wrote,
  which proves both that rendering is deterministic and that the saved file is complete.

## Traps the prototype and this repo already paid for

- A label map quietly drops what it does not know. Resolve labels through view1 only.
- An unread block is not an empty one: a row with a failed probe has no tick box and says why.
- The clipboard can be refused on a `file://` page. The dialog with the text is the fallback, not
  an error path.
- The page is a snapshot. Its date is on screen, and the copied plan carries the HEAD it saw, so
  the tool refuses a row that moved.
- Sizes are upper bounds where the filesystem shares blocks; the page says so next to the total.

## Cut

Selection that survives a reload, a staleness banner computed from the clock, a redacted page, web
fonts, a flag that moves the page, any in-repo browser test.
