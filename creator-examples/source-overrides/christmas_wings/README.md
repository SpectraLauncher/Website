# Christmas wing reference adaptation

Adapted from the user's `Desktop/chris wings/geo.json`, `animation.json` and
128px PNG, using the first model variant. The other three duplicate variants
are excluded. The source files are not changed.

The three connected segments on each side retain their pivots, cube rotations,
inflation and five-second Catmull–Rom idle clip. Adding 23 to authored Y places
the wing hinges at Y=18, below the player's head. Static bauble bones are merged
into their parent segments without moving their cubes; empty unused back-decoration
chains are removed. This leaves 59 bones and 110 cubes within the runtime limits.

Four isolated tint channels separate needles, baubles/bow, snow and fittings.
Foliage UVs keep the source texture's full pixel density. Separate material regions
share a 128px output atlas without overlapping other channels or the reference skin.
Only the little light planes have an emissive mask. Flat leaves use one face per
plane to avoid coplanar faces fighting. The branches, ornaments, bow and bells
retain their original volume.

The default website style hides the centre bow and bells, matching the supplied
wing silhouette. An optional style displays those parts. Automatic outline is
disabled because the foliage includes transparent planes.

Regenerate with `node tools/adapt-christmas-wings-reference.mjs <source-folder>`,
then `node tools/generate-creator-examples.mjs`. The generator's stub declares
the four channel defaults, styles and Christmas/limited metadata.
