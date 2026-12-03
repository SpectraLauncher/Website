# Święta i Arcana — budowa nowych modeli

Otwieraj plik `.bbmodel` z folderu dekoracji. Model, tekstura i animacja są w nim
osadzone; grupa `ref_MakotoPD_DO_NOT_EXPORT` służy wyłącznie do dopasowania.
Zestaw zawiera 3 modele Arcana i 8 świątecznych. Pierwsze dziesięć to autorskie
przykłady. Dodane później Christmas wings są adaptacją plików przekazanych
przez użytkownika w folderze `chris wings`.

## Światło, cień i barwienie

W zakładce Paint wybierz teksturę, a potem właściwą kość `color_N_…`.
Jej fragment atlasu jest szary, a domyślną barwę określa `export/channels.json`.
Maluj jasne grzbiety i krawędzie, średnie powierzchnie oraz ciemne zagłębienia.
Nie zastępuj ich jednolitym białym kolorem — usuniesz detal widoczny po tintowaniu.

Nowe bryły używają oddzielnych pól materiału 8×8. Ściany boczne pobierają całe
pole, górne jego jaśniejszą połowę, a dolne ciemniejszą. W smoku dodatkowe,
ciemniejsze płytki należą do tego samego kanału Scales. Zmiana koloru zachowuje
kontrast między łuską, grzbietem i zagłębieniem. Stałe oczy, atrament i węgiel
pozostają kolorowe poza kanałami. Prawa górna ćwiartka atlasu jest skórką wzorcową;
nie wykorzystuj jej do UV eksportowanych elementów.

## Arcane grimoire

Księga unosi się **przed tułowiem**, przy `[0,16,-7.5]`. Ujemne Z to przód
postaci. Kartki są zwrócone do czytającego gracza i pochylone ku górze.
Od przodu widać głównie zewnętrzną okładkę; obróć podgląd, aby obejrzeć wnętrze.
Nie zmieniaj położenia tylko jednej kości — przesuwaj cały korzeń `grimoire`.

`book` zawiera dwa zawiasy okładek i sześć `turning_page`. Każda kartka ma
tekst z obu stron. W Animate wybierz `.idle`: kartki obracają się wokół grzbietu,
a korzeń łagodnie unosi całą księgę. Okładka, okucia i pieczęć mają osobne kanały.

## Runic sigil

`outer_rune_ring` oraz `inner_sigil` to dwie przezroczyste płaszczyzny za graczem.
Obracają się w przeciwnych kierunkach. Kształt znaków powstaje w teksturze,
nie przez dodawanie wielu sześcianów. Automatyczny outline jest wyłączony.
Publikuj jako **Auras**, żeby krąg nie zajmował miejsca skrzydłom.

## Celestial dragon

`body_segment_0` → … → `body_segment_8` tworzą łańcuch; następny segment jest
dzieckiem poprzedniego, a bryły zachodzą na siebie. Dlatego nie rozrywają się
podczas ruchu. Każdy zawias ma tę samą falę z niewielkim opóźnieniem.

Łuski mają jasne grzbiety i ciemne krawędzie, a brzuch składa się z osobnych
płytek. Głowa ma policzki, brwi, oczy ze źrenicą, nozdrza, szczękę, wąsy,
brodę i rozgałęzione rogi. Łapy kończą się trzema pazurami. Tylko turkusowe
światło oczu i zakończenia ogona korzysta z emissive; korpus zachowuje cień.

## Modele świąteczne

| Model | Główne części do edycji | Ruch / wariant |
| --- | --- | --- |
| Santa hat | `hat_fabric`, `folded_tip`, `hanging_tip` | Dwa opóźnione zawiasy końcówki; nie poruszaj futrzanym brzegiem. |
| Snowman companion | śnieżne stopnie, `scarf_end`, `top_hat` | With top hat / Without top hat; drugą opcję deklaruje `variants.json`. |
| Shoulder reindeer | `reindeer_head`, `deer_tail`, `glowing_nose` | Glowing nose / Natural nose; model stoi na ramieniu i podąża za tułowiem. |
| Candlelight aura | `candle_orbit`, sześć `candle_N`, sześć `flame_N` | Wspólny obrót, osobny ruch góra–dół i zmiana skali płomieni. |
| Present backpack | `present_stack`, `gift_bow` | Dwa pakunki i lekko kołysząca się kokarda. |
| Candy cane staff | `candy_cane`, `cane_bow` | Zmieniaj nachylenie całej laski w jej grupie, nie osobne paski. |
| Gingerbread friend | `cookie_arm_-1`, `cookie_arm_1` | Osobny ruch obu rąk i unoszenie całego towarzysza. |
| Christmas wings | `branch_left/right_inner`, `middle`, `outer`, warstwy `color_N` | Pięciosekundowy ruch trzech zawiasów; domyślnie same gałązki i bombki, opcjonalnie kokarda i dzwonki. |

Christmas wings zachowują przestrzenne gałęzie i dwanaście bombek z referencji.
Igliwie uzupełniają przezroczyste płaszczyzny; automatyczny outline jest wyłączony.
Nasady leżą na Y=18, poniżej szyi. Każdy materiał ma osobne UV i neutralny
światłocień. Zmiana Needles nie przemalowuje bombek ani śniegu. W Blockbenchu
wszystkie części są edytowalne; ukryj grupy `bow` i `bell_r` ikoną oka, aby
odtworzyć podstawowy wariant strony. W `export/variants.json` są oba style.
W lokalnym sklepie model należy do zestawu Christmas i ma znacznik Limited time.

Świece krążą po promieniu 11,5 jednostki modelu. Płomień jest dzieckiem świecy,
a nie orbitera: dzięki temu podąża za nią również przy niezależnym unoszeniu.
Publikuj tę dekorację w **Auras**. To modelowy efekt z animacją, nie symulacja
cząsteczek. Aby uzyskać ślad pozostający w świecie, użyj przykładu Snowstorm
z folderów `particle` oraz instrukcji w `START-TUTAJ.md`.

## Eksport i zakres działania

Do studia strony wgraj zawartość `export`: geometry, animations, texture,
emissive, channels oraz variants, jeśli występuje. Dopasowanie Height na stronie
przesuwa cały model. Katalog lokalny ma kolekcje **Christmas** i **Arcana**.

Paczki wgrane do katalogu są obecnie dostępne na stronie. Walidacja formatów
przez rdzeń Java nie oznacza dystrybucji nowych modeli przez launcher.
