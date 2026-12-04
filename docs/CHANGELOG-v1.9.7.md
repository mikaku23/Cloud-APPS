# Aura Cloud v1.9.7

## Global interaction shape fix
- Removed pressed/active CSS rules that rewrote `border-radius` for liquid controls and the dock create button.
- Removed computed border-radius capture from pointerdown; a nested child with `0px` radius can no longer overwrite the visible parent surface shape.
- Kept tactile feedback through short transform/opacity feedback only.
- Preserved each component's base radius for buttons, links, cards, media items, finance rows, wallets, and navigation controls.
- Updated PWA cache to `cloudin-shell-v20` and versioned CSS/JS asset URLs.

No database or environment-variable changes are required.
