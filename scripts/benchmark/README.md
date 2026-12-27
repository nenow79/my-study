# Benchmark transkrypcji

Użyj Node.js 24 i npm 11. Z katalogu głównego projektu wykonaj poniższe polecenia.

```bash
cd scripts/benchmark
npm ci
npm run typecheck
npm test
npm run bench -- prepare
npm run bench -- dry
npm run bench -- report
```

Obie komendy lokalne przygotowują lub odświeżają 24 kopie w `local/<bok>-<jakość>/` i budują klucze dla 180 możliwych konfiguracji przed wyborem finalistów. Nie łączą się z API. Potrzebują sześciu oryginałów w `sample_pages/Photos-1-001/` i pięciu prywatnych wzorców `references/181.md` do `185.md`. Zachowaj te katalogi lokalnie. Nie trafiają do Git. Testy używają także tymczasowego katalogu z fikcyjnymi wynikami.

## Pomiary płatne

Ustaw OPENROUTER_API_KEY w środowisku lub w lokalnym pliku .env w katalogu projektu albo skryptu. Zalecany jest osobny klucz z limitem 5 USD bez odnawiania. Z katalogu skryptu uruchom pierwszą rundę.

```bash
npm run bench -- round1
npm run bench -- report
```

Przejrzyj `local/report.md` i podlinkowane pliki JSON. Porównaj osobno obie fotografie strony 184. Sprawdź odmowy także ręcznie, ponieważ ich klasyfikacja tekstowa jest heurystyczna. Zweryfikuj opisy według kryteriów w [raporcie](../../docs/02-wyniki.md). Wybierz dwa modele i podaj ich identyfikatory. W pomiarach z 27 grudnia wybrano poniższą parę.

```bash
npm run bench -- round2 google/gemini-3.1-flash-lite google/gemini-3.5-flash-lite
npm run bench -- report
```

Druga runda korzysta z 30 zapisanych prób bazowych. Ponowne uruchomienie tej samej komendy pomija zapisane klucze, również odmowy i błędy. Zmiany promptu, schematu, ustawień, modelu lub bajtów kopii mogą oznaczać nowe opłaty. Nie usuwaj `local/results/` ani nie przenoś go między rundami. Zawiera wspólny rejestr kosztów. Przy zmianie konfiguracji nie łącz różnych eksperymentów pod tą samą nazwą wariantu w zestawieniu.

### Przerwanie i rozliczenia

Skrypt sprawdza katalog, ogranicza stawki routingu i przed wysłaniem zapisuje stan pending. Czas oczekiwania wynosi 120 s. Skrypt wykonuje najwyżej trzy równoległe próby i rezerwuje łącznie ich maksymalne koszty. Po zatrzymaniu kolejki czeka na trwające wywołania. Seria zatrzymuje się po błędzie transportu, błędzie API, braku kosztu lub niewystarczającym budżecie. Po awarii procesu sprawdź PID z `local/run.lock` i usuń blokadę tylko gdy proces już nie działa.

Przy koszcie null sprawdź historię OpenRouter według identyfikatora generacji, czasu i modelu. Po potwierdzeniu rozliczenia wpisz w polu cost w odpowiednim `local/results/<klucz>.json` liczbę USD, także 0 przy potwierdzonym braku opłaty. Jeśli stan to pending, oznacz go jako interrupted. Przy nieznanej opłacie pozostaw null. Raport można odtworzyć bez klucza. Nazwy plików wynikowych i szczegóły pozostają lokalne.

## Dodatkowe pomiary modelu awaryjnego

Po pierwszej rundzie dostępne są również dwa porównania dla google/gemini-3.8-flash. Każde obejmuje sześć ujęć. Pierwsze obniża reasoning.effort do low, drugie przy tym samym ustawieniu dodaje rozszerzenie promptu.

```bash
npm run bench -- fallback
npm run bench -- fallback review
npm run bench -- report
```

Limit 6144 tokenów obowiązuje również tutaj. Odpowiedź ucięta z powodu limitu ze znaną ceną liczy się jako błąd i pozwala przejść do następnego ujęcia. Nie ponawiamy jej automatycznie. Pełny prompt wariantu review zapisano w `prompt-final.txt`. Skrypt składa go z prompt.txt, extra.txt oraz zserializowanego schema.json. Po zmianie części składowych zaktualizuj także zapis pełnego promptu.

## Dodatkowa seria Qwen

Z katalogu scripts/benchmark wykonaj `npm run bench -- qwen`. To płatna seria siedmiu modeli po sześć ujęć, korzystająca z tej samej ewidencji wydatków i limitu 5 USD. Identyfikatory i pułapy cen znajdują się w qwenModels w runner.ts. Skrypt stosuje wariant review (2400 px, JPEG 90, json_object, 6144 tokeny, 120 s) i nie zmienia składu pierwotnych rund.

Dla tej serii działa do sześciu kolejek równolegle. Modele 2.5 VL 72B oraz 3 VL 8B współdzielą kolejkę ze względu na ograniczenia dostawcy. Po HTTP 429 kolejka odczekuje 30 s. Po przerwaniu połączenia lub HTTP 429 skrypt zachowuje pełną rezerwę na nieznaną opłatę, pomija tę próbę i może wykonać pozostałe w ramach budżetu. Nieznanych kosztów nie należy interpretować jako zera. Średnie w lokalnym raporcie obejmują tylko znane opłaty. Polecenie `npm run bench -- report` odtwarza raport bez wywoływania API.
