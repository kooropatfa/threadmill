# Human escalation — the subtree-scoped safe: one decision, ready to answer

**Opened** 2026-09-11T07:20:00Z by `threadmill`, run `clear-the-shelf`.
**Needs** one answer from the user. Nothing is blocked meanwhile — every other milestone of this run
proceeds; only backlog ticket `20260807-2245` stays open until this is answered.

## The question

PR #27's fix 3 asked for a **subtree-scoped safe** *and* a **`.gitignore` of foreign safe subtrees on
non-run branches**, so a record carried onto a fork is inert rather than authoritative. Since it was
filed (2026-08-07), five of the mechanisms it said to compose with have landed and one more is in
this run. Do we still build fix 3 — and if so, which half?

## The recommendation: `close-superseded`

Close fix 3. Keep the record one-per-checkout and tracked. Keep the locked stance. File the one
measured remainder (`safe-table.mjs` must ask the ownership classifier) as its own ticket — done:
backlog `20260911-0715`.

**Why, in the RFC's order** (`docs/rfcs/2026-09-11-subtree-scoped-safe.md`, 525 lines, every claim
pinned to `file:line` on the run branch, zero `UNVERIFIED:` markers):

1. **The premise no longer holds.** The ticket argued an inherited record is "present and
   authoritative-looking to *every* reader". Measured today it is authoritative-looking to exactly
   **one** — `safe-table.mjs` — and that reader's fix is one import, not a record-model change.
2. **The gitignore half cannot do the job at all.** `main`'s `.safe/` is **tracked**, and git consults
   ignore rules only for untracked paths. A `.gitignore` would leave the leaked record exactly where
   it is; making it inert needs `git rm --cached`, which the ticket itself rules out of scope under
   decisions 1202/1203. It buys nothing and costs a locked stance.
3. **The subtree half is overtaken.** cs1's new `--run --open` reaches the same outcome via
   `.safe/planning/archive/v<N>-<run_id>/` — this repo already holds four such archives, and commit
   `ac311d9` demonstrated the move by hand in fourteen pure `git mv` renames. Building per-run live
   subtrees too would be a second mechanism for one outcome.
4. **The cost sits in the wrong place.** Options B and C both add a resolution axis to
   `lib/record-location.mjs` and every consumer, and redefine `inherited` for the locked classifier,
   while four open tickets show one-record resolution still being stabilised.

**If not (A):** prefer `subtree-scope-no-gitignore` over the full fix.

## What to answer

`close-superseded` (recommended) · `subtree-scope-no-gitignore` · `full-fix-with-gitignore`.

On `close-superseded` the orchestrator stamps `20260807-2245` as `rejected` with this escalation as
the reason and the RFC as the record. On either alternative it becomes a milestone in a later run —
not this one, which is already past its plan.

## ANSWERED — 2026-09-11T08:19:30Z

The user chose **`close-superseded`** ("napraw subtree-scoped safe tak jak mówiłeś"), after asking for
the orchestrator's own opinion and hearing the decision-0701 argument. Backlog `20260807-2245` is
stamped `rejected` / `resolution: superseded` with this file as the reason. The condition (the
classifier norm + `safe-table` asking) is milestone `cs12`. Nothing further is owed to the user here.
