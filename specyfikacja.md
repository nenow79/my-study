# My Study — specyfikacja 1.0

Etap 1 zakończony. Dokument opisuje uzgodniony zakres produktu. Pierwotny pomysł z `initial_prompt.md` pozostaje materiałem historycznym. Wyniki benchmarku i testów aplikacji powstaną w kolejnych etapach.

| Kolejność | Dokument | Wynik |
|---|---|---|
| 2 | [Benchmark transkrypcji](docs/02-benchmark.md) | Raport z pomiarów, wybór modeli i ustawień |
| 3 | [Implementacja i odbiór](docs/03-implementacja.md) | Działająca aplikacja, testy i instrukcja wdrożenia |

## Cel

Głównym celem My Study jest przygotowanie spójnego źródła do dalszej nauki w Google NotebookLM. Użytkownik fotografuje wybrane strony bez zapisywania ich w galerii telefonu, weryfikuje transkrypcję, zatwierdza materiał i kopiuje cały rozdział jako jedno źródło do wklejenia w NotebookLM.

Priorytetem są wierność tekstu, kolejność fragmentów i łatwe kopiowanie lub pobieranie materiałów. Czytnik pełni funkcję pomocniczą. Przekazanie materiału do NotebookLM nie wymaga generowania opracowań.

Pierwsza wersja nie obejmuje prywatnych notatek użytkownika. W przyszłości można rozważyć jedną edytowalną notatkę Markdown na książkę i jedną na rozdział. Gotowy tryb AI „Notatka do nauki” pozostaje rodzajem opracowania.

## Ustalenia

- Nazwa aplikacji w interfejsie i manifeście PWA to „My Study”.
- Aplikacja nie obsługuje kont, haseł ani ról. Po wdrożeniu właściciel zabezpiecza w nginx cały serwis, w tym API i pliki. Każdy z dostępem może również zmieniać treści i uruchamiać płatne operacje. Backend nie powinien być publicznie dostępny z pominięciem nginx.

## Języki

- Interfejs, komunikaty błędów dla użytkownika, specyfikacja i dokumentacja użytkownika są po polsku. Nazewnictwo w kodzie, komentarze programistyczne i logi techniczne są po angielsku.
- Transkrypcja zachowuje oryginalny język książki. Użytkownik wybiera język docelowy dla każdego opracowania, domyślnie polski. Aplikacja zapisuje wybrany język wraz z wynikiem.

## Dodawanie książki

- Użytkownik może wypełnić formularz ręcznie lub sfotografować okładkę albo stronę tytułową. AI uzupełnia tylko dane widoczne na zdjęciu. Przed zapisaniem użytkownik może je poprawić i zatwierdzić.
- Wymagany jest tylko tytuł. Opcjonalne pola to autorzy, podtytuł, wydawnictwo, rok wydania, ISBN, język, własny opis książki, tagi i miniatura okładki.
- Aplikacja zachowuje miniaturę sfotografowanej okładki na potrzeby biblioteki niezależnie od ustawienia „Zachowaj oryginały”.
- Pierwsza wersja nie pobiera danych z zewnętrznych baz książek.

## Ekran główny

- Po uruchomieniu aplikacja otwiera bibliotekę bez osobnego pulpitu. Jeśli istnieją niedokończone sesje, wyświetla je nad książkami i pozwala bezpośrednio wznowić pracę.
- Użytkownik może przełączać bibliotekę między siatką okładek a listą. Domyślnie książki są uporządkowane od ostatnio aktywnych.
- Na ekranie głównym są dostępne wyszukiwarka, filtry i łatwo dostępny przycisk „Skanuj”.

### Rozpoczynanie skanowania

- „Skanuj” otwiera okno „Nowa sesja” z ostatnio skanowaną książką i rozdziałem, jeśli są nadal dostępne. Wznowienie rozpoczętej sesji jest osobną akcją.
- Użytkownik może wybrać lub dodać książkę, a następnie wybrać lub utworzyć rozdział albo włączyć automatyczne rozpoznawanie rozdziału. Przy pustej bibliotece okno umożliwia dodanie pierwszej książki.
- Przy tworzeniu i wznawianiu sesji dostępne są trzy opcje „Aparat”, „Galeria” i „Dodaj tekst”. Wszystkie można łączyć w jednej sesji. Pole „Zachowaj oryginały” dotyczy tylko zdjęć i jest odznaczone przy każdej nowej sesji.

## Widok książki

- Po wybraniu książki w bibliotece użytkownik widzi okładkę, tytuł, autorów, wydawnictwo, rok wydania oraz liczbę rozdziałów i stron. Nagłówek wyróżnia „Kopiuj do NotebookLM” obok akcji „Skanuj”, „Czytaj” i „Eksport”.
- „Skanuj” otwiera nową sesję dla wyświetlanej książki. „Czytaj” otwiera całą zatwierdzoną treść książki w kolejności rozdziałów, z możliwością ciągłej lektury i przechodzenia między rozdziałami. „Eksport” otwiera wybór zakresu i formatu eksportu.
- Zakładka „Rozdziały” pokazuje tytuły, liczbę stron i opracowań w każdym rozdziale oraz oznaczenia nieaktualnych opracowań. Użytkownik może otworzyć rozdział, dodać nowy lub zmienić kolejność rozdziałów.
- Zakładka „Opracowania” zbiera opracowania ze wszystkich rozdziałów książki i pozwala filtrować je według rozdziału i typu.
- Zakładka „Informacje” udostępnia okładkę, edycję metadanych i tagów, łączny koszt przetwarzania książki oraz opcje archiwizacji i usunięcia.

## Widok rozdziału

- Nagłówek zawiera powrót do książki, numer i tytuł rozdziału, liczbę stron i opracowań oraz wyróżniony przycisk „Kopiuj do NotebookLM” obok akcji „Dodaj treść”, „Opracuj” i „Eksport”.
- Domyślna zakładka „Treść” otwiera rozdział w trybie czytania. Wyświetla ciągły tekst ze sformatowanym Markdown i numerami stron. Udostępnia spis treści z nagłówków, ustawienia czytnika, tryb pełnoekranowy i kopiowanie całego rozdziału.
- Zakładka „Strony” pokazuje uporządkowaną listę stron i fragmentów oraz miniatury zachowanych zdjęć. Użytkownik może edytować transkrypcję i numerację, przeciągać elementy w celu zmiany kolejności oraz usuwać pojedyncze strony i fragmenty. Ponowna transkrypcja jest dostępna tylko dla ujęć z zachowanym zdjęciem.
- Zakładka „Opracowania” pokazuje wszystkie opracowania rozdziału wraz z datą, modelem, kosztem i informacją o aktualności. Można w niej otworzyć istniejący wynik lub wygenerować kolejny.

## Wyszukiwanie w bibliotece

- Użytkownik może wyszukiwać książki po tytule i autorze oraz filtrować wyniki według tagów.
- Domyślnie wyszukiwanie obejmuje książki aktywne i zarchiwizowane. Użytkownik może ograniczyć wyniki do aktywnej biblioteki.
- Wyszukiwanie ignoruje wielkość liter i traktuje „ą ć ę ł ń ó ś ź ż” jak „a c e l n o s z z” zarówno w zapytaniu, jak i w indeksie. Podświetlone wyniki i tekst źródłowy zachowują oryginalną pisownię.
- SQLite FTS5 umożliwia wyszukiwanie pełnotekstowe w zatwierdzonej treści rozdziałów i zapisanych opracowaniach. Wyszukiwanie działa na serwerze aplikacji bez wywołań AI.
- Wynik pokazuje książkę, rozdział, nazwę opracowania, jeśli dotyczy, oraz fragment z podświetlonym dopasowaniem. Wybranie wyniku otwiera czytnik w miejscu dopasowania.
- Indeks uwzględnia zmiany po edycji, zatwierdzeniu sesji, usunięciu i przywróceniu materiału. Elementy w koszu nie pojawiają się w wynikach.

## Archiwum i kosz

- Zarchiwizowana książka znika z listy aktywnych książek i pozostaje bezterminowo dostępna w osobnym widoku „Archiwum”. Można ją przywrócić do aktywnej biblioteki.
- Usunięcie książki, rozdziału lub opracowania przenosi element do kosza na 30 dni od usunięcia. W tym czasie można go przywrócić wraz z zawartością i zachowanymi plikami. Przywrócenie książki nie przywraca elementów usuniętych osobno przed nią.
- Po 30 dniach aplikacja automatycznie usuwa element trwale. Użytkownik może wcześniej opróżnić kosz po potwierdzeniu.
- Zdjęcia tymczasowe z sesji skanowania omijają kosz. Obowiązują zasady z sekcji „Przechowywanie zdjęć”.

## Struktura książki

- Książka zawiera rozdziały odpowiadające rozdziałom książki. Każdy rozdział zawiera uporządkowane strony i fragmenty.
- Podrozdziały pozostają nagłówkami Markdown w tekście rozdziału. Nie są osobnymi jednostkami streszczania ani eksportu.

## Półautomatyczne rozpoznawanie rozdziałów

- Przed skanowaniem użytkownik może utworzyć rozdział, wybrać istniejący lub rozpocząć sesję w obrębie książki bez wybierania rozdziału.
- W ramach transkrypcji model odczytuje widoczny numer i tytuł rozdziału, również z nagłówków i stopek. Informacja z późniejszego ujęcia może posłużyć do zaproponowania przypisania wcześniejszych stron sesji.
- Użytkownik może zatwierdzić utworzenie proponowanego rozdziału, poprawić nazwę lub wybrać istniejący rozdział. Gdy brak danych, może przypisać materiał ręcznie.
- Po zakończeniu sesji aplikacja pokazuje wykryte zmiany rozdziału i proponuje miejsce podziału. Podział wymaga potwierdzenia i nie przerywa fotografowania.

## Skanowanie stron i fragmentów

- Domyślnie użytkownik fotografuje całą stronę. Może też dodać wybrany fragment. Aplikacja rozróżnia oba rodzaje ujęć.
- Każde ujęcie stanowi osobny rekord z własną transkrypcją, opcjonalnym numerem strony i pozycją w rozdziale. Kilka fragmentów może mieć ten sam numer strony.
- Użytkownik może poprawić transkrypcję pojedynczego ujęcia i zmienić kolejność materiału. Rozdział można czytać i kopiować jako ciągły tekst.
- Aplikacja obsługuje m.in. dwukolumnowe strony A4 i jednokolumnowe strony A5. Kolejność czytania wynika z układu treści na zdjęciu.

## Ręczne dodawanie tekstu

- „Dodaj tekst” otwiera edytor Markdown z podglądem i opcjonalnym polem numeru strony. Użytkownik może wpisać lub wkleić tekst, również w sesji bez zdjęć. Bezpośredni import plików TXT i Markdown pozostaje poza zakresem pierwszej wersji.
- Ręcznie dodany fragment trafia do podglądu sesji bez wywołania OCR. Podlega tym samym zasadom porządkowania, wykrywania duplikatów i zatwierdzania co transkrypcje. Po zatwierdzeniu jest częścią tekstu źródłowego rozdziału.

## Aparat i import zdjęć

- Widok aparatu w przeglądarce pokazuje obraz na żywo i domyślnie wybiera tylną kamerę. Użytkownik może wykonywać kolejne zdjęcia bez zapisywania ich w galerii i bez potwierdzania każdego ujęcia.
- Ekran pokazuje licznik zdjęć i miniaturę ostatniego ujęcia. Użytkownik może cofnąć ostatnie ujęcie oraz włączyć siatkę pomocniczą do kadrowania.
- Gdy telefon i przeglądarka udostępniają odpowiednie funkcje, aplikacja pozwala sterować latarką i przybliżeniem oraz zapobiega wygaszaniu ekranu podczas skanowania. Brak tych funkcji nie blokuje fotografowania.
- Import wielu zdjęć naraz nie wymaga uruchamiania aparatu ani udzielania aplikacji dostępu do kamery.
- Bez połączenia użytkownik może fotografować strony systemowym aparatem telefonu poza aplikacją. Po odzyskaniu łączności sam wybiera zapisane zdjęcia z galerii. Aplikacja nie usuwa ich z telefonu. Opcja „Zachowaj oryginały” dotyczy kopii na serwerze.
- Pierwsza wersja nie obejmuje automatycznego wykrywania krawędzi, korekcji perspektywy, automatycznego wyzwalania migawki ani wykrywania nieostrości.

## Utrata połączenia z serwerem

- Fotografowanie i import wymagają połączenia z serwerem. Po wykryciu utraty połączenia aplikacja wyświetla komunikat i wstrzymuje dodawanie zdjęć do czasu odzyskania łączności.
- Jeśli wysyłanie zostanie przerwane, aplikacja oznacza ujęcie jako niepotwierdzone. Dopóki widok pozostaje otwarty, pozwala ponowić wysyłanie po odzyskaniu połączenia bez tworzenia duplikatu. Ostrzega, że zamknięcie widoku grozi utratą niepotwierdzonych ujęć.
- Przeglądarka nie zapisuje trwałej kolejki zdjęć do wysłania. Utrata połączenia telefonu nie przerywa przetwarzania zdjęć już zapisanych na serwerze.

## Przetwarzanie w tle i praca na różnych urządzeniach

- Serwer zapisuje przesłane zdjęcia i zarządza kolejką transkrypcji. Użytkownik może fotografować kolejne strony bez czekania na wyniki. Kolejność ukończenia zadań nie zmienia kolejności ujęć w sesji.
- Interfejs rozróżnia przesyłanie zdjęć i przetwarzanie na serwerze. Dopiero gdy serwer potwierdzi zapis wszystkich zdjęć z sesji, aplikacja informuje, że można zamknąć przeglądarkę. Przesłane zdjęcia są przetwarzane również po jej zamknięciu.
- Użytkownik może mieć wiele otwartych sesji, również dla różnych książek. Na dowolnym urządzeniu ma dostęp do listy sesji, postępu przetwarzania, błędów i wyników. Może wznowić weryfikację i zatwierdzić sesję na innym urządzeniu.

## Sesja skanowania i zatwierdzanie zmian

- W istniejącym rozdziale przycisk „Dodaj treść” rozpoczyna nową sesję. Każda sesja, również pierwsza, wymaga zatwierdzenia podglądu zmian.
- Aplikacja zapisuje wersję roboczą wraz ze zdjęciami, transkrypcjami i poprawkami. Po wznowieniu sesji użytkownik nadal może porównać tekst z oryginałem.
- Dla każdego nowego ujęcia można powiększyć zdjęcie, edytować transkrypcję, ponowić przetwarzanie tym samym lub lepszym modelem albo usunąć ujęcie z sesji. Model oznacza nieczytelne fragmenty jako `[nieczytelne]`.
- Podgląd pokazuje nowe ujęcia wśród dotychczasowych, ich przypisanie do rozdziałów, kolejność i potencjalne duplikaty. Użytkownik może przejrzeć tekst, poprawić numerację i przypisania oraz rozstrzygnąć konflikty przed zatwierdzeniem.
- „Anuluj” odrzuca sesję bez zmiany książki. „Zatwierdź zmiany” zapisuje cały zaakceptowany zestaw po rozstrzygnięciu konfliktów. Do tego czasu widok i eksport zapisanego rozdziału pozostają bez zmian.
- Dodanie materiału nie wymaga ponownej transkrypcji wcześniejszych ujęć. Ich tekst i ręczne poprawki pozostają bez zmian, chyba że użytkownik wyraźnie wybierze zastąpienie ujęcia.
- Po zmianie zatwierdzonej treści rozdziału wcześniejsze opracowania pozostają dostępne z oznaczeniem „Nieaktualne”. Aplikacja nie generuje ich ponownie automatycznie.

## Zastępowanie transkrypcji

- Przed zastąpieniem zapisanej transkrypcji po ręcznej edycji lub ponownym rozpoznaniu tekstu aplikacja pokazuje porównanie bieżącego i proponowanego tekstu. Użytkownik może zatwierdzić zmianę albo ją odrzucić.
- Odrzucenie propozycji pozostawia tekst i status opracowań bez zmian. Po zatwierdzeniu zastąpienia poprzedni tekst nie trafia do kosza i nie można go przywrócić w aplikacji.
- Aplikacja nie przechowuje historii transkrypcji. Do sprawdzania aktualności opracowań i wznawiania zadań wystarcza numer wersji treści rozdziału, aktualizowany przy zapisie zmienionej treści.

## Przechowywanie zdjęć

- Pole „Zachowaj oryginały” jest domyślnie odznaczone dla każdej sesji. W tym trybie aplikacja usuwa zdjęcia dopiero po pomyślnym zapisaniu zatwierdzonych zmian. Błąd przetwarzania lub zapisu nie powoduje utraty zdjęcia.
- Anulowanie sesji usuwa jej tymczasowe zdjęcia. Nie wpływa na oryginały zapisane w poprzednich sesjach.
- Po zaznaczeniu pola aplikacja zachowuje oryginalny plik. Użytkownik może go później usunąć bez utraty transkrypcji, numeru strony i miejsca w rozdziale.
- Ponowne przetwarzanie ujęcia jest dostępne, dopóki aplikacja ma zdjęcie. Po jego usunięciu nadal można edytować tekst ręcznie.

## Potencjalne duplikaty

- Po transkrypcji aplikacja porównuje ujęcia w obrębie rozdziału na podstawie dostępnych numerów stron i podobieństwa tekstu, bez dodatkowych zapytań do AI. Zbieżność numerów wystarcza do ostrzeżenia przy dwóch pełnych stronach. Przy fragmentach o ostrzeżeniu decyduje podobieństwo treści.
- Ostrzeżenia nie przerywają fotografowania. Użytkownik może przejrzeć je po sesji. Do czasu decyzji aplikacja zachowuje oba ujęcia.
- Użytkownik może zastąpić poprzednie ujęcie nowym, zachować oba lub odrzucić nowe. Po wybraniu „Zachowaj oba” aplikacja nie ponawia ostrzeżenia dla tej samej pary niezmienionych ujęć.

### Częściowo pokrywające się fragmenty

- Algorytm porównuje tekst fragmentów tej samej strony bez dodatkowych wywołań AI. Gdy wykryje częściowe pokrycie, podświetla wspólny tekst i różnice oraz pokazuje proponowany wynik scalenia.
- Użytkownik może poprawić wynik przed zatwierdzeniem lub odrzucić propozycję i pozostawić oba fragmenty osobno. Przy różnicach podgląd domyślnie zachowuje wcześniejsze ręczne poprawki.
- Dopiero akceptacja propozycji oznacza potwierdzenie ciągłości fragmentów. Scalenie wpływa na zapisany rozdział i eksport po zatwierdzeniu całej sesji. Transkrypcje źródłowe pozostają oddzielne.

## Kolejność materiału

- Domyślnie aplikacja porządkuje ujęcia według numerów stron, również przy dodawaniu materiału do istniejącego rozdziału. Fragmenty tej samej strony zachowują kolejność fotografowania.
- Ujęcia bez numeru zachowują położenie względem sąsiednich zdjęć z sesji.
- Użytkownik może poprawić numer strony i ręcznie zmienić kolejność ujęć. Dodanie materiału nie zmienia ręcznie ustalonej kolejności wcześniejszych ujęć.
- Eksport zachowuje znane numery stron w postaci znaczników, np. `[Strona 181]`.

## Łączenie tekstu

- Widok rozdziału i eksport korzystają z tych samych reguł łączenia, bez dodatkowych wywołań AI. Transkrypcje poszczególnych ujęć pozostają niezmienione.
- Usuwać zbędne podziały wierszy, zachowując akapity, nagłówki i strukturę Markdown. Łączyć wyrazy rozdzielone na granicy kolejnych stron, gdy podział jest jednoznaczny. Znacznik strony nie może rozdzielać wyrazu.
- Nie scalać tekstu przez lukę ani między fragmentami bez potwierdzonej ciągłości. Dla luk wynikających ze znanej numeracji wstawiać np. `[Pominięto strony 182–184]`. Po zmianie zawartości rozdziału wyliczyć oznaczenia ponownie.

## Treść rozdziału

Pierwsza wersja tworzy tekst w Markdown. Nie wycina ani nie przechowuje ilustracji jako osobnych plików. Opcja zachowania zdjęć całych stron działa niezależnie.

- Wiernie przepisać tekst, podpisy autora oraz przypisy z numeracją. Ramki edukacyjne wydzielić jako osobne bloki.
- Odtworzyć tabele w Markdown z zachowaniem nagłówków i relacji między komórkami.
- Dla wykresów opisać zależności i podać czytelne wartości. Dla diagramów opisać elementy i ich relacje. Dla ilustracji technicznych przepisać oznaczenia i opisać działanie.
- W przypadku fotografii osób zachować tylko oryginalny podpis.
- Każdy opis wygenerowany przez model oznaczyć jako „Opis AI” zarówno w widoku rozdziału, jak i w kopiowanym tekście. Oryginalny podpis pozostawić poza tym blokiem.

## Kopiowanie i eksport

### Kopiuj do NotebookLM

- Jedno kliknięcie kopiuje do schowka gotowy tekst Markdown bez otwierania ustawień eksportu. W widoku książki obejmuje całą zatwierdzoną treść książki, a w widoku rozdziału cały zatwierdzony rozdział.
- Po zatwierdzeniu sesji aplikacja pokazuje wyróżnioną akcję „Kopiuj do NotebookLM” przy każdym zmienionym rozdziale. Kopiuje ona aktualny rozdział wraz z wcześniej zapisanymi stronami. Przed kliknięciem widać zakres kopiowania.
- Tekst zawiera tytuł książki, dostępne metadane bibliograficzne, nagłówki, znane zakresy stron, znaczniki stron w tekście i oznaczenia „Opis AI”. Pomija wersje robocze i opracowania.
- Po udanym zapisie aplikacja wyświetla „Skopiowano do schowka”, liczbę stron i znaków oraz odnośnik „Otwórz NotebookLM”. Użytkownik sam wkleja materiał jako źródło. My Study nie wymaga połączenia z kontem Google.
- Jeśli przeglądarka odmówi zapisu do schowka, aplikacja udostępnia gotowy tekst do ręcznego skopiowania i nie wyświetla potwierdzenia sukcesu.

### Pozostałe opcje eksportu

- Użytkownik może skopiować pojedynczą stronę, rozdział, wybrane rozdziały, całą książkę lub pojedyncze opracowanie. Dla każdego z tych zakresów poza pojedynczą stroną może też pobrać plik TXT lub Markdown (.md).
- Eksport materiału źródłowego zawiera tytuł, autorów i pozostałe dostępne dane bibliograficzne, nagłówki rozdziałów i podrozdziałów, numery stron oraz oznaczenia „Opis AI”. Opracowania eksportuje się oddzielnie.
- Markdown zachowuje składnię formatowania. TXT zachowuje czytelny układ tekstu bez składni Markdown.

## Czytanie w aplikacji

- Na telefonie i komputerze widoki rozdziałów oraz opracowań domyślnie wyświetlają sformatowany Markdown. Widok do czytania ukrywa znaczniki składni. Podczas korekty transkrypcji można przełączyć się między edycją Markdown a podglądem.
- Tekst ma wygodną do czytania szerokość kolumny, wyraźną interlinię i odstępy między akapitami. Style wyróżniają poziomy nagłówków, listy, cytaty, przypisy, ramki edukacyjne i bloki „Opis AI”. Numery stron są widoczne, ale dyskretne.
- Tabele mają wyróżnione nagłówki i czytelne granice komórek. Na wąskim ekranie szeroką tabelę można przewijać w poziomie bez przesuwania całej strony.

- Czytelnik może wybrać jasny lub ciemny motyw, wielkość tekstu oraz czcionkę szeryfową lub bezszeryfową. Aplikacja zapamiętuje preferencje wyglądu.
- Tryb pełnoekranowy ukrywa nawigację aplikacji na czas lektury.
- Aplikacja tworzy spis treści z nagłówków Markdown z zachowaniem ich hierarchii. Wybranie pozycji przenosi do odpowiedniego miejsca w tekście.
- Aplikacja zapamiętuje miejsce czytania osobno dla każdego rozdziału i opracowania oraz przywraca je przy ponownym otwarciu.
- Preferencje wyglądu i miejsce czytania są zapisywane wyłącznie w bieżącym profilu przeglądarki. Aplikacja nie wysyła ich na serwer ani nie synchronizuje między urządzeniami. Wyczyszczenie danych witryny usuwa te ustawienia i postęp lektury.

## Opracowania rozdziału

**Status 28.12.2026 — on hold.** Wstrzymujemy wdrażanie opracowań AI, w tym tłumaczeń, generowania, blokad, wyszukiwania opracowań i ich testów odbiorczych. Poniższe wymagania pozostają zapisane na przyszłość. Transkrypcja i rozpoznawanie materiału działają nadal.

Użytkownik wybiera jeden z sześciu gotowych trybów lub wpisuje własną instrukcję dla pojedynczego zadania. Pierwsza wersja nie obejmuje zapisywania własnych szablonów instrukcji.

| Tryb | Oczekiwany wynik |
|---|---|
| Krótkie streszczenie | Najważniejsze informacje w kilku akapitach |
| Szczegółowe streszczenie | Omówienie argumentacji, przykładów i zależności |
| Notatka do nauki | Materiał uporządkowany za pomocą nagłówków, definicji i wypunktowań |
| Kluczowe pojęcia | Słownik pojęć z wyjaśnieniami |
| Pytania kontrolne | Pytania i odpowiedzi sprawdzające zrozumienie materiału |
| Tłumaczenie rozdziału | Pełny przekład zatwierdzonej treści rozdziału na wybrany język z zachowaniem struktury Markdown i numerów stron. Tłumaczenie jest osobnym opracowaniem i nie zmienia transkrypcji. |

Rozdział może mieć dowolną liczbę opracowań, również tego samego typu. Każde udane generowanie, także po wybraniu „Wygeneruj ponownie”, tworzy osobny zapis i zachowuje wcześniejsze wyniki.

- Aplikacja zapisuje treść opracowania, nazwę, typ, datę wygenerowania, użyty model AI, użyty prompt, koszt generowania i powiązanie z wersją treści rozdziału, na podstawie której powstał wynik.
- Użytkownik może przeczytać, skopiować, zmienić nazwę lub usunąć pojedyncze opracowanie. Przy każdym wyniku widzi, czy odpowiada on aktualnej treści rozdziału.
- Zapis promptu w historii opracowania nie tworzy szablonu.

### Blokada edycji podczas generowania

- Od rozpoczęcia generowania do zakończenia ostatniego aktywnego opracowania danego rozdziału serwer blokuje zmiany jego treści na wszystkich urządzeniach. Blokada obejmuje edycję, usuwanie i zmianę kolejności ujęć oraz zatwierdzanie sesji zmieniającej rozdział.
- Interfejs wyjaśnia powód blokady i pokazuje postęp. Można nadal czytać rozdział, zbierać zdjęcia w sesji roboczej i edytować inne rozdziały.
- Zakończenie, anulowanie lub błąd wymagający interwencji użytkownika zwalnia blokadę danego zadania. Automatyczne ponowienia pozostają częścią aktywnego zadania.
- Przed ręcznym wznowieniem aplikacja sprawdza wersję treści. Jeśli rozdział został zmieniony, nie łączy wcześniejszych wyników z nową wersją. Informuje użytkownika, że konieczne jest rozpoczęcie generowania od początku, i czeka na jego decyzję.

### Długie rozdziały

- Jeśli materiał i przewidywana odpowiedź mieszczą się w limitach modelu, aplikacja wysyła jedno zapytanie. W przeciwnym razie dzieli materiał automatycznie, preferując granice podrozdziałów i akapitów.
- Przy streszczaniu aplikacja tworzy streszczenia częściowe, a następnie przygotowuje z nich spójne opracowanie. Przy tłumaczeniu przekazuje kontekst i ustaloną terminologię między częściami oraz łączy przekład w kolejności tekstu źródłowego.
- Słownik pojęć powstaje ze scalenia wyników i usunięcia powtórzeń. Pytania kontrolne obejmują poszczególne części materiału.
- Użytkownik widzi postęp, np. „Przetwarzanie części 3 z 7”. Aplikacja zapisuje ukończone części i po błędzie pozwala wznowić pracę bez ponawiania zakończonych etapów. Obowiązują zasady kolejki dotyczące nieznanego wyniku płatnych wywołań.
- Po zakończeniu użytkownik otrzymuje jedno opracowanie z sumą kosztów wszystkich etapów.

## Technologia i backend

- Frontend, backend i obsługę kolejki zadań implementujemy w TypeScript. Aplikacja nie wymaga środowiska uruchomieniowego Pythona.
- Backend udostępnia API aplikacji za pomocą frameworka Fastify.
- Transkrypcję i generowanie opracowań realizują modele dostępne przez OpenRouter. Zakres lokalnego przetwarzania zdjęć w pierwszej wersji nie uzasadnia osobnej usługi w Pythonie.

## Organizacja projektu

Jedno repozytorium wykorzystuje npm workspaces z trzema prywatnymi pakietami, bez Turborepo i Nx.

| Katalog | Pakiet | Odpowiedzialność |
|---|---|---|
| `apps/web` | `@my-study/web` | Interfejs React i PWA |
| `apps/server` | `@my-study/server` | API Fastify, kolejka, dostęp do SQLite, plików i OpenRouter |
| `packages/shared` | `@my-study/shared` | Typy, kontrakty API, schematy Zod i wspólne funkcje przetwarzania tekstu |

- Frontend i backend mogą importować kod z `shared`. Pakiet wspólny nie zależy od aplikacji, nie zawiera sekretów ani kodu wymagającego dostępu do serwera.
- Każdy pakiet deklaruje własne zależności w `package.json`. Główny katalog zawiera wspólny `package-lock.json`, konfigurację workspaces i bazową konfigurację TypeScript.
- Z głównego katalogu można uruchomić środowisko deweloperskie (`npm run dev`), kompilację (`npm run build`), testy (`npm test`), lint (`npm run lint`), kontrolę typów (`npm run typecheck`), migracje (`npm run db:migrate`) i serwer produkcyjny (`npm start`). Kompilacja rozpoczyna się od `shared`.

## Frontend

Interfejs projektujemy najpierw dla telefonów. Na większych ekranach widok weryfikacji pozwala porównać zdjęcie z transkrypcją obok siebie, a czytnik zachowuje wygodną szerokość tekstu.

| Technologia | Zastosowanie |
|---|---|
| React i TypeScript w trybie strict | Komponenty interfejsu i kontrola typów |
| Vite i vite-plugin-pwa | Środowisko deweloperskie, budowanie aplikacji i obsługa PWA |
| Tailwind CSS, shadcn/ui i Lucide | Style, komponenty i ikony |
| React Router | Nawigacja |
| TanStack Query | Pobieranie i synchronizacja danych z API |
| Zod | Schematy walidacji współdzielone z backendem |
| react-markdown i remark-gfm | Wyświetlanie Markdown, w tym tabel |
| Server-Sent Events (SSE) | Przekazywanie postępu zadań z serwera do interfejsu |

W pierwszej wersji stan interfejsu obsługuje React, a dane z serwera obsługuje TanStack Query. Nie dodajemy Redux ani Zustand.

## Styl wizualny

- Biblioteka, skanowanie i zarządzanie opracowaniami mają przestronny układ, nowoczesną typografię, delikatne zaokrąglenia i subtelne cienie. Jeden kolor akcentu wyróżnia główne działania.
- Czytnik wykorzystuje książkową typografię z możliwością wyboru kroju pisma. Użytkownik może włączyć ciepłe tło przypominające papier wyłącznie w czytniku, bez zmiany wyglądu pozostałych ekranów.
- Motywy jasny i ciemny zachowują spójny wygląd elementów sterujących w całej aplikacji.

## Baza danych i pliki

- Aplikacja korzysta z lokalnej bazy SQLite w trybie WAL. Nie wymaga osobnego serwera bazy danych.
- Backend korzysta z Drizzle ORM. Schemat tabel definiujemy w TypeScript, a zmiany struktury bazy wprowadzamy za pomocą wersjonowanych migracji.
- Pliki zdjęć są przechowywane na dysku serwera. SQLite przechowuje ich ścieżki, metadane oraz powiązania z rekordami aplikacji.

## Konfiguracja OpenRouter

Parametry przetwarzania zdjęć i wybór modeli transkrypcji podlegają weryfikacji w etapie 2. Model awaryjny uruchamia użytkownik. Automatyczne ponowienie korzysta z tego samego modelu co pierwotna próba.

- Klucz API jest przechowywany po stronie serwera w pliku `.env`. Tylko backend komunikuje się z OpenRouter. Klucz nie jest udostępniany przeglądarce ani wyświetlany w panelu ustawień.
- W panelu ustawień użytkownik ręcznie wpisuje i zapisuje osobne identyfikatory modeli dla czterech zadań. Rozpoznawanie okładki lub strony tytułowej, standardowa transkrypcja i ponowna transkrypcja trudnych stron wymagają modeli obsługujących obrazy. Do tworzenia opracowań wystarcza model tekstowy.
- Ustawienia modeli są wspólne dla całej aplikacji i zachowują się po restarcie serwera. Ich zmiana nie wymaga ponownego wdrożenia.
- Pierwsza wersja panelu nie pobiera katalogu modeli ani cennika i nie służy do testowania lub porównywania modeli.

## Koszty AI

- Aplikacja pokazuje koszt w USD przy transkrypcji, sesji skanowania, opracowaniu i książce. Nie udostępnia historii wywołań API, zestawień miesięcznych, statystyk według modeli ani średniego kosztu strony.
- Każdą opłatę uwzględniamy w danej sumie tylko raz. Koszt książki obejmuje także płatne ponowienia, błędy i anulowane sesje przypisane do książki.
- Przy braku danych wyświetlamy „Koszt nieznany”, a niepełną sumę oznaczamy jako sumę znanych opłat.
- Właściciel może ustawić limit wydatków na dedykowanym kluczu w OpenRouter. Aplikacja pokazuje koszty, ale nie egzekwuje własnych limitów. Jeśli dostawca odrzuci żądanie z powodu wyczerpania limitu, zadanie czeka na ręczne ponowienie bez utraty materiału.

## Przygotowanie zdjęć do transkrypcji

- Przeglądarka przesyła zdjęcie bez dodatkowej kompresji. Backend używa biblioteki Sharp do utworzenia kopii dla OpenRouter i miniatury do podglądu. Oryginał pozostaje bez zmian i podlega zasadom przechowywania zdjęć.
- Backend uwzględnia orientację EXIF przed skalowaniem i usuwa metadane, w tym GPS, z obu kopii. Do OpenRouter trafia tylko zoptymalizowana kopia.
- Początkowe ustawienia kopii dla AI to JPEG o jakości 90 i maksymalnej długości dłuższego boku 2400 px. Jakość JPEG jest konfigurowalna. Dłuższy bok miniatury ma maksymalnie 400 px. W obu przypadkach zachowujemy proporcje i nie powiększamy mniejszych zdjęć.

## Trwała kolejka zadań AI

- SQLite przechowuje zadania rozpoznawania okładek i stron tytułowych, transkrypcji oraz generowania opracowań. Po restarcie usługi kolejka automatycznie wznawia obsługę oczekujących zadań.
- Domyślny limit to 3 równoległe zapytania do OpenRouter łącznie dla wszystkich sesji i rodzajów zadań. Limit jest konfigurowalny. Czas oczekiwania na odpowiedź wynosi maksymalnie 120 sekund na próbę.
- Przy błędzie tymczasowym, gdy wiadomo, że ponowienie nie grozi podwójną opłatą, kolejka ponawia zadanie najwyżej dwa razy. Pierwsze ponowienie następuje 10 sekund po pierwszym błędzie, drugie 30 sekund po kolejnym błędzie.
- Jeśli po przerwaniu wywołania, przekroczeniu czasu oczekiwania lub restarcie nie można ustalić wyniku płatnego zapytania, zadanie wymaga ręcznej weryfikacji. Aplikacja nie wysyła go ponownie automatycznie i ostrzega o ryzyku ponownej opłaty.
- Użytkownik może ręcznie ponowić lub anulować zadanie. Anulowanie zatrzymuje dalsze próby i nie usuwa już naliczonych kosztów.

## Środowisko wdrożeniowe

- Na Ubuntu Server jedna usługa systemd uruchamia aplikację Node.js bez Dockera. Fastify udostępnia API i zbudowane pliki frontendu. Kolejka zadań działa w tej samej usłudze.
- Istniejący nginx obsługuje HTTPS, dostęp na hasło i przekazywanie żądań do aplikacji nasłuchującej lokalnie. Dane i konfiguracja pozostają poza katalogiem kodu aplikacji.
- Docelowy adres aplikacji to `https://rajko.cloud/my-study/`. Prefiks ścieżki jest konfigurowalny. Nginx przekierowuje adres bez końcowego ukośnika na wariant z ukośnikiem i zabezpiecza cały podkatalog aplikacji.
- Vite, React Router, adresy API i SSE oraz zasoby statyczne korzystają z tego samego publicznego prefiksu. Bezpośrednie otwarcie lub odświeżenie widoku rozdziału ma działać pod jego pełnym adresem.
- Adres startowy i zakres PWA oraz zakres service workera ograniczamy do podkatalogu aplikacji. Klucze ustawień w przeglądarce i nazwy pamięci podręcznych mają własny prefiks, aby uniknąć kolizji z innymi aplikacjami domeny.

## Instalacja na telefonie

- Aplikacja działa w przeglądarce i umożliwia instalację jako PWA na obsługiwanych urządzeniach. Ma własną nazwę i ikonę na ekranie głównym. Po uruchomieniu z ikony otwiera się w trybie samodzielnym bez paska adresu, jeśli platforma to obsługuje.
- Instalacja jest opcjonalna. Zarówno w przeglądarce, jak i po instalacji aplikacja wymaga połączenia z serwerem.

## Kopie zapasowe

- Administrator serwera odpowiada za wykonywanie, przechowywanie i odtwarzanie kopii zapasowych. Od 28.12.2026 projekt obejmuje skrypt kopii i harmonogram systemd. Domyślna retencja wynosi siedem udanych kopii. Odtwarzanie wymaga weryfikacji spójności i nowego katalogu docelowego.
- Dokumentacja wdrożeniowa wskaże lokalizację bazy SQLite, okładek, zachowanych oryginałów i plików niedokończonych sesji. Opisze sposób wykonania spójnej kopii bazy w trybie WAL wraz z odpowiadającymi jej plikami.

## Środowiska i etapy testów

- Priorytetowe środowiska to Android z Chrome na telefonie oraz Linux z Firefoxem na komputerze. Komputer testowy nie ma kamery.
- Przed wdrożeniem bety na komputerze sprawdzamy import zdjęć z `sample_pages`, przetwarzanie i weryfikację sesji oraz dostępność importu przy braku kamery. Symulacja obrazu z kamery może dodatkowo posłużyć do sprawdzenia interfejsu.
- Po wdrożeniu bety przez HTTPS sprawdzamy aparat na fizycznym telefonie z Androidem w Chrome i w zainstalowanej PWA. Weryfikujemy uprawnienia, wybór tylnej kamery, ostrość i czytelność druku, orientację zdjęć, serię ujęć bez zapisu w galerii oraz dostępne funkcje latarki, przybliżenia i blokady wygaszania ekranu.
- Użytkownik potwierdził działanie fotografowania na żywo na telefonie. Wynik symulacji zapisujemy oddzielnie.

## Kryteria odbioru

Poniższe scenariusze są planem weryfikacji. Wyniki należy udokumentować po wykonaniu testów.

### Główny przepływ do NotebookLM

- [ ] Główny test odbiorczy obejmuje zdjęcia stron 181–185, rozstrzygnięcie duplikatu strony 184, zatwierdzenie sesji i skopiowanie rozdziału. Wkleić materiał jako jedno źródło w NotebookLM. Sprawdzić kolejność, kompletność tekstu, numerację, pojedyncze wystąpienie strony 184 oraz brak domieszanych opracowań.
- [ ] Po dodaniu stron 184–185 do rozdziału ze stronami 181–183 porównać wynik „Kopiuj do NotebookLM” po sesji i w nagłówku rozdziału. Obie akcje powinny skopiować identyczną treść ze stron 181–185. Sprawdzić licznik, odnośnik do NotebookLM i ręczne kopiowanie po odmowie dostępu do schowka.
- [ ] Zatwierdzić strony 181 i 185. Sprawdzić oznaczenie pominiętych stron 182–184 w widoku i eksporcie. Po zatwierdzeniu drugiej sesji ze stronami 182–184 oznaczenie powinno zniknąć w obu miejscach.

### Materiał testowy i składanie treści

Zdjęcia z `sample_pages` są reprezentatywne dla książki A4. Do testów należy dodać również jednokolumnową stronę A5 oraz dwa różne fragmenty tej samej strony.

- [ ] Na zdjęciach z `sample_pages` porównać czytelność oryginałów i kopii dla AI. Na stronie 184 sprawdzić szczególnie drobny druk, nagłówki i zawartość komórek tabeli 6.1 oraz podpis fotografii. Zweryfikować wymiary obu kopii i brak metadanych GPS.
- [ ] Zachować kolejność czytania dwóch kolumn i poprawnie odczytać obrócone strony 182 i 185.
- [ ] Oddzielić rycinę 6.10 i jej podpis na stronie 181 od toku wywodu.
- [ ] Zachować zależności między wierszami i kolumnami ryciny 6.11 na stronie 183 oraz tabeli 6.1 na stronie 184.
- [ ] Odczytać tekst strony 184 wraz z podpisem zdjęcia osób. Drugie ujęcie powinno wywołać ostrzeżenie bez przerywania sesji. Po zastąpieniu poprzedniego ujęcia lub odrzuceniu nowego tekst strony występuje w eksporcie tylko raz.
- [ ] Dwa różne, niepokrywające się fragmenty tej samej strony nie wywołują ostrzeżenia wyłącznie z powodu zgodności numeru.
- [ ] Zachować ramkę ze strony 185 jako osobny blok.
- [ ] Porównać ujęcia z akapitami 1–3 i 3–5 tej samej strony. W pierwszym ujęciu ręcznie poprawić literówkę w akapicie 3. Sprawdzić, czy podgląd pokazuje różnicę i pozwala zachować poprawkę. Po zatwierdzeniu scalania i całej sesji widok i eksport powinny zawierać akapity 1–5, każdy dokładnie raz.

### Kolejka i opracowania

- [ ] Zasymulować restart usługi z zadaniem oczekującym i wysłanym zapytaniem o nieznanym wyniku. Sprawdzić, czy pierwsze zadanie rusza automatycznie, a drugie czeka na decyzję użytkownika bez kolejnego wywołania API.
- [ ] Podczas generowania spróbować edytować ten sam rozdział z drugiego urządzenia. Sprawdzić blokadę zapisu, zachowanie sesji roboczej, możliwość edycji innego rozdziału i zwolnienie blokady po zakończeniu zadania.
- [ ] Wymusić podział tłumaczenia na trzy części i błąd przed wysłaniem drugiej. Po wznowieniu sprawdzić, czy pierwsza część nie została wysłana ponownie, a gotowy przekład zawiera wszystkie części w kolejności, bez luk i powtórzeń na granicach.
- [ ] Przetłumaczyć ten sam rozdział na dwa języki. Sprawdzić, czy oba opracowania można niezależnie otworzyć i wyeksportować, czy zachowują strukturę i numery stron oraz czy eksport źródła pozostał bez zmian.

### Biblioteka i czytnik

- [ ] Sprawdzić, czy zapytania „pamiec”, „PAMIĘĆ” i „pamięć” zwracają te same wyniki, a „zrodlo” odnajduje i podświetla „Źródło”. Zarchiwizowana książka powinna pojawić się domyślnie i zniknąć po ograniczeniu wyników do aktywnej biblioteki.
- [ ] Wyszukać frazę obecną w rozdziale i opracowaniu. Sprawdzić podświetlenie i przejście do właściwego fragmentu w obu wynikach. Po przeniesieniu opracowania do kosza powinien pozostać wynik z rozdziału. Po przywróceniu opracowania oba wyniki powinny być dostępne.
- [ ] Zarchiwizować książkę i sprawdzić, czy po 31 dniach nadal jest dostępna. Przywrócić ją do biblioteki, usunąć do kosza i odzyskać przed upływem 30 dni wraz z rozdziałami, opracowaniami i zachowanymi zdjęciami. Osobno sprawdzić trwałe usunięcie po 30 dniach oraz po ręcznym opróżnieniu kosza.
- [ ] Otworzyć ten sam rozdział w dwóch profilach przeglądarki. Ustawić różne motywy i miejsca lektury. Po ponownym otwarciu każdy profil powinien przywrócić własne ustawienia i pozycję.

### Wdrożenie i urządzenia

- [ ] Na wdrożeniu beta sprawdzić wejście z końcowym ukośnikiem i bez niego, odświeżenie widoku rozdziału, przesyłanie zdjęć, aktualizacje SSE i uruchomienie z ikony PWA. Zweryfikować, że reguły nginx i service worker My Study nie przejmują ścieżek innych aplikacji, w tym `/gry/`.
- [ ] Bez połączenia wykonać kilka zdjęć systemowym aparatem telefonu. Po odzyskaniu łączności otworzyć zainstalowaną PWA, bez uprawnień do kamery zaimportować zdjęcia naraz i zatwierdzić sesję bez zachowywania oryginałów. Sprawdzić, czy zdjęcia nadal są w galerii telefonu.
- [ ] Przesłać zdjęcia z telefonu i po potwierdzeniu zapisu zamknąć przeglądarkę przed końcem transkrypcji. Na komputerze otworzyć tę samą sesję, sprawdzić wyniki, porównać je ze zdjęciami i zatwierdzić zmiany.
