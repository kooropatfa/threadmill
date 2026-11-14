# Synthesis (P6) - worktree map

15 final milestones in `milestones/`, ids kept from the drafts (no merges: every draft holds one
coherent risk, and act4 stays separate because it acts on unplanned states). Milestone contract
and sanity gate: `skills/threadmill/SKILL.md` -> `# For planners`. Applied: orchestrator rulings
1-6 (index STATUS), confer C1-C5, and the orchestrator update of 2026-11-14 (items u1-u8 below).
Area drafts and decision files are untouched.

## Sanity gate - PASS

Run with `synth-tools/gate.mjs` (session scratchpad), which lifts `parseDoc`/`flowList` verbatim
from `bin/bootstrap-agents.mjs` (importing the bin would write agent files; it has no dry run).

| Check | Result |
|---|---|
| Real parser reads every file (flat frontmatter, lists readable) | 15/15 |
| 1 unique `id`/`slug`, file = `<id>-<slug>.md` | pass |
| 2 `owns` disjoint across the whole set | pass (probe-based glob overlap) |
| 3 `depends_on` acyclic, no dangling id | pass |
| 4 a wave-1 milestone | `inv1` |
| 5 `done_when` one sentence naming a gate that reads its files | pass (`worktree-map.mjs --selftest`; life2: generator + `safe-selftest` + `selftest`) |
| 6 `out_of_scope` >= 3 | min 6 |
| 7 every dependency named in `expected_coordination` | pass |
| scope <= 80 words | max 79 (inv2) |
| 8 citations | n/a - plan is unanchored (`source_of_truth: ""`) |

The gate itself was mutated (an overlapping glob, a cycle, a missing mention): each went red.

## Waves and stages

| Wave | Milestones | Stage |
|---|---|---|
| 1 | inv1 | 1 |
| 2 | inv2, act1, prov1 | 1 |
| 3 | inv3, prov2 / **act2** | 1 / **2** |
| 4 | prov3, view1 | 1 |
| 5 | view2 / **act3** | 1 / **2** |
| 6 | view3 / **act4, life1** | 1 / **2** |
| 7 | **life2** | **2** |

- **Stage 1, the read-only map** (10): inv1, inv2, inv3, act1, prov1, prov2, prov3, view1, view2,
  view3. Nothing here can change a worktree. The only writes: `map` writes the page and the saved
  inventory into the state directory; `map`, `born` (dispatch) and the recording function append
  observation lines to the registry in the repo's common `.git` (confer: "map records
  observations"). `act1` is the deletion predicate as a pure, read-only rule; inv3 and view2 need it.
- **Stage 2, actions and end of run** (5): act2, act3, act4, life1, life2.
- **Recommended schedule:** build by topological wave (7 waves); act2 and act3 may be built during
  stage 1 on their own branches, but nothing from stage 2 merges before the owner has used the
  stage-1 map. Strict alternative: start stage 2 only after stage 1 = 10 sequential waves.

## Graph and owns map

| id | depends_on | owns |
|---|---|---|
| inv1 | - | `bin/worktree-map.mjs`, `bin/lib/wtmap/inventory/core/**`, `references/worktree-map.md` |
| inv2 | inv1 | `bin/lib/wtmap/inventory/git/**`, `bin/lib/wtmap/inventory/record/**`, `bin/lib/wtmap/verdict.mjs` |
| inv3 | inv1, act1 | `bin/lib/wtmap/inventory/disk/**` |
| act1 | inv1 | `bin/lib/wtmap/actions/rules/**` |
| act2 | act1, inv2, prov1 | `bin/lib/wtmap/actions/run/**`, `bin/lib/wtmap/actions/slim/**` |
| act3 | act2, prov2, prov3 | `bin/lib/wtmap/actions/park/**` |
| act4 | act3 | `bin/lib/wtmap/actions/recover/**` |
| prov1 | inv1 | `bin/lib/wtmap/registry.mjs`, `bin/lib/wtmap/provenance/registry/**` |
| prov2 | prov1, inv1 | `bin/lib/wtmap/provenance/read/**` |
| prov3 | prov1, prov2, inv1 | `bin/lib/wtmap/provenance/write/**`, `references/launch-modes.md` |
| view1 | inv2, prov2 | `bin/lib/wtmap/view/*.mjs`, `bin/lib/wtmap/view/fixtures/**` |
| view2 | view1, act1, prov3, inv3 | `bin/lib/wtmap/view/page/**` |
| view3 | view2 | `bin/lib/wtmap/view/panel/**`, `bin/panel/worktrees.js`, `bin/panel/index.html`, `bin/panel/app.js`, `bin/threadmill-panel.mjs` |
| life1 | inv1, act3, prov3 | `bin/lib/wtmap/lifecycle/**`, `references/safe-protocol.md` |
| life2 | life1, act4, view3 | `skills/threadmill-worktrees/**`, `skills/t-w/**`, `skills/_aliases/generate-aliases.mjs`, `skills/threadmill/SKILL.md`, `bin/selftest.mjs`, `bin/safe-selftest.mjs`, `README.md`, `docs/feature-catalog.md`, `docs/farm-contract.md` |

Paths under `skills/threadmill/` unless they start with `skills/`, `README` or `docs/`. Shared files,
one owner each: `references/worktree-map.md` inv1; `SKILL.md`, `selftest.mjs`, `safe-selftest.mjs`
life2; panel files view3; `launch-modes.md` prov3; `safe-protocol.md` life1. In nobody's owns:
`panel-selftest.mjs`, `styles.css`, `references/handoffs.md`, `bin/lib/record-location.mjs`.

## Changes versus the drafts

| Milestone | Change | Why |
|---|---|---|
| inv1 | Exports the state directory as one pure function of home and environment; done_when proves it | ruling 6 |
| inv1 | Writes the whole contract doc from the sketches (incl. inv2's `record` block, policy keys `live_within_minutes`, `archive_max_bytes`), states plainly that pins and the registry die with a re-clone while archive copies survive; later deviations = orchestrator doc-sync at a wave boundary | one owner (T4), u2 |
| inv1 | `parked`/`interrupted` placed at repo scope; `note` dropped from the verb list | ruling 1, u3 |
| inv2 | New `record` block (+ owns `inventory/record/**`): a record checkout is offered only when idle past the threshold AND no run uses it (no `run.json`, no unfinished agent, no held lock, no writer, no uncommitted record path) | u7, C5 |
| inv2 | `isActive` takes the window as a parameter; done_when proves 15 minutes; `record_offer_after_days` accepts null = never | ruling 3, 0101 patch-ready |
| act1 | `run_end` = `{head, record, agent}` or `{head, record, record_checkout: true}`; new code `run-end-unverified` | u5 |
| act2 | Verifies the marker against the agent file committed in the record (an uncommitted edit counts for nothing); live window as `isActive` parameter; marker = "end of the work in that worktree" incl. mid-run; 7th mutation | u5, rulings 3-4 |
| act2, act3 | `interrupted`, `parked` are `repo`-scope collectors (`repos[].…`); an unreadable registry fails that repo only | ruling 1 (supersedes the threads' "top level") |
| act3 | Generic archive default in code, `/t-w` offers the owner's folder; park output and done_when state the re-clone limit | u2 |
| prov1 | Registry directory and file owner-only; done_when proves it | u6 |
| prov2 | `about.note` stays in the shape, always null; no `noted` ranking; finished member's heartbeat judged by the window, no special case | u3, ruling 3 |
| prov3 | `note` verb removed; T7 (record checkout `born`) and T8 (record before `prepared`) marked granted | u3, threads |
| view1 | Flattens repo-level lists; names an unreadable repo; uses inv1's saved-file reader (draft had a second one); no "yours" marker; interrupted count always | ruling 1, ruling 6, u3, u4 |
| view2 | Interrupted banner always built, 0402 now only parked section vs count; exports the render step only (location is inv1's) | u4, ruling 6 |
| view3 | Calls inv1's state-dir function and reader; 0001 confirmed | ruling 6 |
| life1 | owns `lifecycle/*.mjs` -> `lifecycle/**` (fixtures may sit in subfolders; nobody else there); sends the verified marker fields; T5 closed: fixture heartbeats older than the window, a member that beat a minute ago is refused and listed; record conditions 2-5 read from inv2's `record` block (one definition) | u5, ruling 3, u7 |
| life2 | depends_on `[life1, act4, view3]` (inv3, view2 transitive); planning-skill files and `skills/t-pp/**` cut to backlog; first run offers `archive_dir`; re-clone sentence; harness line verbatim | u8, u2, ruling 5 |
| inv3, act4 | unchanged | - |

## Threads closed

| Thread | Closed by |
|---|---|
| inventory: placement of `parked`/`interrupted` | ruling 1 (repo scope, view flattens) |
| inventory: harness regex; provenance T9 | ruling 5 (inventory's spelling, verbatim in life2) |
| actions 1 (fractional window); lifecycle T5 | ruling 3 - note: T5's ask "a finished member's heartbeat is no signal" was NOT adopted; the heartbeat counts within 15 minutes |
| actions 2a-c | life2 carve-out lists dry runs and archive; first run offers `archive_dir`; ruling 3 |
| actions 3 | accepted as drafted: reflog-only commit pin and refusal of per-worktree state (both safe-side, in act3); act3 after prov3; cut list |
| lifecycle T6 | ruling 4 + u5 |
| provenance T7, T8 | granted by life1, accepted by act3 |
| view T8.1-T8.7, T9 | view3 sole owner of panel files; 0001 confirmed with the "last saved map" correction; T8.4 overridden by ruling 1; ruling 6 |

## Decisions - built under, and the patch for each other answer

| Decision | Built under | Other answer -> patch |
|---|---|---|
| 0303+0502 merged: when a finished member's folder goes | right after its PR lands, mid-run included | **only at run end:** life1 drops `--member`, its 2 cases and mutation 6's second case; life2 drops the Phase 6 member sentence. **Never at once (map, after 3 quiet days):** act2 drops the waiver and its verification, 2 cases and 2 mutations; life1 sends no marker - every member and the record checkout are refused `active` and listed (exit 1), `--member` goes; life2's ask says "park later from /t-w". R1 is then only half met. inv2's window parameter stays, unused. |
| 0201 prompt excerpt | `excerpt` (200 chars) | **session id and date only:** prov3 strips prompt-derived text (`about.ask.text`, Paradev workspace name) before the append, plus one case. Note for the owner: the saved inventory (state dir, owner-only) still shows a live excerpt while the transcript exists. |
| 0101 old record folders | `offer-old` (30 days + no run uses it) | **never tickable:** default `record_offer_after_days: null` (one constant in inv2). Nothing else. |
| 0402 parked on the page | `section` | **count:** view2 renders a parked count line instead of the section; the interrupted banner and act3's collector stay. |
| 0401, 0302 | withdrawn as engineering: `command`; `home-archive` | - |
| 0202 owner's note | backlog | `note: null` kept in the shape; no migration later |
| 0301 | not raised: machine file (act1) | - |
| 0001 | confirmed `both` | - |

## Open for the owner / orchestrator

1. **Owner:** the four questions above (0303+0502, 0201, 0101, 0402). The merged one relaxes "never
   touch an active worktree" for the end-of-run command (15-minute live window) - he should hear it.
2. **Stage 1 alone has no `/t-w`**, no aggregate registration and a stale SKILL.md home-write
   sentence: all live in life2 (stage 2), and a stage-1 life2 would collide on the same files.
   Recommendation: one PR at the end, with an owner checkpoint after wave 6's stage-1 milestones
   (he runs `worktree-map.mjs map` from the run's worktree, or opens the panel tab). If stage 1 must
   merge on its own, life2 has to be split (+~0.5 h, `SKILL.md` edits all move to stage 2).
3. **Contract-doc sync:** after inv1 is done, deviations to `references/worktree-map.md` come by
   thread; the orchestrator applies them in one commit at a wave boundary.
4. **Open PRs:** #63 rewrites `SKILL.md`, `safe-protocol.md`, `selftest.mjs`, `safe-selftest.mjs`,
   `generate-aliases.mjs` - merge order decides where life1/life2 find their sentences. #53 is the
   owner's to close once 0303+0502 is answered. #60 is no longer touched.
5. **Backlog notes to file:** planning-skill P7 / `planning-safe.md` / `t-pp` (u8); `note` verb
   (0202); uninstall teardown list misses all aliases, `t-w` would be the twelfth.
6. **For the owner's summary (view T8.5):** no web font; page and saved inventory live in the state
   directory, owner-only; a page path inside a worktree is refused; the tool prints the path, it
   opens no browser; after the merge `./install.sh --claude` is needed before `/t-w` exists.
7. Then the finisher (`/simplify`, `/code-review`) and the hand-off (index, Resume here 4e-f).

## Estimate - it grew

Agent hours per milestone, building through its gate, mutation campaign and handoff:

| inv1 | inv2 | inv3 | act1 | act2 | act3 | act4 | prov1 | prov2 | prov3 | view1 | view2 | view3 | life1 | life2 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1.75 | 1.5 | 0.75 | 1.0 | 1.75 | 2.25 | 1.0 | 0.75 | 1.5 | 0.5 | 1.0 | 1.75 | 2.0 | 1.5 | 0.75 |

| | Hours |
|---|---|
| Stage 1 (10 milestones) | 12.5 |
| Stage 2 (5 milestones) | 7.25 |
| Milestones total | **about 20** (range 17-23) |
| Orchestration, finisher, merges | 2-3 |
| **Total agent time** | **about 22-23** (range 19-26) |
| Wall clock, critical path, waves fully parallel | about 9.5 h -> two calendar days still holds |
| Wall clock, strict stage gating | about 15 h -> three days |
| Owner's own time | 45-60 min (four questions, the stage-1 checkpoint, closing #53) |

Plainly: the owner was told 9-11 agent hours. It is about double. view3 (+2 h) and act4 (+1 h) did
not exist then; the record in-use check and the marker verification add about 0.75 h; the rest is
an honest count of seven mutation campaigns (34 mutations) and two by-hand browser measurements,
which the first figure did not price.
