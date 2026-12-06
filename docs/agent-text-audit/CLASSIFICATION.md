# Agent-facing text classification

Inventory: `docs/agent-text-audit/inventory.json` (regenerate via `node scripts/agent-text/inventory.cjs`).
Guardrails SoT: `kit/schema/agent_guardrails.json` + `tests/agents-scope.test.cjs`.
Ablation prune rule (pre-registered): `PREREGISTERED_PRUNE_RULE.md`.

## Corpus summary (pre-prune)

| Kind | Role | Default load |
|------|------|----------------|
| `AGENTS.md` | Root instructions | always |
| `skills/*/SKILL.md` (+ references) | On-demand skills | on_demand |
| `docs/product-flow/*.md`, `DESIGN.md`, architecture notes | Spec / archive | on_demand_spec or archive |
| `docs/proof/**`, dated CODING/EDITOR notes, `kit/qa`, `kit/feedback` | Historical | archive_do_not_load |
| `.cursor/*` | Env bootstrap, not prose rules | n/a |

No `.cursor/rules/*.mdc` or `.cursorrules` exist in this repo.

## Claim classes

### RESTATE (delete / do not load)
- `DESIGN.md` color/type scale → restates `public/ui/styles.css` (now checked by `tests/design-tokens.test.cjs`).
- Skill sections that duplicate script usage banners (`stamp-wave1-fx.cjs`, `author.cjs`, …).
- Product-flow pages that only narrate behavior already locked by `tests/hm-pf-*.test.cjs`.
- Dated decision memos (`docs/CODING-CURSOR-AGENT-2026-10-23.md`, usertest feedback) — archive, not agent context.

### ENFORCEABLE (converted)
| Former prose | Enforcement |
|--------------|-------------|
| FE-only; no `api.teqcon.uk` / `:8770` / `wrangler deploy` | `tests/agents-scope.test.cjs` + existing export honesty tests |
| Keep `daiyu-wang-five-seconds` 8 plates / 5.00s | `agent_guardrails.json` + `tests/agents-scope.test.cjs` |
| No photo dust/fire/light/pink-slash overlays on pose-ref path | pose-ref source comment + agents-scope test |
| Verify with `npm test` / `test:browser` | package.json scripts asserted |
| Skill pack name set / voice HOLD | existing `tests/hm-pf-51-skill-pack.test.cjs` (to be migrated off prose size locks after ablation) |

### JUDGMENT (candidate keep, concise)
- Smallest parametric diff; no multi-select chip rewrite unless signed.
- Jack bar ~60s (UX feel; not a hard CI timer yet).
- Draft PR only; never self-merge.
- Creative continuity (identity, floor, framing) when extending plates — stays in slim skill descriptions when a skill is opened.

## Ablation packs (bytes of markdown under test)

| Condition | Path | Approx MD bytes |
|-----------|------|-----------------|
| A-full | `conditions/A-full` | ~84KB |
| B-domain | `conditions/B-domain` | ~12KB |
| C-minimal | `conditions/C-minimal` | ~5KB |
