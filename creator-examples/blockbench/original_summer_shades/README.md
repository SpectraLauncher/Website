# Summer Shades

A masked shell with close-fitting temples and an opaque blue lens mask. Pixel glints use the same tint channel as the lenses.

The model has 1 solid elements and 1 flat elements. The primary sprite
grid is 18×6 pixels with four grayscale shades (128, 168, 208, 248). The
128×128 atlas also contains MakotoPD as an editing reference. Keep the
`color_0_` and `color_1_` prefixes for the Frame and Lenses controls.
The front tint masks must remain disjoint. Outline is disabled because a hull
would outline the rectangular cutout geometry.

Open `original_summer_shades.bbmodel` in Blockbench.
`tools/lib/face-accessories.mjs` authors the original art and geometry.
Essential's SUMMER_SHADES was viewed for proportions and construction only;
no reference geometry, texture pixels or animation keys are redistributed.

Regenerate with `node tools/generate-original-collection.mjs original_summer_shades`.
Inspect with `node tools/render-decoration-turnaround.mjs original_summer_shades --head`.
Generate a close-up GIF with
`node tools/render-head-pet-overview.mjs --face --idle original_summer_shades`.
