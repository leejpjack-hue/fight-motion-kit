---
name: hm-bg-scene-author
description: Stamp a background crop and a show-clock pan into a portable .motion.json from a typed scene place. Reuse the composer crop, motion, and continuous-pan fields. The human then edits those fields with the existing Background controls.
---

# hm-bg-scene-author

Author the Step 7 background for one scene place. The skill writes the crop rect and the motion object the composer already saves. Open the file and pan with the existing Background controls.

## Executable
Prefer scripts/schemas over prose.
- `node skills/hm-bg-scene-author/scripts/author.cjs` (usage prints on bad args)
