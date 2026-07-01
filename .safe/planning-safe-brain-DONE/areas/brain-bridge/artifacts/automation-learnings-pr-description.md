# PR description — add the `automation_learnings` Brain dimension

This file is the **ready-to-paste** content for the single PR to `kooropatfa/brain` that creates the
`automation_learnings` (self-improvements) knowledge dimension. The dimension's full definition,
examples, and the actual file contents to add live in the sibling artifact
`automation-learnings-category.md` (§6 has the paste-ready `brain.config.yml` stanza, `README.md`,
and `_moc.md`).

> **This PR is opened by the user, not by the agent.** Humans land Brain PRs. The deliverable of the
> `f9` run is this prepared content — not an opened PR. Do not push to `kooropatfa/brain` from the
> automation run.

---

## PR title

```
Add automation_learnings dimension (self-improvements)
```

## PR body (paste verbatim)

```markdown
## What

Adds a new knowledge dimension **`automation_learnings`** (a.k.a. *self-improvements*) — lessons
learned from running the build/automation system itself (Threadmill multi-agent runs, the safe, the
skills, the handoff/resume contract), as distinct from knowledge about the product being built.

## Why

The Threadmill automation produces a **run-distillate** at the end of every run — what broke during
the run, how it was fixed, and anything not-yet-recorded (lessons, gotchas, contract gaps). That
distillate is shipped to the Brain via the normal capture flow (`source: other`,
`source_detail: "threadmill run-distillate"`, `hint: automation_learnings`). Today there is **no home
dimension** for it, so self-improvement learnings either get misfiled into `technical/` (where they
drown in product notes) or the classifier has no target to route to. This PR creates that home so the
automatic self-improvement loop has somewhere clean to land — one curated dimension for "how we
build", kept separate from "what we built".

## What this PR changes (additive only)

Follows the existing dimension pattern (technical / business / product / design / user). No existing
dimension is edited.

1. **`brain.config.yml`** — appends one entry to `dimensions:` for `automation_learnings`.
2. **`automation_learnings/README.md`** — what belongs in the dimension vs. what routes elsewhere,
   how notes arrive (the automatic run-distillate capture), and cross-linking rules.
3. **`automation_learnings/_moc.md`** — the Map-of-Content index: notes grouped by subsystem (safe /
   skills / handoff+resume / confer / orchestration) plus a running "open contract gaps → skill
   fixes" TODO.

No learning notes are written directly into the folder, and nothing is written to `_inbox/` — actual
learnings arrive later through the normal `_inbox/` → ingestion → PR flow. This PR only makes the
dimension *exist*.

## What this PR does NOT do

- It does not write any capture or learning note (those come through `_inbox/`, never bypassed).
- It does not rename or restructure any existing dimension.
- It does not change the ingestion config shape — it reuses the documented `dimensions:` pattern.

## Notes for the reviewer

- Dimension slug is **exactly** `automation_learnings` — it must match the `hint` the Threadmill
  `threadmill-save` capture routes with. "self-improvements" is only the human-readable gloss.
- If this repo names its index note or keys its dimensions differently from what's pasted here,
  adapt the file names/keys to the repo's live convention; the *content* (meaning, what-belongs,
  examples, cross-linking) is the load-bearing part.
```

---

## How the user actually opens this PR (the normal Brain flow)

The Brain working agreement: **I open Brain PRs; a human lands them.** Never self-merge. This PR adds
*convention* (a dimension) to the Brain ENGINE repo `kooropatfa/brain`, so it is a normal repo PR
(not a `_inbox/` capture — captures are for knowledge *content*, this is config/scaffolding).

Steps (read `kooropatfa/brain`'s README first — good habit, and it confirms the live dimension
convention):

1. Clone / pull `kooropatfa/brain` and branch:
   `git clone https://github.com/kooropatfa/brain && cd brain && git checkout -b add-automation-learnings-dimension`
2. Apply the three additive changes from `automation-learnings-category.md` §6:
   - append the `dimensions:` stanza (§6a) to `brain.config.yml`,
   - create `automation_learnings/README.md` (§6b),
   - create `automation_learnings/_moc.md` (§6c).
   Adjust file names/keys to match the repo's live convention if it differs.
3. Commit and push the branch.
4. Open the PR with the **title** and **body** above:
   `gh pr create --repo kooropatfa/brain --title "Add automation_learnings dimension (self-improvements)" --body-file <body>`
5. **Stop there — do not merge.** A human reviews and lands it.

> Reminder: per the working agreement, the agent opening this leaves the merge to a human. This whole
> artifact is the *prepared* content; opening the PR is the deliberate, user-gated action.
