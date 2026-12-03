# Blub i overlaye peleryny

Otwieraj plik `.bbmodel` wewnątrz folderu wybranej dekoracji. Model, tekstura i
animacje są osadzone. Wzorzec MakotoPD ma wyłączony eksport. Oryginały z folderów
`Dungeons II Blub.zip` i `Desktop/fire cloak` pozostają bez zmian.

## Cztery osobne Bluby

| Folder | Mocowanie | Rozmiar |
| --- | --- | --- |
| `shoulder_blub` | `body`, stopy na ramieniu przy Y=24 | 0,3 |
| `head_blub` | `head`, stopy przy Y=32 | 0,8 |
| `tiny_head_blub` | `head`, stopy przy Y=32 | 0,3 |
| `walking_blub` | Wolny korzeń `pet`, stopy na podłożu | 0,9 |

Skale są mnożone przez źródłowe powiększenie 1,15 z modelu CEM.

Wersje na głowę są osobnymi pozycjami w katalogu. Zajmują to samo miejsce
Headwear, więc zastępują się wzajemnie. Shoulder Blub zajmuje Companions,
a Walking Blub osobne Pets — można nosić je jednocześnie.

Model pochodzi z `cat.jem` w paczce **Dungeons II Blub**, autorstwa
SR400X & PolloComun. Zachowano proporcje korpusu 10×7×10, cztery nóżki,
przestrzenne uszy i ich hierarchię. Kość korpusu nazywa się `blub_body`:
nazwa `body` oznaczałaby mocowanie do tułowia gracza.

Niebieska tekstura `cat_jellie.png` jest skopiowana piksel w piksel z paczki,
bez odtwarzania kolorów ze zdjęć. W atlasie 128×128 zajmuje lewy górny obszar
64×32. Prawa górna ćwiartka zawiera wyłącznie referencyjną skórkę MakotoPD.
Oczy i pyszczek są namalowane na korpusie — nie mają osobnych płaszczyzn,
które mogłyby przenikać podczas animacji.

Ten model celowo zachowuje kolorową teksturę. Jego pojedynczy kanał
`color_0`, **Tint**, ma domyślną biel `#ffffff`, więc nie zmienia oryginału.
Inny kolor mnoży istniejące barwy. Pozostałe przykłady nadal pokazują
technikę neutralnych masek z niezależnym wyborem kolorów materiałów.

Aby zmienić źródło Bluba, edytuj `source-overrides/blub-resource-pack/texture.png`
i uruchom `node tools/adapt-blub-resource-pack.mjs`, potem generator przykładów.
Przekazanie nowego ZIP-a adapterowi zastępuje zapisane źródło.

## Chodzenie

Równania ruchu z paczki CEM są zapisane jako edytowalne klatki: idle obejmuje
ruch uszu i delikatne unoszenie, a `.walk` dodaje naprzemienny ruch nóg,
kołysanie i sprężyste zmiany proporcji. Nie przenoszono stanów kota związanych
z wodą, atakiem i siadaniem. Dekoracja korzysta z własnej pozycji i mocowania.
`animation.gif` pokazuje chód; oba klipy są edytowalne w Blockbenchu.

W podglądzie strony zwierzak ma własną pozycję w scenie. Dogania cel za graczem,
obraca się w kierunku ruchu, włącza chód podczas przemieszczania i wraca do idle
po zatrzymaniu. Stopy są dopasowywane do podłoża, a po teleportacji nie ciągnie
się przez całą scenę. W przymierzalni użyj Walk, aby zobaczyć podążanie.
Sama animacja Blockbench nie implementuje podążania — to zachowanie silnika.

## Fire cloak overlay

To **sam overlay**, bez własnej peleryny. Korzeń `cape` jest przypinany do tego
samego zawiasu co peleryna i podąża za jej nachyleniem. Zewnętrzna płaszczyzna
jest lekko odsunięta, aby uniknąć migotania powierzchni.

Źródłowy obraz ma osiem klatek 44×34. Przezroczyste fragmenty pozostają puste,
a płomienie są podzielone na Flames i Hot core. W atlasie leżą osobne maski
wszystkich klatek. Każdą włącza animowana skala 0/1 z klatkami pre/post:
**nie interpoluj skali między sąsiednimi klatkami**, bo płomienie będą narastać
na sobie. W danej chwili widoczna jest jedna kompletna klatka, przez cały cykl.

W Blockbenchu wybierz `.idle` i Play. Dodatkowa `ref_preview_cape` jest tylko
wzorcem i nie trafia do eksportu. W sklepie overlay pobiera oficjalną pelerynę
wpisanego gracza; przy jej braku pokazuje neutralny materiał demonstracyjny.
Statyczne miniatury katalogu używają tej neutralnej peleryny.

## Festive cape lights

`christmas_cape_lights` to drugi overlay w miejscu **Cape overlays**. Korzysta
z geometrii i tekstury z przekazanego folderu `cloak`. Wybrano jeden komplet
siedmiu lampek; pozostałe dwa zestawy w źródle powtarzały tę samą geometrię
z nazwami określającymi sposób kolorowania w oryginalnym silniku.

Przewód jest namalowany na przezroczystej powierzchni wokół peleryny.
Nie zawiera jej tła — poniżej lampek nadal widać prawdziwy wzór peleryny.
Powierzchnia jest odsunięta o 0,05, aby nie migotała. Oprawki i szkło są
przestrzenne; emissive zawiera wyłącznie szkło żarówek.

Cztery niezależne kanały to **Wire**, **Red lights**, **Green lights**
i **Warm lights**. Tekstura pozostaje neutralna, a domyślne kolory nadaje
`channels.json`. Źródłowa gęstość czterech pikseli na jednostkę UV została
zachowana przy przenoszeniu do rozłącznych fragmentów atlasu.

Lampki mają delikatny czterosekundowy ruch. Przewód porusza się wraz z zawiasem
peleryny. Automatyczny outline jest wyłączony. Dekoracja jest darmowa i należy
do Christmas, z tagami Limited time i Seasonal. Ponieważ oba overlaye zajmują
to samo miejsce, wybór lampek zastępuje Fire cloak overlay.

Odtworzenie eksportu z oryginalnego folderu:

```powershell
node tools/adapt-cape-lights.mjs 'C:\Users\Patryk\Desktop\cloak'
node tools/generate-creator-examples.mjs
```

## Publikacja i integracja

Do studia strony wgraj zawartość `export` wraz z `channels.json`. Overlay ma
miejsce **Cape overlays**, a chodzący Blub **Pets**. Pozostałe modele są w
Companions / Headwear. Automatyczny outline jest wyłączony.

Te nowe pozycje są obecnie dostępne lokalnie na stronie. Odczyt eksportów przez
rdzeń Java potwierdza format danych, a nie działanie nowego mocowania peleryny
lub podążania w grze. Dystrybucja paczek, mocowanie do peleryny i obsługa świata
w modzie wymagają osobnej integracji. Nie zostały w tym zadaniu wdrożone do gry.
