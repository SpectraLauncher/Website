# Decoration publishing

The local website provides a catalog, item details, a private fitting room and a
creator studio. Administrators can publish; other accounts need explicit creator
approval in **Administration → Decorations**. Approval grants cosmetic publishing
only. Revoking approval immediately blocks further publishing and status changes.

All prices are currently zero and displayed as **Free**. Paddle checkout,
entitlements and paid products are a future phase.

## Prepare a model

Use Blockbench's **Bedrock Model** format. Export these files together:

- `geometry.json`: one geometry, up to 64 bones and 512 cubes.
- `texture.png`: a single-frame PNG, up to 512 × 512 pixels and 512 KB. Its size
  must match the geometry's `texture_width` and `texture_height`.
- Optional `animations.json`: Bedrock animation exports. The preview plays `idle`
  or a namespaced animation ending in `.idle`.
- Optional `emissive.png`: same dimensions as the base texture. Transparent areas
  stay unlit; visible pixels add emissive color.

Eight editable examples, Slim/Classic arm variants, preview images and a Polish
authoring guide are available in [creator-examples/blockbench](creator-examples/blockbench/START-TUTAJ.md).
The arm examples use the `right_arm` attachment and the **Arms** category in the
website catalog, publisher and wardrobe. Distribution of new items to the
launcher remains a separate integration.

Bones named `head`, `body`, `rightArm`, `leftArm`, `rightLeg` and `leftLeg` follow
the corresponding player part. Reference bones starting with `ref_` are excluded
from the cosmetic mesh. Follow the shipped examples under
`server/assets/cosmetics/crystal_crown`, `moth_wings`, `fox_tail` and `wisp` for
coordinates, pivots, parents and animation channels.

Choose Headwear, Wings & back, Tails or Companions when publishing a model.
The client treats particles as a separate slot: a companion such as Wisp does
not automatically equip a particle effect.

## Prepare particles

Particles use `particle.json` plus `particle.png`. They are emitter definitions,
not Blockbench model cubes. Author the JSON directly or use a Bedrock particle
editor, then keep the export within Spectra's supported subset. Blockbench can
still be used to paint the pixel texture.

Start with the complete working examples in
`server/assets/cosmetics/stardust_aura` and `stardust_trail`. They demonstrate:

- A steady sphere emitter, up to 64 births per second and 128 living particles.
- Lifetime, speed, linear acceleration, billboard size, spin and RGBA tint.
- Supported Molang expressions for age, lifetime and deterministic random values.
- Local position enabled for an aura that follows the player; disabled for a
  trail that stays in the world as the player moves.
- Sphere surface emission and `direction: "inwards"` for enchant glyphs travelling
  toward the player; `"outwards"` and numeric direction vectors are also supported
  in the website preview, catalog renderer and game.

Choose **Particles** in the publisher. Do not mix model and particle files in one
upload. A player can select one effect in the particle slot at a time.

## Validate and publish

1. Open **Creator studio** or **Administration → Decorations**.
2. Enter an English name, unique URL slug, summary and category.
3. Keep **MakotoPD** as the **Catalog player**, or enter another Minecraft username
   and choose **Load skin**. The preview uses the player's Classic or Slim model.
4. Select the exported JSON and PNG files together. Do not upload `.bbmodel`, ZIP
   archives, scripts or external asset URLs. The complete bundle is limited to 2 MB.
5. Confirm authorship, then choose **Validate & save draft**. The server saves a
   copy of the selected skin with the decoration; later skin changes do not alter
   the catalog renders. Load an edited username before saving the draft.
6. Inspect the live 3D preview, then publish. An unpublished draft is visible only
   to its owner and administrators, including its files and generated renders.

Catalog thumbnails are generated from the same assets by the website's existing
skin renderer. They use posed characters, studio lighting and a soft ground
shadow. Details and the wardrobe retain animated WebGL previews. The outline
option grows every cube of the model and draws it from the inside, so its edges meet at the corners; it is not a 180°
rotation of the original model.

## Try a player's skin

Every decoration page has **Try your Minecraft skin**. Enter a Minecraft username
and choose **Load skin**; **Reset** returns to the decoration's catalog player.
This changes that page's preview only, preserving its decoration options. It does
not change the catalog model or the visitor's account. No login is needed when
the catalog is open. An invalid or unavailable player leaves the previous skin
visible and shows an error.

Existing decorations and new uploads default to **MakotoPD**, with Slim arms.
The wardrobe still loads the signed-in player's linked Minecraft skin.

Publishing accepts `previewPlayerName`. The server resolves it through the
existing Mojang lookup, validates and downloads only an official Minecraft
texture, and stores the name, UUID, model and PNG in `bundle.previewPlayer`.
The snapshot contributes to the bundle's SHA-1 and SHA-512. Project metadata
contains the name, UUID and model; client responses expose the guarded
`/api/catalog/decorations/files/<sha512>/preview-skin.png` URL. The skin is private
while the decoration is a draft and becomes private again upon unpublishing.
Older bundles without a snapshot use the bundled default skin.

Default skin provenance: `public/skins/makotopd-c99628852983.png` is the unmodified
64 × 64 texture for MakotoPD (UUID `779ef44e8940480383787209b0f12825`), retrieved
on 2026-12-02 from the official profile's [Minecraft texture](https://textures.minecraft.net/texture/c996288529838efb8f2101e45429e5a16c43719fa4e70eee826cb14562b2c1f).
The user explicitly selected this character as the default. It is an original
skin asset, not a crop from a mockup or a generated character image.

## Color channels

Uploaded models can offer exact colors the way white-texture cosmetics do: bones
named `color_0`, `color_1_…` (up to four channels; the nearest such ancestor
counts) are tinted by the color the player picks. Add `channels.json` with an
English label and default color per channel:

```json
[{ "label": "Petals", "default": "#f7a8c4" }]
```

Every renderer bakes the tint into the texels those faces use: the live preview,
catalog thumbnails, the launcher preview and Spectra Cosmetics 0.6.1+. A channel
must therefore own its texture area; publishing rejects a texel shared between a
channel and another part. The configurator shows one color per channel, the
wardrobe saves them like other options and the game receives them as `tints`.
`creator-examples/blockbench/KOLOROWANE-MODELE.md` is the creator guide.

## Options

Each decoration declares what can be changed, and the item page and wardrobe
generate controls only for that. The bundled options live in
`shared/utils/decoration-options.ts`, keyed by `builtinId`:

| Decoration | Colors | Style | Outline | Position |
| --- | --- | --- | --- | --- |
| Crystal crown | Metal, Crystals | With crystals / Band only | yes | — |
| Moth wings | Wings, Pattern | Glowing pattern / Matte | yes | — |
| Fox tail | Fur | — | yes | — |
| Wisp | Glow | — | — | Left / right shoulder |
| Stardust aura, trail | Stars | — | — | — |

- A `base` color recolors texture pixels outside the emissive mask; a `glow` color
  recolors the emissive mask and the texture pixels under it. Hue is offset and
  saturation and brightness scaled from the authored average, so shading survives
  and the default color leaves the texture untouched.
- A style can hide named bones or drop the emissive layer.
- A side switch mirrors where the companion hangs.
- Uploaded models expose named tint channels from `channels.json`. The creator's
  **Allow outline** switch controls the optional outline and its color. The
  `allowOutline` boolean is stored in the immutable bundle and project metadata;
  older volumetric bundles retain their previous default. Server validation forces
  it off for geometry made entirely of flat planes and for particles. Those items
  expose no outline controls and reject forged outline settings in wardrobe saves.

The wardrobe saves the chosen values per decoration in
`cosmetic_wardrobe.settings`; saving replaces the options of worn decorations and
keeps those of decorations taken off. The server validates them against the same
declaration and stores only values that differ from the defaults. Saves without
`settings` keep what was stored, and outdated values fall back to defaults when
read, so older outfits load unchanged.

Model decorations also expose a website fitting height, from -4 to +4 model
pixels in quarter-pixel steps. Positive values raise the decoration; the player
and animation skeleton are unchanged. `height` is saved with the item's wardrobe
settings, carried from the detail page and cleared by Reset to original. Particle
effects do not expose it. The live renderer offsets only the attachment roots;
the CPU renderer applies the same model-space displacement.

Height currently belongs to the website fitting room. It is intentionally omitted
from `decorationLook()` because released mods strictly reject unknown look keys;
adding one would discard other valid colors and styles. In-game fitting heights
need a versioned mod/protocol update before being emitted by the game API.

Uploaded models may also include `variants.json`, a list of 1–8 styles with
unique lowercase `id`, an English `label` and optional `hide` bone names. The
first style is the default. Publication verifies that every hidden bone exists;
the immutable bundle and project metadata retain the declaration. Both the live
and CPU renderers hide the selected bones and their children. The wardrobe saves
the selected style using the existing `variant` setting.

Angel wings now contain feathers and a separately colored painted outline only.
Their `plain` style hides the four outline layers. There is no halo in this model;
the separate Square halo example is unaffected. Automatic outline stays disabled.

## Presentation

Putting a decoration on, opening its page or choosing **Replay** presents it in
three independent parts: the camera eases to an angle chosen by slot (behind for
wings and tails, raised for headwear, toward the companion's shoulder), the
player reacts with a short pose (looking back, straightening the crown, looking
up at the companion, opening the arms to particles), and the decoration plays its
own clip once (`flare`, `hop`, `startle`, `spin`). Dragging the character stops
the camera and lets the pose settle. A new item starts from the current view.
With reduced motion the camera moves straight to the angle without animation.

## In the launcher and the game

Options chosen for the six bundled cosmetics reach the launcher and the game:

1. A signed-in launcher creates its game cosmetics session with the Spectra
   account token, which links the Minecraft profile to that account
   (`cosmetic_session.owner_id`).
2. `POST /api/cosmetics/state` answers with `looks`: render instructions built by
   `decorationLook()` from the account's `cosmetic_wardrobe.settings`, for the
   items that profile wears in game. Each player row carries its own `looks`, so
   other players with Spectra Cosmetics 0.6.0 see the same colors, styles,
   outline and side. Older mods ignore the field and draw the authored look.
3. The mod recolors textures, hides bones, drops the glow, mirrors companions and
   draws the outline as grown, inside-out cubes with back faces culled. This works
   on every Fabric, Forge and NeoForge target; it was checked in game on 1.21.1
   and 1.8.9.
4. `GET /api/cosmetics/looks` gives the launcher the account's looks for its
   preview.

Which items are worn in game still comes from the launcher's own selection.
Options belong to the account and the decoration: they stay when the decoration
is taken off on the website and return when it is put back on. Both endpoints keep the cosmetics flag:
closed, only administrators get a session or looks.

## Current integration boundary

The website also supports an `aura` slot for animated model effects. A player can
wear one aura alongside wings/back, particles, headwear, arms, tail, a companion,
a cape overlay and a ground pet (nine slots). Runic sigil and Candlelight aura use geometry and bone animation;
they do not occupy the Snowstorm particle slot. The existing bundle validator,
wardrobe validation and catalog gate apply to these models too.

Creator examples now include 36 projects. Nine Christmas and three Arcana examples
belong to administrator-editable bundles. New additions use catalog tags. The local
importer preserves project IDs and immutable bundle versions, appending newly
created examples to existing bundles without rebuilding manually edited membership.
All examples use the pinned MakotoPD skin snapshot.
Their configurable material textures retain painted highlights and shadows.
Reference-derived models are documented in source-overrides.

The four Blub examples include separate shoulder, large/small head and ground-pet
items. They use the adult CEM model and original blue texture from the supplied
Dungeons II Blub resource pack (SR400X & PolloComun). The 64×32 source texels are
preserved exactly, including the painted face; the white-default Tint channel
leaves their colors intact. Source ear, body and leg equations are baked into
editable idle/walk clips. The walking example has a
website world-space follower with bounded catch-up, stop, teleport and ground
placement. Removing it also removes its scene rig. The detail page demonstrates
movement; the wardrobe's Walk control drives the same behavior.

Fire cloak overlay binds to the viewer's actual cape joint. Its eight frames use
discontinuous scale keyframes, with exactly one frame visible. Player selection
loads the profile's official cape when available; the gallery and no-cape fallback
use a plain preview cape. The exported bundle contains only the overlay. New
`cape` bindings and pet-world behavior are currently website features.

Festive cape lights adapts the supplied `cloak` model as a second cape overlay.
It retains seven volumetric lamps and the transparent winding cord, with the
original 4× texture density and isolated Wire/Red/Green/Warm tint channels.
Only the glass is emissive. Native cape motion replaces the source engine's
physics-name conventions, with a small independent lamp sway. The Christmas
bundle includes it with Limited time and Seasonal tags; selecting either cape
overlay replaces the other.

Native capes occupy `cloak` (**Capes**), independently of `cape` overlays. Their
immutable bundle contains `cape.json` (1–8 named PNG presets and a custom-image
flag) and a default `texture.png`. Spectra cape retains the supplied HD artwork;
Custom cape has seven source designs plus client-side 10:16 cropping. The native
cape joint supplies movement, with no duplicate cosmetic mesh. Presets are served
from the existing gated immutable-file route, and the catalog renderer draws the
same cape texture on MakotoPD.

Personal cropped images are uploaded only when saving the outfit, to R2 under
`users/<encoded-user-id>/capes/<sha512>.png`. The original photo remains in the
browser. The database holds only ownership, object key, dimensions and the hash;
the wardrobe keeps the hash reference. Both account-deletion paths remove cape
objects, with the shared stored-image registry, retrying orphan cleanup and an
hourly cape-only sweep covering transient storage failures. See `creator-examples/capes`.

New uploads belong to the website in this release. Distributing newly uploaded
bundles to the Minecraft mod, and synchronizing which items are worn between the
website and the launcher, still need a separate integration. Paid decorations and
entitlements do not exist yet.

The existing catalog flag controls visibility. It stays closed by default; local
preview settings do not change production configuration. All new APIs and pages
remain behind the catalog gate, with additional creator or administrator guards
for publishing and creator management.

## Catalog follow-up: Laby review, 2026-12-02

Reviewed the live [shop](https://laby.net/shop), [all-products browser](https://laby.net/shop/search),
[wings category](https://laby.net/shop/wings), [Archangel Wings](https://laby.net/shop/item/1559/archangel-wings)
and [Butterfly Wings V2](https://laby.net/shop/item/983/butterfly-wings-v2).
Product controls were inspected in the browser because the server-readable product
pages initially contain loading placeholders. These are observations and proposed
follow-up work, not additional implemented features.

The shop separates recent releases, themed discoveries and featured products.
Its product browser can group categories, filter availability and price, and sort.
Spectra already has search, category counts, collection scenes and PNG catalog
renders. Useful additions are a recent-publication section and an optional grouped
view, while keeping the compact layout. New badges should use publication dates;
popularity sorting needs actual usage data. Price filters become useful when paid
items exist.

Archangel's preview combines four colors with variants that remove its authored
outline, wings or halo. Selecting the variant without outline and halo removed
those elements in the live preview. The product also offers screenshot examples,
complete outfits, a creator link and related items. Butterfly's preview has several
patterns, animated color variants and a position-offset control. Those are separate
capabilities: named static tint channels alone do not implement animated colors.

Recommended implementation order for Spectra:

| Priority | Addition | Existing basis and remaining work |
| --- | --- | --- |
| 1 | Finish uploaded-bundle distribution | The website already validates immutable files. The launcher/mod must download and cache them and synchronize selected IDs and settings before new creator items can be worn together in game. |
| 2 | Creator-declared variants | Implemented through validated variants.json and existing wardrobe settings. Angel's painted outline can be hidden; its halo was removed by the later user revision. |
| 3 | Limited fitting offsets | Declare bounded per-item Y offsets, validate them on the server and apply the same transform in all renderers. Keep the author's correct back anchor as the default. Do not shift every model or the player's skeleton globally. |
| 4 | Complete outfits | Store curated lists of compatible decoration IDs and colors. Offer an unsaved fitting-room preview before the existing wardrobe save. Each preset must respect one decoration per slot. |
| 5 | Creator and collection discovery | Link the current project owner and related published items. Add real screenshots and related collection items without duplicating live WebGL canvases across every catalog card. |
| 6 | Paid ownership | Add entitlements, Paddle checkout and verified payment webhooks before selling items. The current free catalog does not establish paid ownership. |

The [Laby marketplace](https://laby.net/shop/marketplace) transfers existing items
between players. This is different from Spectra's approved-creator publication
workflow; resale, coins and subscription benefits would need separate ownership
and transfer rules.

Original cosmetic ideas that fit the current model format:

| Idea | Attachment | Authoring approach |
| --- | --- | --- |
| Small frog or End-inspired plush | Head | Compact cubes under `head`, a small idle movement and two tint channels. |
| Glasses, ears or a flower circlet | Head | Thin cubes or painted planes; keep flat outlines authored in the texture. |
| Adventurer backpack or quiver | Back | Cubes under `body` with a separate gently moving strap or charm. |
| Floating owl or tiny dragon | Companion | Separate animated bones following the existing companion placement; grounded walking behavior needs additional runtime work. |
| Crystal charms around an arm | Arms | Small independent children of the arm with staggered rotation and emissive details. |
| Hearts, embers or enchant glyphs | Particles | New sprites and parameters using the supported emitter components; a world-space trail needs the trail coordinate behavior. |

The five new wing examples are separate catalog projects for learning. A later
variant system could share butterfly geometry between patterns without changing
the four-square construction. The angel reference was inspected for layer structure.
The later dragon correction adapts the user's supplied `Desktop/smok` geometry,
texture and animation, retaining the segment connections rather than substituting
an independently drawn membrane. Its prepared source is committed under
`creator-examples/source-overrides/ender_dragon_wings`.
