# Christmas wings

Otwórz `christmas_wings.bbmodel` w Blockbenchu. To adaptacja plików przekazanych
w folderze `chris wings`; oryginały pozostają bez zmian. Model ma 59 kości,
110 brył i płaszczyzn oraz pięciosekundową animację.

- `body` mocuje model do tułowia. Nasady `wing_left` i `wing_right` są na Y=18.
- `branch_left/right_inner` → `middle` → `outer` zachowują trzy ruchome segmenty.
- Dwanaście bombek jest przestrzennych; poruszają się razem z gałęziami.
- Igliwie zawiera również przezroczyste płaszczyzny z detalem tekstury źródłowej.
- `ref_MakotoPD_DO_NOT_EXPORT` to wzorzec postaci, nie część kosmetyku.

W Animate wybierz `.idle` i naciśnij Play. Tekstura jest osadzona w projekcie.
W Paint barwione materiały są białe/szare — nie maluj ich na zielono lub czerwono.
Cienie i jasne krawędzie zostaw w szarościach. Domyślne kolory na stronie ustawia
`export/channels.json`:

| Kanał | Materiał |
| --- | --- |
| color_0 | Needles — igliwie |
| color_1 | Baubles & bow — bombki, lampki i kokarda |
| color_2 | Snow — śnieg |
| color_3 | Branches & fittings — gałęzie i okucia |

Każdy kanał ma osobne UV. Igliwie zachowuje pełną gęstość pikseli źródłowego PNG.
Nie przenoś UV materiału do obszaru innego kanału ani do skórki wzorcowej w prawej
górnej ćwiartce atlasu. Emissive obejmuje wyłącznie małe lampki.

Strona domyślnie pokazuje **Branches & baubles**, bez centralnej kokardy i dzwonków.
Wybór **With bow & bells** włącza te części. W Blockbenchu wszystkie pozostają
edytowalne: ikona oka przy `bow` i `bell_r` odtwarza wersję bez środka.
Automatyczny outline jest wyłączony, aby nie psuł płaskich warstw igliwia.

Do studia strony wgraj zawartość `export`, włącznie z `channels.json` i
`variants.json`. Pozycja lokalnego sklepu należy do zestawu **Christmas** i ma
znacznik **Limited time**. Jest darmowa. Dystrybucja nowych paczek do moda
Minecraft pozostaje osobną integracją.
