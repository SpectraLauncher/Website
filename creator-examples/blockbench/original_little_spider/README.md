# Little Spider

An original Spectra chibi tarantula: a plump abdomen, a broad face, six short bent
walking legs and two front palps. Essential's Baby Tarantula was studied for its
silhouette; none of its geometry, textures or keyframes are included.

Open `original_little_spider.bbmodel` in Blockbench. The model has 23 elements:
16 solid cubes and seven planes for the four eyes and three fur tufts. Each leg
has a hip and knee joint; the two segments overlap slightly at the joint. The
feet stay on the head during the idle animation.

The 128×128 texture uses neutral gray shading on the regions assigned to three
channels: **Fur**, **Legs & palps**, **Eyes**. The eye sprite has its own area in
both `texture.png` and `emissive.png`; fur tufts use alpha cutouts. Outline is
disabled because an inverted hull would surround the transparent tuft pixels.

`tools/lib/original-tarantula.mjs` generates geometry and the pixel atlas.
`tools/lib/head-pet-idle.mjs` authors the 16-second loop: quiet breathing,
head turns, occasional leg adjustments, palp movement and eye blinks.

Regenerate with `node tools/generate-original-collection.mjs original_little_spider`.
After rendering the static previews, use
`node tools/render-head-pet-overview.mjs --idle` to regenerate the smooth GIFs.
