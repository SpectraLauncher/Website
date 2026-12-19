Original Spectra Wisp geometry, base texture and emissive texture, retained as
the inputs for `node tools/prepare-wisp.mjs`. The script makes neutral grayscale
atlases in `server/assets/cosmetics/wisp/` and adds a `color_0` tint channel. It
keeps alpha, shading, cube geometry and animation bone names.

Wisp's configurator uses multiplication by the selected color; the saved color
key remains `glow` so existing wardrobes stay valid. Older protocol 1 mods still
receive the original hue instructions for their colored bundled model.

The catalog upgrades published Wisp assets in place to revision 1. Its existing
ID, owner, prices, tags, visibility and wardrobes stay intact. The replacement
gets a new immutable file hash and the previous bundle remains available.
Concurrent updates lock the same project and create one replacement version.

`node tools/render-wisp-preview.mjs` writes a local color comparison to
`creator-examples/builtins/wisp/color-preview.png`.
