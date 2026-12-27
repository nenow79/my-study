# Etap 3 — odbiór

Dokument jest uzupełniany wraz z kolejnymi krokami etapu 3. Wpisy odnoszą się do scenariuszy ze
[specyfikacji](../specyfikacja.md).

## 3.1 Podstawy i pierwsze źródło

Środowisko: Linux, Node.js 24.16.0, npm 11.13.0, SQLite przez `better-sqlite3` w trybie WAL.

| Sprawdzenie | Wynik | Sposób weryfikacji |
|---|---|---|
| Trzy pakiety npm workspaces (`shared`, `server`, `web`) i wspólne schematy Zod | Zaliczono | `npm run typecheck`, `npm run build` |
| Migracje SQLite i schemat Drizzle | Zaliczono | migracja `apps/server/drizzle/0000_elite_talon.sql`, `npm run db:migrate` w testach |
| Konfigurowalny prefiks publiczny od pierwszego uruchomienia | Zaliczono | build produkcyjny i dev pod `/my-study/`: SPA, API, przekierowanie `/my-study` → `/my-study/`, proxy Vite |
| Dodanie książki, rozdziału, wersji roboczej sesji i tekstu | Zaliczono | test integracyjny `apps/server/test/api.test.ts` |
| Zatwierdzanie sesji i wersjonowanie treści rozdziału | Zaliczono | test integracyjny: konflikt wersji zwraca 409 |
| Zapis rozdziału po restarcie | Zaliczono | test integracyjny z ponownym otwarciem bazy i serwera |
| Niezatwierdzona sesja nie zmienia źródła | Zaliczono | test integracyjny i testy składania w `packages/shared/src/compose.test.ts` |
| „Kopiuj do NotebookLM” daje jeden tekst z metadanymi | Zaliczono (logika, API i Chromium) | `composeChapterSource` / `composeBookSource`, testy; panel kopiowania w UI |
| Odmowa dostępu do schowka umożliwia ręczne kopiowanie | Zaliczono | Chromium przez Playwright, widok książki i rozdziału. Po odmowie zaznaczony cały tekst, brak komunikatu sukcesu. Po przyznaniu dostępu zawartość schowka identyczna z polem ręcznego kopiowania. |
| Wspólny mechanizm czytania, kopiowania i eksportu TXT/Markdown | Zaliczono | `compose.ts`, `markdownToText`, przyciski eksportu w widokach książki i rozdziału |
| Testy, kontrola typów, lint, kompilacja | Zaliczono | `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` |

Ograniczenia i uwagi:

- Brak jeszcze importu zdjęć, kolejki i integracji z OpenRouter (krok 3.2). Transkrypcje dodawane są ręcznie.
- Jednorazowy test w Chromium na tymczasowej bazie potwierdził też licznik „2 fragmenty” przy braku numeracji oraz zachowanie `a_b_c oraz |x|` w pobranym TXT książki i rozdziału. Testy regresji konwersji TXT i liczenia stron są w `packages/shared/src/compose.test.ts`.
- Motyw ciemny, wyszukiwanie, kosz, opracowania i wdrożenie beta należą do dalszych kroków.

## 3.2 Zdjęcia, kolejka i transkrypcja

Lokalny odbiór wykonano pod `/my-study/` na tymczasowej bazie SQLite. Do jednorazowego testu w Chromium użyto sześciu oryginalnych JPEG z `sample_pages/Photos-1-001`. Adapter testowy dopasował skrót każdej kopii przygotowanej przez Sharp do zdjęcia i zwrócił zapisaną odpowiedź OpenRouter z benchmarku dla wariantu `review` modelu standardowego. Kwota 0,015228 USD pochodzi z tych odpowiedzi. Test nie wygenerował nowych opłat.

| Scenariusz | Wynik |
|---|---|
| Utrata odpowiedzi po zapisaniu pierwszego pliku, ponowienie wysyłki i import całej partii | Sześć ujęć na serwerze. Ponowienie użyło tego samego identyfikatora. |
| Zamknięcie pierwszego profilu Chromium i wznowienie z biblioteki w drugim profilu | Sesja pokazała sześć wyników oraz duplikat strony 184. |
| Odrzucenie drugiego ujęcia 184, zatwierdzenie i odczyt schowka | 23 927 znaków w teście z przykładowymi metadanymi. Znaczniki 181–185 w kolejności, pojedynczy znacznik 184. Katalog zdjęć pusty po zapisie. |
| Sesja bez przypisanego rozdziału i dwa częściowo pokrywające się fragmenty | Utworzenie rozdziału po potwierdzeniu. Po scaleniu wspólny tekst wystąpił raz z wcześniejszą poprawką. |
| Restart procesu obsługi kolejki | Test API wznawia zadanie oczekujące. Zadanie oznaczone przed restartem jako wysłane przechodzi do ręcznej weryfikacji. |
| Oryginał, kopie JPEG i okładka | Testy sprawdzają orientację EXIF, usunięcie EXIF, brak powiększenia, rozmiar miniatury, zachowanie identycznych bajtów oryginału i usunięcie zdjęcia bez utraty tekstu. |
| Modele i koszty | Test utrwala cztery modele, symuluje HTTP 429, sprawdza termin ponowienia i pojedyncze naliczenie kosztu po sukcesie. |
| Kontrola projektu | 18 testów npm, typecheck, lint i build zakończone powodzeniem. Vite ostrzega o rozmiarze pakietu JS powyżej 500 kB. |

Testy serwera znajdują się w [scans.test.ts](../apps/server/test/scans.test.ts). Do uruchomienia produkcyjnej transkrypcji serwer potrzebuje `OPENROUTER_API_KEY` oraz pliku [prompt-final.txt](../scripts/benchmark/prompt-final.txt). Domyślne wartości `MY_STUDY_CONCURRENCY=3` i `MY_STUDY_JPEG_QUALITY=90` można zmienić w środowisku serwera. Limit pojedynczego przesyłanego pliku wynosi 32 MiB. Panel „Modele” zapisuje identyfikatory w SQLite.

Otwarta pozostaje weryfikacja bieżącego połączenia z OpenRouter i jakości nowych odpowiedzi. Test przeglądarkowy kończył się odczytem schowka. Wklejenie do NotebookLM i testy aparatu na telefonie zaplanowano w 3.3. Rozpoznawanie wspólnej części fragmentów używa heurystyki porównującej do 500 słów końca i początku tekstu. Propozycja wymaga akceptacji.

## 3.3 Beta na telefon

Odbiór lokalny przeprowadzono na Linux Mint 22, z produkcyjną kompilacją pod `/my-study/`. Testy Playwright uruchomiono jednorazowo na tymczasowej bazie przez osobny nginx 1.24 z testowym certyfikatem HTTPS i Basic Auth. W Chromium zaufanie ograniczono do klucza certyfikatu testowego dla rejestracji service workera. Firefox korzystał z testowego kontekstu akceptującego lokalny certyfikat. Odpowiedzi dla zdjęć próbek odtworzono z benchmarku.

| Sprawdzenie | Wynik lokalny |
|---|---|
| Firefox 159 na komputerze bez urządzenia wideo | Po próbie otwarcia aparatu pojawia się komunikat o braku kamery. Powrót do importu działa. |
| Galeria, przegląd i eksport w Firefoxie | Zaimportowano razem sześć zdjęć, odrzucono drugie ujęcie strony 184 i zatwierdzono sesję. Pliki TXT i Markdown zawierały strony 181–185 i pojedynczy znacznik 184. |
| Odmowa uprawnień w Chromium | Symulowane odrzucenie getUserMedia z NotAllowedError. Komunikat wskazał ustawienia witryny. Galeria pozostała dostępna. |
| Kamera w Chromium, okno 390 × 844 | Wirtualne urządzenie w pełnym Chromium. Sprawdzono podgląd, siatkę, trzy zdjęcia w serii, licznik, miniaturę, cofnięcie jednego zdjęcia, blokadę migawki offline, wznowienie i powrót do wpisywania tekstu. Test dotyczył aparatu i wysyłania, bez oceny OCR syntetycznych klatek. |
| Przerwana wysyłka, druga przeglądarka, kopiowanie | Powtórzono test 3.2 z dwoma profilami Chromium. Po utracie odpowiedzi ponowienie zachowało sześć ujęć. Sprawdzono kolejność znaczników w schowku i scalanie fragmentów. |
| HTTPS, hasło, prefiks i SSE | Lokalny nginx zwrócił 401 dla obu adresów wejściowych, API, adresu zdjęcia, trasy rozdziału, manifestu i skryptu SW bez hasła. Po uwierzytelnieniu sprawdzono przekierowanie, odświeżenie trasy rozdziału, przesyłanie JPEG oraz natychmiastowe zdarzenie SSE. Testowa ścieżka `/gry/` zwróciła niezależną odpowiedź. |
| PWA | Aktywny service worker w Chromium miał zakres `/my-study/`, własny prefiks cache i nie obejmował `/gry/`. Manifest wskazuje tryb standalone i ikony PNG 192 oraz 512 px. |
| Wydanie i usługa | `systemd-analyze verify` zaakceptował plik usługi. Zestaw plików skopiowany według README do katalogu tymczasowego uruchomił Fastify z migracjami. Sprawdzono health, trasę SPA, typy MIME skryptu, manifestu i obu ikon. |
| Kontrole projektu | 18/18 testów npm, typecheck, lint i build przeszły. Vite zgłasza ostrzeżenie o rozmiarze pakietu JS. |

### Otwarte po wdrożeniu

Brak dostępu do docelowego serwera i fizycznego telefonu w środowisku testowym. Konfigurację i procedurę aktualizacji opisuje [README](../README.md).

- [ ] Uruchomić usługę systemd na Ubuntu i powtórzyć testy HTTPS, hasła, obu adresów wejściowych, SSE, głębokich tras i zakresu względem `/gry/` na docelowej domenie.
- [ ] W Chrome na Androidzie i po instalacji z ikony sprawdzić tylną kamerę, zgodę i odmowę, ostrość drobnego druku, orientację, serię bez zapisu w galerii, latarkę, zoom oraz blokadę wygaszania.
- [ ] Wykonać zdjęcia systemowym aparatem offline. Po odzyskaniu połączenia zaimportować je w PWA bez zgody na kamerę, zatwierdzić bez zachowywania oryginałów i sprawdzić pliki w galerii telefonu.
- [ ] Po potwierdzeniu wysyłek zamknąć aplikację na telefonie, wznowić sesję na PC, sprawdzić bieżące wyniki OpenRouter, zatwierdzić oraz ręcznie wkleić cały rozdział do NotebookLM jako jedno źródło.
