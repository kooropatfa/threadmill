---
confer_id: 2026-09-09-0035-open-pr-repair-approach
source_of_truth: ".safe/planning/artifacts/2026-09-09-open-pr-audit.md"
---
# Planning — the eight open PRs: land them, then close what they only reported

## STATUS
- Last updated: 2026-09-09 by planner (P6 COMPLETE — 16 final milestones; BOTH finisher halves
  applied. P7 bootstrap next, on the run branch per decision 1503.)
- Anchor: `.safe/planning/artifacts/2026-09-09-open-pr-audit.md`. **§8 overrides §1-§7** — it carries
  6 corrections the planners made to this orchestrator's own audit, 5 expansions, the toolchain
  friction this run hit, and the two glob rulings.
- Confer: `2026-09-09-0035-open-pr-repair-approach` — **consensus**, 5 turns, codex `gpt-5.5` at
  `xhigh`. Record: `.safe/confer/2026-09-09-0035-open-pr-repair-approach.md`. Plan is
  **review-ready**.
- Decisions: **24 raised, 24 confirmed** — 21 by recommendation in the user's batch review, plus 1501
  (#36 closed as superseded) and 1502 (push the branch, open a plan PR) answered directly, and 1503
  (the planning branch IS the run base) ruled by the orchestrator to close two finisher blockers. The two
  confirmed defers became backlog tickets.
- Milestones: **16 final** in `.safe/planning/milestones/` — the ONLY canonical set. The area drafts
  under `areas/*/milestones/` were deleted at P6 (they had drifted from the rulings); briefs and
  artifacts remain.
- Predecessor: the *comprehensive repair* plan (25 milestones, PR #35) is COMPLETE and archived at
  `.safe/planning/archive/v8-comprehensive-repair/`. This is a fresh run, not its resume.

## Distilled intent
Eight PRs are open, filed by other agents from live runs in other repos. Two things are true at once
and the plan serves both:

1. **Four of them fix real, reproduced defects and one feature is dead on arrival.** They are
   mutually compatible: the seven-way integration is green (94/94 + 43/43), and the eighth is one
   trivial union edit from clean. But landing them is *not* a merge queue — see Wave 0.
2. **Two of them are reports that fix nothing, and every PR leaves something owed.** Audit §7 lists
   nine owed items; the confer added three and the planners another five (§8.2). The valuable half of
   this run is closing those, not merging the eight.

## Locked constraints

**Naming, once, because two things were both being called "wave 0":** the orchestrator's pre-flight is
**Wave 0**, and the sixteen milestones run in **Waves 1-4**. Milestone bodies that say "wave 0 has
landed #43" mean the pre-flight and are correct as written.

- **Wave 0 (orchestrator pre-flight) is ordered:** `.safe` hygiene first, then **#43 alone**, then
  rehearse the #38+#40 union, then **close #36** (decision 1501, with a comment naming rl1/rl3/rl4/rl5)
  and **land #42 with its `tracked_by:` stamp** (decision 1602 §4). `.safe` hygiene
  includes setting `run.json.base_branch` to the run branch — it currently names the dead
  `repair/comprehensive` and already refused a write during planning. #43 is the unblock — until it
  lands, `confer.mjs` cannot start without `SAFE_BEATS_DIR` exported (§3.1), and a write path already
  trusted an inconsistent record. Wave 0 **does** touch a repo surface — `docs/bugs/**` via #42 — which
  no milestone owns; an earlier wording denying this was wrong.
- **#37 never lands before #43** (§3.4, §4.1), lands onto the **run branch** (decision 1503 — an
  "integration branch that is never collected" is unexpressible: a milestone that is never collected
  never flips to `done`, and four milestones gate on `ca1`), and reaches `main` **only via the run
  PR**, after `ca3` has written the label `ca4`'s verdict earned. Quota blocks it →
  the docs get downgraded to unproven before any promotion, and the qualifier has a named owner
  scheduled *after* ca4 (never wc1, which finishes in Wave 1).
- **#38 + #40 land together**, their `SKILL.md` collision resolved as the union of both edits in one
  commit (§4.2). Neither rebases onto the other's conflict.
- **The resolver fix is intent-aware, never blanket.** Write/start paths must not silently write to a
  legacy dir; migrate mode may read legacy; read-only diagnostics may read legacy **loudly**. Audit
  §7.3's blanket gate is **superseded** — five bins depend on read-both behaviour today.
- **Executable bins do not import other executable bins; they may import side-effect-free `bin/lib`
  helpers** — the rule that settles §4.6. **It does not get to overturn in silence what a prior confer
  locked.** In-repo decision **1001 ("shared-bin", LOCKED by confer `a600899`)** makes
  `safe-ownership.mjs` "the single source" for a correctness-critical classifier, and two bins already
  import from it (`bootstrap-agents.mjs:33`, `safe-write.mjs:178`). wc3 must state how the two rules
  coexist rather than assume the newer one wins (§8.2-9).
- **A static undefined-symbol audit is necessary and not sufficient.** #43's S92b catches a missing
  binding, never semantic drift ("bootstrap returns `.ledger` while safe-write dies"), so the resolver
  needs a behavioural gate of its own.
- **`tracked_by:` before `fixed_by:`.** A report may carry `tracked_by:` naming the milestone that will
  fix it; only the milestone that actually merges the fix writes `fixed_by:`. Metadata must never claim
  a closure that has not happened — §4.5's failure mode moved from tests to metadata.
- **Every behaviour change is gated by a shipped harness, and tests live with the behaviour they
  gate.** This repo ships **four** harnesses — `safe-selftest.mjs` (91), `panel-selftest.mjs` (41),
  `panel-config --selftest` (22) and `scr-audit --selftest` (34), ~188 assertions, and the last two are
  invoked by nothing (§8.2-10). The "no test suite" claim in #38/#39/#40 is false (§4.4) and no
  milestone may repeat it.
- **Assert `0 FAIL`; never assert a hardcoded scenario count.** Counts in this repo have been wrong
  twice already (§8.1-3, and decision 1904), and three milestones plus Wave 0 all add scenarios.
- **A harness that exports the mask proves nothing about the unset path** (§4.5). A gate for an
  env-masked defect builds its own spawn with the variable `env -u`'d out.
- **`panel-selftest.mjs` cannot bind a port under the default Bash sandbox** (§8.3). That is a
  sandbox result, not a red suite — an executor who does not know this will "fix" a healthy harness.
  **It does NOT print `listen EPERM`**: that stderr is gated on `--verbose` (`panel-selftest.mjs:307`,
  `:76`). Default output is two lines, and the only discriminating string is
  `could not start the panel server on any ephemeral port` — key any exit-2 detector on that.
- **Alias mirrors are generated.** Regenerate with `skills/_aliases/generate-aliases.mjs`; never
  hand-edit a mirror, and prove it with a clean `git status` rather than by reading the diff.
- **`skills/threadmill/bin/safe-selftest.mjs` is deliberately in two milestones' `owns`** (rl5 and
  ca2), under confirmed decision **1802**: per-area scenario blocks with suffixed ids, appended in
  disjoint regions, so no ordering edge is required and no area is serialised behind another. This is a
  documented waiver of the disjointness rule, not an oversight.
- **`skills/threadmill/SKILL.md` is the second deliberate waiver** (wc1 and ca3). wc1 lands the
  #38+#40 union in Wave 1; ca3 writes the unproven qualifier there in Wave 3, on the BLOCKED branch
  only, after wc1 has been collected. No other milestone claims the file and the two writers are two
  waves apart, so there is never a concurrent writer. These two are the ONLY duplicated globs in the
  set.
- **Eight orderings are load-bearing but expressed only as wave arithmetic, not as edges.** ca1's #37
  merge writes files owned by wc1 (`SKILL.md`), wc2 (`field-yml-schema.md`), wc4 (`field.yml`,
  `README.md`), rl5 and pn1 (`panel-selftest.mjs`) and ca3 (five confer docs); ca3 writes back into
  wc1's `SKILL.md` on the BLOCKED branch; and rl6 depends on content in wc3's
  `bin-architecture.md`. **The reason is not wave order for the first of them** — wc1 is the SAME wave
  as ca1, and what actually saves `SKILL.md` is hunk disjointness (#37 at 200-206 and 251-254; #38 at
  75/163/237; #40 at 237), verified by rebuilding the merge. **Do not reorder a wave, or move a hunk,
  without re-checking all eight.**
- Baseline is `797a3ae`; all eight branches are 0 behind it, so no freshness rebase is needed (§4.7).
- `promote: ask-each-time` (field.yml) — nothing merges to `main` without an explicit go-ahead. Every
  write in this planning run used `SAFE_PUSH=0`; decision 1502 records the authorised exit.

## Explicit non-goals
- **Not** renaming the `safe/<slug>-planning` branch convention. #41 declined to smuggle it into a bug
  fix and that was right; it is its own decision if anyone raises it.
- **Not** migrating `hooper-api` or any other consuming repo. #42 reports a stale `.ledger/` on that
  repo's `master`; cleaning it belongs to its owners.
- **Not** reworking #43 before it lands. Its copied helper is priced instead: rl6 is accountable for
  every existing variant, and `confer.mjs`'s port is recorded against ca1 as a follow-on.
- **Not** re-litigating what the audit settled by reproduction. A PR body's *reasoning* may be wrong
  (§4.4 catches three) while the defect it reports is real; the plan inherits that split.

## The four areas

| area | charter |
|---|---|
| `record-location` | One declared, verified answer to "where is this repo's record, and which branch holds it": the `bin/lib` resolver + `safe-resolve.mjs --intent`, the `field.yml` declaration with a gated override ladder, the 11 prose sites, and #41. |
| `panel` | #39 plus the beats-attachment companion without which #39 turns an invisible run into a visibly dead one, row legibility, and the regression #39 never wrote. |
| `confer-adapter` | #37 onto an integration branch, a live-model round as the promotion gate, and the label the outcome earns — never a `verified` claim the evidence does not support. |
| `workflow-contract` | The #38+#40 union, the knobs in every schema surface, the written copy-vs-import rule, and an aggregate test command so a cold agent finds all four harnesses. |

## Waves

The orchestrator's pre-flight is **Wave 0**; the milestone DAG's own computed waves are 0-3 and are
presented here as Waves 1-4, so a dispatcher reading "wave 0" never confuses the two.

| wave | DAG | milestones |
|---|---|---|
| **0** | — | orchestrator pre-flight: `.safe` hygiene · land #43 alone · rehearse the #38+#40 union · close #36 · land #42 with `tracked_by:` |
| **1** | 0 | `ca1` `rl1` `wc1` `wc3` |
| **2** | 1 | `ca4` `pn1` `rl2` `rl3` `rl4` `rl6` |
| **3** | 2 | `ca2` `ca3` `pn2` `rl5` `wc2` |
| **4** | 3 | `wc4` |

## Finisher record — `/simplify` pass (2026-09-09, 3 reviewers: reuse · DAG · altitude)

Three findings were load-bearing and none came from the plan's authors:

- **The real parser dropped every dependency in the confer area.** `depends_on: [ca1, ca4, rl5]` is
  not valid JSON, so `bootstrap-agents.mjs:206-208` fell through to a string and `:249` wrote `[]`.
  Measured `ca2/ca3/ca4 → depends_on=[]`: `ca4` would have run a live-model round before `ca1` merged
  the adapter. **This orchestrator's own lint missed it** — it checked `scope`/`owns`/`done_when`, and
  an empty `depends_on` looks legal. All lists are now block form, which is the only shape the parser
  accepts for bare identifiers.
- **`pn1`'s `done_when` was unsatisfiable in its own wave** — it asserts a confer host behaviour that
  exists only after #37 (baseline `panel/confer.js:223` hardcodes `claude|main|anthropic`), while
  `pn1` and `ca1` both sat at wave 0 with no edge. `pn1 depends_on: [ca1]`.
- **The confer's new bin-import rule silently overturned a locked one.** Decision **1001**
  ("shared-bin", LOCKED by confer `a600899`) makes `safe-ownership.mjs` the single source, and two
  bins already import from it. wc3 now has to reconcile the two in writing.

Also applied: `rl4 → wc1` (confirmed decision 1901) and `wc2 → rl4` (wc2 had no fallback for rl4's
snippet); dropped the `ca2 → rl5` and `rl5 → rl4` tidiness edges — 1802's union-append needs no
ordering, and the second put prose on the critical path; `rl6` took `safe-ownership.mjs` +
`scr-audit.mjs` (rl5 asserted both while owning neither, and `resolveSafeDir` `die()`s internally so
it cannot move into `bin/lib` unchanged); `wc4` took `README.md` + `docs/feature-catalog.md`, whose
"46/46 PASS" and "90/90" both lie against a 91 baseline and which are the files a cold agent actually
reads; `wc1`'s merge proof swapped from `merge-tree` (exits 0 already, so it could never fail) to
`merge-base --is-ancestor`; `pn2` lost a "record it in the commit message" escape hatch; `rl5` lost a
hardcoded seven-id budget; four `cites` quoting §8-corrected wording were annotated rather than
rewritten, so provenance survives; and the BLOCKED branch got named owners after `ca4`
(`field-yml-schema.md:98` → wc2, `SKILL.md` → ca3) instead of two orphaned `verified` claims.

Not applied, recorded: `ca1 → rl1` would move `ca1` out of the first wave and with it the locked
#43 → #37 order that four milestones queue behind. `ca1` owns the `confer.mjs` lib port as a
follow-on on its own integration branch instead.

## Finisher record — `/code-review` pass (2026-09-09, 3 finders: executability · claims-vs-code · collection safety)

**Collection is safe.** The finder rebuilt the run in a throwaway clone: `ca1`'s #37 merge and `wc1`'s
#38+#40 union merge clean, the collected tree is **94/94**, and both #37 lines plus both union
sentences survive. No path silently loses work. Alias mirrors cannot revert a peer — the generator is
a pure function of its own tree — and all 11 prose-resolver sites have an owner.

**Two blockers, both this orchestrator's, closed by decision 1503:**
- The 16 milestones, four briefs, five artifacts and six threads exist only on this branch. `main`
  still carries the **v8** set (`ra0`…`rg4`), so a Peasant dispatched against `main` would find none of
  them and `bootstrap-agents.mjs` would seed the old 25.
- "#37 lands on an integration branch, never `main`" is unexpressible: `launch-modes.md:76-77`
  collects by merging into base and `:128` stamps `done` at collection, so `ca1` either promotes #37
  early or never goes `done` — and `ca2`, `ca3`, `ca4`, `pn1` all gate on it.

**Four factual claims were wrong, two of them mine:**
- `wc4` would have built an exit-2 detector keyed on `listen EPERM`, which `panel-selftest.mjs` never
  prints by default (gated on `--verbose`).
- §5 credited #43 with three new scenarios; it adds two (`S92a`, `S92b`) — the third is #37's `S47b`.
- §3.1's pasted baseline transcript showed `confer.mjs:91`; baseline prints `:88` (91 is #37's line),
  contradicting the section's own prose.
- §8.2-8's "~17 route sites, two writes" is 14 call sites, three writes and one delete.

**Gates that could not fire, or fired on the wrong peasant:** `wc1`'s collection-time clause asserted
content that exists only on `ca1`'s branch (measured 0 matches on a `wc1` tree) — moved to an
orchestrator check; `pn2`'s gate required editing `pn1`'s file after `pn1` had been collected — the
orchestrator applies the threaded block, as the rg2→rg1 precedent did; `ca2` had no append REGION in
its gate, and tail-vs-tail with `rl5` conflicts; `wc3` pinned two cross-bin import edges when Wave 0
makes it three, the third being the §8.2-9 violation the document exists to record; and #43's S92b —
the plan's stated safety net — scans `bin/*.mjs` top level only, so `rl1`'s new `bin/lib/**` was
invisible to it.

**One bug in this orchestrator's own bookkeeping:** the P5 confirmation script appended
`chosen`/`confirmed_by`/`confirmed_at` to decisions that already carried a `null` triple, so
last-key-wins YAML made 1601-1604 read as *unconfirmed* while `status: confirmed`. Fixed; 1601 is
cited by four milestones.

## Next step
P7 — `bootstrap-agents.mjs .safe/planning/milestones` **on the run branch** (decision 1503), then
handoff to `/threadmill` (Regime 3). Wave 0 runs first: `.safe` hygiene including
`run.json.base_branch`, land #43 alone, rehearse the #38+#40 union, close #36, land #42 with
`tracked_by:`.
