# Artifact — the config schema surfaces: what registering a knob costs, and how far they have already drifted

- **Area:** `workflow-contract` · **written by:** `plan-workflow-contract` · **2026-09-09**
- **Cites:** audit `§3.7` (a knob in prose + example but no schema), `§7.4` (a `field.yml` key ending
  the record-dir guessing), confer 2026-09-09-0035 (both config bins are schema surfaces; documented
  override precedence)
- **Verified in** `/Users/m/projects/threadmill` at `gh/main` = `797a3ae` by **running** both bins.

---

## 1. The confer's assertion, checked: yes, both bins are schema surfaces

The confer asserted that `bin/field-config.mjs` and `bin/panel-config.mjs` are the schema surfaces a
new `workflow.*` knob must be registered in. **Confirmed, from the code and from running it.**

- `field-config.mjs:232` — `const SCHEMA = [ … ]`, a flat array of one object per dotted path. Its
  own header says: *"`--schema` … print the config schema (every knob: path/type/default/enum/min/
  max/help/group/reader). The Control Panel renders its UI from THIS, so a knob added here shows up
  in the panel with no UI change."*
- `panel-config.mjs:288` — *"The config SCHEMA — the single source of truth the Config UI renders
  from"*; `buildSchema()` at 320 returns `{ knobs: [ k(…), … ] }`, one `k()` call per path, plus a
  `BASIC` set (line 292) marking which knobs the panel shows in its basic view.

So a knob that is absent from these is invisible to the panel and answers `exit 3` to
`--get` — which is exactly `§3.7`'s complaint about `commit_granularity` in a sharper form.

## 2. What registering one actually involves — measured, not guessed

`workflow.commit_granularity` is **one line in each bin**, plus two count assertions to keep honest:

**`field-config.mjs`** — append after `workflow.pr_gate` (line 239), same shape as its neighbours:

```js
{ path: "workflow.commit_granularity", type: "enum", default: "per-file",
  enum: ["per-file", "per-unit"], group: "workflow", reader: "agent",
  help: "How often a Peasant commits: per-file (default) | per-unit." },
```

**`panel-config.mjs`** — one `k()` call after `workflow.pr_gate` (line 349):

```js
k("workflow.commit_granularity", "enum", "per-file",
  "How often a Peasant commits …", "workflow", "agent",
  { enum: ["per-file", "per-unit"] }),
```

**The two count gates that move.** `panel-config.mjs --selftest` asserts (lines 580-583):

- `sch.knobs.length >= 52 && <= 55` — measured **54** today, so **one** added knob (→ 55) still
  passes and **two** (→ 56) fails. Any milestone adding two knobs here must widen that range.
- `sch.knobs.filter(kn => kn.basic).length === 18` — measured **18** today, an exact equality. So
  adding the knob to `BASIC` **breaks that assertion** unless it is moved to 19. Recommendation:
  do **not** put `commit_granularity` in `BASIC` (it is asked once at intake, not tuned in the UI),
  and the assertion stays untouched.
- `safe-selftest.mjs` S58 asserts only shape and group coverage (`s.length >= 40`, groups present,
  every knob has `path/type/default/reader`) — no count, so it needs no change.

Nothing else in the repo enumerates knobs.

## 3. The surfaces already disagree — a verified drift inventory

Run `--schema` on both and diff the paths. This is the failure mode `§3.7` describes, already live
several times over, *before* `commit_granularity`:

| | field-config.mjs | panel-config.mjs |
|---|---|---|
| knob count | **60** | **54** |
| group naming | dotted (`project.stack`, `multi_agent.confer`, `multi_agent.timeouts`, `project.database`, `project.secrets`) | flat (`stack`, `confer`, `timeouts`, `database`, `secrets`) plus `meta`, `panel`, `threadmill` |

**Registered in `field-config` only (9):** `brain.choice`,
`multi_agent.confer.ask_models_on_implement`, `multi_agent.confer.default_participants`,
`multi_agent.confer.live_summary`, `multi_agent.confer.live_summary_detail`,
`multi_agent.local_beats_dir`, `multi_agent.safety_fold`, `multi_agent.status_cadence`,
`multi_agent.timeouts.T_threadmill_dead`.

**Registered in `panel-config` only (3):** `panel.discovery_roots`, `schema_version`,
`threadmill.user_language`.

**In neither, though documented and live:** the whole **`safe:`** block. `safe.push` is documented at
`references/field-yml-schema.md:158` and set in this repo's own `field.yml:43`, and **no `safe.*`
knob exists in either schema** (`rg '"safe\.' ` over both bins returns nothing). So `§3.7`'s pattern
— documented, live in a real profile, absent from every schema — is not a #38 novelty; it is the
house style.

**A same-path disagreement:** `project.stack.test` has `default: ""` in `field-config` and
`default: null` in `panel-config`.

**Nothing gates any of this.** There is no parity assertion between the two schemas anywhere in the
repo. Fixing the whole drift is **out-of-doc** for this run — raised as decision **1907** with
`recommended: defer`. What is in scope is not making it worse: every knob this area lands goes into
**both** surfaces with matching type/default/enum, and a parity gate is proposed for the backlog.

## 4. `threadmill.user_language` — a knob one surface has and the other never had

`panel-config.mjs` registers `threadmill.user_language` (enum `en|pl`) and marks it `BASIC`.
`field-config.mjs` **does not register it at all** — its only mention is a header comment at line 34
noting that the *pre-rename* spelling `traktor.user_language` no longer resolves. So the canonical
knob answers `exit 3` from `field-config --get` while the panel renders a control for it. Recorded
here as evidence for 1907; not fixed by this area.

## 5. Where prose sections belong in `field-yml-schema.md`

The file's one fenced YAML block runs **lines 15 → 176** on baseline. Every prose section
(`### Example profiles` at 178, `## No field.yml yet` at 189, `### Stack detection table` at 212,
`## Approvals record` at 389) sits *after* it. #38 inserts its `### Commit granularity` section at
line **42** — inside the fence (see the union artifact §5). Correct placement for a `workflow.*`
knob's rationale section: immediately after the fence closes, before `### Example profiles`, so the
in-fence comment's `see "Commit granularity" below` resolves to real prose.
