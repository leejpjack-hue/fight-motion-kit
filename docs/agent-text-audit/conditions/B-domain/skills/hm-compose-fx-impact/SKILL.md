---
name: hm-compose-fx-impact
description: Stamp Wave1 pixelfx impact FX hooks (impacts/hit-spark and 11 other shipped ids) onto the atoms of a fight-motion-kit show (.motion.json / show JSON) from the command line, add-if-missing, then hand off to the HTML Motion Composer inspector for FX location/size tweaks. Also stamps the HF-08 gold cut-transition pack (freeze_hold / white_flash / whip_cut) onto entering clips as show.atoms[i].cut. Use when asked to add impact hits, Wave1 FX, pixelfx hooks, or a cut-transition pack to a show in bulk or by script; not for authoring new FX JS, voice/SFX, or any compose HTTP backend.
---

# hm-compose-fx-impact

Stamp a shipped Wave1 pixelfx impact onto chosen beats of a show, then let the
composer inspector do the fine tuning. This skill only writes `fx_hooks`
entries that already render through the shipped composer paths — it invents no
new FX.

## Executable
Prefer scripts/schemas over prose.
- `node skills/hm-compose-fx-impact/scripts/stamp-cut-pack.cjs` (usage prints on bad args)
- `node skills/hm-compose-fx-impact/scripts/stamp-wave1-fx.cjs` (usage prints on bad args)
