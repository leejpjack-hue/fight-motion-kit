---
name: hm-cam-grammar-scene
description: Design editable Intent/Action/Reaction triplets and a Wide re-establish per scene from an approved PF-08 board, using the Fight Camera Grammar Template fields and the checkout's current camera catalog. Hand the scene sheet to HM for human edits or hm-cam-shot-author; never invent wide_* curves or generate plates.
---

# hm-cam-grammar-scene

Field names, Notion URLs, and the box template path have one source of truth:
the [HM-PF-24 sync note](../../docs/product-flow/HM-PF-24-cam-grammar-sync.md)
([skill README](README.md)). Read it before writing a scene sheet. Do not add
a fight-meta label, beat column, shot-size code, or clause token that the note
does not list. If the box file is still **UNKNOWN**, do not invent its body.
The check

## Executable
Prefer scripts/schemas over prose.
- `node skills/hm-cam-grammar-scene/scripts/grammar.cjs` (usage prints on bad args)
