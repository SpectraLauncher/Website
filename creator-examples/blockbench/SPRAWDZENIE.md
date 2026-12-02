# Sprawdzenie paczki — 2026-12-02

- 19 projektów .bbmodel i dwa dodatkowe warianty rąk Classic.
- Wszystkie kanały mają nazwy color_0–color_3, neutralne widoczne piksele
  tekstury i emissive, rozłączne UV oraz nazwy i kolory w channels.json.
  Testy sprawdzają każdy używany piksel, czerwony i niebieski tint, zachowanie
  kolorowej skórki MakotoPD oraz brak wspólnego UV z bazą.
- Zachowano poprawione rogi (8 brył) i enchantowaną rękę bez bransoletki
  (12 run). Oryginalne kości animacji i klatki pozostają bez zmian.
- 19 modeli, warianty Classic i 2 emitery przechodzą rzeczywisty rdzeń Java
  Spectra Cosmetics z Gson 2.2.4: 100 klatek każdego modelu i 120 ticków emitera,
  łącznie 453832 skończonych, poprawnych wierzchołków.
- W lokalnej bazie strony opublikowano 19 pozycji obok sześciu dotychczasowych.
  Rzeczywiste endpointy potwierdziły wszystkie pliki, metadane kanałów, domyślną
  postać MakotoPD i 19 poprawnych renderów PNG. Ponowny import nie utworzył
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
- 1419 testów repozytorium przechodzi; 142 pominięte warunkowo i 1 TODO.
  Sześć istniejących testów instalatora linuksowego wyłączono na Windows
  (--exclude test/install-script.test.ts).

Nie wdrażano zmian na produkcję ani nie zmieniano zapisanej garderoby.
Nowe pozycje są obecnie dostępne na stronie lokalnej; nie dodano ich do
 dystrybucji launchera i nie testowano we wszystkich klientach Minecrafta.
