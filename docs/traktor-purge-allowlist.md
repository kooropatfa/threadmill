# The `traktor` functional-compat allowlist

**Status:** living reference. Written by milestone `rr2` (comprehensive-repair, 2026-08-11) as the
audit note its `done_when` requires. Sibling of `docs/ledger-purge-allowlist.md`, which does the
same job for the record's own rename (`.ledger/` → `.safe/`); the two eradications were kept in
separate milestones on purpose, because one diff carrying both would be unreviewable.

The orchestrator this toolchain is built around was renamed **Traktor → Threadmill**. rr0 laid the
read-both substrate, rr1 renamed what the bins WRITE, and this milestone swept the live PROSE. It
did not reach zero, and it was never meant to: a set of occurrences are **load-bearing**, and
deleting them would break real repos, real running sessions, or real muscle memory.

**The rule of thumb is rd2a's, unchanged:** the word may survive where the CODE MUST STILL RECOGNIZE
the old name. It may not survive where the DOCS TEACH it. Reads stay, instructions go.

**One addition rd2a did not need.** For `ledger` the compat was all machine-facing. For `traktor`
there is a second, permanent class: the **user-typed trigger phrases**. The area-R consensus
(`.safe/confer/2026-08-06-2324-area-r-rebrand-approach.md`, amendment 1 — the "R5 split") ruled that
mechanical shims die at rr5 but `/traktor-*` stays matchable **indefinitely**, because a citer sweep
can prove a repo has no callers left and cannot prove a human has no habits left. Recognized, never
advertised.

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

### 1. Trigger phrases in SKILL.md frontmatter `description:` — PERMANENT

`"/traktor-resume"`, `"/traktor-report"`, `"/traktor-confer"`, `"/traktor-parallel-planning"`,
`"/traktor-save"`, `"/traktor-scr"`, `"/traktor-uninstall"`, `"/traktor"`, `"be the traktor"`,
`"uninstall traktor"`, `"turn traktor off"`, `"remove the traktor instruction"`, and the Polish
`"przygotuj plan dla traktora"`, `"odinstaluj traktora"`, `"wyłącz traktora"`,
`"usuń instrukcję traktora"`.

These are matched against **what a user types**. Unlike every other entry here they do not expire at
rr5. All seven canonical skills carry at least one; **S90 fails if any of them loses it.**

Descriptive PROSE in the same `description:` field was NOT protected — "revive a Traktor run"
became "revive a Threadmill run". That is the identical line rd2a drew for `ledger`: only the
activation strings are load-bearing.

The 11 short aliases under `skills/t-*` and `skills/threadmill-{r,c}` never carried these phrases —
their descriptions are minted by `_aliases/generate-aliases.mjs` and only ever named the short
forms. S90 partitions them out so the assertion stays meaningful.

### 2. The dual-key orchestrator identity (rr0, decision 1503)

`safe-write.mjs` carries `ORCH_LEGACY = "traktor"` and routes every comparison through
`isOrchestrator()`; `run.json` is written with a `threadmill:` block **and** a `traktor:` alias copy
in one commit by one writer; readers (`safe-table.mjs`, `threadmill-panel.mjs`,
`panel/dashboard.js`) take `threadmill ?? traktor`; the run mirror is read from both
`.threadmill-run.local.json` and `.traktor-run.local.json`.

This is the entry with the sharpest teeth. rr0's own first cut wrote only `traktor:` while the code
preferred `threadmill:` — the mismatch passed the CAS and let a second machine take over a live run.
The alias dies at rr5, **after** this run itself (a legacy-key consumer) has ended.

### 3. The orchestrator's beat file, read from both names

`safe-beat.mjs` writes `threadmill.jsonl` under either spelling — `safe-beat.mjs traktor …` and
`safe-beat.mjs threadmill …` are one identity, one file — and READS both, so a run already appending
to `traktor.jsonl` when the rename landed keeps its history instead of reading as suddenly dead.
`--check-traktor` is a **silent** alias of `--check-threadmill`: no deprecation line, because it
fires on the peasant beat loop and would pollute output that agents parse. S87 and S89's neighbours
pin this.

### 4. `T_traktor_dead` — still the real field.yml key

`field.yml` carries a top-level `traktor:` block and
`multi_agent.timeouts.T_traktor_dead`, and `field-config.mjs` registers only that spelling.
`safe-table.mjs` already reads `T_threadmill_dead` with `T_traktor_dead` as an alias, but **the
schema has no new home yet** — rr1 flagged this and it is rr3's to move.

Documenting `T_threadmill_dead` before rr3 lands would be documenting a key that nothing writes. So
the references, the two SKILL.mds that cite the threshold, and `panel-config.mjs`'s
`traktor.user_language` path all still name the live key. The *help text* around them does not:
that reads "Threadmill beat older → presumed dead."

### 4b. Scratchpad-directory prefix detection

`scr-audit.mjs` sweeps `$TMPDIR` for agent scratchpads and matches
`/^(claude|scratch|traktor|threadmill)/i`. A scratchpad minted before the rename is still named
`traktor-<id>-<hash>` and would otherwise stop being audited — the same read-both shape as the beat
file. Documentation of the naming convention names `threadmill-…` only.

### 5. `TRAKTOR-META` — the pre-rebrand CLAUDE.md marker stem

New installs write `THREADMILL-META v1`; detection and uninstall match **both** stems so a block
installed before the rebrand is still found and removable (`claude-md.mjs`, S54b). Prose names
THREADMILL-META first and the legacy stem second, as the thing being *detected*.

**`threadmill/SKILL.md` quotes the marker block verbatim, including its trailing
`(legacy /traktor* still works)`.** That is a literal copy of `claude-md.mjs`'s `OPEN_MARKER`. A
blanket rename turned it into "(legacy /threadmill* still works)" — both false and desynced from the
code. S90's third half now pins the two to the same literal.

### 6. `TRAKTOR-STALE` — the pre-rebrand attention token

Emitted as `THREADMILL-STALE` now; the old token is still detected and surfaced by `safe-table.mjs`
(the attention column is an opaque pass-through) so a peasant that has not been restarted since the
rename still raises the flag. Asserted at `safe-selftest.mjs` S53's detect-both block.

### 7. `safe-selftest.mjs` — fixtures that deliberately BUILD the legacy shape

The largest surviving count by far (115), and nearly all of it is fixture code whose entire purpose
is to construct a pre-rebrand input and assert the toolchain does the right thing with it:

- **S81** — CAS takeover over a `traktor:`-only run.json AND a dual-key one, asserting the fold
  writes both keys in one commit and that the alias is a copy, not a drifting second truth.
- **S82** — `AGENT_ID` read-both: `--run` and `--claim` accept either spelling, a Peasant is still
  refused.
- **S87** — the orchestrator beat identity and the legacy-only `traktor.jsonl` freshness read.
- **S54b** — a CLAUDE.md carrying a legacy `TRAKTOR-META v1` block is found and removable.
- The migration fixtures (`--migrate-legacy` / `--migrate-ledger`) and the lock/run tests that spawn
  with `agent: "traktor"`.

A purge that touched these would delete the proof that the compatibility works. **The orchestrator
identity in those spawns is left at the legacy spelling deliberately** — rr5 owns removing the
alias, and it needs the failures as its worklist. rr2 removes nothing mechanical.

### 8. Internal identifiers in the Control Panel's chat tab

`chat.js` addresses the orchestrator as `"traktor"` internally (`to:`/`kind:` values, the
`.is-traktor` / `.from-traktor` classes, the `traktor-chat-viewed` localStorage key). None of it
surfaces: the tab renders the orchestrator as **"Threadmill"** through `STR.traktorTarget`, and its
own comment says so. Internal ids are rr5's to retire.

`panel-selftest.mjs` keeps `traktor.metrics.jsonl` and a `?id=traktor` request as its fixture — that
assertion IS the proof the legacy beat id still resolves.

### 9. `--traktor` / `--glow-traktor` — CSS token aliases with no remaining references

`--brand` and `--glow-brand` are canonical, and **every reference in `styles.css` and the five
feature JS files now uses them.** The two alias declarations stay so a stale or out-of-tree
`var(--traktor)` still resolves; nothing in the tree points at them any more. `.traktor-ic` (a rule
with no user anywhere in the repo) became `.brand-ic`.

### 10. `traktor-panel.mjs` — the deprecated entrypoint shim

An 8-line shim that prints a deprecation line and imports `threadmill-panel.mjs`. rr1 made it a real
shim rather than a symlink precisely so the deprecation is visible. rr5 deletes the file.

`threadmill-panel.mjs` still probes `~/.claude/skills/traktor/bin/` as a **second** candidate when
resolving bins outside the repo — the canonical `threadmill` path now comes first, so rr5 deleting
the farm's `traktor*` symlinks no longer takes the panel's bin resolution with it.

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
  it is deliberately **two-sided**: it fails if live prose regresses to the old name, and it fails if
  a later sweep removes the trigger phrases. A one-sided test would have let the second half of the
  R5 split quietly rot.
- **Callers moved to the canonical spelling before rr5 can break them:** the panel's broadcast-save
  spawn (`AGENT_ID`), its plan-approval thread addressee, and its installed-bin probe path.
- **`docs/feature-catalog.md` was stale in a second way** — it claimed
  "Last verified against: safe-selftest.mjs → 46/46 PASS" while the suite is at 90. Corrected.

## Keeping this honest

`S90` is the guard, and its non-vacuity checks matter as much as its assertions: it counts the files
it scanned, requires the 11 generated mirrors to exist, and requires at least 7 canonical skills —
so a future refactor that moves or deletes the prose surface fails loudly instead of passing on an
empty set. Its allowlist is five literals, written out in the test. **If you add a survivor, add it
there and here, in the same commit.**
