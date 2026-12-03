# Przykłady dekoracji Spectra do Blockbencha

Trzydzieści sześć różnych projektów: czternaście na plecy, sześć na głowę,
po dwa na rękę i efekt enchantu, siedmiu towarzyszy, dwie aury modelowe,
chodzący zwierzak oraz dwa overlaye peleryny.
Modele są celowo niewielkie, z nazwanymi częściami, aby dało się na nich uczyć.
Wzorzec postaci to MakotoPD, domyślnie Slim. Zobacz `PREVIEW.png`.
Kolory do wyboru na stronie (białe warstwy barwione kolorem gracza) opisuje
`KOLOROWANE-MODELE.md`.

| Folder | Przykład | Czego się na nim nauczysz |
| --- | --- | --- |
| `miner_helmet` | Kask górnika z lampą | Mocowanie do głowy, osobny pivot lampy, emissive. |
| `devil_horns` | Rogi diabła | Symetria i hierarchia zakrzywionych segmentów. |
| `back_katana` | Katana w pochwie na plecach | Mocowanie do tułowia, ukośna pozycja, rękojeść i pochwa. |
| `skyfeather_wings` | Skrzydła z jasnymi piórami | Dwa zawiasy, osobne pióra i zapętlony ruch. |
| `crystal_bracelet` | Bransoletka z kryształem | Otwór na rękę, Slim/Classic, świecący kamień. |
| `enchanted_arm` | Enchantowana ręka | Dwanaście animowanych płaszczyzn z runami wokół ramienia. |
| `enchant_pull` | Białe runy przyciągane do gracza | Prosty efekt enchantu: ruch do środka, skala i zanik. |
| `arcane_convergence` | Większy niebieski enchant | Gęstsza, szybsza odmiana z większym promieniem. |
| `clockwork_wings` | Mechaniczne skrzydła z kołem zębatym | Zęby obracane wokół jednego pivotu, wachlarz ostrzy z fazą animacji, świecące szczeliny. |
| `square_halo` | Prosta kwadratowa aureola | Cztery belki w jednej kości, świecenie przez emissive i delikatne unoszenie. |
| `lantern_familiar` | Lampion-towarzysz przy prawym ramieniu | Wolna kość jak Wisp (bez części ciała), kołysanie i spóźniony ruch chwostu. |
| `demon_wings` | Demoniczne skrzydła nietoperza | Dwa zawiasy na stronę, zgięta zewnętrzna część i opóźniona animacja płaskich błon. |
| `fairy_wings` | Skrzydła wróżki | Płaskie płaszczyzny z narysowaną teksturą (górna i dolna para) oraz iskierki jako małe płaszczyzny: pojawiają się, opadają z obrotem i znikają. |
| `blossom_wings` | Kwitnące skrzydła | Otwarte gałązki z osobnymi warstwami płatków, środków i liści oraz delikatnym kołysaniem. |
| `blue_butterfly_wings` | Niebieski motyl | Dokładnie cztery kwadratowe płaszczyzny; kształt i żyłki są narysowane na teksturze. |
| `ember_butterfly_wings` | Ciemny motyl z żarzącą obwódką | Ta sama prosta geometria, ale ciemny środek i jasny ciepły brzeg. |
| `monarch_butterfly_wings` | Pomarańczowy motyl | Trzeci wzór z ciemnymi rozgałęzionymi żyłkami i niezależnym kolorem dolnej pary. |
| `ender_dragon_wings` | Skrzydła smoka z Endu | Przestrzenne kości i pazury, trzy zawiasy na stronę oraz cienkie błony między segmentami. |
| `angel_wings` | Duże anielskie skrzydła | Osobne płaskie warstwy piór i obrysu; wariant Without outline ukrywa kontur. Bez aureoli. |
| `arcane_grimoire` | Latająca księga przed graczem | Sześć przewracanych kartek; środek księgi zwrócony do postaci i ku górze. |
| `runic_sigil` | Krąg runiczny | Dwie płaskie, przeciwbieżne warstwy ze świecącymi znakami za graczem. |
| `celestial_dragon` | Smok-towarzysz | Dziewięć połączonych segmentów, płytki brzucha, łuski i ruch z przesunięciem fazy. |
| `santa_hat` | Czapka Mikołaja | Futrzany brzeg, dwa zawiasy zgiętej końcówki i pompon. |
| `snowman_companion` | Bałwan | Stopniowane bryły śniegu, szalik i wariant ukrywający cylinder. |
| `reindeer_companion` | Renifer na ramieniu | Poruszające się głowa i ogon, poroże oraz opcjonalny świecący nos. |
| `candle_aura` | Aura świec | Sześć niezależnie unoszących się świec, wspólny obrót i migotanie płomieni. |
| `gift_backpack` | Prezenty na plecach | Dwa pakunki, wstążki, szelki i animowana kokarda. |
| `candy_cane_staff` | Cukrowa laska | Ukośne mocowanie, paseczki cukierka i ruch kokardy. |
| `gingerbread_companion` | Piernikowy towarzysz | Osobno animowane ręce, lukier i guziki. |
| `christmas_wings` | Świąteczne skrzydła z gałązek i bombek | Trzy zawiasy na stronę, przestrzenne bombki, oddzielne barwy igliwia i śniegu oraz wariant z kokardą i dzwonkami. |
| `shoulder_blub` | Blub na ramieniu | Model i oryginalna niebieska tekstura z paczki Dungeons II Blub, ruch uszu. |
| `head_blub` | Duży Blub na głowie | Większy wariant modelu CEM, oczy namalowane na korpusie. |
| `tiny_head_blub` | Mały Blub na głowie | Osobna mała dekoracja z tym samym modelem i teksturą. |
| `walking_blub` | Chodzący Blub | Oddzielne animacje idle/walk oraz podążanie w przestrzeni sceny strony. |
| `fire_cloak_overlay` | Ognisty overlay peleryny | Osiem skokowo przełączanych klatek, mocowanie cape i przezroczyste maski płomieni. |
| `christmas_cape_lights` | Świąteczne lampki na pelerynie | Dwa przezroczyste przewody i siedem przestrzennych żarówek, emissive tylko na szkle. |

Szczegóły nowych modeli są w `BLUB-I-OGNISTA-PELERYNA.md`.

`CHRISTMAS.png` oraz `ARCANA.png` pokazują nowe kolekcje. Szczegóły ich budowy,
wariantów i malowania światłocienia są w `SWIETA-I-ARCANA.md`. **Auras** to
modele z kośćmi, które można nosić razem ze skrzydłami i efektem **Particles**.
Nie są to emitery Snowstorm; te nadal znajdziesz w folderach `particle`.

`NEW-WINGS.png` pokazuje pięć nowych modeli. Każdy folder zawiera również
`animation.gif`. W motylach kwadraty mają fizyczny rozmiar 16×16 i 12×12;
ich fragmenty atlasu mają 32×32 i 24×24 piksele, więc rysunek jest dokładniejszy
od samej geometrii. Nie dodawaj grubości, aby uzyskać sylwetkę — maluj alfę.

Smocze skrzydła po poprawce korzystają z geometrii i pięciosekundowej animacji
projektu przekazanego w folderze `smok`, z zachowaniem połączeń trzech segmentów.
Na stronie modele mają też regulację **Height**: −4 do +4 px, co 0,25 px.
Ta regulacja zapisuje się w garderobie strony; nie jest jeszcze wysyłana do moda.

## 1. Otwórz projekt

1. Rozpakuj cały ZIP, zachowując foldery.
2. W Blockbenchu wybierz **File / Plik → Open Model / Otwórz model**.
3. Otwórz plik `nazwa.bbmodel` z wybranego folderu. Nie wybieraj JSON-u animacji
   jako głównego modelu. `.bbmodel` zawiera już model, teksturę i animację.
4. W Outlinerze rozwiń główną kość, np. `head`, `body` albo `right_arm`.
5. Grupę `ref_MakotoPD_DO_NOT_EXPORT` zostaw jako wzorzec postaci. Jej eksport
   jest wyłączony. Ikona oka ukrywa wzorzec, jeśli przeszkadza w pracy.
6. Wybierz zakładkę **Animate / Animuj**, zaznacz animację kończącą się `.idle`
   i naciśnij **Play** albo spację. Statyczna bransoletka nie potrzebuje animacji.

Tekstura jest osadzona w projekcie, więc nie powinna wymagać szukania pliku.
`animation.gif` w folderach rąk, enchantów i trzech płaskich skrzydeł pokazuje przykładowy ruch
wyrenderowany przez silnik Spectry. Blockbench nie symuluje oświetlenia gry
ani dodatkowej warstwy `emissive.png`; świecenie sprawdzaj w Spectrze.

## 2. Układ współrzędnych i mocowanie

Modele mają format **Bedrock Model**, mimo że Spectra działa w Minecraft Java.
To format danych, który czyta nasz mod. Jeden blok to 16 jednostek modelu.
W eksportowanym JSON-ie stopy są na Y=0, szyja na Y=24, a głowa kończy się na Y=32.
Przód postaci jest po stronie ujemnego Z; plecy są po stronie dodatniego Z.

| Kość w eksporcie | Pivot | Zastosowanie |
| --- | --- | --- |
| `head` | `[0,24,0]` | Kask i rogi obracają się z głową. |
| `body` | `[0,24,0]` | Katana, skrzydła i modelowe efekty wokół postaci. |
| `right_arm` | `[-5,22,0]` | Bransoletka i enchant podążają za prawą ręką. |

Nie zmieniaj nazw tych kości, jeśli dekoracja ma nadal podążać za daną częścią.
Własne elementy umieszczaj w kościach potomnych. Np. obracaj `katana`, a nie
`body`; animuj `left_wing` i `right_wing`, a nie całą postać.
Po stronie Blockbencha oś X jest odwrócona względem eksportu Bedrock.
Zmieniaj projekt w edytorze i korzystaj z jego eksportu — nie odwracaj ręcznie X.

## 3. Co konkretnie edytować

- **Kask:** `helmet_shell` to skorupa. `headlamp` to lampa; ich barwione części
  są w potomkach `color_0_...` i `color_1_...`. Kolor żółty nadaje konfigurator
  z `channels.json`; w teksturze te obszary są neutralne.
- **Rogi:** `left_horn/right_horn → *_curve → *_tip`. Obrót rodzica obraca
  wszystkie dalsze segmenty. Przenieś pivot, zanim ustawisz kąt.
- **Katana:** `back_harness` to mocowanie, `katana` to miecz wraz z pochwą.
  Kąt spoczynkowy jest w kości, a małe kołysanie w animacji. Nie dodawaj tego
  samego kąta ponownie do klatek animacji.
- **Skrzydła:** każda strona ma zawias, grzbiet i siedem osobnych piór.
  Zaznacz kość skrzydła w Animate, aby zobaczyć klatki rotacji. Przesunięcie
  zawiasu zmienia sposób otwierania całej strony.
- **Bransoletka:** cztery listwy tworzą pusty środek. Nie zastępuj ich pełnym
  sześcianem, który zakryje rękę. `gem` ma osobny kolor i maskę emissive.
- **Enchant ręki:** wybierz `rune_01`. Ma kanały Position, Rotation i Scale.
  Position prowadzi runę spiralnie od nadgarstka w górę, Rotation ustawia
  płaszczyznę, a Scale ukrywa początek i koniec cyklu. Inne runy mają przesunięty
  czas, więc pojawiają się kolejno.
- **Enchant wokół gracza:** w `.bbmodel` runy zaczynają dalej od tułowia,
  lecą do jego środka, kurczą się i znikają. To płaszczyzny z przezroczystą
  teksturą, podobnie jak w przesłanych referencjach. Mają dwie strony.

## 4. Slim i Classic

Główny plik ręki pasuje do modelu **Slim** — ramienia szerokiego na 3 jednostki.
W folderze `classic` jest drugi `.bbmodel` i odpowiedni `geometry.json` dla
ramienia szerokiego na 4 jednostki. Pozostałe pliki eksportu są wspólne.
Nie powiększaj całej dekoracji równomiernie: zmieniłoby to również jej wysokość,
głębokość, runy i kryształ. Dopasuj szerokość obejmy i położenie względem ramienia.
Obecna dystrybucja moda nie wybiera automatycznie tych dwóch wariantów plików.

## 5. Tekstura i świecenie

`export/texture.png` to atlas 128×128. Modele z prostą paletą mają teraz:

- lewy górny obszar: małe próbki kolorów używane przez części modeli;
- obszar od Y=64: szesnaście własnych glifów na przezroczystym tle;
- prawy górny obszar: skórka MakotoPD wyłącznie dla wzorca w edytorze.
- prawy dolny obszar: osobne białe/szare wycinki UV kanałów koloru.

Kolorowa paleta po lewej nadal służy częściom bazowym i nie musi być usuwana.
O tym, co się barwi, decydują użyte UV oraz nazwa kości, nie kolor całego pliku.
Malowane skrzydła wróżki i kwiatowe mają własny układ warstw po lewej stronie
atlasu; ich kanały też są neutralne i nie współdzielą UV z bazą.

W zakładce Paint możesz malować teksturę albo przenieść UV elementu na inny
obszar. `palette.json` podaje kolory i współrzędne próbek. W tych prostych
przykładach wiele elementów świadomie korzysta z tej samej próbki; jej
przemalowanie zmieni wszystkie te elementy. Dla unikalnego wzoru przydziel
elementowi osobny fragment UV w pustej części atlasu.

`emissive.png` ma identyczny rozmiar i układ UV. Jest przezroczysta poza lampą,
świecącymi kryształami i runami. W kanałach `color_N` jej widoczne piksele też
są białe/szare; zostaną pomnożone przez kolor gracza. Świecenie części bazowej
może zachować stały kolor. Czarny, nieprzezroczysty prostokąt może zasłonić
teksturę. Eksportując po edycji, zapisz obie tekstury osobno i zachowaj
wspólne UV. Plik `.bbmodel` osadza tylko główną teksturę; emissive jest osobnym
plikiem pomocniczym w `export`.

## 6. Prawdziwe particles — Snowstorm

Blockbench jest edytorem geometrii i animacji kości. Dwa projekty enchantu mają
także folder **`particle`** z osobnym, prawdziwym emiterem. Nie powstaje on przez
eksport `.bbmodel`; to alternatywna implementacja podobnego efektu.

1. Otwórz https://snowstorm.app/.
2. Zaimportuj `enchant_pull/particle/particle.json`.
3. Wczytaj jego `particle.png` jako teksturę.
4. Zmieniaj emiter, czas życia, rozmiar, prędkość i kolor. Zapisuj JSON i PNG.
5. Porównaj z `arcane_convergence/particle`, gdzie runy są większe, szybsze,
   niebieskie i emitowane częściej.

Kluczowy fragment:

```json
"minecraft:emitter_shape_sphere": {
  "offset": [0, 1.05, 0],
  "radius": 1.25,
  "surface_only": true,
  "direction": "inwards"
}
```

`surface_only` umieszcza runy na zewnętrznej powierzchni. `inwards` kieruje
każdą do środka emitera, a nie w tę samą stronę. Offset Y podany jest od stóp
w blokach. Promień to 1,25 bloku, prędkość 1 blok/s, życie 1,1 s — runa znika
tuż przed centrum. Gdy `prędkość × czas życia` przekroczy promień, drobinka
przeleci przez środek i zacznie oddalać się po drugiej stronie.

`emitter_local_space.position=true` oznacza, że cały efekt podąża za graczem.
Te dwa przykłady nie zostawiają śladu w świecie. Obrazek jest billboardem, więc
w emiterze obraca się do kamery. Płaszczyzny w `.bbmodel` mają własne obroty
kości; nie otrzymują automatycznego billboardu od samej nazwy kości.

Dokumentacja kierunku: https://learn.microsoft.com/en-us/minecraft/creator/reference/content/particlesreference/particlecomponents/minecraftemitter_shape_sphere

## 7. Eksport do Spectry

Gotowe pliki modeli są w `export`:

```text
geometry.json
animations.json
texture.png
emissive.png
channels.json
variants.json (opcjonalnie)
```

Po edycji w Blockbenchu:

1. **File → Export → Export Bedrock Geometry** — zapisz jako `geometry.json`.
2. **Animation → Export Animations** — zapisz jako `animations.json`.
   Zachowaj animację kończącą się `.idle` i włącz Loop.
3. Zapisz główną teksturę jako `texture.png` i osobno dostosuj `emissive.png`.
4. Nie włączaj eksportu `ref_MakotoPD_DO_NOT_EXPORT`. W gotowym `export` nie
   ma ani ciała gracza, ani jego tekstury jako osobnego obiektu.
5. Przy publikowaniu na stronie wybierz Headwear albo Wings & back dla modeli
   głowy i pleców. Dla prawdziwego emitera wybierz Particles i wgraj **tylko**
   `particle.json` oraz `particle.png`, bez modelu i animacji kości.

Na stronie jest osobna kategoria **Arms**. Wybierz ją dla bransoletki i
enchantowanej ręki; można założyć jedną z nich obok dekoracji innych części
ciała. Modelowych wersji enchantu nie wgrywaj jako particle.json.
Kategoria Particles przyjmuje emiter z folderu `particle`.

W publikatorze **Allow outline** określa, czy gracz może włączyć automatyczny
obrys. Dla płaskich modeli, w tym Demon, Fairy i Blossom, opcja jest wyłączona
i zablokowana. Pomalowany w teksturze kontur nadal może mieć własny kanał koloru.

## 8. Próba lokalnie w grze

W działającej instancji z modem Spectra Cosmetics możesz umieścić pliki modelu
w `config/spectra-cosmetics/<id>/`, np. `config/spectra-cosmetics/miner_helmet/`.
Dla emitera umieść tam tylko `particle.json` i `particle.png`.
Identyfikator folderu dopisz do `wear` w `config/spectra-cosmetics.json`,
zachowując pozostałe wybrane ID, `network` oraz inne ustawienia. Mod przeładowuje
lokalne pliki po zapisie. Do pierwszej próby wybierz jedną dekorację, widok F5,
ruch, obracanie głowy i machnięcie ręką.

To paczka projektowa, a nie aktualizacja launchera. Nie dodaje tych ID do
katalogu launchera i nie rozsyła nowych plików innym graczom. Takie pozycje
trzeba osobno zintegrować z dystrybucją i synchronizacją kosmetyków.
Projekty zweryfikowano parserem i rendererem Spectry; nie jest to potwierdzenie
prób tych dziewiętnastu modeli we wszystkich wersjach gry.

## Referencje i odtwarzanie

Przesłane `enchanted-arm-geo.json` i `enchanted-arm-animation.json` mają 26
płaszczyzn i 55 kości. Druga referencja (`geo.json`, `animation.json`) ma 78
płaszczyzn i 246 kości — więcej niż limit 64 kości w obecnym publikatorze strony.
Zastosowano podobną technikę, ale nowe modele, runy i animacje są prostszymi,
osobno przygotowanymi przykładami. Referencyjne pliki nie zostały skopiowane
do paczki ani automatycznie opublikowane. Ich niestandardowe `anim_time_update`
nie jest instrukcją dla silnika Spectry; wyzwalacze definiuje się oddzielnie.

Skórka MakotoPD pochodzi z istniejącego zasobu projektu,
`public/skins/makotopd-c99628852983.png`, wskazanego wcześniej przez użytkownika.
Służy jako wzorzec i postać w podglądach. Nie nadajemy nowej licencji cudzym
materiałom referencyjnym ani skórce.

Źródło formatów: https://github.com/JannisX11/blockbench/blob/master/js/formats/bbmodel.js
oraz `js/formats/bedrock/bedrock.js` i `bedrock_animation.js` w tym samym repo.

Dla dewelopera: `node tools/generate-creator-examples.mjs` odtwarza projekty.
`SPECTRA_EXAMPLE_PREVIEWS=true pnpm exec vitest run test/unit/creator-examples.test.ts`
sprawdza przykłady i odtwarza rendery oraz GIF-y (w PowerShell ustaw zmienną
przez `$env:SPECTRA_EXAMPLE_PREVIEWS='true'`). Następnie
`node tools/creator-example-overview.mjs` odtwarza zbiorczy `PREVIEW.png`.
