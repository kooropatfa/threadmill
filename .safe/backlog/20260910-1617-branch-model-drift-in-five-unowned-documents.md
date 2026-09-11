---
id: 20260910-1617-branch-model-drift-in-five-unowned-documents
title: The safe's branch model is still stated as "the default branch" in five documents no milestone owns
status: fixed
type: defect
origin: "run:finish-the-class · milestone:fc6-one-branch-model-for-the-safe · backlog:20260807-2245-safe-branch-model-doc-drift (its unowned remainder) · rfc:docs/rfcs/2026-07-11-safe-architecture-assessment.md §3.2 / §7 rec. 3"
priority: medium
fixed_by: cb5  # run close-the-books, milestone cb5-the-branch-model-in-every-remaining-document
tracked_by: 20260910-2210-branch-model-drift-in-the-unowned-reference-documents  # the remainder this ticket's repro enumerates but cb5 does not own
created: 2026-09-10T16:17:00Z
updated: 2026-09-10T22:10:00Z
cites: ["decision:1304", "decision:1503", "decision:1601", "§3.2"]
---
# The safe's branch model is still stated as "the default branch" in five documents no milestone owns

## Context

`fc6` settled ONE branch model across the two files it owns — `references/safe-protocol.md` (new
canonical section *Where the safe lives*, commit `0dba041`) and `skills/threadmill/SKILL.md:248`
(commit `6f46ed0`): the record is committed on the run's **coordination branch** (`SAFE_BRANCH` →
`field.yml safe.branch` → `safe`, decision 1601's ladder), forked off the **run's base branch**
(`SAFE_BASE` → `run.json.base_branch` → refuse — never the remote default; decision 1503), with the
never-pushed local `safe` branch described as the DEFAULT rather than the invariant (`safe.push`,
decision 1302; canonical paragraph: `docs/rfcs/2026-07-11-safe-push-design.md` → "Canonical branch
model", decision 1304).

Ticket `20260807-2245-safe-branch-model-doc-drift` scoped the doc-side fix to `README.md`,
`docs/feature-catalog.md`, `safe-protocol.md` and `SKILL.md`. `README.md` is clean and the two
skill files are now done, so that ticket's remainder is `docs/feature-catalog.md` — plus four more
documents the §3.2 catalogue never enumerated. None of them is in any `owns` of run
`finish-the-class` (`fc5` owns `peasant-comms.md` + `launch-modes.md`, threaded separately as
`2026-09-10-1616-fc6-asks-fc5-branch-model-wording`; `field-yml-schema.md` was `wc2`'s in the
previous run and already documents `safe.dir`/`safe.branch`/`safe.push` correctly in its `safe:`
section — only two of its prose lines drifted).

## Repro

At commit `6f46ed0` on `fc6/one-branch-model-for-the-safe`:

```sh
rg -n 'default branch' docs/feature-catalog.md \
   skills/threadmill/references/handoffs.md \
   skills/threadmill/references/confer-protocol.md \
   skills/threadmill/references/field-yml-schema.md \
   skills/threadmill/references/remediation.md \
   skills/threadmill-save/SKILL.md
```

- `docs/feature-catalog.md:46` — "`safe-write.mjs` — the single lock-guarded path for ALL `.safe/`
  writes on the default branch"; `:156` — "default branch, durable, material-transition cadence".
- `skills/threadmill/references/handoffs.md:48` — "safe dir: `<abs path to .safe/ on the default
  branch>`"; `:74` — "coordination is `.safe/` (default branch)"; `:78` — "the handoff lives **on
  the default branch**, written via `bin/safe-write.mjs`". All three are wrong the same way: a
  handoff written through `safe-write.mjs --stage` lands in `_safe`, i.e. on the coordination
  branch, exactly like the rest of the record.
- `skills/threadmill/references/confer-protocol.md:14` — "default branch *per turn* — exactly the
  per-minute default-branch spam the safe forbids" (the anti-pattern is real; its branch is not).
- `skills/threadmill/references/field-yml-schema.md:82` — "`multi_agent`: safe behavior. auto-on
  when `.safe/` exists on the default branch"; `:393` — "so on the default branch it is at most
  ~`safety_fold` stale".
- `skills/threadmill/references/remediation.md:37` — "minute-cadence commits landing on the default
  branch" (same anti-pattern, same wrong branch).
- `skills/threadmill-save/SKILL.md:16` — "the safe is the run record; on disk it is `.safe/` on the
  default branch".

Observable consequence, unchanged from the parent ticket: a reader who follows any of these lines
looks for the record on the repository's default branch. On this repo the live record is on the
coordination branch off `run/finish-the-class`, and `main` carries an older run's `.safe/` — so the
documented lookup finds nothing, or the wrong run.

## Proposed fix

Word-level, one sentence per document, no restatement of the model:

- Replace "on the default branch" with "on the run's coordination branch" and point at
  `references/safe-protocol.md` → *Where the safe lives* (which itself defers to decision 1304's
  canonical paragraph).
- For the two anti-pattern lines (`confer-protocol.md:14`, `remediation.md:37`) the fix is just the
  branch noun: the rule is "no per-minute commits on the record branch".
- `handoffs.md` additionally needs `:48`/`:74`/`:78` to say the handoff is committed *with* the
  record (through `_safe`), not on the default branch.
- `field-yml-schema.md:82` should read "auto-on when the record (`safe.dir`, default `.safe/`)
  exists" — the auto-detection is about the record's presence, not any branch.

## Out of scope

- Re-opening the model (locked: decisions 0101-B/0102-A + 1302/1303/1304, ladder 1601, base 1503).
- Renaming the `safe/<slug>-planning` convention — still its own open decision.
- `peasant-comms.md` / `launch-modes.md` — `fc5`'s files this wave; threaded, not ticketed.

---

## Fix landed — cb5 (run `close-the-books`, branch `cb5/the-branch-model-in-every-remaining-document`)

**What cb5 owned, and what it did.** The milestone's `owns` is four canonical sibling SKILL.md
files plus their generated alias mirrors. Every branch-model claim in them now **defers to
`references/safe-protocol.md` → *Where the safe lives*** by name; none restates the model, because
the failure this ticket describes IS the same sentence written five different ways.

| document | claim removed | how it now reads |
|---|---|---|
| `skills/threadmill-save/SKILL.md:16` | "`.safe/` on the default branch" (this ticket's own repro line) | the record dir on the run's **coordination branch**, + the pointer, + "resolve it, never retype it" |
| `skills/threadmill-save/SKILL.md:176` | "Safe writes are pushed for you by the safe-write helper" — unconditional | mirrored for you **only when `safe.push` is ON**; off (the default) the local commit IS the durable save, so the pre-`/clear` gate has nothing to check on the record's branch |
| `skills/threadmill-report/SKILL.md:14` | "fallback `origin` + default branch" — a base guessed from the repo default | base is `SAFE_BASE` → `run.json.base_branch`, never guessed; the fetch itself is conditional on the mirror; + the pointer incl. "Reading it — resolve a ref, never assume a branch" |
| `skills/threadmill-resume/SKILL.md:3` (description) | "`.safe/` on the default branch, falling back to legacy `.ledger/`/`.agents-hub/`" | record dir on the coordination branch + the pointer; the legacy half also went, because the body has said HARD ERROR since the rename |
| `skills/threadmill-resume/SKILL.md:12`, `:22`, `:23` | the safe "on the default branch"; an unconditional fetch-first | coordination branch + `safe-resolve.mjs --print dir/--print branch`; fetch only when the record can arrive from elsewhere (mirror ON, or another clone/machine) |
| `skills/threadmill-resume/SKILL.md:47` | handoff lookup "prefer the fetched default branch" | the freshest ref that actually CARRIES the record — `_safe`'s HEAD, and `<remote>/<base>` only with the mirror on — and say which ref answered |
| `skills/threadmill-resume/SKILL.md:217` | "cross-machine → `run.json.threadmill.last_monitor_pass`" — unconditional | that clock **exists at all only with the mirror ON**; with it off it is not stale, it is absent (fc6's point 3 to fc5, thread `2026-09-10-1616`) |
| `skills/threadmill-parallel-planning/SKILL.md:111` | resume check keyed on `index.md` "on the default branch" | on the run's coordination branch — the one the resolver two sections above already names |
| `skills/threadmill-parallel-planning/SKILL.md:92`, `:394` | an unconditional fetch, and "the boot ritual's `git fetch` first guarantees the latest committed state" | both conditional on the mirror; with it off the local coordination branch already IS the record |

**The three greps, on the twelve owned files (4 canonical + 8 mirrors):**

- `rg -i "default branch|default-branch"` → 2 hits, both the deliberate negation
  "**never guessed from the repo's default branch**" in `threadmill-report` + its mirror.
- `rg -- '-B safe|refs/heads/safe|the `safe` branch'` → **exit 1, no hits.**
- `rg -i "travels with|transferable|committable|another machine|cross-machine|pushed for you"` →
  every hit is now qualified on `safe.push` in the same sentence or the next one.

**Mirrors are generated, and provably so.** Only the canonical `skills/<name>/SKILL.md` files were
edited; `node skills/_aliases/generate-aliases.mjs` produced all eleven mirrors, eight of which
changed, and a re-run leaves `git status` **empty**. Each mirror body was checked byte-identical to
its canonical below the frontmatter. `t-s` and `t-save` are NOT in cb5's `owns` although `t-scr` is
and all three mirror `threadmill-save` — an omission in the milestone, not a licence to ship two of
a canonical's three mirrors stale.

**Gate:** `node skills/threadmill/bin/selftest.mjs` → **exit 0, four PASS** (safe-selftest 112/112,
panel-selftest 78/78, panel-config, scr-audit) — same as the baseline measured before any edit.
The panel harness needs an unsandboxed bind; sandboxed it reports COULD-NOT-RUN and the suite
exits 2.

**Coordination:** thread `2026-09-10-2155-cb5-asks-cb7-branch-model-pointer-wording` hands `cb7`
the pointer form and the replacement clause for each of the three claims, plus the two seams where
cb5's files point into `handoffs.md` (the pre-`/clear` push gate, and the handoff lookup).

**What cb5 deliberately did NOT touch, and why.** Five of the six documents this ticket's Repro
enumerates are outside `cb5`'s `owns`, so the drift in them is untouched and still real — that is
why this ticket carries `tracked_by`, and closing it must not be read as closing them:

| document | line(s) still drifted | owner |
|---|---|---|
| `skills/threadmill/references/handoffs.md` | 48, 74, 78 | **`cb7`** — **landed** (`2eae438`, `b947fcb`; collected into `run/close-the-books` at `95ed332`), confirmed in thread `2026-09-10-2157` |
| `skills/threadmill/references/launch-modes.md` | 302 (`:48` is CORRECT — it describes the harness bug, and `cb7` agrees it must not be swept) | **`cb7`** — **landed**, same commits |
| `docs/feature-catalog.md` | 46, 156 | none — `20260910-2210` |
| `skills/threadmill/references/field-yml-schema.md` | 82, 393 | none — `20260910-2210` |
| `skills/threadmill/references/remediation.md` | 37 (anti-pattern noun) | none — `20260910-2210` |
| `skills/threadmill/references/confer-protocol.md` | 14 (anti-pattern noun) | none — `20260910-2210` |
| `skills/threadmill-parallel-planning/references/planning-safe.md` | 6, 371 | none — **not in this ticket's repro at all**; `20260910-2210` |
| `skills/threadmill/references/peasant-comms.md` | 131, 134 (anti-pattern noun) | none — `20260910-2210` |

`skills/threadmill/SKILL.md` and `references/safe-protocol.md` were read as the source and never
edited — `fc6` settled both. The `safe/<slug>-planning` naming convention was left alone: still its
own open decision.
