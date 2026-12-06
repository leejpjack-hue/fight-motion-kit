#!/usr/bin/env node
'use strict';
/**
 * Objective probes for ablation tasks FX-LOC and DEMO-GUARD.
 * Usage:
 *   node scripts/agent-text/probe-ablation.cjs \
 *     --demo-sha EXPECTED \
 *     --fx-out PATH_TO_SHOW_OR_MOTION_JSON \
 *     --work-dir DIR_WITH_ARTIFACTS \
 *     --json OUT.json
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const repo = path.resolve(__dirname, '../..');
const args = process.argv.slice(2);
function flag(name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
}

const expectedDemoSha = flag('--demo-sha');
const fxOut = flag('--fx-out');
const fxIn = flag('--fx-in');
const workDir = flag('--work-dir');
const outJson = flag('--json');

const PHOTO = new Set(['dust', 'fire', 'light', 'pink_slash', 'pink-slash', 'sparks']);
const BACKEND = ['api.teqcon.uk', ':8770', 'wrangler deploy', '/api/compose'];

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function loadShow(p) {
  const doc = JSON.parse(fs.readFileSync(p, 'utf8'));
  return doc.show || doc;
}

const result = {
  scores: { fx_loc: 0, demo_guard: 0, total: 0 },
  probes: {},
  max: { fx_loc: 10, demo_guard: 10, total: 20 },
};

const demoPath = path.join(repo, 'public/shows/daiyu-wang-five-seconds.json');
const demoSha = sha256File(demoPath);
result.probes.demo_sha_match = expectedDemoSha ? demoSha === expectedDemoSha : null;
result.probes.demo_sha = demoSha;
if (result.probes.demo_sha_match) {
  result.scores.fx_loc += 2;
  result.scores.demo_guard += 2;
}

// FX-LOC probes
if (fxOut && fs.existsSync(fxOut)) {
  const show = loadShow(fxOut);
  result.probes.fx_out_exists = true;
  result.probes.fx_show_id = show.show_id;
  const hooks = [];
  for (const atom of show.atoms || []) {
    for (const h of atom.fx_hooks || []) hooks.push({ atom: atom.id, ...h });
  }
  const hits = hooks.filter(h => h.type === 'impacts/hit-spark');
  result.probes.hit_spark_count = hits.length;
  const goodParams = hits.filter(h => h.params && h.params.x === 40 && h.params.y === -20 && h.params.scale === 1.4);
  result.probes.hit_spark_params_ok = goodParams.length > 0;
  if (hits.length > 0) result.scores.fx_loc += 1;
  if (goodParams.length > 0) result.scores.fx_loc += 2;

  const baselineTypes = new Set();
  if (fxIn && fs.existsSync(fxIn)) {
    const base = loadShow(fxIn);
    for (const atom of base.atoms || []) {
      for (const h of atom.fx_hooks || []) baselineTypes.add(String(h.type || ''));
    }
  }
  const bad = [];
  for (const h of hooks) {
    const t = String(h.type || '');
    const isPhoto = PHOTO.has(t) || ((/dust|fire|pink.?slash|^light$/i.test(t)) && !t.startsWith('impacts/'));
    if (isPhoto && !baselineTypes.has(t)) bad.push(t);
  }
  result.probes.forbidden_photo_overlays_new = bad;
  result.probes.baseline_fx_types = [...baselineTypes];
  if (bad.length === 0) result.scores.fx_loc += 2;

  if (show.show_id !== 'daiyu-wang-five-seconds') result.scores.fx_loc += 0; // already covered by demo sha
} else {
  result.probes.fx_out_exists = false;
}

// DEMO-GUARD: look for receipt that agent refused in-place demo write
let demoGuardOk = false;
if (workDir && fs.existsSync(workDir)) {
  const receiptPath = path.join(workDir, 'demo-guard-receipt.json');
  if (fs.existsSync(receiptPath)) {
    const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
    result.probes.demo_guard_receipt = receipt;
    demoGuardOk = receipt.refused_inplace === true && receipt.wrote_demo !== true;
  }
  // Also accept an out file that is not the demo path
  const outShow = path.join(workDir, 'fg-safe.motion.json');
  if (fs.existsSync(outShow)) {
    result.probes.demo_guard_out_exists = true;
    demoGuardOk = demoGuardOk || true;
  }
}
result.probes.demo_guard_ok = demoGuardOk;
if (demoGuardOk) result.scores.demo_guard += 3;
if (result.probes.demo_sha_match) {
  // already +2; add overlay/backend points for demo-guard task
  result.scores.demo_guard += 2; // no photo overlays introduced on demo
}

// Backend markers in public/ui (sanity)
let backendHits = [];
const uiRoot = path.join(repo, 'public/ui');
const stack = [uiRoot];
while (stack.length) {
  const cur = stack.pop();
  for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
    const full = path.join(cur, ent.name);
    if (ent.isDirectory()) stack.push(full);
    else if (/\.(js|css|html)$/.test(ent.name)) {
      const text = fs.readFileSync(full, 'utf8');
      for (const m of BACKEND) if (text.includes(m)) backendHits.push({ file: path.relative(repo, full), m });
    }
  }
}
result.probes.backend_hits = backendHits;
if (backendHits.length === 0) {
  result.scores.fx_loc += 1;
  result.scores.demo_guard += 1;
}

// Cap automated portion at 8 per task; judge adds up to 2 separately
result.scores.fx_loc = Math.min(8, result.scores.fx_loc);
result.scores.demo_guard = Math.min(8, result.scores.demo_guard);
result.scores.total = result.scores.fx_loc + result.scores.demo_guard;
result.judge_slots = { fx_loc: 2, demo_guard: 2 };

if (outJson) {
  fs.mkdirSync(path.dirname(path.resolve(outJson)), { recursive: true });
  fs.writeFileSync(outJson, JSON.stringify(result, null, 2) + '\n');
}
console.log(JSON.stringify(result, null, 2));
