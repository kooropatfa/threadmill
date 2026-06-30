# Artifact — the in-bootstrap Brain explanation + ask (proposed copy)

Proposed dialogue Threadmill runs ONCE in Phase 1, immediately after `field.yml` is loaded and
before the per-project CLAUDE.md self-install ask. Wording is a starting point for the executor;
the decision file `0304` owns the final length/tone. Reply language follows the user (Polish when
the user writes Polish); this English copy is the canonical reference.

---

## When it fires

- `field.yml` has NO `brain:` key (never asked here), AND
- the project's `.brains.yml` does not already answer it (see decision `0303`).

If `field.yml.brain` is set (`solo`, or a bound name) → skip entirely, never re-ask.

## The explanation (1–3 sentences + value-prop) — then the ask

> **One quick setup choice — solo, or hook this up to a Brain?**
>
> A *Brain* is a shared, persistent memory for this project — plain Markdown in a Git repo your
> team owns (no vendor lock). Instead of re-explaining context to me every session, anything
> captured once is there for every agent next time: fewer tokens, more speed, real collaboration.
> It is **optional** — solo (a local-only safe) is fully supported, and nothing here depends on it.
>
> Do you want to run **solo** (local safe only), or **connect a Brain**?

Offer as a two-option `AskUserQuestion`:
- **Solo (local safe only)** — default; the safe stays on this machine, no Brain.
- **Connect a Brain** — walk me through install + bind this project.

## On "Solo"

Persist and move on, no further questions:
```bash
node ~/.claude/skills/traktor/bin/field-config.mjs --set brain.choice solo   # (see decision 0301 for the exact key)
```
Never re-ask in this repo.

## On "Connect a Brain" — the walkthrough (reference, don't reinvent)

Threadmill does NOT reimplement the Brain installer. It hands the user the canonical steps from the
`kooropatfa/brain` README and helps run them (decision `0302` settles drive-vs-handoff):

1. Prerequisites (one paste) — macOS/Linux:
   `curl -fsSL https://raw.githubusercontent.com/kooropatfa/brain/main/install.sh | bash`
   (Windows PowerShell: `irm …/install.ps1 | iex`). Verify before running.
2. Install the plugin (once per machine):
   `/plugin marketplace add kooropatfa/brain` then `/plugin install brain@brain`.
3. Scaffold a knowledge repo (brain-init), `git init`/commit, `gh repo create … --private --push`.
4. Connect this machine: `brain-sync connect --repo <user>/<name>` (clones to `~/.brain/<name>`).
5. Bind THIS project: write `.brains.yml` at the repo root → `use: [<name>]`.

Then persist the bound name to `field.yml`:
```bash
node ~/.claude/skills/traktor/bin/field-config.mjs --set brain.choice <name>
```
Never re-ask in this repo.

## If the user defers mid-walkthrough

If they say "not now" partway, treat it as **solo for this run** but DO NOT write a permanent
`solo` sentinel — leave `field.yml.brain` unset so the offer can resurface on a later run (the offer
is a one-time-per-decision gate, not a one-time-ever gate). Surface this nuance to decision `0304`.
