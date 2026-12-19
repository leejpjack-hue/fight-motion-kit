---
name: html-motion-composer
description: Create, enhance, or extend editable multi-layer fight videos in fight-motion-kit using separate backgrounds, transparent animated character parts/strips, foreground props, timed clips, camera moves, parametric & Wave1 FX, cuts, captions, and offline HTML exports. Always run the local Frame-QA loop (lint, peek, claim) after structural edits.
---

## Default Multi-Layer Rule
Prefer separate `show.bg` (pan/scroll/locations) + transparent `parts[]` or playable `strip` + `show.fg.props` (breakable / `pass_by`) over opaque `full` plates whenever motion or separate layer editing is requested.

## Pipeline Order
`BG` (`hm-bg-scene-author`) → `CHAR` (`prep-cutouts.cjs` / `parts[]` / `strip`) → `FG` (`hm-fg-layer-author`) → `FX` & `CUT` (`hm-compose-fx-impact`) → `BUILD` → `QA` (`frame-qa.cjs`)

## Preferred Tools (MCP + CLI, Strictly Local)
- **MCP (`npm run mcp`):** `hm_catalog_list`, `hm_show_inspect`, `hm_show_validate`, `hm_show_patch` (`set_bg_locations`, `set_bg_motion`, `upsert_fg_prop`, `set_fg_cam`, `set_clip_camera`, `set_clip_cut`, `add_clip_fx`, `set_mood`, `apply_motion_density`), `hm_export_editable_html`.
- **Cutout Slicer & White-Keyer:** `node skills/html-motion-composer/scripts/prep-cutouts.cjs --spec <spec.json> --out-dir <dir>`
- **Build & Emit Editable HTML:** `node skills/html-motion-composer/scripts/build-project.cjs --repo . --show <show.json> --out <out.motion.json> --emit-html <out.html>`
- **Frame-QA Loop:** `node skills/html-motion-composer/scripts/frame-qa.cjs lint|peek|claim --repo . --show <show.json>`

## Guardrails
Never edit `public/shows/daiyu-wang-five-seconds.json`, never invent photo overlays (`dust`/`fire`/`light`/`pink_slash`), and keep voice / `#41` SFX on HOLD.
