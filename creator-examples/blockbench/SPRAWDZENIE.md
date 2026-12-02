# Sprawdzenie paczki — 2026-12-02

- 8 projektów `.bbmodel`: po 2 dla głowy, pleców, ręki i enchantu.
- 2 dodatkowe `.bbmodel` dla rąk Classic; główne projekty są Slim.
- Wszystkie eksporty geometrii i animacji oraz oba emitery przechodzą walidację
  Spectry. Geometria modelowych wersji enchantu jest sprawdzana jako geometria;
  do slotu Particles przeznaczone są odrębne JSON-y z folderów `particle`.
- Wszystkie osiem modeli i oba emitery odczytuje prawdziwy rdzeń Java moda
  Spectra Cosmetics, z Gson 2.2.4. Przeprowadzono 100 klatek ruchu każdego modelu
  i 120 ticków każdego emitera. Sprawdzono 270500 poprawnych, skończonych
  wierzchołków. Oba warianty Classic również przechodzą parser geometrii.
- W webowej wersji Blockbencha otwarto projekt enchantowanej ręki, odtworzono
  jego animację i wyeksportowano geometrię oraz animację przez menu edytora.
  Współrzędne, UV, kanały i klatki zachowują wartości; wzorzec postaci nie trafia
  do eksportu. Po tym sprawdzeniu zwiększono jedynie czytelność rozmiaru run
  i ich promienia w tym samym formacie projektu.
- Wygenerowano prawdziwe rendery na skórce MakotoPD i cztery animowane GIF-y.
  Nie są to makiety ani obrazy wymyślonych modeli.
- Testy repozytorium: 1386 przechodzi, 142 pominięte warunkowo i 1 TODO.
  Sześć istniejących testów instalatora linuksowego wyłączono w uruchomieniu
  na Windows (`--exclude test/install-script.test.ts`).

Nie uruchamiano tych ośmiu nowych projektów w klientach każdej wersji Minecrafta.
Nie publikowano ich w katalogu, nie zmieniano garderoby użytkownika i nie
włączano pobierania nowych kosmetyków przez innych graczy.
