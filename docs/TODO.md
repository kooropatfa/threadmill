# Traktor — co dopracować

Żywa lista rzeczy do dopracowania w Traktorze. Pogrupowana po obszarach; każda
pozycja to krótkie *co* + (w nawiasie) *dlaczego / kontekst*, żeby dało się
wrócić po tygodniach i wiedzieć, o co chodziło.

Nie dopisujemy tu rzeczy już zrobionych. Dla porządku — to, co w skillach jest
**gotowe** i NIE jest backlogiem: tryby Manual/Auto, emit „plan contract",
trzy kanały statusu, heartbeat-vs-attention, obsługa martwego peasanta,
profil projektu z cache'em (`.claude/parallel-work.json`).

---

## Skille (parallel-work / multi-agent-hub)

Protokół jest napisany — tu zostają szlify, nie budowa od zera.

- [ ] Zgrać język `multi-agent-hub/SKILL.md` z mockupem w demie (listwa Manual /
      `TaskList` w Auto), żeby skill i demo opisywały to samo tymi samymi słowami.
- [ ] Zdecydować, czy skrypty huba (`bin/hub-write.sh`, `bin/bootstrap-agents.sh`),
      które dziś żyją w repo konsumenta (ejajowanie), wciągnąć do Traktora jako
      referencyjne skrypty dostarczane razem ze skillem. (Inaczej każdy nowy
      konsument pisze je od nowa.)
- [ ] Zweryfikować na realnym boocie, że pytania Fazy 1 w `parallel-work` faktycznie
      czysto się pomijają, gdy obecny jest `.agents-hub/parallel-work-defaults.json`
      (sprawdzone na papierze, brak testu na żywym agencie).

## Demo vs. rzeczywistość

Demo (`docs/system-demo.html` + `docs/system-demo.pl.html`) ma zostać uczciwe.

- [ ] Pilnować, że interfejs Manual/Auto to **mockup** — realna powierzchnia to
      CLI + JSON huba + push. Baner `.mockbanner` zostaje; rewizja dopiero, gdy
      powstanie prawdziwe UI.
- [ ] Trzymać cross-link EN <-> PL dwukierunkowo przy każdej edycji nagłówka
      (oba pliki mają dziś `langlink`; łatwo zgubić jeden przy zmianach).
- [ ] (Opcjonalnie) krótkie zdanie „proponowane vs. działające" na zakładce trybów.

## The Brain (osobny tor — następny duży krok)

Na razie research, nie budowa. Cel: opisać, czym Brain naprawdę jest i jak go
zorganizować, zanim cokolwiek postawimy.

- [ ] Zdecydować, czym Brain jest konkretnie: wspólny vault Obsidiana na GitHubie
      vs. inne narzędzie bazy wiedzy. (Cel: „najzajebistszy na świecie".)
- [ ] Jak agenci czytają/piszą do Brainu i jak jest ustrukturyzowany
      (domena / specyfikacje / decyzje; per obszar: technika — backend, frontend,
      apki klienckie iOS+Android — biznes, produkt, design, perspektywa użytkownika).
- [ ] Pipeline zasilania: auto-transkrypcja spotkania -> agent destyluje
      -> dokument DIP/how-to wpada do Brainu.
- [ ] Pętla Brain <-> Traktor: Brain podaje wymagania; Traktor emituje kształt
      dzielącego się planu z powrotem. (Patrz notatki pamięci o Brainie i wizji
      firmy AI-first.)

## Uruchomienie ejajowanie (pierwszy realny przebieg)

Pierwszy konsument, pierwszy test bojowy całej koordynacji.

- [ ] M1 już w toku na zdalnym; odpalić `bin/bootstrap-agents.sh`, potem falę 2
      (m2/m4/m5), gdy zależności m1 są spełnione.
- [ ] Przećwiczyć migration lock na wspólnym Supabase naprawdę (pierwszy
      prawdziwy test kontencji DDL między agentami).
- [ ] Spisać, co się wywali -> wpiąć poprawki z powrotem do skilli.

## Publikacja / dystrybucja

Traktor ma być osobnym, współdzielonym modułem firmowym.

- [ ] Wypchnąć zaległy commit z polskim demem na `gh` (repo jest o 1 commit
      do przodu względem zdalnego).
- [ ] Zdecydować historię instalacji poza symlinkiem (plugin? repo-szablon?
      installer w stylu `npx`?) — dziś README opisuje tylko symlink.
- [ ] Licencja + minimalny quickstart „jak wdrożyć Traktor w nowym repo".
