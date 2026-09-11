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

## 5. Options

### 5.0 One technical fact that reorders all three

**A `.gitignore` cannot make the leaked record inert, because the leaked record is tracked.** Git
consults ignore rules only for *untracked* paths. `main`'s `.safe/` is tracked — `git ls-tree -r
--name-only main -- .safe/agents/` lists every file — so adding `.safe/planning-<foreign>/` (or
`.safe/` itself) to `.gitignore` on `main` changes nothing about what a reader on a fork of `main`
finds on disk or in the tree. To actually remove it you need `git rm --cached`, and that is a
deletion of an already-leaked historical record, which the ticket itself puts out of scope:

> - Rewriting or deleting any already-leaked historical record (decisions 1202/1203 — content moves
>   verbatim, `.ledger.bak/` stays). — `…foreign-gitignore.md:82-83`

So fix 3's gitignore half can only ever act on a *hypothetical future* record that was never
committed on the shared branch — and for that record, the gitignore is redundant with the write-side
guard (§2.1) and the fork ritual (§2.3), which already prevent it from being committed there. The
gitignore is not merely stance-colliding. Against the leak this repository actually has, **it is
inert.**

### 5.1 Option A — close the ticket; the landed mechanisms suffice

Mark `20260807-2245` `status: closed` with the disposition "superseded by decisions 1001/1004 + the
fork-time ritual + the run opener; the one measured remainder is ticketed separately", and file that
remainder as its own ticket: *`safe-table.mjs` renders an inherited record as the live run* (§4.1) —
one import of `classify` from `lib/ownership.mjs` plus a header marker and honest counts, mirroring
what the panel already does under decision 1402.

- **Cost.** The close itself is a front-matter edit. The remainder ticket is roughly a dozen lines in
  `safe-table.mjs` plus one `safe-selftest` scenario, in a file cs2 is already holding this wave
  (so it wants its own milestone in a later wave, not a hand-off mid-flight).
- **Risk.** The leak stays *cosmetically* present on `main` forever — a fork still carries a stale
  record, and a reader added tomorrow without a classifier call silently re-opens the class. That
  risk is bounded by making the classifier call the documented norm for any new record reader; it is
  not bounded today by anything but review.
- **Migration.** None. No record moves, no history is touched, nothing to migrate.
- **What it gives up.** The ticket's literal "Done when" — *"the new run reads and writes only its
  own subtree"* — is never satisfied, because runs keep sharing one `.safe/` and coexist by
  *archival* rather than by *scoping*. The outcome is equivalent; the mechanism is not the one the
  ticket named.

### 5.2 Option B — subtree-scoped record, no gitignore

Give each run its own subtree (`.safe/planning-<slug>/` + its own `run.json`) so two runs' records
coexist in one tree without either claiming to be *the* record. Drop the gitignore half entirely,
keeping the locked stance intact.

- **Cost.** High, and it is concentrated in the most safety-critical code in the repo. `<SAFE>` is
  resolved by `lib/record-location.mjs` for every bin (`safe-write`, `safe-table`,
  `safe-ownership`, `bootstrap-agents`, `scr-audit`, `safe-beat`, `confer`, the panel) under
  decision 1601's ladder; a per-run level below `<SAFE>` adds a second resolution axis — *which run's
  subtree* — to all of them, plus `run.json`'s own discovery (today it is `<SAFE>/run.json`, a single
  known path that decisions 1601-1604 spent a whole area stabilizing). The classifier's seven rules
  (`lib/ownership.mjs:30-65`) are written against one record per checkout and would need a per-subtree
  verdict, which changes what `inherited` even means; S68's eleven sub-cases and S70 are written
  against the one-record shape.
- **Risk.** High. This is a change to the record model during the same period in which
  `20260911-1120`, `20260911-1130`, `20260909-2100` and `20260910-0100` show the *existing* one-record
  resolution still being stabilized. It is also the change most likely to produce a half-migrated
  state, which decision 1204 already identifies as *"the one state where guessing is unforgivable"*
  (`safe-selftest.mjs:1615`).
- **Migration.** Blob-preserving `git mv` of `<SAFE>/{run.json,agents,threads,…}` into
  `<SAFE>/planning-<slug>/`, one commit, renames visible in history — the 1202/1203 shape, and
  exactly the mechanics `ac311d9` and cs1's opener already execute. That part is genuinely solved.
- **What changed since the ticket.** cs1's opener (§2.6) delivers B's *purpose* — two runs' records
  coexisting in one tree with exactly one of them live — through versioned archive subtrees
  (`.safe/planning/archive/v<N>-<prev_run_id>/`) instead of per-run live subtrees. This repository
  already holds four of them (`v8-comprehensive-repair` … `v11-close-the-books`). B would be a second
  mechanism for an outcome the first already reaches, which is the duplication decision 1001 exists
  to prevent.

### 5.3 Option C — the ticket's full fix, gitignore included

B, plus `.gitignore` entries for foreign safe subtrees on non-run branches.

- **The stance it reopens.** `skills/threadmill-resume/SKILL.md:187` — *"The remedy is the fork-time
  ritual, not a gitignore. The safe stays tracked (the locked stance)"* — generated verbatim into
  `threadmill-r`, `t-resume` and `t-r` at `:188`. Reversing it means editing four documents that
  currently tell operators the question is settled, and doing so without a decision file to point
  at, because none numbers this stance. It also brushes against decision 0102-C's named anti-pattern
  (*"master-record / branch-leak-via-gitignore"*, `0eda9a2:…/0102-…md`) — not a direct violation on
  the text, since 0102-C scopes to the own record (§3.1), but the same phrase.
- **Cost.** B's entire cost, plus the four-document stance reversal, plus a new `.gitignore`
  maintenance surface (which subtrees are foreign is a *per-branch, per-run* question, and
  `.gitignore` is a tracked file that itself rides forks).
- **Risk.** Beyond B's: a gitignored foreign subtree is invisible where decision 1402 deliberately
  chose visibility — *"the user still SEES the ghost (it signals a repo whose bootstrap-side archival
  hasn't run)"* (`1402-…md:24-28`). Hiding it re-creates option B-of-1402, which was rejected for the
  precise reason that *"a mis-classification silently disappears a real run"*.
- **And it does not work.** Per §5.0, against this repository's actual leak the gitignore is inert;
  the only leak it could prevent is one the write guard and the fork ritual already prevent.
- **Migration.** B's, plus nothing that helps — because untracking the existing leak is out of scope
  by the ticket's own terms.

### 5.4 Side-by-side

| | A — close it | B — subtree-scope | C — B + gitignore |
|---|---|---|---|
| closes the measured remainder (§4.1) | yes, as its own ticket | incidentally | incidentally |
| effect on the leak that exists on `main` | none (already inert to 4/5 readers) | none | **none — a gitignore cannot untrack** |
| touches the record model / resolver ladder | no | yes, every bin | yes, every bin |
| reopens a locked stance | no | no | **yes**, `threadmill-resume/SKILL.md:187` ×4 docs |
| duplicates a mechanism that already shipped | no | yes (cs1's archive subtrees) | yes |
| migration | none | `git mv`, 1202/1203-shaped | same |
| satisfies the ticket's literal "Done when" | no | yes | yes |

## 6. Decision-queue entry

Paste the block below verbatim as `<SAFE>/planning/decisions/2001-record-model-subtree-scoped-safe.md`
(or into a `human-escalations/` note). One question, three options, a recommendation.

```yaml
---
id: 2001-record-model-subtree-scoped-safe
area: record-model
raised_by: cs10 (run clear-the-shelf)
created: 2026-09-11T06:40:00Z
status: to-confirm
recommended: close-superseded
chosen:
confirmed_by:
affects_milestones: []
artifact: docs/rfcs/2026-09-11-subtree-scoped-safe.md
cites: ["backlog:20260807-2245-subtree-scoped-safe-foreign-gitignore", "decision:1004", "decision:1001", "decision:0102", "decision:1402", "decision:1202", "decision:1203"]
options:
  - key: close-superseded
    label: "Close PR #27 fix 3 as superseded. Keep the record one-per-checkout and tracked; keep the stance. File the ONE measured remainder as its own ticket: safe-table.mjs must ask the ownership classifier."
    tradeoff: "Costs a front-matter edit plus a ~dozen-line ticket. Leaves the leak cosmetically present on main forever and relies on review to keep new record readers calling the classifier. Does not satisfy the ticket's literal 'reads and writes only its own subtree'. Recommended."
  - key: subtree-scope-no-gitignore
    label: "Build the subtree-scoped record (.safe/planning-<slug>/ + its own run.json); drop the gitignore half."
    tradeoff: "Satisfies the ticket literally and keeps the locked stance. But it adds a second resolution axis to lib/record-location.mjs and every bin that consumes it, redefines what `inherited` means for the 1001 classifier, and rewrites S68/S70 — a record-model change made while one-record resolution is still being stabilized (20260911-1120/-1130, 20260909-2100, 20260910-0100). Migration is solved (blob-preserving git mv, 1202/1203). Largely redundant: cs1's run opener already delivers coexistence via .safe/planning/archive/v<N>-<run_id>/, of which this repo holds four."
  - key: full-fix-with-gitignore
    label: "The ticket as filed: subtree-scoped record PLUS .gitignore of foreign safe subtrees on non-run branches."
    tradeoff: "Reopens a locked stance ('the remedy is the fork-time ritual, not a gitignore' — threadmill-resume/SKILL.md:187, generated into three alias skills at :188) with no decision file numbering it, and re-creates the hiding that decision 1402 rejected. And it is INERT against the leak that exists: main's .safe/ is TRACKED, and git consults ignore rules only for untracked paths — making it inert would require `git rm --cached`, which the ticket itself puts out of scope (1202/1203)."
---

## Question

PR #27's fix 3 asked for a subtree-scoped safe **and** a `.gitignore` of foreign safe subtrees on
non-run branches, so that a record carried onto a fork is inert rather than authoritative. Since it
was filed (2026-08-07) five of the mechanisms it said to compose with have landed, and one is in
flight. Do we still build fix 3, and if so which half?

## What changed since the ticket was filed

Fixes 1 and 2 shipped (decision 1004): `safe-write.mjs:964-1000` refuses a write from an INHERITED
checkout with the classifier's `cd_hint`, and `:386-409` lets an explicit base win over a carried
record — both pinned by S70. The 1001 classifier is the single predicate
(`lib/ownership.mjs:30-65`, S68). The fork-time ritual is documented
(`references/safe-protocol.md:875-975`). Bootstrap archives an inherited record and seeds fresh
(`bootstrap-agents.mjs:133-172`). Resume reports and never archives
(`threadmill-resume/SKILL.md:179-192`). The panel badges and demotes the ghost
(`threadmill-panel.mjs:1413-1436`, `:1598`; decision 1402). cs1's sanctioned run opener is in flight
and explicitly touches **no** `.gitignore` and **no** read path.

## The leak, measured on this repo today (read-only, 2026-09-11 ~06:30Z)

`main` carries run `close-the-books`' tracked `.safe/` (7 agents, `base_branch:
run/close-the-books`), one merge old. The classifier calls it `inherited` / `branch-mismatch`,
exit 0. Of the five readers, **four already act correctly** (safe-write refuses, bootstrap archives,
resume reports, the panel badges + demotes). **One does not:** `safe-table.mjs` imports no ownership
classifier at all (`:35-41`), and rendered from the main checkout on `main` it prints
`run close-the-books · wave undefined/undefined` and seven green rows of a finished foreign run,
exit 0, with no INHERITED marker — and it is the reader the orchestrator's decision tree and every
resume read first. Nothing in this run claims it (cs2's spec excludes it) and no backlog ticket
covers it.

## Recommendation & why

**`close-superseded`.**

1. **The ticket's premise no longer holds.** Its argument for belt-and-suspenders was that an
   inherited record is *"present and authoritative-looking to every reader on the forked branch"*.
   Measured today it is authoritative-looking to exactly **one** reader, and the fix for that reader
   is one import — not a record-model change.
2. **The gitignore half cannot do the job.** `main`'s `.safe/` is tracked, and git consults ignore
   rules only for untracked paths, so a `.gitignore` leaves the leaked record exactly where it is.
   Making it inert needs `git rm --cached`, which the ticket itself rules out of scope under
   decisions 1202/1203. The only leak a gitignore could prevent is one the write guard and the fork
   ritual already prevent. It buys nothing and costs a locked stance.
3. **The subtree half has been overtaken.** cs1's opener reaches the same outcome — several runs'
   records coexisting in one tree with exactly one live — by archiving into
   `.safe/planning/archive/v<N>-<run_id>/`, which this repository already does four times over and
   which `ac311d9` demonstrated by hand with fourteen pure `git mv` renames. Building per-run live
   subtrees as well would be a second mechanism for one outcome, which is the duplication decision
   1001 exists to prevent.
4. **The cost sits in the wrong place.** B and C both add a resolution axis to
   `lib/record-location.mjs` and to every bin that consumes it, and redefine `inherited` for the
   locked classifier — while four open tickets show one-record resolution still being stabilized.
   Option A's residual risk (a future reader added without a classifier call) is real but is a
   review norm, not a refactor.

**If the answer is not A:** prefer `subtree-scope-no-gitignore` over the full fix. It satisfies the
ticket's "Done when" and keeps the stance; the gitignore adds only the stance reversal and the
hiding that 1402 rejected, and — per §5.0 of the RFC — no effect.

## Follow-ups either way

- File `safe-table.mjs asks the ownership classifier` as a backlog ticket (the §4.1 remainder);
  `safe-table.mjs` is cs2's this wave, so it wants a later milestone, not a mid-flight hand-off.
- `references/bin-architecture.md:89` still quotes `safe-ownership.mjs`'s pre-cs3 `argv[1]`
  entrypoint guard — already filed as backlog `20260911-0625`.
```
