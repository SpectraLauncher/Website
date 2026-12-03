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

<!-- impeccable:design-map -->
Name: Spectra Workspace
Colors: primary: primary #25c8ec; neutral: page #16181c; neutral: panel #1d2025; neutral: raised #24282e
Fonts: Inter (headline, page-title, section-title, body, action)
Spacing: compact 8px, related 12px, control 16px, panel 20px, section 28px
Radius: control 8px, panel 12px, filter 7px, navigation 18px
North Star: “The launcher, on the web.”
Rules:
- The selection rule. Use the active background, border and text together.
- The artifact rule. Light and emissive color belong to the cosmetic inside the 3D scene, rather than a glow painted around its container.
Don't:
- Don’t replace interactive cosmetic previews with cropped mockup artwork.
- Don’t use decorative glass, gradient headings, emoji icons or one-sided selection stripes in workspace screens.
- Don’t turn account or administrative tasks into promotional hero layouts.
Do:
- Do reuse the same palette, navigation and control states across non-homepage pages.
- Do render the original cosmetic assets and make category and collection navigation work.
- Do keep loading, empty, error, conflict and successful-save states readable.
- Do keep interface copy in English and make the purpose of each control explicit.
Full: .impeccable/design-full.md (read a section when you need its detail)
