# Elf Ears

Short triangular ear profiles with a broad attached base, a small lower lobe
and a pink inner fold. Each ear has one small backing volume at its root.
The pair has two solid elements and four disjoint cutout masks.

The sprite grid is 8×10, with four grayscale shades (128, 168, 208, 248).
The 128×128 atlas also contains MakotoPD as an editing reference. Keep the
`color_0_` and `color_1_` prefixes for the Skin and Inner ear controls.
The profile itself supplies the pointed silhouette; do not stretch the root
volume into a long rectangular spike. Outline is disabled for the cutouts.

Both roots sit inside the head and have a restrained 16-second idle twitch.
Open `original_elf_ears.bbmodel` in Blockbench.
`tools/lib/character-ears.mjs` contains the original art and geometry.
Essential's ELF_EARS was viewed for proportions and construction only. No
reference geometry, texture pixels or animation keys are redistributed.

Regenerate with `node tools/generate-original-collection.mjs original_elf_ears`.
Inspect with `node tools/render-decoration-turnaround.mjs original_elf_ears --head`.
