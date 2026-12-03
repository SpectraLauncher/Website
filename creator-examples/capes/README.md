# Native capes

Two separate catalog decorations use the player's native cape joint:

- **Spectra cape** keeps the supplied `spectra-cloak.png` at its original 352×272 resolution.
- **Custom cape** offers seven supplied Minecraft cape designs and an upload button.

These are native cape textures, not Blockbench models. Upload `texture.png` and
`cape.json` from one example folder in the creator studio, with category **Capes**.
The first preset is the catalog render and default selection. The files retain
the original images provided in `C:/Users/Patryk/Desktop/cloaks`.

Regenerate without modifying the source folder:

```powershell
node tools/prepare-native-capes.mjs 'C:\Users\Patryk\Desktop\cloaks'
```

The local importer accepts `spectra_cape` and `custom_cape` alongside the
Blockbench examples. Set `SPECTRA_CREATOR_DATABASE_URL` to the isolated local
database and pass its administrator name to `tools/import-creator-examples.mjs`.

## Personal images

Choosing a file, cropping and pressing **Use this image** happen in the browser.
No source photograph is uploaded. An unsaved cropped PNG can temporarily stay
in the tab's session storage so it survives the sign-in flow.

**Save outfit** uploads that cropped cape texture to
`POST /api/catalog/decorations/capes`, then saves its SHA-512 reference in the
outfit. A successful upload clears the temporary session-storage copy. The server
keeps the PNG in R2 at:

```
users/<encoded-user-id>/capes/<sha512>.png
```

`cosmetic_cape_upload` contains only the owner, hash, R2 object key, dimensions
and timestamp. The common `stored_image` registry tracks ownership for cleanup.
There is no image-byte column or database fallback. Missing R2 configuration
returns a clear upload error instead of silently saving somewhere else.

The authenticated image endpoint reads R2 only after checking ownership, and
both it and the stored object use private/no-store caching. New wardrobe saves
reject image hashes that do not belong to the signed-in user.

Both self-service closure and administrator account deletion remove the user's
cape objects. The image registry survives the user row long enough for the orphan
sweep to retry failed R2 deletions. The existing job worker also queues an hourly
sweep restricted to cape files of deleted accounts; a failed object deletion
is retained and reported for retry. This does not schedule the general image sweep.

## Crop and HD support

PNG, JPG and WebP source images up to 10 MB can be framed at **10:16**. Move the
image by dragging or with the arrow keys, and use the Zoom control. Only the
visible back is selected; the atlas generator also fills the inside and thin
edges. The largest visible face is **640×1024**, in a **1408×1088** PNG atlas.
Smaller sources retain a proportionate resolution instead of being forced to
64 pixels. Stored cape PNGs are limited to 4 MB.

The **Capes** slot is independent of **Cape overlays**, so either cape can wear
the fire or festive-light overlay. These catalog additions currently work on the
website; distribution of new uploaded cosmetics to the launcher remains separate.

## Verification

- The crop tests cover landscape/portrait bounds, 10:16 proportions, HD output,
  orientation of the back and edge strips, exact original presets and invalid images.
- HTTP tests cover closed-catalog guards, signed-in ownership, R2 object keys,
  private caching, image errors, presets, outfit saves and use alongside overlays.
- Draft tests verify that choosing/applying a crop makes no request and that only
  the outfit save uploads it. They cover sign-in continuity and upload retries.
- Account tests cover self-service and administrator deletion, failed storage
  deletion, retained cleanup records and restriction of the periodic job to exact
  cape paths of deleted accounts. R2 is mocked; no real account or cloud object
  was deleted for these tests.
- The running local server returned 44 distinct catalog items, eight original
  preset PNGs, both native renders and the server-rendered custom design controls.
  The Spectra render was inspected, and the six affected Vue components compiled.
- The complete Windows-compatible suite passed 1492 tests. Six existing Linux
  installer tests were excluded; 142 conditional cases remain skipped and one TODO.

UI verification used compilation, server-rendered output and domain tests. Mouse
and touch interaction were not exercised in a browser, following `CLAUDE.md`.
