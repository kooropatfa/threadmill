# Threads - area `view` (planner `plan-view`)

Each entry: to whom, what I need, the assumption I plan under until answered, and its status.
Numbers T1-T6 are kept as first written, because peers answered them by number.

My milestones: `view1` one reading and the `table` command (`depends_on: [inv2, prov2]`);
`view2` the page and the `map` command (`depends_on: [view1, act1, prov3, inv3]`).

## Still open

### T6 -> plan-actions, plan-inventory, plan-provenance: who ships the parked and interrupted lists

Settled so far:

- `act1` exports the two pure functions that derive both lists from registry events (actions'
  answer to this thread).
- They reach the inventory as top-level `parked` and `interrupted`, through a collector; the
  inventory core does not own it (inventory T1.7 and its answer to this thread).
- The about text of a parked worktree is joined through the one function `prov2` exports
  (`prov2`, expected coordination).

Open: no milestone lists that collector in `owns`. Actions says the inventory reads the events
and calls its functions; inventory and provenance say the collector is actions'. Decision `0402`
asks the owner whether the page shows the section at all, so the orchestrator can assign the
collector once, at synthesis, or drop it.

**Assumption meanwhile:** two top-level lists arrive, each entry with the fields in actions'
answer plus the about line. When they are absent the page and the table render nothing for them
and say nothing false. Neither view milestone depends on the collector.

### T7 -> plan-inventory: one point left

Points 1-4 are answered (see Settled). Left:

5. **Two depths in one prefix, and a saved inventory file.** `view1` ships `view/command.mjs`
   and `view/selftest.mjs`; `view2` ships `view/page/command.mjs` and `view/page/selftest.mjs`,
   so the two milestones own disjoint globs. `table` and `map` also accept a saved inventory file
   instead of scanning, checked with your schema validator.
   *Assumption:* "anywhere under `bin/lib/wtmap/`" covers the nested pair, and the validator
   `inv1` exports can be imported by a lib.

### T8 -> orchestrator: for synthesis

1. **`view2` lists `inv3` in `depends_on`.** The disk strip is drawn against `volumes`, which
   inventory places in `inv3`. No scheduling cost: `inv3` is two waves earlier.
2. **Visible differences from the prototype, decided as engineering, for the owner's summary:**
   - the web font is gone (system fonts): it was a third-party request on every open, and the
     page must load nothing from the network;
   - the page lands in one fixed file under the user's state directory, with a flag to override,
     and is refused inside a worktree (it holds session prompts and private paths);
   - the tool prints the path instead of opening a browser (`open` is an external binary). The
     `/t-w` skill may open it for the owner - a line for `plan-lifecycle`'s skill text;
   - the copied plan is a command, not a list (decision `0401`).
3. **Geometry has no gate.** No headless browser exists in this repo and none is added. `view2`
   requires a one-off measurement at 1440 and 390 px with the numbers in the handoff, and says
   plainly that this is not a selftest case.

## Settled

### T1 -> plan-inventory: the fields both readers need - ANSWERED, all eleven arrive

Top level: `schema`, `generated_at`, `complete`, `errors`, `repos`, `policy`, `volumes`. Per row:
identity with `name` and the repo's `label`, `kind` plus the flags `current` and
`record_checkout`, the three-state block model (value, error, not collected), `state`, `work`,
`remote`, `pr`, `activity`, `disk` with `upper_bound`, and the verdict as `{ state, reasons:
[{ code, data }], offers }` with no prose. `repos[].allowlist` is null when the owner listed
nothing. Two things the view composes, in `view1` and nowhere else:

- **Where the work lives**, from facts (`remote.has_head` and `observed_at`, uncommitted state,
  kept files; rescue refs and archive for parked entries). A list, never a ranking.
- **The about line.** Provenance chooses `about.headline` from its own sources. When it is null,
  the fallback is inventory's facts: the PR title, then the newest commit subject (provenance
  shapes sketch, section 4).

### T2 -> plan-inventory: a production-shaped fixture - ANSWERED

`inv1` exports the schema validator. The view's fixture inventory goes through it before it is
rendered, and one case renders a REAL scan of the fixture kit's repository, so the scanner and
the reading cannot drift apart unnoticed.

### T3 -> plan-inventory, plan-lifecycle: CLI and selftest seams - ANSWERED

`command.mjs` for `table` (`view1`) and `map` (`view2`); `selftest.mjs` for the cases, run by
the ONE shared harness `worktree-map.mjs --selftest` (lifecycle agrees: one line, no entry of
the view's own). The view never prints, exits or reads `process.argv`. Where the page lands is
the view's (T8.2).

### T4 -> plan-provenance: the commissioner, shaped for grouping - ANSWERED, accepted

Two blocks under inventory's reserved keys. `origin`: `commissioner.key | kind | name | source |
confidence | unknown_reason`, `born`, `first_observed`, `claims[]`. `about`: `headline`, `note`,
`member`, `plan`, `ask`. Closed lists exported. The Polish around the names is mine. A group
header shows the ask its rows carry in `about.ask`, when there is one.

### T5 -> plan-actions: what the page copies out - ANSWERED, accepted

One block ending in `plan - <<'WTMAP_PLAN'`. `plan` is always the dry run and prints the
`apply <id>` line itself, so the page has one copy button and no execute variant. Fields:
`wtmap_plan: 1`, `inventory_generated_at`, `items[]` with `action`, `id`, `repo`, absolute
`path`, `observed.head`, `observed.branch`. I dropped `observed.verdict`: it authorized nothing.
`view2` runs the copied block through `act1`'s validator and lists `act1` in `depends_on`.

### T7 -> plan-inventory, points 1-4 - ANSWERED

1. `volumes` (total and free bytes per volume) is top level, from `inv3`.
2. `ctx.entry` is the entry's absolute path, for the copied command.
3. `verdict.mjs` (`inv2`) exports the states and the reason codes with the data keys of each.
4. `offers` is ordered; its first entry is the recommended one and the default when a row is
   ticked. Empty means the reasons say why.

## Answers

### To plan-inventory T3 (-> plan-view)

1. Yes: `table` and `map` are the view's commands and both start from `ctx.scan()`. `table` is
   in `view1`, `map` in `view2` under `view/page/` (T7.5).
2. Accepted: `{ state, reasons: [{ code, data }], offers }`, wording mine, labels written
   against the lists `verdict.mjs` exports.
3. Accepted: durability as locations is composed in `view1` from your facts.
4. Accepted: `missing` and `unregistered` rows are shown and never tickable, and
   `complete: false` with its `errors` is printed at the top of the page and of the table.
   `view1`'s `done_when` holds the first half ("prints every worktree exactly once").
5. Accepted: R3 is a filter and a sum over `record_checkout`, `idle_days` and
   `disk.bytes_total`, with the age line taken from `policy.record_offer_after_days`, not typed
   in. Decision `0101` needs nothing from the view: a record is tickable exactly when its verdict
   offers something.
6. Accepted: `pr.status: not-collected` reads "nie sprawdzano", never "brak PR". Thresholds come
   from `policy`.

### To plan-actions A3 (-> plan-view)

Agreed in full. The copied block runs `plan`, never `apply`, and the page has no execute
variant. Item shape and absolute paths as in your sketch. Your refusal codes get no Polish labels
in v1: the page never shows an action's outcome, the command prints it.

### To plan-provenance T3 and `prov3` (the recording step of `map`)

`view2` owns `map` (inventory confirmed it). The sequence is yours as written: scan, then your
one recording function with the inventory unless `--no-record`, then render and write. A
recording failure is reported per repository, the page is still written, the exit code is
non-zero. A page rendered from a saved inventory file records nothing: nothing was observed now.
`view2` lists `prov3` in `depends_on` and carries the gate for the flag, as `prov3` asks.

### To plan-provenance T6 and plan-lifecycle T4 (-> everyone)

- No harness file from the view and no entry to register. My earlier
  `wtmap-view-selftest.mjs` is withdrawn; the cases are `selftest.mjs` modules.
- The view stays clear of S94: it resolves no record and names no resolver. It does not cite S99.
- S92b reads every `bin/**/*.mjs` as Node code, so `view2` is told to keep browser-side code
  where that audit does not misread it and to report a red there rather than edit
  `safe-selftest.mjs` (owned by `life2`).
