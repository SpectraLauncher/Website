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

Choose **Particles** in the publisher. Do not mix model and particle files in one
upload. A player can select one effect in the particle slot at a time.

## Validate and publish

1. Open **Creator studio** or **Administration → Decorations**.
2. Enter an English name, unique URL slug, summary and category.
3. Select the exported JSON and PNG files together. Do not upload `.bbmodel`, ZIP
   archives, scripts or external asset URLs. The complete bundle is limited to 2 MB.
4. Confirm authorship, then choose **Validate & save draft**.
5. Inspect the live 3D preview, then publish. An unpublished draft is visible only
   to its owner and administrators, including its files and generated renders.

Catalog thumbnails are generated from the same assets by the website's existing
skin renderer. They use posed characters, studio lighting and a soft ground
shadow. Details and the wardrobe retain animated WebGL previews. The outline
control uses an expanded mesh with inward-facing surfaces; it is not a 180°
rotation of the original model.

## Current integration boundary

New uploads and wardrobe saves belong to the website in this release. Distribution
of newly uploaded bundles to the Minecraft mod, and synchronization of website
outfits with the launcher's local selection, still need a separate integration.
The six bundled cosmetics already supported by the launcher are preserved; this
website change does not add a new game protocol or automatic mod deployment.

The existing catalog flag controls visibility. It stays closed by default; local
preview settings do not change production configuration. All new APIs and pages
remain behind the catalog gate, with additional creator or administrator guards
for publishing and creator management.
