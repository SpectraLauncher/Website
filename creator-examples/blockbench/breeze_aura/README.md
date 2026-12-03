# Breeze aura

An animated wind aura made from the supplied Breeze model and wind texture.
It follows the player's root, with two independently configurable colors:
**Wind** and **Gusts**. Outline is disabled because it would outline the solid
boxes behind the transparent streaks. MakotoPD is the preview character.

## Use or edit

- Upload `breeze_aura.spectra-cosmetic` in the decoration publisher. Its slot is
  **Aura**; the bundle already contains geometry, animation and textures.
- Open `breeze_aura-authoring.bbmodel` in Blockbench to edit the ten original
  cubes, pivots, UVs and the continuous rotation. The reference character is
  marked **DO NOT EXPORT**.
- `breeze_aura.bbmodel` is the complete export rig. Play
  `animation.spectra.breeze_aura.idle` to see the flipbook; its duplicate frame
  groups overlap while animation is stopped. Keep their stepped scale keys.
- `export/` contains the separate upload files. `preview.png` and `animation.gif`
  show the cosmetic with MakotoPD.

## Animation and regeneration

The original clockwise and counterclockwise rotations take three seconds and
loop continuously. All source origins and pivots are raised by 24 model units
to place the wind around the player. The source's root scale is retained.

The source PNG is a vertical strip of 128 frames, each 128 × 64. Geometry
cosmetics currently have no animated-texture file format. This adaptation
samples 15 evenly spaced source frames without repainting or rescaling their
pixels, packs them into a 512 × 256 atlas and switches the corresponding
geometry groups at 15 fps. The texture cycle lasts one second, repeating three
times per rotation. Exactly one set of ten cubes is visible at a time.
The file stays within the current limits: 64 bones and 150 exported cubes.

The last atlas cell contains the reference skin; cosmetic UVs never use it.
Keep the texture gray to preserve both color channels. Wind is rendered unlit,
with the original semitransparency and a blank emissive mask.

From the repository root, regenerate only this example:

```powershell
node tools/adapt-breeze-aura.mjs
```

The original files are preserved under
`creator-examples/source-overrides/breeze_aura/source/`. Edit those before
regenerating; generated `.bbmodel` changes are not read back automatically.
The general creator example generator also regenerates this example.

Generate the previews and run the focused checks:

```powershell
$env:SPECTRA_EXAMPLE_PREVIEWS='1'
pnpm exec vitest run test/unit/breeze-aura.test.ts
```
