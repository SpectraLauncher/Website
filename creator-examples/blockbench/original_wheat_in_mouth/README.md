# Wheat in Mouth

A planar sprig split into disjoint straw and grain masks. The 16-second sway rotates around its mouth anchor, which does not translate.

The model has 0 solid elements and 2 flat elements. The primary sprite
grid is 16×5 pixels with four grayscale shades (128, 168, 208, 248). The
128×128 atlas also contains MakotoPD as an editing reference. Keep the
`color_0_` and `color_1_` prefixes for the Straw and Grains controls.
The front tint masks must remain disjoint. Outline is disabled because a hull
would outline the rectangular cutout geometry.

Open `original_wheat_in_mouth.bbmodel` in Blockbench.
`tools/lib/face-accessories.mjs` authors the original art and geometry.
Essential's WHEAT_IN_MOUTH was viewed for proportions and construction only;
no reference geometry, texture pixels or animation keys are redistributed.

Regenerate with `node tools/generate-original-collection.mjs original_wheat_in_mouth`.
Inspect with `node tools/render-decoration-turnaround.mjs original_wheat_in_mouth --head`.
Generate a close-up GIF with
`node tools/render-head-pet-overview.mjs --face --idle original_wheat_in_mouth`.
