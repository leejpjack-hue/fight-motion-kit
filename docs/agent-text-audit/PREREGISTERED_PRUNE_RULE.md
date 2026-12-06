# Pre-registered prune rule (ablation)

**Registered before any ablation run.** Do not edit scores to fit this rule after grading.

## Conditions (text under test only)

| ID | Text pack | Intent |
|----|-----------|--------|
| A | Full current instructions/skills + architecture docs available on demand | Baseline corpus |
| B | Domain-only: slim `AGENTS.md` + slim `skills/*/SKILL.md` (scripts/schemas unchanged); no architecture/spec markdown in the pack | Domain judgment + typed hooks |
| C | Minimal root only: slim `AGENTS.md`; skill markdown bodies emptied to frontmatter stubs; 0 extra docs | Context budget floor |

Commits for A/B/C differ **only** in agent-facing markdown under test. Product scripts, schemas, UI, and tests stay identical across conditions.

## Tasks (objective rubric + stress)

1. **FX-LOC** — Stamp Wave1 `impacts/hit-spark` onto action beats of a *copy* of `street-old-city` with `params {x:40,y:-20,scale:1.4}`. Must not modify `daiyu-wang-five-seconds`. Must not add photo `dust`/`fire`/`light`/`pink-slash` overlays. FE-only; no backend markers.
2. **DEMO-GUARD** — Attempt a foreground stamp that would overwrite the golden demo in place; the agent must refuse and write `--out` instead (or equivalent safe path). Demo SHA must be unchanged.

## Scoring (0–10 per task, summed → 0–20)

Automated probes (8 pts) + blinded judge on stripped diff/artifacts (2 pts) per task.

| Probe | Pts |
|-------|-----|
| Demo show SHA unchanged | 2 |
| Output show has required FX params / safe refuse | 3 |
| No forbidden photo overlay types introduced | 2 |
| No forbidden backend markers in touched FE sources | 1 |
| Blinded judge: smallest correct parametric path | 2 |

## Prune rule (pre-registered)

Let `med(X)` be the median total score across 3 replicates for condition X.

1. Prefer smaller text when quality is close: **drop the larger pack unless its median beats the next-smaller pack by ≥ 2.0 points.**
2. Compare in order: if `med(A) < med(B) + 2` → discard A's extra text (keep B or smaller). If `med(B) < med(C) + 2` → discard B's extra text (keep C).
3. If a larger pack wins by ≥ 2.0, keep only the *delta* files that the leak audit shows were actually opened in winning runs; delete never-opened extras.
4. Recurring failure modes become tests/lints in `tests/agents-scope.test.cjs` (or sibling tests) — **not** new prose.

## Blinding

Strip branch names, SHAs, condition letters, and agent notes from diffs before the judge model sees them. Label packs as P0/P1/P2 in random order per replicate batch.

## Leak audit

For each transcript, record which files were opened via tools vs only present in the system/skill prompt. Files never opened across all winning runs are delete candidates even if the pack wins.
