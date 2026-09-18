# The `traktor` removal record

**Status:** the record of a completed removal, not of survivors. Written by milestone `rr2`
(comprehensive-repair, 2026-08-11) as a functional-compat ALLOWLIST — the register of what the
rebrand deliberately left behind and why — and **retired into this shape by `tz1`
(traktor-zero, 2026-09-12)**, when the operator asked for the old name to go everywhere and the last
permanent entry on the list stopped being permanent. It keeps the old word in its own name because
its subject IS the removed name: entry 11 below is that rule, and this file is an instance of it.

It is still worth reading, for two reasons. It is the only account of HOW the removal was done and
what each stage cost; and the machine-facing remainder in entries 2-10 is the worklist the wave-2
milestones (`tz2`, `tz3`) work from — a shrinking set, and nothing on it is an entrance.

Sibling of `docs/ledger-purge-allowlist.md`, which does the same job for the record's own rename
(`.ledger/` → `.safe/`) and is still a live allowlist; the two eradications were kept in separate
milestones on purpose, because one diff carrying both would be unreviewable.

The orchestrator this toolchain is built around was renamed **Traktor → Threadmill**. rr0 laid the
read-both substrate, rr1 renamed what the bins WRITE, and this milestone swept the live PROSE. It
did not reach zero, and it was never meant to: a set of occurrences are **load-bearing**, and
deleting them would break real repos, real running sessions, or real muscle memory.

**The rule of thumb is rd2a's, unchanged:** the word may survive where the CODE MUST STILL RECOGNIZE
the old name. It may not survive where the DOCS TEACH it. Reads stay, instructions go.

**One addition rd2a did not need — and the one the operator later took back.** For `ledger` the
compat was all machine-facing. For `traktor` there was a second class rd2a's rule did not cover,
and it was marked permanent: the **user-typed trigger phrases**. The area-R consensus
(`.safe/confer/2026-08-06-2324-area-r-rebrand-approach.md`, amendment 1 — the "R5 split") ruled that
mechanical shims die at rr5 but `/traktor-*` stays matchable **indefinitely**, because a citer sweep
can prove a repo has no callers left and cannot prove a human has no habits left. Recognized, never
advertised. That held for a month. It rested entirely on one person's habits, and in 2026-09 that
person asked — twice, plainly — for the word to go. See entry 1.

## Scope of the purge grep

```sh
git grep -il traktor -- skills/ README.md docs/feature-catalog.md
```

**50 files before, 31 after.** Out of scope (decision 1202): dated handoffs, `docs/rfcs/**`,
`docs/demo/**`, `docs/superpowers/specs/**`, `.ledger.bak/**` (decision 1203), and the committed
prior-run records. Those keep the old word verbatim on purpose — a dated record that gets
retroactively edited is no longer a record. Also untouched: `field.yml`, `field.yml.example` and
`claude-md.mjs`, which belong to rr3.

## The allowlist

> **Before you close an entry, read this.** The one closure on this list that had to be reopened
> (entry 5) was justified by an inventory of a SINGLE machine — the operator's. **Evidence for
> removing a shipped back-compat READ must come from the shipped surface, not from one checkout.**
> This toolchain installs onto other people's machines through `install.sh` and the plugin
> marketplace; "nothing here carries it" is a statement about here. When you cannot survey the
> shipped surface, keep the read and make it one-way — detected, converted, gone — rather than
> deleting it.

### 1. Trigger phrases in SKILL.md frontmatter `description:` — **REMOVED (`tz1`, 2026-09-12)**

This was the one entry marked permanent. It is now empty. The phrases that stood here —
`"/traktor"`, `"/traktor-resume"`, `"/traktor-report"`, `"/traktor-confer"`,
`"/traktor-parallel-planning"`, `"/traktor-pp"`, `"/traktor-save"`, `"/traktor-scr"`,
`"/traktor-uninstall"`, `"be the traktor"`, `"uninstall traktor"`, `"turn traktor off"`,
`"remove the traktor instruction"`, and the Polish `"przygotuj plan dla traktora"`,
`"odinstaluj traktora"`, `"wyłącz traktora"`, `"usuń instrukcję traktora"` — are gone from all seven
canonical `description:` fields. Every OTHER trigger each description carried, and the meaning of
each description, are untouched: phrases were deleted, nothing was rewritten.

**Why the permanent entry stopped being permanent.** Its whole argument was asymmetric evidence — a
citer sweep can prove no repo calls a phrase, and cannot prove a human has no habits. The human whose
habits it protected asked for the removal. By then the phrases were also the last surface answering
to the old name: rr5 deleted the repo's `traktor*` symlinks, cs11 stopped the installers re-creating
them, and the four dangling farm entries went on the operator's decision (see *The farm closes*). A
phrase in a description with no command behind it is matched by the model and by nothing else.

**S90 was inverted in the same milestone**, because otherwise the removal could not pass its own
gate: the case used to FAIL when a canonical skill lost a trigger. It now fails if any SKILL.md
frontmatter — canonical or generated mirror — carries the old name at all, with exactly one allowed
literal (`TRAKTOR-META`, entry 5). Its non-vacuity discipline was strengthened at the same time,
because an absence assertion passes on an empty set where the old presence assertion could only fail.

Descriptive PROSE in the same `description:` field was never protected — "revive a Traktor run"
became "revive a Threadmill run" at rr2. That was the identical line rd2a drew for `ledger`; the
activation strings outlived it by a month and have now followed it.

The 11 short aliases under `skills/t-*` and `skills/threadmill-{r,c}` never carried these phrases —
their descriptions are minted by `_aliases/generate-aliases.mjs` and only ever named the short forms.
S90 keeps the canonical/mirror partition anyway, because the counts it feeds are what stop the
inverted assertion from passing on an empty tree.

### 2. The dual-key orchestrator identity (rr0, decision 1503) — **CLOSED (`tz3`, 2026-09-12)**

> `ORCH_LEGACY`, the legacy-key read and `--run --migrate-orch-key` are gone from `safe-write.mjs`,
> and `legacyOnlyRun` from `safe-table.mjs`. A pre-rebrand record is still REFUSED rather than
> misread — by SHAPE now (an orchestrator-shaped block under a key that is not `threadmill:`), which
> is the one property that had to survive: reading such a record as "no orchestrator" would let a
> fold adopt a run it does not own. The run mirror on this machine was migrated; the `.traktor-run.local.json`
> name was already neither read nor gitignored.


`safe-write.mjs` carries `ORCH_LEGACY = "traktor"` and routes every comparison through
`isOrchestrator()`; `run.json` is written with a `threadmill:` block **and** a `traktor:` alias copy
in one commit by one writer; readers (`safe-table.mjs`, `threadmill-panel.mjs`,
`panel/dashboard.js`) take `threadmill ?? traktor`; the run mirror is read from both
`.threadmill-run.local.json` and `.traktor-run.local.json`.

This is the entry with the sharpest teeth. rr0's own first cut wrote only `traktor:` while the code
preferred `threadmill:` — the mismatch passed the CAS and let a second machine take over a live run.
The alias dies at rr5, **after** this run itself (a legacy-key consumer) has ended.

### 3. The orchestrator's beat file, READ from both names — **CLOSED (`tz3`, 2026-09-12)**

> The legacy `traktor.jsonl` on this machine was merged into `threadmill.jsonl` and the read-both
> deleted. The by-name refusal went with the constant that spelled it — `safe-beat.mjs` has no
> pre-rebrand branch left. Cost, named in the bin's own header: a session still exporting the old id
> writes its beats under that id like any other agent instead of being told. It is not counted as the
> orchestrator either, and the git tier still refuses it outright.


**The write half closed** (cs7, backlog `20260812-0200`). This entry used to record that
`safe-beat.mjs` wrote `threadmill.jsonl` under either spelling — that `safe-beat.mjs traktor …` and
`safe-beat.mjs threadmill …` were one identity, one file. They are not any more: `safe-beat.mjs`
now REFUSES the legacy spelling from both id sources (positional and `AGENT_ID`), in the same
message shape `safe-write.mjs`'s `rejectLegacyOrch` uses. The tolerance was worse than either
alternative — safe-write hard-errors on `AGENT_ID=traktor`, so a session left on the dead spelling
kept a FRESH beat file, meaning the panel read a live orchestrator, while every git-tier write that
same session attempted died.

**The READ half is untouched and stays**, which is why this entry survives at all: `--check-threadmill`
reads `threadmill.jsonl` AND a legacy `traktor.jsonl` and takes the newest signal across both, so a run
already appending to `traktor.jsonl` when the rename landed keeps its history instead of reading as
suddenly dead. (`--check-traktor` itself is gone — it falls into `die("unknown arg")`, exit 2; the
silent-alias sentence that stood here was falsified by rr5 and corrected by cs6.) S87 pins both
halves: the refusal and the read-both.

### 4. `T_traktor_dead` / top-level `traktor:` — legacy SPELLINGS — **ENV HALF CLOSED (`tz3`)**

> rr5 deleted the field.yml key aliases. `tz3` deleted the last read of the old spellings anywhere:
> the `SAFE_TRAKTOR_DEAD_MIN` / `LEDGER_TRAKTOR_DEAD_MIN` / `HUB_TRAKTOR_DEAD_MIN` env fallbacks in
> `safe-write.mjs` and `safe-beat.mjs`. None was exported anywhere on the machine; an old export now
> silently runs the default 15, the same trade rr5 made for the keys. What SURVIVES is the prose
> warning in `references/field-yml-schema.md` and the S91 fixture that is its executable half —
> see *What tz3 left standing* at the end of this document.

**Superseded by rr3, which moved them.** `field.yml` now carries a top-level `threadmill:` block and
`multi_agent.timeouts.T_threadmill_dead`; `field-config.mjs`'s schema registers the canonical
spelling ONLY, carrying `legacy_path` to name what it replaced; and both config bins
(`field-config.mjs`, `panel-config.mjs`) resolve EITHER spelling against whichever the file actually
carries, canonical first. `safe-table.mjs` has done the same since rr1.

So the old names survive here purely as READ paths, for the field.yml files already on disk — which
is every one of them, since nothing rewrites a user's profile on upgrade. They live in
`LEGACY_ALIASES` in the two config bins, in `safe-table.mjs`'s `THRESHOLD_ALIASES`, and in S91's
fixtures, which BUILD a pre-rename profile and assert both spellings resolve to one knob — including
the case that matters most, a file carrying BOTH, where the canonical line must win on read *and* on
write so the alias can never become a second, drifting truth.

Prose that merely *cites* the threshold is a different class and no longer protected: the schema
reference now teaches `T_threadmill_dead`. A handful of descriptive mentions in
`references/safe-protocol.md`, `references/peasant-comms.md`, `docs/feature-catalog.md`, the
resume/report SKILL.mds and a `safe-write.mjs` comment still spell it the old way; they are harmless
(the key they name still resolves) and are routed to the finisher sweep. rr5 deletes the alias maps
and S91 with them.

### 4b. Scratchpad-directory prefix detection — **CLOSED (`tz3`, 2026-09-12)**

> No `traktor-*` scratchpad existed in any temp root on the machine, so the prefix recognized
> nothing. One minted under it would now simply not be swept — what an unrecognised prefix has
> always meant there.


`scr-audit.mjs` sweeps `$TMPDIR` for agent scratchpads and matches
`/^(claude|scratch|traktor|threadmill)/i`. A scratchpad minted before the rename is still named
`traktor-<id>-<hash>` and would otherwise stop being audited — the same read-both shape as the beat
file. Documentation of the naming convention names `threadmill-…` only.

### 5. `TRAKTOR-META` — the pre-rebrand CLAUDE.md marker stem — **REOPENED as a MIGRATION READ (`tz8`, 2026-09-16)**

> `tz3` closed it, and `tz8` reopened it four days later — the only entry on this list that came
> back, and the reason it did is the single most useful thing on the page. See *The one closure
> that was wrong* at the bottom.

> ~~CLOSED (`tz3`, 2026-09-12):~~ No CLAUDE.md on the machine carried a pre-rebrand block (the
> global file carries a canonical decline sentinel), so detection retired and `threadmill-uninstall`
> gained the honest fallback instead: such a block is plain Markdown, two fence lines, deleted by
> hand. `OPEN_MARKER` also lost its trailing `(legacy /traktor* still works)` — `tz1` had made it
> false — and S90's third half now pins the SKILL.md rendering against the part of the marker that
> is load-bearing. **The `OPEN_MARKER` half of that stands. The detection half did not.**


New installs write `THREADMILL-META v1`; detection and uninstall match **both** stems so a block
installed before the rebrand is still found and removable (`claude-md.mjs`, S54b). Prose names
THREADMILL-META first and the legacy stem second, as the thing being *detected*.

**`threadmill/SKILL.md` quotes the marker block verbatim**, so a rename applied to the doc and not
to `claude-md.mjs` would make the runbook describe a block nothing writes. S90's third half pins the
two to one literal. Until `tz3` that literal was the marker's trailing `(legacy /traktor* still
works)` — a blanket rename had turned it into "(legacy /threadmill* still works)", both false and
desynced from the code. `tz3` deleted the clause (`tz1` had already made it false) and moved the pin
onto the load-bearing half of the marker: who manages the block and how it is edited. That move
stands; `tz8` reopened only the DETECTION, and the marker the tool writes still offers no trigger.

### 6. `TRAKTOR-STALE` — the pre-rebrand attention token — **CLOSED (`tz3`, 2026-09-12)**

> It was never detected by anything: the attn column is an opaque pass-through, so the token was a
> string in four runbooks, two references and one assertion. The assertion was REPLACED rather than
> deleted — it now feeds safe-table a value no reader has ever heard of and asserts it comes back
> verbatim, which is the actual property and covers the retired token as a special case.


Emitted as `THREADMILL-STALE` now; the old token is still detected and surfaced by `safe-table.mjs`
(the attention column is an opaque pass-through) so a peasant that has not been restarted since the
rename still raises the flag. Asserted at `safe-selftest.mjs` S53's detect-both block.

### 7. `safe-selftest.mjs` — fixtures that BUILD the legacy shape — **ALL BUT ONE CLOSED (`tz3`)**

> S81/S81b/S82/S83/S87/S109 were rewritten around the post-rename contract rather than trimmed, and
> `tz3` deleted S54b with the detection it pinned. Where a case needed a "pre-rebrand" shape it now
> builds one under a neutral stand-in key, because the code matches on SHAPE and any stray key proves
> the same property.
>
> **Amended (`tz8`, 2026-09-16):** S54b is BACK — the detection it pinned was restored (entry 5), and
> the case now pins the replacement rather than the old no-op. S90 gained a fourth half, so this
> file's count is the two blocks (S91, S90) plus S54b's fixture. The bullet list below still reads as
> `tz3` left it; take the count from a fresh `git grep`, never from this page.

The largest surviving count by far (115), and nearly all of it is fixture code whose entire purpose
is to construct a pre-rebrand input and assert the toolchain does the right thing with it:

- **S81** — CAS takeover over a `traktor:`-only run.json AND a dual-key one. At rr2 it asserted the
  fold wrote both keys; since rr5 it asserts the reverse — the dual-key record is de-aliased, and a
  legacy-only one is refused, migrated, then taken over (S81b: a leftover `traktor:` block is inert).
- **S82** — `AGENT_ID`. At rr2 `--run` and `--claim` accepted either spelling; since rr5
  `threadmill` works, `traktor` is refused with a hint, and a Peasant is still refused.
- **S87** — the orchestrator beat identity and the legacy-only `traktor.jsonl` freshness read.
- **S54b** — a CLAUDE.md carrying a legacy `TRAKTOR-META v1` block is found and removable.
- The migration fixtures (`--migrate-legacy` / `--migrate-ledger`).

A purge that touched these would delete the proof that the compatibility works — and, since rr5,
the proof that the retired spellings are refused. **The orchestrator identity in rr2's spawns was
left at the legacy spelling deliberately** so that rr5, which owned removing the alias, had the
failures as its worklist; rr5 moved them to `threadmill`, and the one `agent: "traktor"` spawn left
(S82) exists to assert the refusal. rr2 removed nothing mechanical.

### 8. Internal identifiers in the Control Panel's chat tab — **HALF CLOSED (`tz2`/`tz3`, 2026-09-12)**

> `tz2` retired the wire id and `.is-*`/`.from-*` classes; `tz3` collapsed `dashboard.js`'s `ORCH_IDS`
> to one id (`ORCH_ID`) after migrating the machine's last legacy series, and `panel-selftest`'s
> legacy fixture went with it — the stopfix run now has NO orchestrator series and the meter must
> settle as honest "no data", which is a better property than the one it replaced. What SURVIVES is
> `chat.js`'s `LS_KEY_LEGACY`: a ONE-TIME localStorage migration that adopts the old key's value once
> and drops it, so a bare rename cannot silently reset every operator's read state. `tz2`'s decision,
> `tz2`'s file, and pinned by `panel-selftest`.

`chat.js` addresses the orchestrator as `"traktor"` internally (`to:`/`kind:` values, the
`.is-traktor` / `.from-traktor` classes, the `traktor-chat-viewed` localStorage key). None of it
surfaces: the tab renders the orchestrator as **"Threadmill"** through `STR.traktorTarget`, and its
own comment says so. Internal ids are rr5's to retire.

`panel-selftest.mjs` used to keep `traktor.metrics.jsonl` and a `?id=traktor` request as its
fixture — the proof that `dashboard.js`'s fallback to the legacy orchestrator id still resolved.
cs7's production-shaped fixture (`12d38b9`) moved that series onto the canonical `threadmill`, which
left the fallback (`dashboard.js`'s `ORCH_IDS`) driven by no fixture until cs13 gave it one again
(`8b1ba4f`, backlog `20260911-0906`, closed as *keep the read-both, with a fixture*): the stopped
fixture run now carries a legacy `traktor` series written by the real `panel-metrics`, and
`ensureOrchFill` — sliced from the served file — must answer a run with a canonical series by
`threadmill` and the stopped run, whose only orchestrator series is the legacy one, by `traktor`.
Deleting the legacy id from `ORCH_IDS` turns the suite red.

### 9. `--traktor` / `--glow-traktor` — CSS token aliases — **CLOSED (`tz2`, 2026-09-12)**

`--brand` and `--glow-brand` are canonical, and **every reference in `styles.css` and the five
feature JS files now uses them.** The two alias declarations stay so a stale or out-of-tree
`var(--traktor)` still resolves; nothing in the tree points at them any more. `.traktor-ic` (a rule
with no user anywhere in the repo) became `.brand-ic`.

### 10. `traktor-panel.mjs` — the deprecated entrypoint shim

An 8-line shim that printed a deprecation line and imported `threadmill-panel.mjs`. rr1 made it a
real shim rather than a symlink precisely so the deprecation was visible. rr5 deleted the file.

`threadmill-panel.mjs` used to probe `~/.claude/skills/traktor/bin/` as a **second** candidate when
resolving bins outside the repo. rr5 removed that probe (63d2677); the farm entry it looked through
was meant to go at rr5 too, but outlived it by a month — see *The farm closes* below. The panel now
resolves a bin from its own directory, then `~/.claude/skills/threadmill/bin/`, and nothing else.

### 11. Sentences whose SUBJECT is the old name

Three, and each was mangled by the first blanket pass before being restored by hand:

- `references/agent-runtime-adapters.md`: "`~/.claude/skills/traktor` is pre-rebrand syntax and must
  not enter new handoffs." A rename inverted this into nonsense.
- `docs/feature-catalog.md`'s changelog cites branch `force-traktor-integration-in-claude`, which
  exists on this remote. A citation of a real git ref is not prose.
- `README.md`'s "what happened to the old name" section, which is the one place the old name is
  explained on purpose. It replaced a paragraph claiming the heartbeat file is `traktor.jsonl` "kept
  on purpose" — true when written, false since rr1 renamed it to `threadmill.jsonl`.

## What this milestone changed beyond the words

- **S90** was added (the run's highest case; 90/90 PASS). It is the executable half of this note and
  it was deliberately **two-sided**: it failed if live prose regressed to the old name, and it failed
  if a later sweep removed the trigger phrases. A one-sided test would have let the second half of the
  R5 split quietly rot. *(`tz1` inverted that second half on 2026-09-12 — entry 1. The two-sided
  design is precisely why the reversal had to be an explicit, reviewable edit to the gate instead of a
  silent sweep.)*
- **Callers moved to the canonical spelling before rr5 can break them:** the panel's broadcast-save
  spawn (`AGENT_ID`), its plan-approval thread addressee, and its installed-bin probe path.
- **`docs/feature-catalog.md` was stale in a second way** — it claimed
  "Last verified against: safe-selftest.mjs → 46/46 PASS" while the suite is at 90. Corrected.

## rr5: the window is closed (2026-08-11)

The mechanical shims in entries 2–10 have **expired** — rr5 deleted them. Everything in those
entries that survived is in the table below; what replaced the rest:

- **Dual-key run.json / AGENT_ID (entry 2):** one `threadmill:` block, one writer. `AGENT_ID=traktor`
  is refused with a hint; a `traktor:`-only record hard-errors and names `--run --migrate-orch-key`,
  which rr5 implemented (it was advertised but missing — the hint hit `unknown arg`). A record with
  both keys reads canonical and the next fold erases the alias. Pinned by S81, S81b, S82.
- **Run mirror name:** `.threadmill-run.local.json` only; the legacy name is neither read nor
  gitignored (S83).
- **`--check-traktor` (entry 3):** removed; `--check-threadmill` is the only spelling, and the old
  flag exits 2 as an unknown arg.
- **`traktor-panel.mjs` and the panel's `traktor/bin` probe (entry 10):** both deleted; bin
  resolution is the panel's own directory, then `~/.claude/skills/threadmill/bin/`.
- **field.yml key aliases:** deleted from `field-config.mjs` and `panel-config.mjs`. A pre-rebrand
  line now silently runs the default — documented at `field-yml-schema.md`, pinned by S91.
- **`T_traktor_dead` is no longer an allowlist survivor.** It was allowed as "the live field.yml
  key"; it now configures nothing, so S90 FAILS if it returns to prose.

**The rr5 survivors table, as `tz3` left it.** Every row of it is now closed except two, and the two
that remain are prose about the removal rather than code that recognizes the name:

| rr5 survivor | What happened to it |
|---|---|
| `safe-beat.mjs` `ORCH_LEGACY` + the `traktor.jsonl` read-both | **gone** (`tz3`) — the machine's one such file was merged into `threadmill.jsonl` first |
| `SAFE_TRAKTOR_DEAD_MIN` env fallback (and its `LEDGER_*`/`HUB_*` siblings) | **gone** (`tz3`) — none was exported anywhere on the machine |
| `dashboard.js`'s `ORCH_IDS` fallback | **gone** (`tz3`) — `ORCH_ID`, one id; the fixture that drove it went in the same commit |
| panel wire id in `chat.js` | **survives as `LS_KEY_LEGACY` only** — `tz2`'s one-time localStorage migration (see entry 8) |
| `scr-audit.mjs` temp-dir regex | **gone** (`tz3`) — no such scratchpad existed |
| `--traktor` / `--glow-traktor` in `panel/styles.css` | **gone** (`tz2`) |
| `safe-table.mjs` `legacyOnlyRun` | **gone** (`tz3`) — replaced by the same diagnosis matched on SHAPE |
| `farm-guard.mjs` `RENAMED` | **gone** (`tz3`) — see *What tz3 left standing* for what that costs |

Final state, re-measured at `tz1` and again at `tz3` (2026-09-12): `git grep -l -i -a traktor -- skills/`
= **6 files, 28 lines** — enumerated one by one under *What tz3 left standing* below. The
measurement `tz1` recorded, kept because the arithmetic between the two is the story:
`git grep -l -i -a traktor -- skills/` = **24 files** (`-a` so that no file is skipped as binary),
every live-code hit one of the survivors this section names (the rr5 list and the table), this
record, or `TRAKTOR-META`/`TRAKTOR-STALE` detection. Six of the 24 are SKILL.md files and, after
`tz1`, **none of them is a frontmatter hit**: four resume runbooks name the `TRAKTOR-STALE` token,
the uninstaller names the `TRAKTOR-META` stem it removes, and `threadmill/SKILL.md` quotes the marker
block verbatim.

At rr5 (`d3124a6`) the same grep counted 26, with safe-selftest at 91/91 and panel-selftest at 41/41;
cs5's farm guard then added two files (`skills/_aliases/farm-guard.mjs` and its selftest), cs7's
fixture removed one (`panel-selftest.mjs`, 27 at cs11), and cs13's legacy-orchestrator fixture put it
back — 28 at cs14. `tz1` removing the trigger phrases emptied the last hit out of four SKILL.md files
(report, save, confer, parallel-planning), taking it to 24 with safe-selftest at 150/150.
Re-measure rather than trust the number: the next change that touches the old word moves it.

## The farm closes (run `clear-the-shelf`, 2026-09-11)

rr5 removed the repo's `skills/traktor*` symlinks, and `docs/farm-contract.md` §6 gave it the farm's
`traktor*` entries too. The farm half never happened by itself, because an install only ever ADDED:
four entries — `traktor`, `traktor-parallel-planning`, `traktor-report`, `traktor-resume` —
outlived their targets on the operator's machine and dangled, silently, until cs5's new doctor named
them (backlog `20260911-0640`).

- **The four farm shims: removed on the operator's decision (2026-09-11)** — "remove all four and
  close the rebrand". The orchestrator removed exactly those four from `~/.claude/skills/` under that
  explicit authorization, each verified to be a dangling symlink first; nothing else was touched.
- **The installers' own shim: removed by cs11.** `install.sh` and `install.ps1` still re-created
  `traktor` → `skills/threadmill` on EVERY install — a mechanical shim the R5 split retires, and one
  that would have silently undone the operator's decision at the next install. Neither installer
  names the old word now (pinned by `farm-guard-selftest.mjs` C1 and C17).
- **An install now reconciles instead of only adding** (cs11, the ticket's half b). After linking,
  `farm-guard.mjs --reconcile` REPORTS every farm entry that points into the checkout under a name it
  no longer ships — *renamed* (it ships that skill under a new name) or *dropped* (no successor) — and
  removes one only on `--prune` / `-Prune`. A `traktor` shim an earlier install left in another
  harness's farm is named that way, never silently deleted. The old names survive in exactly one live
  place for this, `farm-guard.mjs`'s `RENAMED` map (the table above) — a READ path, because a name
  has to be recognized to be reported.

**At that point the R5 split's other half was left standing.** The `/traktor-*` TRIGGER PHRASES of
entry 1 were untouched in all seven canonical skills, and S90 still failed if any of them lost its
phrase: with no farm entry answering to the old name any more, the phrases were what was left to
recognize an old habit and route it to the right skill. `safe-beat.mjs`'s refusal message — "the
trigger phrases (/traktor-*) still work" — was therefore still true then. The ticket's first framing
had conflated the two, dead SYMLINKS (shims, which die) with trigger PHRASES in frontmatter (which
stay); its *Correction* section set that right. **Reversing R5 itself would be a separate operator
decision and a separate milestone** — which is what happened four weeks later, below.

## Keeping this honest

`S90` is the guard, and its non-vacuity checks matter MORE since the inversion, not less: half 2 now
asserts an ABSENCE, and an absence is exactly what an empty scan set reports. It counts the files it
scanned, requires the 11 generated mirrors to exist, requires at least 7 canonical skills, requires
every frontmatter to actually parse (`name:`/`description:`), and requires every canonical skill to
still carry its own `/threadmill…` trigger — so a refactor that moves, empties or re-delimits the
surface fails loudly instead of passing on nothing. Its prose allowlist is five literals and its
frontmatter allowlist is one, both written out in the test. **If you add a survivor, add it there and
here, in the same commit** — and when the last one goes, both lists go to `[]` in the same commit as
the code that made them unnecessary.

## The typed surface dies (run `traktor-zero`, milestone `tz1`, 2026-09-12)

The operator reversed the R5 split — stated twice and plainly: remove the old name everywhere. This
milestone removed the last surface a person could type it at.

- **Entry 1 is empty.** The seven canonical `description:` fields carry no legacy trigger phrase.
- **S90 is inverted**, with its non-vacuity discipline strengthened rather than dropped, and both
  directions were proven by mutation: re-adding a phrase to a canonical frontmatter AND to a
  generated mirror fails the case naming both files; breaking one frontmatter's delimiter — which is
  what would make the new absence assertion vacuous — fails on the parse gate instead of passing.
- **The 11 alias mirrors were REGENERATED**, not hand-edited (`_aliases/generate-aliases.mjs` run
  twice, byte-identical tree both times). They never carried the phrases; the generator is the proof.
- **`README.md` was corrected.** It claimed `/traktor-*` slash commands still reached their skills —
  false after the farm removal, and never verified even before it (cs11 flagged exactly this).

**What this milestone did NOT touch, and who owns it.** The remainder is machine-facing and is the
wave-2 worklist: the Control Panel's internal wire id, CSS alias and `localStorage` key (`tz2`); and
every code path that READS the old name — `ORCH_LEGACY`, the legacy `traktor.jsonl` beat file, the
`traktor:` run.json key, `TRAKTOR-META`, `TRAKTOR-STALE`, `ORCH_IDS`' second entry — together with a
one-time migration of the artifacts already on disk (`tz3`). Until `tz3` lands, entries 2-10 and the
survivors table describe the tree accurately.

**One live message this milestone falsified, which it does not own.** `safe-write.mjs` and
`safe-beat.mjs` refuse `AGENT_ID=traktor` with a line ending *"the trigger phrases (/traktor-*) still
work"*. As of this milestone they do not. Both bins are `tz3`'s, and the promise is pinned by two
assertions in `safe-selftest.mjs` — S82 and S87 — which must be flipped in the same commit as the
message: flipping either alone leaves the tree either lying or unpinned. Raised to `tz3` on a thread
and named here so it cannot be lost between waves.

## The code forgets how to read it (run `traktor-zero`, milestone `tz3`, 2026-09-12)

Wave 2's second half: the one where removing the word can *lose data*. So the order was migration
first, deletion second — never the reverse.

### The inventory, taken BEFORE any code changed

Everything on this machine that still spoke the old name, and what became of it:

| Artifact | What it was | Disposition |
|---|---|---|
| `/tmp/claude/safe/cs7-fixture-check/traktor.jsonl` | one beat line (`2026-09-11T06:37:53Z`, id `traktor`) in `cs7`'s manual fixture-check dir, beside a canonical `threadmill.jsonl` — the ephemeral beat tier, the only place a legacy series could still exist since `cs7` made `safe-beat` refuse the id | **MIGRATED** — merged into `threadmill.jsonl` in `ts` order, legacy file removed |
| any `traktor.metrics.jsonl` | **none existed**, anywhere under `/tmp/claude/safe/**` | nothing to migrate |
| `.safe/planning/archive/v8-comprehensive-repair/record/run.json` | the archived record of run `comprehensive-repair`, carrying a `traktor:`-ONLY orchestrator block — the last legacy orchestrator key in the live record | **MIGRATED** — key renamed in place, values, session label and takeover audit untouched |
| `.safe/planning/archive/v9…v12` + the live `run.json` | canonical `threadmill:` already | nothing to migrate |
| `<worktrees>/comprehensive-repair/.traktor-run.local.json` | the machine-local, **untracked** run mirror of that same finished run | **MIGRATED** — re-keyed and renamed to `.threadmill-run.local.json` |
| `<worktrees>/comprehensive-repair/.safe/run.json` | the same v8 record as COMMITTED on the stale `repair/comprehensive` branch — superseded by the archive above | **LEFT** — rewriting a stale branch's committed record is rewriting history, not migrating an artifact |
| `<worktrees>/comprehensive-repair/.ledger.bak/**` | the pre-rename record backup | **LEFT** — decision 1203 keeps `.ledger.bak/**` verbatim on purpose |
| `$TMPDIR/traktor-*` scratchpads | **none existed** | `scr-audit.mjs`'s temp-dir prefix could go |
| `SAFE_TRAKTOR_DEAD_MIN` / `LEDGER_TRAKTOR_DEAD_MIN` / `HUB_TRAKTOR_DEAD_MIN` in the environment | **none exported**, and `field.yml` carries no legacy key either | the env fallbacks could go |
| `/Users/m/projects/ejajowanie/.traktor-run.local.json` + `.ledger/run.json` | **another project's** paused run (`labirynt-v2-ozobot`), in a `.ledger/` record dir, whose `run.json` carries a `traktor:`-only orchestrator block | **NOT MIGRATED — deliberately.** See below. |

### The one artifact this milestone did not migrate, and what it cost

`ejajowanie` is a different repository, its run is PAUSED by the operator rather than finished, and
its record is a `.ledger/` one — so converting it needs the *record-dir* migration as well as the
key migration, on a repo no milestone of this run owns. Writing into it was out of scope.

The milestone's own rule says that when an artifact cannot be migrated safely, **the read path stays**
— an unreadable record is a worse outcome than a surviving word. What that rule protects turned out
not to be a read at all. The pre-rebrand key was never *read*: `orchBlock` refused it and named a
fix. Deleting that branch outright would not have made `ejajowanie`'s record unreadable — it would
have made it **silently misread**: no canonical block ⇒ "no orchestrator block" ⇒ the next `--run`
adopts a run it does not own, with no CAS, which is precisely the failure `rr0`'s first cut caused.

So the refusal survives — **by shape, not by name**. `safe-write.mjs` now refuses any `run.json` (or
run mirror) that carries no `threadmill:` block but does carry an orchestrator-SHAPED block under
some other key, and names that key and the one-line fix. `safe-table.mjs` reports the same thing in
its header, still without interpreting it. A pre-rebrand record therefore stays as loud as it was,
and the toolchain no longer needs to know the old word to say so.

### The migration itself

`tools/migrate-legacy-orch-artifacts.mjs` — a one-shot operator tool, **deliberately outside
`skills/`**, because a migration cannot do its job without naming what it converts and the toolchain
is now the thing that must not. It handles all three artifact classes (series, mirror, record), is
dry by default, is idempotent, and carries its own fixture (`--self-test`, 10 assertions) that starts
from a legacy tree and ends canonical — including the two properties easiest to lose: the two halves
of a split clock are **merged** in time order rather than one overwriting the other, and the record's
key is renamed **in place**, with `updated` deliberately not bumped.

Its recorded output over this machine, 2026-09-12:

```
$ node tools/migrate-legacy-orch-artifacts.mjs --apply /tmp/claude/safe
  MIGRATED /tmp/claude/safe/cs7-fixture-check/traktor.jsonl
            merged into threadmill.jsonl

$ node tools/migrate-legacy-orch-artifacts.mjs --apply <worktrees>/comprehensive-repair/.traktor-run.local.json
  MIGRATED <worktrees>/comprehensive-repair/.traktor-run.local.json
            renamed 'traktor:' -> 'threadmill:'; renamed to .threadmill-run.local.json

$ node tools/migrate-legacy-orch-artifacts.mjs --apply .safe/planning/archive
  MIGRATED .safe/planning/archive/v8-comprehensive-repair/record/run.json
            renamed 'traktor:' -> 'threadmill:'
```

A re-scan of all three roots afterwards reports only the two entries named *LEFT* in the table above.
The merged beat line keeps its own `"id":"traktor"` field: that is a dated line in a clock, and a
dated record that gets retroactively edited is no longer a record. Nothing reads it — `--check-threadmill`
reads `ts` and mtime, the panel's meter reads `context_fill`.

### Then the deletion, in the order that could not lose anything

With the artifacts converted, every legacy READ path went, each together with the assertions whose
only job was pinning it:

- **`safe-write.mjs`** — `ORCH_LEGACY`, `rejectLegacyOrch`, the dual-key `run.json` read (its
  `committedLabels` set, its `.every` CAS and its two-owner error string), `--run --migrate-orch-key`
  and its rekey helper, and the `SAFE_/LEDGER_/HUB_TRAKTOR_DEAD_MIN` env fallbacks.
- **`safe-beat.mjs`** — `ORCH_LEGACY`, the by-name refusal, `--check-threadmill`'s read-both, the
  same env fallbacks.
- **`safe-table.mjs`** — `legacyOnlyRun` and the header hint naming the deleted command.
- **`claude-md.mjs`** — the legacy marker stem, its close marker, its two detect-both predicates and
  the alternations in `stripBlock`/`stripDecline`; and `OPEN_MARKER`'s trailing clause.
- **`panel/dashboard.js`** — `ORCH_IDS` → `ORCH_ID`, and `ensureOrchFill`'s fallback chain.
- **`scr-audit.mjs`** — the scratchpad prefix. **`farm-guard.mjs`** — the seven pre-rebrand names in
  `RENAMED`. **`field-config.mjs`** — the key-spelling note.
- **The tests**: S54b deleted; S81, S81b, S82, S83, S87, S109-cs8 rewritten around the post-rename
  contract; S53's detect-both leg replaced by the opaque-pass-through rule it was standing in for;
  S90's prose allowlist down to two literals and its frontmatter allowlist to `[]`; panel-selftest's
  legacy series and its two assertions gone, the canonical-path one untouched; farm-guard-selftest's
  fixtures moved onto the two renames that remain in the map.

**One refusal was deliberately NOT deleted, only rewritten.** The pre-rebrand key was never *read* —
`orchBlock` refused it. Deleting that branch would have turned a loud refusal into a silent misread,
and the milestone's own rule is that an unreadable record is worse than a surviving word. It now
matches on SHAPE: no `threadmill:` block, but an orchestrator-shaped block (a nested object with a
`session_label`) under another key ⇒ refuse, naming that key and the one-line fix. `safe-table.mjs`
says the same in its header.

### What `tz3` left standing

`git grep -l -i -a traktor -- skills/` = **6 files, 28 lines**, down from 24 files at `tz1`. Every
one, and why:

| Where | Why it stays |
|---|---|
| `threadmill/references/agent-runtime-adapters.md` | "`~/.claude/skills/traktor` is pre-rebrand syntax and must not enter new handoffs" — entry 11's class: a sentence whose SUBJECT is the old name. Rewriting it to not name the thing makes it useless |
| `threadmill/references/field-yml-schema.md` | the warning that a pre-rebrand `T_traktor_dead:` now silently runs the default. A warning cannot be written without quoting what it warns about |
| `threadmill/bin/safe-selftest.mjs` S91 | the executable half of that warning: it builds a pre-rename profile and proves the spelling resolves to nothing. Paired with the doc line above, it moves when that line moves |
| `threadmill/bin/safe-selftest.mjs` S90 | the audit's own `NEEDLE` (an absence assertion must name what must be absent), its two remaining ALLOWED literals — the two doc lines above — and two comments recording what was removed from the list and why |
| `_aliases/farm-guard-selftest.mjs` C17 | the same needle, for the two installers |
| `threadmill/bin/panel/chat.js` + `threadmill/bin/panel-selftest.mjs` | `tz2`'s ONE-TIME localStorage migration of the operator's read state (entry 8). Not a read-both: it adopts the old key once and drops it, and dropping it in both branches is what makes it a migration rather than a permanent second read |

The rule those six obey: **the word survives only where the subject of the sentence IS the removed
name, or where a test must name a string in order to assert it is absent — plus one one-time data
migration that erases its own input.** Nothing in the toolchain reads the old name to decide anything
any more.

> **That table is `tz3`'s measurement, and `tz8` moved it.** There are **seven** files now — the
> rule above is unchanged, and the seventh is the second one-time migration under it. Read on.

## The one closure that was wrong (run `traktor-zero`, milestone `tz8`, 2026-09-16)

A `/code-review high` over this run's own diff, run before its PR, found that `tz3` had taken one
thing too many. `claude-md.mjs` detected the pre-rebrand marker stem beside the canonical one so
that a CLAUDE.md written by a pre-rebrand install was still found. `tz3` retired that on the
evidence quoted in entry 5: **no CLAUDE.md on the machine carried such a block.**

That evidence is true, and it is about **one machine — the operator's.** The skill ships to others
through `install.sh` and the plugin marketplace. On any machine whose `CLAUDE.md` was written before
the rebrand, the deletion meant:

- `--check` exits 3 (ABSENT), so the skill's boot step **re-asks a user who already said yes**;
- `--install` appends a **second** managed block beside the first;
- `--uninstall` leaves the old one behind.

A name-removal run had started corrupting a file the **user** owns. `tz8` restored the read in the
same run that broke it.

**Why this is not the alias the R5 split killed.** An ALIAS lets the old name keep working — it is a
permanent second entrance, and the operator closed those, including the survivors. A **one-way
MIGRATION READ** finds legacy state so it can be **replaced**, and then the state is gone. `tz3`
itself kept `tools/migrate-legacy-orch-artifacts.mjs` on exactly that reasoning, and `tz2`'s
localStorage adoption in `panel/chat.js` is the same shape. So the stem is read; it is never
written; `--install` **replaces** a pre-rebrand block with the canonical one rather than no-op'ing
beside it (which is also the repair for a file that a run of the detection-less version already gave
two blocks); and after one install the old stem is gone from the user's file for good. S54b, deleted
by `tz3`, is back and now pins the replacement — its last leg asserts that nothing the tool WRITES
carries the retired stem, which is the line between a migration and an alias.

### The seventh survivor

| Where | Why it stays |
|---|---|
| `threadmill/bin/claude-md.mjs` | the one-way migration read of the pre-rebrand CLAUDE.md marker: detected so the block can be **replaced**, never written, gone after one `--install`. Pinned by S54b |

**These tables carry no line counts, and that is deliberate** (`tz8`, from a /code-review). They used
to: "7 files, 40 lines", with a per-row count beside each entry. Nothing asserted those numbers, and
by the time the commit that wrote them was reviewed they were already wrong — the true figure on that
same branch was 52 lines, and two of the per-row counts were out by more than they were in by. That
is this page's own thesis ("a list that cannot fail is a memoir") recurring inside the fix meant to
close it. **What survives is membership, which S90 half 4 DOES assert.** For a count, run the
measurement rather than reading a number somebody froze:

```
git grep -l -i -a traktor -- skills/      # which files
git grep -i -a -c traktor -- skills/      # how many lines in each
```

### And the audit that should have caught it

**S90 did not fail when the stem came back, and that is the bigger finding.** Halves 1-3 judge PROSE
— `SKILL.md` bodies and `references/*.md`. They never read `bin/`, which is where the word actually
survives. So this table — *the* enumeration of every survivor — was a document **nothing checked**:
`tz8` restored the detection and the whole suite stayed green at 151/151 with the list untouched and
wrong. A list that cannot fail is not an allowlist, it is a memoir.

S90 gained a **fourth half**: walk every file under `skills/`, and each one the needle hits must
appear in a named `FILE_SURVIVORS` map **with the reason it stays**.

It runs in **both directions**, the way this suite already polices its `agent-id:` exemptions: a file
carrying the word must be listed, and **a listed file must still carry it** — because the failure
this half exists for is a survivor deleted on thin evidence with its row left rotting, which is
`tz3`'s exactly. A ceiling-only list would have caught that for no file but the one this run happened
to care about. (An earlier draft of this page argued the opposite here — that the list had to be a
SUBSET so a lane deleting a survivor could not turn a sibling red. That paragraph described a version
of the half that no longer exists, and it is gone: deleting a survivor is *meant* to cost you the
rows that describe it.)

And a third assertion reads THIS PAGE: every name in the map must appear in a **table row** above.
Not merely somewhere on the page — that was the first version, and it could not fail for the case it
was written for, since every survivor's basename already appears two to seven times in the prose and
history here. Deleting a row left it green. It is anchored on the row now.

The "Where" cells carry the **full skills-relative path**, the same string S90 half 4 uses as its map
key. That is not tidiness: the doc assertion matched on the basename until a /code-review pointed out
that `chat.js` also appears in the rr5 table far above, so deleting its real survivor row left the
check green — the very failure the half exists to catch. One vocabulary, one exact match.

**What deleting a survivor actually costs**, since an earlier wording said "two one-line edits" and a
lane that budgets by it gets a red suite: its `FILE_SURVIVORS` row, its row in the tables above, and
— for the three survivors that are also quoted line-by-line in S90's `ALLOWED` list — that literal
too. The failure messages name all three places.

Three drills prove it is not vacuous: a stray file carrying the word fails it by name, removing the
migration read fails it too, and deleting a survivor's table row now fails the doc half that used to
sleep through it. The code and this table move together, or the suite goes red.
