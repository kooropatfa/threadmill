# Agent `isolation: "worktree"` detaches Peasants from the run branch

- **Reported:** 2026-07-10, by the familyhub / two-rooms-calendar run (original report verbatim in
  Appendix A below).
- **Severity:** data loss + silent run corruption. Six W0 Peasants landed on wrong-base branches;
  one Peasant's uncommitted work was destroyed when its harness worktree was removed at `TaskStop`;
  no PR was collectable into the run branch.
- **Status:** FIXED (documentation contract) — comprehensive-repair §3, milestone
  `rc2-ban-isolation-worktree-orchestrator-creates`.
- **Spec:** `docs/superpowers/specs/2026-07-10-comprehensive-repair.md` §3 (§3.1 ban, §3.2 mandatory
  pattern, §3.3 report preserved).

## Cause

The harness `Agent` tool's `isolation: "worktree"` parameter creates the agent's worktree from the
**repo's default branch**. It knows nothing about the run — in particular nothing about
`run.json.base_branch`. So a Peasant dispatched with `isolation: "worktree"` starts on a branch that
does not grow out of the run branch:

- its commits cannot be merged (or collected) into the run branch — they have the wrong ancestor;
- the harness owns that worktree, so `TaskStop` removes it, taking uncommitted work with it;
- the safe's per-milestone branch convention (`<id>/<slug>` off `base_branch`) is silently violated,
  while every status surface still looks normal.

## Fix — the mandatory pattern

The orchestrator creates the worktree **itself, before dispatch**, fetching first and basing off
`run.json.base_branch`:

```
git fetch <remote> <base_branch>
git worktree add <worktrees_root>/<slug> -b <id>/<slug> <base_branch>
```

and passes the **READY path + branch** in the Peasant's brief. A dispatched Peasant never creates its
own worktree — at boot it only *verifies* the one it was handed (`pwd` = handed path,
`git branch --show-current` = `<id>/<slug>`, `git merge-base --is-ancestor <base_branch> HEAD`), and
escalates on any mismatch instead of provisioning a replacement.

The ban applies to **dispatched Peasants**. A single-agent run that provisions its own workspace still
delegates to `superpowers:using-git-worktrees` (SKILL.md Phase 2) — there is no orchestrator to hand
it a worktree.

Landed in:

- `skills/threadmill/SKILL.md` — Phase 2 ban callout (multi-agent vs. self-provisioning single-agent).
- `skills/threadmill/references/launch-modes.md` — Auto-mode paragraph no longer instructs
  `isolation: "worktree"`; dedicated anti-pattern section with the mandatory pattern; launched agents
  "verify their pre-created worktree".

---

## Appendix A — original familyhub report (verbatim copy)

# THREADMILL BUG — isolation:worktree odkleja Peasantów od gałęzi runu

Zapisane 2026-07-10 podczas egzekucji two-rooms-calendar. Do naprawy w projekcie Threadmill.

## Co się zjebało

Dispatchując 6 Peasantów W0 użyłem parametru **`isolation: worktree`** w narzędziu Agent. Ten
mechanizm harnessa tworzy świeży git worktree z **domyślnej gałęzi bazowej repo** (main/flaxen-course
@ 7d1d234), a NIE z gałęzi mojego runu `safe/two-rooms-calendar-planning`. Efekt:

- Każdy Peasant dostał worktree pod `/Users/m/projects/familyhub/.claude/worktrees/agent-<id>` na
  gałęzi `worktree-agent-<id>` startującej od 7d1d234.
- Ich praca była ODKLEJONA od mojego planu/runu: cr-overlap (17 testów zielonych) i cr-legacy
  (features.ts+index.astro) niezacommitowane na złej bazie; pc-assets worktree usunięty przy TaskStop
  (praca przepadła).
- Nie dało się zebrać ich PR-ów w kontekście gałęzi runu — bo nie wyrastały z niej.

## Dlaczego to błąd (Threadmill contract)

Threadmill Phase 2 mówi: **Threadmill (orchestrator) tworzy worktree per-milestone z gałęzi runu**,
na predefiniowanych gałęziach (`m3/<slug>`), i przekazuje Peasantowi GOTOWĄ ścieżkę. Peasant NIE
tworzy własnego worktree i NIE używa harnessowego isolation. Ja zrzuciłem tworzenie worktree na
harness (`isolation: worktree`), który nie wie nic o `base_branch` z run.json — złamałem izolację runu.

## Jak naprawić (poprawny wzorzec)

Zamiast `isolation: worktree` w Agent, orchestrator ROBI SAM przed dispatchem:
```
git worktree add <worktrees_root>/<milestone-slug> -b <milestone-id>/<slug> safe/two-rooms-calendar-planning
```
i przekazuje Peasantowi w prompcie GOTOWĄ ścieżkę + gałąź. Peasant `cd` tam, pracuje, commituje na
tej gałęzi (wyrasta z gałęzi runu), pushuje, otwiera PR. Wtedy wszystkie PR-y są mergowalne do
gałęzi runu / main w kontekście planu.

## Fix docelowy w skillu Threadmill

Skill Threadmill / launch-modes powinien JAWNIE ostrzegać: **NIE używaj Agent isolation:worktree do
Peasantów** — bo tworzy worktree z domyślnej bazy, nie z base_branch runu. Zamiast tego orchestrator
tworzy worktree ręcznie z `run.json.base_branch`. Zgłosić jako human-escalation do skilla (nie
edytować skilla samemu — user-facing). Powiązane: [[project_threadmill_planning_base_setup]]
[[project_ledger_safe_collision_infra_debt]].

## Uratowanie pracy zatrzymanych Peasantów
- cr-overlap-per-room: diff w /Users/m/projects/familyhub/.claude/worktrees/agent-ab7ea8daa3048dd8c
  (M src/lib/class-overlap.ts + test, 17 testów). PRZENIEŚĆ na gałąź runu.
- cr-legacy-calendar-on: diff w agent-a8e9db45efcde2f13 (M features.ts + index.astro). PRZENIEŚĆ.
- pc-assets-brands: worktree usunięty — POWTÓRZYĆ (tylko kopiowanie/resize logo, tanie).
