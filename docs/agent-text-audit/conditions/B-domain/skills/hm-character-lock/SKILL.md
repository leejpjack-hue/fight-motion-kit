---
name: hm-character-lock
description: Turn a typed dual-cast brief or approved character references into a local costume_lock JSON pack, costume sheets, and optional pose-reference images for the fight-motion-kit frontend. Reuse prompt-sheets for sheet authoring and json-pose-from-image for pose extraction; use this skill for character and costume locking before composing, not for continuous animation, provider login, or a compose backend.
---

# hm-character-lock

Produce an editable local lock pack for **Step 1 · Character creation**
(HM-PF-02, #84). The agent prepares files outside HM; Jack opens them using the
existing HM-PF-01 **Open project** File API importer. HM stays a static frontend.

## Executable
Prefer scripts/schemas over prose.
- No scripts; follow contracts already enforced by tests naming `hm-character-lock`.
