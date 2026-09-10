# Artifact — copy-versus-import in `bin/`: the verified inventory the written rule has to cover

- **Area:** `workflow-contract` · **written by:** `plan-workflow-contract` · **2026-09-09**
- **Cites:** audit `§4.6` (the tension is unresolved and it is what drifted), `§7.7` (a written rule
  is owed), `§3.1` (`confer.mjs` calls a helper it never defines), `§3.5` (`bootstrap-agents.mjs`'s
  copy diverged from the original it claims to mirror), confer 2026-09-09-0035 (the rule: *executable
  bins do not import other executable bins, but they may import side-effect-free `bin/lib` helpers*)
- **Verified in** `/Users/m/projects/threadmill` at `gh/main` = `797a3ae` by `rg` over
  `skills/threadmill/bin/*.mjs`.

---

## 1. Cross-bin imports today: exactly two, both into `safe-ownership.mjs`

`rg 'from "\.'` over every bin returns two lines, and no others:

```
safe-write.mjs:178       import { classify }        from "./safe-ownership.mjs";
bootstrap-agents.mjs:33  import { archiveTargets }  from "./safe-ownership.mjs";
```

The direction matters and the confer's shorthand can be read either way, so stated plainly:
**`safe-ownership.mjs` is the imported module**; `safe-write.mjs` and `bootstrap-agents.mjs` are the
importers. `safe-ownership.mjs` is itself an executable bin (it has a CLI), so both of these are
exactly the pattern the rule bans — and the rule's remedy (an inert `bin/lib` helper) is what they
should be importing instead.

## 2. The record-dir resolver: four implementations of one derivation

| site | name | notes |
|---|---|---|
| `safe-write.mjs:738` | `resolveSafeDir` | the canonical one; hard-errors on legacy-only (`§4.3`) |
| `bootstrap-agents.mjs:56` | `resolveSafeDir` | its own comment at line 55 claims it *"Mirrors safe-write.mjs's resolveSafeDir"* — `§3.5` proves it does not: line 63 is `if (hasLedger) return ".ledger";` |
| `safe-ownership.mjs:106` | `resolveSafeDir` | **exported** |
| `scr-audit.mjs:390` | `resolveSafeDirName` | same derivation, different name |

The sharpest exhibit in the repo: **`safe-write.mjs` and `bootstrap-agents.mjs` each carry their own
copy of `resolveSafeDir` while already importing something else from `safe-ownership.mjs`, which
exports `resolveSafeDir`.** The import edge exists; the duplication survives beside it. So `§4.6`'s
"the copy is what drifted" is not an argument about hypothetical futures — the drift (`§3.5`) happened
in a copy whose original was one already-present import away.

## 3. The beats-dir derivation: five sites, one of them broken

| site | shape |
|---|---|
| `safe-run.mjs:46` `beatsDir()` + `:54` `recordedBeatsDirFor()` | the only definition of `recordedBeatsDirFor` in the repo |
| `safe-beat.mjs:86` `beatsDir()` | inlines the record read at `:79` instead of a named helper |
| `safe-table.mjs:122` `beatsDir()` | inlines the record read at `:130` |
| `panel-metrics.mjs` | header at `:29-30` says it resolves *"with the same `beatsDir()` idiom the other bins use"* |
| `confer.mjs:88` | **calls `recordedBeatsDirFor(...)` and never defines it** — `§3.1`, the CRITICAL defect #43 fixes by adding a fifth copy |

Every one of the five re-states the same precedence chain (`SAFE_BEATS_DIR` → `LEDGER_BEATS_DIR` →
the run record's `local_beats_dir` → `/tmp/claude/safe/<repo>` read-both with `/tmp/claude/ledger/`).
Four agree; the fifth was a call with nothing behind it.

## 4. What the written rule therefore has to say

1. **The rule itself**, as the confer locked it: an executable bin does not import another executable
   bin; it may import a side-effect-free helper from `bin/lib/`. Both halves are load-bearing — the
   ban is what keeps every bin startable through the `~/.claude/skills` symlink farm, and the
   `bin/lib` licence is what stops the ban from mandating copies.
2. **"Side-effect-free" defined operationally**, or the licence is unusable: a `bin/lib` module has no
   top-level I/O, no `process.exit`, no argv reading, no `process.env` read at module scope — it
   exports functions and nothing happens on import. A bin that gets a CLI is not a lib.
3. **Every surviving copy is accounted for.** The confer priced #43's copy explicitly: the
   lib-extraction milestone is accountable for *every* existing copy of the derivations in §2 and §3
   — each migrated to the lib, or carrying a written justification at the copy site. The inventory
   above is that accounting list, so "temporary" cannot become undocumented convention.
4. **Why the static audit is not the whole answer.** #43's S92b (no bin calls an identifier it neither
   binds nor inherits from `globalThis`) makes a *missing* copy loud — it is exactly what would have
   caught `§3.1` — but it is blind to a copy that is present and wrong, which is `§3.5`. The rule must
   say both: the audit is necessary, a behavioural gate on the shared derivation is also necessary.
5. **What it is not.** It is not a ban on a bin *spawning* another bin as a subprocess (`safe-beat.mjs`
   spawns `panel-metrics.mjs` at `:244`, passing `SAFE_BEATS_DIR` explicitly rather than inheriting) —
   that is a process boundary, not an import edge, and it stays legal.

## 5. Where it goes — and the gate

Home: decision **1905** (recommended: a new `skills/threadmill/references/bin-architecture.md`). Note
for that decision: three of the ten existing reference documents (`backlog.md`,
`cli-handoff-mapping.md`, `confer-protocol.md`) are not linked from `SKILL.md` at all, so a new
reference without a `SKILL.md` pointer is precedent, not an anomaly — which is why the rule's
discoverability rests on the gate and on the threads to `plan-record-location`, not on a prose
cross-reference.

The mechanical form of the rule — "`rg 'from \"\\.'` over `bin/*.mjs` matches only `./lib/`" — is a
one-line assertion. It belongs in `safe-selftest.mjs`, which is a **shared append-only surface** in
this run per `plan-confer-adapter`'s decision **1802** (`per-area-scenario-blocks`); this area adopts
that convention rather than raising it again, and threads its intended scenario to
`plan-record-location`, whose lib extraction is the change the gate protects.
