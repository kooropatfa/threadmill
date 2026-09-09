---
confer_id: 2026-07-10-2202-comprehensive-repair-approach
source_of_truth: "docs/superpowers/specs/2026-07-10-comprehensive-repair.md"
---
# Planning — comprehensive repair (3 live bugs + 3 PRs + ledger purge + safe architecture + comms/fill)

## STATUS
- Last updated: 2026-07-11 by planner (P5 + P6 COMPLETE — decisions confirmed, final milestones synthesized)
- Areas: scr-save ✅ (ra0-ra4) · safe-bins ✅ (rb1-rb5) · dispatch-contract ✅ (rc1-rc4) ·
  ledger-purge ✅ (rd0/rd1/rd2a/rd2b) · safe-architecture ✅ (rf1-rf3 + assessment) ·
  comms-fill ✅ (rg1-rg4 + audit) — 25 FINAL milestones in `.safe/planning/milestones/`
- Decisions: 18 raised · 18 confirmed (1201-1204 by confer consensus; 0901, 1001-1003, 1101,
  1301-1304, 1401-1404 by user batch review 2026-07-11, all by recommendation; 1004 = PR #27
  absorption, confirmed by user chat directive 2026-07-11)
- PR #27 (RFC: safe cross-branch leak write-side guard) absorbed per decision 1004: RFC doc
  merged verbatim (0fa5241); fixes 1+2 folded into rb4 (write-side OWNED guard + env-wins
  disambiguation, consuming rb2's classifier) and rb5 (cases); fix 3 → backlog ticket via rf3.
- PR #28 (ledger-eradication + silent-entrypoint-guard handoff, doc-only) absorbed per decision
  1205 (2026-07-13): merged verbatim; wired as normative INPUT to rd0 (ready patch + regression
  spec) and rd2a (write-path inventory + acceptance criteria); no new milestones.
- Next step: plan finisher /code-review half → full /t-c confer over the final plan
  (codex gpt-5.5:high + agy Gemini 3.1 Pro High, per user directive) → P7 bootstrap
  (real worktree bin path, §11) → execution (Regime 3, Fix C dispatch pattern, approvals gate).

## Finisher record — /simplify pass (2026-07-13, 4 parallel reviewers: reuse/simplification/DAG/altitude)
Applied:
- **rd1 shrunk to a non-breaking rename**: git mv + compatibility STUBS at old paths + in-file
  cross-refs ONLY; the citer-line sweep is DELEGATED to file owners with rd2a asserting the
  zero-citer grep + removing stubs (was: a wave-0 all-callers sweep colliding with 6 same-wave
  milestones' files); rd1 no longer runs the alias generator (ra4: owned six only, commit-scoped;
  rd2a: final full pass).
- **rd0 no longer edits safe-selftest.mjs** (rb5's file): hands the §11.2 symlink regression-case
  spec to rb5 via thread; rb5 depends_on rd0 and lands the case (out_of_scope flipped on both).
- **rd2a fan-in completed**: += rb3, rg2, rg3 (their files fed nothing and could land after the
  purge grep); done_when += stub removal + zero-citer grep.
- **1002↔1302 absent-knob contradiction resolved**: 1302 wins per 1002's own supersession clause
  (fired, recorded in 1002); rb4/rb5 cite both, absent = off, fixtures set the knob explicitly.
- **decision 1303 got its carrier**: rb4 scope/done_when now absorb f1/safe-write-local-branch as
  the substrate before layering safe.push; rb4 cites 1302+1303.
- Stale counts fixed: rc1 "62/62"→"0 FAIL, never a hardcoded count"; rb5 "S63+"→"next free
  S-number (S66+ as of synthesis; verify at execution)".
- ra0's false conflict premise removed (pr/25/26 merge clean TODAY): routing unchanged but
  re-grounded in owns discipline — materialize the two docs, never wholesale-merge.
- Cite-grammar repairs: confer: refs dropped from rf1/rf2 cites (decisions cover them); new
  decision records 1102 (rc3 dispatch-bookkeeping provenance) + 1405 (§8.4 auto-nudge deferral)
  so every disposition has a decision id; rg1 cites += 1001/1402; rg3's grep scoped to owned
  files; rd2b cites += 1202 with the own-repo scope made explicit; ra1/ra4 coordination now
  mention ra0 (gate point 7); ra3 done_when de-paradoxed (temp symlink, §11.4); rb2/rb3/rb5
  archive names annotated `<base*>` sanitized per 1001; rd0's inline code snippet dropped.
Skipped (recorded, not applied): ra2→ra1 edge removal and rb2a/rb2b split (both are scheduling
optimizations with real drift/caveat risk — DAG reviewer's own caveats; wave count stays 6);
ra4's §12.3 five-point enumeration kept (executor-necessary, spec-cited); rc-chain +
rd2a broad-owns mechanical-gate waivers stand as documented in the P6 record.

## Finisher record — /code-review pass (2026-07-13, 5 correctness finders × ~8 candidates, cross-finder convergence as verification)
Applied (all evidence command-backed by the finders):
- **rb4/1303 substrate DE-MINED**: `git merge f1/safe-write-local-branch` is FORBIDDEN — merge-tree
  conflicts (~425 lines) AND f1's f8ab6b9 adds a foreign `.safe/run.json` that would merge cleanly
  (the exact leak class this run repairs); HEAD moved past f1 (59fc9d6/e0ff412 pinned by S63; S64
  NOTE says local-only is NOT what landed). rb4 + decision 1303 now mandate a selective port,
  no `.safe/**` content, S63/S64 green.
- **Alias generator farm-repoint hazard**: ensureSymlink() repoints ~/.claude/skills to the RUNNING
  checkout (invisible to git diff) — ra4 + rd2a now require readlink-verify/restore after regen.
- **rb5 fixture claim fixed**: `safe.push` exists in NO fixture today — rb5 explicitly RETROFITS
  `safe.push: on` into the existing remote-backed cases (armPushRace ~l.577, S64).
- **rd1 delegation made accountable**: rd2a is the accountable owner of the full citer sweep incl.
  the 8 files no earlier milestone owns (~26 lines: pp/t-pp/confer-protocol/report/uninstall/
  distillate/feature-catalog) + confer.mjs's comment line; owners update lines they touch as
  courtesy only; rd1's mv+stubs must land in ONE atomic commit; the false "farm keeps resolving
  mid-run" rationale corrected (farm points at MAIN until promote).
- **rd0 wave-0 regression gate restored** (real-path selftest green after the guard edit) and the
  §11.3 no-unrealpathed-guard assertion became a PERMANENT rb5 case (protects the run's own new
  bins safe-ownership.mjs/scr-audit.mjs); rd2a regained the regen idempotency gate + the
  traktor→threadmill exclusion.
- **rb2 CLI contract pins cd_hint** (full 1001 JSON shape) — rb4's guard and ra2/rb3 wording
  consume it; **ra2 carries the resume-runbook 1001 wording alignment** (rb3's thread now has an
  owner); rb3 flags the deliberate rd1-overlap for the sanity gate.
- **Collection-time criteria fixed**: rb1/rc1 done_when no longer require advancing
  repair/comprehensive from a Peasant worktree (milestone-branch reachability + orchestrator
  collection); rf1's circular done_when → named-section checklist answering rb4's four
  thread-asks; rc3 got its four literal grep patterns; rc4's regex tolerates backticked `/tmp`.
- **Panel verification de-trapped**: rg1/rg2/rg4 must self-host the WORKTREE panel on an ephemeral
  --port (the 4317 singleton serves MAIN-checkout code and exits 0 on EADDRINUSE); rg1 adds the
  safe-named `GET /api/safe/run` alias (legacy `/api/ledger/run` stays allowlisted compat — rd2a
  can't rename live routes in the last wave); rg2 consumes the safe name; rg2's "DOM inspection"
  → DOM-level panel-selftest assertions via thread (or recorded manual check).
- **rd2b unblocked**: the dev repo's own committed `.ledger/` moves via ONE sanctioned
  `git mv .ledger .ledger.bak` (1202/1203-conformant); the toolchain check runs through a temp
  symlink to THIS checkout (farm = pre-fix main until promote; exit-0-no-output would
  false-positive on the §11 bug); farm-path re-check moves to promote.
- **Provenance completed**: decisions' affects_milestones closed over actual citers (1001 +=
  rb4/rg1/ra2; 1302 += rb4/rb5; 1303 += rb4; 1205 += rb5; 1202 += rd2b/rg3); rg3 cites += 1404;
  rg3 records the live-vs-historical ruling for the demo doc; ra0's "ra3 gains depends_on" claim
  corrected (no dep needed — carry already scoped via #22); rc3's dead 1101 conditional replaced;
  rd2a's "≈52" → 48; areas/README-SUPERSEDED.md marks the frozen drafts as non-executable.

## P6 synthesis record (2026-07-11)
- Placeholders reconciled: rb3 `AREA-D-d1-renames`→rd1; rb4 `AREA-F-safe-push-design`→rf1.
- rb4 gained depends_on rb2 (decision-1004 write guard consumes safe-ownership.mjs).
- rd2a depends_on wired to every area's final milestone: rd0, rd1, ra4, rb5, rc4, rf3, rg4.
- Owns overlaps verified: rf1↔rc3 none (rc3 does not own field-yml-schema.md); rc1→rc4 same-file
  chain serialized by depends_on (accepted precedent m-safe-binmv); rb3↔rd1 safe-protocol.md
  serialized (rb3 depends_on rd1); rd2a `skills/**` legitimate as sole last-wave editor.
- rf2 owns gained references/remediation.md (it edits the template pointer — was edit-without-owns).
- Frontmatter normalized to the bootstrap parser contract: block lists (unquoted items — the
  parser keeps literal quotes), done_when unquoted scalars, out_of_scope/expected_coordination
  as ## sections; rg2/rg4 `depends_on: [rg1]` fixed (bare-word inline lists fail JSON.parse and
  silently drop deps).
- Sanity gate: 25 unique ids · owns disjoint (modulo serialized chains above) · DAG acyclic ·
  wave0 = {ra0, ra3, rb1, rc1, rd0, rd1, rf1, rf2, rg1, rg3} · done_when scalars · every
  out_of_scope ≥3 bullets · every dep mentioned in body · cites non-empty (anchored) ·
  `rg "UNVERIFIED:"` clean — lint script green 2026-07-11.
- Waves (scheduling sketch): W0 as above → W1 ra1, ra2 (after ra1), rb2, rc2, rg2, rg4 →
  W2 rb3, rb4, rc3, ra4 → W3 rb5, rc4, rf3 → W4 rd2a → W5 rd2b.

Key planner findings (converging, independent): HEAD safe-write.mjs still implements the OLD
remote-push model while SKILL.md:234 promises the never-pushed local `safe` branch — the matching
impl sits UNMERGED on f1/safe-write-local-branch (decision 1303); launch-modes.md:31 INSTRUCTS
the banned isolation:worktree (rc2 removes); panel chat falls to an uncommitted no-inbox fallback
under the `_safe` worktree model (rg1); fill is flat-zero so thresholds never fire (rg2/rg3/1404);
this very worktree carries an inherited `.ledger/` with 19 ghost agents (1003, live specimen).

> Reviewed via confer 2026-07-10-2202-comprehensive-repair-approach — see
> .safe/confer/2026-07-10-2202-comprehensive-repair-approach.md (status: consensus).
> FINAL plan reviewed via confer 2026-07-13-2113-final-plan-review (codex gpt-5.5:high + agy
> Gemini 3.1 Pro (High), 6 turns) — see .safe/confer/2026-07-13-2113-final-plan-review.md
> (status: consensus; round-1 fixes in 586f98a). P7 bootstrap is GO.

## The goal (distilled intent)

Execute the comprehensive repair defined in the anchor spec (`source_of_truth` above): fix the
three live-run bugs (§1 /clear-cwd, §2 inherited run.json, §3 isolation:worktree), absorb the
three open PRs (§4: merge #21 + verify, implement #22, merge #24), purge "ledger" for "safe"
everywhere (§5), retire heat gating from instructions (§6 — DONE inline pre-planning), audit the
safe architecture and add optional remote push + first-class backlog (§7), extend comms +
context-fill reporting with dashboard surfacing incl. the backlog list (§8), and make durable
capture a skill-level automatic contract (§9).

## Hard constraints (locked — cite spec §10; do not re-litigate)

- Base gh/main @ e0289c7; run branch `repair/comprehensive`; this worktree; fresh `.safe/`.
- The NEW meeting-controls contract is live and applies to THIS run: ready-to-build approvals
  (`.safe/approvals/<id>.json`) before Peasants start; anchored planning — every milestone cites
  spec sections (`cites:`); out-of-spec work → defer-to-backlog decision, never silently built;
  no-guess (`UNVERIFIED:` markers).
- Dev repo = live-skills source (symlinks) → repo writes need dangerouslyDisableSandbox; plain
  local commits `--no-verify` + trailers; promote to main ask-each-time.
- Selftest stays green after every integration (62/62 + S1b once #21 lands).
- agy CLI runs OUTSIDE the sandbox (binds a local port).

## Pre-locked user decisions (2026-07-02 → 2026-07-10; recorded, not re-asked)

- Fix A guard = ABORT + print `cd` (hard, report-only). (spec §1.2)
- Fix B = BOTH mechanisms: detect-on-read INHERITED + fork-time archival. (spec §2)
- Confer participants/models: codex=gpt-5.5:high, agy="Gemini 3.1 Pro (High)". (spec §10.2)
- Post-teleport plan /code-review: subsumed by the P6 finisher (/simplify → /code-review).
- No heat gating — name scale informationally, proceed. (spec §6)

## Non-goals

- Re-executing plan 1 (meeting-controls) — DONE, merged as PR #23.
- Salvaging the familyhub Peasants' work (that run's job, not this repo's).
- Any Notion/board integration (comms board stays PARKED from the meeting-controls run).
- New confer transport.

## Research AREAS (FINAL — decomposed from the confer consensus, record a600899)

| area | charter (consensus-amended) | owns hint (primary explore prefix) | spec | decisions |
|------|------------------------------|-------------------------------------|------|-----------|
| A scr-save | Fix A + implement #22 w/ severity split + .safe/scr-audit.jsonl bypass log | skills/threadmill-save/**, skills/threadmill-resume/** | §1, §4.2 | 09xx |
| B safe-bins | Fix B OWNERSHIP CLASSIFIER (bootstrap-only archival; resume report-only) + merge & verify #21 + safe.push IMPLEMENTATION (per F design) | skills/threadmill/bin/{bootstrap-agents,safe-write,safe-run,safe-selftest}.mjs | §2, §4.1, §7.2 impl | 10xx |
| C dispatch-contract | Fix C ban+pattern, merge #24, durable-capture contract, approvals minimal schema, dispatch writes agents/*.json status+worktree + SAFE_BEATS_DIR | skills/threadmill/SKILL.md, references/launch-modes.md | §3, §4.3, §9, §10.3 | 11xx |
| D ledger-purge | SPLIT: D0 §11 realpath guard NOW · D1 renames early (stable names) · D2 purge+hard-error+symlinks+machine-sweep LAST; live docs only | confer.mjs entrypoint guard, references/*.md renames, repo-wide live text | §5, §11 | 12xx |
| F safe-architecture | original-design audit, safe.push DESIGN (CAS-aware conflict path, own knob), backlog contract (timestamp IDs, frontmatter, Repro-for-defects) | references/field-yml-schema.md (safe.*), docs assessment, backlog reference | §7 | 13xx |
| G comms+fill | chat audit→fix e2e, fill thresholds + orchestrator fill path, backlog list in panel, panel INHERITED filter (B's classifier), drop stale --report-fill docs | skills/threadmill/bin/panel/**, bin/safe-beat.mjs, references/peasant-comms.md | §8, §2 panel-side | 14xx |

Cross-area contracts (threads, not shared edits): B defines the ownership classifier → G applies
it in panel discovery; F designs safe.push + backlog format → B implements push path, G renders
backlog; D1 renames land EARLY → A/B/C/F/G cite new names from day one. §8.4 auto-nudge →
DEFERRED to backlog (first ticket, F writes it as the format example).

## Run mode note

Full /t-pp contract. Confer probe (2026-07-09): codex 4 models, agy 8 models — both bound ⇒
P1.5 is HARD; user pre-consented and pre-picked models (ask-once satisfied — recorded above).
In-session planners (Plan agents) return drafts as text; the orchestrator persists every file
under `.safe/planning/` (one-writer invariant holds trivially). Plain local commits.

## Decisions index
(none yet)

## Open cross-area threads
(none yet)

## AMENDMENT 2026-08-06 — Area R: traktor→threadmill eradication (user directive)

User directive (2026-08-06, session of the successor orchestrator): the traktor→threadmill
exclusion recorded above is REVOKED. Full rebrand is in scope as a NEW area R in THIS run —
new milestones, waves strictly AFTER rd2a/rd2b; the 25 approved specs are NOT edited.

| area | charter | owns hint (primary explore prefix) | decisions |
|------|---------|-------------------------------------|-----------|
| R rebrand | Eradicate `traktor` from every live surface: skill dirs/names/aliases/triggers, bin paths + symlink farm, schema keys (run.json.traktor, AGENT_ID=traktor, .traktor-run.local.json), env vars, commit prefixes, install/docs; finish ledger→safe leftovers rd2a scoped out; machine-wide .ledger migration incl. foreign repos (decision 1502). Back-compat shims so /t-resume works at every commit; shim removal is the LAST milestone. | skills/**, ~/.claude/skills farm, field.yml, README.md, docs/** (live only) | 15xx |

Locked constraints for area R (decisions 1501-1503): same-run integration (1501),
machine-wide migration without coordination (1502), resume-compat at every commit (1503).
Confer over the rebrand approach: codex + agy (user consent 2026-08-06; ask-once satisfied).
Damage inventory from the earlier half-done double-rename (what this session already hit):
inherited .ledger ghost (fixed, 8fb2224), _safe worktree stuck on v9 + git-dir named _ledger
(fixed by reset; rename pending), silent-exit die() path, unignored .traktor-run.local.json.

> Area R approach reviewed via confer 2026-08-06-2324-area-r-rebrand-approach — see
> .safe/confer/2026-08-06-2324-area-r-rebrand-approach.md (status: consensus; 6 turns,
> codex gpt-5.5:high + agy Gemini 3.1 Pro (High)). R0 dual-key + R5 shim/trigger split folded in.
