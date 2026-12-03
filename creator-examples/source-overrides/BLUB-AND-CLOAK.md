# Blub and cloak adaptations

The four Blub decorations now use `cat.jem` and the blue `cat_jellie.png`
from the user-supplied `Dungeons II Blub.zip`, credited to SR400X & PolloComun.
The original model, texture and archive hash are retained in `blub-resource-pack`.
They replace the earlier geometry and image-sampled texture.

`fire_cloak_overlay` is adapted from the Desktop `fire cloak` folder.
Its neutral `skin-black white.png` supplies eight frames. Source files are read only.

Regenerate with:

```
node tools/adapt-blub-resource-pack.mjs <Dungeons-II-Blub.zip>
node tools/adapt-fire-cloak.mjs <fire-cloak-folder>
node tools/generate-creator-examples.mjs
```

Omit the ZIP argument to regenerate Blub from the saved source. The adapter
normalizes the CEM model's feet, converts its coordinate system, and bakes the
source ear, bobbing, squash and alternating-leg expressions into finite loops.
The adapter uses the existing Molang interpreter and never executes source
expressions as JavaScript. Cat-specific water, attack and sitting states are
excluded from the cosmetic idle and walking clips.

The original 64×32 texture is copied texel for texel into the atlas. Blub is an
intentional exception to the neutral-mask examples: its white-default `Tint`
channel preserves all original hues and can optionally multiply them by a tint.
Eyes are painted on the body, without overlapping face planes. `blub_body`
avoids the reserved player-body binding. The MakotoPD reference has separate UVs.

The cloak uses stepped, non-overlapping frame scales and two independently tinted
flame masks. The `cape` joint and `pet` world rig are implemented in the website
renderer. They are not yet added to the released Minecraft runtime. No external
scripts, source-engine physics expressions or extra texture formats are executed.
