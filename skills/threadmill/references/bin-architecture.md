# Bin architecture — copy versus import for `skills/threadmill/bin/`

Every bin under `skills/threadmill/bin/` is a standalone entrypoint. Operators and agents invoke it
by path through the `~/.claude/skills` symlink farm, one process at a time, with no package manifest,
no bundler and no install step. That is the constraint every rule below is protecting.

This document answers one question that had a precedent on each side and no policy: **when a second
bin needs a helper the first bin already has, does it copy it or import it?** It states the rule, an
operational definition of the escape hatch the rule depends on, how the rule coexists with the
locked in-repo decision it appears to contradict, a disposition for every site the inventory
enumerates, and the enforcement a future milestone lands.

Division of labor between references: **where the record lives** is `references/safe-protocol.md`;
**how bins are wired to each other** is this document, and this document only.

---

## 1. The rule

> **Executable bins do not import other executable bins. They may import side-effect-free helpers
> from `bin/lib/`.**

Locked by confer `2026-09-09-0035-open-pr-repair-approach` (consensus, subject
`.safe/planning/artifacts/2026-09-09-open-pr-audit.md`). It settles audit §4.6 — the copy-versus-import
tension that produced the drift in §3.5 — and discharges audit §7.7, which owed a written rule.

Both halves are load-bearing and neither survives alone:

- **The ban** is what keeps every bin startable through the symlink farm. A bin reached through a
  symlink resolves its siblings through whatever `realpath` produces on that machine; an import edge
  between entrypoints makes one bin's startability depend on another bin's file identity, and it
  drags the imported bin's entire module-scope behaviour into a process that never asked for it.
- **The `bin/lib` licence** is what stops the ban from mandating copies. Without it the rule reads as
  *"duplicate the helper"*, which is precisely the failure it exists to prevent: audit §3.5 is a
  copy that silently diverged from an original that was one already-present import away.

### 1.1 What "executable bin" means here, mechanically

A file is an executable bin when it is a `*.mjs` directly under `bin/` — today every one of them
opens with `#!/usr/bin/env node` and carries the executable mode bit. There is no borderline case in
the tree right now: any relative import between two files at that level is a bin-to-bin edge.

`bin/panel/` is browser-served static assets (`app.js`, `confer.js`, `styles.css`, …). It is outside
the Node module graph this rule governs and no rule here applies to it.

### 1.2 What the rule is NOT

**Spawning a sibling bin as a subprocess stays legal.** The rule is about import edges, not process
boundaries. The reference example is in the tree: `safe-beat.mjs` spawns `panel-metrics.mjs --report`
(behind its `hasFillSignal` gate) and passes `SAFE_BEATS_DIR` **explicitly rather than inheriting
it**, with the reasoning written in the comment above the call. A subprocess gets a fresh
interpreter, its own argv and its own exit status; nothing crosses but the arguments you chose. That
is a boundary, not a coupling, and it is unaffected by anything in this document.

The rule is also not a ban on sharing. It is a ban on sharing *through an entrypoint*. See §3.

---

## 2. `bin/lib` — the operational definition of side-effect-free

The licence in §1 is unusable without a test for it, so here is the test. A module under `bin/lib/`
is side-effect-free when **importing it and doing nothing else is observably a no-op**. Concretely:

1. **No top-level I/O.** No `fs` read or write, no `spawn`/`spawnSync`, no network, no clock-dependent
   initialisation at module scope. Exported functions do I/O when called; the module does none when
   loaded.
2. **No `process.exit`, anywhere in the file** — not at module scope and not inside an exported
   function. A lib never terminates its host. It returns a value or throws; the *bin* decides that a
   thrown error is fatal and calls `die()`. This is the single most common blocker when lifting an
   existing helper (see §4.2, `safe-ownership.mjs`'s exported `resolveSafeDir`, which `die()`s
   internally): the `die` becomes the caller's.
3. **No `process.argv` read, at any level.** Argument parsing is an entrypoint's job.
4. **No `process.env` read at module scope.** Env may be read inside a function when it is the
   documented input to that function; preferring it passed in as an option is better still, because
   it makes the precedence ladder testable without mutating the process environment.
5. **No `console.*` output.** Diagnostics are *returned* — which tier decided, which candidate matched,
   what the migrate hint is — so the calling bin controls its own stderr contract. A lib that prints
   makes every consumer's output shape its business.
6. **No shebang and no executable mode bit.** A file you can run is an entrypoint. **A bin that gets a
   CLI is not a lib** — and the converse: when a lib needs a command-line face, that face is a
   *separate* bin over the lib (`safe-resolve.mjs` over `bin/lib/`), never the lib growing an `isMain`
   block.

Mechanically checkable, and the form the gate in §5 takes:
`rg -n 'process\.exit|process\.argv|console\.' skills/threadmill/bin/lib/` returns nothing.

### 2.1 The guard is what makes an interim import SAFE. It is not what makes it LEGAL.

`safe-ownership.mjs` keeps its CLI behind an entrypoint guard, and the guard's contract is stated in
the module's own head: **importing the module runs no CLI, in any call shape** — including
`node -e '<code>' "$MODULE" <args>`, where `argv[1]` is the module's own path. So importing that bin
today genuinely does nothing. That property is real and it is why the edges in §4.1 are not bugs.

It is nevertheless **rejected as policy**. Decision 1702 considered `guarded-bin-exemption` — amend
the rule to *"a bin MAY be imported when its CLI is behind an `isMain` guard"* — and rejected it: it
writes the precedent §4.6 warns about into policy and makes every future bin an import candidate on a
property that nothing gates. An `isMain` guard is a fact about a file on one day. `bin/lib` is a
commitment enforced by §5.

That is also why this section states the guard's contract and does not quote the line that
implements it. The line has already changed once underneath it — `e81ec06` (backlog
`20260808-0500`) replaced an `argv[1]` realpath compare, which an eval-process importer could satisfy
by coincidence, with a question put to the runtime — while the property the argument above rests on
did not move. The contract is pinned by `S68b-cs3` in `safe-selftest.mjs`; for the implementation,
read the module.

---

## 3. Coexistence with decision 1001 ("shared-bin", LOCKED by confer `a600899`)

**Read this before applying §1 to the ownership classifier.**

`safe-ownership.mjs`'s header states that in-repo decision **1001** makes that file *"the single
source"* for a correctness-critical predicate — OWNED versus INHERITED — *"with … consumers, each
acting on the SAME verdict … Nobody re-derives these rules."* The consumers import it. So the newest
rule in this repo appears to forbid exactly what a previously locked decision requires.

It does not, and the difference matters enough to write down.

### 3.1 The two rules constrain different axes

- **Decision 1001 is a semantic-uniqueness rule.** It forbids a *second implementation* of the
  ownership predicate. It says nothing about which file the one implementation lives in.
- **The §1 rule is a module-shape rule.** It forbids an *executable entrypoint* from being the import
  target. It says nothing about how many implementations there may be.

Both are satisfied simultaneously by one arrangement: **the predicate moves into `bin/lib`, and
`safe-ownership.mjs` remains the CLI over it.** There is still exactly one implementation — 1001 is
kept, with the lib as its single source and the bin as its command-line face — and there is no
bin-to-bin import. This is decision **1603**'s wording: rl1 *"moves the shared predicates into
`bin/lib` and leaves `safe-ownership.mjs` as the CLI over them, which makes the ban true instead of
aspirational — rather than treating the existing imports as violations to revert."*

### 3.2 The reading that WOULD collide is forbidden

If §1 were read as *"unshare the classifier — let each bin derive the verdict itself"*, it would
overturn 1001. **That reading is rejected.** Copying the ownership predicate into a second bin is a
violation of 1001 and is not licensed by this document under any circumstances. §1's second half
exists to make that reading impossible: the remedy for a banned import is always the lib, never a
copy.

### 3.3 Precedence, and what this document may not do

Decision 1001 is **LOCKED by confer `a600899`**. The §1 rule is locked by confer
`2026-09-09-0035`. Neither outranks the other by being newer.

- This document **does not supersede 1001** and cannot. Only a confer can.
- Where a future case genuinely cannot satisfy both, the resolution is a confer that amends one of
  them explicitly. It is **not** resolved by applying whichever rule was written last. A rule that
  quietly overturns a locked decision is the failure mode this whole document exists to prevent.
- No such case is known today. §3.1's arrangement satisfies both for every site in §4.

### 3.4 Until the lib exists: a named, recorded, expiring exception

The classifier's lib does not exist yet (`bin/lib/` is created by rl1). Until it does, the import
edges enumerated in §4.1 stand as an **explicit written exception** to §1, on these terms:

- **Named, not blanket.** The exception covers the edges listed by file and symbol in §4.1 and
  nothing else. A new bin-to-bin import is not covered by it and does not become covered by
  resembling one.
- **Justified by 1001, not by convenience.** Each edge exists because 1001 forbids the alternative
  (a second implementation). The comment above `safe-write.mjs`'s `import { classify }` writes the
  rest of the argument at the site: the guard runs on every write, a per-write `node` spawn is real
  latency, and importing the module runs no CLI (§2.1), so the import is inert.
- **Time-bounded and owned.** Each edge in §4.1 names the milestone accountable for retiring it. The
  exception expires when the lib lands and those milestones switch the import targets.
- **On the record.** It is written here rather than living as an unexamined precedent, which is the
  §8.2-9 finding: *"either the classifier moves to `bin/lib` or the rule needs a written exception —
  it cannot stay unexamined."* This section is that written exception, and §4.1's dispositions are
  the move.

---

## 4. Per-site dispositions

The accounting list. Its source is the verified inventory at
`<SAFE>/planning/areas/workflow-contract/artifacts/bin-copy-vs-import-inventory.md`, which was
measured at `797a3ae` — **before #43 landed**. That artifact's §1 heading pins a total for the
cross-bin import edges; that total was correct at `797a3ae` and is **stale** on any tree carrying
#43, which adds the panel edge. **Cite this enumeration, never a count** — here or anywhere else.
Counts in this plan have been corrected more than once, and a site list is checkable while a total is
only ever re-measurable.

**Sites are identified by file and symbol first, line second.** Line numbers drift under any landed
PR (`safe-write.mjs`'s `beatsDir` sat at `:426` when decision 1603 cited it and sits at `:431` here;
`confer.mjs`'s `recordedBeatsDirFor` call was at `:88` at baseline and at `:106` after #43). A
drifted line never invalidates an entry — resolve the entry by symbol.

**And a SYMBOL can retire, which the line rule alone does not cover.** `confer.mjs`'s
`recordedBeatsDirFor` is nowhere in the tree today (`fc1` ported the site at `c2ea5ab`) and
`scr-audit.mjs`'s `resolveSafeDirName` is likewise gone (`fc2` migrated it onto
`resolveRecordLocation`). An entry whose symbol no longer resolves is **not** thereby void: it is
resolved through §4.4, whose outcome rows carry the current spelling of every site they settle. A
row that names only a retired symbol and describes an implementation that no longer exists is a
defect in this document, and correcting it is the owner's job — see §4.4's correction notes.

### 4.0 The disposition format

Every site carries these fields. **This format is normative**; milestones filling it in do not
restructure it.

| field | meaning |
|---|---|
| **site** | `file` + the symbol imported, defined or called. Line is context, not identity. |
| **derivation** | which shared thing this is: the ownership predicate, the record-dir resolver, the beats-dir derivation. |
| **disposition** | exactly one of **`migrate-to-lib`** or **`justified-in-place`**. No other value. |
| **decided by** | the confirmed decision or confer that set the direction. A disposition with no source is not a disposition. |
| **accountable** | the milestone that lands it. Never "later", never unnamed. |
| **status** | `open` until that milestone lands it; `settled` after, and only then. |
| **evidence** | filled in by the accountable milestone: for `migrate-to-lib`, what the import now resolves to; for `justified-in-place`, the justification comment written **at the copy site, in the file's own words**, and why the lib cannot serve it. |

Rules for filling it in:

- **The direction is a default from a confirmed decision, not a prediction of the outcome.** A
  milestone that measures the site and finds the recorded direction wrong **flips the disposition in
  this table and records its reason in `evidence`.** That is a legitimate outcome, not a deviation —
  what is illegitimate is landing a different outcome and leaving the table saying otherwise.
- **`justified-in-place` requires the justification to exist in the code**, not only here. The
  worked example of the standard is `confer.mjs`'s `recordedBeatsDirFor` comment **as #43 left it**:
  it named the reason (standalone entrypoint through the symlink farm), named the peers that do the
  same, and named the defect that occurred when the call was added without the definition. Read it
  in history rather than in the file — `fc1` ported that site to `bin/lib/beats-dir.mjs` at
  `c2ea5ab` and the comment became the port note, which is exactly what `rl6`'s adoption thread
  (`2026-09-09-2147`) said would happen either way (§4.4). The standard is unchanged: a copy whose
  justification is only in a planning document becomes undocumented convention the moment the plan
  is archived.
- **A site may not be marked `settled` by a milestone that does not own the file.** Where the file
  belongs to a peer area, the deliverable is a thread plus the disposition recorded here — not text
  written into a file you do not own.
- **No entry may be dropped.** A site that turns out to need nothing is `justified-in-place` with the
  reason, not a deletion.

### 4.1 Cross-bin import edges — the ownership predicate

Every edge in the tree imports **into** `safe-ownership.mjs`; that file is the imported module and it
is itself an executable bin with a CLI, which is why each of these is the pattern §1 bans and why
each is covered by the §3.4 exception until the lib lands.

| site | derivation | disposition | decided by | accountable | status |
|---|---|---|---|---|---|
| `bootstrap-agents.mjs:33` — `import { archiveTargets } from "./safe-ownership.mjs"` | ownership predicate | `migrate-to-lib` | 1603 (predicates move to `bin/lib`; the bin stays the CLI) · 1001 preserved per §3.1 | rl1 publishes the lib; `bootstrap-agents.mjs` is rl3's file and switches the target | open |
| `safe-write.mjs:178` — `import { classify } from "./safe-ownership.mjs"` | ownership predicate | `migrate-to-lib` | 1603 · 1001 preserved per §3.1 | rl1 publishes the lib; `safe-write.mjs` is rl2's file and switches the target | open |
| `threadmill-panel.mjs:73` — `import { classify as ownershipClassify } from "./safe-ownership.mjs"` | ownership predicate | `migrate-to-lib`, with **#43's edge standing as the interim** | **1702** (`lib-extraction-with-43-as-interim`, confirmed) · §3.4 covers the interim | rl1 publishes the lib; the panel's switch is pn1's, or returns as a later panel milestone if the lib does not take `bin/lib/ownership.mjs` | open |

**The `threadmill-panel.mjs` edge is the reason this section is normative rather than descriptive.** It is audit
**§8.2-9**: #43 added it, `safe-ownership.mjs` is an executable bin, and it is therefore a violation
of the rule the confer locked in the same plan that landed it. It is **not** dispositioned by
reverting #43 — the plan locks *"not reworking #43 before it lands"* and the confer priced the
landing explicitly. It is dispositioned by §3.4's named exception plus decision 1702's
`lib-extraction-with-43-as-interim`, whose own tradeoff line accepts the cost in writing: *"leaves a
rule-violating import on main for the length of one milestone — priced exactly the way the confer
priced #43's copied helper."* Recorded, owned, expiring. Not unexamined.

Also on the record for this edge: the panel's fallback `classifyOwnershipMirror` is a **second
implementation of 1001's rules** reachable only through a fallback path, and `COORD_WORKTREE_BASES`
is declared in both `threadmill-panel.mjs` and `safe-ownership.mjs`. Those are 1001 problems, not §1
problems, and they retire with the same migration (decision 1702; loudness of the fallback is 1703).

### 4.2 The record-dir resolver

The sharpest exhibit in the repo, and the reason §1 has a second half: **`safe-write.mjs` and
`bootstrap-agents.mjs` each carry their own copy of `resolveSafeDir` while already importing
something else from `safe-ownership.mjs`, which exports `resolveSafeDir`.** The import edge existed;
the duplication survived beside it; the drift (§3.5) happened in a copy whose original was one
already-present import away.

| site | derivation | disposition | decided by | accountable | status |
|---|---|---|---|---|---|
| `safe-write.mjs:738` `resolveSafeDir` | record-dir resolver — the canonical one; write path hard-errors on legacy-only | `migrate-to-lib` | confer 2026-09-09-0035 (inert lib + `safe-resolve.mjs --intent`) · 1601 (precedence ladder) | rl1 publishes; rl2 adopts | open |
| `bootstrap-agents.mjs:56` `resolveSafeDir` | record-dir resolver — comment at `:55` claims it *"Mirrors safe-write.mjs's resolveSafeDir"*; `:63` returns `".ledger"` where the canonical write path dies. **This is audit §3.5.** | `migrate-to-lib` | confer 2026-09-09-0035 · 1601 | rl1 publishes; rl3 adopts | open |
| `safe-ownership.mjs:106` `resolveSafeDir` (**exported**) | record-dir resolver | `migrate-to-lib` **or** `justified-in-place` — it `die()`s internally, so it cannot move unchanged; §2 rule 2 applies and the `die` becomes the caller's | 1602 §3 (claimed by rl6) · 1603 | rl6 | open |
| `scr-audit.mjs:390` `resolveSafeDirName` | record-dir resolver, same derivation under another name | `migrate-to-lib` **or** `justified-in-place` per rl6's measurement | 1602 §3 (claimed by rl6) | rl6 | open |

The resolver's adoption is **intent-aware, never blanket** (confer 2026-09-09-0035, superseding audit
§7.3): write/start paths must not silently write to a legacy dir, migrate mode may read legacy, and
read-only diagnostics may read legacy **loudly**. A site migrating to the lib keeps its intent
explicitly — via the lib's options object — rather than inheriting a new one by omission.

### 4.3 The beats-dir derivation

**The direction below is the default set by decision 1603; the outcomes are rl6's and are not
pre-decided here.** 1603 also corrects the premise this inventory inherited: only `safe-run.mjs` and
`confer.mjs` mention the identifier `recordedBeatsDirFor` at all, and the other sites carry
*materially different* derivations under other names. Unifying them is therefore a **semantic
collapse — a gated behaviour change — not a de-duplication**, and `evidence` must say which behaviour
each site gained or lost.

| site | derivation | disposition | decided by | accountable | status |
|---|---|---|---|---|---|
| `safe-run.mjs:46` `beatsDir` + `:54` `recordedBeatsDirFor` | beats-dir; the only definition of that identifier at baseline | `migrate-to-lib` — gains the worktree-sibling scan it lacks (intended, gated) | 1603 §2 | rl6 | open |
| `safe-beat.mjs:70` `recordedBeatsDir` + `:86` `beatsDir` | beats-dir; also scans `<repo>-worktrees/{_safe,_ledger,_hub}` and flips candidate order inside a linked worktree; requires an absolute path — the most complete variant, and rl1's superset is built from it | `migrate-to-lib` | 1603 §1-2 | rl6 | open |
| `safe-table.mjs:122` `beatsDir` | beats-dir; reads only the record it already resolved, requires `existsSync` | `migrate-to-lib` | 1603 §2 | rl6 | open |
| `panel-metrics.mjs:105` `beatsDir` | beats-dir; honours **no** recorded dir at all — env, then derived | `migrate-to-lib` — **gaining recorded-dir honouring is an intended behaviour change, called out and gated, never slipped in** | 1603 §2 · §8.4 (glob assigned to rl6, not pn1) | rl6 | open |
| `confer.mjs:78` `recordedBeatsDirFor` (+ `:89` `beatsDir`, call at `:106`) | beats-dir; **#43's copy** — the fix for audit §3.1, where the call existed with nothing behind it | `justified-in-place` for now — justification already written at `:74-77`; ca1 ports it to the lib as a follow-on on its own integration branch | 1603 §3 · confer 2026-09-09-0035 (#43 lands as-is, priced) · §8.4 (`confer.mjs` stays with confer-adapter) | ca1 (port); rl6 records the outcome here | open |
| `threadmill-panel.mjs:216` `beatsDirFor` | a **different** derivation — read-both discovery across both roots, not recorded-dir resolution | `justified-in-place` is the likely outcome; peer-owned, so rl6 threads and records rather than edits | 1603 §3 | plan-panel adopts or justifies; rl6 records the outcome here | open |
| `safe-write.mjs:431` `beatsDir` | beats-dir; reads only `runInfo.root` | `migrate-to-lib` **or** `justified-in-place` — narrower contract by design, so it must be kept explicitly via the lib's options object if it migrates | 1603 (variant list) | rl2, with rl6 recording the outcome here | open |

---

## 5. Enforcement — why the static audit is necessary and not sufficient

`safe-selftest.mjs`'s **S92b** (*"audit: no `bin/*.mjs` calls a helper it neither defines nor
imports"*) is the repo's existing safety net, and it is a good one: it is exactly what would have
caught audit §3.1, where `confer.mjs` called `recordedBeatsDirFor` with nothing behind it and every
invocation without `SAFE_BEATS_DIR`/`LEDGER_BEATS_DIR` died on a `ReferenceError`. It is also
deliberately non-vacuous — it asserts it judged a large population of call sites, and it harvests its
globals list from `globalThis` at runtime rather than hardcoding one.

**It is blind to the failure this document is actually about.** S92b sees a *missing* binding. It
cannot see a binding that is **present and wrong** — which is audit §3.5, `bootstrap-agents.mjs:56`
returning `".ledger"` while the resolver it claims to mirror hard-errors. Every symbol resolves; the
semantics diverged. No static undefined-symbol audit will ever catch that, so the audit stays **and**
a behavioural gate on the shared derivation is required. Neither replaces the other.

**A second, verified blind spot, recorded here so the next gate does not inherit it:** S92b
enumerates its file set with `fs.readdirSync(BIN).filter((n) => n.endsWith(".mjs"))` — **non-recursive**.
`bin/lib/**` is therefore invisible to it. The moment the lib exists, the repo's stated safety net
stops covering the code the whole policy moves work *into*.

### 5.1 The assertions this document specifies

Specified here, **landed elsewhere.** `safe-selftest.mjs` is a shared append-only surface in this run
under decision **1802** (`per-area-scenario-blocks`), and an assertion belongs beside the change that
makes it pass — so these are the contract for the milestone that lands the lib, not a change this
document ships.

- **A — import shape.** Every relative import specifier in `skills/threadmill/bin/*.mjs` resolves
  under `./lib/`. The §3.4 exception list is **data inside the assertion**, not a comment beside it,
  so removing an edge from the list is what retires it and an unlisted new edge fails immediately.
- **B — lib inertness.** Nothing under `bin/lib/**` matches `process.exit`, `process.argv`,
  `console.` or a shebang. This is §2 made mechanical.
- **C — scan scope.** The undefined-symbol audit's file set includes `bin/lib/**` — recursive, not
  top-level. This closes the blind spot above.
- **D — behavioural parity.** The shared derivation's consumers agree: every bin resolves the same
  beats dir from the main clone, from a linked worktree and from a run's coordination worktree. The
  invariant is **one beats dir per run, never one per worktree** — fragmenting it is what made working
  agents classify DEAD. This is the class-level gate, and it is the half S92b structurally cannot be.

**Assert `0 FAIL`; never assert a hardcoded scenario count.** Counts in this repo have been wrong
more than once, and several milestones add scenarios to the same harness.

---

## 6. Deciding where a new helper goes

Answerable from this document alone. No PR, no precedent hunt.

1. **Does exactly one bin need it?** → Keep it in that bin. Nothing else applies.
2. **Do two or more bins need it, or one bin plus a CLI face?** → It goes in `bin/lib/`, inert per §2.
   Import it from `./lib/`.
   **Never copy it into the second bin. Never import it from the first bin.**
3. **Does it need argv, an exit status, or stderr?** → Those belong to an entrypoint. The lib returns
   the decision *and its reasoning* (which tier decided, which candidate matched, the verbatim hint);
   a bin — a new one, or an existing one — turns that into argv parsing, printing and exiting.
   `safe-resolve.mjs` over the record-location lib is the shape.
4. **Does the helper `die()`, `process.exit`, or print today?** → It can still move. Strip the
   termination and the printing; the lib throws or returns, and the calling bin decides that this is
   fatal. This is the standard blocker (§4.2, `safe-ownership.mjs:106`) and it is a refactor, not an
   exemption.
5. **Is the helper the ownership predicate, or any other predicate a locked decision has declared a
   single source for?** → §3. It may not be copied under any circumstances; the lib is the only legal
   way to share it, and until the lib exists the named exception in §3.4 governs — which means the
   edge is *listed*, not merely tolerated.
6. **Do you just need the other bin's whole behaviour?** → Spawn it (§1.2). Pass what it needs
   explicitly rather than relying on inherited environment, the way `safe-beat.mjs` passes
   `SAFE_BEATS_DIR` to `panel-metrics.mjs`.
7. **Can you satisfy neither §1 nor a locked decision?** → Stop and open a confer. Do not resolve it
   by picking the newer rule, and do not resolve it with a copy (§3.2, §3.3).

### 4.4 Landed dispositions — the outcome record

`rl6` executed §4.2 and §4.3 and produced the rows below. It could not write them here: this
document is `wc3`'s file and §4.0 forbids a non-owner from marking a site settled. `wc3` had
already been collected when `rl6` finished, so the **orchestrator transcribed them verbatim at
collection time** — the same hand-off shape the `/code-review` finisher assigned for `pn2`'s
assertions. That was transcription, not judgement: every `settled` `rl6` wrote is a file `rl6` owns,
and every peer-owned site was left `open` exactly as `rl6` left it. Source of record:
`.safe/threads/2026-09-09-2146-rl6-asks-wc3-beats-dir-dispositions.md`.

**Rows below carry a `cb4` correction note where the tree moved after `rl6` wrote them.** `rl6`
described each site honestly against the tree it had; `fc2` and `ca1` then changed two of those
implementations and retired a third's symbol, which left settled rows describing code that no longer
exists — the one failure mode a disposition table cannot survive, since its whole purpose is to say
what was migrated and what was justified in place. A correction note changes **what a row
describes**, never what it decided: no direction is flipped by re-argument, every `decided by` and
`accountable` stands, and the only `status` `cb4` moved is `confer.mjs`'s — a file `cb4` owns, whose
port `fc1` had already landed.

**Rows below carry a `cs11` note where `cs8` (run `clear-the-shelf`) then landed or renamed a site**
— the same rule, and a `status` moves only where `cs8`'s commit is collected on the run branch: an
outcome recorded, never re-decided. The last two subsections record the two helpers `cs8` settled
and the two libs `cs13` extracted, none of which §4.1–§4.3 ever inventoried.

**No default was flipped.** Every §4.2/§4.3 direction held; the deltas are additive and each is
named in its own `evidence` cell.

#### The ownership predicate (§4.1)

| site | derivation | disposition | decided by | accountable | status | evidence |
|---|---|---|---|---|---|---|
| `safe-ownership.mjs` — `classify`, `archiveTargets`, `sanitizeBaseBranch`, `COORD_WORKTREE_BASES` | ownership predicate | `migrate-to-lib` | **1504** (rl6 owns the move) · §3.1's arrangement · 1001 preserved | rl6 | **settled** | Moved verbatim to `bin/lib/ownership.mjs`; `safe-ownership.mjs` is now argv + printing + exit status only. ONE commit for both files: a commit in which the lib and the bin both carried a live classifier would itself be the two-implementations state 1001 forbids, so there is no such commit. `COORD_WORKTREE_BASES` is now DERIVED from `record-location.mjs`'s `COORDINATION_WORKTREE_NAMES` rather than re-declared — decision 1702 names that duplication. Inert per §2: `rg -n 'process\.exit|process\.argv|console\.\|^#!' bin/lib/` returns nothing, mode 0644, no shebang. |

#### The record-dir resolver (§4.2)

**The check the first two rows answer to, so a reader never has to take them on trust** (the
third row, `cs8`'s rename, carries its own). Each names `resolveRecordLocation` as what its site
resolves through *today*; where `probeRecordDirs` /
`probeRecordDirName` appear it is `rl6`'s superseded derivation, marked as history in the cell. Those
two predicates are **not** retired from `bin/lib/record-location.mjs` — `safe-table.mjs`,
`panel-metrics.mjs` and `safe-write.mjs` still use them for the one question they answer — they are
retired *from these two sites*. On `main` (`c757897c`):

```
rg -n 'probeRecordDirs\(|probeRecordDirName\(|resolveRecordLocation\(' \
   skills/threadmill/bin/safe-ownership.mjs skills/threadmill/bin/scr-audit.mjs
```

returns three lines and every one of them is `resolveRecordLocation(` — `safe-ownership.mjs:93` and
`scr-audit.mjs:419` are the two calls, `safe-ownership.mjs:80` is the comment above its call
explaining the move — and **no call to either probe**.

| site | disposition | accountable | status | evidence |
|---|---|---|---|---|
| `safe-ownership.mjs` `resolveSafeDir` — cited `:106` by `rl6`, at `:90` on `main` (`c757897c`) | `migrate-to-lib` | rl6 | **settled** | **Description corrected by `cb4`; the disposition, its direction and its accountable milestone are `rl6`'s and are unchanged.** WHAT IT RESOLVES THROUGH TODAY: **`resolveRecordLocation({ intent: "read" })`** — decision 1601's whole ladder. `rl6` landed the site on `probeRecordDirs` + `probeRecordDirName`, which answer one question only (which record dirs are on disk, and which one does read-both prefer); that left the bin honouring neither `field.yml safe.dir` (tier 3) nor the intent contract, so it resolved a legacy `.ledger/` record and classified it in SILENCE — the gap S93 recorded as a `loud: false` row and backlog `20260910-0100` filed. `fc2` closed both halves at the site, and the bin is now LOUD: `safe-ownership.mjs:111` prints the lib's `legacy-record` warning with the verbatim migrate hint. UNCHANGED FROM `rl6`'s ROW: the `die()` stayed in the bin (§2 rule 2 — the die becomes the caller's) and BOTH refusal strings are byte-for-byte today's — the `.safe`/`.ledger` pair keeps `(half-migrated) — resolve manually (or point --safe-root at the intended one)`, the `.ledger`/`.agents-hub` pair keeps its shorter sentence without the parenthetical. Gate at `rl6`'s landing: safe-selftest 94/94, 0 FAIL (S68 is the 1001 matrix); panel-selftest 43/43. Gate on `main` today: safe-selftest 112/112, panel-selftest 78, 0 FAIL. |
| `scr-audit.mjs` `resolveSafeDirName` — cited `:390` by `rl6`; **that symbol no longer exists**, and the site is `RECORD_IO` (`:411`) + `resolveRecordAt` (`:418`) + `announce` (`:432`) on `main` (`c757897c`) | `migrate-to-lib` | rl6 | **settled** | **Description corrected by `cb4`; the disposition, its direction and its accountable milestone are `rl6`'s and are unchanged.** Same correction as the row above and for the same reason: `resolveRecordAt` calls **`resolveRecordLocation({ intent: "read" })`**, not the retired probe pair, and `announce()` supplies the caller's half of the intent contract — it prints the lib's `legacy-record` warning, with this bin's prefix, **only for the candidate that WON**, because a warning about a root the audit then walked past is noise. The bin also now reads `field.yml safe.dir` ONCE (`readDeclaration`, which spawns `field-config.mjs`) and reuses it across up to four candidate roots. UNCHANGED FROM `rl6`'s ROW, and still visible lines of code rather than silent omissions, per §4.2's closing rule: (a) `.agents-hub` is masked off — in `RECORD_IO` now, but the reason is `rl6`'s: this bin has only ever recognised `.safe`/`.ledger`, and widening it would make the sibling-worktree loop select a legacy record it has never selected; (b) the probe's `exists` seam is bound to this bin's `isDir`, because `resolveSafe()` walks candidate worktrees where a stray FILE named `.safe` must not count. `die()` keeps its message including the root, which is what names WHICH candidate is half-migrated. `rl6` recorded "no behaviour change" and that is **no longer true** — honouring the declaration and announcing a legacy record are both behaviour, both gated (S93/S93b). Gate at `rl6`'s landing and on `main` today: `scr-audit --selftest` 34 PASS, 0 FAIL. |
| `safe-write.mjs` `resolveSafeDir` — cited `:738` in §4.2; **that name no longer exists in this bin**: `cs8` renamed the site `resolveWriteRecordDirName` (`7b2dc30`, run `clear-the-shelf`) | `migrate-to-lib` | rl2 adopted (`db09939`); `cs8` renamed; cs11 records | **settled** | **Row added by `cs11` under §4's retired-symbol rule; it records outcomes that already landed.** The direction was met by `rl2`: the site resolves through **`resolveRecordLocation({ intent: "write" \| "migrate" })`** — decision 1601's whole ladder — and keeps only this bin's words and its `existsSync` post-condition. What `cs8` found (backlog `20260812-0100`, which had filed "`resolveSafeDir` defined twice") is ONE NAME FOR TWO INTENTS, not two definitions: this site and `safe-ownership.mjs`'s public export are both ~20-line intent-scoped loudness wrappers over the one lib definition — write\|migrate from the caller's cwd with a `safe-write: ` prefix and a post-condition, versus read from the classified checkout with its own half-migrated sentences — and they cannot be collapsed, nor can their printing move into the lib (§2 rule 2). So the fix was the name: this local, single-call-site wrapper took the intent-bearing name and exactly one `resolveSafeDir` is left in the tree, the public export (this table's first row). Check: `rg -n 'function resolveSafeDir|resolveRecordLocation\(|resolveWriteRecordDirName\(' skills/threadmill/bin/safe-write.mjs skills/threadmill/bin/safe-ownership.mjs` finds one `function resolveSafeDir` — the export, in `safe-ownership.mjs` — and in `safe-write.mjs` exactly one `resolveRecordLocation(` call, inside `resolveWriteRecordDirName`. Behaviour-neutral; the rationale is written above the function. |

#### The beats-dir derivation (§4.3)

| site | disposition | accountable | status | evidence |
|---|---|---|---|---|
| `safe-run.mjs` `beatsDir` + `recordedBeatsDirFor` | `migrate-to-lib` | rl6 | **settled** | GAINED the worktree-sibling scan, as §4.3 anticipated. **Plus one delta the table's wording does not carry: a RELATIVE `local_beats_dir` is now rejected** rather than resolved against the process cwd — the union requires absolute (safe-beat's and safe-write's contract). A relative value resolved per-cwd is the fragmentation bug in miniature: safe-run and safe-beat would split one run's beats. Recorded here rather than left silent. Measured: on the pre-migration tree safe-run misses the record from the main clone and from a Peasant worktree, and NOT from the coordination worktree — which is exactly the shape of the missing sibling scan. |
| `safe-beat.mjs` `recordedBeatsDir` + `beatsDir` | `migrate-to-lib` | rl6 | **settled** | Adopts the lib DEFAULTS with no options object — the lib's superset was built from this variant, so the contract is unchanged byte-for-byte. Local `git`/`readJSON`/`realpath` helpers and the `node:os` import went with the derivation they served. |
| `safe-table.mjs` `beatsDir` | `migrate-to-lib` | rl6 | **settled** | No behaviour change, and the narrowing is explicit: `roots`/`dirNames` name the record `resolveSafe()` ALREADY picked (letting the lib re-scan could resolve a different record than the one whose rows are being rendered), `requireExists: true` (the reader's deliberate asymmetry with the writer), `requireAbsolute: false` (today's reader accepts any existing value). `top`/`mainCloneDir` are passed in so the lib does not re-spawn git. |
| `panel-metrics.mjs` `beatsDir` | `migrate-to-lib` | rl6 | **settled** | GAINED recorded-dir honouring, exactly as §4.3 gates it. Scope of the change, measured: invisible on the per-beat path, because `safe-beat` spawns this bin with `SAFE_BEATS_DIR` passed explicitly and env still wins outright; REAL for a direct `--report`/`--series` from an agent or the panel server, which previously wrote and read the context-fill sparkline in a directory beside the one holding that run's beats. On the pre-migration tree it misses the record from all three checkouts. |
| `confer.mjs` `recordedBeatsDirFor` — **that copy no longer exists**; the site is `beatsDir()` over the lib's `resolveBeatsDir` | `migrate-to-lib` | ca1 accountable, `fc1` landed it (PR #47); cb4 records | **settled** | **Row corrected by `cb4`, which OWNS `confer.mjs`. This records an outcome that already landed; it does not re-decide one.** `rl6` recorded the site `justified-in-place` / open because §4.0 forbids marking a peer's file settled, and threaded the adoption to `ca1` (`2026-09-09-2147`). **`ca1` never landed it; `fc1` did**, a run later — `c2ea5ab` on `fc1/confer-adapter-truth`, merged in PR #47 (`finish-the-class`). Backlog `20260909-0300` names `fc1` correctly and this table did not. The port deleted #43's local `recordedBeatsDirFor` and `beatsDir()` now delegates to `bin/lib/beats-dir.mjs`, **discharging §3.4's expiring exception for this site** (backlog `20260909-0300`). THE DELTA AGAINST `rl6`'s RECOMMENDATION, kept explicit because §4.3 requires each site to say what it gained or lost: `fc1` passed `roots: [top, mainCloneDir]` and `requireAbsolute: false` instead of taking the union DEFAULTS, so confer did **not** gain safe-beat's `<repo>-worktrees/{_safe,_ledger,_hub}` scan nor the rejection of a relative `local_beats_dir` that `safe-run.mjs` gained above. A port, not a smuggled behaviour change, and the narrowing is written at the call site rather than inherited by omission. `cb4` then added §4.2's intent contract beside it: `beatsDir()` resolves `resolveRecordLocation({ intent: "read", declaration: false })` over confer's OWN `[top, mainCloneDir]` order — not `beatsRecordRoots`, which would name a record this tier never consulted — and prints the lib's `legacy-record` warning as `confer: …`, the sentence agreed with `cb1` for `safe-run.mjs` (thread `2026-09-10-2151`). The `:74-77` justification §4.0 used to cite is therefore gone; it became the port note. |
| `threadmill-panel.mjs` `beatsDirFor` | `justified-in-place` likely | plan-panel; rl6 records | **open** | Unmeasured by rl6 by design — it is a different derivation (read-both discovery across both roots, not recorded-dir resolution) and peer-owned. Adoption-or-justification request threaded to pn1. |
| `safe-write.mjs` `beatsDir` — cited `:431` by `rl6` | `migrate-to-lib` | rl2 accountable, `cs8` landed it (`7b2dc30`, run `clear-the-shelf`); cs11 records | **settled** | **Row corrected by `cs11`, which owns this document in that run. This records an outcome that already landed; it does not re-decide one.** `rl6` recommended `migrate-to-lib` with the narrower contract passed explicitly — `resolveBeatsDir({ roots: [path.dirname(runInfo.root)], dirNames: [path.basename(runInfo.root)] })`, the union default for `requireAbsolute` — and that is exactly what `cs8` landed for backlog `20260812-0100` ("one definition each"), collected at `ab7ac82`: `beatsDir()` now delegates to `bin/lib/beats-dir.mjs` with those options written at the call site, and hands the lib `cwd`/`top`/`mainCloneDir` so it never re-spawns git. With no record at all (`runInfo.root === null`) the roots list is empty and the lib derives — the old `recordedBeatsDir() → null` path, byte for byte. NO behaviour change, and none was wanted: `S106-cs8` pins that this bin and `safe-beat` resolve the same tier (env, then the run's recorded dir, then derived), and `S88(C)` still passes. |

**The one site that remains `open` is `threadmill-panel.mjs` `beatsDirFor`** (adoption requested of
`pn1`) — still carrying its own derivation on the `clear-the-shelf` run branch after `cs8`, verified
by `cs11` (no `resolveBeatsDir` / `beats-dir.mjs` reference in the file). `confer.mjs` and
`safe-write.mjs` were the other two and are no longer open: `fc1` landed `confer.mjs`'s port at
`c2ea5ab` (PR #47), `cs8` landed `safe-write.mjs`'s at `7b2dc30`. §3.4's exception is therefore
**discharged for the ownership predicate** — the three import edges now resolve to one
implementation — **discharged for `confer.mjs` and `safe-write.mjs`**, and **still standing** for
that one beats-dir site.

#### Beyond §4.1–§4.3 — `cs8`'s consolidation (run `clear-the-shelf`)

Backlog `20260812-0100` ("one definition each") named two more duplicated helpers that none of the
sections above inventories. `cs8` settled both; `cs11` records them here because they are the same
copy-versus-import question this document exists to answer.

| site | disposition | accountable | status | evidence |
|---|---|---|---|---|
| the `.agent-session.md` identity parse (`agent-id:`) — hand-written in `safe-write.mjs` (the sender), `scr-audit.mjs` (the audited agent), `lib/ownership.mjs` (rule 5's predicate) and `threadmill-panel.mjs` (its ownership mirror) | `migrate-to-lib` — a new inert lib, `bin/lib/session-id.mjs` | cs8; `cs12` the panel's site | **settled** | The FILE PARSE is shared; the precedence LADDERS above it are not, on purpose — `ownership.mjs` classifies a checkout and may not consult `AGENT_ID`, so the lib offers the ladder separately, and each caller keeps its own "no id" sentinel (`""` for safe-write, `null` for scr-audit). `S105-cs8` pins one definition and its askers. **The exception `cs8` wrote is closed:** `threadmill-panel.mjs` carried a FOURTH copy that `cs8` did not own, so `S105-cs8` named it as an exemption built to fail once the panel adopted the lib; `cs12` moved the panel's `classifyOwnershipMirror` onto `session-id.mjs` and removed the exemption in the same commit (`8f13641`, backlog `20260911-0720`). |
| `panel-config.mjs`'s knob registry beside `field-config.mjs`'s `SCHEMA` — two descriptions of one `field.yml` | `justified-in-place`: **the parity gate is the single source** | cs8 | **settled** | Removing the registry was weighed and refused for properties of the bin, not taste: it is stdlib-only and standalone by contract (the panel server spawns it per Config-UI request, so importing or spawning `field-config.mjs` would couple every request to a second bin); it carries UI-only data `field-config` has nowhere to hold (`basic`, tooltip help) and one deliberate CLI difference (`--get` on an absent path answers null, exit 0). The measured drift (12 knobs, both directions) can no longer land green: `panel-config.mjs --selftest` is one of the aggregate's five harnesses, and `S110-cs8` proves the gate on copies of the real bins — a knob on one surface fails, the same knob on both passes. **Adding a knob is two rows, one per surface, in one commit** — the rule is written in `panel-config.mjs`'s header. Nothing here imports an entrypoint, so §1 is untouched; the row records why the second description is kept rather than derived. |

#### Beyond §4.1–§4.3 — `cs13`'s two new libs (run `clear-the-shelf`)

Two more derivations got a `bin/lib/` home in the same run, each for a ticket that met the copies (or
the missing owner) in practice. `cs14` records them here. Both are §6 rule 2 applied — two or more
bins needed the thing — and both are inert per §2 (`S99` imports every `bin/lib` module and asserts
it exits 0 and touches nothing).

| site | disposition | accountable | status | evidence |
|---|---|---|---|---|
| the fast-lane wire — the `inbox-<id>.md` line shape, its FNV-1a ack hash and the append — hand-written in `safe-write.mjs` (the `--broadcast-save` fan), `threadmill-panel.mjs` (chat send and the save baton) and, since `cs9`, `panel-metrics.mjs` (the context-fill auto-nudge) | `migrate-to-lib` — a new inert lib, `bin/lib/fast-lane.mjs` (`fastLaneHash`, `fastLaneLine`, `appendFastLane`, and the command-first text `fastLaneCommand`) | cs13 | **settled** | Backlog `20260911-0900`: three copies, each with its own hash and a "kept in lockstep" comment. Only the WIRE moved (`cfda7bd`, then one commit per caller): each caller keeps its own reason to write, its own directory resolution and its own return shape — safe-write wants the bare hash or null, the panel refuses `broadcast` (the fan-out wire's job, not one inbox file). The hash recipe is FROZEN, because acks already on disk reference it: same seed, same prime, UTF-16 code units via `charCodeAt`. `S119-cs13` pins it with published FNV-1a vectors plus two non-ASCII ones. `appendFastLane` never throws — the thread (or the metrics series) is the durable record, so a failed beat-tier write comes back as `{ok: false}` and never fails the operation that asked for it. |
| which checkout a member's local mirrors live in — `.agent-beacon.local.json` and `.agent-resume.local.json` — resolved against the bare cwd by `safe-beat.mjs` and `safe-run.mjs` (the writers), `panel-metrics.mjs` (a direct `--report`/`--get`) and `safe-write.mjs` (the `--beacon` fold and the lock snapshot, the readers) | `migrate-to-lib` — a new inert lib, `bin/lib/beacon-mirror.mjs` (`mirrorPath`) | cs13; `cs14` the last two writers | **settled** | Backlog `20260911-0915`: an in-session member's Bash cwd resets to the session's checkout, so its beats rewrote THAT checkout's mirror while its own went stale. The rule is the lib's, first match wins — an explicit `BEACON_FILE`/`RESUME_FILE`; else the worktree the LIVE record names for `<id>`, when the cwd is outside it; else REFUSED, when the cwd's checkout declares another member; else the cwd. The last rung is deliberate, not a gap: single-agent checkouts, selftest fixtures and the session hook record no worktree, and refusing there would take the mirror away from every run that never stamped one. `S120-cs13` pins the rule; `safe-beat` hands the resolved file to its `panel-metrics` child as `BEACON_FILE`, so the per-beat metrics write follows it without a second lookup. **The last two writers moved in the same run** (`cs14`, backlog `20260911-1320`, pinned by `S120b-cs14`): `safe-run.mjs` and a DIRECT `panel-metrics.mjs --report`/`--get` ask the lib too. Two choices are written at those sites rather than inherited: with no id named (no `AGENT_ID`; for panel-metrics no `--id` either) there is nothing to key a redirect on and the cwd answers, as before; and a refused `--report` still lands its series point but does NOT fall through to writing the agent file directly — whether a refused mirror may is left to its own decision. |
