# Etap 3 — implementacja i odbiór My Study

**Aktualizacja 28.12.2026 — opracowania AI są on hold.** Do czasu wznowienia przez właściciela pomijamy ich implementację i testy we wszystkich etapach. Priorytetem są kopie, zarządzanie stronami, biblioteka i czytnik.

## Polecenie do nowego czatu

> Przeczytaj specyfikacja.md, docs/03-implementacja.md i raport docs/02-wyniki.md z poprzedniego etapu, jeśli jest dostępny. Wykonaj etap 3 w obecnym projekcie. Zacznij od działającego przepływu od zdjęć do jednego źródła w NotebookLM. Realizuj kolejne części wraz z testami. Zachowaj narzędzia benchmarku. Dokumentuj wyniki, ograniczenia i instrukcję wdrożenia. Sprawdzenie aparatu na telefonie zaplanuj po wdrożeniu bety.

## Punkt wyjścia

[Specyfikacja 1.0](../specyfikacja.md) zawiera wymagania i scenariusze odbioru. [Plan benchmarku](02-benchmark.md) określa oczekiwane dane z etapu 2. Przed rozpoczęciem sprawdź stan katalogu i istniejące konfiguracje npm. Użyj wyników pomiarów do ustawienia modeli, parametrów zdjęć i formatu transkrypcji. Jeżeli raportu brakuje, oznacz to w dokumentacji i rozpocznij od testowego adaptera AI. Nie przedstawiaj domyślnych parametrów jako zweryfikowanych. Budżet 5 USD dotyczył benchmarku.

## Plan realizacji

Każdy krok ma wynik możliwy do sprawdzenia. Podział określa kolejność prac i nie zmniejsza zakresu wydania.

### 3.1 Podstawy i pierwsze źródło

- Przygotuj trzy pakiety npm workspaces, migracje SQLite, Fastify, React i wspólne schematy Zod. Wprowadź konfigurowalny prefiks publiczny od pierwszego uruchomienia.
- Zbuduj bibliotekę, tworzenie książki i rozdziału, wersję roboczą sesji, dodawanie tekstu oraz zatwierdzanie. Zaimplementuj wspólny mechanizm składania tekstu do czytania, kopiowania i eksportu.
- **Odbiór.** Po restarcie użytkownik widzi zapisany rozdział. „Kopiuj do NotebookLM” daje jeden tekst z metadanymi. Niezatwierdzona sesja nie zmienia tego wyniku. Odmowa dostępu do schowka umożliwia ręczne kopiowanie.

### 3.2 Zdjęcia, kolejka i transkrypcja

- Dodaj import wielu plików, Sharp, tymczasowe przechowywanie zdjęć, cztery ustawienia modeli i integrację OpenRouter. Wykorzystaj trwałą kolejkę, SSE oraz reguły ponowień i kosztów ze specyfikacji.
- Wprowadź rozpoznawanie okładki i rozdziałów, porównanie zdjęcia z tekstem, poprawki, kolejność, wykrywanie duplikatów i scalanie fragmentów. Po zatwierdzeniu zachowuj zdjęcia zgodnie z wyborem użytkownika.
- **Odbiór.** Przejdź cały proces na sześciu plikach z katalogu próbek. Po odrzuceniu duplikatu wynik obejmuje strony 181–185 w kolejności z jedną stroną 184. Sprawdź utratę połączenia, restart przy zadaniu o nieznanym wyniku i ponowne otwarcie sesji w innej przeglądarce.

### 3.3 Beta na telefon

- Dodaj aparat, obsługę uprawnień, PWA i płynne przejście między aparatem, galerią i wpisywaniem tekstu. Udostępnij kopiowanie całego rozdziału po zatwierdzeniu oraz eksport TXT i Markdown.
- Przygotuj plik usługi systemd, przykładowy fragment nginx dla `/my-study/`, przykładową konfigurację bez sekretów i instrukcję wdrożenia. Uwzględnij HTTPS, hasło w nginx dla całej aplikacji, przesyłanie zdjęć, dostarczanie SSE bez opóźnień i odświeżanie tras React. Nie zmieniaj konfiguracji pozostałych aplikacji domeny.
- **Odbiór lokalny.** Sprawdź Linux + Firefox bez kamery, import z galerii, wariant odmowy uprawnień i symulację kamery. Testuj pod prefiksem produkcyjnym.
- **Odbiór po wdrożeniu.** Na Androidzie w Chrome i zainstalowanej PWA wykonaj scenariusze urządzeń ze specyfikacji. Przejdź od fotografowania do sprawdzenia wyniku na PC i ręcznego wklejenia do NotebookLM. Weryfikuj prawdziwy aparat i import osobno. Jeśli telefon lub serwer są niedostępne, pozostaw te testy otwarte i kontynuuj pozostałe prace.

### 3.4 Czytanie, biblioteka i opracowania

- Uzupełnij widoki książki i rozdziału, czytnik, lokalne preferencje, wyszukiwanie, archiwum, kosz i uproszczone koszty.
- **On hold.** Po wznowieniu zrealizuj sześć trybów opracowań i własną instrukcję, wybór języka, blokadę edycji, oznaczanie nieaktualności i obsługę długich rozdziałów.
- **Odbiór.** Przejdź scenariusze biblioteki i opracowań. Sprawdź, czy tłumaczenia i streszczenia pozostają poza eksportem źródła, a powrót do ręcznie przerwanego zadania nie miesza różnych wersji materiału.

### 3.5 Weryfikacja wydania

- Uruchom kompilację, kontrolę typów, lint i testy. Do testów powtarzalnych używaj lokalnych odpowiedzi testowych. Oddziel wyniki testów integracji z prawdziwym API.
- W README opisz uruchomienie lokalne, wdrożenie i aktualizację usługi, migracje, lokalizację plików oraz spójny backup SQLite w trybie WAL wraz ze zdjęciami. Dodaj krótką polską instrukcję przygotowania źródła w NotebookLM.
- W `docs/03-odbior.md` odnotuj dla każdego scenariusza ze specyfikacji środowisko, wynik i ewentualny powód pominięcia. Wskaż stwierdzone ograniczenia. Testy na danych zastępczych oznacz wprost.

## Przypadki wymagające szczególnej uwagi

- Oddziel robocze i zatwierdzone treści. Po awarii zapisu zdjęcia muszą pozostać dostępne do wznowienia. Wycofanie całej sesji nie może usunąć materiałów z wcześniejszych sesji.
- Kolejność odpowiedzi modeli może różnić się od kolejności fotografowania. Przy edycji z kilku urządzeń sprawdzaj wersję treści przy zatwierdzeniu, aby nie nadpisać nowszych zmian.
- Przechowuj sekrety i prywatne pliki poza publicznym katalogiem. Testuj dostęp do zdjęć i API przez nginx oraz zakres działania service workera. Sprawdź renderowanie tekstu wklejonego i odpowiedzi modeli bez wykonywania osadzonego kodu.
- Kopiowanie do NotebookLM kończy się w schowku. Otworzenie odnośnika i wklejenie źródła pozostają czynnościami użytkownika.
