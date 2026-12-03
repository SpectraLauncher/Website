# Source adaptation

`source/geo.json`, `source/animation.txt` and `source/wind.png` are unchanged copies
of the three files supplied in `Desktop/breeze`. The animation contains two
identical concatenated JSON documents; the adapter verifies both and reads one.
The proprietary `anim_time_update` string is replaced with an explicit looping
Spectra idle clip.

Run `node tools/adapt-breeze-aura.mjs` to regenerate the complete example and its
manifest entry. To replace the source files, pass the source directory as the
first argument. See the Blockbench example's README for the atlas, frame rate,
color channels, and authoring instructions.
