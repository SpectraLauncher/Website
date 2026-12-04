# Gas Mask

Four solid elements: one cutout strap carrier, a central respirator and two angled square filters. Both eye openings remain clear. Vents are painted into coarse face tiles rather than separate geometry.

The model has 4 solid elements and 0 flat elements. The sprite grids
are 8×8 and 4×4 pixels with four available grayscale shades (128, 168, 208, 248).
The 128×128 atlas also contains MakotoPD as an editing reference. Keep the
`color_0_` and `color_1_` prefixes for the Rubber and Filters controls.
Outline is disabled for these cutout surfaces.

Open `original_gas_mask.bbmodel` in Blockbench.
`tools/lib/mask-and-glowing-eyes.mjs` authors the original art and geometry.
Essential's GAS_MASK was viewed for proportions and construction only;
no reference geometry, texture pixels or animation keys are redistributed.

Eye overlays sit just above the skin and below the hat layer. When editing eye
art, keep the same visible pixels in `texture.png` and `emissive.png`.
The light shape stays fixed; the identity clip does not stretch facial features.

Regenerate with `node tools/generate-original-collection.mjs original_gas_mask`.
Inspect with `node tools/render-decoration-turnaround.mjs original_gas_mask --head`.
