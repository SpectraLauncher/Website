# Festive cape lights

`christmas_cape_lights` is adapted from the user-supplied Desktop `cloak` folder:
`geo.json` and `055684ae-d06e-4d14-abb3-08254fe1f355.png`. Originals are read only.

The source contains three copies of the same seven-lamp geometry. One copy is
retained, with native cape attachment replacing the original engine's physics
wrappers. Its authoring Y=0 hinge becomes Spectra Y=24. The 180° turn places
the lamps on the outer face; the native cape joint supplies pitch and motion.

The transparent cape-shaped shell is only a textured wire. Its slight inflate
keeps it outside the player's actual cape. Socket and glass masks preserve
the original UVs at four pixels per logical UV unit, repacked into isolated
regions of the 128×128 atlas. The reference skin occupies a separate quadrant.
Only glass is emissive. Seven lamp bones have a small four-second sway.

```
node tools/adapt-cape-lights.mjs <source-folder>
node tools/generate-creator-examples.mjs
```
