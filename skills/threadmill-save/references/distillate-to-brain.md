# Run distillate → Brain (run-end only)

When a run **ends**, its accumulated `## Run distillate` (the handoff's three buckets — What broke /
How fixed / Not-yet-recorded; see the `threadmill` skill `$THREADMILL_SKILL_ROOT/references/handoffs.md`) is shipped to the
bound Brain as a single capture PR. This is the self-improvement loop: a run's learnings become
durable team knowledge instead of dying with the run.

This fires **once, at run end** — never per `/threadmill-scr`. Each scr only *accumulates* the
distillate (that is clear-safe and lossless across `/clear`); the Brain ship reads the final
accumulated state. (Decision 0202 — run-finish-only.)

## When it fires

At the **run-end ritual** only — the same moment the Threadmill asks the combined "run is green,
clean the safe + remove the handoff?" question (`threadmill` skill `$THREADMILL_SKILL_ROOT/references/safe-protocol.md` →
End-of-run ritual). The distillate ship is one extra, gated step in that ritual. A run abandoned
mid-way ships nothing (acceptable — abandoned runs rarely carry durable learnings, and the handoff
still holds them).

## The gate — a Brain must be bound (NOT a hard dependency)

Read the once-asked choice from `field.yml` (the key f7 owns; f5's Phase-1 writer sets it):

```bash
node "$THREADMILL_SKILL_ROOT/bin/field-config.mjs" --get brain.choice 2>/dev/null
```

| `--get brain.choice` result | meaning | distillate ship |
|---|---|---|
| `solo` | no Brain bound (the default / declined state) | **skip silently** — nothing to ship to |
| `<name>` | a Brain is bound (`~/.brain/<name>`, the `.brains.yml` `use:` basename) | **proceed to the ask** |
| exit 3 / empty (key absent) | never asked yet — legacy profile | **skip** — treat as not-bound; do not ask here, the Phase-1 dialogue owns that question |

Solo is fully supported. This whole behavior is **gated** on a bound Brain — it is never a blocker
and never a hard dependency; a `solo` run finishes exactly as before, with no Brain interaction.

## The ask — once per run, default yes

When a Brain is bound, show the user the final distillate and ask **one** yes/no, defaulting to yes
(decision 0203 — ask-once-per-run-default-yes):

> This run's learnings (below) — ship to **`<name>`** as a capture PR? **[Y/n]**
>
> <the handoff's `## Run distillate`, verbatim>

- **Yes (default):** open the capture PR (next section).
- **No:** ship nothing; the distillate still lives in the handoff. Do not re-ask.

One prompt per run, never per scr. The default is frictionless, but the human stays in control of
what enters their curated Brain — honoring the working agreement ("I open Brain PRs; a human lands
them"). Threadmill **opens** the PR; it never merges/approves it.

## The capture — `source: other`, into `_inbox/`, never bypass it

Write the distillate as a Brain capture in the normal `_inbox/` → "Ingest:" PR flow (decision 0201 —
structured-capture-source-other). NEVER write a finished note straight into a dimension folder; the
`_inbox/` step is mandatory. The capture is honest about being a synthesized artifact and steers
classification to the automation-learnings dimension via `hint`:

```yaml
---
source: other
source_detail: "threadmill run-distillate"
hint: automation_learnings
title: "<run title> — run distillate (<run_id>)"
captured_by: threadmill
date: <UTC ISO>
---

<the handoff's `## Run distillate` section, verbatim — What broke / How fixed / Not-yet-recorded>
```

The body **is** the structured distillate — the classifier may lightly re-distil, but our structure
and the `hint` steer it to the right home; it refines, never discards. File it to the bound Brain
repo's `_inbox/` and open the capture PR exactly as the manual "add to the brain" flow does (the
`brain` skill owns that mechanism — reuse it, do not reinvent it). Threadmill opens the PR; a human
lands it.

## Invariants

- **Run-end only** — never per scr (0202). The scr accumulates; only run end ships.
- **Gated on `brain.choice != solo`** — `solo`/absent ships nothing, silently (no Brain bound).
- **Ask once, default yes** (0203) — one run-end prompt, never a mid-run blocker.
- **Never bypass `_inbox/`** (0201) — always the capture → PR flow; never a direct dimension write.
- **Open, never merge** — Threadmill opens the capture PR; a human lands it.
