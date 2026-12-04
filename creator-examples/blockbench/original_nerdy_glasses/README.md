# Nerdy Glasses

A masked shell with close-fitting temples, open eye holes and a separate contrasting bridge mask. No transparent glass surface obscures the skin eyes.

The model has 1 solid elements and 1 flat elements. The primary sprite
grid is 18×6 pixels with four grayscale shades (128, 168, 208, 248). The
128×128 atlas also contains MakotoPD as an editing reference. Keep the
`color_0_` and `color_1_` prefixes for the Frame and Bridge controls.
The front tint masks must remain disjoint. Outline is disabled because a hull
would outline the rectangular cutout geometry.

Open `original_nerdy_glasses.bbmodel` in Blockbench.
`tools/lib/face-accessories.mjs` authors the original art and geometry.
Essential's NERDY_GLASSES was viewed for proportions and construction only;
no reference geometry, texture pixels or animation keys are redistributed.

Regenerate with `node tools/generate-original-collection.mjs original_nerdy_glasses`.
Inspect with `node tools/render-decoration-turnaround.mjs original_nerdy_glasses --head`.
Generate a close-up GIF with
`node tools/render-head-pet-overview.mjs --face --idle original_nerdy_glasses`.
