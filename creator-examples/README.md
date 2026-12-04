# Spectra creator examples

Start with [the Polish Blockbench guide](blockbench/START-TUTAJ.md).

The pack contains thirty-seven editable projects, two alternate Classic-arm projects,
Bedrock exports, PNG textures, optional emissive textures, animation GIFs and two
Snowstorm particle emitters. `blockbench/PREVIEW.png` shows the examples on
MakotoPD. These are authoring examples, not newly distributed launcher items.

Two additional [native cape examples](capes/README.md) include Spectra's HD cape
and a configurable cape with seven designs and client-side photo cropping.

`blockbench/CHRISTMAS.png` and `blockbench/ARCANA.png` show the twelve collection
models. Their construction, neutral material shading and variants are explained
in [the Christmas and Arcana guide](blockbench/SWIETA-I-ARCANA.md).

Regenerate projects with `node tools/generate-creator-examples.mjs`; the guide
also explains rendering the previews and validating the exports.

`blockbench/BLUB-AND-CLOAK.png` shows four Blub decorations and the animated cape
overlay. [Their guide](blockbench/BLUB-I-OGNISTA-PELERYNA.md) explains the Blub
resource-pack adaptation, cape binding, stepped flame frames and world-space follower.

[Breeze aura](blockbench/breeze_aura/README.md) adds two counter-rotating wind
layers, independent color channels and an editable ten-cube authoring project.
Its 15-frame flipbook fits the existing cosmetic format without engine changes.

## Original accessory collection

The additional 97 projects in `blockbench/original_*/` are Spectra
interpretations of the requested motifs and documented vanilla Minecraft adaptations. Their silhouettes, attachments and
effect behavior were reviewed against the locally downloaded Essential catalog;
Essential geometry, texture and animation files are not included in the exports.

`original-previews/` contains ten contact sheets. Each project contains an editable
`.bbmodel`, a ready-to-validate `.spectra-cosmetic`, Bedrock exports, neutral shaded
textures, an emissive mask, named tint channels and a preview on MakotoPD.
Arm projects also include a Classic-width version. `Jasper hat` was matched to
Essential's **Jester Hat**; its stable project ID remains `original_jasper_hat`.

The 16 native particle projects have their actual upload files in `particle/`.
Their Blockbench geometry is an authoring illustration; particle behavior is
defined by `particle.json`. Their preview PNGs and GIFs render the native emitter.
Bee Friends is a model aura with four orbiting bees and independently moving
wings. Flame fists, feet and eyes use stepped texture frames on limb-bound planes.

New slots allow hats, ears, face accessories, head pets and shoes to be equipped
independently. Headless and Enderman Takeover hide both vanilla head skin layers
while keeping attached accessories. They require Spectra Cosmetics **0.7.1**.
Sprite wings, tails and flame effects disable the inverted-hull outline.

The initial collection was rejected for visual quality. Eight wings, all twelve
head pets, all twelve ear accessories and six face accessories have since been rebuilt;
the other 59 originals remain `draft: true` and are skipped by the
importer. `original-collection-progress.json` records every item's state and
whether its reference uses solid geometry, planes or emitters.

Mixed Angel Wings uses the approved painted texture on flat, articulated panels.
The remaining wings use separate painted material masks, retaining their shading
when recolored. Source images and exact built-in imagegen prompts are under each
`source-overrides/original_*_wings/` directory. Normalize these images with
`node tools/prepare-painted-wings.mjs`; the original source images are preserved.
The material atlas has crisp alpha-tested boundaries and separate tint regions.

Mech Wings defaults to a volumetric 3D structure with motors, articulated knuckles
and eight powered fingers. Its **2D** style is an additional painted variant.
In Blockbench, `mech_3d` is visible initially and `mech_2d` is hidden; the launcher
and website select them through `variants.json`. Models whose references are 3D
must keep a 3D default rather than being replaced by billboards.
For hybrid references, retain the hybrid approach: flat fur, feather or other
cutout details can sit on a few simple backing volumes. Do not force their
silhouettes into stacks of progressively smaller cubes.

Baby Chicken adapts Minecraft 26.2's vanilla temperate chick: the exact 16×16
texture, one four-pixel body cube, a beak, flat wings and thin legs. Its eight
elements keep the Minecraft silhouette; there are no extra eye meshes or bevels.
Its resting pose lowers the body and tucks the legs beneath it.
It uses fixed texture colors, with no tint channels. The original texture and
model provenance are in `source-overrides/original_baby_chicken/`.

Axolotl, Cat, Baby Fox and Baby Wolf also use Minecraft 26.2's compact baby
models and original 32×32 atlases. Each has only 10–11 elements, fixed pixel
colors and a gentle idle. Their per-project provenance records the source model
class and texture hashes. Cat, Baby Fox and Baby Wolf use authored sitting poses
with folded hind legs and planted front paws; the raw vanilla models remain
unchanged in the source folders. Their exports are checked against the nested
posed transforms, including rotated leg and tail joints.

Little Spider is an original chibi tarantula, inspired by the compact silhouette
of Essential's pet. Its 23 elements include a plump abdomen, six articulated bent
legs, two front palps, four luminous eyes and three cutout fur tufts. The three
color channels control fur, limbs and eyes. Its geometry and pixel textures are
authored in `tools/lib/original-tarantula.mjs`; it no longer uses the vanilla
Minecraft spider model or texture. See its project README for editing notes.
Baby Slime has five elements; Baby Sulfur Cube has two. Both retain every source
alpha level, including the sulfur cube's separate inner and outer atlases.
Their geometry description sets `spectra_translucent: true`, which requires
Spectra Cosmetics **0.7.2**. The live website and launcher previews use the same
blended material mode; ordinary models keep the existing cutout mode.

Little Endy, Raven, Raccoon and Duck are original low-poly designs with 8–12
elements each. Details use dedicated pixel UVs, grayscale tint regions and fixed
colors for beaks or feet. Raccoon's tail has three connected joints, Endy's eyes
are emissive, and all four have restrained looping idle motion. There are no
beveled duplicate cubes. `head-turnaround.png` shows attachment close-ups;
regenerate one with `node tools/render-decoration-turnaround.mjs <id> --head`.

All twelve head pets rest on the player's head. Little Endy sits with its legs
forward, birds tuck their feet beneath their bodies, and Raccoon sits on its
haunches with a curled tail. `tools/lib/head-pet-poses.mjs` contains the authored
vanilla-pet pose adjustments; `head-pet-idle.mjs` supplies 16-second idle loops.
The loops combine quiet breathing, held glances, occasional ear/wing movements,
tail motion and eye blinks where the model has separate eyes. Their seams are
continuous and their contact with the head is checked at gesture extrema.
Generate smooth 20-fps close-up GIFs with a fixed camera using
`node tools/render-head-pet-overview.mjs --idle`. The motion is authored by
Spectra; Essential's downloaded clips were studied for behavior, not copied.

Kitsune Ears, Fox Ears and Cat Ears use hybrid construction: a hand-authored
cutout front profile and two simple backing volumes per ear. The front fur and
inner-ear masks are disjoint, with separate tint channels. Each complete pair
has four solid cubes and four flat elements, rather than a stack of tapered
blocks. The inverted-hull outline is disabled for these cutout profiles.
`tools/lib/hybrid-animal-ears.mjs` contains the original pixel silhouettes,
backing dimensions and quiet 16-second twitch animations. The three species
differ in size, splay, palette and markings. Regenerate their close-up sheet and
smooth GIFs with `node tools/render-head-pet-overview.mjs --ears --idle`.
`original-previews/ears-closeup.png` shows only the rebuilt ears.

Demon Horns and Deer Antlers follow their references' planar construction.
Demon Horns use two angled profiles; Deer Antlers use two intersecting profiles
per side, joined at a shared opaque texel and rotation pivot. Gothic Horns have
two rear curls, two forward spikes and six small solid backing elements.
Each profile is split into disjoint horn and tip masks for independent tints;
all three disable the inverted-hull outline and remain rigid on the head.

Their art deliberately uses large pixels and just four grayscale shades, in
response to the request for a less realistic Minecraft style. The sprite grids
are 9×14 for Demon Horns, 12×14 and 6×13 for Gothic Horns, and 8×15 plus 12×12 for
Deer Antlers. The model sizes are unchanged by the reduced texture resolution.
The 128×128 export atlas also holds the editing skin reference; it does not mean
that each horn is painted at 128×128. Their original silhouettes, shading and
attachments live in `tools/lib/horn-antler-art.mjs`.
`original-previews/horns-closeup.png` shows this batch.

Wolf Ears and Bunny Ears use coarse front masks over four and two solid backing
elements respectively. Deer Ears use front fur/inner masks and a plain fur back
on each side, without solid geometry. Their grids are 7×10, 5×16 and 9×6, with
four grayscale shades. All three have independent 16-second idle twitches,
separate fur/inner tint channels and no inverted-hull outline. Their roots are
set inside the head and their splay is restrained; Bunny Ears sit an additional
one model unit lower after attachment review. They are authored alongside the
earlier pairs in `tools/lib/hybrid-animal-ears.mjs`.
`original-previews/woodland-ears-closeup.png` shows the three pairs.

Elf Ears use short triangular cutout profiles over two small root volumes,
with a broad attached base, a lower lobe and independently tinted inner folds.
Dog Ears use folded cutout panels whose hinges sit exactly on the upright
panels' top edges and fold forward toward the face. Panda Ears use rounded
front/back cutouts without solid geometry. Their sprite grids are 8×10,
6×5 plus 6×3, and 7×7 respectively,
with four grayscale shades, two tint channels and 16-second idle motion.
`tools/lib/character-ears.mjs` authors Elf and Dog Ears; Panda Ears share the
hybrid-ear authoring helper. `original-previews/character-ears-closeup.png`
shows these final three pairs. The ear GIF renderer measures the entire motion
loop before drawing, keeping its camera fixed even for tall or wide accessories.

Wheat in Mouth uses two disjoint cutout masks on a single planar profile, with a
16×5 sprite grid and a 16-second sway around a fixed mouth anchor. Summer Shades
and Nerdy Glasses each use one masked shell plus one front tint mask, with an
18×6 front grid. Their temples sit outside the head's hat layer, and there is no
back strap. Summer lenses are opaque blue with a coarse pixel glint; Nerdy Glasses
leave the eye holes open and have a contrasting bridge. The four-shade grayscale
art and construction are authored in `tools/lib/face-accessories.mjs`.
All three disable the inverted-hull outline. Generate their close-up sheet and
GIFs using `node tools/render-head-pet-overview.mjs --face --idle`.
`original-previews/face-closeup.png` shows the rebuilt face accessories.

Gas Mask uses four solid elements: a cutout strap carrier, a central respirator
and two angled square filters. Vent details are painted on 4×4 face tiles; the
head straps use 8×8 tiles, with both eye openings left clear. Rubber and filters
have independent tints. Wide Glowing Eyes and Tall Glowing Eyes each use two
disjoint 8×8 facial masks with four visible texels: two 2×1 lights or two 1×2
lights. They sit just above the skin and below the outer hat layer, and use
separate Glow/Core colors with matching emissive masks. Their light shapes stay
fixed while the head moves. All three are authored in
`tools/lib/mask-and-glowing-eyes.mjs` and disable the inverted-hull outline.
`original-previews/mask-and-eyes-closeup.png` shows this batch. The unit checks
also compare actual CPU renders with and without the eye emissive texture.

The collection has passed bundle/UV/animation checks and CPU render review; it has
not been play-tested as a complete 97-item outfit catalog in Minecraft.

Regenerate only this collection with `node tools/generate-original-collection.mjs`.
Render the source previews with `SPECTRA_EXAMPLE_PREVIEWS=1 pnpm exec vitest run
test/unit/creator-examples.test.ts -t original_`, then run
`node tools/original-collection-overviews.mjs` to refresh the contact sheets.
