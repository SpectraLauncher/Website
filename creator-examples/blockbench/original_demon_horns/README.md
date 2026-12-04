# Demon Horns

Two angled cutout horn profiles, split into disjoint body and tip masks.

Open `original_demon_horns.bbmodel` in Blockbench. The complete pair has
0 solid elements and 4 flat elements. It stays rigid on the player's head;
the four-second identity clip preserves the common export format without making
solid horns wobble. Outline is disabled for the cutout silhouettes.

The original sprite grids are 9×14 pixels.
They use only four grayscale values (128, 168, 208, 248) and sharp alpha. The
128×128 atlas also includes MakotoPD as an editing reference. Keep the
`color_0_` and `color_1_` prefixes for independent body and tip colors.
The two masks have disjoint opaque texels; avoid painting over both masks
at the same position, which would produce overlapping surfaces.

`tools/lib/horn-antler-art.mjs` authors the silhouette, flat shading and
attachments. Essential's DEMON_HORNS was studied for construction and
proportions. No reference geometry, texture pixels or animation keys are included.

Regenerate with `node tools/generate-original-collection.mjs original_demon_horns`.
Inspect attachment angles with
`node tools/render-decoration-turnaround.mjs original_demon_horns --head`.
