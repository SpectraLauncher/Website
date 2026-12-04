# Kitsune Ears

An original Spectra hybrid accessory, inspired by the construction of Essential's
Kitsune Ears. The front silhouette and fur detail are drawn on cutout planes; two
simple backing volumes per ear supply depth. The pair has eight elements:
four solid cubes and four flat masks. It does not extrude every texture row.

Open `original_kitsune_ears.bbmodel` in Blockbench. Both ears attach to the player
head and have independent 16-second idle twitches. Keep the `color_0_` and
`color_1_` group prefixes so the configurator can recolor fur and inner ears.
The front masks use disjoint alpha regions at the same depth; do not make their
opaque areas overlap. Outline is disabled because it would outline the rectangular
geometry rather than the visible fur silhouette.

The neutral 128×128 pixel atlas, silhouette, backing UV masks and idle are
authored in `tools/lib/hybrid-animal-ears.mjs`. Essential geometry, texture
pixels and animation keys are not included. The reference was used to study
proportions and the combination of flat detail with low-poly depth.

Regenerate with `node tools/generate-original-collection.mjs original_kitsune_ears`.
After rendering static previews, use
`node tools/render-head-pet-overview.mjs --ears --idle` for the close-up GIFs.
