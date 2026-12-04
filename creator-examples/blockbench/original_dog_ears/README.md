# Dog Ears

Folded cutout puppy ears with flaps turned forward toward the face. Each flap hinge lies on the top edge of its upright panel, with opaque texels on both sides of the seam.

The complete pair has 0 solid elements and 8 flat elements. The sprite
grids are 6×5 and 6×3 pixels with four grayscale shades (128, 168, 208, 248).
The larger 128×128 atlas also contains MakotoPD as an editing reference.

Open `original_dog_ears.bbmodel` in Blockbench. Both ears attach to the player
head and have independent 16-second idle twitches. Keep the `color_0_` and
`color_1_` prefixes for the Fur and Inner ears controls. Front mask opacity must
remain disjoint to avoid overlapping surfaces. Outline is disabled for cutouts.

`tools/lib/character-ears.mjs` contains the original art and geometry.
Essential's DOG_EARS was viewed for proportions and construction only.
No reference geometry, texture pixels or animation keys are redistributed.

Regenerate with `node tools/generate-original-collection.mjs original_dog_ears`.
Inspect the attachment with
`node tools/render-decoration-turnaround.mjs original_dog_ears --head`.
