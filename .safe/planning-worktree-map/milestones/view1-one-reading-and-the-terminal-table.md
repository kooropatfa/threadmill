---
id: view1
slug: one-reading-and-the-terminal-table
owns:
  - skills/threadmill/bin/lib/wtmap/view/*.mjs
  - skills/threadmill/bin/lib/wtmap/view/fixtures/**
depends_on: [prov2]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case listed under `## Gate` in this document.
out_of_scope:
  - The HTML page, the `map` command, saving an inventory and everything interactive - that is view2, which imports this reading.
  - Any judgement - verdict state, reasons, offers, the about fallback, the record-age threshold, who commissioned a worktree. They arrive in the inventory; the view labels, sorts, sums and filters.
  - Reading git, the registry or a worktree - the only input is the inventory, from a fresh scan or the saved file.
  - Colour, box drawing, paging, a watch mode, an interactive terminal UI, a second machine-readable output (the inventory JSON already is one).
  - Any language besides Polish - strings sit in one table so a second language is a later, separate change.
expected_coordination:
  - prov2 - delivers `origin` (commissioner, birth, claims) and `about` (the headline already chosen, fallback included, with its source; member, plan, ask) inside the inventory, and exports their closed lists (shapes sketch, sections 3-4). A member is a row whose `about.member` is set. Never read the registry.
  - inv2 - delivers the verdict (state, reasons with their data, `about-unknown` included, offers, `idle_days`, `last_activity`; there is no `bulk` flag - a bulk control skips a row whose `reasons` contain `about-unknown`, and this reading keys on that reason and nothing else) and the state, work, remote, pr, activity and `record` blocks, and exports from `verdict.mjs` the lists of states and reason codes with the data keys of each. Write labels against those lists, not against the planning sketch. A record checkout is what the `record` block says; inv1's name hint only groups.
  - inv1 - owns the CLI entry and its seams (`command.mjs` and `selftest.mjs` anywhere under `bin/lib/wtmap/`), the fixture kit, the contract document, the schema validator, `ctx.stateDir` and the saved-inventory reader. `table` reads through that reader, never its own parsing; the fixture inventory goes through the validator before it is rendered.
  - inv3 - delivers the disk block. Until it lands a real row has no size - shown as not measured, never as zero.
  - view2 imports this reading and the fixture inventory. Publish the exported names on a thread when they are stable.
  - act2 and act3 - `repos[].interrupted` and `repos[].parked` arrive per repository. The reading flattens each into one list whose entries name their repo; an error block reads as unreadable for that repo, never as none. No dependency on either: when no repo carries a list its count line is not printed and nothing claims there are none. The interrupted count is always built (C2).
---
## Scope
You own the one place that turns the inventory into what a person reads - display names, commissioner groups, the about line, Polish labels for every verdict and reason code, where the work lives, sizes, record checkouts by age, parked and interrupted entries flattened across repositories - and the `table` command, which reads the last saved inventory unless told to scan. Everything returns text and decides nothing; it plugs into the CLI entry through its command and selftest seams.

## Why one reading

The table, the page, the panel tab and a later agent must say the same thing about the same
worktree. So naming, grouping, labelling and summing have ONE definition here and view2 imports
it. A second copy typed into the page is the drift `references/bin-architecture.md` exists to stop.

What the reading provides:

- **Three states per block, never two.** Every block of a row is a value, an error, or not
  collected (the contract names the last in `not_collected`). Each reads differently: the value,
  "nie udało się odczytać" with the probe, "nie zbierano". An unread block is never shown as
  empty or as zero. `pr.status: not-collected` reads "nie sprawdzano", never "brak PR".
- **Group.** The commissioner exactly as the inventory states it (`commissioner.key` groups,
  `commissioner.name` is printed untranslated). An unknown commissioner is its own group whose
  header says why (`unknown_reason`) and since when (`born`). A group header carries the ask its
  rows hold in `about.ask`, when there is one.
- **The about line** (owner requirement R2): one line per worktree, `about.headline` with its
  source named, exactly as prov2 chose it. A null headline reads "Nie wiadomo, o czym to jest"
  next to the label of the verdict's `about-unknown` reason - never a blank, and no fallback of
  this reading's own.
- **Hand-only rows** (C1). A row whose verdict `reasons` contain `about-unknown` is marked
  hand-only: no bulk control selects it, a single tick may. The mark keys on that reason and
  nothing else; no `bulk` field exists and none is read. view2's bulk controls take the mark.
- **Polish labels** for verdict states, reason codes with their data, commissioner kind, source,
  confidence, birth source and unknown reason. A code with no label is printed raw and marked as
  unknown, never dropped.
- **Where the work lives**, as a list of locations composed from facts: commits are on this disk
  in the repo, plus the remote when the inventory last saw HEAD there, with that date;
  uncommitted and unrebuildable files exist only in the directory. Never ordered into better and
  worse (confer, "Also settled").
- **Numbers.** Sizes in GB with a Polish decimal comma; the rebuildable part and the discard part
  named apart (a discarded log does not come back); idle days from `verdict.idle_days`, thresholds
  shown from `policy` - no "three days" typed into the view. Forms that need no plural logic
  (`szt.`, `d`, `GB`). A size flagged as an upper bound says so. A repo whose owner listed nothing
  as rebuildable (`allowlist: null`) reads "brak listy", not "0 GB".
- **Record checkouts by age** (R3): count and size of every record checkout, its idle days, and
  apart the count and size of those the verdict offers. The verdict already applied the age
  threshold and the in-use check; this reading compares no idle days with any policy value. A
  report, never a proposal.
- **A saved inventory file.** inv1's reader parses and validates it; this reading turns its
  refusal (missing, unreadable, malformed, unknown `schema`) into one error line naming the file,
  never a half-rendered table.
- **Refusals.** `complete: false` and its `errors` are printed at the top.

## The table

Plain text, identical in a terminal and in a pipe. By default it reads the last saved inventory
from the state directory and prints its date; `--scan` takes a fresh scan instead. With nothing
saved it prints one line naming the missing file, `map` and `--scan`, and no table. A header:
date of the scan, count, total size, record checkouts by age, anything incomplete, parked and
interrupted counts when the inventory carries them. Then per repo and commissioner group one
line per worktree: name, verdict label, idle days, size, the about line cut to the available
width. Flags: `--scan`, repo, minimum idle days, records only, sort by size or idle time.

With no filter every row of the inventory is printed exactly once - `missing`, `unregistered` and
`unknown` rows included.

## Gate

The cases examine text: what the table and the reading return. Two inputs, on purpose:

- **A fixture inventory** that passes inv1's schema validator, with every verdict state, every
  commissioner kind including unknown, a record checkout the verdict offers and one it does not,
  a block that is an error, a block that was not collected, a detached HEAD, a row with a null
  headline and the `about-unknown` reason, two repos, parked and interrupted blocks on both repos
  in the shape of the actions sketch at repo scope (one of them an error block), and one text
  field carrying markup (view2 needs it). For view2 it also carries (C11) top-level `volumes`
  with total and free bytes, `disk` blocks with rebuildable and discard parts and one marked
  `upper_bound`, and at least one row whose verdict holds two offers. It lives in
  `view/fixtures/` and view2 imports it.
- **A real scan** of the fixture kit's repository through `table --scan`. A hand-written shape
  production never emits is how `panel-selftest` once stayed green on a broken chain; this case
  fails when the scanner and the reading disagree about a field.

Cases:
- the table, from both inputs, prints every worktree exactly once under its commissioner group
  with its Polish verdict label, idle days, size and about line;
- a failed block, an uncollected block, an unknown commissioner and a null headline are printed
  as such;
- the parked and interrupted entries of every repo are counted once, and a repo whose block is
  an error is named as unreadable;
- record checkouts by age: the offered ones are exactly those whose verdict offers something,
  also when `policy.record_offer_after_days` in the fixture would say otherwise;
- `table` without flags reads the saved inventory and prints its date; with none saved it prints
  the one line and no table; a malformed file and one with a foreign `schema` each give an error
  line naming the file and no table;
- every verdict state, reason code and provenance code that inv2 and prov2 export as lists has a
  Polish label, so a code added there without a label here turns the case red;
- a row is hand-only exactly when its `reasons` contain `about-unknown`: the fixture's
  `about-unknown` row is, a row with offers and no such reason is not, and a handcrafted row
  carrying `bulk: false` without that reason is not;
- the fixture inventory holds every item listed above for view2 (`volumes`, the disk parts, an
  `upper_bound` size, a row with two offers, the `about-unknown` row), so none of them can drop
  out of it silently;
- no file under the view prefix holds an emoji or a long dash.

The cases cannot see how a terminal draws the text; nothing here claims they do.

## Engineering choices made at planning

- No colour and no box drawing in v1: one output for TTY and pipe, nothing to detect.
- No harness file. inv1's `--selftest` loads `selftest.mjs` from this prefix.
- Reading the saved file is the default because a scan of 300 worktrees takes minutes and has
  overheated this machine; a fresh one is one flag away.

## Cut

Colour, a `--json` table, per-column switches, watch mode.
