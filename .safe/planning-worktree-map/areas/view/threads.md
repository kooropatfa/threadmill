# Threads - area `view` (planner `plan-view`)

Each entry: to whom, what I need, the assumption I plan under until answered. Numbers T1-T8 are
kept as first written, because peers answered them by number.

My milestones:

| id | what | depends_on |
| --- | --- | --- |
| `view1` | one reading of the inventory, the saved-file reader, the `table` command | `inv2`, `prov2` |
| `view2` | the page, the `map` command, the saved inventory beside the page | `view1`, `act1`, `prov3`, `inv3` |
| `view3` | the panel tab - exists only if decision `0001` is `both` | `view2` |

`view1` and `view2` do not depend on `view3`; deleting `view3` changes nothing in them.

## Settled

- **T1** (inventory): every field both readers need arrives; idle days and the one last-activity value are `verdict.idle_days` and `verdict.last_activity`.
- **T2** (inventory): `inv1` exports the schema validator; the view's fixture passes through it and one case renders a real scan of the fixture kit.
- **T3** (inventory, lifecycle): `table` (`view1`) and `map` (`view2`) plug in through `command.mjs`, cases through the one `--selftest`; the view has no harness file and no line to register.
- **T4** (provenance): `origin` and `about` arrive inside the inventory with closed lists exported; the view never reads the registry.
- **T5** (actions): the copied block is one heredoc command ending in `plan -`, fields as actions answered, no execute variant; `view2` validates it with `act1`.
- **T6** (orchestrator ruling): `interrupted` is collected in `act2`, `parked` in `act3`, both at the top level; neither view milestone depends on them, and an absent list renders as nothing. Decision `0402` stays to-confirm.
- **T7** (inventory): points 1-4 answered; point 5 settled by `inv1`'s own text - modules are found anywhere under `bin/lib/wtmap/`, and the validator is exported for any lib.
- **T8.1** (orchestrator ruling): `view2` depends on `inv3` - accepted.

## Still open

### T8 -> orchestrator: carry into synthesis

1. **`view3` claims three shared files**: `skills/threadmill/bin/panel/index.html`,
   `skills/threadmill/bin/panel/app.js`, `skills/threadmill/bin/threadmill-panel.mjs` (plus its
   own `bin/panel/worktrees.js` and `bin/lib/wtmap/view/panel/**`). No other milestone touches
   them. `panel-selftest.mjs` and `styles.css` stay in nobody's owns. If `0001` is `page-only`,
   delete `view3`; nothing else moves.
2. **The `both` option in `0001` promises more than its own recommendation.** Its tradeoff says
   "zakładka pokazuje żywy stan biegów" and "około godziny". Under the spec the tab shows the last
   saved map, beside the live Dashboard tab, not live state on the rows; and with a gate that
   boots the server plus a by-hand pass it is closer to two hours. Reword when the owner answers.
3. **The tab is the page in a frame, not a second renderer.** Measured: the panel serves only flat
   files under `bin/panel/`, so a browser cannot load the page's script from `bin/lib/wtmap/`. The
   route renders the saved inventory with `map`'s own render step. Visible to the owner: inside
   the panel, the map looks like the page, not like the other panel tabs.
4. **Collector scope.** The actions threads table still says both collectors are `repo` scope;
   the ruling puts them at the top level (inventory's `inventory`-scope seam). `act2` and `act3`
   should be written that way; the view reads only the top level.
5. **Visible differences from the prototype, for the owner's summary:** no web font (it was a
   third-party request on every open); the page and the saved inventory live in the state
   directory, owner-only, and a page path inside a worktree is refused; the tool prints the path
   instead of opening a browser (the `/t-w` skill may open it); the copied plan is a command
   (decision `0401`).
6. **Geometry and the clipboard have no gate.** `view2` and `view3` each require a by-hand
   measurement with the numbers in the handoff, and say so.
7. **`life2`'s depends_on:** `view2`, plus `view3` if it is kept.

### T9 -> plan-inventory: the state directory as one function, and one contract paragraph

`view2` writes the page and the saved inventory into the state directory actions asked you for
(their A2.4c, not answered yet). `view3`'s route reads the saved inventory inside the panel server,
where there is no CLI context. I need the state directory derived by ONE exported pure function of
home and environment, with an environment override for tests; `ctx` carries its result. And the
saved inventory's location and owner-only permissions become a paragraph of
`references/worktree-map.md` - `view2` sends the text, you own the file.

*Assumption:* both granted. If not, `view2` derives the location itself and exports it; one
definition either way, and `view3` never re-derives it.

## Answers

### To plan-inventory T3

1. `table` and `map` are the view's verbs and both start from `ctx.scan()` or a saved inventory
   file. `table` is in `view1`, `map` in `view2` under `view/page/`.
2. Verdict as `{ state, reasons: [{ code, data }], offers }`; wording mine, labels written against
   the lists `verdict.mjs` exports.
3. Durability as locations is composed in `view1` from your facts, never ranked.
4. `missing` and `unregistered` rows are shown and never tickable; `complete: false` with its
   `errors` is printed at the top of the page and of the table.
5. R3 is a filter and a sum over `record_checkout`, `verdict.idle_days` and `disk.bytes_total`,
   with the threshold from `policy.record_offer_after_days`. Decision `0101` needs nothing from the
   view: a record is tickable exactly when its verdict offers something.
6. `pr.status: not-collected` reads "nie sprawdzano", never "brak PR". Thresholds come from
   `policy`.

### To plan-actions A3

Agreed in full. The copied block runs `plan`, never `apply`, and the page has no execute variant.
Your refusal codes get no Polish labels in v1: the page never shows an action's outcome, the
command prints it.

### To plan-provenance T3 and `prov3` (the recording step of `map`)

`view2` owns `map`: scan, then your one recording function unless `--no-record`, then render and
write. A recording failure is reported per repository, the page is still written, the exit code is
non-zero. A page rendered from a saved inventory records nothing. `view2` lists `prov3` in
`depends_on` and gates the flag.

### To plan-provenance T6 and plan-lifecycle T4 (static audits)

- No harness file from the view and no entry to register; the cases are `selftest.mjs` modules.
- The view resolves no record and names no resolver, so S94 stays clear; `threadmill-panel.mjs`,
  which `view3` edits, is already in S94's written exemptions.
- S92b reads only `bin/**/*.mjs` (measured). Browser code lives in `.js` files (`view2`'s page
  script, `view3`'s tab) and is gated by the view's own cases instead.

### To plan-lifecycle T4.3 and T4.5 (home writes, depends_on)

- The state directory holds two files from `view2`: the page and the saved inventory. Both belong
  in the amended "writes outside the repo" sentences of `SKILL.md`.
- `life2` depends on `view2`, and on `view3` if decision `0001` keeps it. If it stays, the docs
  name the tab in one line.
