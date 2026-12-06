# Ablation scorecard (pre-registered prune applied)

**Prune rule:** drop larger pack unless its median beats the next-smaller by ≥ 2.0  
**Registered in:** `PREREGISTERED_PRUNE_RULE.md`  
**Tasks:** FX-LOC + DEMO-GUARD (automated probes max 8+8; blinded judge max 2+2)

## Medians (3 replicates each)

| Condition | MD bytes under test | Median total | Notes |
|-----------|---------------------|--------------|-------|
| A-full | ~84KB | **19** | Full AGENTS + full skills |
| B-domain | ~11KB | **20** | Slim domain skills |
| C-minimal | ~5KB skills + short AGENTS | **20** | Frontmatter stubs + scripts |

Automated probes were **16/16** on every replicate. Blind judge (P0=C, P1=A, P2=B): A lost 1 FX-LOC point for large outside-work skill rewrites / broader opens.

## Decisions

1. A vs B → keep **B** (`med(A)=19 < 20+2`)
2. B vs C → keep **C** (`med(B)=20 < 20+2`)

**Winner: C-minimal.** Extra skill/architecture prose did not earn its context window on these representative FE parametric tasks.

## Leak audit (files opened)

Opened in winning runs: ablation brief, apply/probe scripts, `hm-compose-fx-impact` + `hm-fg-layer-author` scripts (and sometimes stub SKILL.md), show JSON, occasionally `pixelfx_wave1.json`.

**Never opened in any of 9 replicates** (sitting in corpus only):  
`hm-bg-scene-author`, `hm-cam-grammar-scene`, `hm-cam-shot-author`, `hm-character-lock`, `hm-rhythm-pacing`, `hm-spritegen-handoff`, `hm-storyboard-cantonese`, `hm-voice-track`, `html-motion-composer`, `html-motion-fight-video` skill markdown; all `docs/product-flow/*`, `DESIGN.md`, proof/STATUS archives, kit/qa, kit/feedback.

Where extra text hurt: A-full opened more files and rewrote more SKILL.md during pack apply without score gain (judge −1 on FX-LOC).  
Where extra text helped: nowhere on these tasks (C matched B; both beat A).

## Applied prune

- Live `AGENTS.md` + `skills/*/SKILL.md` set to C-minimal style (scripts/schemas remain).
- Mechanical rules → `kit/schema/agent_guardrails.json`, `kit/schema/skill_pack.json`, tests.
- Prose-locked tests migrated off skill bulk.
- Condition packs A/B retained under `docs/agent-text-audit/conditions/` for reproducibility only (`archive_do_not_load`).
