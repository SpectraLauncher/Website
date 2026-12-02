disposition: fix

Review performed inline because the delegated reviewer/documenter was unavailable
at the account usage limit. This is not an independent review. The original hero
and final numeric comp comparisons are not valid for the latest user revisions.

## persistence

PRODUCT.md, DESIGN.md, the design sidecar and the surface brief are present. The
original comp-led build state still has an open hero phase. Automatic Impeccable
acceptance has not been earned. Do not claim a ship verdict from that state.

## fidelity

| Element | Result | Evidence |
| --- | --- | --- |
| Asymmetric gallery with two crown angles and two side exhibits | match | Original approved gallery and current 1487 × 1058 capture |
| English labels and free prices | adaptation | Explicit user request for an English website; free pricing decision |
| Visible categories and Discover collections | adaptation | Explicit later request after inspecting Laby's shop |
| Posed product images with studio lighting and soft ground shadows | adaptation | Explicit request to use the site's existing render engine |
| Floating translucent global navigation | adaptation | Explicit user request for inset edges and backdrop blur |
| Real Spectra model shapes | adaptation | Shipped original assets replace the illustrative mockup models |
| Private live fitting room | match | Browser checks confirmed equip, remove and successful-save states |
| Phone layout | adaptation | Current 390 × 844 capture; one crown angle, stacked exhibits and scrolling categories |

Rendered evidence: `.impeccable/review/rendered/1487x1058.png` and
`.impeccable/review/rendered/390x844.png`. Both show loaded product renders and
the top of the document. The earlier loading-state captures are excluded.

## ceiling

The catalog now shares the existing CPU skin renderer, studio light preset and
pose system. Additional image effects and paid checkout are outside this change.
New uploads and wardrobe saves still need launcher/mod distribution integration;
the publishing UI and DECORATIONS.md explicitly state the website-only boundary.

## material_fixes

1. Reconcile the original measured spec and comp gates with the later explicit user revisions before claiming automatic Impeccable acceptance. Do not force or fabricate an approval of the old composition.

## keep

Keep the original cosmetic assets, studio product renders, visible categories,
floating navigation, restrained task panels and truthful integration boundaries.

## Compact interface refinement — 2026-12-02

The later explicit brief requests smaller interface scale, Nuxt UI ColorPicker, the existing Minecraft landscape in the shop header, slightly transparent catalog cards and restoration of the published /launcher background. This pass retains the gallery composition at a compact scale and places the product list before Discover. New captures: review/density-after at 1440x1000, 820x1000 and 390x844. The in-app browser verified preset and HEX color changes, invalid HEX recovery, outline switching, carrying settings into the wardrobe, account settings and creator administration. A canvas intrinsic-width overflow found during desktop-to-phone resizing was fixed and rechecked: the canvas, stage and copy fit the available 348px column. CLI shots do not verify WebGL rendering; the working live preview was checked separately. No automatic acceptance of the historical comp is claimed.

The two synchronization defects were fixed in local commits: account looks are allowed by the launcher API bridge, and the newest Minecraft session wins even when its owner has no saved wardrobe or is anonymous. Four real PostgreSQL/HTTP regression cases and five launcher API policy tests pass. Published custom bundles remain website-only.

## Catalog centring and Discover art — 2026-12-02

Reviewed full-page captures at 1440, 1024 and 390px. Product subjects are centred independently of their shadows; the render tests assert both axes and preserve visible shadow pixels. Discover has collection-specific original rendered figures and existing terrain photography, with secondary characters simplified to protect small-screen copy. In-app browser checks confirmed the Stardust link with a mouse and Crystal & glow with Enter, correct filtered products, readable completed scenes, and no console errors on the fresh page. The final small Wisp position correction was also inspected in the browser. Evidence: review/collection-art-final. Historical comp acceptance remains outside this refinement; no automatic receipt is claimed.

## Catalog player and visitor skin preview — 2026-12-02

Gallery captures at 1440x1000 and 390x844 show the original MakotoPD skin on the existing posed, centred decorations. Detail captures show the compact username control. In-app browser checks confirmed the default MakotoPD avatar, switching to Notch with Classic arms, reset to MakotoPD, readable invalid-name recovery and the same selector in the creator studio. Publication saves a pinned skin snapshot; ten real HTTP/PostgreSQL cases in the isolated local preview passed, including anonymous draft guards, immutable hashes and closing skin/render access after unpublishing. The portable suite passes 1374 tests; six Linux installer tests require a POSIX host and cannot run in Windows. Evidence: review/player-default and review/player-picker. Skin provenance is recorded in DECORATIONS.md. This functional refinement does not claim acceptance against the superseded historical comp.

## Prepared color-channel models — 2026-12-02

Fourteen creator projects now use named grayscale tint layers and isolated UVs, retaining the user's edited horns and cuff-free enchanted arm. All are published only in the isolated local preview through the existing Project → Version → File storage. The new Arms category was captured at 1440 and 390px (review/prepared-arms). In-app checks confirmed blue horns, pink runes, carrying color into the wardrobe and replacing the arm effect with a bracelet. The wardrobe shelf now uses catalog PNGs; the main fitting room retains one working WebGL canvas. Custom-item copy accurately states website-only availability. 1401 portable tests and actual Java-core validation of 14 models and two emitters pass. Historical comp acceptance remains unchanged.

## Flat wing models and outline publishing — 2026-12-02

The three requested wing redesigns have lower back anchors, corrected mirrored UVs, articulated demon forewings and twelve staggered falling fairy-dust planes. Live detail pages were inspected on MakotoPD from behind. All three omit outline controls. In the creator studio, choosing Fairy geometry automatically disabled and locked Allow outline with a plain explanation; choosing volumetric helmet geometry restored the working switch. Server tests cover persisted flags, flat-model canonicalization and rejected outline wardrobe values. The portable suite passes 1407 tests. New uploaded items remain website-only and historical comp acceptance is unchanged.

## Butterfly, dragon and angel examples — 2026-12-02

Five new native Blockbench projects extend the local catalog to 25 items. The three butterflies each use four square planes with different neutral painted patterns. Dragon wings have articulated outer sections. Angel wings have four independent tint channels, including authored outline planes and a head-attached flat halo. In-app checks confirmed cyan recoloring of only the angel wing outline, leaving its feathers and red halo outline intact; butterfly and dragon details also rendered correctly, with no console errors on the fresh dragon page. All five have automatic outlines disabled. 1414 portable tests and actual Java-core validation of 19 models pass. Existing layout and historical comp acceptance are unchanged.

## Reference dragon, fitting heights and plain angel style — 2026-12-02

The user's later screenshot exposed detached dragon membranes in the independently rebuilt model. That version was replaced with an adaptation of the supplied smok geometry, texture and five-second animation; its segment hierarchy and local pivots are retained. The final live dragon preview was checked in motion, with no console errors. The angel halo is removed, with only feather and painted-outline channels retained. A validated variants.json declaration adds With outline and Without outline styles. In-app checks confirmed contour removal, keyboard adjustment to +3.75 model pixels and reset to zero/default style. Height is saved per decoration for website fitting only; released game clients are kept compatible. 1419 portable tests and the Java core's validation of 19 models pass. No automatic acceptance of the historical comp is claimed.

## Christmas, Arcana and material detail — 2026-12-02

Ten original projects extend the examples to 29 and the isolated local catalog to
35. Seven Christmas models and three Arcana models have collection membership,
editable native Blockbench files and named neutral tint channels. Nine solid
models now have material-specific painted highlights and shadows; the celestial
dragon also has layered scales, belly plates, a detailed muzzle, branched horns
and three claws per paw. The runic effect intentionally remains emissive.

Live previews confirmed the dragon's new detail, the shoulder reindeer, nose
variants and orbiting candles. The book floats in front of the torso, with its
pages facing the player and tilted upwards; this final orientation was inspected
at desktop and 390px. The stage reserves space below the figure for Auto rotate
and Replay. The phone catalog's seven Christmas items fit its two-column grid.
A raised catalog-pose hand was found obscuring the reindeer, so companion
thumbnails now use lowered arms. No errors appeared in the fresh book console.
1434 portable tests, current-bundle HTTP checks for all ten additions and actual
Java-core validation of 29 models pass. Uploaded items remain website-only;
historical comp acceptance and production feature gates are unchanged.
