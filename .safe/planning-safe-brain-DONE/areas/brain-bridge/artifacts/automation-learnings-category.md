# Brain dimension: `automation_learnings` (self-improvements)

> **Status:** PR-ready artifact. This file is the authoring source for a single, human-landed
> PR to `kooropatfa/brain` (the Brain ENGINE repo's convention surface) that adds the
> `automation_learnings` knowledge dimension. **Open-only — never self-merged.** The actual PR
> body the user pastes lives in the sibling file `automation-learnings-pr-description.md`.
>
> Owning milestone: `f9-brain-automation-learnings-pr` (area `brain-bridge`, planning id `m-bb4`).
> Governing decisions: `0201` (capture format → `hint: automation_learnings`), `0202`
> (run-finish-only firing), `0203` (ask-once-default-yes). Consumer: `f6` / `m-bb2`
> (`threadmill-save` ships the run-distillate here via `hint: automation_learnings`).

---

## 1. What this dimension is

`automation_learnings` is the Brain's **self-improvement** dimension: the place where lessons from
**running the automation itself** are kept. Where the existing dimensions describe the *product*
and the *company* (technical, business, product, design, user), `automation_learnings` describes
the **machine that builds them** — the Threadmill multi-agent run, the safe, the skills, the
handoff/resume contract, the confer loop, the launch modes.

It exists because the run-distillate produced at the end of every Threadmill run (`## Run
distillate` — what broke / how it was fixed / not-yet-recorded learnings, authored by `m-bb1`,
shipped by `m-bb2`) needs a **home dimension to route to**. Without it, the classifier has no
target and self-improvement learnings get scattered into `technical/` where they drown.

One-line definition for the dimension index:

> **`automation_learnings`** — lessons learned from operating the build/automation system itself
> (Threadmill runs, the safe, skills, the resume/handoff contract): what broke, how it was fixed,
> and gaps not yet captured anywhere else. Fed primarily by the automatic run-distillate capture.

## 2. What belongs in it (and what does NOT)

**Belongs here:**

- **Breakages + fixes from a run** — a skill step that failed, a contract that was ambiguous, a
  race between Peasants, a beat that went stale, a sandbox/write-path gotcha, a launch mode that
  hung — together with how it was resolved.
- **Contract gaps** — a place where the safe / handoff / resume / confer protocol didn't say
  enough, and the agent had to improvise. These are the highest-value notes: they turn into skill
  fixes.
- **Operational gotchas** — environment quirks that bit a run (e.g. empty dirs not tracked by git,
  `dangerouslyDisableSandbox` needed for writes under the worktree, beat script silent-on-success),
  with the workaround.
- **Process learnings** — "waves of N Peasants worked / didn't work here", "this milestone should
  have depended on that one", "the planner under-scoped X" — meta-lessons about how the run was
  decomposed and orchestrated.

**Does NOT belong here (route elsewhere):**

- Knowledge about the *product being built* → `technical` / `product` / `design`.
- Company/market/strategy → `business`.
- End-user behaviour or research → `user`.
- A reusable how-to that isn't tied to a run learning → wherever its subject lives, not here.

Litmus test: *"Would this note help the NEXT run of the automation go better?"* If yes →
`automation_learnings`. If it helps the product instead → another dimension.

## 3. How notes look (examples)

Notes follow the Brain's normal distilled-note shape (frontmatter + body + cross-links). Two
illustrative example notes for the dimension's MOC to seed from:

### Example A — a contract gap that became a fix

```markdown
---
dimension: automation_learnings
title: "Handoff lacked a run-distillate block, so learnings died on /clear"
tags: [threadmill, handoff, contract-gap]
source: other
source_detail: "threadmill run-distillate"
links: ["[[skills/threadmill-save]]", "[[the-safe]]"]
---

**What broke:** Mid-run `/clear` shed context that included hard-won "why this approach failed"
reasoning. The handoff captured STATUS + Next step but had nowhere for *lessons*, so they were lost.

**How fixed:** Added a required `## Run distillate` block to the handoff contract (m-bb1): what
broke / how fixed / not-yet-recorded. Now accumulates across every scr and is clear-safe.

**Not yet recorded:** Whether abandoned mid-runs should still ship a partial distillate. (0202
chose run-finish-only — abandoned runs ship nothing.)
```

### Example B — an operational gotcha

```markdown
---
dimension: automation_learnings
title: "Empty planning dirs vanish across a worktree because git doesn't track empty dirs"
tags: [git, worktree, safe, gotcha]
source: other
source_detail: "threadmill run-distillate"
links: ["[[the-safe]]", "[[git-worktrees]]"]
---

**What broke:** A Peasant's owned artifact dir (`.../artifacts/`) existed in the orchestrator's
working tree but not on the branch HEAD, so `git worktree add` produced a tree without it.

**How fixed:** The owning Peasant `mkdir -p`s its artifact dir and writes the file; the file (not
the dir) is what git commits. No action needed in the orchestrator.
```

## 4. Cross-linking

`automation_learnings` notes cross-link **into the system's own concept notes**, not into product
notes:

- Link to the skill the learning is about: `[[skills/threadmill-save]]`, `[[skills/threadmill]]`,
  `[[skills/threadmill-confer]]`, `[[skills/threadmill-resume]]`.
- Link to the durable concepts: `[[the-safe]]`, `[[handoff-contract]]`, `[[resume-contract]]`,
  `[[git-worktrees]]`.
- Link sibling learnings to each other when one fix caused the next gap (a learning chain).
- Do **not** auto-link into `technical/` product notes — that pollutes the product graph with
  build-process noise. The seam between "how we build" and "what we built" is the point of having a
  separate dimension.

The dimension's MOC (`automation_learnings/_moc.md`, see §6) is the index: it groups notes by
subsystem (safe / skills / handoff+resume / confer / orchestration) and lists open contract gaps as
a running TODO the team can convert into skill fixes.

## 5. PR shape — what the single PR to `kooropatfa/brain` changes

The PR follows the **existing dimension pattern** (technical/business/product/design/user); it does
**not** invent a new config shape. Three additive changes, no edits to existing dimensions:

1. **`brain.config.yml`** — append one entry to the `dimensions:` list (stanza in §6 below).
2. **`automation_learnings/` folder** — new top-level dimension folder with its `_moc.md` (Map of
   Content / index note) and a `README.md` describing what belongs there.
3. **Nothing else** — no `_inbox/` write (captures arrive later via the normal flow), no edits to
   other dimensions, no merge.

> NOTE for the executing user: the **exact** `dimensions:` key shape and folder/MOC filenames must
> match the live `kooropatfa/brain` convention at open time. The stanza and README below follow the
> documented pattern (one entry per dimension: `name` + `description`, a folder named after the
> dimension, a Map-of-Content note). If the live repo names its index note differently (e.g.
> `index.md` vs `_moc.md`) or keys dimensions differently, adapt to the repo — read its README
> first. The CONTENT (what the dimension means, what belongs, examples, cross-linking) is the
> load-bearing part and does not change.

## 6. Paste-ready content for the PR

### 6a. `brain.config.yml` — append to `dimensions:`

```yaml
  - name: automation_learnings
    description: >-
      Lessons learned from running the build/automation system itself (Threadmill multi-agent runs,
      the safe, the skills, the handoff/resume contract): what broke, how it was fixed, and gaps not
      yet captured elsewhere. Fed primarily by the automatic run-distillate capture
      (source: other, hint: automation_learnings). Self-improvement, not product knowledge.
```

### 6b. `automation_learnings/README.md`

```markdown
# automation_learnings — self-improvements

Lessons from running the **automation itself**, not the product it builds. If a note would help the
*next run* of the build system go better, it belongs here; if it helps the *product*, it belongs in
another dimension.

## What belongs here
- **Breakages + fixes** observed during a Threadmill run (failed skill steps, Peasant races, stale
  beats, sandbox/write-path gotchas, launch modes that hung) and how they were resolved.
- **Contract gaps** — where the safe / handoff / resume / confer protocol under-specified something
  and an agent had to improvise. Highest-value: these become skill fixes.
- **Operational gotchas** — environment quirks that bit a run, with the workaround.
- **Process learnings** — wave sizing, milestone dependencies, planner under-scoping.

## What does NOT belong here
- Product knowledge → `technical` / `product` / `design`.
- Company / market / strategy → `business`. End-user research → `user`.

## How notes arrive
Mostly automatically: at the end of a Threadmill run, `threadmill-save` ships the accumulated
`## Run distillate` (what broke / how fixed / not-yet-recorded) as one capture into `_inbox/` with
`source: other`, `source_detail: "threadmill run-distillate"`, `hint: automation_learnings`. The
ingestion classifier distils it and files it here. The capture flow is ask-once-per-run
(default yes) and run-finish-only — one clean PR per run. Captures NEVER bypass `_inbox/`.

## Cross-linking
Link to the subsystem the learning is about (`[[skills/threadmill-save]]`, `[[the-safe]]`,
`[[handoff-contract]]`, …) and to sibling learnings in a chain. Do not auto-link into product
notes — keeping "how we build" separate from "what we built" is the reason this dimension exists.

See `_moc.md` for the running index and the open-contract-gaps TODO.
```

### 6c. `automation_learnings/_moc.md` (Map of Content / index)

```markdown
# automation_learnings — Map of Content

The self-improvement index. Notes grouped by subsystem; open contract gaps tracked as a TODO the
team converts into skill fixes.

## By subsystem
- **The safe** — run record, branch/write-path, snapshots · _(notes land here)_
- **Skills** — threadmill, threadmill-save, threadmill-resume, threadmill-confer · _(…)_
- **Handoff + resume** — the save→/clear→resume contract, distillate block · _(…)_
- **Confer** — cross-model review loop · _(…)_
- **Orchestration** — wave sizing, milestone dependencies, launch modes · _(…)_

## Open contract gaps (TODO → skill fixes)
- _(none yet — populated as run-distillates arrive)_

## How this dimension is fed
Automatic run-distillate capture from `threadmill-save` (`hint: automation_learnings`), plus any
manual "add this to the brain" note about the automation. See `README.md`.
```

---

## 7. Hard constraints (carried from the working agreement + decisions)

- **Open-only, human-landed.** The agent opens the PR; a human merges it. Never self-merge a Brain
  PR.
- **Never bypass `_inbox/`** for actual learnings — captures go through the inbox → ingestion → PR
  flow. This PR only *creates the dimension* (config + folder + MOC + README); it writes no learning
  note directly into the folder.
- **Don't invent a new config shape** — follow the existing dimension pattern in the live
  `kooropatfa/brain` repo; read its README first.
- **Dimension slug is exactly `automation_learnings`** — it MUST match the `hint` that `m-bb2` /
  `f6`'s capture uses (decision 0201). Do not rename it to `self_improvements` or `self-improvement`;
  "self-improvements" is only the human-readable gloss.
