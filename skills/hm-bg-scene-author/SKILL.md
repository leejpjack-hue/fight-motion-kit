---
name: hm-bg-scene-author
description: Stamp single or multi-location backgrounds, crops, show-clock pans, and running scroll presets into a show or .motion.json. Hands off to the composer BACKGROUND panel for human tweaks.
---

## Quick Usage
- **Single-scene pan/scroll:** `node skills/hm-bg-scene-author/scripts/author.cjs --project <in.json> --out <out.motion.json> --place "rooftop" --preset pan_right --amount 0.4 [--replace] [--format show|project]`
- **Running loop preset:** `node skills/hm-bg-scene-author/scripts/author.cjs --project <in.json> --out <out.motion.json> --run-preset full_sprint [--speed-px-s 900] [--stride-bob 6,2.8] [--replace] [--format show|project]`
- **Multi-location phases (`bg.locations[]`):** repeat `--location id=p1,src=assets/.../bg1.png,t0=0,t1=10,preset=scroll_left,speed-px-s=600` with `--replace --format show` to pipe straight into `build-project.cjs --show`.
- **MCP equivalent:** `hm_show_patch` ops `set_bg_motion` and `set_bg_locations`.

## Rules
- Pair active `bg` motion (`scroll_*`, `pan_*`, `locations[]`) with transparent `parts[]` / `strip` plates (or `bg.key_white: true`) so opaque `full` plates do not cover the background.
- Character cameras stay unchanged.
