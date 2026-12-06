---
name: html-motion-composer
description: Create, enhance, or extend editable plate-based videos in the fight-motion-kit HTML Motion Composer using images, backgrounds, timed clips, camera moves, effects, captions, and offline exports. After a structural edit, run the local Frame-QA loop (lint, then Frame Peek, then claim) and do not claim done while lint Errors remain. Use for this composer or its .motion.json/show projects; not for general footage editing or generating continuous character animation.
---

# html-motion-composer

Author an editable composition and verify its rendered result, not just its JSON. The tool is a browser-only canvas editor in `leejpjack-hue/fight-motion-kit`; there is no compose API or video-generation backend. Discover the user's checkout and inspect `public/ui/compose-client.js`, `motion-renderer.js`, and its current project format rather than assuming this skill's reference matches every revi

## Executable
Prefer scripts/schemas over prose.
- `node skills/html-motion-composer/scripts/build-project.cjs` (usage prints on bad args)
- `node skills/html-motion-composer/scripts/export-project.cjs` (usage prints on bad args)
- `node skills/html-motion-composer/scripts/frame-qa.cjs` (usage prints on bad args)
