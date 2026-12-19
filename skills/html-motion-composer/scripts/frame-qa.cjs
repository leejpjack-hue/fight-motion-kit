#!/usr/bin/env node
/* HM-HF-06 Frame-QA loop. Order is lint → peek → claim.
 * Structural lint findings are Errors and block claim.
 * Peek reuses HMComposeClient.composeShow + framePeekPlan (the build-project engine).
 * Pixel video stays on export-project.cjs. This command writes JSON only.
 * Artifacts belong under work/qa/ and stay gitignored. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const LINT_NAME = 'lint.json';
const PEEK_NAME = 'frame-peek.json';
const CLAIM_NAME = 'claim.json';

function usage() {
  return [
    'Use:',
    '  node skills/html-motion-composer/scripts/frame-qa.cjs lint --repo REPO --show SHOW.json --out work/qa/SLICE',
    '  node skills/html-motion-composer/scripts/frame-qa.cjs peek --repo REPO --show SHOW.json --out work/qa/SLICE',
    '  node skills/html-motion-composer/scripts/frame-qa.cjs claim --out work/qa/SLICE',
  ].join('\n');
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) throw new Error('Unexpected argument ' + token + '\n' + usage());
    const key = token.slice(2);
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) throw new Error('Missing value for --' + key + '\n' + usage());
    out[key] = value;
    i += 1;
  }
  return out;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

function unlinkIfPresent(file) {
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

function digestFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function publicFile(repo, rel) {
  const root = path.join(repo, 'public');
  const full = path.resolve(root, String(rel).replace(/^\//, ''));
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('Path leaves public/: ' + rel);
  return full;
}

function loadEngine(repo) {
  const file = path.join(repo, 'public/ui/compose-client.js');
  if (!fs.existsSync(file)) throw new Error('Missing compose engine: ' + file);
  require(file);
  if (!globalThis.HMComposeClient || typeof globalThis.HMComposeClient.lintShow !== 'function') {
    throw new Error('HMComposeClient.lintShow is not available');
  }
  return globalThis.HMComposeClient;
}

function loadPresets(repo) {
  const cutPath = publicFile(repo, 'presets/cut_transitions.json');
  return {
    cameraPresets: readJson(publicFile(repo, 'presets/camera_presets.json')),
    fxPresets: readJson(publicFile(repo, 'presets/fx_presets.json')),
    cutPresets: fs.existsSync(cutPath) ? readJson(cutPath) : null,
  };
}

const ACTIVE_BG_MOTION_PRESETS = new Set([
  'pan_left', 'pan_right', 'pan_up', 'pan_down',
  'push_in', 'pull_out',
  'scroll_left', 'scroll_right', 'scroll_up', 'scroll_down',
]);
const EDGE_EXPOSURE_TOLERANCE_PX = 6;

function isActiveBgMotion(motion) {
  if (!motion || typeof motion !== 'object') return false;
  if (!ACTIVE_BG_MOTION_PRESETS.has(motion.preset)) return false;
  if (String(motion.preset).startsWith('scroll_')) {
    return (Number.isFinite(+motion.speed_px_s) && +motion.speed_px_s > 0)
      || (Number.isFinite(+motion.amount) && +motion.amount > 0);
  }
  return !Number.isFinite(+motion.amount) || +motion.amount > 0;
}

function hasActiveBackground(bg) {
  if (!bg || typeof bg !== 'object') return false;
  if (isActiveBgMotion(bg.motion)) return true;
  if (Array.isArray(bg.locations) && bg.locations.length > 0) {
    return bg.locations.length >= 2 || bg.locations.some((loc) => loc && (loc.src || isActiveBgMotion(loc.motion)));
  }
  return false;
}

function resolveAtomEntries(atom, layouts) {
  const hero = atom && atom.hero;
  if (!hero || !hero.layout_source) return [];
  const doc = layouts && layouts[hero.layout_source];
  if (!doc || typeof doc !== 'object') return [];
  const plates = Array.isArray(hero.plates) ? hero.plates : [];
  return plates.map((id) => ({ id, entry: doc[id] })).filter((row) => row.entry && typeof row.entry === 'object');
}

function isOpaqueFullEntry(entry, show, atom) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.strip) return false;
  if (Array.isArray(entry.parts) && entry.parts.length > 0) return false;
  if (!entry.full) return false;
  if (show && show.bg && show.bg.key_white === true) return false;
  if (atom && atom.background && atom.background.key_white === true) return false;
  return true;
}

function cameraEase(kind, u) {
  const x = Math.min(1, Math.max(0, +u || 0));
  if (kind === 'linear') return x;
  if (kind === 'sine') return (1 - Math.cos(Math.PI * x)) / 2;
  if (kind === 'ease_in') return x * x;
  if (kind === 'ease_out') return 1 - (1 - x) * (1 - x);
  if (kind === 'snap') return x < 0.25 ? (x / 0.25) * (x / 0.25) : 1;
  if (kind === 'whip') return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  if (kind === 'spring') return x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-5.5 * x) * Math.cos(Math.PI * 2.5 * x);
  if (kind === 'punch_in') return (1 - Math.pow(1 - x, 3)) + Math.sin(Math.min(1, x * 1.45) * Math.PI) * 0.12 * (1 - x);
  if (kind === 'recoil_settle') return x <= 0 ? 0 : x >= 1 ? 1 : (1 - Math.pow(1 - x, 2.5)) - 0.18 * Math.sin(x * Math.PI * 1.8) * Math.exp(-3.4 * x);
  return x * x * (3 - 2 * x);
}

function evalChannel(c, u, tl) {
  if (!c || typeof c !== 'object') return 0;
  if (c.type === 'const') return +c.v || 0;
  if (c.type === 'lerp') return (+c.a || 0) + ((+c.b || 0) - (+c.a || 0)) * cameraEase(c.ease || 'smooth', u);
  if (c.type === 'saw') {
    const p = +c.period_s || 0.5;
    return (+c.a || 0) + ((+c.b || 0) - (+c.a || 0)) * ((tl % p) / p);
  }
  if (c.type === 'sin') {
    const arg = ('omega' in c ? (+c.omega || 0) * tl : 2 * Math.PI * (c.cycles ?? 1) * u) + (+c.phase || 0);
    return (+c.offset || 0) + (+c.amp || 0) * Math.sin(arg);
  }
  if (c.type === 'alt_bump') {
    const k = (+c.n || 1) * u;
    return (+c.offset || 0) + (Math.floor(k) % 2 ? 1 : -1) * (+c.amp || 0) * Math.sin((k % 1) * Math.PI);
  }
  return 0;
}

function mergePresetCurves(preset, params) {
  const out = JSON.parse(JSON.stringify((preset && preset.curves) || {}));
  for (const ch of Object.keys(params || {})) {
    const ov = params[ch];
    if (!ov || typeof ov !== 'object') continue;
    if ('type' in ov || !(ch in out)) out[ch] = Object.assign({}, ov);
    else Object.assign(out[ch], ov);
  }
  return out;
}

function maxCornerOverhangPx(x, y, s, rDeg, shakeAmp, shakeRotAmp) {
  const check = (dx, dy, dr) => {
    const totR = rDeg + dr;
    const rollMinS = 1 + Math.abs(Math.sin((totR * Math.PI) / 180)) * 0.9;
    const baseS = Math.max(s, 1 + Math.abs(Math.sin((rDeg * Math.PI) / 180)) * 0.9);
    const drawS = (Math.abs(dx) > 1e-4 || Math.abs(dy) > 1e-4 || Math.abs(dr) > 1e-4)
      ? Math.max(baseS, 1 + Math.max(Math.abs(dx) / 640, Math.abs(dy) / 360) + Math.abs(Math.sin((totR * Math.PI) / 180)) * 0.9)
      : Math.max(baseS, rollMinS);
    const rad = (totR * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const tx = x + dx;
    const ty = y + dy;
    let worst = 0;
    for (const [cx, cy] of [[-640, -360], [640, -360], [640, 360], [-640, 360]]) {
      const vx = cx - tx;
      const vy = cy - ty;
      const lx = (vx * cos + vy * sin) / drawS;
      const ly = (-vx * sin + vy * cos) / drawS;
      const ox = Math.max(0, Math.abs(lx) - 640);
      const oy = Math.max(0, Math.abs(ly) - 360);
      if (ox > worst) worst = ox;
      if (oy > worst) worst = oy;
    }
    return worst;
  };
  let worst = check(0, 0, 0);
  if (shakeAmp > 0 || shakeRotAmp > 0) {
    const sx = x >= 0 ? shakeAmp : -shakeAmp;
    const sy = y >= 0 ? shakeAmp : -shakeAmp;
    const sr = rDeg >= 0 ? shakeRotAmp : -shakeRotAmp;
    worst = Math.max(worst, check(sx, sy, sr), check(-sx, -sy, -sr));
  }
  return worst;
}

function estimateAtomEdgeOverhang(atom, presets, engine) {
  const cam = atom && atom.camera;
  if (!cam || typeof cam !== 'object') return 0;
  const presetList = (presets && presets.cameraPresets && presets.cameraPresets.presets) || [];
  const camMap = Object.create(null);
  for (const p of presetList) if (p && p.id) camMap[p.id] = p;
  const microMap = engine && typeof engine.resolveMicroMovesMap === 'function'
    ? engine.resolveMicroMovesMap(presets && presets.cameraPresets)
    : {};
  const dur = Math.max(0.1, +atom.duration_s || 0.5);
  const segs = Array.isArray(cam.segments) && cam.segments.length
    ? cam.segments
    : [{ preset: cam.preset, dur_s: dur, params: cam.params, u_range: cam.u_range, nudge: cam.nudge, intensity: cam.intensity, ease: cam.ease, snap_zoom: cam.snap_zoom, micro_move: cam.micro_move }];

  let shakeAmp = 0;
  let shakeRotAmp = 0;
  for (const hk of atom.fx_hooks || []) {
    if (!hk) continue;
    const type = typeof hk === 'string' ? hk : hk.type;
    if (type !== 'shake' || hk.muted === true || (hk.params && hk.params.muted === true)) continue;
    const prm = (hk && hk.params) || {};
    const amp = prm.amp != null && Number.isFinite(+prm.amp) ? Math.abs(+prm.amp) : 14;
    const rot = prm.rot_amp != null && Number.isFinite(+prm.rot_amp) ? Math.abs(+prm.rot_amp) : 0;
    if (amp > shakeAmp) shakeAmp = amp;
    if (rot > shakeRotAmp) shakeRotAmp = rot;
  }

  let maxOver = 0;
  const atomNudge = cam.nudge && typeof cam.nudge === 'object' ? cam.nudge : null;
  const atomIntensity = cam.intensity != null ? +cam.intensity : 1;
  for (const seg of segs) {
    const presetObj = camMap[seg.preset];
    if (!presetObj) continue;
    const segDur = Math.max(0.05, +seg.dur_s || dur);
    let curves = mergePresetCurves(presetObj, seg.params);
    const intensity = seg.intensity != null ? +seg.intensity : atomIntensity;
    if (engine && typeof engine.applyCamIntensity === 'function') curves = engine.applyCamIntensity(curves, intensity);
    const nudge = seg.nudge && typeof seg.nudge === 'object' ? seg.nudge : atomNudge;
    if (engine && typeof engine.applyCamNudge === 'function' && nudge) curves = engine.applyCamNudge(curves, nudge);
    const u0 = Array.isArray(seg.u_range) && Number.isFinite(+seg.u_range[0]) ? +seg.u_range[0] : 0;
    const u1 = Array.isArray(seg.u_range) && Number.isFinite(+seg.u_range[1]) ? +seg.u_range[1] : 1;
    const easeName = typeof seg.ease === 'string' && seg.ease ? seg.ease : (typeof cam.ease === 'string' ? cam.ease : '');
    const snapZoom = seg.snap_zoom === true || cam.snap_zoom === true || easeName === 'snap';
    const microId = (typeof seg.micro_move === 'string' && seg.micro_move) || (typeof cam.micro_move === 'string' ? cam.micro_move : '');
    const microSpec = microId ? microMap[microId] : null;
    for (let step = 0; step <= 4; step++) {
      const local = step / 4;
      const tl = local * segDur;
      const u = u0 + (u1 - u0) * local;
      const pose = { x: 0, y: 0, s: 1, r: 0 };
      if (easeName) {
        const shaped = cameraEase(easeName, local);
        for (const ch of 'xysr') {
          if (!curves[ch]) continue;
          const a = evalChannel(curves[ch], u0, 0);
          const b = evalChannel(curves[ch], u1, segDur);
          pose[ch] = a + (b - a) * shaped;
        }
      } else {
        for (const ch of 'xysr') {
          if (curves[ch]) pose[ch] = evalChannel(curves[ch], u, tl);
        }
      }
      pose.s = Math.max(pose.s, 1 + Math.abs(Math.sin((pose.r * Math.PI) / 180)) * 0.9);
      if (snapZoom) pose.s += 0.18 * cameraEase('snap', u);
      if (microSpec && microSpec.curves) {
        const mr = Array.isArray(microSpec.u_range) ? microSpec.u_range : [0, 1];
        const mu0 = mr[0] == null ? 0 : +mr[0];
        const mu1 = mr[1] == null ? 1 : +mr[1];
        if (local >= mu0 - 1e-9 && local <= mu1 + 1e-9) {
          const mu = Math.min(1, Math.max(0, (local - mu0) / Math.max(1e-7, mu1 - mu0)));
          for (const ch of 'xysr') if (microSpec.curves[ch]) pose[ch] += evalChannel(microSpec.curves[ch], mu, tl);
          pose.s = Math.max(pose.s, 1 + Math.abs(Math.sin((pose.r * Math.PI) / 180)) * 0.9);
        }
      }
      const over = maxCornerOverhangPx(pose.x, pose.y, pose.s, pose.r, shakeAmp, shakeRotAmp);
      if (over > maxOver) maxOver = over;
    }
  }
  return maxOver;
}

function collectCraftWarnings(show, layouts, presets, engine) {
  const warnings = [];
  const atoms = Array.isArray(show && show.atoms) ? show.atoms : [];
  if (!atoms.length) return warnings;

  let opaqueFullAtoms = 0;
  let totalDur = 0;
  let hasMicroFrames = false;
  let hasStrip = false;
  let plateTransitions = 0;
  let prevPlateKey = null;

  for (let i = 0; i < atoms.length; i++) {
    const atom = atoms[i] || {};
    const dur = +atom.duration_s || 0;
    totalDur += dur;
    if (Array.isArray(atom.micro_frames) && atom.micro_frames.length > 0) hasMicroFrames = true;

    const entries = resolveAtomEntries(atom, layouts);
    if (entries.some((row) => row.entry && row.entry.strip)) hasStrip = true;
    const isOpaqueFull = entries.length > 0 && entries.some((row) => isOpaqueFullEntry(row.entry, show, atom));
    if (isOpaqueFull) opaqueFullAtoms += 1;

    const lsrc = (atom.hero && atom.hero.layout_source) || '';
    const plates = (atom.hero && Array.isArray(atom.hero.plates) && atom.hero.plates.length)
      ? atom.hero.plates
      : [atom.id || ('atom-' + i)];
    const slots = Math.max(1, Number.isInteger(+atom.plates_needed) ? +atom.plates_needed : plates.length);
    for (let s = 0; s < slots; s++) {
      const pid = plates[Math.min(s, plates.length - 1)];
      const key = lsrc + '#' + pid;
      if (key !== prevPlateKey) {
        plateTransitions += 1;
        prevPlateKey = key;
      }
    }

    if (isOpaqueFull) {
      const overhang = estimateAtomEdgeOverhang(atom, presets, engine);
      if (overhang > EDGE_EXPOSURE_TOLERANCE_PX) {
        warnings.push({
          code: 'camera_edge_exposure',
          category: 'rhythm',
          atom_id: atom.id || ('atom-' + (i + 1)),
          atom_index: i,
          message: `Opaque full plate on ${atom.id || ('atom-' + (i + 1))} exposes ~${Math.round(overhang)}px of canvas edge under camera pan/roll/shake.`,
          fix: 'Fix: raise camera zoom scale margin (s >= 1.15), reduce pan/roll/shake amplitude, or switch the plate to transparent parts[] over a background.',
        });
      }
    }
  }

  if (hasActiveBackground(show && show.bg)) {
    const ratio = opaqueFullAtoms / atoms.length;
    if (ratio > 0.8) {
      warnings.push({
        code: 'bg_occluded_by_full_plate',
        category: 'rhythm',
        message: `${opaqueFullAtoms}/${atoms.length} atoms (${Math.round(ratio * 100)}%) draw opaque full plates over an active background, hiding BG motion/locations.`,
        fix: 'Fix: author transparent PNG cutouts in layout parts[] (use prep-cutouts.cjs) or playable strip layouts, or set show.bg.key_white = true for white-backdrop art.',
      });
    }
  }

  if (totalDur >= 10 && !hasMicroFrames && !hasStrip) {
    const density = plateTransitions / totalDur;
    if (density < 2.0) {
      warnings.push({
        code: 'low_action_density',
        category: 'rhythm',
        message: `Action density is ${density.toFixed(2)} pose/plate transitions/sec over ${totalDur.toFixed(2)}s (< 2.0/s) with no micro_frames or playable strip.`,
        fix: 'Fix: shorten beat durations with 2+ poses/sec, add atom.micro_frames (2-4 sub-frames), or use a playable strip layout (12-16 fps).',
      });
    }
  }

  return warnings;
}

function loadLayouts(repo, show) {
  const layouts = {};
  const keys = new Set((show.atoms || []).map((atom) => atom && atom.hero && atom.hero.layout_source).filter(Boolean));
  for (const key of keys) {
    const file = publicFile(repo, key);
    if (!fs.existsSync(file)) continue;
    layouts[key] = readJson(file);
  }
  return layouts;
}

function classifyLint(raw) {
  const findings = (raw.findings || []).map((finding) => {
    const structural = finding.category === 'structural';
    return {
      code: finding.code,
      message: finding.message,
      fix: finding.fix,
      ...(finding.atom_id ? { atom_id: finding.atom_id } : {}),
      ...(Number.isInteger(finding.atom_index) ? { atom_index: finding.atom_index } : {}),
      category: finding.category || (structural ? 'structural' : 'rhythm'),
      severity: structural ? 'error' : 'warn',
      blocksClaim: structural,
      blocksBake: false,
    };
  });
  const errorCount = findings.filter((finding) => finding.severity === 'error').length;
  const warnCount = findings.filter((finding) => finding.severity === 'warn').length;
  return {
    kind: 'hm-hf-06-lint',
    gate: 'HM-HF-06',
    order: ['lint', 'peek', 'claim'],
    contract: raw.contract,
    show_id: raw.show_id || '',
    panel_severity: 'warn',
    panel_blocks_bake: false,
    error_count: errorCount,
    warn_count: warnCount,
    claim_blocked: errorCount > 0,
    clean_of_errors: errorCount === 0,
    by_code: raw.by_code || {},
    findings,
  };
}

function countedErrors(lint) {
  const fromFindings = (lint.findings || []).filter((finding) => finding && (finding.severity === 'error' || finding.blocksClaim === true)).length;
  const declared = Number.isFinite(+lint.error_count) ? +lint.error_count : 0;
  return Math.max(fromFindings, declared);
}

function lintPaths(outDir) {
  return {
    lint: path.join(outDir, LINT_NAME),
    peek: path.join(outDir, PEEK_NAME),
    claim: path.join(outDir, CLAIM_NAME),
  };
}

function readLintOrThrow(outDir) {
  const file = lintPaths(outDir).lint;
  if (!fs.existsSync(file)) {
    throw new Error('claim blocked: ' + file + ' is missing. Run lint first.');
  }
  const lint = readJson(file);
  if (lint.kind !== 'hm-hf-06-lint') throw new Error('claim blocked: ' + file + ' is not an HM-HF-06 lint report.');
  return { file, lint };
}

async function runLint(opt) {
  if (!opt.repo || !opt.show || !opt.out) throw new Error('--repo, --show and --out are required\n' + usage());
  const repo = path.resolve(opt.repo);
  const showPath = path.resolve(opt.show);
  const outDir = path.resolve(opt.out);
  const engine = loadEngine(repo);
  const show = readJson(showPath);
  const presets = loadPresets(repo);
  const layouts = loadLayouts(repo, show);
  const raw = engine.lintShow(
    { show, layouts, media: [], assets: {} },
    { cameraPresets: presets.cameraPresets, fxPresets: presets.fxPresets, cutPresets: presets.cutPresets, layouts }
  );
  const craftWarnings = collectCraftWarnings(show, layouts, presets, engine);
  if (craftWarnings.length) {
    raw.findings = (raw.findings || []).concat(craftWarnings);
    raw.by_code = Object.assign({}, raw.by_code || {});
    for (const w of craftWarnings) {
      raw.by_code[w.code] = (raw.by_code[w.code] || 0) + 1;
    }
  }
  const report = classifyLint(raw);
  report.source_show = path.relative(repo, showPath) || showPath;
  const files = lintPaths(outDir);
  unlinkIfPresent(files.peek);
  unlinkIfPresent(files.claim);
  writeJson(files.lint, report);
  console.log(JSON.stringify(report, null, 2));
  if (report.claim_blocked) {
    console.error('lint: ' + report.error_count + ' Error(s), ' + report.warn_count + ' warning(s), claim blocked');
    process.exitCode = 1;
    return;
  }
  console.error('lint: 0 Errors, ' + report.warn_count + ' warning(s), claim allowed after peek');
}

async function runPeek(opt) {
  if (!opt.repo || !opt.show || !opt.out) throw new Error('--repo, --show and --out are required\n' + usage());
  const repo = path.resolve(opt.repo);
  const showPath = path.resolve(opt.show);
  const outDir = path.resolve(opt.out);
  const files = lintPaths(outDir);
  let lintFile;
  try {
    lintFile = readLintOrThrow(outDir);
  } catch (error) {
    throw new Error(String(error.message).replace(/^claim blocked:/, 'peek blocked:'));
  }
  const errors = countedErrors(lintFile.lint);
  if (errors > 0 || lintFile.lint.claim_blocked === true || lintFile.lint.clean_of_errors !== true) {
    unlinkIfPresent(files.peek);
    unlinkIfPresent(files.claim);
    throw new Error('peek blocked: lint reports ' + errors + ' Error(s). Frame Peek runs only after lint is clean of Errors.');
  }
  const show = readJson(showPath);
  const showId = String(show.show_id || '');
  if (lintFile.lint.show_id !== showId) {
    throw new Error('peek blocked: lint.json is for "' + lintFile.lint.show_id + '", not "' + showId + '". Run lint on this show first.');
  }
  const engine = loadEngine(repo);
  const presets = loadPresets(repo);
  const layouts = loadLayouts(repo, show);
  const composed = await engine.composeShow(show, {
    cameraPresets: presets.cameraPresets,
    fxPresets: presets.fxPresets,
    cutPresets: presets.cutPresets,
    loadJson: async (key) => {
      if (!layouts[key]) throw new Error('Missing layout ' + key);
      return layouts[key];
    },
  });
  if (!composed || composed.ok !== true) {
    const reason = composed && Array.isArray(composed.errors) ? composed.errors.join('\n') : 'compose failed';
    throw new Error('peek blocked: compose failed\n' + reason);
  }
  const plan = engine.framePeekPlan(show, composed);
  const peeks = (plan.peeks || []).map((peek) => ({
    index: peek.index,
    atom_index: peek.atom_index,
    atom_id: peek.atom_id,
    source_plate: peek.source_plate,
    sample_kind: peek.sample_kind,
    t: peek.t,
    t_nominal: peek.t_nominal,
    clamped: peek.clamped === true,
    filename: peek.filename,
  }));
  const artifact = {
    kind: 'hm-hf-06-frame-peek',
    gate: 'HM-HF-06',
    show_id: plan.show_id,
    engine: 'HMComposeClient.framePeekPlan',
    compose: 'HMComposeClient.composeShow',
    pixel_export: 'skills/html-motion-composer/scripts/export-project.cjs',
    portable_project: 'skills/html-motion-composer/scripts/build-project.cjs',
    lint_digest: digestFile(files.lint),
    duration_s: plan.duration_s,
    atom_count: plan.atom_count,
    peek_count: peeks.length,
    peeks,
    png_policy: 'This file names the editor Frame Peek PNGs. It does not write PNG bytes. Pixel export stays on export-project.cjs or the editor download, under gitignored work/qa/.',
  };
  unlinkIfPresent(files.claim);
  writeJson(files.peek, artifact);
  console.log(JSON.stringify(artifact, null, 2));
  console.error('peek: ' + artifact.peek_count + ' frame(s) for ' + artifact.show_id);
}

function runClaim(opt) {
  if (!opt.out) throw new Error('--out is required\n' + usage());
  const outDir = path.resolve(opt.out);
  const files = lintPaths(outDir);
  const { file, lint } = readLintOrThrow(outDir);
  const errors = countedErrors(lint);
  if (errors > 0 || lint.claim_blocked === true || lint.clean_of_errors !== true) {
    unlinkIfPresent(files.claim);
    throw new Error('claim blocked: ' + errors + ' Error(s) remain. Fix the show, re-run lint, then peek, then claim.');
  }
  if (!fs.existsSync(files.peek)) {
    unlinkIfPresent(files.claim);
    throw new Error('claim blocked: ' + files.peek + ' is missing. Run peek after a clean lint.');
  }
  const peek = readJson(files.peek);
  if (peek.kind !== 'hm-hf-06-frame-peek') throw new Error('claim blocked: frame-peek.json is not an HM-HF-06 peek.');
  if (peek.show_id !== lint.show_id) throw new Error('claim blocked: peek show_id does not match lint.json.');
  if (!Array.isArray(peek.peeks) || peek.peeks.length < 1) throw new Error('claim blocked: frame peek has no frames.');
  if (peek.lint_digest !== digestFile(file)) {
    unlinkIfPresent(files.claim);
    throw new Error('claim blocked: frame peek does not match the current lint.json. Run peek again.');
  }
  const claim = {
    kind: 'hm-hf-06-claim',
    gate: 'HM-HF-06',
    ok: true,
    order: ['lint', 'peek', 'claim'],
    show_id: lint.show_id,
    error_count: 0,
    warn_count: lint.warn_count || 0,
    peek_count: peek.peek_count,
    lint: LINT_NAME,
    peek: PEEK_NAME,
    lint_digest: peek.lint_digest,
  };
  writeJson(files.claim, claim);
  console.log(JSON.stringify(claim, null, 2));
  console.error('claim: done ' + claim.show_id);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === '--help' || command === '-h') {
    console.log(usage());
    return;
  }
  const opt = parseArgs(rest);
  if (command === 'lint') await runLint(opt);
  else if (command === 'peek') await runPeek(opt);
  else if (command === 'claim') runClaim(opt);
  else throw new Error('Unknown command ' + command + '\n' + usage());
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  });
}

module.exports = { classifyLint, collectCraftWarnings, countedErrors, usage };
