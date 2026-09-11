# HANDOFF — zaktualizuj `system-demo.html` pod scalony skill `threadmill`

> **Po co ten plik:** skill został scalony z dwóch (`parallel-work` + `multi-agent-hub`) w jeden
> `threadmill` i rozszerzony o sekcję 4 (koordynacja/recovery/remediation). Demo (`docs/system-demo.html`
> + `docs/system-demo.pl.html`) opisuje system i wymaga aktualizacji treści, żeby był spójny z tym,
> co realnie jest w `skills/threadmill/`. Ten dokument daje Ci CAŁY kontekst potrzebny do tej aktualizacji.

**Data:** 2026-06-05
**Stan repo:** `main`, HEAD = merge `feat/traktor-merge` (scalenie + sekcja 4). Niepushowane.
**Źródło prawdy o skillu:** `skills/threadmill/SKILL.md` + `skills/threadmill/references/*.md`. Czytaj je,
nie zgaduj — demo ma odzwierciedlać to, co tam jest.

---

## 0. Reguły (twarde, z kontraktu projektu)

- **Anonimowość/uniwersalność:** zero nazw firm/projektów/osób; żadnego „ten projekt używa X".
  Neutralne enumy (lista wykrywanych stacków) są OK.
- **Commit co krok:** każda logiczna zmiana = osobny atomowy commit; stage po nazwie (nigdy `git add -A`);
  styl repo `type(scope): subject`; trailer `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.
- **Polski w rozmowie z userem.** Demo `.html` jest po angielsku, `.pl.html` po polsku — to dwa
  NIEZALEŻNE pliki (language switcher został usunięty w `2baf1eb`). Aktualizuj OBA, każdy w swoim języku.
- **Baner `.mockbanner`** w demo ma zostać (to mockup).
- **Nie pushuj bez zgody usera.**
- **Demo to osobne pliki od skilla** — pracujesz w `docs/`, nie tykasz `skills/threadmill/`.

---

## 1. Co się zmieniło w skillu (czego demo MOŻE jeszcze nie odzwierciedlać)

Demo dotąd opisywało DWA skille i mechanikę sprzed sekcji 4. Teraz jest JEDEN skill i cztery nowe
filary koordynacji. Sprawdź, które z poniższych demo już pokazuje, a czego brakuje:

### 1a. Dwa skille → jeden skill `threadmill`
- Było: `skills/parallel-work/` (izolacja+autonomia) + `skills/multi-agent-hub/` (koordynacja).
- Jest: **jeden `skills/threadmill/`** = `SKILL.md` (rdzeń) + `references/` (na żądanie) + `bin/` (skrypty).
- Jeśli demo gdzieś mówi „two skills" / wymienia stare nazwy — zaktualizuj na jeden skill.
  (README już to ma w sekcji „One skill" — możesz stamtąd wziąć framing.)

### 1b. Profil: `.claude/parallel-work.json` → **`field.yml`** w korzeniu repo
- Jeden commitowalny `field.yml` wchłonął workflow + project/stack/db/secrets + notifications +
  `multi_agent` (timeouts/policies/quirks). Wzór: `field.yml.example` w korzeniu.
- Brak `field.yml` → 3 ścieżki (default / modify-default / custom). Jeśli demo pokazuje stary JSON
  profil — zamień na `field.yml`.

### 1c. ⭐ Sekcja 4 — NOWA mechanika koordynacji (najważniejsze do pokazania w demo)
To jest sedno tej iteracji. Cztery filary (pełna mechanika w `references/`):

- **4a Deadlock detection + auto-break** (`references/hub-protocol.md`): Threadmill buduje wait-for graph
  z `blocked_on` peasantów, wykrywa cykl (DFS), i **automatycznie go zrywa** — wybierając ofiarę
  deterministycznie (najświeższy blok `max blocked_since`, tie-break po `id`), każąc jej przestać
  czekać; wszystko logowane do `human-escalations/`.
- **4b Lock recovery po śmierci holdera** (`references/hub-protocol.md`): gdy agent trzymający
  migration-lock zdechnie, lock da się **bezpiecznie odzyskać** — śmierć wymaga zgody TRZECH zegarów
  + grace, a **fencing token** gwarantuje że ożywiony martwy holder nie zepsuje danych (re-czyta fence
  przed DDL i aborta jeśli stracił lock). TTL tylko jako backstop.
- **4c „Zamulony czy pracuje?"** (`references/peasant-comms.md`): **trzy zegary** —
  **Liveness** (czy żyję, `.agent-heartbeat` co ~3 min), **Progress beacon** (co właśnie robię —
  ustrukturyzowany `beacon` w `agents/<id>.json`), **Attention** (potrzebuję usera — natychmiast).
  Plus wyczerpujący katalog przyczyn zwisu (A pracuje / B zablokowany / C zwis / D martwy) i drzewo
  decyzji Threadmilla „peasant milczy → czekaj / szturchnij / restart / eskaluj". Kanoniczny przykład:
  peasant czeka na komendę, która PADŁA, a on tego nie zauważył — łapie to wrapper `bin/beacon-run.mjs`
  stemplujący prawdziwy `last_exit_code`.
- **4d Pętla naprawcza + samodoskonalenie** (`references/remediation.md`): **domyślnie agent naprawia
  wszystko co wykryje**; bug poza zakresem ale blokujący → część bieżącego taska; poza zakresem i
  nieblokujący → **nowy ticket** w `.agents-hub/backlog/`; wada własnego workflow → root-cause + utrwalenie
  (quirks/skill-proposal/memory). Trwała wiedza → **Brain** (PR przeciw repo Braina). To zamyka pętlę
  „flota się uczy".

### 1d. Skrypty `bin/` są przenośne (Node, nie bash)
- `beacon-run.mjs`, `hub-write.mjs`, `bootstrap-agents.mjs` — czysty Node, działają na
  **macOS + Linux + Windows** (bez `jq`/`flock`/`timeout`/basha). Jeśli demo gdzieś sugeruje bash/Linux-only
  — to już nieaktualne.

---

## 2. Co w demo zostaje BEZ ZMIAN

- Metafora Threadmill (dyrygent) / Peasant (parobek w izolowanym worktree) — bez zmian.
- Warstwowy obraz L1 (launcher: conductor/paseo/Agent Teams) / L2 (Threadmill = koordynacja) / L3 (engine).
- Dwa tryby launchu (Manual / Auto) — bez zmian (`references/launch-modes.md`).
- Sekcja Brain i CTA „Let's build the Brain" — bez zmian (chyba że chcesz dopiąć 4d↔Brain).
- Trzy-wierszowa nawigacja, inline Brain docs, niezależne EN/PL — świeże z main, NIE ruszaj struktury.

---

## 3. Pierwsze kroki dla Ciebie (agenta od demo)

1. Przeczytaj `skills/threadmill/SKILL.md` + przejrzyj `references/` (zwłaszcza `peasant-comms.md` i
   `hub-protocol.md` — sekcja 4) i `README.md` (sekcja „One skill" ma gotowy framing).
2. Otwórz `docs/system-demo.html` i `docs/system-demo.pl.html`; znajdź miejsca mówiące o „two skills",
   starym profilu JSON, lub mechanice sprzed sekcji 4.
3. Zdecyduj z userem zakres: tylko korekta nieaktualnych miejsc, czy dodanie nowej sceny/zakładki
   o sekcji 4 (koordynacja: trzy zegary + deadlock + lock recovery + remediation). To dobry materiał
   na osobną scenę „How the orchestra stays healthy".
4. Aktualizuj OBA pliki (EN + PL), commit co krok, baner mock zostaje, bez push bez zgody.
5. Trzymaj anonimowość: grep na nazwy firm/projektów = zero.

---

## 4. Stan techniczny (kontekst, gdyby był potrzebny)

- Skrypty zweryfikowane: `beacon-run.mjs` 5/5 (failed-cmd / timeout / stdin-no-hang / heartbeat /
  success, bez jq), `hub-write.mjs` 16/16 (acquire/refuse/release/reclaim, fence monotonic, audit, trailer).
- Symlink: `~/.claude/skills/threadmill` → `skills/threadmill` (stare dwa usunięte).
- Spec projektowy (zaimplementowany): `docs/superpowers/specs/2026-06-05-traktor-merge-design.md`.
- Plan implementacji: był w `/Users/m/.claude/plans/…` (poza repo).
- Main jest `ahead` względem `gh/main`, NIEpushowany — czeka na zgodę usera.
