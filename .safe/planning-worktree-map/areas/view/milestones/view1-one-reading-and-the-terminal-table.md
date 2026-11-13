---
id: view1
slug: one-reading-and-the-terminal-table
area: view
owns:
  - skills/threadmill/bin/lib/wtmap/view/*.mjs
  - skills/threadmill/bin/lib/wtmap/view/fixtures/**
depends_on: [inv2, prov2]
done_when: Running node skills/threadmill/bin/worktree-map.mjs --selftest exits 0 and its view cases prove on returned text that the terminal table, rendered both from a fixture inventory that passes the schema validator of inv1 and covers every verdict state, and from a real scan of the fixture kit's repository, prints every worktree exactly once under its commissioner group with its Polish verdict label, idle days, size and about line, prints a failed block, an uncollected block, an unknown commissioner and a missing about as such, reports safe-record size by age, has a Polish label for every verdict state, reason code and provenance code that inv2 and prov2 export as lists, and that no file under the view prefix holds an emoji or a long dash.
out_of_scope:
  - The HTML page, the map command and everything interactive - that is view2, which imports this reading.
  - Any judgement - verdict state, reasons, what a row may be ticked for, who commissioned it. They arrive in the inventory; the view labels, sorts, sums and filters.
  - Reading git, the registry or a worktree. The only input is the inventory, from the scan the CLI context offers or from a saved inventory file.
  - Colour, box drawing, paging, a watch mode, an interactive terminal UI, a second machine-readable output (the inventory JSON already is one).
  - Any language besides Polish. Strings sit in one table so a second language is a later, separate change.
  - Widening S99 in safe-selftest.mjs or exempting anything in S94 - that file is in nobody's owns.
expected_coordination:
  - inv2 delivers the verdict and the state, work, remote, pr and activity blocks this reading labels, and exports from verdict.mjs the lists of verdict states and reason codes with the data keys of each (inventory answer to view T1). Write labels against those lists, not against the planning sketch.
  - prov2 delivers the origin block (commissioner, birth, claims) and the about block (headline, note, plan, ask) inside the inventory and exports their closed lists (provenance shapes sketch, sections 3 and 4). Never read the registry.
  - inv1 owns the CLI entry, its seams (command.mjs, selftest.mjs, the fixture kit), the contract document and the schema validator. The table command and the view cases plug in there, with no harness file of your own; run the fixture inventory through the validator before rendering it.
  - inv3 delivers the disk block. Until it lands a real row has no size - render that as not measured, never as zero.
  - view2 adds its own command and cases under view/page/** and imports this reading. Publish the reading's exported names on a thread when they are stable.
  - Decision 0402 (parked worktrees) adds two count lines to the table header when the inventory carries parked and interrupted lists. Decisions 0101, 0201 and 0202 change what arrives in the verdict and in the about block, not how it is shown.
  - safe-selftest's static audits S92b and S94 walk bin/** recursively and see your modules. A red there is a finding for a thread, not an edit. S99 does not reach bin/lib/wtmap/** - do not cite it; the worktree-map harness carries its own inertness check.
---
## Scope

You own the one place that turns the inventory JSON into what a person reads - display names, commissioner groups, the about line, Polish labels for every verdict and reason code, where the work lives, sizes, safe-record size by age - and the first reader built on it, the `table` command. Everything returns text and decides nothing; it plugs into the CLI entry through its command and selftest seams.

## Why one reading

The table, the page, a later panel tab and a later agent must say the same thing about the same
worktree. So naming, grouping, labelling and summing have ONE definition here and view2 imports
it. A second copy typed into the page is the drift `references/bin-architecture.md` exists to stop.

What the reading provides:

- **Three states per block, never two.** Every block of a row is a value, an error, or not
  collected (the contract names the last in `not_collected`). Each reads differently: the value,
  "nie udało się odczytać" with the probe, "nie zbierano". An unread block is never shown as
  empty or as zero.
- **Group.** The commissioner exactly as the inventory states it. An unknown commissioner is its
  own group whose header says why (the reason code) and since when (the birth date).
- **The about line** (owner requirement R2): one line per worktree, with its source named. It is
  the headline provenance chose in the `about` block. When that is null the fallback is fixed
  here, once: the PR title, then the newest commit subject, both from inventory's blocks. No
  fact at all reads "Nie wiadomo, o czym to jest" - never a blank.
- **Polish labels** for verdict states, reason codes with their data, commissioner kind, source,
  confidence, birth source and unknown reason. A code with no label is printed raw and marked as
  unknown, never dropped.
- **Where the work lives**, as a list of locations composed from facts: commits are on this disk
  in the repo, plus the remote when the inventory last saw HEAD there, with that date;
  uncommitted and unrebuildable files exist only in the directory. Never ordered into better and
  worse (confer, "Also settled").
- **Numbers.** Sizes in GB with a Polish decimal comma; the rebuildable part and the discard part
  named apart (a discarded log does not come back); idle days and thresholds as the inventory
  gives them (`activity`, `policy`) - no "three days" typed into the view. Forms that need no
  plural logic (`szt.`, `d`, `GB`). A size flagged as an upper bound says so. A repo whose owner
  listed nothing as rebuildable reads "brak listy", not "0 GB".
- **Safe records by age** (R3): count and size of record checkouts, those past the inventory's
  record threshold singled out. A report, never a proposal.
- **Refusals.** An inventory whose `schema` the view does not know is an error naming both, never
  a half-rendered table. `complete: false` and its `errors` are printed at the top.

## The table

Plain text, identical in a terminal and in a pipe. A header: date of the scan, count, total size,
safe records by age, anything incomplete, parked and interrupted counts when the inventory carries
them. Then per repo and commissioner group one line per worktree: name, verdict label, idle days,
size, the about line cut to the available width. Flags: repo, minimum idle days, records only,
sort by size or idle time, and a saved inventory file to read instead of scanning.

With no filter every row of the inventory is printed exactly once - `missing`, `unregistered` and
`unknown` rows included.

## The gate and its reach

The cases examine text: what the table and the reading return. Two inputs, on purpose:

- **A fixture inventory** with every verdict state, every commissioner kind including unknown, a
  record checkout past the threshold, a block that is an error, a block that was not collected,
  a detached HEAD, a row with no about fact, two repos, parked and interrupted lists, and one
  text field carrying markup (view2 needs it). It goes through inv1's schema validator first.
- **A real scan** of the fixture kit's repository. A hand-written shape production never emits is
  how `panel-selftest` once stayed green on a broken chain; this case fails when the scanner and
  the reading disagree about a field.

The label case iterates the lists inv2 and prov2 export, so a code added there without a label
here turns it red. The cases cannot see how a terminal draws the text; nothing here claims they do.

## Engineering choices made at planning

- No colour and no box drawing in v1: one output for TTY and pipe, nothing to detect.
- No harness file. inv1's `--selftest` loads `selftest.mjs` from this prefix; that is the command
  in `done_when` and the one line plan-lifecycle registers.

## Cut

Colour, a `--json` table, per-column switches, watch mode.
