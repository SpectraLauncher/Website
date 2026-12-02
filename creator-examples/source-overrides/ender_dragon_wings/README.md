# Dragon reference adaptation

The user supplied `Desktop/smok/geo.json`, `animaion.json` and a 128px texture.
This adaptation retains the first model variant's geometry and five-second
animation. The spectral, rainbow and other duplicate variants are excluded.

The body attachment adds 24 to authored Y coordinates; pivots, cube rotations,
segment hierarchy and animation phases stay together. The original mount scale
is retained on a child bone, so it does not scale the player. Its UVs are converted
from box coordinates into separate neutral regions for bones, membranes and claws.
The reference skin is kept outside those regions.

Regenerate this adaptation with `node tools/adapt-dragon-reference.mjs <folder>`
from the repository root, then run `node tools/generate-creator-examples.mjs`.
The original Desktop files are not modified. These committed overrides take
precedence over the general example generator.
