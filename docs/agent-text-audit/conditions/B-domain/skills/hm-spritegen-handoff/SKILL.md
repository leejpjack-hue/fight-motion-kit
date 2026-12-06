---
name: hm-spritegen-handoff
description: Hand off externally generated body strips (sprite-gen .strip.png + .strip.json) into the fight-motion-kit HTML Motion composer. Generation stays outside the FE; File API import only. Accepts the strip PNG+JSON pair as the first path and rejects credential and run-session files. Covers the local handoff gate, the SG-01 staged strip dialog, the strip QA panel (frames, delay_ms, body_h, loop policy, timing source, warnings), and saving the pending strip. The strip stays PENDING and NOT PLAYABLE until SG-02. Schema SoT is SG-00 in /workspace/hr/briefs/sprite-gen-html-motion-2026-11-07.md.
---

# hm-spritegen-handoff

Move a finished body strip from the external sprite-gen CLI into HTML Motion. Generation stays outside the FE. Jack imports the pair through the File API. The skill checks the files first, the QA panel is what Jack reads, and the save keeps the original bytes.

## Executable
Prefer scripts/schemas over prose.
- No scripts; follow contracts already enforced by tests naming `hm-spritegen-handoff`.
