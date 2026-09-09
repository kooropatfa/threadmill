# Open-PR audit — the eight PRs other agents filed against `threadmill`

- **Date:** 2026-09-09
- **Baseline:** `gh/main` @ `797a3ae` (merge of PR #35, `repair/comprehensive`)
- **Scope:** every open PR — #36, #37, #38, #39, #40, #41, #42, #43
- **Status:** every claim in all eight PRs was reproduced against the live baseline. **Nothing here is
  hearsay from a PR body.** Where a PR's own reasoning is wrong, that is called out separately from
  the defect it reports.

This document is the `source_of_truth` for the repair plan that follows it. Every milestone cites a
section id from here.

---

## §1 Method

1. **Ancestry.** All eight branches are exactly 1 commit ahead of `gh/main` and **0 behind** (#43 is
   3 ahead). No PR is stale; none needs a rebase for freshness.
2. **Claim verification.** Each asserted defect was located in the baseline source by line, and the
   runtime failures were reproduced by executing the bins.
3. **Collision analysis.** `git merge-tree --write-tree` over all 28 unordered pairs, plus a
   changed-file intersection matrix.
4. **Integration proof.** A throwaway branch `integ/pr-audit` merged 7 of 8 sequentially, then ran
   both shipped suites (`safe-selftest.mjs`, `panel-selftest.mjs`).

Baseline suite state, for reference: `safe-selftest: 91/91 PASS`.

---

## §2 Verdicts

| PR | Subject | Kind | Severity | Claim holds | Verdict |
|---|---|---|---|---|---|
| **#43** | two bins call a helper they never define | fix + gates | **CRITICAL** | yes | **land first — it unblocks #37** |
| **#41** | ref-name collision reported as a race | fix | **HIGH** | yes | land |
| **#39** | panel collapses every run of a repo into one | fix | **HIGH** | yes | land, and owe it a regression test |
| **#37** | Claude Code as a confer participant | feature | **HIGH — dead on arrival** | yes | land **only after** #43 |
| **#36** | `bootstrap-agents.mjs` falls back to `.ledger/` silently | report only | **HIGH** | yes | land the doc; **the fix is still owed** |
| **#42** | the *prose* resolver falls back to `.ledger/` silently | report only | MEDIUM | yes | land the doc; **the fix is still owed** |
| **#38** | `commit_granularity` knob | docs + knob | MEDIUM | gap real | land after the §4.2 union |
| **#40** | a local port is a shared resource | docs | MEDIUM | gap real | land after the §4.2 union |

Four PRs change behaviour (#37, #39, #41, #43). Two are pure reports that fix nothing (#36, #42).
Two are prose/knob additions that collide with each other and nothing else (#38, #40).

---

## §3 Per-PR findings

### §3.1 #43 — two bins call helpers they never define · CRITICAL · verified

**The defect.** `skills/threadmill/bin/confer.mjs:88` calls `recordedBeatsDirFor(...)`. That function
is defined in `skills/threadmill/bin/safe-run.mjs:54` and **nowhere in `confer.mjs`**. Reproduced on
the untouched baseline:

```
$ env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR node skills/threadmill/bin/confer.mjs --status any-id
ReferenceError: recordedBeatsDirFor is not defined
    at beatsDir (confer.mjs:88:20)
```

*Transcript corrected 2026-09-09 by the `/code-review` finisher: it was pasted showing
`confer.mjs:91:20`, which is **#37's** line — that branch adds three header-comment lines above the
call. The untouched baseline throws at `:88`, matching this section's own prose and
`safe-run.mjs:54`'s definition site. Re-reproduced on `797a3ae`.*

Second half: `threadmill-panel.mjs:1157` calls `ownershipClassify(...)`, and the file's import block
(lines 62-68) imports only Node built-ins. There is no `safe-ownership.mjs` import. The call is
inside a `try`, so it never surfaces — the panel silently degrades to its local mirror and reports
`ownership.source: "panel-mirror"`.

**Why it survived.** `beatsDir()` reads `SAFE_BEATS_DIR` / `LEDGER_BEATS_DIR` and returns **before**
reaching the undefined call. Anyone who exports them sees nothing; anyone who does not cannot start
the bin at all. `launch-modes.md` tells every peasant brief to export `SAFE_BEATS_DIR`, so inside a
properly-briefed run the bug is invisible. **Standalone `/t-c` use, outside a run, hits it every
time.**

**Blast radius, measured on this very session.** The `/t-pp` runbook mandates a cross-model confer at
P1.5. That confer calls `confer.mjs --open`, which calls `beatsDir()`. On baseline `main`, this
planning run's own mandatory gate cannot execute without exporting the mask first. The defect is not
theoretical; it blocks the skill that reported it.

**Verified as fixed.** On `#43` alone: `safe-selftest: 93/93 PASS`, `panel-selftest: 42/42`, and
`confer.mjs --status` runs and reports properly instead of throwing.

**Quality note.** #43 is the only PR of the eight that ships gates for the *class* rather than the
instance. Its S92b is a static audit asserting no bin calls an identifier it neither binds nor
inherits from `globalThis`, with comments/strings/templates/regex blanked before the scan and the
global list harvested at runtime. That is the right shape, and it is the reason a fourth occurrence
cannot land quietly.

### §3.2 #41 — a ref-name collision is not a race · HIGH · verified

`SAFE_BRANCH` does not exist on baseline; the generic die is at `safe-write.mjs:724`. Git cannot hold
`refs/heads/safe` and `refs/heads/safe/<slug>` simultaneously, so in any repo carrying
`safe/<slug>-planning` branches — the convention `/t-pp` itself creates — `ensureSafeWorktree()` can
never succeed. Baseline retries ten times, discards `add.err` each time, then blames a race.

**Completeness check (mine, not the PR's).** I grepped every bin for a hardcoded coordination-branch
name. Four sites exist, all in `safe-write.mjs` (lines 614, 714, 716, 717) and **#41 changes all
four**. Every other `"safe"` literal in `bin/` is the beats-dir *path segment* (`/tmp/claude/safe/<repo>`),
not the branch. `panel-selftest.mjs:142` creates a `safe` branch inside its own fixture, which is
test-local and correct. So the fix is complete **in code**.

**What #41 leaves open, and says so.** The SKILL prose still hardcodes `git worktree add -B safe`, so
with `SAFE_BRANCH` set the docs drift from behaviour. #41 explicitly declines to change docs or the
`safe/<slug>-planning` convention, calling that a separate decision. That restraint is right; the
follow-up is real and belongs in the plan.

**Not reproducible here.** This repo has **0** `safe/*` branches, so the collision cannot fire
locally. It was reported from a repo with 28 of them.

### §3.3 #39 — the panel collapses every run of a repo into one · HIGH · verified

The chain is real, line by line: `runKey` (panel:221) hashes the worktree path alone;
`safeRunRecord` re-keys a coordination record to its feature worktree; `featureWorktreeForCoordRecord`
(panel:357) resolves that via `--git-common-dir`, i.e. the **main clone**, identically for every
coordination worktree of one repo; discovery dedups on the key at panel:472-476. So N concurrent runs
of one repo → one surviving row, the rest dropped with no trace.

The fix seeds the hash with the record's own location **only when a re-key happened**, leaving display
identity untouched. It is minimal and correctly reasoned.

**A second, quieter fix rides along and deserves credit.** Two comments claimed the feature worktree
is "the main clone **on run.json's `base_branch`**". `base_branch` appears nowhere in that resolver.
That wrong comment is why the bug reads as intent when you inspect the function. Correcting prose that
lies about the code is worth as much as the key change.

**What is missing.** #39 says "this repo has no test suite" and ships no test — see §4.4. The repo
ships `panel-selftest.mjs`, whose fixtures already build a `_safe` coordination worktree
(`panel-selftest.mjs:142`). A regression asserting *two* coordination records of one repo yield *two*
rows is buildable in that harness today.

### §3.4 #37 — Claude Code as a confer participant · HIGH · dead on arrival · verified

The feature work looks substantial (13 files, +479/-199: a Claude adapter, host-neutral role
derivation, regenerated aliases). **It is also unrunnable, for exactly the reason #43 documents.**
`#37`'s own `confer.mjs` calls `recordedBeatsDirFor` at line **91** and never defines it. Reproduced
on `#37` alone:

```
$ env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR node skills/threadmill/bin/confer.mjs --status any-id
ReferenceError: recordedBeatsDirFor is not defined
    at beatsDir (confer.mjs:91:20)
$ node skills/threadmill/bin/safe-selftest.mjs
safe-selftest: 92/92 PASS, 0 FAIL, 0 SKIP
```

**A confer feature that cannot start, and a suite that calls it 92/92 green.** #37's verification
section reports that 92/92 as evidence. It is not evidence — see §4.5.

**Second gap in its own verification.** #37 states the live model call hit HTTP 429 and that the
zero-exit semantic error is covered by a hermetic test. So the adapter's happy path was **never
proven against a live model**. That is honestly disclosed and it is still an unproven feature.

**Third, minor.** #37 edits this repo's live `field.yml` — a one-word comment change
(`built-in codex/agy` → `built-in claude/codex/agy`). Harmless, but a feature PR touching the
repo's own live profile is worth a glance rather than a rubber stamp.

**Verdict.** The feature is wanted; the branch must not land alone. After #43 it merges clean and the
combined tree is green (§5).

### §3.5 #36 — `bootstrap-agents.mjs` falls back to `.ledger/` silently · HIGH · verified

`bootstrap-agents.mjs:63` is `if (hasLedger) return ".ledger";` — no warning, no migrate hint, exit 0.
The comment at line 55 claims it "Mirrors `safe-write.mjs`'s `resolveSafeDir`". It does not:
`safe-write.mjs` hard-errors on a legacy-only repo. The tool that *starts* a run quietly writes into
the dead record, and the legacy name then propagates into `run.json`, every milestone document and
every peasant brief.

The report is accurate and its three proposals are sound (adopt the hard error, ideally by *sharing*
the resolver; a regression enumerating every record-dir-resolving bin; a Phase-0 legacy probe).

**But #36 changes one file: a handoff document.** Zero behaviour change. Deliberately so, and the
restraint is defensible — yet the defect stays live in `main` the moment this merges. See §4.3.

### §3.6 #42 — the *prose* resolver falls back silently, on one branch only · MEDIUM · verified

The one-liner `SAFE=$(test -d .safe && echo .safe || (test -d .ledger && echo .ledger || echo .safe))`
appears at **three** sites in `skills/threadmill-parallel-planning/SKILL.md` (253, 289, 356) and again
in the `t-pp` mirror. Two compounding defects, both real:

1. **Branch-local resolution, never stated.** `test -d` evaluates against whatever tree the agent
   stands in — and P0's own boot ritual opens with `git fetch <remote> <base>`, pointing the reader at
   the base branch, which is precisely where a partly-migrated repo keeps its stale `.ledger/`.
2. **Silence.** No warning, no `--migrate-legacy` hint. `safe-write.mjs` does better.

Reported from a live `/t-pp` run on `hooper-api` that announced `<SAFE> = .ledger` while the real
record was `.safe/` on branch `safe`. The run would have written a whole planning tree into a dead
record.

**Same shape as #36:** report only, one new doc, no fix. Its third suggestion — let a repo state the
answer via a `field.yml` key — is the strongest of the set, because it ends the guessing instead of
making it louder.

### §3.7 #38 — `commit_granularity`, asked once at start of work · MEDIUM · gap real

`commit_granularity` appears in neither `field-yml-schema.md` nor `field.yml.example` on baseline. The
gap is real: briefs say "commit atomically" without saying *how often*, so a peasant reasonably waits
for `done_when`, and a death before that merges to nothing while the build goes green.

The argument for `per-file` as default is backed by a measured incident (two peasants died seconds
apart; the one with a committed module was resumable, the other had nothing to lose). Six files,
including the alias mirror and `field.yml.example` — the right set, since the example file is what
people actually copy.

Same "no test suite" claim as #39/#40 — see §4.4.

### §3.8 #40 — a local port is a shared resource · MEDIUM · gap real

Verified: `launch-modes.md` on baseline contains **zero** real occurrences of `port`, `server`,
`measure` or `browser`. The six regex hits are substrings — *reported*, *exported*, *reports*,
*support*. The gap is exactly as described.

The incident is the valuable part: a measurement runner bound a well-known port already held by a
sibling worktree, loaded *that* build, found the control absent — correctly, because that build
predates it — and filed the absence as a finding about the page. Three peasants in one run hit it
independently.

Two rules, and #40 is right that the second carries the weight: allocating the port per member makes
collision unlikely, but only "hash the served bytes, compare to the local build, `exit 2` on mismatch"
makes it loud. The `exit 1` / `exit 2` split — *the page regressed* versus *nothing was learned* — is
the real contribution. Collapsing them turns "I cannot open the thing I measure" into "the thing I
measure is broken", and a green run into evidence.

Prose only; no code, no knob.

---

## §4 Cross-PR findings

### §4.1 Ordering is forced: #43 before #37

Both touch `confer.mjs`. They **auto-merge cleanly** — #43 adds the definition near line 78, #37
rewrites `beatsDir()`'s body around line 91 — and the merged tree has both. But #37 landing *first*
puts a knowingly-unrunnable confer bin on `main`. #43 first, then #37, and the window never opens.

### §4.2 Exactly one merge conflict exists, and it is a trivial union

All 28 pairs were tested. The only conflict is **#38 ∩ #40**, in `skills/threadmill/SKILL.md`, on the
same Regime-3 bullet. The two edits are semantically orthogonal: #38 appends "at the run's
`commit_granularity` — by default after EVERY file" to the commit mandate; #40 inserts a sentence
about per-member ports. The resolution is the union of both, in one sentence. `launch-modes.md`
auto-merges in the same pair.

Overlaps that auto-merge and are semantically independent: #37∩#38 and #37∩#40 (`SKILL.md`),
#37∩#43 (`confer.mjs`, `panel-selftest.mjs`, `safe-selftest.mjs`), #39∩#43 (`threadmill-panel.mjs`).

### §4.3 #36 and #42 are one defect class on two resolvers — and neither ships a fix

The silent legacy fallback exists in **both** a bin resolver (`bootstrap-agents.mjs:63`) and the
*prose* resolver in the `/t-pp` runbook (three sites + mirror). `safe-write.mjs` already gets it
right, hard-erroring with the migrate hint. So the toolchain contradicts itself across three
implementations of one rule, and `safe-protocol.md` documents the hard-error version as the policy.

Landing #36 and #42 adds 177 lines of accurate report and changes nothing. **The fix is owed**, and it
should be one fix for the class, not two for the instances. #42's third suggestion — a `field.yml`
key so a repo states its record location instead of being guessed at — is the one that removes the
guessing rather than annotating it.

### §4.4 Three PRs assert this repo has no test suite. `field.yml` names one.

- #38: "This repo carries no test suite, so there is no regression test to add."
- #39: "This repo has no test suite, so verification is the A/B above."
- #40: "This repo carries no test suite, so there is nothing to add there."

`field.yml:30` reads `test: "node skills/threadmill/bin/safe-selftest.mjs"`. The repo ships **two**
harnesses — `safe-selftest.mjs` (91 scenarios on baseline) and `panel-selftest.mjs` (42 assertions) —
and #43, filed the same week, adds scenarios to both. The claim is false in all three PRs, and it is
the stated reason each skipped a gate. #39 is the one that actually loses something: its fix is
mechanically testable in a harness that already builds the exact `_safe` fixture it needs.

This is a *process* defect, not a code one: three independent agents read the repo and concluded it
has no tests. Whatever they read should say otherwise.

### §4.5 A 92-green suite proved nothing, because the harness exported the mask

`safe-selftest.mjs:128` — the shared `run()` helper — injects `LEDGER_BEATS_DIR: beats` into **every**
child spawn. That is precisely the variable whose presence hides #43's undefined call. So every confer
scenario (S31-S47, S55, S66, S71) exercised the masked path, and 91 green scenarios stood on a bin
that could not start. #37 then cited its inherited 92/92 as verification.

The lesson generalises past this bug: **when a harness sets the environment a defect hides behind, its
green is not evidence about the unset path.** #43's S92a answers it correctly by building its own
spawn with both variables `env -u`'d out, rather than reusing the helper that injects them.

### §4.6 The copy-versus-import tension is unresolved, and it is what drifted

Two PRs describe the same architectural question and answer it differently:

- **#36** wants `bootstrap-agents.mjs` to **share** `resolveSafeDir` with `safe-write.mjs`, because
  "the copy is what drifted."
- **#43** deliberately **copies** `recordedBeatsDirFor` into `confer.mjs`, arguing the bins are
  standalone entrypoints reached through the `~/.claude/skills` symlink farm, and that
  `safe-run`/`safe-beat`/`safe-table` each already carry their own copy. (It notes the only cross-bin
  imports today are `safe-ownership.mjs` → `safe-write.mjs` and `bootstrap-agents.mjs` — and its panel
  half *adds* an import.)

Both readings are defensible and they point opposite ways. #43's static audit (S92b) makes the copy
strategy *safe* — a missing copy now fails a gate — which is a real answer to the drift objection. But
the repo now has one bin importing a sibling and four carrying copies of the same derivation, with no
written rule. That is a decision the plan must record, not inherit.

### §4.7 No PR is stale, and no PR needs a freshness rebase

All eight sit on `797a3ae` with 0 commits behind. Whatever ordering the plan picks, no branch carries
pre-#35 assumptions.

---

## §5 Integration proof

`integ/pr-audit`, merging **#43 → #39 → #41 → #37 → #36 → #42 → #38** onto `gh/main` (7 of 8; #40
held back only for the §4.2 conflict):

```
safe-selftest:   94/94 PASS, 0 FAIL, 0 SKIP
panel-selftest:  ALL 43 assertions passed
confer.mjs --status, with SAFE_BEATS_DIR and LEDGER_BEATS_DIR unset:
  confer: confer any-id not found at /tmp/claude/safe/threadmill/confer/any-id.md   (no ReferenceError)
```

So **the seven are mutually compatible and jointly green**, and the eighth is one union edit away.
Suite growth 91 → 94 is **#43's two scenarios plus #37's one** — *corrected 2026-09-09 by the
`/code-review` finisher; this line originally read "#43's three scenarios", which is wrong.* #43 adds
`S92a` and `S92b`; the third is #37's `S47b`. Measured:
`git diff gh/main...gh/fix/undefined-helper-refs -- skills/threadmill/bin/safe-selftest.mjs | rg -c '^\+await check\('`
→ **2**, and the same probe against `gh/codex/confer-claude-cli` → **1**. Panel 42 → 43 is #37's
assertion (and see §8.1-3 on the 42). Nothing regressed.

---

## §6 Recommended landing order

1. **#43** — first, alone. It is the gate that makes everything after it verifiable.
2. **#39**, **#41** — independent surgical fixes, either order.
3. **#37** — after #43, so the confer bin it extends can actually run.
4. **#36**, **#42** — the reports, landed as knowledge with their fixes tracked, not closed.
5. **#38 + #40** — together, with the §4.2 union resolved in one commit rather than one of them
   rebasing onto the other's conflict.

---

## §7 What is still owed once all eight land

These are the gaps the eight PRs *document* but do not close. They are the reason this plan exists
rather than a merge queue.

- **§7.1** The silent legacy fallback in `bootstrap-agents.mjs:63` — still live after #36 merges.
- **§7.2** The silent, branch-local prose resolver at three sites plus mirror — still live after #42
  merges.
- **§7.3** A regression that enumerates *every* record-dir-resolving bin and asserts each exits
  non-zero with the migrate hint on a legacy-only repo (#36's second proposal). Without it a fourth
  path survives the next sweep.
- **§7.4** A `field.yml` key letting a repo state its record location and coordination branch, ending
  the guessing for both resolvers (#42's third proposal, and the natural home for #41's
  `SAFE_BRANCH`).
- **§7.5** A panel regression proving two coordination records of one repo yield two rows (#39's
  missing test).
- **§7.6** The `SAFE_BRANCH` doc drift: SKILL prose still hardcodes `git worktree add -B safe`.
- **§7.7** A written rule on copy-versus-import for bin helpers (§4.6), so the next helper has a
  policy instead of a precedent on each side.
- **§7.8** Whatever the three PRs read that told them this repo has no test suite (§4.4) — the
  discoverability of `safe-selftest.mjs` / `panel-selftest.mjs` to an agent starting cold.
- **§7.9** #37's Claude adapter happy path, never exercised against a live model (HTTP 429).

---

## §8 Corrections and expansions from the planning run (2026-09-09)

Four area planners re-derived this audit's claims against the same baseline and, between them,
corrected six of them and expanded five. **Section numbers above are NOT renumbered** — milestones
already cite them. Where §8 and an earlier section disagree, **§8 wins**.

Each item below was reproduced by execution, by the planner named.

### §8.1 Corrections to claims made above

1. **§4.1 — #37 does not rewrite `beatsDir()`.** *(plan-confer-adapter)* I wrote that #43 adds a
   definition near line 78 while #37 "rewrites `beatsDir()`'s body around line 91." The diff has **no
   hunk in that function**. The call site simply moved from 88 to 91 because #37 adds three header
   comment lines above it. The clean auto-merge and the forced ordering (#43 before #37) are unchanged;
   the mechanism I gave for them was wrong.

2. **§3.6 — the prose resolver has 11 occurrences, not "three sites plus mirror."**
   *(plan-record-location; plan-confer-adapter independently found 4 of the extras)* The
   `SAFE=$(test -d .safe && echo .safe || …)` one-liner appears **11 times across `skills/`** — the
   three counted in `threadmill-parallel-planning/SKILL.md`, its generated `t-p p` mirror, four in the
   confer documents, and one unclaimed at `references/planning-safe.md:116`.

3. **§4.4 / §5 — baseline `panel-selftest.mjs` is 41 assertions, not 42.** *(plan-panel and
   plan-workflow-contract, independently, two runs each)* My 42 came from #37's PR body, not from a
   measurement of baseline. The 42 I did measure was **#43's branch**; the 43 was the integration. So
   the real progression is **41 → 42 (#43) → 43 (integration)**.

4. **§3.2 — #41 *is* reproducible; "not reproducible here" describes this repo, not the defect.**
   *(plan-record-location)* In a fixture carrying a `safe/<slug>-planning` branch: baseline dies with
   "concurrent create race did not settle", #41 quotes git's `cannot lock ref` verbatim, and
   `SAFE_BRANCH=safe-record` completes the write. This repo has 0 such branches, which is why *I*
   could not trigger it.

5. **§4.3 — the silent legacy class has three sites, not two, and `safe-write.mjs` is one of them.**
   *(plan-record-location)* I held up `safe-write.mjs` as the implementation that "already gets it
   right." Its **write** path does hard-error. But `--inbox` on the same legacy-only repo prints
   `INBOX EMPTY` and exits 0, silently served from `.ledger` (`safe-write.mjs:631`). So the
   contradiction is not "two resolvers disagree with a correct third" — it is inside the reference
   implementation too. This *strengthens* the confer's intent-aware conclusion: the bin was already
   behaving by intent, just undocumented and ungated.

6. **§4.6 — `recordedBeatsDirFor` is not "four copies."** *(plan-record-location)* Only **two** files
   mention that name, and there are **five materially different variants** of the derivation across
   the bins. The lib extraction is therefore a semantic unification, not a de-duplication — which
   changes what "migrate or justify" means for each site.

### §8.2 Expansions — defects found while planning, not reported by any PR

7. **#39 alone converts an invisible run into a visibly DEAD one, and that invites data loss.**
   *(plan-panel, hermetic two-record fixture, both bins run read-only)* Baseline → 1 row; #39 → 2 rows,
   confirming §3.3 both ways. But #39's second row reports `state: dead`, `working: 0` with a beat as
   fresh as the survivor's. Cause: `threadmill-panel.mjs:495` attaches beats **first-match-wins**, so
   rows 2..N keep `beats_dir: null`, which kills beat credit, needs-you, SSE, confer, metrics and inbox.
   A dead row invites `/api/runs/archive` — **which deletes the beat tier the live run is still
   writing.** The panel is the only reader in the toolchain that never consults
   `run.json.local_beats_dir` (zero occurrences; four bins honour it). **#39 must not land without its
   beats-attachment companion.**

8. **After #39, two rows are identical in everything but `key`.** *(plan-panel)* `project`, `repo`,
   `branch`, `worktree` and `origin` all match, so `pickRun` resolves a repo basename to `matches[0]`
   — an arbitrary run — at **14 route call sites, of which three are writes (`sendThread`,
   `broadcastSave`, `apiPlanApprove`) plus one delete (`archiveOneRun`)**. *Corrected 2026-09-09 by
   the `/code-review` finisher; this item originally said "~17 route sites, including two writes and
   one delete".* Measured with `rg -n 'pickRun\(' skills/threadmill/bin/threadmill-panel.mjs`: 18
   lines — 1 definition (`:534`), 3 prose mentions (`:1507`, `:2453`, `:2489`) and 14 call sites
   (`:1488`, `:1553`, `:1581`, `:1619`, `:1655`, `:1785`, `:1848`, `:2010`, `:2117`, `:2225`, `:2379`,
   `:2417`, `:2470`, `:2572`).

9. **#43's panel import violates the rule the confer locked.** *(plan-panel)* The confer locked
   *executable bins do not import other executable bins.* `safe-ownership.mjs` **is** an executable
   bin, and #43 imports it. It is safe today only because of that bin's `isMain` guard. So either the
   classifier moves to `bin/lib` or the rule needs a written exception — it cannot stay unexamined.

10. **The repo ships four harnesses, not two, and two of them are invoked by nothing.**
    *(plan-workflow-contract)* `safe-selftest` (91, ~55 s), `panel-selftest` (41, ~2 s),
    `panel-config --selftest` (22) and `scr-audit --selftest` (34) — ~188 assertions. The last two are
    referenced by **no** command, script or document anywhere. §7.8 is therefore worse than "one
    harness is unnamed in `field.yml`."

11. **§3.8's exit-code collapse already exists inside the repo's own gate.**
    *(plan-workflow-contract)* `panel-selftest.mjs` exits **1** with `FAIL` when a port bind is denied.
    That is precisely the `exit 1` / `exit 2` conflation #40 argues against — *the page regressed*
    versus *nothing was learned* — living in the harness this repo uses to prove itself. Both
    planners also hit `listen EPERM` under the default Bash sandbox: an executing agent that does not
    know this will "fix" a healthy harness.

12. **#38's new documentation section lands inside a fenced YAML block.**
    *(plan-workflow-contract)* `### Commit granularity` is inserted between fence markers
    (15 → 209) in `references/field-yml-schema.md`, so ~25 lines render as literal YAML. A real defect
    in #38, not a style note.

13. **The two config schemas already disagree, and neither knows about `safe.*`.**
    *(plan-workflow-contract)* `field-config.mjs` and `panel-config.mjs` carry 60 vs 54 knobs,
    **9 knob paths registered in `field-config.mjs` and absent from `panel-config.mjs`, and 3
    registered in `panel-config.mjs` and absent from `field-config.mjs`**, five group names spelled
    differently, and `project.stack.test` defaulting to `""` vs `null`. *Wording corrected 2026-09-09
    by the `/code-review` finisher: this item said "9 paths in one and 3 in the other", which reads as
    a count of `type: "path"` knobs — that count is **0 and 0** in both bins. The intended meaning is
    presence/absence of knob paths across the two schemas, which is what the sentence now says.*
    Measured by diffing `field-config.mjs --schema` against `panel-config.mjs --schema | jq -r
    '.knobs[].path'`: only in `field-config.mjs` — `brain.choice`,
    `multi_agent.confer.ask_models_on_implement`, `multi_agent.confer.default_participants`,
    `multi_agent.confer.live_summary`, `multi_agent.confer.live_summary_detail`,
    `multi_agent.local_beats_dir`, `multi_agent.safety_fold`, `multi_agent.status_cadence`,
    `multi_agent.timeouts.T_threadmill_dead`; only in `panel-config.mjs` — `panel.discovery_roots`,
    `schema_version`, `threadmill.user_language`. Neither registers any `safe.*` knob although
    `safe.push` is documented and live. Also: **neither bin can `--set` a key whose line is absent
    from `field.yml` even when it is registered** (contradicting `field-config.mjs`'s own header
    comment), **and the two fail asymmetrically when it happens** — on `--set project.source_of_truth`
    or `--set workflow.ready_gate` (registered in both, no line in this repo's `field.yml`)
    `field-config.mjs` dies with *"path not found (and auto-create of new paths is intentionally
    unsupported)"* and exits **3**, while `panel-config.mjs` dies with *"unknown path (no matching
    leaf line)"* and exits **2**. So a non-zero `--set` on `panel-config.mjs` says nothing about
    whether the knob is registered: `--set panel.discovery_roots` — a knob that **is** in its schema —
    fails identically. Registration is only observable through `--schema`. Finally,
    `--set workflow.push totally-invalid` exits **0** on **both** bins — enums are not enforced.

### §8.3 Friction in the toolchain this run had to work around

Not PR defects — defects in the machinery that ran this plan. Each cost real time here.

14. **`/t-pp` P3b instructs planners to coordinate with `--send plan-<peer>`, and `safe-write.mjs`
    rejects it.** Planners are explicitly *not* safe members, so they have no `agents/<id>.json`, and
    `--send` to a non-member fails. All four planners fell back to broadcast threads. The runbook
    mandates a call the tool refuses.
15. **`safe-write.mjs` cannot run under the default Bash sandbox** — the coordination worktree is
    outside the write allowlist, so every staging call needs a sandbox escape (`EPERM` on
    `.safe/.write-lock`).
16. **The planning skill's own durability snippet is the defect in §3.6.** The brief template in
    `threadmill-parallel-planning/SKILL.md` hands every planner the silent branch-local one-liner. This
    run hardcoded `.safe` in its briefs instead, deliberately.
17. **The `_safe` coordination worktree sat 23 commits behind `main` for this entire planning run,
    while `safe-write.mjs` kept writing to it.** *(added 2026-09-09 by the `/code-review` finisher)*
    The record branch `planning/open-pr-audit` forked before `main` took the `traktor` alias removal,
    and nothing in the toolchain noticed: `safe-write.mjs`'s `catchUpBeforeWrite()` is gated on
    `pushEnabled()` (this run used `SAFE_PUSH=0`, so it never ran at all) and even when it does run it
    only fast-forwards the record branch to **its own** remote ref — it never advances the base. A PR
    opened from the record branch without checking would have read as a **23-commit revert of
    `main`**, including the `traktor` alias removal and the deletion of
    `skills/threadmill/bin/traktor-panel.mjs`. Measured: `git rev-list --left-right --count
    gh/main...HEAD` returned `23 61` before the fix. Resolved during planning by merging `gh/main`
    into the branch (`fe6ddd1`); recorded here because the toolchain gave no warning and the next run
    will hit it the same way.

### §8.4 Orchestrator rulings on cross-area glob overlaps

Two files were claimed by two areas. Resolved here so no milestone silently overlaps:

- **`bin/panel-metrics.mjs` → `rl6`** (`record-location`), not `pn1`. The change it needs is the
  beats-dir derivation, which is record-location's semantic. Both planners independently proposed this;
  `pn1` flips it to `out_of_scope`.
- **`bin/confer.mjs` → `ca1`** (`confer-adapter`) keeps the file. `rl1` publishes the lib helper and
  `rl6` explicitly excludes `confer.mjs`; adopting the lib there is folded into the `confer-adapter`
  area so the file keeps one writer. Per §8.1-6 this is a semantic port, not a copy deletion, so it
  belongs with whoever owns the confer's beat-tier behaviour.
