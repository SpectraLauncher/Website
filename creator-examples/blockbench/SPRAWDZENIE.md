# Sprawdzenie paczki — 2026-12-03

- 36 projektów .bbmodel i dwa dodatkowe warianty rąk Classic.
- Kanały mają nazwy color_0–color_3, rozłączne UV oraz nazwy i kolory
  w channels.json. 32 projekty mają neutralne tekstury; cztery Bluby zachowują
  oryginalną kolorową teksturę z paczki i biały domyślny tint.
  Testy sprawdzają każdy używany piksel, czerwony i niebieski tint, zachowanie
  kolorowej skórki MakotoPD oraz brak wspólnego UV z bazą.
- Zachowano poprawione rogi (8 brył) i enchantowaną rękę bez bransoletki
  (12 run). Oryginalne kości animacji i klatki pozostają bez zmian.
- 36 modeli, warianty Classic i 2 emitery przechodzą rzeczywisty rdzeń Java
  Spectra Cosmetics z Gson 2.2.4: 100 klatek każdego modelu i 120 ticków emitera,
  łącznie 1722232 skończonych, poprawnych wierzchołków.
- W lokalnej bazie strony opublikowano 36 pozycji obok sześciu dotychczasowych.
  Rzeczywiste endpointy potwierdziły wszystkie pliki, metadane kanałów, domyślną
  postać MakotoPD i poprawne rendery PNG. Ponowny import nie utworzył
  duplikatów. Zmiana paczki przy kolejnym imporcie dodaje wersję projektu.
- W przeglądarce potwierdzono niebieskie rogi, różowe runy i przeniesienie
  koloru do garderoby. Bransoletka zastępuje enchant w Arms. Miniatury to PNG,
  a przymierzalnia zachowuje jeden działający podgląd 3D.
- Katalog Arms sprawdzono przy szerokościach 1440 i 390 px.
- Demon, Fairy i Blossom mają nasady na Y=17–18. Demon ma drugi, zgięty
  zawias z opóźnieniem ruchu, a Fairy dwanaście kolejno opadających drobin.
  Testy sprawdzają mocowanie, odbicie UV, animację i maksymalną wysokość.
- W przeglądarce sprawdzono trzy nowe rendery i brak opcji outline. W studiu
  twórcy wybór płaskiej geometrii wyłącza i blokuje Allow outline; po wyborze
  bryły przełącznik działa. Testy serwera sprawdzają zapis flagi i odrzucanie
  niedozwolonych ustawień garderoby.
- Każdy motyl zawiera dokładnie cztery kwadraty, tylko ze ścianą South.
  Trzy wzory tekstury są różne. Anielskie skrzydła mają dwa niezależne kanały
  i wariant ukrywający obrys. Aureola jest usunięta. Testy i przeglądarka
  potwierdzają wyłączenie obrysu oraz zmianę wysokości i reset do ustawień bazowych.
- Smoczy model zachowuje geometrię, hierarchię i ruch z referencji `smok`,
  z przestrzennymi kośćmi oraz dopasowanymi błonami. Poprzedni autorski model
  z odłączonymi prostokątnymi błonami został zastąpiony.
- Zestawy Christmas (8) i Arcana (3) zawierają nowe modele. Dwie aury modelowe
  mają osobne miejsce Auras; test HTTP garderoby potwierdza siedem jednoczesnych
  miejsc i odrzucenie dwóch aur w jednym stroju.
- Wszystkie dziesięć nowych modeli bryłowych ma malowany światłocień. Test
  sprawdza liczbę odcieni, kontrast i zachowanie świateł po barwieniu. Runic sigil
  pozostaje w całości świecącym efektem płaskim.
- W podglądzie sprawdzono smoka, sześć krążących świec, nos Rudolfa i otwartą
  księgę przed tułowiem, z kartkami do postaci i ku górze. Księgę i katalog
  Christmas sprawdzono również przy szerokości 390 px. Stopki renderu nie
  zasłaniają przyciski Auto rotate / Replay. W świeżym podglądzie księgi brak
  błędów konsoli. Miniatury towarzyszy mają opuszczone ręce, aby nie zasłaniały modelu.
- Pierwszy odczyt HTTP porównał geometrię i teksturę dziesięciu nowości z plikami
  źródłowymi oraz potwierdził 10 renderów PNG. Kolejny sprawdził wszystkie sześć
  eksportowanych plików Christmas wings, render PNG, tag Limited time i obecność
  w zestawie Christmas. Powtórny import zwrócił 30 pozycji unchanged; katalog
  zawiera 36 unikalnych dekoracji.
- Christmas wings zachowują 110 elementów i pięciosekundowy ruch z dostarczonej
  referencji: trzy zawiasy na stronę i 12 bombek. Testy obejmują hierarchię,
  nasady na Y=18, kanały koloru i wariant ukrywający kokardę z dzwonkami.
  Render PNG z rzeczywistego endpointu został obejrzany. Automatyczna kontrola
  przeglądarki była niedostępna z powodu przerwanych połączeń z kartą.
- Cztery Bluby pochodzą z modelu CEM i niebieskiej tekstury `cat_jellie.png`
  z Dungeons II Blub.zip. Test porównuje każdy z 2048 źródłowych pikseli
  z każdym z czterech eksportów i potwierdza zachowanie kolorów po białym tincie.
  Twarz jest namalowana na korpusie, bez przenikających płaszczyzn oczu.
  Testy sprawdzają wymiary, hierarchię uszu, odbicie UV, źródłowy ruch uszu,
  naprzemienny chód, ciągłość pętli oraz brak wykonywania kodu z paczki.
- Walking Blub pozostaje poza hierarchią gracza, dogania go, obraca się,
  włącza animację chodu i dopasowuje stopy do podłoża. Usunięcie dekoracji
  usuwa jej rig. Test integracji sceny obejmuje także duży wariant na głowie.
- Fire cloak overlay ma dokładnie jedną widoczną klatkę i jest przypięty
  do zawiasu peleryny. Wybór postaci przekazuje jej oficjalną pelerynę do
  podglądu; brak peleryny zastępuje neutralny materiał demonstracyjny.
- Rzeczywiste endpointy zwróciły 42 unikalne dekoracje. Wszystkie pięć plików
  każdego Bluba i overlayu porównano ze źródłem; pięć renderów zwraca PNG.
  Ponowny import czterech Blubów zwrócił unchanged bez dodawania wersji.
- Festive cape lights zawiera 29 brył: siedem żarówek z oprawkami i przewód
  na przezroczystej powierzchni. Zachowano gęstość tekstury 4×. Testy sprawdzają
  małe krycie przewodu, emissive wyłącznie w trzech kanałach szkła, rozłączne
  UV, ruch siedmiu lampek oraz przypięcie i sprzątanie obu overlayów peleryny.
  HTTP potwierdził cztery kanały koloru, Limited time / Seasonal, dziewiątą
  pozycję w Christmas, pięć zgodnych plików i PNG. Ponowny import to unchanged.
- 1463 testy repozytorium przechodzą; 142 pominięte warunkowo i 1 TODO.
  Sześć istniejących testów instalatora linuksowego wyłączono na Windows
  (--exclude test/install-script.test.ts).

Nie wdrażano zmian na produkcję ani nie zmieniano zapisanej garderoby.
Nowe pozycje są obecnie dostępne na stronie lokalnej; nie dodano ich do
dystrybucji launchera i nie testowano we wszystkich klientach Minecrafta.
