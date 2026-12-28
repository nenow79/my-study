# My Study

Aplikacja do przygotowania rozdziałów książek jako źródeł w NotebookLM. React i API Fastify działają pod wspólnym prefiksem `/my-study/`. Kolejka transkrypcji pracuje w procesie serwera.

## Uruchomienie lokalne

Wymagany jest Node.js 24 z npm. Testy kopii używają także Python 3.10+ z SQLite FTS5 i tokenizerem trigram. W katalogu głównym projektu wykonaj

```sh
npm ci
cp -n .env.example .env
npm run dev
```

Otwórz [bibliotekę](http://localhost:5173/my-study/). Vite przekazuje API do portu 3000. Na komputerze aparat działa na localhost. Dla telefonu użyj adresu HTTPS. Klucz `OPENROUTER_API_KEY` wpisz w pliku `.env` serwera przed uruchomieniem transkrypcji. Praca z tekstem wpisanym ręcznie działa również bez klucza. Rozpoznawanie przesyła do OpenRouter pomniejszoną kopię zdjęcia i może wiązać się z opłatą. W panelu „Modele” można zmienić cztery identyfikatory. Zapisane wartości mają pierwszeństwo przed domyślnymi z pliku środowiska.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

Po zatrzymaniu trybu deweloperskiego ostatnie dwa polecenia uruchamiają wersję produkcyjną na [porcie 3000](http://127.0.0.1:3000/my-study/). Migracje Drizzle wykonują się przy starcie. Można je też wykonać przez `npm run db:migrate` z konfiguracją właściwej bazy. Prefiks inny niż domyślny wymaga ustawienia `MY_STUDY_PUBLIC_PREFIX` w środowisku podczas budowania Vite oraz uruchamiania serwera i dopasowania ścieżek nginx.

## Od zdjęcia do NotebookLM

1. Dodaj książkę. Wpisz tytuł lub sfotografuj okładkę i sprawdź odczytane dane.
2. Wybierz „Skanuj”, książkę i rozdział albo rozpoznawanie rozdziałów. W otwartym rozdziale możesz zacząć od „Dodaj treść”.
3. Wybierz całe strony lub fragmenty. „Aparat” otwiera podgląd, „Galeria” importuje wiele plików, a „Wpisz tekst” przenosi do edytora. Zamknij aparat krzyżykiem, żeby wrócić do tej samej sesji. Zaznacz „Zachowaj oryginały”, jeśli chcesz zostawić na serwerze zdjęcia po zatwierdzeniu.
4. Poczekaj na potwierdzenie zapisu wszystkich zdjęć. W razie przerwania wysyłania pozostaw widok otwarty i po odzyskaniu połączenia ponów niepotwierdzone wysyłki. Po zapisie możesz zamknąć przeglądarkę i wznowić sesję z biblioteki na komputerze.
5. Porównaj zdjęcia z tekstem, sprawdź numerację i przypisania, rozstrzygnij duplikaty. „Zatwierdź zmiany” zapisuje materiał. Przed ponowieniem zadania o nieznanym wyniku sprawdź rozliczenie dostawcy.
6. Wybierz „Kopiuj do NotebookLM”. W NotebookLM otwórz notatnik, dodaj źródło z wklejonego tekstu i wklej całość. Jeśli przeglądarka odmówi zapisu do schowka, skopiuj zaznaczony tekst ręcznie. Przyciski TXT i Markdown pobierają pliki z zatwierdzonym rozdziałem.

Jeśli skanujesz jeden rozdział, możesz wybrać go raz przed rozpoczęciem sesji. W trybie „Rozpoznaj rozdziały ze zdjęć” aplikacja automatycznie wybiera jednoznacznie dopasowane rozdziały z tej książki. Gdy wszystkie wskazówki są zgodne, uzupełnia też zdjęcia bez rozpoznanego nagłówka. Sprawdź podsumowanie przed zatwierdzeniem. Możesz poprawić wybór przy zdjęciu lub użyć „Przypisz wszystkie bez rozdziału”.

## Biblioteka i czytnik

- „Edytuj książkę” zmienia dane i tagi oddzielane przecinkami. „Przenieś do archiwum” zachowuje książkę bez limitu czasu. Aby ją przywrócić, otwórz „Archiwum”, wybierz książkę i kliknij „Przywróć do biblioteki”.
- „Szukaj” obejmuje domyślnie aktywne i zarchiwizowane książki. Możesz ograniczyć zakres i wybrać tag. Wpisz fragment tytułu, nazwiska lub zatwierdzonego tekstu. Zapytanie „zrodlo” znajdzie „Źródło”. Pierwsze wyszukiwanie tekstowe po aktualizacji buduje indeks FTS5. Wyszukiwanie działa lokalnie na serwerze bez AI.
- W rozdziale rozwiń „Strony i poprawki”. Przeciągnięcie uchwytu lub kliknięcie strzałki zapisuje kolejność. Rozwiń ujęcie, aby poprawić tekst lub numer i zapisać zmiany. Samo nadanie numeru nie zmienia kolejności. **Usunięcie ujęcia i jego zdjęć jest trwałe, po potwierdzeniu omija kosz.**
- W czytniku wybierz motyw, wielkość tekstu, krój pisma, spis treści lub pełny ekran. Przeglądarka przechowuje wygląd i przybliżone miejsce lektury każdego rozdziału lokalnie. Wejście z wyniku wyszukiwania ma pierwszeństwo przed zapamiętaną pozycją.
- Opracowania AI mają status **on hold**.

## Porządkowanie biblioteki

- W sekcji „Niedokończone sesje” wybierz „Usuń sesję”. Po potwierdzeniu tekst roboczy i zdjęcia tymczasowe znikają bez możliwości przywrócenia. Wcześniej zapisane strony, ich zdjęcia i naliczone koszty pozostają.
- Na stronie książki lub rozdziału wybierz „Usuń książkę” albo „Usuń rozdział”. Najpierw zatwierdź lub usuń powiązane sesje robocze.
- W bibliotece otwórz „Kosz”. Przez 30 dni możesz przywrócić usunięte materiały. Jeśli książka i rozdział trafiły do kosza osobno, przywróć najpierw książkę, a potem rozdział.
- „Opróżnij kosz” po potwierdzeniu usuwa całą zawartość kosza wraz z plikami. Serwer sprawdza termin automatycznego usuwania przy starcie i co godzinę.

## Beta na Ubuntu Server

Wymagane są Python 3.10+ z SQLite FTS5 i tokenizerem trigram, Node.js 24 dostępny jako `/usr/bin/node`, npm, nginx z istniejącym serwerem HTTPS dla `rajko.cloud`, narzędzie `htpasswd` z pakietu `apache2-utils` oraz rsync. Wersję produkcyjną buduj na docelowej platformie z katalogu projektu. Poniższe polecenia zakładają pierwsze wdrożenie i osobne konto systemowe.

```sh
sudo useradd --system --user-group --home-dir /var/lib/my-study --shell /usr/sbin/nologin my-study
sudo install -d -m 0755 /opt/my-study/releases
sudo install -d -m 0700 /etc/my-study
sudo install -m 0600 .env.example /etc/my-study/server.env
sudoedit /etc/my-study/server.env
```

W pliku środowiska ustaw klucz oraz `MY_STUDY_DATA_DIR=/var/lib/my-study`. Pozostaw adres `127.0.0.1`, port 3000 i prefiks `/my-study/`. systemd tworzy prywatny katalog danych i przekazuje konfigurację procesowi. Jedna instancja obsługuje bazę i kolejkę.

### Przygotowanie wydania

Z katalogu projektu wykonaj w jednej powłoce

```sh
release_dir="/opt/my-study/releases/$(date -u +%Y%m%dT%H%M%SZ)"
sudo install -d -m 0755 "$release_dir"
npm ci
MY_STUDY_PUBLIC_PREFIX=/my-study/ npm run build
sudo rsync -aR package.json package-lock.json node_modules apps/server/package.json apps/server/dist apps/server/drizzle apps/web/dist packages/shared/package.json packages/shared/dist scripts/benchmark/prompt-final.txt deploy/backup.py "$release_dir/"
```

W razie zagnieżdżonych zależności npm dołącz je do odpowiednich pakietów wydania. Weryfikuj obecność pliku promptu oraz dowiązań workspace. Katalogu wydania nie udostępniaj jako katalogu statycznego nginx.

### Pierwszy start

```sh
sudo ln -s "$release_dir" /opt/my-study/current
sudo install -m 0644 deploy/my-study.service /etc/systemd/system/my-study.service
sudo systemctl daemon-reload
sudo systemctl enable --now my-study
sudo systemctl status my-study
curl --fail http://127.0.0.1:3000/my-study/api/health
```

### HTTPS i hasło

Utwórz dedykowany plik haseł. Opcja `-c` służy wyłącznie do pierwszego utworzenia pliku. Dodając użytkowników do istniejącego pliku, pomiń ją.

```sh
sudo htpasswd -cB /etc/nginx/my-study.htpasswd study
sudo chown root:www-data /etc/nginx/my-study.htpasswd
sudo chmod 0640 /etc/nginx/my-study.htpasswd
sudo install -m 0644 deploy/my-study.nginx.conf /etc/nginx/snippets/my-study.conf
```

Wewnątrz istniejącego bloku `server` dla HTTPS dodaj jedną dyrektywę

```nginx
include /etc/nginx/snippets/my-study.conf;
```

```sh
sudo nginx -t
sudo systemctl reload nginx
```

Przeładuj nginx po pomyślnej walidacji. Fragment obejmuje adres bez końcowego ukośnika i podkatalog aplikacji, w tym zdjęcia, API, manifest i service workera. Autoryzacja odbywa się w nginx. Proxy zachowuje prefiks, dopuszcza 32 MiB na plik i wyłącza buforowanie SSE. Fastify zwraca stronę React dla tras interfejsu.

Sprawdź odpowiedź 401 bez hasła oraz strumień po uwierzytelnieniu. Polecenie curl zapyta o hasło. Zakończ strumień przez Ctrl+C po otrzymaniu `data: ready`.

```sh
curl -i https://rajko.cloud/my-study/api/health
curl -N -u study https://rajko.cloud/my-study/api/events
```

Na telefonie otwórz [My Study](https://rajko.cloud/my-study/) w Chrome. Z menu wybierz instalację aplikacji lub dodanie do ekranu głównego. Oba tryby wymagają połączenia. Zakres instalacji i service workera to `/my-study/`. Sprawdź również odświeżenie głębokiego adresu rozdziału i działanie sąsiedniej ścieżki `/gry/`.

### Dane i spójna kopia zapasowa

Lokalnie katalogiem danych jest domyślnie `data/`. Na serwerze `/var/lib/my-study/my-study.sqlite` zawiera książki, sesje, ustawienia modeli i kolejkę. SQLite używa WAL. Pod `photos/<UUID>/` znajdują się pliki `original`, `ai` i `thumb` niedokończonych sesji lub zachowanych zdjęć. Zatwierdzona okładka zachowuje miniaturę. Powiązania plików przechowuje baza.

Przed kopią poczekaj na zakończenie wysyłek i płatnych zadań. Zatrzymaj jedyną usługę zapisującą dane. Archiwizuj cały katalog wraz z ewentualnymi plikami WAL i zdjęciami w tym samym oknie postoju.

```sh
sudo install -d -m 0700 /var/backups/my-study
backup_file="/var/backups/my-study/$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
sudo systemctl stop my-study
sudo tar -C /var/lib -czf "$backup_file" my-study
sudo tar -tzf "$backup_file" >/dev/null
sudo systemctl start my-study
```

Chroń kopię tak samo jak bazę. Konfigurację z kluczem i plik haseł przechowuj osobno. Przy odtwarzaniu zatrzymaj usługę, odłóż bieżący katalog danych pod inną nazwą, rozpakuj archiwum do `/var/lib`, sprawdź właściciela `my-study:my-study` i uruchom wersję zgodną z bazą.

### Automatyczne kopie i odtwarzanie

Skrypt `deploy/install.sh` instaluje i włącza timer. Przy ręcznej aktualizacji po przełączeniu na wydanie zawierające `deploy/backup.py` zainstaluj jednostki z katalogu repozytorium. Polecenia zakładają standardowy katalog danych. Poniżej także ręczne uruchomienie pierwszej kopii i kontrola harmonogramu.

```sh
sudo install -d -o my-study -g my-study -m 0700 /var/backups/my-study-auto
sudo install -m 0644 deploy/my-study-backup.service deploy/my-study-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now my-study-backup.timer
sudo systemctl start my-study-backup.service
sudo systemctl list-timers my-study-backup.timer
sudo journalctl -u my-study-backup.service -n 20
```

Codziennie o 03:15 czasu serwera systemd wykonuje kopię SQLite online z uwzględnieniem WAL. Po przestoju nadrabia pominięte uruchomienie. Nazwy katalogów mają czas UTC. Skrypt kopiuje zdjęcia wskazane w migawce, weryfikuje integralność bazy, klucze obce i sumy SHA-256. Dopiero potem publikuje kopię i zachowuje siedem ostatnich udanych kopii. Usunięcie zdjęcia w trakcie kopiowania może przerwać próbę. Usługa ponawia ją po pięciu minutach, maksymalnie trzy uruchomienia na godzinę.

Nie modyfikuj plików w kopiach. Identyczne zdjęcia w kolejnych kopiach współdzielą dane przez dowiązania twarde. Katalog na tym samym serwerze nie chroni przed utratą dysku. Przechowuj też niezależną kopię poza serwerem, plik środowiska i hasła osobno. Archiwa ręczne mają odrębny katalog i nie podlegają rotacji.

Próbne odtworzenie ostatniej kopii do nowego katalogu bez przerywania pracy usługi

```sh
copy=$(sudo find /var/backups/my-study-auto -mindepth 1 -maxdepth 1 -type d -name 'study-*' | sort | tail -1)
test -n "$copy" && sudo /usr/bin/python3 /opt/my-study/current/deploy/backup.py restore "$copy" /var/lib/my-study-restored
```

Skrypt odrzuci istniejący cel lub uszkodzoną kopię. Do właściwego przywrócenia po udanej próbie zatrzymaj timer, poczekaj na zakończenie trwającej kopii, zatrzymaj aplikację, zachowaj dotychczasowe dane i przełącz katalogi. Użyj zgodnej wersji aplikacji. Sprawdź kolejkę przed przywróceniem dostępu do OpenRouter, ponieważ zadania oczekujące w chwili kopii mogą ruszyć ponownie.

```sh
sudo systemctl stop my-study-backup.timer
sudo systemctl status my-study-backup.service
# Kontynuuj po zakończeniu kopii.
sudo systemctl stop my-study
sudo chown -R my-study:my-study /var/lib/my-study-restored
sudo mv -T /var/lib/my-study "/var/lib/my-study-before-$(date +%s)" &&
  sudo mv -T /var/lib/my-study-restored /var/lib/my-study &&
  sudo systemctl start my-study my-study-backup.timer
```

### Aktualizacja

Przygotuj nowe wydanie jak wyżej. Wykonaj kopię, zachowując przerwę w pracy usługi do przełączenia wydania. W tej samej powłoce wykonaj

```sh
sudo ln -sfnT "$release_dir" /opt/my-study/current
sudo systemctl start my-study
sudo journalctl -u my-study -n 50
curl --fail http://127.0.0.1:3000/my-study/api/health
```

Start wykona oczekujące migracje. Po zmianie pliku usługi zainstaluj go ponownie i wykonaj `systemctl daemon-reload` przed startem. W razie wycofania migracji przywróć razem poprzednie wydanie i jego kopię danych. Wyniki i otwarte scenariusze zawiera [raport odbioru](docs/03-odbior.md).
