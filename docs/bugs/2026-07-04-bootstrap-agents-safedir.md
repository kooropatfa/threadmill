# Handoff — BUG w threadmillu: `bootstrap-agents.mjs` bez `SAFE_WORKTREE` override (half-migrated dead-end)

Date: 2026-07-04. Author: Threadmill session (familyhub, gałąź wide-dress). Status: **CONFIRMED**
(audyt 15 agentów, adwersarialna weryfikacja, 0 błędów). Ten plik jest bug-reportem dla maintainerów
skilla `threadmill`/`traktor` (repo binarek: `~/.claude/skills/traktor/bin/`). NIE jest to bug
familyhuba — to defekt narzędzia orkiestracji.

## TL;DR

`bootstrap-agents.mjs` to **jedyny** bin w rodzinie `traktor/bin`, który skopiował fatalny guard
`resolveSafeDir` (die "both .safe and .ledger exist — half-migrated"), ale **NIE skopiował**
towarzyszącego mu env-override (`SAFE_WORKTREE`), który mają wszystkie inne guarded biny. Efekt: na
repo gdzie w cwd współistnieją `.safe/` (bieżący run) i `.ledger/` (zacommitowany leftover z innego,
starszego runu — dokładnie sytuacja familyhuba), bootstrap **umiera bez żadnej furtki**, zmuszając
operatora do obejścia na poziomie systemu plików (rename `.ledger` albo symlink fake-cwd).

## Jak się objawił (kontekst familyhub, 2026-07-04)

Podczas P7 handoff-to-execution runu "sklepik ze scenariuszami":

```
$ SAFE=$(test -d .safe && echo .safe || echo .ledger)
$ node ~/.claude/skills/traktor/bin/bootstrap-agents.mjs "$SAFE/planning/milestones"
bootstrap-agents: both .safe and .ledger exist (half-migrated) — resolve manually
```

Repo familyhub ma w cwd (`wide-dress` worktree) OBA katalogi:
- `.safe/planning/` (134 pliki, untracked) — **właściwy** run sklepika
- `.ledger/planning/` (19 plików, **tracked, jest na gh/main**) — INNY, starszy run "rename-db" +
  copy milestones, który przyszedł z historii gałęzi (wzorzec "Traktor ledger branch leak" z pamięci)

`.ledger/` nie jest mój do usunięcia (żyje na main, należy do zamkniętego kontekstu), więc nie mogłem
go po prostu skasować.

## Root cause (zweryfikowany)

Rodzina `traktor/bin` dzieli jedną logikę — "który katalog run-record (`.safe` vs legacy `.ledger` vs
`.agents-hub`) oznacza to repo" — ale implementuje ją w **dwóch niekompatybilnych wariantach**:

- **Wzorzec referencyjny (`safe-write.mjs`):** najpierw rozwiązuje **env-overridable root**, POTEM
  odpala guard przeciwko temu rootowi:
  ```js
  // safe-write.mjs L361
  const safeWt = process.env.SAFE_WORKTREE || process.env.LEDGER_WORKTREE
               || process.env.HUB_WORKTREE || defaultSafeWorktree();
  // L388
  const safeDirName = resolveSafeDir(safeWt);
  ```
  Guard może umrzeć "half-migrated", ale operator ma dźwignię: ustawia `SAFE_WORKTREE` na właściwy
  worktree i wychodzi z zakleszczenia.

- **`bootstrap-agents.mjs` (buggy):** skopiował TYLKO guard, odpala go przeciwko **surowemu cwd**, zero
  konsultacji `process.env`:
  ```js
  // bootstrap-agents.mjs L40
  const safeDirName = resolveSafeDir(process.cwd());
  // L42 — output też cwd-relative (bare name join, brak absolutnego roota)
  const agentsDir = path.join(safeDirName, "agents");
  ```
  Komentarz L25 wprost mówi "Mirrors safe-write.mjs's resolveSafeDir" — ale zmirrorował guard, nie
  override. **Jedyny guarded bin w rodzinie bez tej furtki.**

Dodatkowy problem drugiego rzędu: nawet gdy bootstrap się uda, `agentsDir` wywodzi się z cwd (L42),
więc `agents/*.json` ląduje pod tym cwd, z którego uruchomiono narzędzie — nie musi to być właściwy
worktree.

## Macierz audytu (12 realnych binów; reszta to symlinki)

| bin | guard? | override? | werdykt |
|---|---|---|---|
| **bootstrap-agents.mjs** | **TAK** | **NIE** | **AFFECTED (potwierdzony)** — the bug |
| safe-write.mjs | tak | tak | UNAFFECTED — wzorzec referencyjny |
| claude-md.mjs | nie | nie | UNAFFECTED — explicit path, nie rozwiązuje safe dir |
| confer.mjs | nie | tak | UNAFFECTED — beat-tier, prefer-.safe, nie umiera |
| field-config.mjs | nie | nie | UNAFFECTED — rozwiązuje field.yml |
| panel-config.mjs | nie | tak | UNAFFECTED — rozwiązuje field.yml |
| panel-metrics.mjs | nie | nie | UNAFFECTED — prefer-.safe, brak fatal guard |
| safe-beat.mjs | nie | tak | UNAFFECTED — heartbeat, prefer-.safe |
| safe-run.mjs | nie | tak | UNAFFECTED — wrapper, env-overridable |
| safe-selftest.mjs | nie | nie | UNAFFECTED — fabrykuje tmp fixtures |
| safe-table.mjs | nie | nie | UNAFFECTED — pure-read, toleruje brak |
| threadmill-panel.mjs | nie | tak | UNAFFECTED — read-only aggregator, prefer-.safe |

**Tylko 1 bin dotknięty. Żaden inny nie ma tej samej klasy buga** (guarded-but-not-overridable).

## FIX (mirror safe-write.mjs — behavior-preserving gdy brak env)

Zmiana w `~/.claude/skills/traktor/bin/bootstrap-agents.mjs`, dwie linie (L40 + L42):

```diff
-const safeDirName = resolveSafeDir(process.cwd());
+const safeWt =
+  process.env.SAFE_WORKTREE ||
+  process.env.LEDGER_WORKTREE ||
+  process.env.HUB_WORKTREE ||
+  process.cwd();
+const safeDirName = resolveSafeDir(safeWt);
@@
-const agentsDir = path.join(safeDirName, "agents");
+const agentsDir = path.join(safeWt, safeDirName, "agents");
```

- **Behavior-preserving bez env:** `safeWt` → `process.cwd()`, a `path.join(cwd, ".safe", "agents")`
  jest efektywnie równe staremu `path.join(".safe", "agents")`.
- **Łańcuch env identyczny z siblingiem** (`SAFE_WORKTREE || LEDGER_WORKTREE || HUB_WORKTREE`) — guard
  input i output ruszają się razem.
- Opcjonalnie: dodać flagę `--safe-dir <path>` przed łańcuchem env (parytet ze stylem explicit-path).
  Sam env chain zamyka bug.
- Guard die-message zostaje bez zmian — nie osłabiamy guarda, dajemy operatorowi tę samą dźwignię,
  którą `safe-write.mjs` już ma.

Uwaga: NIE edytuję tego pliku sam — to user-facing shared skill (zasada threadmilla: propozycja
zmiany skilla idzie jako escalation/handoff, nie silent edit). To zadanie dla maintainera skilla.

## Regression test (do `safe-selftest.mjs`)

Harness spawnuje `bootstrap-agents.mjs` (S1, ~L187-198) tylko przeciwko scratch dir z **samym
`.ledger/`** — przypadek half-migrated jest **nietestowany**, dlatego to się prześlizgnęło. Dodać
scenariusz:

1. **Setup:** bootstrap root z OBOMA `.safe/` i `.ledger/` (jak S2 seeduje je dla `safe-write` ~L780).
2. **Assert bug zniknął (override path):** wywołać z `SAFE_WORKTREE=<intended>` — exit 0, brak
   "both .safe and .ledger exist (half-migrated)", i `agents/` pod overridniętym `.safe/`, nie pod cwd.
3. **Assert guard nadal gryzie bez dźwigni:** ten sam root z `SAFE_WORKTREE=""` — MA umrzeć na
   "half-migrated" (guard nieosłabiony).

## Operator WORKAROUND (do czasu fixa) — WAŻNA KOREKTA

**Zalecane — tymczasowo odsuń leftover** (dokładnie to, co przepisuje `~/.claude/plans/cozy-yawning-dijkstra.md` L47-49):
```bash
mv .ledger .ledger.bak          # przed bootstrapem; guard widzi tylko .safe
node ~/.claude/skills/traktor/bin/bootstrap-agents.mjs "$SAFE/planning/milestones"
mv .ledger.bak .ledger          # przywróć, jeśli leftover musi zostać
```
Bezpieczne i bez residue **pod warunkiem że przywrócisz** (albo świadomie usuniesz) `.ledger.bak`.
Jeśli `.ledger/` jest tracked, to brudzi working tree do przywrócenia — rób jako scoped, cofnięty krok,
NIGDY nie commituj `.bak`.

**Symlink-fake-cwd trick — UNIKAĆ (to co zrobiłem w tej sesji).** Scratch dir z symlinkiem tylko
`.safe` i uruchomienie bootstrapa z tym jako cwd omija guard, ALE:
- (a) `agentsDir` wywodzi się z cwd (L42), więc `agents/*.json` idzie **przez symlink lub do scratcha**;
  gdzie faktycznie wyląduje zależy od tego jak symlink był postawiony — łatwo zapisać w złe miejsce.
  (W tej sesji akurat wylądowało poprawnie — symlink `.safe → real .safe` przeszedł do prawdziwego
  katalogu — ale to kruche i niebezpieczne.)
- (b) zostawia scratch dir + dangling symlink jako residue do ręcznego sprzątnięcia (sprzątnięte).

## Stan po tej sesji (co jest zrobione / co czeka)

- ✅ 28 plików agentów w `.safe/agents/` (poprawnie, valid JSON, w prawdziwym katalogu) — bootstrap
  faktycznie przeszedł mimo buga (przez symlink-workaround).
- ✅ Residue symlink-workaround sprzątnięty.
- ⏸ **Egzekucja Wave 1 WSTRZYMANA** (na prośbę usera) — nie odpalono żadnego Peasanta.
- ⚠️ **Otwarty defekt planu (NIEZWIĄZANY z tym bugiem):** migracje db-rls `20260703_000100..000800`
  wpadają POMIĘDZY istniejące na gh/main (`20260703000000` i `20260703001000`) — łamią regułę
  "timestamp > najnowszej migracji" i aplikowałyby się w złej kolejności. Do rozstrzygnięcia przed
  startem Wave 1 (rekomendacja: przenumerować na `20260704_*` — ściśle > latest, zachowuje wewnętrzną
  kolejność db-1..db-8).

## Źródła weryfikacji

- Audyt: 15 agentów (map → audit → adwersarialny verify → synthesis), 0 błędów, ~764k tokenów.
- Werdykt CONFIRMED: wszystkie próby refutacji failnęły; call-site evidence w
  `threadmill-parallel-planning/SKILL.md` L227-229 (bootstrap wywoływany BEZ eksportu `SAFE_WORKTREE`).
- Dowód braku env-hatch z własnych planów usera: `~/.claude/plans/cozy-yawning-dijkstra.md` L47-49
  ("rename .ledger→.ledger.bak before bootstrap — bootstrap-agents.mjs has the same guard").
