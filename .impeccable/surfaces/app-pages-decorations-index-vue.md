---
version: 1
slug: "app-pages-decorations-index-vue"
primary_target: "app/pages/decorations/index.vue"
related_targets: ["app/pages/dashboard/decorations.vue","app/layouts/account.vue","app/layouts/admin.vue"]
---

# Spectra website and decorations

Mode: Experience for the decoration gallery and try-on; Operate for account,
creator and admin tasks. Keep the existing landing page and all working flows.

## Direction contract

THESIS: The public catalog is the approved gallery, with the original 3D items
leading; the private profile uses the approved fitting room to change an outfit.

OWN-WORLD: Inherit the launcher's graphite surfaces, restrained cyan active
states, Inter UI typography, quiet full borders and familiar controls. No glass
or decorative glow in task screens. Preserve the landing's existing treatment.

STORY: Browse real published decorations, inspect one on an animated Minecraft
character, see its free price and add it to the wardrobe. Approved creators and
administrators can publish; draft and published states stay distinct.

FIRST VIEWPORT: Gallery composition from gallery.png: the crown exhibit spans
the left, Wisp and wings stack on the right, and the next product band begins
below. Navigation follows fitting-room.png, explicitly requested by the user.
Prices, names, controls and preview canvases remain semantic and interactive.

FORM: Gallery was structural candidate 7 of the grounded list; seed:85f8ecb5fe11147d.
Approved in chat and the decision page. The user also explicitly approved the
fitting-room composition for the profile and its navigation for the website.
Generated cosmetic illustrations represent the preview locations; production
uses the original mod's model/texture/animation files, never flattened mockups.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Approved references

- Public catalog: .impeccable/mocks/decision/gallery.png
- Private fitting room and site navigation: .impeccable/mocks/decision/fitting-room.png
- Brand authority: ../Mako Launcher/DESIGN.md and the actual launcher UI.

## Confirmed product decisions

The user explicitly requires an English website. Translate the mockups' Polish
copy and existing administrative labels to English; this approved copy change
does not reopen the selected composition.

Approved creators and administrators publish. Current items are free; Paddle is
a future phase. Landing retained. Scope includes all existing non-landing pages,
account/settings, admin and the new publishing/catalog/wardrobe surfaces.

## User steering applied after the original comp

The website UI is English. Use variant 1 navigation throughout the site, the gallery composition for the public catalog, and the 3D fitting room in the private profile. The user explicitly requested the following additions after inspecting the running gallery: immediately visible category links, product lists for each category, and Discover collections like https://laby.net/shop. These functional additions supersede the original sparse toolbar and lower gallery composition; retain its graphite surfaces, cyan accents and artifact-led presentation. All further design decisions have been delegated to the agent ("kolejne decyzje podejmuj sam"). Do not wait for additional human design approval or fabricate approval receipts. No push or deployment; local commits only.

The latest user instructions supersede the original navigation and rendering treatment:

- "labymod ma na przykład ładne rendery z cieniami. my na stronie mamy już silnik do renderów. można go wykkorzystać" — catalog exhibits and thumbnails now use the existing CPU skin renderer with original decoration geometry, studio lighting, poses and soft projected shadows. Item detail and the fitting room remain interactive 3D.
- "menu mi się w ogóle nie podoba. niech będzie pływające odsunięte od krawędzi i pół przeźroczyste z backdrop blur." — the shared global header floats with viewport clearance, a translucent graphite fill and backdrop blur. Task panels remain flat.

Current rendered evidence: `.impeccable/review/rendered/1487x1058.png` and `390x844.png`. These are valid captures of the local implementation after both instructions, rather than the earlier loading-state captures. The original measured comp gate is still open; do not report an automatic Impeccable ship verdict against that superseded composition.

## Density and background refinement — 2026-12-02

The user explicitly requested a more compact scale, a Nuxt UI color picker, the landscape background used by /tools at the top of the shop, and slightly translucent catalog cards. These refinements supersede the original oversized exhibit sizes: 300px desktop / 210px phone exhibits, six desktop / two phone product columns, smaller task headings and 204px panel navigation. Preserve the floating navigation, original rendered cosmetics and gallery identity. New rendered evidence is in .impeccable/review/density-after at 1440x1000, 820x1000 and 390x844. Functional fitting-room and color-picker verification uses the running in-app browser; CLI captures do not establish WebGL rendering correctness.

## Centred renders and illustrated Discover — 2026-12-02

The user identified off-centre product figures and monotonous, image-free collection cards. Centre the original character-plus-decoration foreground independently of ground shadows and retain all shadow pixels. Discover now uses original cosmetic renders: crown and wings on teal, the star trail in a night landscape, and fox tail with Wisp in daytime terrain. These scenes replace the icon-plus-text tiles. Keep collection titles, summaries, counts and links unchanged, and simplify secondary figures at smaller widths. Final captures are in .impeccable/review/collection-art-final at 1440x1000, 1024x900 and 390x844 (full-page).

## Catalog player and visitor try-on — 2026-12-02

The user selected MakotoPD as the default character for all decoration renders. Keep its original skin and Slim proportions. Creators can choose a different Minecraft username while uploading; its skin is saved in the immutable bundle for stable catalog imagery. Item details allow any visitor to load a username for their own preview and reset to the catalog character, without changing publication metadata or the account. Preserve the compact gallery, centring, lighting, options and illustrated Discover scenes. Captures: review/player-default and review/player-picker at 1440x1000 and 390x844; live WebGL switching, invalid input and reset were checked separately in the in-app browser.

## Collection campaigns and color — 2026-12-03

The user's annotated catalog screenshot supersedes the original crown/Wisp/wings featured composition. Replace those individual exhibits with the first three nonempty published bundles, preserving the administrator's ordering. Each collection has a clear title, actual available-item count, color treatment, original cosmetic renders and a working bundle-filter destination. Additional collections form wide interludes between product shelves. Preserve all categories, tag shelves, search, prices and the fitting-room link.

The user supplied Minecraft screenshots from their desktop for these scenes. Use the optimized, provenance-recorded assets in public/catalog-scenes: forest canopy for Christmas, a mossy cavern for Arcana, an ice cavern for Crystal & glow and a warm forest trail for wildlife. These atmospheric collection colors extend the existing catalog treatment; the global graphite workspace system stays authoritative. Shelf counts and links share the collection/category hue. On narrow screens all three featured collections remain reachable in one horizontally scrollable row, followed by the existing compact product shelves.

Verification follows CLAUDE.md's tests-instead-of-browser rule. The user's annotated screenshot is the before evidence; new browser captures are not claimed for this change. Preserve the existing DESIGN.md and design sidecar because this is a local catalog extension.

Validation: 25 relevant tests passed, including collection membership and server-rendered card behavior; UI prop, responsive-pattern, icon and auto-import checks passed. The three changed Vue files compile. Local HTTP checks confirmed all three featured destinations and counts, their filtered products and four scene assets. The detector returned no findings; all four new rasters have origin records. The fresh source reviewer found no material issues. Its formal visual disposition remains recapture/unavailable because this revision has no new browser captures under the repository restriction; this is not a visual ship verdict.
