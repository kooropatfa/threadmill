# Inventory — every record-location resolver on `gh/main` @ `797a3ae`

- **Area:** `record-location` · **Author:** `plan-record-location`
- **Anchor:** `.safe/planning/artifacts/2026-09-09-open-pr-audit.md` (§3.2, §3.5, §3.6, §4.3, §4.6, §7.1-§7.4, §7.6)
- **Superseded by:** `.safe/confer/2026-09-09-0035-open-pr-repair-approach.md` (intent-scoped gate, bin-import ban)
- **Method:** every row below was located by line in the baseline source AND, where marked
  *reproduced*, executed against a purpose-built fixture. Commands are recorded verbatim so the
  claims are re-runnable, not recalled.

---

## §A The record-DIR resolvers — five implementations of one rule

| # | site | intent | legacy-only (`.ledger/`, no `.safe/`) behaviour on baseline |
|---|---|---|---|
| A1 | `bin/safe-write.mjs:738` `resolveSafeDir()` | **write** | **hard error** + verbatim `--migrate-legacy` hint (decision 1204) — the canonical shape |
| A2 | `bin/safe-write.mjs:618` `refSafeDirName()` | **read** (a git ref) | **silently returns `.ledger`** — line 631, no warning, no hint · *reproduced* |
| A3 | `bin/bootstrap-agents.mjs:57` `resolveSafeDir()` | **start/write** | **silently returns `.ledger`**, exit 0 — line 63 (audit §7.1) · *reproduced* |
| A4 | `bin/safe-ownership.mjs:107` `resolveSafeDir()` (exported) | read/classify | silently returns `.ledger`; `.agents-hub` also silent |
| A5 | `bin/scr-audit.mjs:390` `resolveSafeDirName()` | read/audit | silently returns `.ledger`; does not know `.agents-hub` at all |

Plus three record-dir *probes* that are not named resolvers but pick the same directory:
`bin/safe-table.mjs:68` (`recordAt`), `bin/safe-run.mjs:55`, `bin/safe-beat.mjs:77`,
`bin/panel-metrics.mjs:180` — each iterating `[".safe", ".ledger", ".agents-hub"]` silently — and
`bin/threadmill-panel.mjs:279/441/1922` (panel discovery, owned by `plan-panel`).

`bin/bootstrap-agents.mjs:55` still comments *"Mirrors `safe-write.mjs`'s `resolveSafeDir`"*. It
does not: A1 dies where A3 returns. That comment is the drift, written down.

### A-new-1 — `safe-write.mjs` contradicts ITSELF, not just its siblings

Audit §4.3 says `safe-write.mjs` "already gets it right". Its **write** resolver does; its **read**
resolver does not. Both were run against the same legacy-only fixture:

```sh
# fixture: git repo, `.ledger/run.json` + `.ledger/threads/` committed on main, no .safe/
$ env -u SAFE_BEATS_DIR AGENT_ID=probe SAFE_PUSH=0 SAFE_REMOTE=gh SAFE_BASE=main \
    node skills/threadmill/bin/safe-write.mjs --inbox probe
INBOX EMPTY                                    # exit 0 — served from .ledger, silently

$ env -u SAFE_BEATS_DIR AGENT_ID=probe SAFE_PUSH=0 SAFE_REMOTE=gh SAFE_BASE=main \
    node skills/threadmill/bin/safe-write.mjs --stage .ledger/x.md --edit-cmd '…' --message probe
safe-write: legacy .ledger/ record found at …/repo-worktrees/_safe and no .safe/ — the safe
  toolchain no longer reads .ledger/.
  migrate it (one command; git mv, so lock fences and thread history survive):
    node ~/.claude/skills/threadmill/bin/safe-write.mjs --migrate-legacy
```

So the class the audit describes has **three** silent sites, not two: `bootstrap-agents.mjs:63`
(§7.1), the `/t-pp` prose (§7.2), and `safe-write.mjs:631`. Under the confer's intent-scoped rule a
read MAY resolve legacy but must do so **loudly**; A2 is silent, so it is in scope for the same fix.

### A-new-2 — §7.1 reproduced independently on baseline

```sh
$ env -u SAFE_BEATS_DIR node skills/threadmill/bin/bootstrap-agents.mjs ms
wrote …/repo/.ledger/agents/m1-x.json
bootstrap-agents: prefilled 1 agent file(s). …          # exit 0
```

The tool that *starts* a run wrote the agent file into the dead record and said nothing — the exact
propagation path §3.5 describes (`run.json` → milestone docs → every peasant brief).

### A-new-3 — this defect class was already reported in July, and the copy was patched once

`docs/bugs/2026-07-04-bootstrap-agents-safedir.md` (status **CONFIRMED**) reports that
`bootstrap-agents.mjs` copied `safe-write.mjs`'s half-migrated `die()` **without** the accompanying
`SAFE_WORKTREE` escape hatch. That env override was subsequently added (it is at
`bootstrap-agents.mjs:70-79` on baseline) — and the **silent `.ledger` return two lines above it was
not**. One copy, patched once, still drifting. That is the strongest available argument for the
confer's inert-lib answer over a third hand-patch.

---

## §B The declaration seam already exists — no schema change is needed to READ it

`field-config.mjs` is the canonical `field.yml` reader and `safe-write.mjs:490-500` already consumes
it as a **spawn**, not an import (`--get safe.push`, exit 3 = absent). Verified that `--get`
resolves *arbitrary* dotted paths, including keys absent from its `SCHEMA` registry:

```sh
$ node skills/threadmill/bin/field-config.mjs --get safe.push      # no field.yml
exit=3
# field.yml:  safe: { push: false, branch: safe-record, dir: .safe }
$ node skills/threadmill/bin/field-config.mjs --get safe.branch    → safe-record   exit=0
$ node skills/threadmill/bin/field-config.mjs --get safe.dir        → .safe        exit=0
$ node skills/threadmill/bin/field-config.mjs --dump --json
{"schema_version":1,"safe":{"push":false,"branch":"safe-record","dir":".safe"}}
```

**Consequence for the plan:** the resolver can consume a declared record location **immediately**,
through a seam that already exists, without waiting on `plan-workflow-contract` to register the keys
in `field-config.mjs`'s `SCHEMA` (60 knobs) or in `panel-config.mjs`. Registration is a follow-on
that buys Control-Panel rendering and `--set` support, not a dependency. (`--set` does need the
`safe:` parent to exist — it already does, for `safe.push`.)

`multi_agent.local_beats_dir` is precedent for a *location* key in this profile, and the `safe:`
block is precedent for a record-tier block. Both argue for `safe.dir` / `safe.branch` — the spelling
this area and `plan-workflow-contract` converged on (decisions 1601 + 1902).

---

## §C The branch-level question — #41 reproduced in a fixture, and its residue

Audit §3.2 records "**Not reproducible here** — this repo has 0 `safe/*` branches". A fixture makes
it reproducible, which matters because the gate rl5 owes needs exactly this fixture.

```sh
# fixture: repo with `.safe/run.json` committed on main AND a branch `safe/my-slug-planning`
# baseline safe-write.mjs:
safe-write: could not create/populate the coordination worktree at …/_safe
  (concurrent create race did not settle)               # ten retries, then the wrong diagnosis

# #41's safe-write.mjs, SAFE_BRANCH unset:
safe-write: cannot create the coordination branch 'safe' - git refused the ref.
  git said: … fatal: cannot lock ref 'refs/heads/safe':
            'refs/heads/safe/my-slug-planning' exists; cannot create 'refs/heads/safe'
  This is NOT a race; retrying will not help. …
    2. point this repo at a free name with SAFE_BRANCH=<name>, e.g. SAFE_BRANCH=safe-record

# #41's safe-write.mjs, SAFE_BRANCH=safe-record:
(silent success — `git branch` afterwards shows `safe-record` checked out in the _safe worktree)
```

So #41 is verified end-to-end, not merely read: the misdiagnosis fires on baseline, the deterministic
error and the documented way out both work. Four hardcoded branch-name sites, all four changed
(§3.2's own completeness check) — the code fix is complete.

**What #41 leaves for this area.** `SAFE_BRANCH` is **env-only**: nothing in the repo records the
answer, so every session, every dispatched Peasant's brief and every pasted command in a repo that
*needs* a non-default name must carry the variable, and a session that forgets it is not obviously
wrong. #41's diff also routes the READ side through the same variable
(`resolveReadRef(): cands.push(SAFE_BRANCH, base)`), so an unset reader looks for `refs/heads/safe`
— which by construction **cannot exist in exactly the repos that need the override** — and falls
through to `base`. Verified that such a read completes and names no ref:

```sh
# record committed on branch `safe-record`; the _safe worktree removed so the ref list is used
$ … SAFE_BRANCH=safe-record  safe-write.mjs --inbox probe   → INBOX EMPTY   (read from safe-record)
$ … (SAFE_BRANCH unset)      safe-write.mjs --inbox probe   → INBOX EMPTY   (fell through to main)
```

Both exit 0, both print the same line, neither says which ref it read. That the *fallback path is
silent* is verified. Whether it can serve **divergent thread content** to a live fleet is not yet
verified — queued as decision 1604, not asserted.

---

## §D The beats-dir derivation — five variants, not four copies of one function

The brief asks the lib extraction to own "every existing copy of `recordedBeatsDirFor` —
`safe-run.mjs`, `safe-beat.mjs`, `safe-table.mjs`, `confer.mjs`". Verified: only **two** files
mention that identifier, and the other bins carry *materially different* derivations under other
names. `rg -n recordedBeatsDirFor skills/threadmill/bin/*.mjs` returns `safe-run.mjs:54` (the
definition), `safe-run.mjs:81` and `confer.mjs:88` (the call #43 fixes) — nothing else.

| bin | helper | candidate roots | requires | cached |
|---|---|---|---|---|
| `safe-run.mjs:54` | `recordedBeatsDirFor(dir)` | `top`, then `mainCloneDir` | string only | yes |
| `confer.mjs:88` | **calls it, never defines it** (#43 adds a verbatim copy of safe-run's) | same | same | no |
| `safe-beat.mjs:71` | `recordedBeatsDir(top, mainCloneDir)` | **also** `<repo>-worktrees/{_safe,_ledger,_hub}`, order flips inside a linked worktree | absolute path | no |
| `safe-table.mjs:122` | none — inline read of the already-resolved record | the one record it resolved | `existsSync` | no |
| `safe-write.mjs:426` | `recordedBeatsDir()` (no args) | `runInfo.root` only | absolute path | per-process |
| `panel-metrics.mjs:105` | **none — honours no recorded dir at all**; env → derived | — | — | yes |
| `threadmill-panel.mjs:194+` | `beatsBase()`/`beatsRoots()` — scans both roots for discovery | different purpose | — | — |

**Consequence:** unifying these is a **semantic** change, not a refactor. One shared helper would
give `safe-run`/`confer` the worktree-sibling scan they lack and would give `panel-metrics` recorded-dir
honouring it has never had — each a behaviour change to a live path. Decision 1603 records the fork
rather than letting a milestone smuggle it in as cleanup.

---

## §E The prose resolver — more sites than §7.2 counts

`rg -n 'test -d \.safe' skills/` on baseline returns **11** occurrences of
`SAFE=$(test -d .safe && echo .safe || (test -d .ledger && echo .ledger || echo .safe))`:

| file | lines | owner |
|---|---|---|
| `skills/threadmill-parallel-planning/SKILL.md` | 253, 289, 356 | **this area** (audit §7.2's three) |
| `skills/t-pp/SKILL.md` | 254, 290, 357 | **this area** — generated mirror |
| `skills/threadmill-parallel-planning/references/planning-safe.md` | 116 | `plan-workflow-contract` (its owns hint) |
| `skills/threadmill-confer/SKILL.md` | 219 | `plan-confer-adapter` (its owns hint) |
| `skills/threadmill-c/SKILL.md`, `skills/t-c/SKILL.md`, `skills/t-confer/SKILL.md` | 220 | generated mirrors of the above |

§7.2 counts "three sites plus mirror" and is right about this area's share; the class is **twice**
that size and two of the extra sites belong to peer areas. Threads, not silent claims — and the
mirrors are regenerated with `node skills/_aliases/generate-aliases.mjs`, never hand-edited (the
generator copies each canonical body **verbatim** and overwrites hand-edits).

---

## §F The normative prose over-claims in the opposite direction

`skills/threadmill/references/safe-protocol.md:86-92` states: *"Finding only a legacy record dir and
no `.safe/` is a **hard error** — the toolchain never silently reads, writes, or falls back to a
legacy dir."* Five bins read legacy today, deliberately (confer: `safe-ownership`, `safe-table`,
`scr-audit`, `safe-beat`, `panel-metrics`), and two more do it **silently** (§A). So the normative
document is wrong about its own toolchain in both directions at once: it forbids a read-both
behaviour the fleet depends on, and it promises a loudness that three sites do not deliver. The
intent-scoped rule the confer locked is what this paragraph must become — this area owns the file.

---

## §G The bin-import ban is already violated twice on baseline

The confer locks: *executable bins do not import other executable bins; they may import
side-effect-free `bin/lib` helpers.* Verified — `rg '^import .* from "\./'` over `bin/*.mjs`:

- `safe-write.mjs:178` → `import { classify } from "./safe-ownership.mjs"`
- `bootstrap-agents.mjs:33` → `import { archiveTargets } from "./safe-ownership.mjs"`
- \+ a third arriving with #43: `threadmill-panel.mjs` → `import { classify as ownershipClassify }`

`safe-ownership.mjs` is a **hybrid**: shebang, exec bit, and an `argv[1]`-guarded CLI block
(line 257), so importing it is inert — and `safe-write.mjs:173-177` records the reasoning on purpose
("the guard runs on EVERY write, a per-write node spawn is real latency, and the module's CLI block
is argv[1]-guarded"). The ban is therefore not a description of today's code; the lib extraction is
what makes it true. `bin/lib/` does not exist on baseline (`ls skills/threadmill/bin/lib` → No such
file or directory), so this area creates it.

---

## §H Gate homes

`bin/safe-selftest.mjs` carries 91 scenarios on baseline; `await check("S<id> …", …)` is the
registration shape. Highest baseline id is **S91**; #43 adds **S92a/S92b**; #37 adds **S47b** (a
sub-letter, not a new number). **S93 onward is free** — this area claims S93-S99 (decision 1602).
`field.yml:30` names only `safe-selftest.mjs` as the project test (§4.4, and the confer's aggregate
test-command finding) — `plan-workflow-contract`'s item, not this area's.
