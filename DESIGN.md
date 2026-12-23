# VUNO — Design System

## Product mode

Operate: a Persian RTL workspace for a creative agency team. The UI is a working tool, so scanability, predictable controls, and uninterrupted task flow outrank spectacle.

## Direction

A tactile editorial workspace derived from the user's VUNO PDF reference: warm paper, dark ink, thin rules, disciplined whitespace, and a restrained rust accent. The reference contributes visual language only; no PDF copy or portfolio content is reused.

## Typography

- **Zain** is the primary interface family: navigation, body, forms, labels, buttons, tables, metadata, and numeric data.
- **Mawzoon** is reserved for page titles, section headings, the dashboard's main title, and selected high-level headings.
- **MF Sadu** is a per-glyph fallback because the supplied Zain and Mawzoon fonts do not contain every Persian code point.
- Fonts are self-hosted in `public/fonts`; no Google Fonts runtime/build dependency.
- Body text targets 15px with comfortable line height; controls and dense table metadata remain legible at compact sizes.

## Color tokens

| Token | Light | Dark |
|---|---|---|
| Background | `#eeeae2` | `#191815` |
| Surface | `#f8f5ef` | `#24211d` |
| Solid control surface | `#fbf9f4` | `#29251f` |
| Sidebar | `#eae5dc` | `#201d19` |
| Text | `#211f1b` | `#f1ece3` |
| Muted | `#70695f` | `#b4aa9a` |
| Rule | `#d7d0c5` | `#464035` |
| Soft surface | `#e7e0d6` | `#302b24` |
| Accent | `#9f5b43` | `#c17b5e` |

Status colors remain semantic and separate from the brand accent.

## Shape and material

- Opaque, matte surfaces; no glass, backdrop blur, decorative glow, or animated gradients.
- Thin full borders and hairline separators; generally 3–5px corners.
- Elevation is reserved for dialogs and transient notices. Routine panels use borders and spacing.
- A single dark editorial hero anchors the dashboard; the remaining workspace remains quiet and task-focused.

## Motion and navigation

- Keep the dynamic section layout and `Workspace` mounted across section changes.
- Route content changes use a restrained 180ms arrival (small 2px translation and near-imperceptible opacity adjustment); the shell, background, and fetched data remain in place.
- No full-page white fade, decorative scroll choreography, or long loading sequence.
- Controls use short 150ms feedback transitions.
- Honor `prefers-reduced-motion`; remove spatial entrance motion while preserving clear state feedback.

## Scrolltide application

Scrolltide's repository is aimed at scroll-led showcase/marketing experiences. VUNO's authenticated dashboard is an Operate surface, so full scroll films, parallax layers, and WebGL effects would slow routine work. Use the principle of purposeful, checkpointed motion only; reserve richer scroll storytelling for a future public-facing showcase page if one is added.

## Responsive behavior

- Desktop retains the fixed right-side navigation and dense working area.
- At tablet/mobile widths, the sidebar becomes an off-canvas drawer and content columns collapse structurally.
- Keep forms, dialogs, tables, and action targets usable without horizontal page overflow.

## Non-goals

Do not change product copy, data models, permissions, calculations, API behavior, or PDF-derived content. Do not add motion or visual effects solely to make the interface feel animated.
