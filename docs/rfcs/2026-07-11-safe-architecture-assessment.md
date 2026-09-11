# RFC — Safe architecture assessment: original intent vs current state vs §7 asks

- **Status:** accepted assessment (§7.1 deliverable, verified and published)
- **Date:** 2026-07-11 (planning artifact) · published and verified 2026-08-07 (milestone rf3)
- **Author:** area F (`plan-safe-architecture`), run `comprehensive-repair`
- **Implements:** spec §7.1 (`docs/superpowers/specs/2026-07-10-comprehensive-repair.md:92-94`)
- **Companions:** `docs/rfcs/2026-07-11-safe-push-design.md` (rf1 — the §7.2 remediation design),
  `skills/threadmill/references/backlog.md` (rf2 — the §7.3 contract),
  `docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md` (PR #27)
- **Decisions:** 1301, 1302, 1303, 1304 (all `status: confirmed`), 1004
- **Locked by:** confer record `.safe/confer/2026-07-10-2202-comprehensive-repair-approach.md` —
  LOCKED items are restated, never re-litigated here
- **Evidence anchor:** every `file:line` citation below resolves at commit **`c7b21c1`** on
  `repair/comprehensive` (the run branch; run base `e0289c7`). Historical claims cite commit
  hashes and are read with `git show <hash>:<path>`. Claims about branch state cite `git`
  observations recorded inline.

This document supersedes the planning artifact
`.safe/planning/areas/safe-architecture/artifacts/safe-architecture-assessment.md`, which carried
five no-guess markers under decision 0605 (the literal UNVERIFIED token). **All five are resolved
in §4** — this RFC asserts nothing from recollection.

---

## 1. What the safe was SUPPOSED to guarantee (original design, June 2026)

Sources: the first two commits (`6d71bf9` "Initial Traktor: parallel-work + multi-agent-hub
skills", 2026-06-03; `e48aed7` "feat(hub): add Traktor/Peasant orchestration layer", 2026-06-03)
and the original hub protocol (`git show 53a982e:skills/traktor/references/hub-protocol.md`,
2026-06-05).

1. **Durability = remote git.** The hub lived **on the default branch** and every write was
   **pushed to the remote**: "re-validation against fresh `<remote>/main` inside the `hub-write.sh`
   flock right before committing" (`53a982e:…/hub-protocol.md:12`). A run survived not just a
   session crash but a dead machine, because the record was on the remote.
2. **Single-writer per file.** One `agents/<id>.json` per agent, sole writer = that agent;
   `run.json` sole writer = the orchestrator; threads sole writer = the opener (replies excepted);
   one writer per irreversible act (lock takeover, cycle break). Serialization = a cross-OS
   write-lock plus in-lock re-validation against fresh committed state. "The only race in the
   design is two agents pushing to the default branch" (`53a982e:…/hub-protocol.md:121`).
3. **Branch model: the default branch.** "The hub lives on the default branch (check
   `git symbolic-ref refs/remotes/<remote>/HEAD`)" (`:39`); a `_hub` worktree "always on the
   default branch" (`:41`) gave every agent a read view without leaving its own branch.
4. **Liveness = committed beacons.** The original rule was a beacon every ~60s, committed to the
   git record. Explicitly superseded later — `references/safe-protocol.md` ("Two tiers"): the
   minute cadence is replaced because "field-proven: minute-cadence folds are default-branch spam".
5. **Backlog as a first-class directory from day one.** The ORIGINAL hub tree already listed
   `backlog/` (`53a982e:…/hub-protocol.md:30`). §7.3's "embryo already exists" is in fact the
   oldest surviving element of the design.

## 2. How it evolved (timeline with evidence)

| # | change | evidence |
|---|--------|----------|
| 1 | `.agents-hub/` → `.ledger/` → `.safe/` renames; `--migrate-legacy` / `--migrate-ledger` are opt-in one-time `git mv` renames, so blobs — and with them lock fences — survive, plus a literal-substring sweep of the record's own text | `safe-write.mjs:84-89` (mode docs), `:136-137` (flags), `:1182-1236` (the shared migrate block; `git mv` at `:1198`) |
| 2 | Default branch → **run branch**: base resolution moved to `run.json.base_branch`, never guessed, after the hooper-api §B clobber incident | `safe-write.mjs:186-235`; the comment at `:196-197` names the incident verbatim ("that silent fallback is exactly what made peasants clobber master on hooper-api §B"); branch `fix/ledger-base-no-silent-master-fallback` |
| 3 | **Two-tier split**: an off-git beat tier (`multi_agent.local_beats_dir`, ≤60s beats, inbox fast lane) vs a git tier written at material transitions plus a ≥10-min safety fold only | `references/safe-protocol.md` "Two tiers"; `references/field-yml-schema.md:77,442`; `README.md:118-133`; `skills/threadmill/SKILL.md:240` |
| 4 | **Decisions 0101-B / 0102-A** (2026-06-30/07-01): the git tier moves to a dedicated **LOCAL `safe` branch, never pushed**; the `_safe` worktree is created with `git worktree add -B safe <path> <base>`; the fetch/reset/push apparatus is removed entirely | decision texts `0eda9a2:.safe/planning/decisions/0101-safe-branch-local-write-path.md` and `…/0102-safe-branch-creation-and-seeding.md`, confirmed at `15194dd` (see §4.1); implementation `bbfe53a` + `cb902e7` on branch `f1/safe-write-local-branch` |
| 5 | Rebrand ledger→safe in docs and bins (in progress; area D owns the purge — `ledger-protocol.md` is already a 5-line stub pointing at `safe-protocol.md`) | `references/ledger-protocol.md:1-5`, `references/safe-protocol.md`, the `ledger-*.mjs` symlinks |

## 3. Current state vs intent — the drift matrix

### 3.1 THE core finding: contract and code diverged at HEAD

- `skills/threadmill/SKILL.md:240` (the live orchestrator contract) states: "**The git tier lives
  on a dedicated LOCAL `safe` branch (never master, never pushed); the writer commits inside a
  dedicated `_safe` worktree checked out on it under the write-lock** (decisions 0101/0102)."
- `skills/threadmill/bin/safe-write.mjs` at `c7b21c1` still implements the ORIGINAL remote-push
  model:
  - hard-dies without a remote — `if (!remote) die("no git remote (set LEDGER_REMOTE)")`
    (`safe-write.mjs:187`);
  - `refreshToBase()` = `git fetch <remote> <base>` + `git reset --hard <remote>/<base>`
    (`:464-467`);
  - `commitAndPush()` → `pushWithRetry()` = unconditional `git push <remote> HEAD:<base>` with
    fetch+rebase replay, **hard die after 5 retries** (`:469-481`, `:497-500`); `--stage` uses it
    (`:1178`) and so does `--migrate` (`:1232`);
  - the I3 reset-and-rerun CAS loop for JSON mutations pushes on every attempt and **hard-dies
    after 5** (`:1238-1262`, push at `:1254`, die at `:1262`).

  The local-branch implementation matching `SKILL.md:240` exists ONLY on the **unmerged** branch
  `f1/safe-write-local-branch` (`bbfe53a` — "Replace the remote-push model with the always-local
  `safe`-branch model (decisions 0101-B + 0102-A) … Remove refreshToBase() … and pushWithRetry()
  … entirely"; plus `cb902e7`). Verified unmerged: `git branch -a --contains bbfe53a` lists only
  `f1/safe-write-local-branch`.

**Consequences at HEAD, now with field evidence (see §4.2):** (a) a run whose remote is
unreachable hard-dies on every safe write — exactly the fail-SOFT violation §7.2 targets; (b) a run
with a reachable remote **does push the record to `<remote>/<base_branch>`** — this is not a
hypothetical: it is what this very run does, on every safe write.

### 3.2 The same paragraph self-contradicts

`SKILL.md:240` opens with "The **git tier** is `.ledger/` on the default branch", states in the
middle "The git tier lives on a dedicated LOCAL `safe` branch (never master, never pushed)", and
ends "**Other agents' statuses live on the default branch — `git fetch <remote> <base>` BEFORE
reading them**". Three mutually exclusive models in one paragraph.

Across documents at `c7b21c1`:

| document | line(s) | says |
|---|---|---|
| `skills/threadmill/SKILL.md` | 240 | default branch **and** local never-pushed `safe` branch **and** fetch-from-remote, in one paragraph |
| `README.md` | 123 | "Lives in `.safe/` on the default branch" |
| `skills/threadmill/references/safe-protocol.md` | 4, 33, 55, 81, 83, 97, 200, 216 | default branch throughout ("The safe lives on the default branch (check `git symbolic-ref refs/remotes/<remote>/HEAD`)" at `:81`) |
| `docs/feature-catalog.md` | 34, 114 | "on the default branch" |
| actual code | `safe-write.mjs:186-235` | `run.json.base_branch` — the **run** branch |
| actual practice | spec §10.1, this run | the run branch `repair/comprehensive`, **pushed to `gh`** |

Four documents, three branch models, one code path implementing a fourth combination. Decision
1304 routes the reconciliation; the canonical statement now lives in the rf1 design doc
(`docs/rfcs/2026-07-11-safe-push-design.md:43-56`) — see §6.

### 3.3 Guarantee-by-guarantee verdict

| guarantee | original | today (`c7b21c1`) | verdict |
|---|---|---|---|
| single-writer per file | write-lock + fresh-state revalidation | intact, **strengthened**: the I2 epoch fence (`safe-write.mjs:544-550`, `:925`), fenced locks, the I1 `run.json` CAS takeover (`:31-38`), one-decision-per-file planning tier | **held** — the strongest surviving invariant |
| durability | remote-pushed default branch | code pushes to `<remote>/<run branch>`; the contract (SKILL.md, decisions 0101/0102) promises never-pushed local | **contradictory** — the §7.2 gap; rf1's design resolves it by making both models positions of one knob |
| branch model | default branch | four documents disagree; code = `run.json.base_branch` | **drifted, undocumented** (decisions 1303/1304) |
| beat/liveness tiers | 60s committed beacons | two tiers: ≤60s off-git beats + material-transition/≥10-min-fold git tier | **held as redesigned**; under the *documented* local-only model the cross-machine view would not be stale but NONEXISTENT — which is why `safe.push` must restore it opt-in |
| conflict safety (CAS) | reset-and-rerun on non-FF push; rebase-replay for content | present at HEAD (`:1238-1262`, `:469-481`); REMOVED on the f1 branch (correct for a local-only model) | **prior art for `safe.push`** — the confer-locked conflict path IS this code; area B resurrects it as the optional push layer rather than re-deriving it |
| backlog | `backlog/` in the original hub tree (`53a982e:…:30`) + the discovered-ticket template (`e0289c7:…/remediation.md:125`, mandatory `Repro` + `Proposed fix`) | **formalized this run**: `references/backlog.md` (naming, nine-key frontmatter, lifecycle, write/read contract) with `remediation.md:126-135` reduced to a pointer | **resolved** by rf2 — the template is reconciled, not duplicated |

### 3.4 Smaller notes

- The beat-tier default path is still `/tmp/claude/ledger/<repo-slug>/` — cosmetic legacy naming
  (`bin/field-config.mjs:256`, `references/field-yml-schema.md:77,442`; the read-both note at
  `bin/safe-beat.mjs:23`). Env compat is locked (decision 1201).
- The `_ledger`/`_safe` read-worktree guess already reads both (`safe-write.mjs:201-205`), and the
  half-migrated disagreement between `.safe/run.json` and `.ledger/run.json` is a hard error
  (`:216-218`).
- The approvals record and its ready-gate are consistent between docs and `bootstrap-agents.mjs`.

## 4. Verification record — every planning-artifact no-guess marker resolved

The planning artifact carried five decision-0605 inference markers. Each is resolved below against code, git
history, or branch state. **No marker survives into this RFC.**

### 4.1 Decisions 0101-B / 0102-A — texts located and confirmed

**Resolved.** The decision files were introduced by commit `0eda9a2`
("planning(plan-safe-branch): decisions 0101-0103 (local write path, branch seeding, panel read)",
2026-06-30) as `.safe/planning/decisions/0101-safe-branch-local-write-path.md` and
`0102-safe-branch-creation-and-seeding.md`, and were **confirmed** by commit `15194dd`
("planning: confirm all 12 decisions (batch review — 3 user choices + 9 by recommendation)",
2026-07-01), which flips both to `status: confirmed` with `chosen: B` / `chosen: A` and
`confirmed_by: user (batch review)`. `15194dd`'s message records that **0102 was one of the three
explicit user choices** ("0102 safe branched off base (shared history)"); 0101 was confirmed by
planner recommendation.

Verbatim substance (read via `git show 0eda9a2:<path>`):

- **0101 option B (chosen):** "Local-branch commit via a dedicated `_safe` worktree checked out ON
  the `safe` branch; advance the branch with a normal commit under the write-lock, no
  fetch/reset/push." Its rationale: the existing atomic-mkdir `.write-lock` "already serializes all
  writers on one machine — which is exactly the 'always local, one machine' world the charter
  describes", so "the whole `fetch + reset --hard + push + reset-and-rerun` apparatus exists only
  to handle the REMOTE race that a local-only branch does not have." Option A (reset to the local
  ref) was rejected as "a trap"; option C (`fast-import` plumbing) as disproportionate risk.
- **0102 option A (chosen):** "`safe` is branched off the current base branch … at run start, then
  NEVER pushed; the `_safe` worktree is created with `git worktree add -B safe <wtpath> <base>`",
  chosen so shared history preserves blobs and lock fences through the `git mv` migration, and so
  the panel's git-based project-name derivation keeps working. Orphan (B) and no-branch (C) were
  rejected, C explicitly as "the OLD anti-pattern the index.md explicitly rejects".

These texts confirm — rather than merely support — the inference the planning artifact drew from
`bbfe53a`'s commit message and `SKILL.md:240`.

### 4.2 Which build live runs execute, and whether a record ever reached a remote

**Resolved, with direct field evidence from this run.**

- **Live runs execute HEAD's build.** This milestone's own epoch claim, run as
  `AGENT_ID=rf3 LEDGER_BASE=repair/comprehensive node ./skills/threadmill/bin/safe-write.mjs
  --claim rf3 --epoch 0` from this worktree at `c7b21c1`, produced commit **`248a1b5`**
  (`ledger(rf3): claim epoch 1`, touching `.safe/agents/rf3-assessment-publication.json`).
- **That commit is on the REMOTE.** `git fetch gh repair/comprehensive` followed by
  `git log gh/repair/comprehensive -- .safe/` lists `248a1b5` alongside the sibling W1 claims
  (`5c2bdc6` ra1, `def54df` rb2, `a5246b1` rc2, `df1f52f` rg2, `557964b` rg4). The safe record of
  this run is **published to `gh/repair/comprehensive` by `safe-write.mjs` itself**
  (`:1254` for JSON mutations, `:474` for staged content) — not by a separate operator push.
- **No stray `safe` branch was ever created on the remote.** `git ls-remote --heads gh safe`
  returns nothing; the remote carries no `refs/heads/safe`. HEAD's code pushes to
  `HEAD:<base_branch>`, so it never mints the `safe` branch that decisions 0101/0102 describe.
- **Records HAVE leaked onto the default branch — historically and verifiably.** `gh/main` carries
  a tracked `.ledger/` tree (`git ls-tree gh/main .ledger/` → `agents`, `planning`, `run.json`);
  `git show gh/main:.ledger/run.json` identifies run `v9-panel-safe-context` with
  `base_branch: "traktor-v7-smooth-chat-rebrand"`. The same record is on
  `gh/traktor-v7-smooth-chat-rebrand` — i.e. it was pushed to its run branch by the write path and
  then rode a merge onto `main`. This is precisely the leak scenario the PR #27 RFC reports from
  the field (`docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md:26-35`), reproduced in
  this repository's own history.

So the planning artifact's "no field evidence either way" is replaced by: **the record does reach
the remote under HEAD's code, on the run branch, and has demonstrably leaked from a run branch onto
`main` in this repo.** In this run's worktree the inherited copy has already been archived to
`.ledger.bak/` (decision 1203); `main`'s copy is dispositioned in §6.

### 4.3 Spec §7.2's "today: commits on the run branch, local-only"

**Resolved: half accurate, half inaccurate as a description of HEAD's code.** Spec §7.2
(`docs/superpowers/specs/2026-07-10-comprehensive-repair.md:95-97`) reads "Safes must persist
across sessions (today: commits on the run branch, local-only)". At `c7b21c1`:

- "commits on the run branch" — **accurate**: base resolution is `run.json.base_branch`
  (`safe-write.mjs:186-235`).
- "local-only" — **inaccurate for HEAD's code**: every write pushes (§4.2). The parenthetical
  describes the 0101/0102 *contract* and the unmerged `f1` build, not the code the run executes.

This is a documentation-vs-code observation, not a spec defect: the §7.2 ask (make persistence
survive sessions, add an OPTIONAL push) is unchanged, and rf1's design already reconciles both
models. It is recorded here so no later reader treats the parenthetical as a description of HEAD.

### 4.4 Marker-scrub attestation

Grepping `docs/` for the decision-0605 no-guess marker — the word UNVERIFIED followed by a colon —
returns nothing: it appears nowhere in this document or anywhere else under `docs/`. Every claim
above is either a `file:line` citation resolvable at `c7b21c1`, a `git show <hash>:<path>` citation,
or a recorded `git` observation with the exact command shown.

Two deliberate exceptions exist elsewhere in the tree and are **not** unresolved markers: the
clause's own normative definition in `skills/threadmill/SKILL.md:318,329` and the parallel-planning
skill texts, and the superseded planning artifact
`.safe/planning/areas/safe-architecture/artifacts/safe-architecture-assessment.md`, which is a
run-branch record and is therefore never rewritten (locked: run-branch records are immutable). Read
this RFC, not that artifact.

## 5. Mapping to the §7 asks

### 5.1 §7.1 — this assessment

Delivered: this RFC. The planning artifact remains as the working record; this document is the
published, verified form and the one to cite.

### 5.2 §7.2 — the remediation story (rf1's design, folded in)

The durability gap identified in §3.1/§3.3 is **designed out** by
`docs/rfcs/2026-07-11-safe-push-design.md` (rf1, status: accepted design), which is the normative
source; this section is the assessment's summary of it, not a second contract.

- **Both historical models become positions of one knob.** Local-first is the substrate; the
  original remote-push machinery returns as an optional mirror layer. "Neither historical model is
  discarded; they become the OFF and ON positions of one knob"
  (`2026-07-11-safe-push-design.md:16-41`).
- **Canonical branch model** (decision 1304, the ONE normative statement, `:43-56`): the git tier
  is written on a dedicated **local `safe` branch** through the `_safe` worktree, forked from
  `run.json.base_branch` (the run branch, recorded at bootstrap, never guessed and not necessarily
  the repository default). With `safe.push: false` nothing is ever pushed. With `safe.push: true`
  the record is **mirrored by plain push to `<remote>/<base_branch>`** after every successful local
  commit — never `--force`, never rewriting remote history.
- **Substrate** (decision 1303, `:64-75`): area B ports `f1/safe-write-local-branch`
  (`bbfe53a` + `cb902e7`) as a **selective content-level port, never a `git merge`** — the merge
  conflicts (~425 lines) and f1 carries `f8ab6b9` with a foreign `.safe/run.json` that would land
  cleanly and silently: the very leak class this run repairs.
- **Mirror layer reuses HEAD's prior art** (`:77-80`): the I3 reset-and-rerun CAS loop
  (`safe-write.mjs:1238-1262` at `c7b21c1`), the rebase-replay for content (`:469-481`) and
  `refreshToBase()` (`:464-467`) are retargeted from substrate to optional sync layer, with their
  hard-die endings replaced per the design's failure matrix.
- **Knob** (decision 1302, `:82-103`): `field.yml` → top-level `safe:` block, key `safe.push`,
  boolean, **default `false`**; absent block or key means OFF; malformed values fail closed to OFF;
  `SAFE_PUSH` env override; never overloaded onto `workflow.push`.
- **Failure posture:** network failures SOFT (one-line warning, retried on the next write), local
  failures hard — the exact inversion of HEAD's `die("push failed after 5 …")` behavior.
- **Multi-machine runs REQUIRE `safe.push: true`**; with it off, cross-machine liveness clocks do
  not exist at all. Stated loudly in the design, per decision 1302.
- **Delivery chain:** rf1 designs (this RFC's companion) → rb4 implements in `safe-write.mjs`
  (its `done_when` pins substrate port, all four push modes, and the decision-1004 guard) → rb5
  pins the behaviors as selftest cases → area G builds the dashboard toggle from the design's
  "Dashboard toggle contract" section (a runtime override, never a silent `field.yml` edit).

### 5.3 §7.3 — the backlog

Delivered by rf2: `skills/threadmill/references/backlog.md` formalizes naming
(`YYYYMMDD-HHMM-slug.md`), the nine required frontmatter keys, the
`open → in-progress → done | rejected` lifecycle, and the write/read contract (one atomic staged
safe write per ticket; readers sort byte-wise by filename, pass unknown keys through, tolerate
legacy tickets). `remediation.md:126-135` now defers to it rather than restating a competing
template — the reconciliation §3.3 called for. The living fixture is
`<SAFE>/backlog/20260711-0200-defer-auto-nudge.md`. The two tickets this milestone files (§6) are
written to that contract.

## 6. Drift-gap disposition — every gap owned or ticketed

Per decision 1304 (`defer-to-backlog-with-routing`) and decision 1004, each confirmed gap below is
either **cited to an owning milestone of this run** — verified by reading that milestone's `owns`
and `done_when` — or **filed as a conforming ticket** in `<SAFE>/backlog/`. Nothing is left
dangling.

| # | gap | disposition |
|---|-----|-------------|
| G1 | Contract vs code: `SKILL.md:240` promises a never-pushed local `safe` branch; `safe-write.mjs` pushes (§3.1, §4.2) | **owned — rb4** (`owns: skills/threadmill/bin/safe-write.mjs`; `done_when` pins the 1303 substrate port plus all four push modes) |
| G2 | Durability promise unreconciled — the §7.2 gap (§3.3) | **owned — rf1** (design, published as `docs/rfcs/2026-07-11-safe-push-design.md`) → **rb4** (implementation) → **rb5** (selftest cases) → area G (dashboard toggle, from rf1's toggle contract) |
| G3 | Branch-model doc drift: `SKILL.md:240`, `README.md:123`, `safe-protocol.md` (8 lines), `docs/feature-catalog.md:34,114` (§3.2) | **ticketed** — no milestone's `done_when` covers it (verified: rc1/rc3/rc4 own `SKILL.md` for the pr/24 merge, dispatch/approvals wording and durable capture; rd2a and rr2 own `README.md`/`docs/feature-catalog.md` for *word-level* `ledger`/old-name sweeps; rb3 owns a fork-ritual section of `safe-protocol.md`; none touches the branch model) → ticket **`20260807-2245-safe-branch-model-doc-drift`** |
| G4 | Backlog stagnant: no format, no frontmatter, no read contract (§3.3) | **owned — rf2**, landed: `skills/threadmill/references/backlog.md` + `remediation.md:126-135` pointer |
| G5 | Beat-tier default path still `/tmp/claude/ledger/<repo-slug>/` (§3.4) | **owned — rd2a**: its `done_when` grep (`git grep -il ledger -- skills/ …`) forces every remaining live-text `ledger` occurrence to be either swept or recorded on the committed compat allowlist, which includes these strings |
| G6 | A committed run record leaked onto `gh/main` (`.ledger/` of run `v9-panel-safe-context`) and onto `gh/traktor-v7-smooth-chat-rebrand` (§4.2) | **owned — rd2b** (machine-wide sweep; its `done_when` names this dev repo's committed historical record and the single sanctioned `git mv .ledger .ledger.bak`, already performed on the run branch at `8fb2224` per decision 1203) — `main` receives the archived state through this run's PR train. **Prevention** of new leaks is G1/rb4's write-side guard (decision 1004 fixes 1+2) |
| G7 | PR #27 fix 3 — subtree-scoped safe + `.gitignore` of foreign safe subtrees, so an inherited record is inert rather than authoritative (`…leak-write-guard.md:81-85`) | **ticketed** — explicitly out of scope for rb4 ("exceeds locked scope; rf3 files the backlog ticket") per decision 1004 → ticket **`20260807-2245-subtree-scoped-safe-foreign-gitignore`** |

## 7. Recommendations

1. **Treat `f1/safe-write-local-branch` as prior art, never as a merge source.** Port `bbfe53a` +
   `cb902e7` content, exclude every `.safe/**` path (decision 1303's execution note).
2. **`safe.push` defaults OFF.** §7.2 says "OPTIONALLY push"; local-first is the documented
   contract (decision 1302). The dashboard toggle is a runtime override, never a silent
   `field.yml` edit.
3. **State the branch model once.** The canonical paragraph lives in the rf1 design doc; every
   other document defers to it. Corrections route to owners or to ticket G3 — no document restates
   the model in its own words.
4. **Keep the backlog contract in `references/backlog.md`** (decision 1301), born safe-named, so
   area D's rename/purge sweep never has to touch it.
5. **Close the leak on the write side, not only on read.** §4.2 shows the read guard alone let a
   record reach `main` in this repository; rb4's write-side guard (decision 1004) is the missing
   symmetric half, and ticket G7 is its belt-and-suspenders follow-up.
