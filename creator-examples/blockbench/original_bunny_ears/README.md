# Bunny Ears

Original coarse pixel art using a 5×16 sprite grid and four grayscale shades.
The pair has 2 solid backing elements and 4 flat masks. Fur and inner
ears have separate color channels; their front alpha masks are disjoint.
Outline is disabled for these cutout profiles.

Open `original_bunny_ears.bbmodel` in Blockbench. Both ears attach to the player
head and have independent 16-second idle twitches. Keep the `color_0_` and
`color_1_` group prefixes when editing. The roots are inset into the head;
Bunny Ears are lowered by one additional model unit after attachment review.

`tools/lib/hybrid-animal-ears.mjs` authors the silhouette, grayscale atlas,
backing geometry and motion. Essential's BUNNY_EARS was viewed for proportions
and construction only. No reference geometry, texture pixels or animation keys
are redistributed.

Regenerate with `node tools/generate-original-collection.mjs original_bunny_ears`.
Use `node tools/render-head-pet-overview.mjs --ears --idle original_bunny_ears`
for a smooth close-up GIF.
