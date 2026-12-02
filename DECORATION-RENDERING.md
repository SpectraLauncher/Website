# Laby preview investigation and Spectra skin-layer corrections

Inspected on 2026-12-02. Primary example:
[Archdevil Wings](https://laby.net/shop/item/1903/archdevil-wings).
The shop item is `1903`; its cosmetic definition and model are `1924`.

## Observed customization

The live item page offers **Default**, **No Outlines** and **Rainbow**, plus three
color controls. Selecting cyan in Color 3 visibly changes the wing outline to
cyan. Selecting No Outlines removes that treatment. These changes are available
in the anonymous preview.

The [cosmetic registry](https://dl.labymod.net/cosmetics/index.json) declares:

| Field | Archdevil Wings |
| --- | --- |
| Category | `WING` |
| Attachment | `BODY` |
| Position | `BACK` |
| Options | texture variant and three RGB channels |
| Default colors | `9b0f2d`, `2a273a`, `ff0037` |

The [variant registry](https://laby.net/api/v3/items/cosmetics/variants) associates
the three variants with the item's texture option. Its
[model](https://dl.labymod.net/cosmetics/1924/geo.json) separates color groups and
includes expanded, reversed cube geometry in the outline group, along with flat
textured geometry. It is an authored part of this model, rather than a universal
CSS border. Rainbow uses separate model groups.

Side switching is item-specific. For example, the registry defines `side` for
Watch and `shoulder_side` for several shoulder companions. The inspected Archdevil
Wings definition has neither option. The Enchanted Minime page also demonstrates
that another item may offer a player texture and fewer color controls instead.

## Three separate animation responsibilities

The public [shop component](https://laby.net/_next/static/chunks/08f5kz9xexkkl.js)
and [renderer bundle](https://laby.net/_next/static/chunks/2qrri3b6upkoo.js) establish
three independent responsibilities:

1. **Presentation camera.** Back-mounted items transition to yaw 210°, pitch −5°
   and distance 45. The item-page transition lasts 1000 ms, scheduled after
   100 ms. Front-mounted items use yaw 30° instead.
2. **Player reaction.** Equipping an initialized cosmetic asks the player animator
   for a category-named clip. The embedded bank in this inspected release contains
   `idle1` and `wing1`. The wing clip lasts four seconds: local head yaw approaches
   80°, the chest turns about 12.5°, then both return to neutral. Camera movement
   and bone movement together create the look-back presentation. This is not
   evidence that every category currently has its own unique clip.
3. **Cosmetic motion.** The wings have a separate
   [animation file](https://dl.labymod.net/cosmetics/1924/animation.json), with a
   six-second idle clip and a roughly 0.667-second moving clip. Both animate
   twelve wing bones. Their triggers distinguish idle, moving and sneaking states.

The renderer parses side, texture, offset and color values from item options,
then rebuilds the affected cosmetic. Skin outer shells use ordinary geometry:
0.5 units of expansion per side on the head and 0.25 elsewhere. Their translucent
pass disables depth writes, draws after the base and discards alpha below 0.2.
The inspected path does not establish a default voxel skin-layer mode.

## Confirmed Spectra defects and corrections

Two distinct render paths needed corrections:

- **Live WebGL:** the head shell was 8.5³ rather than 9³. All skin shells shared
  one expansion value. The shared `overlayInflate()` helper now distinguishes
  the head from the torso and limbs. Outer meshes also use a separate transparent
  drawing order, disable depth writes and use an alpha cutoff of 0.2.
- **PNG renderer:** semi-transparent texels replaced the base RGB and alpha. A
  blue alpha-128 overlay over opaque red skin incorrectly produced a translucent
  blue pixel. The renderer now collects translucent fragments, orders them by
  depth per pixel, rejects fragments behind opaque surfaces and blends source
  over destination. Shared triangle edges are sampled once.

Render cache namespaces were advanced so cached images use the corrected engine.
UV orientation was preserved: the investigation found no evidence that all skin
faces should be flipped or swapped.

Validation covers classic and slim shell dimensions, transparent holes,
semi-transparent coverage, submission-order independence, opaque occlusion and
quad diagonals and distinct coplanar faces. The complete portable suite passed 1312 tests. Six existing
Linux installer tests require POSIX tools and cannot run in this Windows setup.
The live Slim preview was also inspected from the front, side and back using the
public MakotoPD skin; no browser console errors were observed during that check.
This is not an exhaustive GPU test of every skin and transparency combination.

## Spectra implementation direction

Keep camera framing, the player reaction and the decoration's animation separate.
A back-item presentation can turn the camera, play a short look-back reaction and
return the player to idle while the cosmetic keeps animating.

Customization should be declared per item: named color channels, permitted
variants and supported attachment sides or offsets. Generate controls from those
capabilities. A model without an outline or side-switching rig should not receive
controls that do nothing.

Persist selected values with each equipped cosmetic and validate them against its
definition. Launcher/mod distribution must carry the same validated settings.

Status: the website now declares options per decoration, validates and saves them
with the outfit, and presents decorations with separate camera, reaction and
cosmetic clips (see DECORATIONS.md). The reactions and timings are Spectra's own,
not copies of Laby's clips. Synchronizing options to the launcher, the mod and
other players remains open.

## Evidence and limits

The public preview controls were exercised in the browser; the JavaScript and
JSON above were inspected as inert data. No Laby model or implementation was
added to Spectra. Downloaded research artifacts and their URL/hash manifest are
kept in the task's local working directory.

REA source evidence:
`ev_56a2284eb6440a41250a8091b553143ccb15edb1f606f6e18a7b9e5c304e0d4b`.
Its source selection covers the renderer bundle; the application graph is partial
and does not prove execution of every branch. Findings above are limited to the
specific inspected definitions, methods and reproduced UI changes.

## Catalog framing and collection scenes

Catalog PNGs centre the visible character and decoration, rather than the bounding box of the ground shadow. The renderer caps the shadow pass at alpha 70; foreground pixels above that threshold set the centre, with a fallback for fully faint images. Symmetric padding retains the complete shadow even when the frame needs transparent pixels beyond the original canvas. The catalog uses a shorter projected shadow; other skin renders retain their existing default. Render cache and image URL revision v4 invalidate previous off-centre images. Tests cover centring and preservation of visible pixels for all six built-ins, plus a long-shadow case that needs padding outside the source canvas.

Discover uses the same guarded PNG renders and original models in three collection-specific scenes. Night and daytime terrain reuse public/bg.webp and public/bg-day.webp. Collection art is decorative and has no nested retry button inside its navigation link; unavailable art leaves the title and link usable. Only currently returned catalog items contribute imagery and counts; empty collections are omitted.
