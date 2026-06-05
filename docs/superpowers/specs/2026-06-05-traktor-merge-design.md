# Design — Traktor: scalenie w jeden samodzielny skill

**Data:** 2026-06-05
**Status:** zatwierdzony kierunek (brainstorming); sekcja „Komunikacja Traktor↔Peasant"
do domknięcia w następnej sesji przez `/plan`.

> Towarzyszący plik: `2026-06-05-traktor-merge-HANDOFF.md` (pełny kontekst do kontynuacji
> przez innego agenta). Ten spec opisuje PROJEKT; handoff opisuje STAN PRACY.

## Cel

Scalić dwa dzisiejsze skille usera — `parallel-work` (izolacja + autonomia jednego agenta)
i `multi-agent-hub` (koordynacja Traktor/Peasant) — w **jeden samodzielny skill `traktor`**.
Po scaleniu i weryfikacji stare skille usuwamy. Skill ma być uniwersalny i anonimowy.

## Architektura

- **Jeden skill `traktor`**, OPCJA „połącz w jeden" (nie „dwa skille, jeden niezależny").
- **Samodzielny względem skilli usera** — `parallel-work` i `multi-agent-hub` znikają.
- **Dalej deleguje do `superpowers:*` Anthropica** (using-git-worktrees, writing-plans,
  subagent-driven-development, finishing-a-development-branch) — nie reimplementujemy
  cudzej działającej mechaniki.
- **Struktura plików:** `SKILL.md` (rdzeń, zawsze ładowany) + `references/` na żądanie:
  - `field-yml-schema.md` — pełny schemat field.yml + przykłady
  - `hub-protocol.md` — `.agents-hub/`, threads, locks, escalations
  - `peasant-comms.md` — komunikacja + klasyfikacja stanów (patrz sekcja niżej)
  - `launch-modes.md` — Manual vs Auto, paste-commands, runbook fal
  - opcjonalnie `bin/` — hub-write.sh, bootstrap-agents.sh jako skrypty referencyjne

## field.yml — jeden plik konfiguracyjny

Jeden `field.yml` w **korzeniu repo**, commitowalny, **zastępuje `.claude/parallel-work.json`**.
Wchłania workflow + cały profil stacku:

```yaml
workflow:
  push:          auto-after-local-green | explicit-command | never
  promote:       merge-pr-to-base | merge-to-deploy-branch | platform-promote | none | ask-each-time
  worktree:      always
  ci_monitoring: true
  pr_gate:       [/simplify, /code-review]   # opcjonalne
project:
  base_branch:   <detected>
  branch_naming: <z historii / pytaj — nie zgaduj>
  stack:    { language, install, smoke_test }
  database: { kind, migrations_serialized }
  secrets:  { method, detail }
notifications: [push, macos, slack, agent-session-file]
multi_agent: <auto: true gdy .agents-hub/ istnieje na default branch>
```

### Brak field.yml → Traktor pyta usera (3 ścieżki)

1. **Zrób default** — auto-wykryj maksimum (remote, base branch, stack, branch_naming z historii);
   dopytaj TYLKO o polityki niewidoczne z repo (push? promote? DB współdzielona?) → zapisz field.yml.
2. **Zmodyfikuj default** — pokaż wykryty default, user zmienia wybrane pola, reszta zostaje.
3. **Własny workflow** — Traktor wypisuje DOKŁADNIE sloty schematu i pyta o każdy po kolei,
   nic poza tym; składa field.yml z odpowiedzi.

## Klasyfikacja requestu (zachowana z multi-agent-hub)

- **Mały, spójny** → Traktor robi sam, inline, bez huba.
- **Duży, NIEustrukturyzowany** → STOP; najpierw planowanie (emit plan contract).
- **Duży, USTRUKTURYZOWANY** (milestones: id / owns / depends_on / done_when / out_of_scope)
  → to jest to, do czego służy hub: sprawdź rozłączność `owns`, DAG `depends_on`, odpal falami.

## Komunikacja Traktor↔Peasant + klasyfikacja stanów  (DO DOMKNIĘCIA w następnej sesji)

To priorytet usera na następną sesję (`/plan`). Wymagania:

- **Deadlocki:** wykryć i przerwać wzajemne/cykliczne czekanie peasantów (threads, locks).
- **Odlockowywanie po śmierci:** bezpiecznie zwolnić lock trzymany przez martwego/zawieszonego
  agenta (dziś tylko 1h TTL); wykrycie martwego holdera, przejęcie, log do human-escalations.
- **„Zamulony czy pracuje?":** Traktor odróżnia legalnie długą pracę od realnego zwisu.
  Pełny katalog przyczyn nieodpowiadania peasanta LUB subagenta — patrz handoff sekcja 4c.

Kierunek (zatwierdzony, szczegóły do domknięcia) — **trzy zegary**:
- **Liveness** — co 3 min, lokalny `.agent-heartbeat` mtime, wolny celowo (tylko „czy żyję").
- **Progress beacon** — ustrukturyzowany wpis w `agents/<id>.json`: `phase`, `step`, `last_tool`,
  `last_exit_code`, `expected_done_by`, `quiet_until` („co właśnie robię").
- **Attention** — natychmiastowy: PushNotification + hub status + tab title („potrzebuję usera").

Drzewo decyzji „peasant milczy" i katalog przyczyn: w `2026-06-05-traktor-merge-HANDOFF.md`
sekcja 4. Subagent raportuje rodzicowi-peasantowi (in-session); peasant agreguje i wystawia
jeden spójny stan do huba; subagent nie jest członkiem huba.

## Wygaszenie starych skilli

Po scaleniu i weryfikacji: usunąć `skills/parallel-work/` i `skills/multi-agent-hub/`
(katalogi + symlinki w `~/.claude/skills/`), zaktualizować README + demo na jeden skill `traktor`.

## Co zachowujemy bez zmian (twarde wymagania kontraktu)

caffeinate (no-sleep, uniwersalny), tab title (OSC), autonomy contract + stop-and-ask list,
atomic commits jako save-points, push/promote protokół z bramką, Manual/Auto launch modes,
trzy kanały statusu, heartbeat-vs-attention, migration lock, human-escalations.
Anonimowość i „branch naming z historii lub pytaj, nie zgaduj".
