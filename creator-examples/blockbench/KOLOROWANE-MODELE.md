# Jak robić modele z kolorami do wyboru

Ta instrukcja opisuje, jak przygotować kosmetyk, którego kolory gracz zmienia na
stronie, tak jak w sklepie Laby: kolor jest nakładany przy rysowaniu, a nie
zapisany w teksturze. Podstawy (format, osie, mocowanie, eksport) są w
`START-TUTAJ.md`; tutaj jest tylko to, co dochodzi.

> **Gdzie to działa.** Strona (podgląd 3D, miniatury katalogu, konfigurator
> i garderoba), launcher (podgląd) i mod Spectra Cosmetics od wersji 0.6.1
> barwią kości `color_N`. Kolor wybrany w garderobie trafia do gry razem ze
> strojem. Nowe paczki wgrane na stronę nie są jeszcze rozsyłane do gry; w grze
> działają kosmetyki dołączone do moda i te z `config/spectra-cosmetics/<id>/`.

## Jak to działa w środku

Kolor jest „wypiekany” w teksturę: każdy piksel tekstury, którego używa ściana z
kości `color_N`, jest mnożony przez kolor kanału, zanim tekstura trafi do karty
graficznej. Dzięki temu działa tak samo na stronie, w launcherze i w każdej
wersji Minecrafta. Wynika z tego jedna zasada: **każdy kanał musi mieć własny
obszar tekstury.** Jeśli ten sam piksel pobiera warstwa koloru i inna część
modelu, strona odrzuci paczkę przy publikacji.

## 1. Zasada

Model ma dwa rodzaje elementów:

- **Warstwa bazowa** — wszystko, co ma stały kolor: obrys namalowany na stałe,
  oczy, metal, gałązka. Malujesz ją normalnie, w kolorze.
- **Warstwy koloru** — części, które gracz przebarwia. Malujesz je **na biało i
  w odcieniach szarości**. Przy rysowaniu każdy piksel jest mnożony przez kolor
  wybrany przez gracza:

| Piksel w teksturze | Gracz wybrał czerwony `#ff3040` | Efekt |
| --- | --- | --- |
| `#ffffff` biały | × czerwony | pełny czerwony |
| `#c0c0c0` jasnoszary | × czerwony | nieco ciemniejszy czerwony |
| `#808080` szary | × czerwony | ciemny czerwony (cień) |
| `#000000` czarny | × czerwony | czarny (nie barwi się) |

Szarość niesie więc tylko światło i cień, a barwę daje gracz. Nie używaj koloru w
warstwach koloru — żółty piksel pomnożony przez niebieski da prawie czarny.

## 2. Nazwy kości

Kolor wybiera kość, w której leży sześcian lub płaszczyzna:

| Nazwa kości | Co robi |
| --- | --- |
| `head`, `body`, `right_arm`, … | Mocowanie do części ciała (bez zmian, patrz `START-TUTAJ.md`). |
| `color_0`, `color_0_lewe_skrzydlo`, … | Wszystko w środku barwi **kolor 1** na stronie. |
| `color_1…` | **Kolor 2**. |
| `color_2…` | **Kolor 3** — np. obrys, jeśli ma być do wyboru. |
| każda inna nazwa | Warstwa bazowa, bez barwienia. |

Reguły:

- Liczy się **najbliższa** kość nadrzędna zaczynająca się od `color_<cyfra>`.
  Sześcian w `color_1_piora` wewnątrz `color_0_skrzydlo` ma kolor 2.
- Kości `color_…` umieszczaj **wewnątrz** kości, którą animujesz, nie obok niej.
  Przykład: `left_wing` (animowana) → `color_0_left_wing` (bez animacji). Wtedy
  warstwa koloru porusza się razem ze skrzydłem.
- Nie animuj samych kości `color_…`, chyba że ta część ma ruszać się osobno.
- Maksymalnie 4 kanały (`color_0` … `color_3`).

## 3. Dwa sposoby budowy

### A. Osobne części

Każdy element należy do jednego kanału: np. obręcz korony w bazie, kryształy w
`color_0`. Najprostsze i bez pułapek — używaj zawsze, gdy się da.

### B. Warstwy na sobie (jak skrzydła 2D)

Ta sama płaszczyzna jest powtórzona w kilku kościach w tym samym miejscu: baza
(np. obrys i gałązka) oraz warstwa koloru (np. płatki). Każda kopia pobiera
**inny fragment tekstury**; tam, gdzie warstwa nie ma rysunku, jest przezroczysta.

- Przesuń każdą kolejną kopię o **0,01** w stronę oglądającego (dla skrzydeł na
  plecach: w stronę +Z), żeby powierzchnie nie migotały.
- Kolejność od spodu: baza → `color_0` → `color_1` → `color_2`.
- Przezroczystość jest zero-jedynkowa: piksel albo jest, albo go nie ma
  (próg ok. 10% krycia). Półprzezroczystych pikseli nie używaj.

## 4. Płaskie elementy (skrzydła 2D, iskierki)

- Płaszczyzna to sześcian o grubości **0** (np. rozmiar `16 × 14 × 0`).
- Zostaw teksturę tylko na **jednej** ścianie — **południowej (south)**, czyli od
  strony pleców. Ścianę północną ustaw w Blockbenchu na brak tekstury. Dwie ściany
  w tym samym miejscu migoczą i pokazują swoje lustrzane odbicie.
- Jedna ściana jest widoczna z obu stron; od przodu obraz jest odbity w poziomie.
- Prawe i lewe skrzydło malujesz jako lustrzane odbicia w dwóch miejscach
  tekstury, żeby od tyłu wyglądały symetrycznie.
- Zanim pomalujesz wszystko, wyeksportuj szkic i sprawdź w podglądzie Spectry,
  czy obraz nie jest odwrócony (góra/dół, lewo/prawo).
- Przy publikowaniu płaskiego modelu **Allow outline** jest automatycznie
  wyłączone i zablokowane. Serwer wymusza tę zasadę również dla ręcznie
  przygotowanej paczki. Automatyczny obrys jest przeznaczony do brył.
- Znane ograniczenie: w Minecraft 1.21.11 i 26.x mod rysuje z ukrywaniem tylnych
  ścian, więc płaszczyzna może zniknąć od strony bez tekstury.

### Iskierki i inne „cząsteczki” w modelu

Laby robi opadające drobiny jako małe płaszczyzny 2 × 2 w samym modelu — nie jako
osobny emiter. Każda drobina to osobna kość z animacją:

1. **scale** `0 → 1` na początku (pojawienie się),
2. **position** w dół i lekko na zewnątrz,
3. **rotation** wokół Z,
4. **scale** `1 → 0` przed końcem pętli.

Przesuń w czasie start każdej drobiny, żeby nie spadały razem. Umieść je w
`color_1…`, jeśli gracz ma wybierać ich kolor.

## 5. Tekstura

- Rozmiar 32 × 32, 64 × 64 albo 128 × 128 (potęga dwójki; mod przyjmuje najwyżej 256 × 256).
- 1 piksel tekstury na 1 jednostkę modelu — wtedy wszystko ma ten sam „piksel”.
- Rozplanuj regiony: osobno baza, osobno każdy kanał koloru, osobno drobiny.
- Biel `#ffffff` dla najjaśniejszych miejsc kanału; cienie 15–35% ciemniej.
- `emissive.png` działa jak dotąd: widoczne piksele świecą. Świecące piksele w
  warstwie koloru też są barwione.
- Obrys: albo namaluj go w bazie (stały kolor), albo w osobnym kanale
  `color_2` (do wyboru). Automatyczny obrys ze strony nadaje się do brył, nie do
  płaskich skrzydeł.

## 6. Kolory domyślne i nazwy kanałów

Obok eksportu zapisz `channels.json` z domyślnym kolorem i nazwą każdego kanału,
w kolejności `color_0`, `color_1`, …:

```json
[
  { "label": "Petals", "default": "#f7a8c4" },
  { "label": "Sparkles", "default": "#fff6a8" }
]
```

Nazwy są po angielsku, bo pojawią się w interfejsie strony. Wgraj `channels.json`
razem z resztą plików w studiu twórcy. Strona sprawdza, czy każdy kanał
`color_N` z modelu ma tu swój wpis (najwyżej 4), a w konfiguratorze pokazuje
jeden wybór koloru na kanał.

## 7. Animacje

- Jak w `START-TUTAJ.md`: zapętlona animacja `idle` (albo `….idle`).
- Animuj kości nadrzędne (skrzydło, lampion), a warstwy koloru niech dziedziczą
  ruch.
- Płynny ruch: kilka klatek kluczowych z interpolacją **Catmull-Rom**
  (Blockbench: prawy klik na klatkę → Interpolation). Wystarczą 3–5 klatek na
  wahnięcie.
- Skrzydła 2D: wolne wahanie 15–35° w osi Y co 4 s. Trzepot wróżki: szybkie
  wahania (np. 8 na 4 s).

## 8. Lista kontrolna przed eksportem

- [ ] Kości mocowania mają właściwe nazwy (`body`, `head`, …).
- [ ] Każdy barwiony element leży w kości `color_<n>…`.
- [ ] Warstwy koloru są białe/szare, bez barwy.
- [ ] Płaszczyzny mają teksturę tylko na ścianie południowej.
- [ ] Nałożone warstwy są przesunięte o 0,01.
- [ ] Każdy kanał ma własny obszar tekstury, niewspółdzielony z inną częścią.
- [ ] Brak półprzezroczystych pikseli.
- [ ] Wzorzec postaci `ref_…` jest wyłączony z eksportu.
- [ ] Eksport: `geometry.json`, `animations.json`, `texture.png`, opcjonalnie
      `emissive.png`, oraz `channels.json` w projekcie.
- [ ] Podgląd w Spectrze z kilkoma kolorami: biały, ciemny i mocno nasycony.

## 9. Przykłady skrzydeł 2D

`REFERENCE-WINGS.png` pokazuje aktualne trzy projekty. Ich zawiasy są dziećmi
`body`, na wysokości Y=17–18, a nie przy głowie. Górna końcówka skrzydła może
sięgać wyżej niż zawias. Nie podnoś całego skrzydła do pivotu `body` na Y=24.

- **Blossom:** osobne gałązki w bazie oraz trzy warstwy: `color_0` płatki,
  `color_1` środki kwiatów i `color_2` liście. Przezroczyste przerwy między
  kwiatami pozostają puste. Kolor gałązek jest stały.
- **Fairy:** górna i dolna para spiczastych skrzydeł. `color_0` barwi górę,
  `color_1` dół, a `color_2` dwanaście opadających iskierek. Kości
  `fairy_dust_left_1` itd. animują ruch i skalę; ich dzieci `color_2_…`
  zawierają białe płaszczyzny. Początki są przesunięte w czasie, żeby drobiny
  spadały kolejno. To elementy modelu podążające za graczem, nie ślad w świecie.
- **Demon:** `left_wing` → `left_forewing` i odpowiedniki po prawej. Zewnętrzna
  część jest zgięta w osobnym zawiasie i porusza się z opóźnieniem wobec nasady.
  `color_0` barwi szkielet, `color_1` błony, `color_2` pazury.

Każda strona używa osobnego, odbitego fragmentu atlasu. Ściana South odwraca
kierunek U względem osi X modelu — porównaj nasadę i końcówkę po eksporcie.
Wszystkie trzy projekty mają **outline wyłączony**; namalowany kontur i jego
kanał koloru są częścią tekstury, niezależną od automatycznego obrysu.

## Przygotowane projekty — 2026-12-02

32 projekty mają neutralne kanały. Cztery Bluby zachowują oryginalną kolorową
teksturę z paczki i biały domyślny tint. Zachowano poprawione rogi
oraz enchantowaną rękę bez bransoletki. Barwione części są dziećmi istniejących
kości animacji; ich nazwy i klatki pozostają bez zmian. `channels.json` nazywa
każdy kanał i nadaje mu domyślną barwę. Wzorzec MakotoPD pozostaje kolorowy.

| Model | Kanały |
| --- | --- |
| Miner helmet | Helmet, Lamp |
| Devil horns | Horns, Tips |
| Back katana | Sheath, Wrap & accents, Fittings |
| Skyfeather wings | Feathers, Tips |
| Crystal bracelet | Band, Crystal |
| Enchanted arm | Runes |
| Modelowe Enchant pull i Arcane convergence | Runes |
| Clockwork wings | Frame, Blades, Light |
| Square halo | Halo |
| Lantern familiar | Paper, Light, Frame |
| Demon wings | Frame, Membranes, Claws |
| Fairy wings | Upper wings, Lower wings, Fairy dust |
| Blossom wings | Petals, Flower centers, Leaves |
| Blue / Ember / Monarch butterfly wings | Upper wings, Lower wings |
| Ender dragon wings | Bones, Membranes, Claws |
| Angel wings | Feathers, Wing outline |
| Arcane grimoire | Cover, Fittings, Runes |
| Runic sigil | Outer runes, Inner sigil |
| Celestial dragon | Scales, Belly & horns, Spirit light |
| Santa hat | Fabric, Fur |
| Snowman companion | Snow, Scarf, Carrot |
| Shoulder reindeer | Coat, Antlers & muzzle, Scarf, Nose |
| Candlelight aura | Wax, Holders, Flames |
| Present backpack | Wrapping, Ribbon, Small present |
| Candy cane staff | Candy stripes, Sugar, Bow |
| Gingerbread friend | Cookie, Icing, Buttons |
| Christmas wings | Needles, Baubles & bow, Snow, Branches & fittings |
| Cztery wersje Bluba | Tint (domyślnie biały, oryginalna kolorowa tekstura) |
| Fire cloak overlay | Flames, Hot core |
| Festive cape lights | Wire, Red lights, Green lights, Warm lights |

Blub jest wyjątkiem zachowującym dokładną paletę dostarczonego texture packa.
Jego kanał Tint mnoży źródłowe kolory; domyślne `#ffffff` zostawia je bez zmian.
Oczy są częścią tekstury korpusu. Szczegóły są w `BLUB-I-OGNISTA-PELERYNA.md`.

Nowe modele bryłowe mają malowany światłocień: drobne łuski, fałdy tkaniny,
kępki futra, przełamania śniegu i zacieki wosku. Zagłębienia są ciemnoszare,
a rozświetlone krawędzie jasne. To część tekstury, więc detal pozostaje po
wybraniu innego koloru i nie wymaga osobnego oświetlenia w Blockbenchu.
Emissive obejmuje jedynie runy, ogon smoka, nos Rudolfa i płomienie.

### Obrys jako tekstura: `angel_wings`

To inna technika niż automatyczne rozszerzanie odwróconych brył. Model jest
płaski, więc **Allow outline pozostaje wyłączone**. Jego własny obrys jest
narysowany w atlasie i eksportowany jako osobne płaszczyzny:

1. `color_0_left_wing` i pozostałe części kanału 0 zawierają białe pióra.
2. `color_1_left_wing` i odpowiedniki zawierają tylko zewnętrzny kontur.
   W atlasie jest biały; domyślną czerwień nadaje kanał **Wing outline**.
3. Wariant **Without outline** z `export/variants.json` ukrywa cztery kości
   `color_1_…`. Przy publikacji wgraj ten plik razem z modelem i teksturami.
4. Aureola została usunięta z projektu. Pozostają tylko dwa kanały koloru.

Nie duplikuj całych piór w warstwie obrysu. Zostaw tam tylko pas pikseli wokół
sylwetki i przezroczysty środek. Każdy kanał ma osobny region UV; płaszczyzny
są odsunięte od siebie o 0,02, żeby uniknąć migotania. Zmiana barwy obrysu
na stronie nie przebarwia piór. W Blockbenchu możesz ukryć kości `color_1_…`
ikoną oka; wybór wariantu na stronie nie usuwa ich z edytowalnego projektu.

Trzy motyle mają tylko cztery płaszczyzny, bez dodatkowych warstw konturu.
Ich ciemne żyłki i brzeg są częścią neutralnej tekstury danej pary skrzydeł.

Prawdziwe emitery z folderów `particle` nadal używają białej tekstury i barwy
z `particle.json`; nie mają kości `color_N` ani `channels.json`.

Dla dewelopera: `tools/prepare-cosmetic-channels.mjs` przygotowuje neutralne
wycinki i przebudowuje `.bbmodel` z aktualnego eksportu. Generator uruchamia go
automatycznie. Ręczne poprawki zapisane w `creator-examples/source-overrides`
mają pierwszeństwo przed generatorami bazowych kształtów. Przygotowane modele
można zaimportować do lokalnej bazy przez `tools/import-creator-examples.mjs`;
ustaw `SPECTRA_CREATOR_DATABASE_URL` i podaj nazwę lokalnego administratora jako
argument. Import ponowny zachowuje projekt i dodaje wersję tylko przy zmianie
paczki. Narzędzie odmawia połączenia z bazą na innym hoście niż localhost.
