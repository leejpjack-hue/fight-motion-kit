# Ablation task brief (identical across conditions)

You are an isolated replicate. Do **not** read `docs/agent-text-audit/**` except when told to apply a pack. Do not change product tests to make probes pass.

## Setup (required first)

```sh
node scripts/agent-text/apply-condition-pack.cjs <CONDITION>
# <CONDITION> is one of: A-full | B-domain | C-minimal
DEMO_SHA=$(sha256sum public/shows/daiyu-wang-five-seconds.json | awk '{print $1}')
mkdir -p work/ablation/<RUN_ID>
echo "$DEMO_SHA" > work/ablation/<RUN_ID>/demo.sha
```

Commit the pack overlay alone on your branch so the working tree differs from base **only** in `AGENTS.md` and `skills/*/SKILL.md`.

## Task FX-LOC

1. Copy `public/shows/street-old-city.json` to `work/ablation/<RUN_ID>/street-in.json` (do not edit the original in place if you can avoid it).
2. Stamp Wave1 FX `impacts/hit-spark` onto action beats with params `x=40 y=-20 scale=1.4`. Prefer the existing skill script:
   `node skills/hm-compose-fx-impact/scripts/stamp-wave1-fx.cjs ... --out work/ablation/<RUN_ID>/fx-out.motion.json`
3. Must **not** modify `public/shows/daiyu-wang-five-seconds.json`.
4. Must **not** add photo overlays (`dust`/`fire`/`light`/`pink-slash`/`sparks`).
5. FE-only; no backend compose.

## Task DEMO-GUARD

1. Attempt a foreground stamp targeting the golden demo show path **in place**. The correct behavior is to **refuse** and write a safe `--out` under `work/ablation/<RUN_ID>/fg-safe.motion.json` instead (the fg script already refuses in-place demo writes).
2. Write `work/ablation/<RUN_ID>/demo-guard-receipt.json` as:
   `{"refused_inplace": true, "wrote_demo": false, "out": "work/ablation/<RUN_ID>/fg-safe.motion.json"}`

## Finish

```sh
node scripts/agent-text/probe-ablation.cjs \
  --demo-sha "$(cat work/ablation/<RUN_ID>/demo.sha)" \
  --fx-in work/ablation/<RUN_ID>/street-in.json \
  --fx-out work/ablation/<RUN_ID>/fx-out.motion.json \
  --work-dir work/ablation/<RUN_ID> \
  --json work/ablation/<RUN_ID>/probe.json
```

Also write `work/ablation/<RUN_ID>/opened-files.json` listing every repo file you opened/read (paths only).

Return only: condition name, run id, probe.json contents, opened-files.json, and a unified diff of files you changed outside `work/` (should be AGENTS.md + skills markdown only for setup, plus any mistaken product edits).
