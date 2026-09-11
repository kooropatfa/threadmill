---
id: cb5
slug: the-branch-model-in-every-remaining-document
area: contract
depends_on: []
owns:
  - skills/threadmill-report/SKILL.md
  - skills/threadmill-resume/SKILL.md
  - skills/threadmill-save/SKILL.md
  - skills/threadmill-parallel-planning/SKILL.md
  - skills/t-r/**
  - skills/t-report/**
  - skills/t-resume/**
  - skills/t-scr/**
  - skills/t-pp/**
  - skills/threadmill-r/**
done_when: A grep for the old model across every file this milestone owns returns only prose that agrees with `safe-protocol.md`'s canonical section — no document says the git tier lives on the repository's default branch, none hardcodes `-B safe`, and none asserts the record travels without qualifying it on the `safe.push` mirror — and every alias mirror is byte-identical to a fresh `node skills/_aliases/generate-aliases.mjs` run with `git status` clean afterwards.
cites:
  - "backlog:20260910-1617-branch-model-drift-in-five-unowned-documents"
  - "backlog:20260807-2245 (fixed by fc6) — the canonical section those documents must now defer to"
  - "decision:1503 — a pushed run branch was the base for three consecutive runs"
---
## Scope

`fc6` settled the branch model in the two documents it owned and recorded, with per-line repro, that the drift survives in every other skill that mentions it. Finish the sweep: point each at `safe-protocol.md`'s canonical section rather than restating it, and regenerate the mirrors.

- **Defer, do not duplicate.** `fc6`'s section states three separate answers — record directory,
  coordination branch, run base — and the failure mode this whole ticket describes is the same
  sentence written five different ways. A pointer that stays true beats a paraphrase that rots.
- **The mirrors are GENERATED.** Edit only the canonical `skills/<name>/SKILL.md`; run
  `node skills/_aliases/generate-aliases.mjs`; prove it with a clean `git status`. A hand-edited
  mirror is a defect, not a shortcut.
- Three claims to hunt, not one: "the default branch", a hardcoded `-B safe`, and any unconditional
  "travels with the repo" / "committable, transferable" that is only true with the mirror ON.

## Out of scope

- `skills/threadmill/SKILL.md` and `references/safe-protocol.md` — `fc6` already settled both; read
  them as the source, never edit them.
- Changing the model. You are propagating a decision, not making one.
- `references/handoffs.md`, `references/remediation.md`, `references/confer-protocol.md`,
  `docs/feature-catalog.md` — thread them; `cb7` and `cb4` hold two of them and the rest is backlog.
- Renaming the `safe/<slug>-planning` convention, still its own open decision.

## Expected coordination

`cb7` owns `references/launch-modes.md` and `references/handoffs.md`, which carry the same claims from
the dispatch side — agree the pointer's wording. `cb4` owns `references/bin-architecture.md`.
