---
name: hm-compose-fx-impact
description: Stamp Wave1 pixelfx impact hooks, parametric sakuga FX, film motion density (micro_frames), scene mood, and HF-08 / sakuga cut-transition packs onto fight-motion-kit show atoms from CLI or MCP, then hand off to the composer inspector. Not for authoring new FX JS, voice/SFX, or any compose HTTP backend.
---

## Quick Usage
- **Wave1 impact FX:** `node skills/hm-compose-fx-impact/scripts/stamp-wave1-fx.cjs --show <show.json> [--all-action-beats | --atoms 0,2] [--fx impacts/hit-spark|Action|Reaction|Aftermath]`
  - `--all-action-beats` matches: `clash, straight, jab, hook, uppercut, elbow, knee, front_kick, sweep, counter, slash, impact, finish, aerial`.
- **Cut transitions:** `node skills/hm-compose-fx-impact/scripts/stamp-cut-pack.cjs --show <show.json> --all --pack sakuga` (`slash_wipe → whip_cut → zoom_smash`, zero `white_flash`; or `--pack cycle` / `--preset <id>`).
- **Motion density, mood & parametric FX (shared MCP patch engine):**
  `node skills/hm-compose-fx-impact/scripts/stamp-action-density.cjs --show <show.json> --out <out.json> [--profile micro_2f] [--mood dusk_clash] [--fx hit_orange|leg_arc|tornado_spiral|fist_pressure|exposure_warm_crush|speed_lines --atoms 0,2] [--ops <ops.json>]`
- **MCP equivalent:** `hm_show_patch` (`add_clip_fx`, `set_clip_cut`, `apply_motion_density`, `set_mood`).

## Rules
- Never stamp banned photo overlays (`dust`, `fire`, `light`, `pink_slash`).
