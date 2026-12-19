#!/usr/bin/env node
/* HM-AI-03 — Thin CLI wrapper over the shared MCP hm_show_patch engine.
 * Stamps film motion density (micro_frames via applyFilmMotionDensity),
 * scene mood (applySceneMood), parametric sakuga FX (hit_orange, leg_arc,
 * tornado_spiral, fist_pressure, exposure_warm_crush, speed_lines, etc.),
 * or arbitrary hm_show_patch op lists without duplicating patch logic. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

function fail(code, message) {
  process.stderr.write('stamp-action-density: ' + message + '\n');
  process.exit(code);
}

function usage() {
  return [
    'Usage: node stamp-action-density.cjs --show <show.json> --out <out.json> [--repo <repo>]',
    '  [--profile <id>]           apply_motion_density profile (e.g. micro_2f, sakuga_burst, anime_combo)',
    '  [--mood <id>]              set_mood id [--intensity <0..1>] [--scope show|clip]',
    '  [--fx <fx-id>]             add_clip_fx (hit_orange, leg_arc, tornado_spiral, fist_pressure, exposure_warm_crush, speed_lines, hitstop_2f, shake, or Wave1 id)',
    '  [--atoms <ids|indices>]    target clips for --fx (comma-separated, e.g. 0,2 or beat-01,beat-03)',
    '  [--all]                    apply --fx to every atom',
    '  [--t-rel <0..1>] [--x <px>] [--y <px>] [--scale <0.05..8>]',
    '  [--ops <ops.json>]         JSON array of hm_show_patch operations',
  ].join('\n');
}

function parseArgs(argv) {
  const args = {};
  const flags = new Set(['all', 'help']);
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '-h' || tok === '--help') { args.help = true; continue; }
    if (!tok.startsWith('--')) fail(1, 'Unexpected argument: ' + tok + '\n' + usage());
    const key = tok.slice(2);
    if (flags.has(key)) { args[key] = true; continue; }
    const next = argv[i + 1];
    if (next == null || next.startsWith('--')) fail(1, tok + ' requires a value.\n' + usage());
    args[key] = next;
    i++;
  }
  return args;
}

function resolveTargetIndices(show, args) {
  const atoms = Array.isArray(show && show.atoms) ? show.atoms : [];
  if (args.all) return atoms.map((_, i) => i);
  if (!args.atoms) return atoms.length ? [0] : [];
  const wanted = String(args.atoms).split(',').map(s => s.trim()).filter(Boolean);
  const out = [];
  const seen = new Set();
  for (const tok of wanted) {
    const idx = /^\d+$/.test(tok) ? (+tok < atoms.length ? +tok : -1) : atoms.findIndex(a => a && a.id === tok);
    if (idx < 0) fail(4, 'Unknown atom "' + tok + '"');
    if (!seen.has(idx)) { seen.add(idx); out.push(idx); }
  }
  return out;
}

function commonAncestorDir(a, b, c) {
  const parts = [a, b, c].filter(Boolean).map(p => path.resolve(p).split(path.sep));
  const first = parts[0] || [];
  let len = 0;
  while (len < first.length && parts.every(p => p[len] === first[len])) len++;
  return len > 1 ? first.slice(0, len).join(path.sep) : path.sep;
}

async function run(argv) {
  const args = parseArgs(argv);
  if (args.help || !args.show || !args.out) {
    process.stdout.write(usage() + '\n');
    if (!args.help) process.exit(1);
    return null;
  }
  const repo = path.resolve(args.repo || path.join(__dirname, '..', '..', '..'));
  const showPath = path.isAbsolute(args.show) ? path.resolve(args.show) : path.resolve(repo, args.show);
  const outPath = path.isAbsolute(args.out) ? path.resolve(args.out) : path.resolve(repo, args.out);
  const rawDoc = JSON.parse(fs.readFileSync(showPath, 'utf8'));
  const show = rawDoc && rawDoc.show && rawDoc.show.show_id ? rawDoc.show : rawDoc;

  const ops = [];
  if (args.ops) {
    const opsPath = path.isAbsolute(args.ops) ? args.ops : path.resolve(repo, args.ops);
    const parsedOps = JSON.parse(fs.readFileSync(opsPath, 'utf8'));
    if (!Array.isArray(parsedOps)) fail(1, '--ops must point to a JSON array of hm_show_patch operations.');
    ops.push(...parsedOps);
  }
  if (args.profile) {
    ops.push({ op: 'apply_motion_density', profile: args.profile });
  }
  if (args.mood) {
    const moodOp = { op: 'set_mood', mood: args.mood };
    if (args.scope) moodOp.scope = args.scope;
    if (args.intensity != null) moodOp.intensity = Number(args.intensity);
    ops.push(moodOp);
  }
  if (args.fx) {
    const indices = resolveTargetIndices(show, args);
    if (!indices.length) fail(4, 'Show has no atoms to stamp --fx onto.');
    const params = {};
    if (args.x != null) params.x = Number(args.x);
    if (args.y != null) params.y = Number(args.y);
    if (args.scale != null) params.scale = Number(args.scale);
    for (const idx of indices) {
      const fxOp = { op: 'add_clip_fx', clip_index: idx, type: args.fx };
      if (args['t-rel'] != null) fxOp.t_rel = Number(args['t-rel']);
      if (Object.keys(params).length) fxOp.params = params;
      ops.push(fxOp);
    }
  }
  if (!ops.length) fail(1, 'Provide at least one of --profile, --mood, --fx, or --ops.\n' + usage());

  const repoTools = path.join(repo, 'mcp/hm-studio-mcp/tools.cjs');
  const { createToolset } = require(fs.existsSync(repoTools) ? repoTools : path.join(__dirname, '..', '..', '..', 'mcp/hm-studio-mcp/tools.cjs'));
  const workspaceRoot = commonAncestorDir(repo, path.dirname(showPath), path.dirname(outPath));
  const toolset = createToolset({ workspaceRoot, repoRoot: repo });
  const res = await toolset.callTool('hm_show_patch', { path: showPath, out_path: outPath, operations: ops });
  process.stdout.write(JSON.stringify(res, null, 2) + '\n');
  return res;
}

if (require.main === module) {
  run(process.argv.slice(2)).catch(err => {
    fail(2, err && err.message ? err.message : String(err));
  });
}

module.exports = { run, parseArgs };
