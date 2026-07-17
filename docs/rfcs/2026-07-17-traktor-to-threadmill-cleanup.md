# RFC: Dokończenie rebrandu Traktor → Threadmill (wyjebać traktora)

- Status: PROPOSED (wniosek, zero zmian w kodzie — do decyzji maintainera)
- Data: 2026-07-17
- Autor: agent (Claude Opus 4.8), zlecenie od kooropatfa (Marek)
- Zakres: `kooropatfa/threadmill`

## Problem (obserwacja użytkownika)

W `~/.claude/skills/` obok `threadmill*` wciąż figurują osobne wpisy `traktor`,
`traktor-parallel-planning`, `traktor-report`, `traktor-resume` (i inne). Użytkownik oczekuje,
że po rebrandzie Traktor → Threadmill **stara marka znika całkowicie**: żadnego skilla `traktor`
w `~/.claude/skills`, a aliasy (`t-pp`, `t-c`, `t-r`, …) mają być **threadmillowe, nie traktorowe**.

Dodatkowa obawa użytkownika: czy `t-pp` jest aliasem STAREGO traktora, który powinien zniknąć?

## Diagnoza (co realnie jest grane)

Rebrand zrobiony **połowicznie** — warstwa nazw katalogów i aliasów jest już threadmillowa,
ale treść i twarde ścieżki zostały traktorowe pod symlinkową podpórką.

1. **Aliasy `t-*` to aliasy THREADMILLA, nie traktora.** W `skills/_aliases/generate-aliases.mjs`
   każdy alias ma `canonicalDir: "threadmill-*"` / `canonicalName: "threadmill-*"`. Nagłówek
   generatora: „Generate short slash-aliases for the **threadmill** skills". Obawa o `t-pp` jest
   więc nieuzasadniona co do NAZWY — problem jest w TREŚCI (patrz niżej).

2. **`skills/traktor*` w repo to symlinki do `threadmill*`.** `skills/traktor -> threadmill`,
   `skills/traktor-parallel-planning -> threadmill-parallel-planning`, itd. (7 symlinków,
   git-tracked). Nie ma osobnego kodu traktora — binarki żyją tylko w `skills/threadmill/bin/`.

3. **Dlaczego widać `traktor` w `~/.claude/skills`:** instalacja linkuje zawartość repo do
   `~/.claude/skills/`, więc git-tracked symlinki `traktor*` propagują się jako osobne wpisy.
   Podwójny hop: `~/.claude/skills/traktor -> repo/skills/traktor -> repo/skills/threadmill`.

4. **1097 wystąpień słowa „traktor" w 72 plikach.** Treść `SKILL.md`, `references/`, panel UI
   (`bin/panel/*`), a nawet logika (`bin/safe-write.mjs:651` drukuje instrukcję ze ścieżką
   `~/.claude/skills/traktor/bin/ledger-write.mjs`). Twarde ścieżki `~/.claude/skills/traktor/bin/`
   są rozsiane po runbookach — **działają WYŁĄCZNIE dzięki symlinkowi z pkt 2**.

5. **Krucha zależność:** usunięcie symlinków `traktor*` bez naprawy twardych ścieżek `traktor/bin`
   NATYCHMIAST psuje skille (ledger-write/confer/bootstrap wołane z nieistniejącej ścieżki).
   To dokładnie dlatego symlinki wciąż istnieją — jako podpórka kompatybilności niedokończonego
   rebrandu.

## Kluczowe uproszczenie: aliasy regenerują się z canonicali

`generate-aliases.mjs` kopiuje **body verbatim z każdego canonical `SKILL.md` przy każdym
uruchomieniu** (komentarz w generatorze: „every alias carries a FULL copy of its canonical runbook
body … re-derived on every run. Hand-edits to alias [są nadpisywane]"). Konsekwencja:

- 27 wystąpień „traktor" w `t-pp/SKILL.md`, 24 w `t-r/SKILL.md` itd. **NIE trzeba naprawiać
  ręcznie** — wystarczy naprawić canonical (`threadmill-parallel-planning/SKILL.md`,
  `threadmill-resume/SKILL.md`, …) i przegenerować aliasy.
- Naprawa jest więc znacznie mniejsza niż 1097 — realnie kilkanaście plików canonical + bin +
  generator, reszta to pochodne i docs.

## Proponowany plan naprawy (do wykonania w osobnym PR z kodem, po akceptacji tego RFC)

Kolejność krytyczna — treść PRZED usunięciem symlinków, inaczej pęknie:

1. **Napraw twarde ścieżki w kodzie i canonicalach.** Zamień wszystkie
   `~/.claude/skills/traktor/bin/` → `~/.claude/skills/threadmill/bin/` w:
   - `skills/threadmill/bin/safe-write.mjs` (linia ~651 i inne),
   - wszystkich canonical `skills/threadmill*/SKILL.md` i `skills/threadmill/references/*.md`,
   - panelu `skills/threadmill/bin/panel/*` gdzie ścieżki są user-facing.
2. **Zamień prozę „traktor"/„Traktor"→„threadmill"/„Threadmill" w canonicalach + references.**
   Zachowując sens (np. „a Traktor run" → „a Threadmill run"). Świadomie ZOSTAWIĆ: historyczne
   `docs/rfcs/*`, `docs/handoffs/*`, `docs/superpowers/specs/*` (zapis historyczny — z ewentualną
   jednorazową notą „Traktor = dawna nazwa Threadmill"), oraz `.ledger*`/backupy.
3. **Przegeneruj aliasy:** `node skills/_aliases/generate-aliases.mjs` — mirrory `t-*` i
   `threadmill-*` przejmą naprawioną treść canonicali automatycznie.
4. **Usuń 7 symlinków `skills/traktor*`** (`git rm`). Po pkt 1-3 nic już nie wskazuje na
   `traktor/bin`, więc usunięcie jest bezpieczne.
5. **Zaktualizuj instalator/link-step**, jeśli linkuje `traktor*` do `~/.claude/skills` — żeby
   nie odtwarzał usuniętych wpisów. (Zweryfikować: gdzie jest logika instalacji symlinków do
   `~/.claude/skills`.)
6. **Self-test:** `skills/threadmill/bin/ledger-selftest.mjs` / `safe-selftest.mjs` + ręczny
   `t-pp --list-models`, `confer.mjs --list-models`, bootstrap dry na przykładowych milestone'ach.
   Zielone = symlinki naprawdę zbędne.
7. **Migracja użytkownika:** jednorazowy krok czyszczący istniejące `~/.claude/skills/traktor*`
   u osób, które już zainstalowały (dokumentacja w README + ewentualnie w `threadmill-uninstall`).

## Ryzyka

- **Twarde ścieżki poza repo:** jeśli czyjś `field.yml`/skrypt woła `~/.claude/skills/traktor/bin`,
  pęknie po usunięciu symlinka. Mitigacja: pkt 7 (migracja) + nota w CHANGELOG.
- **`.ledger`/`run.json` w cudzych projektach** mogą mieć zapisane ścieżki/nazwy traktorowe —
  nie ruszać (dane runtime), tylko dokumentować.
- **Osobny known-issue (poza tym RFC):** `safe-write.mjs` guard odmawia zapisu gdy w drzewie jest
  cudzy `run.json` z innym `base_branch`, a bez `run.json` odmawia zgadywania base — co blokuje
  zapisy planistyczne t-pp w repo z odziedziczonym `.safe`. Zgłaszane oddzielnie; wymienione tu bo
  wyszło przy diagnozie.

## Rekomendacja

Zaakceptować plan i zrobić naprawę jednym PR w kolejności 1→7. Klucz: aliasy regenerują się z
canonicali, więc realny diff jest znacznie mniejszy niż 1097 wystąpień sugeruje — canonicale + bin
+ generator + usunięcie symlinków. `docs/` historyczne zostają jako zapis.
