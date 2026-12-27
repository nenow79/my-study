# Etap 2 — benchmark transkrypcji My Study

## Polecenie do nowego czatu

> Przeczytaj specyfikacja.md i docs/02-benchmark.md. Wykonaj etap 2 od przygotowania wzorców i skryptu po pomiary oraz raport dla etapu 3. Pracuj w obecnym katalogu projektu. Zachowaj budżet 5 USD na całość. Zakończ na raporcie, bez implementowania aplikacji.

## Zakres i dane

[Specyfikacja produktu](../specyfikacja.md) określa wymagania dla tekstu i eksportu. Wejście stanowią oryginalne pliki w `sample_pages/Photos-1-001/`. Zachowaj je bez zmian.

| Plik | Strona | Co sprawdzić |
|---|---|---|
| IMG_20261227_100044.jpg | 181 | Rycina 6.10, podpis i dwie kolumny |
| IMG_20261227_100056.jpg | 182 | Obrót i kolejność tekstu |
| IMG_20261227_100103.jpg | 183 | Zależności na rycinie 6.11 |
| IMG_20261227_100112.jpg | 184 | Tabela 6.1 i podpis fotografii osób |
| IMG_20261227_100119.jpg | 185 | Obrót i ramka edukacyjna |
| IMG_20261227_100452.jpg | 184 | Drugie ujęcie tej samej strony |

## Przygotowanie

1. Sprawdź dostępne narzędzia i przygotuj niezależny skrypt w TypeScript z Sharp. Użyj katalogu `scripts/benchmark/`. Udokumentuj instalację, generowanie próbek, próbę bez API, uruchomienie, wznowienie i tworzenie raportu.
2. Przygotuj wzorce przed oglądaniem wyników ocenianych modeli. Przy wątpliwościach oznacz fragment i odnotuj jego wpływ na ocenę.
3. Sprawdź aktualną dostępność, obsługę obrazów, limity i sposób naliczania cen kandydatów w OpenRouter. Zapisz datę i źródła. Nie zakładaj, że zmniejszenie JPEG automatycznie obniża koszt.
4. Przed płatnymi próbami oszacuj koszt obu rund. Klucz odczytuj z `OPENROUTER_API_KEY` w środowisku lub lokalnym pliku `.env`. Nie umieszczaj klucza w repozytorium, logach ani raportach. Bez klucza wykonaj część lokalną, przetestuj obliczenia i wznawianie na sztucznych odpowiedziach oraz oznacz brak pomiarów.
5. Wysyłaj wyłącznie przygotowane kopie zdjęć bez metadanych. Zachowaj lokalnie wyniki cząstkowe. Nie publikuj zdjęć ani transkrypcji. Gdy kolejna próba może przekroczyć pozostały budżet, zakończ serię i opisz jej zakres.

## Koszty i przebieg

Planowany budżet całego benchmarku wynosi 5 USD. Skrypt pokazuje bieżący koszt i zapisuje wyniki, aby po wznowieniu pominąć zakończone próby. Limit wydatków można ustawić w OpenRouter na kluczu przeznaczonym do testów.

Docelowy średni koszt standardowej transkrypcji wynosi do 0,50 USD za 100 stron przy jednym ujęciu na stronę. Budżet dotyczy samej transkrypcji, bez opracowań i ponownych prób. Służy do porównania modeli w benchmarku i nie blokuje wywołań w aplikacji.

Dla modelu awaryjnego przyjmujemy osobny budżet do 2 USD za 100 stron przy jednym ujęciu na stronę. Jest to również kryterium wyboru modelu w benchmarku. Użytkownik sam zleca ponowną transkrypcję wybranego ujęcia modelem awaryjnym. Automatyczne ponowienia po błędach tymczasowych korzystają z modelu wybranego dla danego zadania.

W repozytorium pozostanie niezależny skrypt TypeScript do powtarzania testów na zdjęciach z `sample_pages` przez OpenRouter.

1. Porównać kilka modeli na tych samych sześciu zdjęciach, z identycznym promptem, formatem odpowiedzi i ustawieniami obrazu (2400 px, JPEG 90).
2. Dla dwóch najlepszych kandydatów porównać rozdzielczości (1600, 2000 i 2400 px), jakość JPEG, prompty i formaty odpowiedzi. Zmieniać po jednym parametrze względem ustawień bazowych, aby ograniczyć koszty i ustalić wpływ poszczególnych zmian.

Oceniać wierność polskiego tekstu, kolejność kolumn, nagłówki, numerację, tabele Markdown, opisy diagramów oraz obsługę obróconych stron i zdjęć zawierających fotografie osób. Oba ujęcia strony 184 pozwalają sprawdzić, czy zmiana kadru wpływa na wynik.

Raport ma umożliwiać porównanie odpowiedzi dla każdego zdjęcia i wariantu. Zapisać model, parametry, prompt, format odpowiedzi, wynik lub błąd, czas i koszt w USD. Pokazać średni koszt jednego ujęcia i szacunek dla 100 podobnych ujęć. Oddzielnie wskazać błędy i odmowy transkrypcji.

### Wzorce i ocena jakości

- Przed pomiarami przygotować pięć transkrypcji referencyjnych w Markdown dla stron 181–185. Każdy wzorzec zweryfikować ręcznie ze zdjęciem, w tym kolejność czytania, polskie znaki, podpisy i zawartość tabel. Oba ujęcia strony 184 oceniać oddzielnie względem tego samego wzorca.
- Dla tekstu autora obliczać CER i WER jako liczbę wstawień, usunięć i zamian odpowiednio znaków lub słów podzieloną przez liczbę znaków lub słów we wzorcu. Przed porównaniem ujednolicić białe znaki i usunąć składnię Markdown, zachowując treść, polskie znaki, interpunkcję oraz kolejność czytania.
- W raporcie wskazać pominięte fragmenty tekstu. Osobno porównać strukturę Markdown z wzorcem, w tym kolejność i poziomy nagłówków, podział na akapity oraz układ i zawartość komórek tabel.
- Wygenerowane opisy ilustracji i diagramów wyłączyć z CER i WER. Ich zgodność z obrazem i kompletność ocenić ręcznie. Oryginalne podpisy autora pozostają częścią pomiaru.

## Odbiór i przekazanie wyników

- Sprawdź na kontrolowanych danych identyczny tekst, pojedynczy błąd, pominięty akapit, pustą odpowiedź, odmowę i utratę połączenia. Nie porównuj odmów jak poprawnych wyników o zerowej liczbie błędów.
- Klucz próby powinien uwzględniać zdjęcie, model, ustawienia obrazu, prompt i format odpowiedzi. Po wznowieniu pomijaj zakończone próby. Oddziel koszty znane od brakujących.
- Wybierz na podstawie kompletności, jakości tekstu i struktury, niezawodności oraz ceny. Przy porównywalnej jakości preferuj niższy koszt. Jeśli żaden model nie spełnia założeń, przedstaw odchylenia i dostępne kompromisy.
- Utwórz `docs/02-wyniki.md` z wynikami obu rund, faktycznym wydatkiem, ograniczeniami i rekomendacjami. Podaj dokładne identyfikatory modeli standardowego i awaryjnego, parametry Sharp, ścieżki do finalnego promptu i schematu odpowiedzi oraz instrukcję odtworzenia eksperymentu. Wskaż jawnie, które warianty pozostały nieprzetestowane.
- Dwa zdjęcia strony 184 to dwie próby jednego tekstu. Wyników z pięciu stron jednej książki nie uogólniaj na wszystkie formaty. Test A5 pozostaje osobnym kryterium odbioru aplikacji.
