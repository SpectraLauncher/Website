---
name: Spectra Workspace
description: The launcher’s graphite interface, carried into the Spectra website.
colors:
  primary: "#25c8ec"
  primary-text: "#49d3ee"
  active-bg: "#19333c"
  active-border: "#285a68"
  page: "#16181c"
  panel: "#1d2025"
  exhibit: "#202328"
  raised: "#24282e"
  border: "#30363f"
  text: "#e1e5eb"
  text-muted: "#b5bdc9"
  text-highlighted: "#f4f5f7"
  action-bg: "#2a323b"
  action-hover: "#334351"
  navigation: "rgba(29, 32, 37, 0.78)"
typography:
  headline:
    fontFamily: "Inter, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  page-title:
    fontFamily: "Inter, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.3
  section-title:
    fontFamily: "Inter, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Inter, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.7
  action:
    fontFamily: "Inter, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.2
rounded:
  control: "8px"
  panel: "12px"
  filter: "7px"
  navigation: "18px"
spacing:
  compact: "8px"
  related: "12px"
  control: "16px"
  panel: "20px"
  section: "28px"
components:
  action-secondary:
    backgroundColor: "{colors.action-bg}"
    textColor: "{colors.text-highlighted}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  action-secondary-hover:
    backgroundColor: "{colors.action-hover}"
  navigation-active:
    backgroundColor: "{colors.active-bg}"
    textColor: "{colors.primary-text}"
    rounded: "{rounded.filter}"
    padding: "8px 10px"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.panel}"
    padding: "20px"
---

# Design System: Spectra Workspace

## Overview

**Creative North Star: “The launcher, on the web.”**

Spectra uses quiet graphite surfaces, restrained cyan selection and clear task controls. The website shares the launcher’s identity: the cube logo, Inter, flat panels and animated Minecraft characters. English is the interface language.

This system applies to account, administration, content, tools and decoration pages. The existing homepage body retains its established presentation; its global navigation follows the shared website header.

Key characteristics:

- Artifacts lead in galleries; task controls lead in panels.
- Selection is visible through a full border and cyan tint.
- Live 3D previews use actual model, texture and animation files.

## Colors

The palette lifts related graphite tones into foreground panels. Cyan identifies selection, focus and navigational actions. Muted text stays light enough to read on every graphite surface.

**The selection rule.** Use the active background, border and text together. Selection must remain distinguishable without relying on text color alone.

Discover collections use original cosmetic renders in distinct scenes: crown and wings in a teal studio, Stardust over the night landscape, and fox tail with Wisp over daytime terrain. Keep the text clear of the art; smaller layouts simplify secondary characters. These are collection treatments, not replacements for the workspace palette.

## Typography

Inter is served from the existing local regular and semibold font files. Page headings are compact and semibold, with a 24px task title, a 26–28px catalog or product title, and 18px section headings. Body text stays smaller than task headings and uses generous leading for descriptions.

Monocraft remains reserved for Minecraft text previews and tools that reproduce game typography. It is not the workspace interface font. Technical identifiers and hashes may use the existing monospace utilities.

## Layout

The global header floats 16px below the viewport edge with at least 20px of side clearance, up to 1560px wide. On phones it sits 10px from the edges. Workspace headings and sticky category navigation clear the header. Account and administration screens place a narrow navigation column beside a flexible content column. The account frame and gallery grow to 1320px; administration may grow to 1480px. Sidebars use 204px; common panels use 20–24px padding. Desktop actions are 36px high; touch controls retain 44px targets.

On smaller screens, panel navigation becomes a horizontal scrolling row. Settings sections use a second navigation column only when sufficient width is available. Category navigation remains horizontally scrollable and sticky below the global header.

Gallery exhibits use a compact 300px asymmetric composition. Small screens keep the main 210px exhibit and expose the other items in the product grid below. The grid has six columns on wide screens, four or three at intermediate widths, and two on phones. Product lists precede Discover collections so browsing stays within reach. The wardrobe inspector moves below the stage on narrow screens. Keep related controls together, with more separation between independent sections.

## Elevation & Depth

Workspace depth comes from tone and fine full borders. Existing task panels have no decorative blur or ambient glow. Transient dialogs and tooltips may retain Nuxt UI elevation; this does not authorize turning the whole page into glass.

The global header is the explicit exception requested by the user: a 78% opaque graphite surface, 24px backdrop blur with 135% saturation, a complete translucent border and a soft downward shadow. Unsupported browsers receive an opaque graphite fallback.

**The artifact rule.** Light and emissive color belong to the cosmetic inside the 3D scene, rather than a glow painted around its container.

## Shapes

Controls use compact rounded corners; panels use slightly softer corners. Selection uses a complete outline. Small statuses may use pill shapes, while substantial content remains in ordinary panels. The Minecraft models keep their own sharp pixel geometry.

## Components

Buttons name actions and expose disabled, loading, hover and keyboard-focus states. Shared secondary actions use a graphite fill and a fine border. Saving a wardrobe or validating a publication uses the primary action treatment.

Inputs use raised graphite, visible muted placeholders and a cyan focus outline. Decoration colors use the shared UiColorField: a compact swatch opens Nuxt UI ColorPicker in a collision-aware popover, with presets, a validated HEX field and a reset action. The outline control uses Nuxt UI Switch. Upload fields describe the supported files and expose English controls. Detailed image requirements may be disclosed without consuming the whole page header.

Side navigation shares one registry per panel. The current item uses the full active treatment. Account links, creator capabilities and staff roles determine which destinations are offered; their server guards remain authoritative.

Catalog exhibits and product thumbnails use the website's existing CPU skin renderer. Render original decoration geometry and textures on posed characters, with the shared studio lighting preset, emissive textures and soft projected ground shadows. Render PNGs on the server, cache by immutable bundle hash, and check publication visibility before returning even a cached image. Fit and trim the complete character, decoration and shadow. Centre the character and decoration foreground independently of the shadow: retain symmetric transparent space around that centre so one-sided shadows cannot shift the subject. Catalog shadows are short and soft to keep the figure at a consistent useful scale. Use a rear angle for wings and tails, and two angles for the main exhibit. These are product renders, never crops from a mockup.

Detail pages and the private fitting room retain live WebGL scenes. Model rotation and walking are stage controls; colors, styles, outline and position come from each decoration's declared options, in a configurator beside the stage, and every control changes the model. Putting a decoration on presents it once: the camera, the player's reaction and the decoration's own clip move independently, and a drag hands the camera back to the user. Prefer automatic framing over clipped cosmetics. Replacing or removing a decoration releases its old meshes and particles. Offscreen previews pause; reduced-motion preferences stop automatic animation. Keep a readable error state when a 3D preview cannot load.

MakotoPD is the default catalog character, with the original Slim model. New publications may select another Minecraft username as their catalog player; save that skin with the immutable decoration bundle. Detail pages expose a compact username field, **Load skin**, the currently shown name and **Reset** beside the live scene. Keep the previous preview visible until the requested skin has loaded, and make lookup errors readable. Visitor changes apply only to that preview. The private wardrobe uses the signed-in player's linked skin.

The wardrobe shelf reuses catalog PNG renders, leaving a single live WebGL scene for the fitting room as the catalog grows. Arms is a separate slot: replacing an arm decoration removes the previous one. Custom items name the website-only availability boundary in detail and wardrobe copy.

The catalog header reuses the existing Minecraft landscape at /bg.webp, fading into the page without adding a tall hero. Exhibits and product cards use slightly translucent graphite fills (84–86% opacity), as requested; task panels stay opaque. Product cards expose the name, category, price and a route to detail or try-on. A free item says “Free.” Animation placeholders state that the feature is coming, rather than presenting unavailable products as purchasable.

Page transitions use a short opacity change. Respect reduced motion. Do not scatter ornamental entrance animations through task screens.

## Do's and Don'ts

- Do reuse the same palette, navigation and control states across non-homepage pages.
- Do render the original cosmetic assets and make category and collection navigation work.
- Do keep loading, empty, error, conflict and successful-save states readable.
- Do keep interface copy in English and make the purpose of each control explicit.
- Don’t replace interactive cosmetic previews with cropped mockup artwork.
- Don’t use decorative glass, gradient headings, emoji icons or one-sided selection stripes in workspace screens.
- Don’t turn account or administrative tasks into promotional hero layouts.
