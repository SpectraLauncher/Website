# Wide Glowing Eyes

Two planar facial masks with four visible texels forming two wide 2×1 eye lights. The glow and core occupy disjoint alpha regions, and every visible texel has a matching emissive texel.

The model has 0 solid elements and 2 flat elements. The sprite grids
are 8×8 pixels with four available grayscale shades (128, 168, 208, 248).
The 128×128 atlas also contains MakotoPD as an editing reference. Keep the
`color_0_` and `color_1_` prefixes for the Glow and Core controls.
Outline is disabled for these cutout surfaces.

Open `original_wide_glowing_eyes.bbmodel` in Blockbench.
`tools/lib/mask-and-glowing-eyes.mjs` authors the original art and geometry.
Essential's WIDE_GLOWING_EYES was viewed for proportions and construction only;
no reference geometry, texture pixels or animation keys are redistributed.

Eye overlays sit just above the skin and below the hat layer. When editing eye
art, keep the same visible pixels in `texture.png` and `emissive.png`.
The light shape stays fixed; the identity clip does not stretch facial features.

Regenerate with `node tools/generate-original-collection.mjs original_wide_glowing_eyes`.
Inspect with `node tools/render-decoration-turnaround.mjs original_wide_glowing_eyes --head`.
