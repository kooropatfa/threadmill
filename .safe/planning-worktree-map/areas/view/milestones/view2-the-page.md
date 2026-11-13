---
id: view2
slug: the-page
area: view
owns:
  - skills/threadmill/bin/lib/wtmap/view/page/**
depends_on: [view1, act1, prov3, inv3]
done_when: Running node skills/threadmill/bin/worktree-map.mjs --selftest exits 0 and its page cases prove, reading only the generated file, that the page references nothing outside itself and carries a content-security policy forbidding every network load, that markup inside inventory text reaches the page only as inert text, that every worktree row shows its about line without being opened, that a row whose verdict offers nothing cannot enter the selection singly or through a bulk button, that the disk-strip shares and the selection totals equal the sums of the fixture, and that the copied block for a mixed park-and-slim selection passes the plan validator of act1 - and prove on the fixture kit's repository that map refuses to write the page inside a listed worktree, records an observation when it writes it elsewhere, and with --no-record writes the same page and records none.
out_of_scope:
  - Doing anything. The page runs no command, deletes nothing, talks to no server and has no execute button - it copies a dry-run request (confer C2 - a plan from the page is a request, not evidence).
  - Any judgement. Verdict, reasons and what a row may be ticked for come from the inventory; slim targets come from the owner's allowlist at run time and are never in the plan.
  - A panel tab, a local web server, live refresh. The page is a snapshot of one scan and says its date.
  - Model calls or summaries. The page offers a copyable question instead (index, non-goals).
  - Remembering the selection or the filters across reloads; links that encode a filter.
  - Web fonts, images, icon sets, any asset fetched or bundled. System font stack only.
  - A headless browser in the repo or in the selftest; screenshots in the repo.
  - Branch deletion, push, merge or combining work across worktrees (out of v1 by C4 and the index).
  - A redacted variant of the page without prompts.
expected_coordination:
  - view1 owns the reading - names, groups, the about line, labels, locations, sums. Import it and resolve everything in Node; never retype a label or a rule into the page script. Thread view1 for its exported names.
  - act1 exports the plan validator and fixes the copied block - one heredoc command ending in plan, absolute paths, the fields in the actions answer to view T5. Thread act1 before changing a field; run the copied block through its validator in your cases.
  - prov3 exports the one recording function map calls after the scan unless --no-record. A recording failure is reported per repository, the page is still written, the exit code is non-zero (provenance T3). prov3 must not depend on this milestone.
  - inv3 delivers the disk block of every row and the top-level volumes (total and free bytes) the strip is drawn against. Thread it before relying on a field name.
  - inv1 owns the CLI context and the schema validator. The context carries the entry's own absolute path for the copied command (inventory answer to view T3). Thread inv1 for importing the validator when map reads a saved inventory file, which it has not confirmed (view thread T7).
  - Parked and interrupted operations reach you as two top-level lists when a collector provides them (inventory answer to view T6, actions answer to view T6); which milestone ships that collector is still open (view thread T6). Their about text is joined from the registry by provenance. Render nothing for them when they are absent.
  - Decisions 0401 (what is copied) and 0402 (parked section) are to-confirm; build under command and section. Decision 0101 needs nothing from you - the offer arrives in the verdict.
  - safe-selftest's S92b walks bin/**/*.mjs recursively and reads what it finds as Node code. Keep browser-side code where that audit does not misread it; a red there is a finding for a thread, not an edit to safe-selftest.mjs.
---
## Scope

You own the `map` command and the page it writes: one self-contained HTML file built from the inventory, in Polish, that groups worktrees by who commissioned them, shows what each is about on the row itself, filters and sorts, draws the disk to scale, and turns ticked rows into a dry-run request the owner copies out. The page deletes nothing, loads nothing from the network and decides nothing: every verdict and offer comes from the inventory.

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
   choice on the row. What a tick would free is the
   whole directory for park, the rebuildable and discard parts for slim. A row with no about fact
   says so and is skipped by the bulk buttons - it can only be ticked by hand.
7. **Opened row.** The about facts in full; state and reasons; where the work lives; where it
   came from, with source and confidence; path and branch; "Kopiuj ścieżkę"; "Kopiuj pytanie: co
   tam jest?" (a question for an agent, since the tool calls no model).
8. **Tray.** Count and size of the selection; tick the visible rows for their first offer; tick
   the visible rows for slim only; clear; "Kopiuj plan". A dialog shows the copied text and stays
   usable when the browser refuses the clipboard.
9. **Parked and interrupted** (decision 0402): a closed read-only section - name, what it was
   about, when it was parked, where the work lives, a button copying the restore command; an
   interrupted operation is announced above the list with the command that finishes or undoes it.
10. Light and dark by system setting; usable at 390 px without horizontal scroll; every control
    reachable by keyboard; a status is never carried by colour alone.

## What "Kopiuj plan" copies (decision 0401, agreed with actions)

One block: three or four `#` comment lines in Polish (how many worktrees, how much space, the date
of the scan, "To polecenie najpierw tylko pokazuje, co zrobi. Niczego nie usuwa."), then one
command that hands the plan to `plan` on standard input. The plan carries, per ticked row, the
action, the worktree id, the repo, the absolute path, and the HEAD and branch the scan saw. No
prompt, no about text, no size, no verdict. `plan` is always a dry run; there is no second button
that executes, because the dry run prints that line itself.

## The `map` command

Scan (or read a saved inventory file), record the observation unless `--no-record` (a saved file
is never recorded: nothing was observed now), render, write, print where the page is. Engineering
choices made at planning:

- **Where the page lands.** One fixed file under the user's state directory, replaced on each run,
  owner-only permissions; a flag overrides the path. It is refused inside any worktree the
  inventory lists: the file holds session prompts and private paths, and inside a checkout it is
  one `git add -A` away from a push.
- **No browser is launched.** `open` is an external binary and `git` is the only one allowed.
  The command prints the path as a `file://` address.
- **Same inventory, same bytes.** No clock and no randomness at generation, so two runs on one
  inventory can be compared and the cases are stable.

## Self-contained means

One file: styles, script and data inline; the system font stack (the prototype's web-font link
was a request to a third party on every open, so it is dropped); a content-security policy that
allows inline style and script and nothing else. Text from the inventory is data: escaped where
it is inserted, and the embedded JSON cannot close its own script block.

## The gate and its reach

The cases examine the generated file itself - the text `map` wrote for the fixture - in two ways:
static assertions on that text, and the page's own script lifted out of the file and run in bare
Node against the embedded data. The precedent is `panel-selftest.mjs` running `dashboard.js`'s
DOM-free region from the file the server actually serves. So everything that decides what is
listed, selectable, summed and copied sits in a DOM-free part of the page script; the wiring that
touches the DOM stays thin and is outside the gate, stated here so nobody assumes otherwise.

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
