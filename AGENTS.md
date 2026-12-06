# AGENTS.md — judgment only (mechanical rules are tests)

Executable SoT: `kit/schema/agent_guardrails.json` + `kit/schema/skill_pack.json`,
enforced by `tests/agents-scope.test.cjs` and skill-pack tests.
Do not restate FE-only markers, golden-demo invariants, or photo-overlay bans here.

## Judgment CI cannot catch
- Prefer the **smallest diff** that extends existing parametric hooks.
- Do not rewrite multi-select chip UX unless a story explicitly signs that rewrite.
- Jack bar: open fight → tweak → compose stays reachable in about **60s**.
- Ship **draft PRs** only; never self-merge.

Load skills/docs only when the task needs them. Prefer script usage errors / schemas over prose.
Verification: `npm test` then `npm run test:browser` (Playwright on `127.0.0.1:8765`).
