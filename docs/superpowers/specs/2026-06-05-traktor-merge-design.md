# Design — Threadmill: scalenie w jeden samodzielny skill

**Data:** 2026-06-05
**Status:** ZAIMPLEMENTOWANE w `skills/threadmill/` (sekcja 4 domknięta: deadlocki, lock recovery,
komunikacja stanów, pętla naprawcza). Szczegóły mechaniki → `skills/threadmill/references/`.

> Towarzyszący plik: `2026-06-05-traktor-merge-HANDOFF.md` (pełny kontekst do kontynuacji
> przez innego agenta). Ten spec opisuje PROJEKT; handoff opisuje STAN PRACY.

## Cel

Scalić dwa dzisiejsze skille usera — `parallel-work` (izolacja + autonomia jednego agenta)
i `multi-agent-hub` (koordynacja Threadmill/Peasant) — w **jeden samodzielny skill `threadmill`**.
Po scaleniu i weryfikacji stare skille usuwamy. Skill ma być uniwersalny i anonimowy.

## Architektura

- **Jeden skill `threadmill`**, OPCJA „połącz w jeden" (nie „dwa skille, jeden niezależny").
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

### Brak field.yml → Threadmill pyta usera (3 ścieżki)

1. **Zrób default** — auto-wykryj maksimum (remote, base branch, stack, branch_naming z historii);
   dopytaj TYLKO o polityki niewidoczne z repo (push? promote? DB współdzielona?) → zapisz field.yml.
2. **Zmodyfikuj default** — pokaż wykryty default, user zmienia wybrane pola, reszta zostaje.
3. **Własny workflow** — Threadmill wypisuje DOKŁADNIE sloty schematu i pyta o każdy po kolei,
   nic poza tym; składa field.yml z odpowiedzi.

## Klasyfikacja requestu (zachowana z multi-agent-hub)

- **Mały, spójny** → Threadmill robi sam, inline, bez huba.
- **Duży, NIEustrukturyzowany** → STOP; najpierw planowanie (emit plan contract).
- **Duży, USTRUKTURYZOWANY** (milestones: id / owns / depends_on / done_when / out_of_scope)
  → to jest to, do czego służy hub: sprawdź rozłączność `owns`, DAG `depends_on`, odpal falami.

## Komunikacja Threadmill↔Peasant + klasyfikacja stanów  (DOMKNIĘTE — sekcja 4)

Zaimplementowane w skillu `threadmill`. Mapa do plików:

- **Deadlocki (4a):** wait-for graph z `blocked_on`, DFS na cykl, deterministyczny wybór ofiary
  (`max blocked_since`, tie-break `id`), AUTO-BREAK + audit do `human-escalations/`, prewencja
  (lock ordering, nie blokuj na threadzie trzymając lock). → `references/hub-protocol.md`.
- **Odlockowywanie po śmierci (4b):** śmierć holdera wymaga zgody **trzech zegarów** + grace; takeover
  tylko Threadmill; **fencing token** (revived holder re-czyta fence przed DDL i aborta jeśli stracił
  lock); release/reclaim piszą `released`-tombstone zachowujący fence (TTL tylko backstop).
  → `references/hub-protocol.md`.
- **„Zamulony czy pracuje?" (4c):** trzy zegary (liveness / progress beacon / attention),
  wyczerpujący katalog przyczyn A/B/C/D (C1 = czeka na padniętą komendę), drzewo decyzji
  „peasant milczy" (z guardem R3), agregacja subpeasantów (C8). Beacon żyje w `agents/<id>.json`;
  `last_exit_code` stempluje wrapper `bin/beacon-run.mjs` (side-effect, nie interpretacja modelu).
  → `references/peasant-comms.md`.
- **Pętla naprawcza + samodoskonalenie (4d):** domyślnie agent naprawia wszystko co wykryje →
  in-scope-fix / blocking-fix we wspólnym tasku / nowy ticket gdy out-of-scope-non-blocking; granice
  stop-and-ask; dokumentacja do Braina (PR przeciw repo Braina, read-only mount). → `references/remediation.md`.

Trzy zegary: **Liveness** (co ~3 min `.agent-heartbeat` mtime, emituje pętla agenta — nigdy odpięty
toucher); **Progress beacon** (`phase`/`step`/`last_tool`/`last_cmd`/`last_exit_code`/`last_step_started`/
`expected_done_by`/`quiet_until`/`progress_counter`/`subagents` w `agents/<id>.json`); **Attention**
(PushNotification + hub status + tab title). Subagent raportuje rodzicowi-peasantowi (in-session);
peasant agreguje i wystawia jeden spójny stan do huba; subagent nie jest członkiem huba.

## Wygaszenie starych skilli  (WYKONANE)

Usunięte `skills/parallel-work/` i `skills/multi-agent-hub/` (scalone w `skills/threadmill/`).
README przepisany na jeden skill. Symlink w `~/.claude/skills/` → jeden (`threadmill`); przełączenie
symlinków następuje po merdżu do default brancha (gdy `skills/threadmill/` istnieje w głównym katalogu).
Demo (`docs/system-demo*.html`) — bez zmian (0 wzmianek nazw skilli; aktualizacja treści demo to
osobne zadanie dla agenta od demo).

## Co zachowujemy bez zmian (twarde wymagania kontraktu)

caffeinate (no-sleep, uniwersalny), tab title (OSC), autonomy contract + stop-and-ask list,
atomic commits jako save-points, push/promote protokół z bramką, Manual/Auto launch modes,
trzy kanały statusu, heartbeat-vs-attention, migration lock, human-escalations.
Anonimowość i „branch naming z historii lub pytaj, nie zgaduj".
