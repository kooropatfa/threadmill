---
id: 20260807-2245-safe-branch-model-doc-drift
title: Four live documents state three different branch models for the safe
status: fixed
type: defect
origin: "run:repair/comprehensive · milestone:rf3 · decision:1304 (defer-to-backlog-with-routing) · spec §7.1 · rfc:docs/rfcs/2026-07-11-safe-architecture-assessment.md §3.2/§6 G3"
priority: medium
fixed_by: fc6  # run finish-the-class, PR #47
created: 2026-08-07T22:45:00Z
updated: 2026-09-11T07:15:16Z
cites: ["§7.1", "decision:1304"]
---
# Four live documents state three different branch models for the safe

## Context

The §7.1 assessment (`docs/rfcs/2026-07-11-safe-architecture-assessment.md` §3.2) found the safe's
branch model stated four different ways across live, normative documents, while the code implements
a fifth combination. Decision 1304 chose `defer-to-backlog-with-routing`: area C's SKILL.md
milestones and area D's wording sweep absorb whatever falls in their lanes, and rf3 tickets the
rest. Verified at run-branch commit `c7b21c1`: **no milestone of run `comprehensive-repair` has this
in its `done_when`** — rc1/rc3/rc4 own `skills/threadmill/SKILL.md` for the pr/24 merge, the
dispatch/approvals wording and the durable-capture rule; rd2a and rr2 own `README.md` and
`docs/feature-catalog.md` for *word-level* `ledger`/`traktor` sweeps (a semantic claim like "on the
default branch" contains neither word); rb3 owns a fork-ritual section of `safe-protocol.md`. So the
whole gap is unowned, hence this ticket.

The canonical statement already exists and is normative — the rf1 design doc,
`docs/rfcs/2026-07-11-safe-push-design.md` §"Canonical branch model (decision 1304)": the git tier
is written on a dedicated **local `safe` branch** through the `_safe` worktree, forked from
`run.json.base_branch` (the run branch, recorded at bootstrap, never guessed, not necessarily the
repository default); with `safe.push: false` nothing is pushed, with `safe.push: true` the record is
mirrored by plain push to `<remote>/<base_branch>`. This ticket is the doc-side alignment to that
paragraph, nothing more — it does not re-open the model.

## Repro

At commit `c7b21c1` on `repair/comprehensive` (line numbers are that commit's):

```sh
rg -n 'default branch' README.md docs/feature-catalog.md \
   skills/threadmill/references/safe-protocol.md skills/threadmill/SKILL.md
```

- `README.md:123` — "Lives in `.safe/` on the default branch".
- `skills/threadmill/references/safe-protocol.md:4,33,55,81,83,97,200,216` — default branch
  throughout; `:81` "The safe lives on the default branch (check
  `git symbolic-ref refs/remotes/<remote>/HEAD`)".
- `docs/feature-catalog.md:34,114` — "on the default branch".
- `skills/threadmill/SKILL.md:240` — self-contradicts inside ONE paragraph: opens with "the git
  tier is `.ledger/` on the default branch", then "The git tier lives on a dedicated LOCAL `safe`
  branch (never master, never pushed) … (decisions 0101/0102)", then "Other agents' statuses live
  on the default branch — `git fetch <remote> <base>` BEFORE reading them".

Meanwhile the code resolves the base from `run.json.base_branch` — the **run** branch
(`skills/threadmill/bin/safe-write.mjs:186-235`) — and pushes it to the remote
(`:474`, `:1254`).

Observable consequence: a reader who follows `README.md:123` or `safe-protocol.md:81` looks for the
record on the repository's default branch. On this repository at the time of filing, the live run's
record is on `repair/comprehensive` (locally and on `gh`), and `gh/main` carries only an unrelated
older run's `.ledger/` — so the documented lookup finds either nothing or the wrong run.

## Proposed fix

One canonical paragraph, one owner, pointers everywhere else:

- Point `README.md:123`, `safe-protocol.md` (all eight lines), `docs/feature-catalog.md:34,114` and
  `SKILL.md:240` at the rf1 design doc's "Canonical branch model" paragraph; restate the model in
  at most one sentence per document, never in each document's own words.
- `SKILL.md:240` additionally needs the three-way self-contradiction removed: the "statuses live on
  the default branch — `git fetch` before reading" instruction must be rewritten for whichever
  model ships (with `safe.push` off there is nothing to fetch; with it on the fetch target is
  `<remote>/<base_branch>`, not the default branch).
- Sequence this AFTER area B's `safe.push` implementation lands, so the docs describe shipped
  behavior rather than a design; the design doc is the source either way.

## Done when

`rg -n 'default branch' README.md docs/feature-catalog.md skills/threadmill/references/safe-protocol.md skills/threadmill/SKILL.md`
returns only lines that are either (a) about a repository's *code* default branch, not the safe, or
(b) a pointer to the canonical paragraph — and no single paragraph states two different branch
models.

## Out of scope

- Re-opening the branch model itself (locked: decisions 0101-B/0102-A + 1303/1304, canonical text
  in `docs/rfcs/2026-07-11-safe-push-design.md`).
- Historical documents, handoffs and run-branch records — never rewritten (decision 1202).

## Fixed

Closed by `fc6` in run `finish-the-class` (PR #47). safe-protocol.md gained the canonical section 'Where the safe lives — ONE branch model': three separate answers (record dir / coordination branch / run base), none of them the default branch by rule; the never-pushed local branch is the DEFAULT, not the invariant.

Stamped by the orchestrator at run close, after verifying the evidence on `main` — the previous
close left every one of these reading `open` while the code was already merged, which is the exact
`tracked_by:`/`fixed_by:` discipline this run locked and then failed to apply to itself.

## Decision pending — cs10, run clear-the-shelf (2026-09-11T07:15:16Z)

**Not fixed, and deliberately so — this ticket ends in a human decision, which is the whole point of milestone `cs10`.** The RFC is `docs/rfcs/2026-09-11-subtree-scoped-safe.md` (525 lines, 4 atomic commits, ZERO `UNVERIFIED:` markers; every `file:line` re-pinned on the run branch because cs10's fork point predated cs1 and cs3). Recommendation: **`close-superseded`** — close fix 3, keep the record one-per-checkout and tracked, keep the stance, and file the one measured remainder as its own ticket. Three reasons the RFC establishes with measurements rather than argument: (a) the ticket's premise no longer holds — an inherited record is authoritative-looking to exactly ONE reader today, not "every reader", and that reader's fix is one import; (b) **the gitignore half cannot do the job at all** — `main`'s `.safe/` is TRACKED, and git consults ignore rules only for untracked paths, so a `.gitignore` leaves the leaked record exactly where it is; making it inert would need `git rm --cached`, which the ticket itself rules out under decisions 1202/1203. It buys nothing and costs a locked stance; (c) the subtree half is overtaken by cs1's opener, which reaches the same outcome through `planning/archive/v<N>-<run_id>/`. **Status stays `open` pending the user's answer** — the orchestrator does not get to close a ticket by agreeing with its own run's RFC. Escalation filed under `human-escalations/`.
