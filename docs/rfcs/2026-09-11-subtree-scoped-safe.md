# RFC — Subtree-scoped safe and the gitignore of foreign records: a decision, not a diff

Status: **proposed — decision required.** No code is changed by this RFC.
Date: 2026-09-11
Run: `clear-the-shelf`, milestone cs10
Ticket: `<SAFE>/backlog/20260807-2245-subtree-scoped-safe-foreign-gitignore.md` (PR #27 fix 3)
Every `file:line` below was read on `run/clear-the-shelf` (tip `f731335` at the time of writing),
not on this milestone's fork point.

## 1. Why this is a decision and not a build

The ticket carries two proposals, and they are not the same kind of thing.

> - **Subtree-scoped safe:** one run writes only under its own subtree (the RFC's sketch:
>   `.safe/planning-<slug>/` plus its own `run.json`) …
> - **Gitignore of foreign safe subtrees on non-run branches**, so an inherited record is **inert**
>   rather than authoritative …
>
> — `20260807-2245-subtree-scoped-safe-foreign-gitignore.md:48-53`

The first is an engineering change with a migration story. The second is a **reversal of a stance
this repository has already locked twice** (§3). An agent that implements the second is not
executing a plan, it is overruling a product call. So this milestone produces the call, and the
ticket's own front matter already says so: `tracked_by: "cs10 (decision RFC — the gitignore half
collides with the locked \"fork-time ritual, not a gitignore\" stance)"`
(`…foreign-gitignore.md:5`).

The ticket also asks, honestly, to be re-checked before being built, because it was filed at
`c7b21c1` against a machine that did not yet have the classifier or the fork ritual:

> Two sibling mechanisms are being built by run `comprehensive-repair` and must be composed with,
> not duplicated … Check their landed state before designing; neither existed at `c7b21c1`, when
> this ticket was filed. — `…foreign-gitignore.md:62-67`

That re-check is §2. It changes the answer.

## 2. What landed since the ticket was filed (2026-08-07)

| # | mechanism | decision | where it lives now | state |
|---|---|---|---|---|
| 1 | Write-side leak guard — refuse to commit from an INHERITED checkout | 1004 (PR #27 **fix 1**) | `skills/threadmill/bin/safe-write.mjs:964-1000` | **landed** |
| 2 | An explicit base wins over a *carried* record | 1004 (PR #27 **fix 2**) | `skills/threadmill/bin/safe-write.mjs:386-409` | **landed** |
| 3 | The ownership classifier — one normative predicate | 1001 | `skills/threadmill/bin/lib/ownership.mjs:30-65`, CLI `safe-ownership.mjs` | **landed** |
| 4 | The fork-time archival ritual | 1001 | `skills/threadmill/references/safe-protocol.md:875-975` | **landed** |
| 5 | Bootstrap archives an INHERITED record, then seeds fresh | 1001 | `skills/threadmill/bin/bootstrap-agents.mjs:133-172` | **landed** |
| 6 | Resume classifies and *reports*, never archives | 1001 | `skills/threadmill-resume/SKILL.md:179-192` | **landed** |
| 7 | The panel badges and demotes a ghost row | 1402 | `skills/threadmill/bin/threadmill-panel.mjs:1413-1436`, `:1598` | **landed** |
| 8 | The sanctioned run opener | backlog `20260911-1120` | cs1's branch (`66a899b`, `8c38e51`) | **in flight** |

### 2.1 Fixes 1 and 2 — the ticket's own premise, shipped

Fix 1 is a block comment plus twelve lines of guard. It asks the classifier who owns the record the
writer is about to commit, and refuses an inherited one with the classifier's own `cd_hint`:

```
die(`refusing to write: the safe record in ${safeWt} is INHERITED, not owned by this checkout — ${v.reason}\n`
  + `  → ${v.cd_hint || "resolve manually"}\n`
  + `  (write-side leak guard, decision 1004; …)`)
```
— `safe-write.mjs:994-997`

It has exactly one exemption, and it is what keeps fix 2 from being dead code: when `SAFE_BASE`
names *this* checkout's own branch, the guard warns and stands down instead of refusing
(`safe-write.mjs:988-992`, the message at `:990-992`). Fix 2 is the read-side half of the same
ruling — an explicit base that disagrees with a `run.json` that classifies `inherited` now wins with
a warning (`safe-write.mjs:401-404`), while the same disagreement over a record that classifies
*owned* still dies, because there the operator simply typed the wrong base (`:405-408`). Both
directions are pinned by **S70** (`safe-selftest.mjs:1369-1375`: *"an INHERITED checkout is refused
with the cd_hint; an explicit base claims it"*).

Decision 1004 is what deferred fix 3 here in the first place, and its text is unambiguous about
which half shipped:

> **Fix 3 (subtree-scoped Safe + gitignore of foreign subtrees):** exceeds this run's locked
> scope → rf3 files it as a `<SAFE>/backlog/` ticket (area F's format).
> — `1004-safe-bins-pr27-write-guard-absorption.md:51-52`

### 2.2 The classifier (decision 1001)

`lib/ownership.mjs:30-65` states the whole predicate as seven ordered rules. Two matter here: rule 6
(`:51`) — *"otherwise ⇒ INHERITED ("branch-mismatch") — the archivable ghost"* — and rule 2, the
coordination-record exemption (`:53-64`), which makes a record living in `_safe`/`_ledger`/`_hub`
OWNED because it is *"canonical BY CONSTRUCTION (it was placed there by the run, not carried along
by a fork)"*. The full matrix, bootstrap's archival, the double-fork naming and — critically for the
panel seam — exit status 0 on an inherited verdict are pinned by **S68**
(`safe-selftest.mjs:473-611`, the exit-status leg at `:611`).

**cs3 landed this wave** (`e81ec06`, `7c80c60`, `9b44f6f`): the classifier bin's entrypoint guard now
asks the runtime rather than `argv[1]` — `const isMain = typeof import.meta.main === "boolean" ? …`
(`safe-ownership.mjs:132-135`), driven by **S68b-cs3** (`safe-selftest.mjs:410`). The old
`argv[1]`-based guard is still quoted in `references/bin-architecture.md:89`; that quote is stale and
is filed as backlog `20260911-0625` — it is **not** cited as current behaviour anywhere in this RFC.

Also cs3's, and relevant to whether a fresh run can be seeded safely at all: `bootstrap-agents.mjs`
now refuses a milestone document it cannot parse instead of seeding an empty list
(`bootstrap-agents.mjs:122-129`), and reads approvals from the **resolved** record root rather than
cwd plus a relative dir name (`:228-233`, the defect it closes is backlog `20260808-0300`).

### 2.3 The fork-time ritual (the stance's own remedy)

`safe-protocol.md:875-975` is the ritual: verdict from the classifier, never hand-rolled (`:902-912`);
sanitized archive names (`:914-952`); `git mv` plus one `chore:` commit so *"history records a
rename"* (`:922-925`); and a *"What not to do"* list (`:954-975`) that forbids hand-rolling the
verdict, archiving from resume, deleting an inherited record, and archiving a record that lives in a
coordination worktree. Its framing is explicit that this is **not** an alternative to the write
guard:

> Two mechanisms cover this and they are complementary, not alternatives.
> — `safe-protocol.md:880`

### 2.4 Bootstrap's archival and resume's report

Bootstrap spawns the classifier and acts on the verdict (`bootstrap-agents.mjs:147-172`): archive
`run.json` + `agents/` under their 1001 names and seed fresh on `branch-mismatch` (`:160-170`), **die**
on `unreadable-run-json` because *"1001 is explicit: never archive what we cannot read"* (`:139`,
enforced at `:157-158`), and refuse to seed at all if the classifier itself fails or emits
unparseable JSON (`:151`, `:153`). Archival is *"an fs-level rename ONLY"* so the operator can
inspect the archive before it becomes history (`:144-145`).

Resume is the report-only counterpart: *"**Resume NEVER archives.** Archival fires ONLY in bootstrap
(1001) — this runbook classifies, reports and stops"* (`threadmill-resume/SKILL.md:179`), naming the
files bootstrap *would* create and printing the `cd_hint` verbatim (`:170-186`).

### 2.5 The panel

`threadmill-panel.mjs:1413-1436` carries `inherited` on every row, scans a ghost's agents with a
`null` beats dir so its counts stay honest (`:1419`), and hands the flag to the renderer under
decision 1402's *badge + demote, never hide* (`:1436`); `:1598` drops a ghost out of the needs-you
logic entirely. Decision 1402 chose that presentation precisely so *"the user still SEES the ghost
(it signals a repo whose bootstrap-side archival hasn't run)"*
(`1402-comms-fill-inherited-record-presentation.md:24-28`).

### 2.6 cs1's run opener — IN FLIGHT

cs1 answered thread `2026-09-11-0146-cs10-asks-cs1-run-opener-shape` at 06:15:24Z with the final
shape, implementing on `cs1/the-record-refuses-to-write-into-a-merge` (`66a899b`, `8c38e51`) and not
yet collected. Verbatim from the thread, condensed to what bears on this RFC:

- **Entry point:** `AGENT_ID=threadmill SAFE_BASE=run/<new> node safe-write.mjs --run --open <run_id>`
  — a sub-mode of the existing `--run`, Threadmill-only, no `--base` flag, `SAFE_BASE` required and
  authoritative over the committed FINISHED record.
- **The previous run's subtree:** *"archived, never deleted, never left in place — blob-preserving
  `git mv` into `.safe/planning/archive/v<N>-<prev_run_id>/{milestones,record/agents}/`"*, the new
  `run.json` keeping a `predecessor_runs` chain. cs1 states this is *"exactly the fork-time ritual's
  mechanics and exactly what wave 0 did by hand (ac311d9, v11-close-the-books)"*.
- **Refuses, never warns, in both directions:** any non-terminal `agents/*.json` (a live run is never
  displaced) and any merge/cherry-pick/rebase/unmerged-path state in the coordination worktree; both
  pinned in `safe-selftest` as S102-cs1.
- **Read paths untouched.** *"No `.gitignore`, no panel/safe-table/resume/bootstrap change, no new
  file name and no new location."*

The last bullet is load-bearing for §5: the sanctioned opener deliberately does **not** touch the
gitignore, and deliberately does **not** introduce a per-run subtree. It generalizes the archival
ritual instead.

**Why this run had to open by hand.** `git show ac311d9` is the concrete demonstration of the gap the
opener closes, in this repository, four hours ago:

> Made BY HAND, deliberately, and this is the justification: safe-write cannot open a new run in a
> reused `_safe`. Its base gate (safe-write.mjs:386-418) lets an explicit SAFE_BASE win only over an
> INHERITED record, and a record inside `_safe` is always OWNED (coordination-record, 0103-A) — even
> when its run is COMPLETE. Unsetting SAFE_BASE would mirror this run's commits onto the finished
> run's remote branch. Filed as backlog 20260911-1120 (high) in this commit; cs1 builds the
> sanctioned opener.

Its diffstat is fourteen pure renames at `0` changed lines — `git mv` into
`.safe/planning/archive/v11-close-the-books/{milestones,record/agents}/` — which is the
blob-preserving migration shape decisions 1202/1203 require, executed and verified in-repo.

## 3. The locked stances fix 3 touches

### 3.1 Decision 0102, option C — rejected, verbatim

Read via `git show 0eda9a2:.safe/planning/decisions/0102-safe-branch-creation-and-seeding.md`
(confirmed by `15194dd`, `chosen: A`, and one of the three *explicit user choices* in that batch —
`docs/rfcs/2026-07-11-safe-architecture-assessment.md:144-149`):

> - key: C
>   label: No branch — `.safe/` stays on whatever branch the worktree is on, just
>   gitignored-off-feature and committed only in the `_safe` worktree
>   tradeoff: This is the OLD anti-pattern the index.md explicitly rejects (master-record /
>   **branch-leak-via-gitignore**). Listed only to reject it.

**Scope, precisely.** 0102-C is about the **own** record: gitignoring the record *this* run is
writing. The ticket reads it the same way — *"Gitignoring the own record is the rejected
anti-pattern (decision 0102 option C)"* (`…foreign-gitignore.md:58-59`). Fix 3's second half
proposes gitignoring a **foreign** subtree on a non-run branch, which is a different object. So
0102-C does **not**, on its own text, forbid fix 3. It does establish that this repository has
already named "branch-leak-via-gitignore" an anti-pattern by name, and it is the reason the
tracked-record invariant is stated as an invariant rather than a preference — a constraint the
ticket carries forward at `:56-59` and the source RFC affirms at
`docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md:9-19`.

### 3.2 The resume runbook — the stance that fix 3 actually reopens

> - **The remedy is the fork-time ritual, not a gitignore.** The safe stays *tracked* (the locked
>   stance); leakage is prevented at write time and at fork time. The canonical ritual lives in the
>   `threadmill` skill, `references/safe-protocol.md` → "Forking off a run branch" — point the
>   operator there rather than restating it, so it stays current in one place.
>
> — `skills/threadmill-resume/SKILL.md:187-190` (the same sentence is generated into the three alias
> skills at `skills/threadmill-r/SKILL.md:188`, `skills/t-resume/SKILL.md:188`,
> `skills/t-r/SKILL.md:188`)

This one is unrestricted — it does not say "the own record", it says *a gitignore*, and it names the
alternative it prefers. It is the stance fix 3's second half reopens, and it is a **runbook
sentence, not a decision file**: there is no `decisions/` entry numbering it, so it has no recorded
options, no `confirmed_by`, and no stated cost of the road not taken. That is itself part of the
question in §6 — reversing it is cheap in bytes and expensive in trust, because four generated
documents tell operators this is settled.

## 4. The residual leak, measured on this repository today

All commands below are read-only, run at 2026-09-11 ~06:30Z.

**The leaked record.** `main` carries a tracked `.safe/` belonging to the *previous* run:

```
$ git ls-tree --name-only main .safe/
.safe/agents  .safe/backlog  .safe/checklist.md  .safe/confer  .safe/planning  .safe/run.json
$ git ls-tree --name-only main .safe/agents/ | wc -l
7
```
`main:.safe/run.json` reads `run_id: "close-the-books"`, `base_branch: "run/close-the-books"`,
`milestone_count: 7`, `updated: 2026-09-10T21:46:18Z`. So the leak the ticket describes is live here,
one merge old (`34a850f`, PR #48), and will be live again the moment this run's PR lands.

**The verdict.** From the main checkout, on `main`:

```
$ node ~/.claude/skills/threadmill/bin/safe-ownership.mjs \
    --safe-root /Users/m/projects/threadmill/.safe --cwd /Users/m/projects/threadmill --json
{ "verdict": "inherited",
  "reason": "run.json base_branch 'run/close-the-books' does not match this checkout's branch 'main' and no agent/session predicate matched",
  "matched_predicate": "branch-mismatch",
  "base_branch": "run/close-the-books", "current_branch": "main",
  "cd_hint": "git checkout run/close-the-books   # no worktree of this repo is on the run's base branch" }
# exit 0
```

And its pair, the live coordination worktree, so the exemption is measured and not assumed:

```
$ node …/safe-ownership.mjs --safe-root …/threadmill-worktrees/_safe/.safe --cwd …/_safe --json
{ "verdict": "owned", "matched_predicate": "coordination-record",
  "reason": "record lives in the '_safe' coordination worktree — the canonical safe home (0103-A), not a carried ghost",
  "base_branch": "run/clear-the-shelf", "current_branch": "run/clear-the-shelf", "cd_hint": null }
```

The classifier is correct on both. The question the ticket asks is what each **reader** then does.

### 4.1 What each reader does with that record on a fresh fork of `main`

| reader | asks the classifier? | what it does with the ghost | verdict |
|---|---|---|---|
| `safe-write.mjs` | yes, twice (`:400`, `:986`) | refuses the write with the `cd_hint`; stands down only for an explicit own-branch base | **covered** |
| `bootstrap-agents.mjs` | yes, by spawn (`:148-150`) | archives `run.json` + `agents/` to their INHERITED names, then seeds fresh | **covered** |
| `/threadmill-resume` | yes | names the archive files, prints the `cd_hint`, stops; never archives | **covered** |
| `threadmill-panel.mjs` | yes, in-process (`:75`) | INHERITED badge, demoted out of counts and needs-you | **covered** |
| `safe-table.mjs` | **no — it has no ownership import at all** | renders the foreign run as *this* checkout's run, exit 0, no marker | **NOT covered** |

`safe-table.mjs`'s imports on `run/clear-the-shelf` are `node:child_process`, `node:fs`, `node:path`,
`lib/beats-dir.mjs` and `lib/record-location.mjs` (`:35-41`) — no `ownership`, no `safe-ownership`,
no `classify`. Measured from the main checkout on `main`, with a clean environment:

```
$ env -u SAFE_WORKTREE -u SAFE_BEATS_DIR -u LEDGER_WORKTREE \
    node skills/threadmill/bin/safe-table.mjs --root /Users/m/projects/threadmill
run close-the-books · wave undefined/undefined · mode auto · pass ? · safe @ 5e26a10 · record /Users/m/projects/threadmill/.safe (cli)
| dot | id  | task … |
| G   | cb1 | Make the beat's failure impossi… | done |
… six more rows …
# exit 0
```

Seven agents of a finished, foreign run, rendered as the current run, green, with no INHERITED
marker and a success status. This is the ticket's *"present and authoritative-looking to every reader
on the forked branch"* (`…foreign-gitignore.md:34-35`) reduced from "every reader" to **exactly one
reader** — and it is the reader the orchestrator's decision tree and every resume read **first**
(`safe-table.mjs:2-4`). cs2 owns `safe-table.mjs` this wave and its spec explicitly excludes this:
*"`safe-ownership.mjs` self-detection — correct as is"*
(`cs2-the-table-reads-the-same-from-anywhere.md`, Out of scope). No backlog ticket covers it either.
So the gap is real, unclaimed, and **one import wide**.

(The `wave undefined/undefined` in that header is a separate, already-ticketed defect —
`20260911-1100`, cs2's — not part of this finding.)

### 4.2 The second residual: the guard protects the coordination worktree, not the fork

There is a subtler gap, and `ac311d9` found it from the other side. Both of `safe-write.mjs`'s
classifier calls are aimed at `safeWt`, and `safeWt` defaults to
`<parent>/<repo>-worktrees/_safe` (`safe-write.mjs:330`, `defaultSafeWorktree()` at `:314-329`) —
never at the feature checkout the operator is standing in. Combined with rule 2, that means:

- With an `_safe` worktree present — the normal state on any machine that has ever run Threadmill —
  the guard classifies `_safe`, gets `coordination-record` → OWNED, and **never looks at the leaked
  `.safe/` on the fork at all.** It is not that the guard passes the ghost; the ghost is not on the
  path it inspects.
- With no `_safe` worktree, `resolveSafeDir` returns null and the run dies at
  *"coordination worktree not found at …"* (`:962`) — a different, earlier refusal.
- The guard fires on the leaked record only when the writer is explicitly pointed at it
  (`SAFE_WORKTREE=<the fork>`), which is the familyhub repro's shape and exactly what fix 1 was
  built for.

So fix 1 closes the **write** leak (a run can no longer commit its record from a checkout that
merely carried it), and the fork-time ritual plus bootstrap's archival close the **seeding** leak.
What neither closes is a *reader* consulting the carried copy — and §4.1 is the one reader that does.
Backlog `20260911-1120` is the same rule 2 boundary seen from inside a reused `_safe`; cs1's opener
(§2.6) is its fix, and it needs no gitignore to work.

### 4.3 What the measurement means for the ticket's "Done when"

> A fresh run started in a checkout that inherited another run's committed safe finds that foreign
> record inert — the new run reads and writes only its own subtree, no tooling treats the foreign
> `run.json` as authoritative … — `…foreign-gitignore.md:74-77`

Measured against today's machine, that condition is met for four of the five readers and for both
write paths, by mechanisms the ticket predicted would exist and asked to be composed with. The
outstanding remainder is one reader with no classifier import. The ticket's premise — *"an inherited
record is still present and authoritative-looking to **every** reader"* — is no longer true, and it
was the whole argument for the belt-and-suspenders design.
