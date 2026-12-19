---
name: hm-fg-layer-author
description: Stamp foreground props, independent FG camera parallax, pass-by loops, and break timing onto a fight-motion-kit show (.motion.json / show JSON) from a typed prop list or scene brief. Hands off to the composer FOREGROUND panel for human edits. Not for voice, SFX, new FX art, or any compose HTTP backend.
---

## Quick Usage
- **Author FG props & break timing:** `node skills/hm-fg-layer-author/scripts/author.cjs --project <in.json> --out <out.motion.json> --brief <fg-brief.json>`
- **MCP equivalent:** `hm_show_patch` ops `upsert_fg_prop` and `set_fg_cam`.

## Layer Capabilities
- **Breakable props:** `slot: "prop"`, `effect: { type: "break", t, broken_src }` (cracks or swaps to transparent broken PNG/WebP at `t`).
- **Pass-by parallax props:** `pass_by: { enabled: true, dir: "left"|"right"|"up"|"down", parallax_mult: 1.8, spacing_px: 1800, blur: 0.35 }`.
- **Foreground camera:** independent of BG crop-pan and character camera (`parallax` default `0.45`, `static`, `pan_*`, `push_in`, `pull_out`).
