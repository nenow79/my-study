# Etap 2 — benchmark transkrypcji My Study

**27 grudnia 2026. Wydano 0,51284330 USD z 5 USD.** Zrealizowano 102 płatne próby. Uzyskano 100 odpowiedzi zgodnych z kontraktem JSON i dwa ucięcia na limicie tokenów. Wszystkie opłaty są znane. Nie odnotowano jawnych odmów API. Poprawny JSON nie gwarantuje kompletności tekstu.

## Decyzja dla etapu 3

| Zastosowanie | Identyfikator OpenRouter | Wariant | CER | WER | Średni czas | USD za 100 ujęć |
|---|---|---|---:|---:|---:|---:|
| Standard | `google/gemini-3.1-flash-lite` | review | 1,94% | 3,39% | 4,56 s | 0,2538 |
| Awaryjnie na żądanie | `google/gemini-3.8-flash` | low-review | 0,35% | 0,52% | 11,45 s | 0,6571 |

Obie propozycje spełniają cele cenowe i zwróciły po sześć odpowiedzi z poprawnymi numerami stron. **Żadna nie spełnia wszystkich wymagań jakościowych bez weryfikacji.** Przy tabelach, ramkach i zdjęciach osób warto porównać tekst z oryginałem przed zatwierdzeniem. Wyniki na 100 ujęć dotyczą jednej próby na ujęcie, bez ponowień i opracowań.

- Dla obu modeli zastosować [pełny prompt](../scripts/benchmark/prompt-final.txt) i [schemat danych](../scripts/benchmark/schema.json). Plik promptu zawiera już schemat. Ustawić `response_format.type=json_object`, limit 6144 tokenów i timeout 120 s. Pozostawić domyślną temperaturę. Tylko dla modelu awaryjnego ustawić `reasoning.effort=low`.
- Użyć Sharp 0.35.6 z [ustawieniami bazowymi](../scripts/benchmark/photos.ts) i dłuższym bokiem 2400 px, JPEG 90. Mniejszy obraz nie dał spójnej poprawy kosztu i jakości.
- Zablokować automatyczne ładowanie obrazów z odpowiedzi Markdown. Modele tworzyły fikcyjne odnośniki, również zewnętrzne. Nie przenosić ich do eksportu. Oddzielić etykiety autora od opisów AI i sprawdzać, czy pod fotografią pozostał tylko podpis. Tytuł sekcji ze stopki trafiał do chapterTitle na stronach 181 i 183. Przypisanie rozdziału wymaga potwierdzenia.

## Przebieg i koszty

| Seria | Próby | USD |
|---|---:|---:|
| Runda 1, baza 2400 px Q90 | 30 | 0,22575605 |
| Runda 2, pięć zmian × dwóch finalistów × sześć zdjęć | 60 | 0,20894850 |
| Dodatkowa diagnostyka modelu awaryjnego, low | 6 | 0,03871350 |
| Dodatkowa diagnostyka, low-review | 6 | 0,03942525 |

Pierwsze trzy modele przestawiły lub pominęły tekst na stronie 181, więc do tej samej rundy dołączono dwa modele Gemini. Przed płatnymi próbami przyjęto scenariusz 4000 tokenów wejścia i 2200 wyjścia. Po rozszerzeniu oszacowano 0,23895 USD za bazę oraz do 0,75825 USD za drugą rundę przy najdroższej parze w tym scenariuszu. Dodatkowe serie oszacowano po 0,07425 USD. Skrypt przed każdą próbą rezerwował koszt pełnego kontekstu i limitu wyjścia, z uwzględnieniem równoległych prób.

### Runda 1

Do drugiej rundy wybrano modele z sześcioma ukończonymi próbami, najlepszym CER i WER w tej grupie i cenami poniżej 0,50 USD za 100 ujęć. Nano na stronie 185 zwrócił głównie powtarzane oznaczenia nieczytelności. Jest to praktyczna porażka odczytu, uwzględniona w błędach tekstu. Mini nie zachował podpisów na 184 i słabo odczytał obrócone strony.

Gemini 3.8 Flash w bazie przekroczył budżet awaryjny o 0,0563 USD na 100 ujęć. Na stronach 182 i 185 skończył generowanie z powodem length. Za oba błędy naliczono łącznie 0,048297 USD. CER i WER bazy dotyczą wyłącznie czterech ukończonych odpowiedzi.

### Runda 2 i diagnostyka

Zmiany względem bazy to kolejno 1600 px, 2000 px, jakość JPEG 80, [rozszerzenie promptu](../scripts/benchmark/extra.txt) w review oraz wymuszenie json_schema w schema. Każda zmienia jeden parametr. Baza pochodzi z pierwszej rundy. Największą poprawę dla 3.1 dały wskazówki o kolejności bloków. Wymuszenie schematu nie zapobiegło powtórzeniom na drugim ujęciu 184. Nadmiarowe wstawienia mogą podnieść CER i WER powyżej 100%.

Ze względu na wysoką wierność czterech odpowiedzi 3.8 sprawdzono dodatkowo obniżenie poziomu rozumowania do low. Obie obrócone strony zmieściły się wtedy w limicie. Na 181 kolejność nadal była błędna. Dołączenie tego samego rozszerzenia promptu co u finalistów dało low-review i poprawną kolejność na 181.

## Porównanie wariantów

Każdy wiersz obejmuje sześć ujęć. OK oznacza poprawny kontrakt odpowiedzi. CER i WER to średnie procentowe po udanych odpowiedziach, z równą wagą każdego zdjęcia. Czas i cena obejmują wszystkie próby. N oznacza liczbę poprawnych numerów stron, H identyczne nagłówki, B zgodną kolejność typów bloków, A identyczne długości akapitów w słowach, T całkowicie zgodne macierze lub tabele na 183 i obu ujęciach 184 (maksymalnie 3). Zgodność H obejmuje też obustronny brak nagłówków.

| Model | Wariant | OK | CER % | WER % | N | H | B | A | T | s | USD/ujęcie | USD/100 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| gpt-5.4-nano | base | 6 | 47,51 | 58,28 | 4 | 1 | 0 | 0 | 0 | 8,09 | 0,0021174 | 0,2117 |
| gpt-5.4-mini | base | 6 | 33,00 | 38,02 | 6 | 0 | 1 | 1 | 1 | 7,15 | 0,0084548 | 0,8455 |
| gemini-3.1-flash-lite | base | 6 | 24,39 | 25,76 | 6 | 3 | 1 | 1 | 2 | 5,00 | 0,0024880 | 0,2488 |
| gemini-3.5-flash-lite | base | 6 | 31,19 | 33,95 | 6 | 3 | 1 | 0 | 1 | 5,33 | 0,0040024 | 0,4002 |
| gemini-3.8-flash | base | 4 | 0,09 | 0,24 | 4 | 4 | 3 | 2 | 2 | 37,99 | 0,0205635 | 2,0563 |
| gemini-3.1-flash-lite | 1600 | 6 | 14,18 | 14,50 | 6 | 4 | 3 | 2 | 1 | 4,69 | 0,0024870 | 0,2487 |
| gemini-3.5-flash-lite | 1600 | 6 | 62,87 | 61,51 | 6 | 2 | 1 | 0 | 1 | 5,58 | 0,0053595 | 0,5359 |
| gemini-3.1-flash-lite | 2000 | 6 | 18,17 | 19,86 | 6 | 3 | 1 | 1 | 1 | 4,85 | 0,0024895 | 0,2490 |
| gemini-3.5-flash-lite | 2000 | 6 | 27,86 | 31,29 | 6 | 4 | 1 | 0 | 1 | 6,33 | 0,0040088 | 0,4009 |
| gemini-3.1-flash-lite | q80 | 6 | 24,13 | 25,72 | 6 | 4 | 2 | 1 | 1 | 4,88 | 0,0024385 | 0,2439 |
| gemini-3.5-flash-lite | q80 | 6 | 18,55 | 20,63 | 6 | 2 | 0 | 0 | 1 | 4,54 | 0,0039395 | 0,3939 |
| gemini-3.1-flash-lite | review | 6 | 1,94 | 3,39 | 6 | 4 | 3 | 0 | 1 | 4,56 | 0,0025380 | 0,2538 |
| gemini-3.5-flash-lite | review | 6 | 13,08 | 13,81 | 6 | 2 | 2 | 1 | 0 | 4,51 | 0,0039367 | 0,3937 |
| gemini-3.1-flash-lite | schema | 6 | 92,22 | 100,18 | 6 | 5 | 3 | 0 | 1 | 5,69 | 0,0036358 | 0,3636 |
| gemini-3.5-flash-lite | schema | 6 | 9,08 | 10,68 | 6 | 4 | 3 | 1 | 0 | 5,19 | 0,0039915 | 0,3992 |
| gemini-3.8-flash | low | 6 | 11,33 | 11,25 | 6 | 5 | 4 | 3 | 3 | 11,65 | 0,0064522 | 0,6452 |
| gemini-3.8-flash | low-review | 6 | 0,35 | 0,52 | 6 | 6 | 5 | 5 | 2 | 11,45 | 0,0065709 | 0,6571 |

### CER w procentach dla każdego zdjęcia

184a to plik kończący się na 100112, a 184b na 100452. Kreska oznacza uciętą odpowiedź. [Lokalny raport](../scripts/benchmark/local/report.md) podaje też WER, koszt, czas, stan i odsyłacz do odpowiedzi, promptu, opisu AI, różnic i komórek dla każdej próby. Dane prywatne pozostają poza Git.

| Model | Wariant | 181 | 182 | 183 | 184a | 185 | 184b |
|---|---|---:|---:|---:|---:|---:|---:|
| gpt-5.4-nano | base | 44,99 | 81,56 | 20,91 | 9,27 | 84,55 | 43,76 |
| gpt-5.4-mini | base | 62,56 | 60,23 | 0,21 | 3,79 | 67,72 | 3,52 |
| gemini-3.1-flash-lite | base | 77,09 | 7,11 | 1,63 | 0,32 | 2,72 | 57,46 |
| gemini-3.5-flash-lite | base | 43,59 | 2,81 | 1,19 | 57,99 | 24,03 | 57,51 |
| gemini-3.8-flash | base | 0,25 | — | 0,13 | 0,00 | — | 0,00 |
| gemini-3.1-flash-lite | 1600 | 75,48 | 4,57 | 0,47 | 0,69 | 3,84 | 0,05 |
| gemini-3.5-flash-lite | 1600 | 33,48 | 4,14 | 0,65 | 54,68 | 226,50 | 57,80 |
| gemini-3.1-flash-lite | 2000 | 43,45 | 3,62 | 0,47 | 0,26 | 3,73 | 57,51 |
| gemini-3.5-flash-lite | 2000 | 43,38 | 2,26 | 0,26 | 58,62 | 4,81 | 57,83 |
| gemini-3.1-flash-lite | q80 | 75,64 | 5,00 | 0,47 | 0,40 | 5,69 | 57,59 |
| gemini-3.5-flash-lite | q80 | 43,29 | 2,21 | 0,34 | 57,99 | 6,31 | 1,17 |
| gemini-3.1-flash-lite | review | 0,65 | 3,48 | 0,83 | 0,72 | 2,91 | 3,07 |
| gemini-3.5-flash-lite | review | 66,05 | 4,83 | 0,91 | 0,56 | 5,98 | 0,16 |
| gemini-3.1-flash-lite | schema | 75,86 | 7,64 | 0,26 | 0,50 | 71,21 | 397,83 |
| gemini-3.5-flash-lite | schema | 42,60 | 3,81 | 1,14 | 0,42 | 6,12 | 0,40 |
| gemini-3.8-flash | low | 65,71 | 0,09 | 0,03 | 0,00 | 2,15 | 0,00 |
| gemini-3.8-flash | low-review | 0,00 | 0,03 | 0,03 | 0,00 | 2,04 | 0,03 |

## Kontrola wzrokowa i pominięcia

- **181.** W review model 3.1 zachował kolejność kolumn, ale zmienił kolejność etykiet, zgubił pojedyncze słowa i nie wyjaśnił precyzyjnie działania dźwigni. W low-review 3.8 odtworzył cały tekst. Jego opis niepewnie umiejscawia krążek i przypisuje szczurowi uniesienie łap. W innych wariantach pojawiały się też nieuzasadnione twierdzenia o naciskaniu dźwigni.
- **182.** W review 3.1 skrócił przykład z automatem. W low-review 3.8 zachował tekst z drobnymi zmianami cudzysłowów. W bazie 3.5 dodał opis tabeli nieobecnej na stronie.
- **183.** Oba zalecane warianty odtworzyły zależności w macierzy 6.11. Opis 3.1 jest ogólny, 3.8 prawidłowo wskazuje osie i miejsce na przykłady. 3.1 skrócił warunek dotyczący czasu rozmowy w podpisie. W 2000 px opis 3.1 mylnie przypisał operacje do kolumn.
- **184.** Przy 3.1 review oba podpisy zachowano, ale dodano obrazy z wymyślonym tekstem alternatywnym. Pierwsze ujęcie ma błędy komórek, drugie dodatkowo gubi część akapitu o wygaszaniu napadów złości i dodaje linię o badaczach. W 3.5 review oba zdjęcia osób otrzymały tylko podpisy, jednak model przestawił tekst na 181. W 3.8 low-review oba podpisy pozostały bez dodatkowego opisu, pierwsza tabela jest dokładna, a w drugiej różni się znak cytowania. W bazie 3.8 błędnie określał kolorową fotografię jako czarno-białą.
- **185.** W 3.1 review ramka nie jest cytatem, a fragment o urządzeniu do wymiany żetonów jest zniekształcony. 3.8 low-review zachował ramkę, lecz pominął około 100 znaków między dwoma wystąpieniami słowa „nastolatek” w przykładzie o pomaganiu w domu. Zdanie po opuszczeniu nadal brzmi płynnie.

## Metoda i odtworzenie

Sharp 0.35.6 zastosował autoOrient, resize z fit inside i withoutEnlargement, następnie jpeg bez zachowania metadanych. Sprawdzono wymiary oraz brak EXIF, XMP, IPTC i ICC w 24 kopiach. Baza ma 1802 × 2400 px lub odwrotnie. Łączna wielkość sześciu plików wyniosła około 6,38 MB dla bazy, 4,69 MB dla 2000 px, 3,27 MB dla 1600 px i 4,27 MB dla Q80. Oryginały pozostały bez zmian.

Przed oceną przygotowano i sprawdzono wizualnie pięć lokalnych wzorców Markdown. Liczby dotyczą tekstu po normalizacji.

| Strona | Znaki | Słowa | Zakres kontroli |
|---|---:|---:|---|
| 181 | 4474 | 583 | Cztery etykiety, dźwignia, dozownik i dostarczenie pokarmu, podpis poza opisem |
| 182 | 5798 | 749 | Obrót, połączenie wyrazu między kolumnami i urwany koniec strony |
| 183 | 3864 | 493 | Macierz 6.11. Podanie bodźca apetytywnego i awersyjnego odpowiada polom 1 i 2, usunięcie polom 3 i 4 |
| 184 | 3775 | 492 | W każdym ujęciu 4 nagłówki i 16 komórek danych, wyłącznie podpis pod fotografią osób |
| 185 | 5151 | 662 | Obrót, dwa poziomy nagłówków i wydzielona ramka z cytowaniem |

Stopki i numer strony ocenia się osobno w polach JSON. Na stronach parzystych widać rozdział 6 i jego tytuł, na nieparzystych tytuł sekcji. Odczytano druk bez poprawiania nietypowych sformułowań. Kolejność etykiet na 181 i przecinki między nimi to konwencja liniowego zapisu rysunku. Zmiana kolejności lub separatorów zwiększy CER i WER mimo możliwej zgodności merytorycznej. Hierarchię nagłówków przyjęto na podstawie typografii.

CER i WER to odległość Levenshteina podzielona przez długość wzorca w znakach lub słowach. Parser GFM usuwa składnię, zachowuje interpunkcję, normalizuje Unicode NFC i odstępy. Wyklucza osobne wiersze „Opis AI: …”. Błędne oznaczenia wymagają kontroli ręcznej. Różnice słowne wskazują też zamiany i przesunięcia. Porównanie struktury obejmuje nagłówki, przebieg bloków, długości akapitów oraz komórki. Różnica długości akapitu może wynikać z błędu słownego.

Przeszły kontrola typów, testy zgodności tekstu, pojedynczej zmiany, pominięcia akapitu, pustej odpowiedzi, odmowy, utraty połączenia, budżetu i wznowienia. W osobnej symulacji obsłużono 18 + 60 sztucznych odpowiedzi i pominięto 18 zapisanych prób przy wznowieniu. Symulacja nie ocenia modeli.


Wzorce przygotowano przed pomiarami. Po rozbieżności na stronie 183 ponownie sprawdzono powiększony oryginał. W druku znajduje się „sewencję:” zamiast przyjętego wcześniej „sekwencję”. Skorygowano wzorzec dla wszystkich wariantów i przeliczono wyniki. Pierwotny zapis zachowano w local/183-before.md. Wygenerowane opisy i sztuczne odnośniki do zdjęć wyłączono z miar tekstu. Dla ryciny 6.10 odzyskano etykiety i podpis zapisane przez model wewnątrz znacznika obrazu. Te odstępstwa od formatu oceniono osobno.

### Ceny i limity

[Katalog OpenRouter](https://openrouter.ai/api/v1/models) sprawdzono 27 grudnia 2026 także przed uruchomieniem serii. Poniżej stawki w USD za milion tokenów i limity w tokenach. Każdy model przyjmuje obrazy. Dla Gemini stawka obrazu odpowiada wejściowej. Rozmiar JPEG nie określa samodzielnie kosztu. Faktyczne opłaty pochodzą z [usage.cost](https://openrouter.ai/docs/guides/guides/usage-accounting), a [ograniczenia routingu](https://openrouter.ai/docs/guides/routing/provider-selection) ustalają pułap cen.

| Model | Wejście / wyjście | Kontekst / wyjście |
|---|---:|---:|
| [openai/gpt-5.4-nano](https://openrouter.ai/openai/gpt-5.4-nano) | 0,20 / 1,25 | 400 000 / 128 000 |
| [openai/gpt-5.4-mini](https://openrouter.ai/openai/gpt-5.4-mini) | 0,75 / 4,50 | 400 000 / 128 000 |
| [google/gemini-3.1-flash-lite](https://openrouter.ai/google/gemini-3.1-flash-lite) | 0,25 / 1,50 | 1 048 576 / 65 536 |
| [google/gemini-3.5-flash-lite](https://openrouter.ai/google/gemini-3.5-flash-lite) | 0,30 / 2,50 | 1 048 576 / 65 536 |
| [google/gemini-3.8-flash](https://openrouter.ai/google/gemini-3.8-flash) | 0,825 / 4,125 | 1 048 576 / 65 536 |

[Instrukcja skryptu](../scripts/benchmark/README.md) opisuje instalację, polecenia, wznowienie i raport. Wszystkie zaplanowane kombinacje finalistów wykonano. Nie sprawdzono łączenia review z inną jakością, rozdzielczością lub wymuszonym schematem, pełnej drugiej rundy dla pozostałych trzech modeli, większego limitu wyjścia ani powtarzalności identycznych prób. Użyto od jednego do trzech równoległych zapytań. Czasy zależą od obciążenia i trasy. Dwa zdjęcia strony 184 to dwie próby jednego tekstu. Pięć stron jednej książki A4 nie pozwala uogólnić wyników. Test A5 pozostaje osobnym kryterium odbioru.

## Qwen — seria przerwana 27.12.2026

**Serię Qwen przerwano, ponieważ żaden model nie rokował na poziomie wybranej pary Gemini.** Nie jest ona podstawą rekomendacji ani wyboru modeli. Wśród Qwenów najlepiej wypadły 3.8 Flash i 4 35B. Oba uzyskały trzy odpowiedzi zgodne ze schematem na sześć prób. Żaden model nie dostarczył prawidłowej odpowiedzi na obróconej stronie 182.

Test obejmuje ten sam prompt review, 2400 px, JPEG 90, 6144 tokeny i 120 sekund. Poniżej CER w procentach. JSON oznacza błędną strukturę, limit oznacza ucięcie, czas oznacza przekroczenie czasu, 429 to ograniczenie dostawcy. Pending i kreska oznaczają próby w toku i oczekujące. Ujęcia 184 podano osobno.

| Model | 181 | 182 | 183 | 184a | 185 | 184b |
|---|---|---|---|---|---|---|
| qwen2.5-vl-72b-instruct | 4,22 | JSON | JSON | 429 | JSON | - |
| qwen3-vl-8b-instruct | limit | 429 | 5,43 | limit | pending | - |
| qwen3-vl-30b-a3b-instruct | czas | czas | czas | 58,70 | czas | pending |
| qwen3-vl-235b-a22b-instruct | 0,54 | czas | 7,35 | 0,08 | czas | 0,11 |
| qwen3.7-flash | limit | limit | limit | 0,21 | limit | limit |
| qwen3.8-flash | 0,49 | limit | limit | 0,16 | limit | 0,00 |
| qwen4-35b-a3b | 0,07 | limit | 0,13 | 429 | 1,96 | 429 |

Qwen 2.5 VL 72B na 181 błędnie opisał mechanizm nagradzania. Z pola properties.markdown odzyskano diagnostycznie tekst z CER 69,09% na 182 i 55,45% na 185. Na 183 CER wyniósł 0,41%, lecz zabrakło etykiet wierszy. Qwen3 VL 235B na 184a dodał fikcyjny link do fotografii. Qwen 3.8 Flash odtworzył tekst drugiego kadru 184 bez błędów znakowych.

W chwili przerwania potwierdzone koszty Qwen wynosiły co najmniej 0,08150 USD. Odczyt użycia klucza wyniósł 0,60885441 USD łącznie z poprzednią serią. Część opłat pozostaje nieznana (w tym próby przerwane i oczekujące) i nie należy ich traktować jako zerowych. Nie dokończono pozostałych prób ani zaplanowanych sześciu ujęć z ręcznym obrotem stron 182 i 185 dla 2.5 VL, 3.8 Flash i 4 35B. Zapisane wyniki i koszty można odtworzyć poleceniem npm run bench -- report w scripts/benchmark; szczegóły pozostają w local/results.
