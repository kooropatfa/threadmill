# rr4 — machine-wide `.ledger/` sweep, farm relink, `_safe` re-registration

**Status:** execution audit of record, milestone `rr4` (run `comprehensive-repair`, 2026-08-11).
**Scope:** machine-wide, all **56** live `.ledger/` records **including the work repos** — the user
lifted rd2b's narrowing directly ("rr4 wchodzi normalnie"), and decision **1502** is the standing
mandate: *"migrate everything to `.safe` machine-wide; stragglers adapt or continuators finish for
them."*
**Predecessor:** `docs/audits/2026-08-11-machine-ledger-sweep.md` (rd2b's read-only inventory).
This note is the *execution* pass and it supersedes rd2b's dispositions where they differ.

---

## Headline — what actually happened

| | |
|---|---|
| Live `.ledger/` records enumerated | **56** (unchanged: 56 before, 56 after) |
| Records migrated | **0 — every off-repo mutation was refused by the permission classifier** |
| `.ledger.bak/` directories | **38**, untouched (decision 1203) |
| `~/.claude/skills` farm | **22/22 symlinked entries healthy**, before and after — byte-identical, no relink needed |
| Coordination worktree | registered at the **`_safe` path**, `worktree repair` clean, **safe-write round-trip PASS** |
| `safe-selftest` | **95/95 PASS** (91 baseline + 4 new: S92–S95) |
| `panel-selftest` | **41/41 PASS** (port 40819) |
| New durable guard | `farm-doctor.mjs` — written, tested against the live farm and five synthetic failure modes; shipped as a patch block (§7) |

**The one-line summary:** the *diagnosis* half of this milestone is complete and is materially more
accurate than the inventory it inherited (three corrections, §3); the *mutation* half could not run
at all, because every write outside this repo was refused by the permission gate. Per the brief's
standing instruction, that was not worked around and was not relayed to a peer — it is reported here
with commands that are ready to run, and §5 is that hand-off.

---

## 1. Method — and why `git status` cannot be the check

Enumeration used `find`, never `fd`. **`fd` is not installed on this machine** and it fails SILENTLY
inside a pipeline (`fd … | wc -l` prints `0`, because "command not found" goes to stderr and `wc`
counts empty stdin). That is not hypothetical — it previously produced a confident "zero live
`.ledger` dirs" against 58 that `find` lists. Every "nothing found" below was cross-checked with a
second method.

```sh
find /Users/m/projects /Users/m/.superset/worktrees -type d -name '.ledger' -not -path '*/.git/*'
```

→ **56**. A separate bounded scan of `$HOME` outside those two roots returned **zero stragglers**, so
the two roots remain the whole picture.

**The method point, restated because it is the one that bites.** `git status --porcelain` is SILENT
about gitignored files. `hooper-api` shows **404 tracked vs 409 on disk** and porcelain reports
**0** — the five extras are `.DS_Store`, ignored via `.gitignore:2`. A porcelain-based pre-flight
scores that record clean and would keep scoring every mixed record clean. So the reconciliation
diffs `git ls-files` against `find` and classifies the difference through `git check-ignore`:

```sh
# real strand risk = on disk, neither TRACKED nor IGNORED
comm -13 <(git ls-files -- .ledger | sort) <(find .ledger -type f | sort) \
  | while read -r f; do git check-ignore -q "$f" || echo "STRAND RISK: $f"; done
```

Run across all 56 records. Results in §3.

---

## 2. The full enumeration — 56 records in four repo families

Counts are `tracked` (under version control in that checkout) / `on disk`.

### Family A — `threadmill` (14)

| checkout | branch | tracked/disk | state |
|---|---|---|---|
| `projects/threadmill` | `fix/safe-gitignore-coherence` | 55/55 | legacy-only |
| `projects/threadmill-worktrees/f1-safe-write-local-branch` | `f1/safe-write-local-branch` | 55/55 | **half-migrated** |
| `…/f2-panel-reads-and-fleet-baton` | `f2/panel-reads-and-fleet-baton` | 55/55 | **half-migrated** |
| `…/f3-safe-selftest-local-model` | `f3/safe-selftest-local-model` | 55/55 | **half-migrated** |
| `…/f4-safe-readboth-compat` | `f4/safe-readboth-compat` | 55/55 | **half-migrated** |
| `…/f5-skill-md-orchestrator` | `f5/skill-md-orchestrator` | 55/55 | **half-migrated** |
| `…/f6-save-skill-and-distillate` | `f6/save-skill-and-distillate` | 55/55 | **half-migrated** |
| `…/f7-field-config-brain-key` | `f7/field-config-brain-key` | 55/55 | **half-migrated** |
| `…/f8-broadcast-wire` | `f8/broadcast-wire` | 55/55 | **half-migrated** |
| `…/f9-brain-automation-learnings-pr` | `f9/brain-automation-learnings-pr` | 55/55 | **half-migrated** |
| `…/f10-aliases-frontmatter-order` | `f10/aliases-frontmatter-order` | 55/55 | **half-migrated** |
| `…/integration-meeting-controls` | `integration/meeting-controls` | 55/55 | legacy-only |
| `…/tscr-impl-pr` | `fix/tscr-completeness-impl` | 55/55 | legacy-only |
| `.superset/worktrees/threadmill/…/deferred-zezwalam-…` | `…/deferred-zezwalam-…` | 55/55 | **half-migrated**, and it is the LIVE session's own worktree |

### Family B — `ejajowanie` (6)

| checkout | branch | tracked/disk | state |
|---|---|---|---|
| `projects/ejajowanie` | `main` | 287/**288** | legacy-only, **1 strand** |
| `.superset/worktrees/ejajowanie/…-worktrees/_ledger` | detached | 287/287 | legacy-only |
| `projects/ejajowanie/.claude/worktrees/agent-a5ecb325113dd66ba` | `lab-4-renderer/maze-renderer-2d-pixi` | 139/139 | legacy-only |
| `…/agent-a0e969c419e801f09` | `worktree-agent-a0e969c419e801f09` | 76/76 | legacy-only |
| `…/agent-a4ec97c04d4e26670` | `worktree-agent-a4ec97c04d4e26670` | 76/76 | legacy-only |
| `…/agent-af46c8ae585a37376` | `worktree-agent-af46c8ae585a37376` | 76/76 | legacy-only |

### Family C — `hooper` (31)

`projects/hooper/hooper-api` on `feature/screens-api-timeline-card-update`, **404/409** (five
`.DS_Store`, ignored — see §3).

`projects/hooper/hooper-api-worktrees/` (24): `_ledger` (`wave2-integration`, 403) ·
`activity-dashboard` 77 · **`ai-review-required` 77/78 — the strand case** ·
`d1-card-deletion-gate` 392 · `d4-legacy-shared-split` 396 · `docs-sport-selection` 77 ·
`f2-profile-position` 77 · `f4-rhythm-streak` 77 · `f5-i18n-seam` 77 · `fb1-team-generalization` 214 ·
`fb2-football-app-sport-seeds` 214 · `fb3-football-datasets` 229 · `fb4-second-app-verification` 229 ·
`fb5-teams-read-endpoint` 229 · `fb7-admin-players-multi-app` 229 · `fix-purge-count-evidence` 392 ·
`mu2a-owner-scoped-variant-keys` 391 · `mu2b-storage-purge-contract` 389 ·
`rn1-profile-picture-rename` 234 · `sc1-composer-home` 229 · `umbrella-v1` 77 ·
`upload-nonce-keys` 369 · `w1-registrar-fix` 369 · `w2-prep` 380.

`projects/hooper/hooper-api/.claude/worktrees/` (2): `agent-a454c2975640c2396` 94 ·
`agent-ab7fce9069f3b1bde` 94.

`.superset/worktrees/hooper-api/` (4): `abyssinian-train` 369 · `avatar-handoff` 141 ·
`glory-hortensia` 387 · `verbena-august` 237.

### Family D — `tonsser` (5)

| checkout | branch | tracked/disk | state |
|---|---|---|---|
| `projects/tonsser-api` | `master` | 7/7 | legacy-only |
| `projects/tonsser-api/tonsser-api` | `master` | **0**/2 | fully untracked → `fs.renameSync` path |
| `projects/tonsser-api/tonsser-api-worktrees/_ledger` | `ledger/depfu-triage` | 7/7 | legacy-only |
| `projects/tonsser-api-worktrees/online-migrations-036` | `mlo/online-migrations-0-36` | 7/7 | legacy-only |
| `.superset/worktrees/tonsser-api/chivalrous-citrine` | `chivalrous-citrine` | 7/7 | legacy-only |

**Totals: 45 legacy-only + 11 half-migrated = 56.**

---

## 3. Three corrections to the inherited inventory

rd2b's addendum is a careful document and its method was right. Re-running that method finds three
things differently, and each one changes what an executor should do.

**(a) The strand case occurs THREE times, not once.** rd2b's addendum states "Across the 36, the
reconciliation finds exactly **one** repo with the same shape". That is true *of the 36 work-repo
records* — but the executor's scope is 56, and across all 56 the `check-ignore` reconciliation
returns three rows:

| record | tracked/disk | the extra file(s) | verdict |
|---|---|---|---|
| `projects/hooper/hooper-api-worktrees/ai-review-required` | 77/78 | `.ledger/threads/20260629T155152Z-user-asks-m4b-ai-review-required-chat.md` | user-authored thread, **not** ignored |
| `projects/ejajowanie` | 287/288 | `.ledger/threads/20260628T094411Z-user-asks-traktor-maze-db-seed-followup.md` | user-authored thread, **not** ignored |
| `projects/tonsser-api/tonsser-api` | 0/2 | `.ledger/planning/depfu-status.md`, `depfu-triage.md` | 0 tracked → whole-dir `fs.renameSync`, nothing can strand |

So there are **two** partly-tracked records carrying a hand-written user thread, not one — the
`ejajowanie` one is the very file that halted that migration at `d37a111`, and it is still there.
The third is a false positive of the raw "untracked and not ignored" test: with **zero** tracked
files the migrator never reaches `git mv` at all.

**(b) Neither strand is a hazard any more, and that is rr0's guard doing its job.** The backlog
ticket that raised the alarm (`.safe/backlog/20260811-0300-…`) was **WITHDRAWN as false**: `git mv
<dir> <dest>` renames the whole directory on disk, so untracked files travel with it. What rr0
shipped anyway is the part that matters here — after the `git mv`, `safe-write.mjs` (~line 1790)
sweeps whatever is left under `<from>/` and **refuses to commit unless the source dir is gone**:

> `migration incomplete — .ledger/ still exists after the move … NOTHING was committed; resolve by
> hand rather than leaving the repo half-migrated.`

A half-migrated repo can no longer be produced silently. Both strand cases are therefore safe to
migrate with the plain one-command path; they need watching, not special handling.

**(c) `.ledger.bak/` is 38 on this machine, not 33.** Counted twice, before and after. All 38 remain
untouched (decision 1203). The count moved because this run created some itself, including the
sanctioned `git mv .ledger .ledger.bak` at `8fb2224`.

---

## 4. Pre-flight — the sweep is safe to run right now

Two conditions had to hold before any migration could be driven, and both were verified across all
56 checkouts:

1. **No target has a dirty index.** `--migrate-legacy` ends in `git commit -q -m …`, which commits
   whatever is STAGED. A pre-existing staged change in one of the user's active work worktrees would
   be swept into the migration commit. Checked with `git diff --cached --quiet` in all 56 — **zero
   dirty indexes**. This is a *perishable* precondition: re-run it immediately before executing.
2. **Only one checkout already holds a `.ledger.bak/`** — `/Users/m/projects/threadmill` (the user's
   own untracked 1-file backup). Everywhere else the `MIGRATED.md` breadcrumb can be created without
   going anywhere near an existing backup, which decision 1203 forbids touching.

Two mechanical facts that any executor must carry, both established by reading the bin rather than
guessing:

- **`--migrate-legacy` operates on the COORDINATION worktree, not on your cwd.** `safeWt` resolves to
  `<main-clone>/../<repo>-worktrees/_safe` (read-both: `_safe` → `_ledger` → `_hub`). Run from
  `hooper-api-worktrees/fb1-team-generalization`, it would migrate `hooper-api-worktrees/_ledger`
  instead. To target one specific checkout you must set **`SAFE_WORKTREE=<checkout>`**.
- **The write-side leak guard (decision 1004) refuses INHERITED records** — most of these worktrees
  classify inherited. The guard's own documented stand-down is an explicit base naming the
  checkout's *own* branch: `SAFE_BASE=$(git -C <checkout> rev-parse --abbrev-ref HEAD)`. It then
  proceeds with a loud warning instead of refusing.
- **`SAFE_PUSH=0` is not optional.** `hooper-api` and `tonsser-api` are the user's work repos with
  real remotes; `mirrorPhase` would otherwise `git push <remote> HEAD:<base>` after each successful
  local commit. The sweep must stay local.

---

## 5. What blocked, and the hand-off

**Every off-repo mutation was refused by the Claude Code permission classifier.** Two independent
attempts, two refusals:

| attempt | action | result |
|---|---|---|
| canary migration | `--migrate-legacy` against `projects/tonsser-api-worktrees/online-migrations-036` (the smallest record, 7 files) | **denied by the classifier** |
| `_safe` re-registration | `git worktree remove --force …/_safe` (step 1 of the milestone's remove+add) | **denied by the classifier** |

Per the brief's standing instruction this was **not worked around and not relayed to a peer** — a
previous peasant tried the relay route in this run and it was correctly refused. Read-only work
everywhere on the machine, and writes *through* the run's own coordination worktree (the beacon
folds), went through normally; the block is specifically on mutating foreign checkouts and on
destructive git administration.

### 5.1 The ready-to-run sweep

Verified by construction against the bin's actual behaviour (§4). It is idempotent — a checkout that
is already on `.safe/` prints `already migrated … nothing to do` — and it stops at the first failure
rather than plowing on.

```sh
#!/bin/bash
# rr4 machine sweep — .ledger/ -> .safe/ for the 45 legacy-only records (decision 1502).
# Re-run the dirty-index pre-flight first; it is perishable.
set -uo pipefail
BIN=/Users/m/projects/threadmill/skills/threadmill/bin/safe-write.mjs   # after promote
TRAILER="Machine-wide legacy-record migration (decision 1502), run comprehensive-repair / rr4."

find /Users/m/projects /Users/m/.superset/worktrees -type d -name '.ledger' -not -path '*/.git/*' \
| sort | while read -r LEDGER; do
  CK=$(dirname "$LEDGER")

  # half-migrated (.safe beside .ledger) is a DIFFERENT defect — never feed it to --migrate-legacy.
  [ -d "$CK/.safe" ] && { echo "SKIP  (half-migrated, see §6): $CK"; continue; }

  # perishable pre-flight, per checkout: a staged change would ride into the migration commit.
  git -C "$CK" diff --cached --quiet || { echo "SKIP  (dirty index): $CK"; continue; }

  BR=$(git -C "$CK" rev-parse --abbrev-ref HEAD)
  echo "==> $CK  [$BR]"
  SAFE_WORKTREE="$CK" SAFE_BASE="$BR" SAFE_PUSH=0 AGENT_ID=rr4 \
    THREADMILL_COMMIT_TRAILER="$TRAILER" \
    node "$BIN" --migrate-legacy || { echo "FAILED at $CK — stopping"; exit 1; }

  # 1502 breadcrumb: a returning agent that finds its record renamed must be able to read why.
  # NEVER overwrite an existing .ledger.bak/ — decision 1203.
  if [ ! -e "$CK/.ledger.bak" ]; then
    mkdir -p "$CK/.ledger.bak"
    cat > "$CK/.ledger.bak/MIGRATED.md" <<EOF
# This record moved: \`.ledger/\` -> \`.safe/\`

Migrated $(date -u +%Y-%m-%dT%H:%M:%SZ) by the machine-wide sweep (Threadmill decision 1502, run
\`comprehensive-repair\`, milestone rr4). The rename was a \`git mv\`, so every blob — and with it
every lock fence and the full thread history — survived unchanged; nothing was edited or dropped.
The safe toolchain no longer reads \`.ledger/\`, so this is the whole of the change: look in
\`.safe/\` for exactly what used to be here. This directory holds only this note.
EOF
  else
    echo "NOTE  pre-existing .ledger.bak/ left untouched (decision 1203): $CK"
  fi
done
```

### 5.2 Verification after the sweep

```sh
# 1. zero live legacy records left (expect only the 11 half-migrated of §6)
find /Users/m/projects /Users/m/.superset/worktrees -type d -name '.ledger' -not -path '*/.git/*' | wc -l
# 2. .ledger.bak count must still be >= 38 and none of the pre-existing ones altered
find /Users/m/projects /Users/m/.superset/worktrees -type d -name '.ledger.bak' -not -path '*/.git/*' | wc -l
# 3. the farm still serves (both halves — see §7)
node /Users/m/projects/threadmill/skills/threadmill/bin/farm-doctor.mjs --checkout /Users/m/projects/threadmill
```

### 5.3 The `_safe` re-registration, if the admin-dir NAME is wanted

See §6.2 — the registration is already correct; only the cosmetic admin-directory name differs, and
rr1's verified ritual says to leave it. The remove+add that renames it, should it be wanted anyway:

```sh
git -C /Users/m/projects/threadmill worktree remove --force /Users/m/projects/threadmill-worktrees/_safe
# then any safe-write recreates it as `_safe`, e.g.:
cd /Users/m/projects/threadmill-worktrees/<a-peasant-worktree>
AGENT_ID=<id> LEDGER_BASE=repair/comprehensive node ./skills/threadmill/bin/safe-write.mjs --beacon
git -C /Users/m/projects/threadmill worktree list | grep _safe
ls -d /Users/m/projects/threadmill/.git/worktrees/_safe
```

Safe to run: `_safe`'s HEAD was verified to be a strict ancestor of `gh/repair/comprehensive`, so the
worktree holds nothing that is not already on the remote.

---

## 6. What was done, in full

### 6.1 The farm — `readlink` before and after

Inventoried per `docs/farm-contract.md` §4, before touching anything and again at the end. **The two
listings are identical**, and the health check (half (b): a readable `SKILL.md` behind each entry)
printed nothing both times.

```
ejajowanie-game-builder        -> (not a symlink)          # foreign, not ours to judge
t-c, t-confer, t-pp, t-r, t-report, t-resume, t-s, t-save, t-scr,
threadmill, threadmill-c, threadmill-confer, threadmill-parallel-planning,
threadmill-r, threadmill-report, threadmill-resume, threadmill-save,
threadmill-uninstall, traktor, traktor-parallel-planning,
traktor-report, traktor-resume                             -> /Users/m/projects/threadmill/skills/<same-name>
```

**22 symlinked entries, all resolving into the durable MAIN clone, all serving a readable
`SKILL.md`. No relink was required and none was performed.** The 11 short aliases that were found
dangling on 2026-08-08 are all present and healthy — the by-hand restore held.

**rr3's warning is confirmed and is now a measured fact: the farm does NOT mirror the repo.** It
carries **four** `traktor*` entries (`traktor`, `traktor-parallel-planning`, `traktor-report`,
`traktor-resume`) while the repo carries **seven**. Nothing here assumes otherwise, and §7's guard
enumerates rather than working from a roster — that asymmetry is precisely why. For rr5: the three
repo-side `traktor*` symlinks with no farm counterpart need no farm-side deletion, and deleting a
farm entry named `traktor*` does not touch the `/traktor-*` **trigger phrases**, which are
permanent.

### 6.2 The coordination worktree — `_ledger` → `_safe`

State found, and it is further along than the milestone text assumes:

| link | value found | verdict |
|---|---|---|
| worktree directory | `/Users/m/projects/threadmill-worktrees/_safe` | already the new **path** |
| admin `gitdir` file | `→ /Users/m/projects/threadmill-worktrees/_safe/.git` | already repaired, points at the new path |
| worktree's own `.git` | `gitdir: /Users/m/projects/traktor/.git/worktrees/_ledger` | resolves — `/Users/m/projects/traktor` is a **symlink** to `threadmill` |
| admin directory name | `.git/worktrees/_ledger` | cosmetic; see below |

`git -C /Users/m/projects/threadmill worktree repair …/_safe` was run: **exit 0, and it changed
nothing**, because both links already resolve correctly. `git worktree list` reports the
coordination worktree at the **`_safe` path**.

What remains is the admin *directory name*, and rr1's ritual — which the brief instructs be read and
not re-derived — is explicit that this is where you stop:

> `worktree repair` … does NOT rename the admin directory — `.git/worktrees/_ledger` keeps that name
> forever and it is **COSMETIC ONLY**; renaming it by hand breaks the very link `repair` just fixed.

So the registration is correct and the name is deliberately left alone. The milestone's alternative
route to an admin dir literally named `_safe` (worktree remove + add) is in §5.3 and was **denied by
the permission classifier**.

**Round-trip proof.** A full safe-write fold was driven through the coordination worktree before and
after the repair:

```
$ AGENT_ID=rr4 LEDGER_BASE=repair/comprehensive node ./skills/threadmill/bin/safe-write.mjs --beacon
INBOX EMPTY                     # exit 0, both times
$ git -C /Users/m/projects/threadmill worktree list | grep _safe
/Users/m/projects/threadmill-worktrees/_safe    03744be (detached HEAD)
$ git -C /Users/m/projects/threadmill-worktrees/_safe log --oneline -1
03744be safe(rr4): beacon update
```

The write landed, committed, and mirrored. The shared write path works.

### 6.3 Selftests

| suite | result |
|---|---|
| `safe-selftest.mjs`, baseline before any change | **91/91 PASS**, 0 FAIL, 0 SKIP |
| `safe-selftest.mjs`, with `farm-doctor.mjs` present and S92–S95 added | **95/95 PASS** |
| `panel-selftest.mjs` | **41/41 PASS** (port 40819) |

Numbering starts above the highest existing case (**S91**) and renumbers nothing.

---

## 7. PATCH BLOCK — the durable farm guard (`farm-doctor.mjs` + S92–S95)

`docs/farm-contract.md` §6 routes the alias-farm ticket's durable guard to rr4, and §4 specifies its
behaviour. It is implemented, and it is tested against the live farm (22/22 healthy, exit 0) and
against five synthetic failure modes (dangling, empty-target, ephemeral, worktree-target,
expect-mismatch — all exit 1). It lives outside `docs/audits/**`, so per the ownership rule it ships
here as a patch block for the orchestrator to apply.

**Three design points worth keeping through review:**

1. **Both halves, and the second is the one that gets skipped.** Half (a) is `readlink` resolution.
   Half (b) is a *readable `SKILL.md` behind it* — a symlink to an empty directory resolves fine and
   serves nothing, and a doctor that stops at (a) scores that farm healthy. That is exactly the "a
   partial farm looks healthy" property that made 2026-08-08 expensive. **S93 asserts the premise
   before the verdict** (it proves the link really does resolve, then requires BROKEN anyway).
2. **Read-only, by construction.** Farm mutation is an out-of-repo write and needs the user's
   explicit go-ahead every time (§3). The doctor diagnoses and prints `ln -sfn` commands; it never
   writes. S95 asserts the farm is byte-identical after a run.
3. **A bug found by testing, not by review: the doctor must not prescribe the disease.** The default
   restore checkout is derived from where the bin lives — and a Peasant runs the bins **from a
   worktree**, which §2 rules out as a farm target. Unguarded, it printed
   `ln -sfn <worktree>/skills/<name> …`: the exact non-durable target it flags as BROKEN one screen
   higher. It now marks such a command `⚠ UNUSABLE AS-IS` inline *on the command line itself* — a
   separate warning is too easy to miss while copying one line — and names `--checkout`. S95 pins it.

**Apply as:**

- **New file** → `skills/threadmill/bin/farm-doctor.mjs` (content below, verbatim).
- **`skills/threadmill/bin/safe-selftest.mjs`** → insert the S92–S95 block at the **anchor
  `\n// ---- summary ----\n`** (it occurs exactly once, immediately after the closing `});` of S90).
  Optionally extend the header scenario roll-call with `+ S92–S95 (rr4's farm doctor)`.
- **`docs/farm-contract.md` §4** → the two shell snippets there are now a bin; a pointer is enough:
  `Both checks are implemented in skills/threadmill/bin/farm-doctor.mjs — run it rather than pasting
  the loops (it adds the durability and read-only guarantees §2 and §3 ask for).`

Neither payload is committed outside `docs/audits/**`: `rr4` owns that path only, and a brief never
widens `owns`. Both were written and run at their real paths for testing, then removed, so
`git diff HEAD -- . ':!docs/audits'` on this branch is **empty** and `safe-selftest` is back at its
untouched **91/91** baseline.

> **The verbatim bytes of both payloads are in
> `docs/audits/2026-08-11-rr4-farm-doctor-patch.md`** — split out purely so this report stays
> readable, and inside `docs/audits/**` so it is committed on this branch. Each was extracted back
> out of that document and diffed against the tested original: **byte-identical**, and the extracted
> bin re-run against the live farm still reports 22/22 healthy, exit 0.

---

## 8. Escalations — the remediation queue

1. **The 45-record sweep (§5.1).** Blocked solely by the permission gate. Everything else is ready:
   pre-flight green, mechanics verified, script written, breadcrumb included, verification in §5.2.
   Re-run the dirty-index pre-flight first — it is perishable.
2. **The 11 half-migrated checkouts (Family A).** These are a *different* defect and must never be
   fed to `--migrate-legacy` (it dies `half-migrated … resolve manually`, correctly). Each already
   has a live `.safe/` beside a dead `.ledger/` carrying `base_branch: traktor-v7-smooth-chat-rebrand`.
   All 11 are hard-broken today: the resolver refuses `both .safe and .ledger exist`. Resolution is
   `git rm -r .ledger` on each branch — eleven commits on unmerged feature branches — which needs a
   policy call this milestone does not hold, because decision **1202** protects the committed
   prior-run record and the brief lifted only the *work-repo* narrowing. One of the eleven is the
   **live session's own worktree** and must be handled last, from outside itself.
   *Recommendation: let them converge when those branches rebase past this run's promote; the record
   is dead and the branches are idle since 2026-07-01.*
3. **`projects/threadmill` — the checkout the farm serves.** Its `.ledger` (55 tracked) is
   legacy-only, so `--migrate-legacy` handles it cleanly and does **not** touch the existing
   `.ledger.bak/` (which rd2b correctly flagged as blocking the `git mv .ledger .ledger.bak` route —
   that route is not needed). Worth doing first: it is what every machine-wide slash command
   resolves to.
4. **The two user-authored threads (§3a).** No action needed — rr0's guard covers them — but they are
   hand-written user content, so if the sweep ever *does* report `migration incomplete`, those two
   files are why, and they must be preserved by hand rather than discarded.
5. **`docs/farm-contract.md` §4** should point at the bin once §7 lands, so the contract and the
   implementation cannot drift.
