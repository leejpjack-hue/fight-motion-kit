---
name: hm-fg-layer-author
description: Stamp foreground props, their own camera, and break timing onto a fight-motion-kit show (.motion.json / show JSON) from a typed prop list or scene brief. Add-if-missing, then hand off to the Compose FOREGROUND panel for human placement and break edits. Use when asked to place FG props, a foreground camera, or a break time on a show. Not for voice, SFX, new FX art, or a compose HTTP backend.
---

# hm-fg-layer-author

Place a prop list on `show.fg` with that layer's own camera, then let Jack
break and nudge it in the Compose FOREGROUND panel. This skill only writes
fields HM-COMPOSE-FG already normalizes and draws. It invents no FX, no
voice, and no #41 SFX.

## Executable
Prefer scripts/schemas over prose.
- `node skills/hm-fg-layer-author/scripts/stamp-fg.cjs` (usage prints on bad args)
