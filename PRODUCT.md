# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Minecraft players using Spectra Launcher, people browsing community content,
approved cosmetic creators, and the administrators operating the platform.
Players manage an account, privacy and connected services; creators publish
their work; administrators review content, manage people and operate services.

## Product Purpose

usespectra.app is the companion platform for Spectra Launcher. It provides
Spectra accounts, launcher sign-in, shared content and community tools. The
requested expansion adds a discoverable decoration catalog, animated 3D
previews and publishing by approved creators and administrators.

## Operating Context

The website and desktop launcher are parts of one product. Account and settings
tasks should feel familiar when moving between them. Public pages and the
account area (wardrobe, settings, public profiles) use the Aero style: a dusk
Minecraft sky, flying players and graphite panels, built from the Aero*
components. The admin panel keeps the Workspace style. Functionality and
existing URLs remain.

## Capabilities and Constraints

- Existing implementation: Nuxt 4, Nitro, PostgreSQL, Tailwind and Nuxt UI.
- Existing account, content, moderation and staff-role systems remain authoritative.
- New decoration publishing is available to approved creators and administrators.
  Creator approval is explicit; it does not confer administrator privileges.
- All decorations start free. Each catalog item still presents its price.
  Paid decoration sales through Paddle are a future phase; no live payment flow
  or credentials are assumed to exist.
- The catalog must accommodate future character animations without presenting
  unsupported animation products as currently available.
- Decoration previews use actual model, texture and animation assets. Existing
  Spectra cosmetics include a crown, wings, a tail, Wisp, an aura and a trail.
- An outline is a rendering option, not a separately invented product.
- Catalog imagery uses the existing website skin-rendering engine, with poses,
  studio lighting and soft ground shadows. Interactive 3D remains in item detail
  and the private fitting room.
- The global navigation floats away from the viewport edges, with a translucent
  graphite surface and backdrop blur, as explicitly requested by the user.
- Preserve existing authentication, accessibility, localization and privacy behavior.
- New server surfaces follow the repository's feature gating and authorization
  conventions. Development does not authorize public deployment or a Git push.

## Brand Commitments

The website's primary interface language is English, including account,
settings, administration, the decoration catalog and publishing. The approved
mockups' Polish labels are replaced with English without changing the layout.
Later user instructions take precedence over the original mockup: visible
categories and Discover collections, studio product renders, and floating navigation.

Spectra's new launcher interface is the visual reference explicitly requested
by the user: clear, tidy, readable and recognizably Spectra. The source reference
is the sibling Mako Launcher project's DESIGN.md and its implemented UI.
The current website's landing page remains intact. Laby's shop is a reference
for browsing decorations and inspecting animated 3D previews, not a source of
artwork or an instruction to copy its identity.

## Evidence on Hand

- The sibling launcher repository supplies the current design system, shared
  visual language and working 3D model/particle preview code.
- The sibling Spectra-Cosmetics repository supplies original bundled cosmetics
  and their Bedrock geometry, animation and texture definitions.
- Existing website routes and tests document account, admin and catalog behavior.
- No sales volume, customer counts or testimonials are established; do not invent them.

## Product Principles

1. Make the same task recognizable across the launcher and the website.
2. Give the player a useful preview before asking them to acquire a decoration.
3. Keep creation, approval and publication states explicit.
4. Keep current free access honest while leaving a clean path to later paid sales.
5. Preserve working flows while simplifying the visual system around them.
