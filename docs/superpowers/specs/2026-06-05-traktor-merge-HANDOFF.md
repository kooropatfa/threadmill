# HANDOFF — Threadmill merge refactor (kontynuacja w nowej sesji / na innym koncie)

> **Po co ten plik:** Marek wylogowuje się z tego konta i loguje na inne. Ten dokument
> ma zawierać CAŁY kontekst potrzebny innemu agentowi, żeby podjąć pracę bez dostępu
> do tej rozmowy. Czytaj go w całości zanim cokolwiek zrobisz.

**Data:** 2026-06-05
**Repo:** `/Users/m/projects/traktor` — branch `main`, HEAD `a7d093a` (anonimizacja).
**Working tree:** czysty poza nietrackowanym `.superpowers/` (companion brainstormu — zignorowany, NIE commituj).

---

## 0. Kim jest user i jak z nim pracować (z pamięci projektu)

- Pisze po polsku, bezpośrednio, dosadnie. Odpowiadaj po polsku.
- **Commit co krok:** każda logiczna zmiana = osobny atomowy commit. Stage'uj pliki PO NAZWIE
  (nigdy `git add -A`/`.`), styl repo, trailer `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.
- **Anonimowość (twarde):** nigdy nie wymieniaj nazw realnych projektów (Tonsser/tonsser-api,
  ejajowanie) ani firm; żadnych nazw technologii jako „ten projekt używa X". Skill, demo i plan
  mają być generyczne i uniwersalne. Neutralna LISTA wykrywanych stacków (enum) jest OK.
- **Branch naming:** agent ma wykryć z istniejących branchy w repo albo zapytać — NIE zgadywać.
- Nie pushuj i nie merge'uj bez wyraźnej zgody usera.
- Pełna pamięć projektu: `/Users/m/.claude/projects/-Users-m-projects-traktor/memory/` (zacznij od `MEMORY.md`).

---

## 1. Co to za projekt

To repo jest ŹRÓDŁEM PRAWDY dwóch skilli Claude Code (symlinkowanych do
`~/.claude/skills/`). Nie jest pluginem ani aplikacją — to czyste skille.

- **`skills/parallel-work/`** — izolacja + autonomia JEDNEGO agenta: worktree, dedykowana DB,
  caffeinate (no-sleep), tab title, autonomy contract, atomic commits, push/promote protokół,
  fazy 0–6. Profil projektu cache'owany dziś w `.claude/parallel-work.json` (+ `profile-template.json`).
- **`skills/multi-agent-hub/`** — koordynacja MIĘDZY agentami przez git-backed `.agents-hub/`:
  role **Threadmill** (orkiestrator, nigdy nie pisze kodu, nie ma worktree) i **Peasant** (parobek,
  worker w swoim worktree); threads, locks (migration lock dla wspólnej DB), human-escalations,
  heartbeat. Dwa tryby launchu: **Manual** (user odpala terminale, peasant ma własny remote-control)
  i **Auto** (Threadmill odpala peasanty jako background `Agent` taski — bez własnego mobile, ale Threadmill
  może je `TaskStop`+restart). Subagenty (in-session) NIE są członkami huba.

Demo: `docs/system-demo.html` + `docs/system-demo.pl.html` (mockup; baner `.mockbanner` ma zostać).
Prywatny backlog usera: `docs/TODO.md` — **nietrackowany** (gitignored), zostaje lokalnie.

---

## 2. Co już zrobiono w tej sesji (DONE)

**Anonimizacja całego repo — scommitowana jako `a7d093a`.** Usunięto wszystkie nazwy projektów
(tonsser/ejajowanie), firm, imię/inicjały usera (mlo/, „you, Marek"), ścieżki osobiste, realne
slugi milestone'ów (rozmowa-z-ai, silnik-gry, fundament konta role), framing „ten projekt używa X"
(Supabase/Vercel/Next.js/Ruby/Rails/Heroku/figaro/rubocop). Usunięto `docs/design-plan.md`
(wewnętrzny artefakt). `docs/TODO.md` odtrackowano + dodano do `.gitignore`. Skille są teraz
samodzielne i uniwersalne. Neutralna tabela detekcji stacków została (to OK wg usera).

---

## 3. Decyzje projektowe podjęte w tej sesji (ZATWIERDZONE — brainstorming)

Cel refaktoru: **scalić `parallel-work` + `multi-agent-hub` w JEDEN samodzielny skill `threadmill`.**

1. **Architektura:** OPCJA 3 — jeden skill `threadmill` wchłania oba. Stare skille potem usuwamy
   („inne potem wyjebiemy"). NIE robimy „dwóch skilli gdzie jeden nie zależy od drugiego" — robimy
   jeden zjednoczony skill.
2. **superpowers:** Threadmill jest samodzielny WZGLĘDEM własnych skilli usera, ale **dalej deleguje
   do `superpowers:*`** Anthropica (using-git-worktrees, writing-plans, subagent-driven-development,
   finishing-a-development-branch) — nie reimplementujemy cudzej działającej roboty.
3. **Struktura pliku:** jeden `SKILL.md` (RDZEŃ, zawsze ładowany) + katalog `references/` z plikami
   ładowanymi na żądanie (jak superpowers). Proponowany podział referencji:
   `field-yml-schema.md`, `hub-protocol.md`, `peasant-comms.md`, `launch-modes.md`. Opcjonalnie
   `bin/` ze skryptami referencyjnymi (hub-write.sh, bootstrap-agents.sh).
4. **field.yml:** JEDEN plik w KORZENIU repo, commitowalny, wchłania CAŁY profil stacku
   (workflow + project + notifications + multi_agent). **Zastępuje `.claude/parallel-work.json`**
   (ten znika). Szkic schematu:
   ```yaml
   workflow:   { push, promote, worktree, ci_monitoring, pr_gate }
   project:    { base_branch, branch_naming, stack{language,install,smoke_test}, database{kind,migrations_serialized}, secrets{method,detail} }
   notifications: [push, macos, slack, agent-session-file]
   multi_agent: <auto: true gdy .agents-hub/ istnieje>
   ```
5. **Brak field.yml → 3 ścieżki** (Threadmill pyta usera):
   1. **Zrób default** — auto-wykryj max (remote, base, stack, naming z historii), dopytaj TYLKO
      o policy niewidoczne z repo (push? promote? DB współdzielona?) → zapisz field.yml.
   2. **Zmodyfikuj default** — pokaż wykryty default, user zmienia wybrane pola.
   3. **Własny workflow** — Threadmill wypisuje DOKŁADNIE sloty schematu i pyta o każdy po kolei,
      nic poza tym („nie pierdoli rzeczy niezwiązanych"), składa field.yml z odpowiedzi.
6. **Klasyfikacja requestu** (zachowana z multi-agent-hub): mały-spójny → inline bez huba;
   duży-NIEustrukturyzowany → STOP, najpierw planowanie (emit plan contract); duży-ustrukturyzowany
   (milestones id/owns/depends_on/done_when) → hub + fale.
7. **Wygaszenie:** po scaleniu i weryfikacji usuwamy `parallel-work` i `multi-agent-hub`
   (katalogi + symlinki), aktualizujemy README + demo na jeden skill.

Wizualizacja tych decyzji: `.superpowers/brainstorm/82016-1780644861/content/traktor-design.html`
(nietrackowana). User ją widział i zatwierdził kierunek.

---

## 4. ⭐ DO ZROBIENIA W NASTĘPNEJ SESJI — wyraźne polecenia usera

User powiedział wprost, że następna sesja zacznie się od **ponownego `/plan`**, żeby domknąć
trzy rzeczy. To są twarde wymagania, nie sugestie:

### 4a. Deadlocki między peasantami
Przez `/plan` upewnić się, że **peasanty nie robią sobie deadlocków** (wzajemne czekanie:
m_a czeka na thread do m_b, m_b czeka na thread do m_a; albo cykl na lockach). Trzeba mieć
wykrywanie cyklu czekania i strategię przerwania.

### 4b. Odlockowywanie zasobów po śmierci agenta
Gdy agent, który **trzymał lock** (np. migration lock), **zdechł/zawiesił się** — lock musi dać
się bezpiecznie zwolnić. Dziś jest tylko 1h TTL. Trzeba: wykrycie martwego holdera, bezpieczne
przejęcie/zwolnienie locka, log do human-escalations, brak korupcji.

### 4c. ⭐ Komunikacja Threadmill↔Peasant — „zamulony czy pracuje?" (NAJWAŻNIEJSZE dla usera)
Threadmill MUSI umieć odróżnić peasanta, który **legalnie długo mieli task i potrzebuje czasu**, od
peasanta, który **się zamulił i trzeba go szturchnąć**. Przykład usera (cytat sensu): peasant
„czeka na efekt komendy, która się nie powiodła, ale on tego nie zauważył i ciągle czeka".
**User polecił: rozkminić WSZYSTKIE możliwe przyczyny zawieszenia/nieodpowiadania peasanta LUB
subagenta** — to był nacisk z wykrzyknikami, potraktuj poważnie i wyczerpująco.

Wstępny katalog przyczyn (do rozszerzenia w następnej sesji, NIE jest kompletny):
- **Pracuje legalnie:** długi build/install/generacja (→ `quiet_until`); czeka na CI; mieli duży plik.
- **Zablokowany (to nie zwis):** czeka na odpowiedź w threadzie; czeka na migration lock;
  czeka na decyzję usera (`waiting_for_human`).
- **Realny zwis:** komenda padła a on czeka na jej efekt (przykład usera); czeka na prompt/input
  którego nikt nie poda; zapętlony retry; proces żyje ale model utknął; sesja zdechła ale lock trzyma;
  subagent zawiesił rodzica-peasanta.
- **Martwy:** proces zabity; maszyna uśpiona; OOM/crash.

Dodatkowo user chce: **w jaki sposób peasanty I ICH SUBAGENTY komunikują się z Threadmillem** —
hub to jedno, ale muszą **w jasny, USTRUKTURYZOWANY sposób pokazywać na zewnątrz, co się w nich
dzieje**. To ma być ustrukturyzowana forma komunikacji międzyagentowej.

Proponowany kierunek (zatwierdzony jako kierunek, szczegóły do domknięcia) — TRZY ZEGARY:
- **Liveness** (czy żyję) — co 3 min, lokalny `.agent-heartbeat` mtime, wolny celowo.
- **Progress beacon** (co właśnie robię) — ustrukturyzowany wpis w `agents/<id>.json`:
  `phase`, `step`, `last_tool`, `last_exit_code`, `expected_done_by`, `quiet_until`.
- **Attention** (potrzebuję usera) — natychmiast: PushNotification + hub status + tab title.

Drzewo decyzji Threadmilla „peasant milczy":
- `quiet_until` w przyszłości → czekaj (zapowiedziana długa operacja).
- `last_exit_code ≠ 0` + brak progresu → SZTURCHNIJ (czeka na wynik padniętej komendy).
- `last_commit` ruszył w oknie → żyje, daj czas.
- beacon `phase/step` bez zmian > próg + brak commitów → PODEJRZANY, szturchnij „status?".
- 3× brak liveness, brak quiet_until → PRESUMED DEAD → restart (Auto) / eskalacja (Manual).
- czeka na thread/lock kogoś żywego → to blokada nie zwis, eskaluj po oknie.

Jak subagent pokazuje stan: subagent (in-session) raportuje rodzicowi-peasantowi; peasant agreguje
i wystawia JEDEN spójny stan do huba. Subagent nie jest członkiem huba.

---

## 5. Gdzie jesteśmy w procesie brainstorming/superpowers

Byliśmy w skillu `superpowers:brainstorming`. Stan: decyzje zebrane (sekcja 3), companion pokazany
i zatwierdzony. **Następne kroki tego procesu, których NIE zdążyliśmy zrobić:**
1. Spisać spec do `docs/superpowers/specs/2026-06-05-traktor-merge-design.md` (+ self-review).
   — **UWAGA do następnego agenta:** ten spec być może już istnieje, jeśli ta sesja zdążyła go
   zapisać przed wylogowaniem. Sprawdź `docs/superpowers/specs/`. Jeśli jest — przeczytaj, jeśli
   nie — napisz go z sekcji 3 tego handoffu.
2. User review specu.
3. `superpowers:writing-plans` → plan implementacji.

Ale user JAWNIE powiedział, że **następna sesja zaczyna się od ponownego `/plan`** dla rzeczy
z sekcji 4 (deadlocki, odlockowywanie, komunikacja/klasyfikacja stanów). Więc realny następny krok
= rozszerzyć projekt o sekcję 4, NIE iść od razu do implementacji.

---

## 6. Pierwsze kroki dla następnego agenta (konkretnie)

1. Przeczytaj ten plik w całości + `MEMORY.md` z katalogu pamięci.
2. Przeczytaj oba skille: `skills/parallel-work/SKILL.md`, `skills/multi-agent-hub/SKILL.md`
   (+ `skills/parallel-work/profile-template.json`) — to stan, który scalamy.
3. Sprawdź czy istnieje `docs/superpowers/specs/2026-06-05-traktor-merge-design.md`.
4. Odpal `/plan` (lub `superpowers:writing-plans`/brainstorming) skupiony na SEKCJI 4:
   deadlocki, odlockowywanie po śmierci, pełny katalog przyczyn zwisu + ustrukturyzowana
   komunikacja peasant/subagent → Threadmill. To jest priorytet usera.
5. Dopiero potem domykać scalenie w jeden skill `threadmill` (sekcja 3) i wygaszać stare.
6. Trzymaj się: commit co krok, anonimowość, polski w rozmowie, brak push bez zgody.
