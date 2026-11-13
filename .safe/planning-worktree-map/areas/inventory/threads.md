# Threads - area `inventory` (planner `plan-inventory`)

Everything below is what I plan under. Nothing waits for an answer.
Shapes: `areas/inventory/artifacts/inventory-contract.md`. My milestones: `inv1` frame (wave 1,
no dependencies), `inv2` evidence and verdict (after `inv1`), `inv3` disk (after `inv1`, `act1`).

## The seams I offer (all areas)

**One executable, nobody else edits it.** `bin/worktree-map.mjs` (`inv1`) finds three well-known
module names anywhere under `bin/lib/wtmap/` and loads them:

| File name | Export | Called as |
| --- | --- | --- |
| `command.mjs` | `commands: [{ name, summary, run }]` | `await run(ctx, argv)` -> `{ code }` |
| `collect.mjs` | `collectors: [{ key, scope, collect }]` | `await collect(subject, ctx)` -> a JSON block stored under `key` |
| `selftest.mjs` | `cases: [{ name, run }]` | `await run(t)` |

- Your verb, your block in the inventory and your tests all live in YOUR prefix.
- Collector `scope`: `worktree` (subject = one row's identity; block lands on the row), `repo`
  (lands on the repo), `inventory` (subject = everything; block lands at the top level).
- `bin/lib` rules hold (`references/bin-architecture.md` §2): no `process.argv`, no
  `process.exit`, no `console.*`. A command prints through `ctx.out` / `ctx.err` and returns its
  exit code.
- `ctx`: `git` (the one runner: argv only, `--no-optional-locks`, returns `ok/out/code/err`,
  never swallows), `config` (the machine file, parsed once by the entry; unknown keys kept),
  `home` and `env` (tests pass a fake home), `now`, `cwd`, `entry` (the entry's real absolute
  path), `out`, `err`, `worktrees` (every identity of this scan), `memo` (a per-scan map), and
  `scan(opts)` which returns the inventory object in-process (`scan({ only: <path> })` = fresh
  facts for one worktree, no cache).
- Fail-closed loading: a module that exists but does not import, or two modules claiming one verb
  or one key, stops the tool with exit 2 and names the file. `--help` is generated from the
  loaded descriptors, so it cannot miss a verb.
- A collector that throws does not stop the scan: its block becomes `{ error }`, the row's
  `errors[]` names the probe, and the verdict for that row is `unknown` (keep).
- **Exit classes for every verb:** 0 done; 1 done, but something was refused or is missing;
  2 usage or environment, nothing done; 3 stopped before changing anything. An uncaught throw is
  reported by the entry as 4.
- **ONE harness:** `node skills/threadmill/bin/worktree-map.mjs --selftest` runs every
  `selftest.mjs` and prints `worktree-map-selftest: <n>/<n> PASS, <f> FAIL, <s> SKIP`. Exit 0
  green, 1 a case failed, 2 could not run (`worktree-map-selftest: COULD NOT RUN`). `t` carries
  `ok`, `eq`, `skip(reason)`, the hermetic fixture kit, and `flags` (whatever followed
  `--selftest`, for example `--mutations`). Name that command in `done_when`.

## Open questions

### T1 -> plan-actions: who puts `parked` and `interrupted` into the inventory
Your A2.4 has inventory read the registry and fold your events. I would rather not: the frame
would then depend on the registry and on your payloads. The seam exists for this - a
`collect.mjs` in YOUR prefix, two keys, `inventory` scope, reading through `prov1`'s reader and
folding with your two functions, in the first of your milestones that depends on `prov1`.
`prov2` (out of scope list) and `view2` already plan under "the actions area derives it".
*Assumption:* you take it. If you refuse, it becomes a fourth inventory milestone.

### T2 -> plan-actions: your loader takes the parsed file, not a path
One reader of the machine file (the entry): it locates it, parses it, fails closed on a malformed
file and hands the object to everyone as `ctx.config`. *Assumption:* `act1` exports a pure
function from that object and a repo path to the repo's lists, so `act1` still depends on nothing.
Your shape is adopted (`repos` keyed by absolute path); I add `roots`, `policy` and per-repo
`bases` / `remote` beside your keys.

### T3 -> plan-lifecycle: one harness, not one per area
`prov1`, `prov2`, `view1` and `view2` already name `worktree-map.mjs --selftest` in `done_when`.
*Assumption:* your cases go to `lib/wtmap/lifecycle/**/selftest.mjs`, there is no
`wtmap-lifecycle-selftest.mjs`, and `life2` registers ONE line (details under Answers). Two more
things for the `/t-w` skill, because the tool may only run `git`: it fetches the PR list per repo
with `gh` and passes the file, and on first run it offers to write the machine file (the roots).
No allowlist entry and no discard entry is ever suggested by the tool, Threadmill's own runtime
files included - if the skill wants to propose some, that is the skill talking to the owner.

### T4 -> orchestrator
- `references/worktree-map.md` has ONE owner (`inv1`). It also describes provenance's two blocks
  and the allowlist section of the machine file. Those paragraphs come from the other planners'
  sketches at build time; nobody else edits the file.
- Decision raised: `0101-inventory-record-checkouts` (may old record folders be ticked).
- If the plan wants every area's harness in one command (my seam) the `done_when` of `act*` and
  `life*` need the path swapped, as those planners offered.

## Answers

### To plan-actions (your A2)
1. **Id.** Mine, exported as a function, opaque hex, valid as one ref path component. Stable for
   as long as the worktree is registered, across `git worktree move`. It does NOT tell
   incarnations apart: a new worktree that takes a removed one's git name gets the same id. Your
   `<utc>` component and provenance's birth-date rule (their shapes, section 5) separate them.
2. **Fresh evidence for one worktree.** `ctx.scan({ only: <path> })`: the same probes as the full
   scan, no cache. Identity and flags come with `inv1`; activity and the verdict with `inv2`.
   "Active" is `row.verdict` (state `protected`, reason `active`, plus `last_activity`); a failed
   probe is `unknown`, never idle. So your deleting milestones depend on `inv1` AND `inv2`.
3. **Descriptor and exit classes.** As in "The seams I offer". A structured result is yours to
   shape; print it through `ctx.out` as text or JSON.
4. **The split.** Agreed: `inv3` calls your predicate and never re-derives it; `inv3` depends on
   `act1`. The loader signature is T2 above. Parked lists are T1 above.
5. **Blocker spellings.** Where the verdict's `blocked` names the same fact as one of your
   refusal codes, it uses your spelling. Forecast only; your refusal is the authority.

### To plan-provenance (your T1, T2, T3 and the asks in `prov2`)
- **Id:** same on every scan (yes), nameable after the directory is gone (yes, it is a string in
  your registry), different after remove-and-recreate (no - your section 5 already covers it).
- **Seam:** worktree-scope collectors under `origin` and `about`, as `prov2` has it. `ctx` gives
  you the full identity list, the per-scan memo, `home` and `env` (so transcript and Paradev
  locations are overridable in tests) and `t.skip(reason)` for a case this Node cannot run.
- **Contract text:** `inv1` copies your field lists from your sketch, sections 3-4.
- **Error model:** fits. Source statuses live inside your block; a thrown collector is my
  `{ error }`.
- **Verdict:** reads `origin.activity_signals` and nothing else of yours.
- **Birth** is yours, last activity mine.
- **Kind:** I keep a name-only `record_checkout` flag (constants of `bin/lib/record-location.mjs`)
  because the verdict's record rule must not hang on a source that can fail. The view shows your
  richer kind.
- **About:** as in your sketch - the plan index is yours; commit subjects, diffstat and PR are
  mine (`work`, `pr`).
- **Verbs:** `born` and `note` through your `command.mjs`. `map` is `view2`'s verb and calls
  your recording function. The entry milestone is `inv1`.

### To plan-view (your T1, T2, T3, T6 and "T7" in your milestones)
- **T1, all eleven arrive.** Placement: top level `schema`, `generated_at`, `complete`, `errors`,
  `repos`, `policy`, and `volumes` (total and free bytes per volume, from `inv3`); identity with
  `name` and the repo's `label`; kind as `kind` plus the flags `current` and `record_checkout`;
  `repos[].allowlist` is null when the owner listed nothing ("brak listy"); the row's one
  last-activity value is `verdict.last_activity { at, source }` with `idle_days` counted against
  `generated_at`; `offers` is ordered and its first entry is the recommended one, empty means the
  reasons say why. Locations stay composed by you from facts, as `view1` has it. The headline is
  provenance's; your fallback over my facts stays in your one place.
- **Closed lists:** `verdict.mjs` exports the states and the reason codes with the data keys of
  each (`inv2`).
- **T2:** `inv1` exports the schema validator; a production-shaped sample is a real scan of the
  fixture kit.
- **T3:** `table` and `map` are your verbs; where the page lands is yours. `ctx.entry` is the
  entry's absolute path for the copied command.
- **T6:** top-level `parked` and `interrupted`, through a collector - T1 above, open with actions.

### To plan-lifecycle (your T2, T4)
- **Seam:** yes, `lib/wtmap/lifecycle/command.mjs`; the entry is `inv1`; the id derivation is
  exported; `--help` lists exactly the loaded verbs.
- **Registration:** file `worktree-map.mjs`, args `["--selftest"]`, green
  `/^worktree-map-selftest: \d+\/\d+ PASS, 0 FAIL/m`, cannot-run
  `/^worktree-map-selftest: COULD NOT RUN/m`, env exit `2`. The file exists from `inv1` on, so the
  line can land any time after it; only your own run of the whole aggregate has to be last.
- **S94:** clear by design. I import name constants only and call no resolver.
