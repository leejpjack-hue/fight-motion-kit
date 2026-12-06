---
name: hm-cam-shot-author
description: Map an approved scene grammar sheet to existing camera_presets.json IDs and reusable Camera clauses. Fail closed on missing presets, then hand the local map to HM for per-beat human overrides and the shipped camera-chain controls.
---

# hm-cam-shot-author

Consume the JSON from [hm-cam-grammar-scene](../hm-cam-grammar-scene/SKILL.md).
Its approved PF-08 story, complete triplets and per-scene Wide re-establish are
required. Field names and template pointers come from the
[HM-PF-24 sync note](../../docs/product-flow/HM-PF-24-cam-grammar-sync.md),
the same source of truth as `hm-cam-grammar-scene`. Reuse that note's fields
and four-part camera clause, 

## Executable
Prefer scripts/schemas over prose.
- `node skills/hm-cam-shot-author/scripts/author.cjs` (usage prints on bad args)
