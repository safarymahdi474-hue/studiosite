# VUNO — Design direction

## Product mode
Operate: a Persian RTL workspace for a creative agency team. The interface should help people scan project status, move between work areas, and complete administrative tasks without visual friction.

## Visual world
Editorial and tactile, inspired by the visual language of the supplied VUNO agency PDF, not by its copy or portfolio content. The PDF is a style reference only.

- Warm ivory paper surfaces and a quiet, ink-led hierarchy.
- Terracotta is the single brand accent; semantic status colors remain reserved for status.
- Fine rules and restrained borders replace floating glass panels.
- Serif-led display headings where glyph coverage permits; Vazirmatn remains the reliable Persian UI face.
- Large, calm spacing; square or lightly squared corners; no decorative glow, blur, or glass.
- Dark mode is a matte charcoal adaptation of the same system, not a separate visual language.

## Tokens

| Token | Light | Dark |
|---|---|---|
| Background | `#efede6` | `#191815` |
| Surface | `#f8f6f0` | `#24221e` |
| Sidebar | `#f4f1e9` | `#201e1a` |
| Text | `#211f1b` | `#f0ece3` |
| Muted | `#746f65` | `#b1a99b` |
| Rule | `#d8d2c7` | `#454037` |
| Accent | `#a65f48` | `#c17a5e` |

## Interaction principles

- Internal navigation uses Next.js client navigation; do not trigger full document reloads for ordinary section changes.
- Motion is short, interruptible, and functional. No continuous decorative movement or long entrance sequences.
- Honor `prefers-reduced-motion`.
- Keep all existing product workflows, data, permissions, and factual copy intact.
- Dialogs use opaque surfaces and a clear close action.
- Controls must have visible keyboard focus, disabled states, and touch-friendly targets.

## Avoid

Glassmorphism, `backdrop-filter`, blurred surfaces, glowing shadows, animated gradients, excessive rounded pills, nested cards, decorative metric tiles, and slow page transitions.
