# Design tokens (pointer)

Visual tokens for the HTML Motion Studio live in `public/ui/styles.css` (`:root`).
Do not duplicate hex values here — `tests/design-tokens.test.cjs` locks the shell palette.

Stitch / future screen edits: keep CSP `default-src 'self'`, keep `#stage` pixel-clean,
and preserve the open → tweak → export path on desktop and mobile.
