'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = path.resolve(__dirname, '..');
const { encodePngRgba, decodePng } = require(path.join(REPO, 'skills/html-motion-composer/scripts/prep-cutouts.cjs'));
const { createToolset } = require(path.join(REPO, 'mcp/hm-studio-mcp/tools.cjs'));

require(path.join(REPO, 'public/ui/import-security.js'));
require(path.join(REPO, 'public/ui/project-media.js'));
require(path.join(REPO, 'public/ui/html-import.js'));
require(path.join(REPO, 'public/ui/strip-sampler.js'));
require(path.join(REPO, 'public/ui/compose-client.js'));

const HTML = globalThis.HMHtmlImport;
const StripAdapter = globalThis.HMStripAdapter;
const StripSampler = globalThis.HMStripSampler;
const Compose = globalThis.HMComposeClient;

function makeRgbaPng(w, h, painter) {
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = painter(x, y, w, h);
      const o = (y * w + x) * 4;
      rgba[o] = r;
      rgba[o + 1] = g;
      rgba[o + 2] = b;
      rgba[o + 3] = a;
    }
  }
  return encodePngRgba(w, h, rgba);
}

function makeTempRepo(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  fs.mkdirSync(path.join(dir, 'public', 'assets'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'public', 'shows'), { recursive: true });
  fs.symlinkSync(path.join(REPO, 'public', 'ui'), path.join(dir, 'public', 'ui'));
  fs.symlinkSync(path.join(REPO, 'public', 'presets'), path.join(dir, 'public', 'presets'));
  return dir;
}

function writeSynthMultiLayerFixture(tmpRepo) {
  const bgDir = path.join(tmpRepo, 'public/assets/synth-bg');
  const charDir = path.join(tmpRepo, 'public/assets/synth-char');
  const stripDir = path.join(tmpRepo, 'public/assets/synth-strip');
  const fgDir = path.join(tmpRepo, 'public/assets/synth-fg');
  for (const d of [bgDir, charDir, stripDir, fgDir]) fs.mkdirSync(d, { recursive: true });

  fs.writeFileSync(path.join(bgDir, 'bg_a.png'), makeRgbaPng(16, 9, (x) => [30 + x * 4, 48, 86, 255]));
  fs.writeFileSync(path.join(bgDir, 'bg_b.png'), makeRgbaPng(16, 9, (x) => [92, 34 + x * 3, 44, 255]));

  // Transparent cutout character pose (edges alpha=0, body alpha=255)
  fs.writeFileSync(path.join(charDir, 'pose_a.png'), makeRgbaPng(16, 16, (x, y) => (
    x >= 4 && x <= 11 && y >= 2 && y <= 14 ? [220, 60, 70, 255] : [0, 0, 0, 0]
  )));
  fs.writeFileSync(path.join(charDir, 'layout.json'), JSON.stringify({
    P01: {
      kind: 'duo',
      floor: 684,
      parts: [{ src: 'pose_a.png', x: 380, y: 180, w: 520, h: 504 }],
      shadows: [{ cx: 640, cy: 684, rx: 120, ry: 16 }],
    },
  }, null, 2));

  // Non-canonical playable 4-frame horizontal strip (4 * 16 x 16 = 64 x 16)
  fs.writeFileSync(path.join(stripDir, 'dash_strip.png'), makeRgbaPng(64, 16, (x, y) => {
    const frame = Math.floor(x / 16);
    const lx = x % 16;
    return lx >= 3 + frame && lx <= 12 && y >= 2 && y <= 14 ? [60 + frame * 40, 190, 235, 255] : [0, 0, 0, 0];
  }));
  fs.writeFileSync(path.join(stripDir, 'layout.json'), JSON.stringify({
    P01: {
      kind: 'duo',
      floor: 684,
      strip: {
        id: 'synth_dash_strip',
        src: 'dash_strip.png',
        geometry: { frames: 4, w: 16, h: 16, body_h: 16 },
        cadence: { secondsPerCell: 1 / 12 },
        policy: { kind: 'repeat' },
        metadata: {
          smoothing: true,
          stage_x: 520,
          stage_y: 660,
        },
      },
    },
  }, null, 2));

  // Foreground prop (transparent cutout)
  fs.writeFileSync(path.join(fgDir, 'pillar.png'), makeRgbaPng(12, 24, (x) => (
    x >= 3 && x <= 8 ? [50, 42, 38, 255] : [0, 0, 0, 0]
  )));

  const show = {
    show_id: 'hm-ai-03-synth-multilayer',
    title: 'HM-AI-03 Multi-Layer Synth Fight',
    duration_target_s: 1.0,
    floor_y: 684,
    grounded: true,
    chars: { L: { name: 'Red Blade' }, R: { name: 'Blue Guard' } },
    bg: {
      locations: [
        { id: 'loc-1', src: 'assets/synth-bg/bg_a.png', t0: 0, t1: 0.5, motion: { preset: 'scroll_left', amount: 0.6, speed_px_s: 360 } },
        { id: 'loc-2', src: 'assets/synth-bg/bg_b.png', t0: 0.5, t1: 1.0, motion: { preset: 'push_in', amount: 0.4 } },
      ],
    },
    fg: {
      cam: { preset: 'parallax', amount: 0.5 },
      props: [
        {
          id: 'fg-pillar',
          src: 'assets/synth-fg/pillar.png',
          t_start: 0,
          t_end: 1.0,
          x: 220,
          y: 520,
          scale: 1,
          z: 10,
          pass_by: { enabled: true, direction: 'left', speed_px_s: 520, parallax_mult: 1.8, spacing_px: 1400 },
        },
      ],
    },
    overlays: [],
    atoms: [
      {
        id: 'beat-01',
        label: 'Cutout clash',
        kind: 'duo',
        duration_s: 0.5,
        plates_needed: 1,
        pose_mode: 'hero',
        motion: { family: 'fight', beat_class: 'slash' },
        hero: { layout_source: 'assets/synth-char/layout.json', plates: ['P01'] },
        camera: { preset: 'eye_push', ease: 'punch_in' },
        fx_hooks: [
          { type: 'impacts/hit-spark', source: 'pixelfx', t_rel: 0.2 },
          { type: 'leg_arc', t_rel: 0.15 },
        ],
      },
      {
        id: 'beat-02',
        label: 'Playable strip dash',
        kind: 'duo',
        duration_s: 0.5,
        plates_needed: 1,
        pose_mode: 'hero',
        motion: { family: 'fight', beat_class: 'counter' },
        hero: { layout_source: 'assets/synth-strip/layout.json', plates: ['P01'] },
        camera: { preset: 'static_hold' },
        cut: { preset: 'slash_wipe', dur_s: 0.14, dir: 1 },
        fx_hooks: [{ type: 'shake', t_rel: 0.1, params: { amp: 8, dur: 0.18 } }],
      },
    ],
  };
  const showPath = path.join(tmpRepo, 'public/shows/synth-multilayer.json');
  fs.writeFileSync(showPath, JSON.stringify(show, null, 2) + '\n');
  return { show, showPath };
}

test('Slice A.1 & A.2: bg.locations[] + playable entry.strip build, lint/peek/claim, and canonicalize cleanly in both build-project.cjs and MCP export', async () => {
  const tmpRepo = makeTempRepo('hm-ai-03-slice-a-');
  const { showPath } = writeSynthMultiLayerFixture(tmpRepo);
  const qaDir = path.join(tmpRepo, 'work/qa/synth');
  const outProj = path.join(tmpRepo, 'out.project.json');
  const outHtml = path.join(tmpRepo, 'out.motion.html');

  // 1. Frame-QA lint -> peek -> claim must succeed without overlappingLocationId crash
  const frameQa = path.join(REPO, 'skills/html-motion-composer/scripts/frame-qa.cjs');
  const lintRun = spawnSync(process.execPath, [frameQa, 'lint', '--repo', tmpRepo, '--show', showPath, '--out', qaDir], { encoding: 'utf8' });
  assert.equal(lintRun.status, 0, lintRun.stderr);
  const lintJson = JSON.parse(fs.readFileSync(path.join(qaDir, 'lint.json'), 'utf8'));
  assert.equal(lintJson.error_count, 0, JSON.stringify(lintJson.findings));
  assert.equal(lintJson.claim_blocked, false);

  const peekRun = spawnSync(process.execPath, [frameQa, 'peek', '--repo', tmpRepo, '--show', showPath, '--out', qaDir], { encoding: 'utf8' });
  assert.equal(peekRun.status, 0, peekRun.stderr);
  const claimRun = spawnSync(process.execPath, [frameQa, 'claim', '--out', qaDir], { encoding: 'utf8' });
  assert.equal(claimRun.status, 0, claimRun.stderr);

  // 2. build-project.cjs --emit-html canonicalizes entry.strip via HMStripAdapter and emits valid editable HTML
  const buildScript = path.join(REPO, 'skills/html-motion-composer/scripts/build-project.cjs');
  const buildRun = spawnSync(process.execPath, [
    buildScript, '--repo', tmpRepo, '--show', showPath, '--out', outProj, '--emit-html', outHtml,
  ], { encoding: 'utf8' });
  assert.equal(buildRun.status, 0, buildRun.stderr);

  const html = fs.readFileSync(outHtml, 'utf8');
  const parsed = HTML.parseMotionHtml(html, { fileName: 'out.motion.html' });
  assert.equal(parsed.kind, 'hm-project-data');
  assert.deepEqual(parsed.warnings, []);
  assert.doesNotThrow(() => StripAdapter.validateProject(parsed.project));

  const stripAtom = parsed.project.show.atoms[1];
  assert.match(stripAtom.hero.layout_source, /^imports\/[^/]+\/layout\.json$/);
  const stripMedia = parsed.project.media.find((m) => m.strip);
  assert.ok(stripMedia, 'canonical strip media entry must exist');
  assert.equal(stripMedia.strip.metadata.smoothing, true);
  assert.equal(stripMedia.strip.metadata.stage_x, 520);
  assert.equal(stripMedia.strip.metadata.stage_y, 660);
  assert.ok(parsed.project.assets[stripMedia.src], 'canonical strip PNG data URI must be embedded');

  // Re-compose parsed project cleanly
  const recomposed = await Compose.composeShow(parsed.project.show, {
    cameraPresets: JSON.parse(fs.readFileSync(path.join(REPO, 'public/presets/camera_presets.json'), 'utf8')),
    fxPresets: JSON.parse(fs.readFileSync(path.join(REPO, 'public/presets/fx_presets.json'), 'utf8')),
    cutPresets: JSON.parse(fs.readFileSync(path.join(REPO, 'public/presets/cut_transitions.json'), 'utf8')),
    layouts: parsed.project.layouts,
    loadJson: async (rel) => parsed.project.layouts[rel],
  });
  assert.equal(recomposed.ok, true, (recomposed.errors || []).join('; '));
  assert.equal(recomposed.timeline.bg.locations.length, 2);

  // 3. MCP hm_export_editable_html parity with canonical strip + bg.locations[]
  const tools = createToolset({ workspaceRoot: tmpRepo, repoRoot: tmpRepo });
  const mcpRes = await tools.callTool('hm_export_editable_html', {
    path: 'public/shows/synth-multilayer.json',
    out_html: 'mcp-export.motion.html',
  });
  assert.equal(mcpRes.ok, true);
  const mcpHtml = fs.readFileSync(path.join(tmpRepo, 'mcp-export.motion.html'), 'utf8');
  const mcpParsed = HTML.parseMotionHtml(mcpHtml, { fileName: 'mcp-export.motion.html' });
  assert.equal(mcpParsed.kind, 'hm-project-data');
  assert.doesNotThrow(() => StripAdapter.validateProject(mcpParsed.project));
  const mcpStripMedia = mcpParsed.project.media.find((m) => m.strip);
  assert.ok(mcpStripMedia);
  assert.equal(mcpStripMedia.strip.metadata.smoothing, true);
  assert.equal(mcpStripMedia.strip.metadata.stage_x, 520);
  assert.equal(mcpStripMedia.strip.metadata.stage_y, 660);
});

test('Slice A.3: strip-sampler preserves pixel-art defaults while supporting opt-in smoothing and stage_x/stage_y', () => {
  const baseStrip = {
    geometry: { frames: 4, w: 64, h: 64, body_h: 64 },
    cadence: { secondsPerCell: 1 / 12 },
    policy: { kind: 'repeat' },
    floor_y: 684,
  };
  const fakeImg = { width: 256, height: 64 };
  const calls = [];
  const makeCtx = () => ({
    imageSmoothingEnabled: true,
    save() {},
    restore() {},
    drawImage(...args) { calls.push({ smoothing: this.imageSmoothingEnabled, args }); },
  });

  // Default: pixel-art crisp (smoothing=false) and centered at x=640, footY=684
  const ctxDefault = makeCtx();
  const sampleDefault = StripSampler.drawStripFrame(ctxDefault, fakeImg, baseStrip, 0.1, 684);
  assert.equal(calls.at(-1).smoothing, false);
  assert.equal(sampleDefault.rect.destX + sampleDefault.rect.destW / 2, 640);
  assert.equal(sampleDefault.rect.destY + sampleDefault.rect.destH, 684);

  // Opt-in smooth anime scaling + stage offset
  const ctxSmooth = makeCtx();
  const smoothStrip = Object.assign({}, baseStrip, { metadata: { smoothing: true, stage_x: 500, stage_y: 640 } });
  const sampleSmooth = StripSampler.drawStripFrame(ctxSmooth, fakeImg, smoothStrip, 0.1, 684);
  assert.equal(calls.at(-1).smoothing, true);
  assert.equal(sampleSmooth.rect.destX + sampleSmooth.rect.destW / 2, 500);
  assert.equal(sampleSmooth.rect.destY + sampleSmooth.rect.destH, 640);
});

test('Slice B.1: 4 SKILL.md quick-cards are concise and cover multi-layer defaults, CLI, and MCP', () => {
  const cards = [
    { rel: 'skills/html-motion-composer/SKILL.md', name: 'html-motion-composer', mustMatch: [/multi-layer/i, /prep-cutouts\.cjs/, /hm_show_patch|npm run mcp/] },
    { rel: 'skills/hm-bg-scene-author/SKILL.md', name: 'hm-bg-scene-author', mustMatch: [/--location/, /--replace/, /--format show/] },
    { rel: 'skills/hm-fg-layer-author/SKILL.md', name: 'hm-fg-layer-author', mustMatch: [/pass-by|pass_by/, /breakable|break/, /hm_show_patch/] },
    { rel: 'skills/hm-compose-fx-impact/SKILL.md', name: 'hm-compose-fx-impact', mustMatch: [/--pack sakuga/, /stamp-action-density\.cjs/, /hm_show_patch/] },
  ];
  for (const card of cards) {
    const text = fs.readFileSync(path.join(REPO, card.rel), 'utf8');
    const lines = text.trim().split('\n');
    assert.ok(lines.length <= 30, `${card.rel} has ${lines.length} lines (expected <= 30)`);
    assert.match(text, new RegExp(`^---\\nname: ${card.name}\\n`));
    for (const rx of card.mustMatch) {
      assert.match(text, rx, `${card.rel} missing ${rx}`);
    }
  }
});

test('Slice B.2: prep-cutouts.cjs slices grid, removes edge + enclosed white holes, trims, verifies alpha, and fails closed on opaque sheets', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hm-ai-03-cutouts-'));
  const sheetPath = path.join(dir, 'sheet.png');
  const outDir = path.join(dir, 'out');

  // 40x40 2x2 grid on white (#FFFFFF); each 20x20 cell has a colored ring with an enclosed white hole inside!
  const sheetBuf = makeRgbaPng(40, 40, (x, y) => {
    const lx = x % 20;
    const ly = y % 20;
    const inRing = lx >= 4 && lx <= 15 && ly >= 4 && ly <= 15;
    const inHole = lx >= 8 && lx <= 11 && ly >= 8 && ly <= 11;
    if (inRing && !inHole) return [210, 45, 55, 255];
    return [255, 255, 255, 255];
  });
  fs.writeFileSync(sheetPath, sheetBuf);

  const script = path.join(REPO, 'skills/html-motion-composer/scripts/prep-cutouts.cjs');
  const res = spawnSync(process.execPath, [
    script, '--in', sheetPath, '--out-dir', outDir, '--cols', '2', '--rows', '2', '--prefix', 'hero', '--pad', '0', '--remove-holes', '--min-hole-px', '4',
  ], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);

  const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.cutouts.length, 4);
  for (const item of manifest.cutouts) {
    assert.equal(item.minAlpha, 0);
    assert.equal(item.maxAlpha, 255);
    assert.equal(item.w, 12);
    assert.equal(item.h, 12);
    assert.ok(item.layoutPart && item.layoutPart.src === item.file);
    const decoded = decodePng(fs.readFileSync(path.join(outDir, item.file)));
    // Center pixel of the trimmed 12x12 ring (at 5,5) was the enclosed white hole -> must be transparent!
    const centerAlpha = decoded.rgba[(5 * decoded.width + 5) * 4 + 3];
    assert.equal(centerAlpha, 0, 'enclosed white hole must be keyed to alpha=0');
    // Ring edge pixel (at 1,1) must remain opaque!
    const ringAlpha = decoded.rgba[(1 * decoded.width + 1) * 4 + 3];
    assert.equal(ringAlpha, 255, 'colored character pixels must remain opaque');
  }

  // Fail closed when fed a completely opaque dark image (minAlpha !== 0)
  const opaquePath = path.join(dir, 'opaque.png');
  fs.writeFileSync(opaquePath, makeRgbaPng(16, 16, () => [20, 30, 40, 255]));
  const failRes = spawnSync(process.execPath, [script, '--in', opaquePath, '--out-dir', path.join(dir, 'fail')], { encoding: 'utf8' });
  assert.notEqual(failRes.status, 0);
  assert.match(failRes.stderr, /alpha verification/i);
});

test('Slice B.3-B.6: bg author --location/--replace/--format show, wave1 weapon classes, sakuga cuts (0 white_flash), and stamp-action-density', () => {
  const tmpRepo = makeTempRepo('hm-ai-03-slice-b-');
  const { showPath } = writeSynthMultiLayerFixture(tmpRepo);

  // 1. hm-bg-scene-author --location --replace --format show
  const bgAuthor = path.join(REPO, 'skills/hm-bg-scene-author/scripts/author.cjs');
  const bgOut = path.join(tmpRepo, 'public/shows/bg-authored.json');
  const bgRun = spawnSync(process.execPath, [
    bgAuthor,
    '--repo', tmpRepo,
    '--project', showPath,
    '--out', bgOut,
    '--replace',
    '--format', 'show',
    '--location', 'id=phase-1,src=assets/synth-bg/bg_a.png,t0=0,t1=0.6,preset=scroll_left,speed-px-s=420,amount=0.7',
    '--location', 'id=phase-2,src=assets/synth-bg/bg_b.png,t0=0.6,t1=1.0,preset=push_in,amount=0.45',
  ], { encoding: 'utf8' });
  assert.equal(bgRun.status, 0, bgRun.stderr);
  const bgShow = JSON.parse(fs.readFileSync(bgOut, 'utf8'));
  assert.equal(bgShow.version, undefined, '--format show must emit bare show JSON');
  assert.equal(bgShow.show_id, 'hm-ai-03-synth-multilayer');
  assert.equal(bgShow.bg.base, undefined);
  assert.equal(bgShow.bg.motion, undefined);
  assert.equal(bgShow.bg.locations.length, 2);
  assert.equal(bgShow.bg.locations[0].motion.preset, 'scroll_left');
  assert.equal(bgShow.bg.locations[0].motion.speed_px_s, 420);
  assert.equal(bgShow.bg.locations[1].motion.preset, 'push_in');

  // 2. stamp-wave1-fx.cjs --all-action-beats includes weapon/anime classes (counter, slash, impact, finish, aerial)
  const wave1Show = JSON.parse(JSON.stringify(bgShow));
  const classes = ['counter', 'slash', 'impact', 'finish', 'aerial'];
  wave1Show.atoms = classes.map((cls, i) => ({
    id: `beat-0${i + 1}`,
    label: cls,
    kind: 'duo',
    duration_s: 0.4,
    plates_needed: 1,
    pose_mode: 'hero',
    motion: { family: 'fight', beat_class: cls },
    hero: { layout_source: 'assets/synth-char/layout.json', plates: ['P01'] },
    camera: { preset: 'eye_push' },
    fx_hooks: [],
  }));
  wave1Show.duration_target_s = 2.0;
  wave1Show.bg.locations = [
    { id: 'phase-1', src: 'assets/synth-bg/bg_a.png', t0: 0, t1: 1.0, motion: { preset: 'scroll_left', amount: 0.6, speed_px_s: 360 } },
    { id: 'phase-2', src: 'assets/synth-bg/bg_b.png', t0: 1.0, t1: 2.0, motion: { preset: 'push_in', amount: 0.4 } },
  ];
  const wave1In = path.join(tmpRepo, 'public/shows/wave1-in.json');
  const wave1Out = path.join(tmpRepo, 'public/shows/wave1-out.json');
  fs.writeFileSync(wave1In, JSON.stringify(wave1Show, null, 2));

  const wave1Script = path.join(REPO, 'skills/hm-compose-fx-impact/scripts/stamp-wave1-fx.cjs');
  const wRun = spawnSync(process.execPath, [
    wave1Script, '--repo', tmpRepo, '--show', wave1In, '--out', wave1Out, '--all-action-beats', '--fx', 'impacts/hit-spark',
  ], { encoding: 'utf8' });
  assert.equal(wRun.status, 0, wRun.stderr);
  const stampedWave1 = JSON.parse(fs.readFileSync(wave1Out, 'utf8'));
  for (const atom of stampedWave1.atoms) {
    assert.ok(atom.fx_hooks.some((h) => h.type === 'impacts/hit-spark'), `expected wave1 fx on beat_class=${atom.motion.beat_class}`);
  }

  // 3. stamp-cut-pack.cjs --pack sakuga emits slash_wipe / whip_cut / zoom_smash and ZERO white_flash
  const cutOut = path.join(tmpRepo, 'public/shows/cut-sakuga.json');
  const cutScript = path.join(REPO, 'skills/hm-compose-fx-impact/scripts/stamp-cut-pack.cjs');
  const cRun = spawnSync(process.execPath, [
    cutScript, '--repo', tmpRepo, '--show', wave1Out, '--out', cutOut, '--all', '--pack', 'sakuga',
  ], { encoding: 'utf8' });
  assert.equal(cRun.status, 0, cRun.stderr);
  const sakugaShow = JSON.parse(fs.readFileSync(cutOut, 'utf8'));
  const cuts = sakugaShow.atoms.slice(1).map((a) => a.cut && a.cut.preset);
  assert.deepEqual(cuts, ['slash_wipe', 'whip_cut', 'zoom_smash', 'slash_wipe']);
  assert.equal(cuts.includes('white_flash'), false);

  // 4. stamp-action-density.cjs delegates to MCP hm_show_patch for --profile, --mood, and parametric --fx
  const densOut = path.join(tmpRepo, 'public/shows/dense-out.json');
  const densScript = path.join(REPO, 'skills/hm-compose-fx-impact/scripts/stamp-action-density.cjs');
  const dRun = spawnSync(process.execPath, [
    densScript, '--repo', tmpRepo, '--show', cutOut, '--out', densOut,
    '--profile', 'anime_2f', '--mood', 'night_neon', '--fx', 'leg_arc', '--all',
  ], { encoding: 'utf8' });
  assert.equal(dRun.status, 0, dRun.stderr);
  const denseShow = JSON.parse(fs.readFileSync(densOut, 'utf8'));
  assert.equal(denseShow.mood.id, 'night_neon');
  assert.ok(denseShow.atoms.every((a) => Array.isArray(a.micro_frames) && a.micro_frames.length >= 1));
  assert.ok(denseShow.atoms.every((a) => a.fx_hooks.some((h) => h.type === 'leg_arc')));
});

test('Slice C: frame-qa.cjs emits non-blocking craft warnings on opaque slow slideshow and 0 craft warnings on dense multi-layer fight', () => {
  const tmpRepo = makeTempRepo('hm-ai-03-slice-c-');
  const bgDir = path.join(tmpRepo, 'public/assets/bg');
  const fullDir = path.join(tmpRepo, 'public/assets/full-plates');
  const cutoutDir = path.join(tmpRepo, 'public/assets/cutouts');
  for (const d of [bgDir, fullDir, cutoutDir]) fs.mkdirSync(d, { recursive: true });

  fs.writeFileSync(path.join(bgDir, 'street.png'), makeRgbaPng(16, 9, () => [40, 50, 70, 255]));
  fs.writeFileSync(path.join(fullDir, 'plate.png'), makeRgbaPng(16, 9, () => [120, 80, 60, 255]));
  fs.writeFileSync(path.join(fullDir, 'layout.json'), JSON.stringify({
    P01: { full: 'plate.png', kind: 'duo' },
    P02: { full: 'plate.png', kind: 'duo' },
    P03: { full: 'plate.png', kind: 'duo' },
    P04: { full: 'plate.png', kind: 'duo' },
    P05: { full: 'plate.png', kind: 'duo' },
    P06: { full: 'plate.png', kind: 'duo' },
  }));
  fs.writeFileSync(path.join(cutoutDir, 'hero.png'), makeRgbaPng(16, 16, (x, y) => (
    x >= 4 && x <= 11 && y >= 2 && y <= 14 ? [220, 60, 70, 255] : [0, 0, 0, 0]
  )));
  fs.writeFileSync(path.join(cutoutDir, 'layout.json'), JSON.stringify({
    P01: { kind: 'duo', parts: [{ src: 'hero.png', x: 400, y: 180, w: 480, h: 500 }] },
    P02: { kind: 'duo', parts: [{ src: 'hero.png', x: 420, y: 180, w: 480, h: 500 }] },
  }));

  // 1. Bad slideshow: 12s, 6 opaque full plates (0.5/s < 2.0/s), active scrolling BG occluded, aggressive pan/roll on atom 0, safe static_hold+shake on atom 1
  const badShow = {
    show_id: 'hm-ai-03-bad-slideshow',
    title: 'Bad slideshow',
    duration_target_s: 12.0,
    floor_y: 684,
    chars: { L: { name: 'A' }, R: { name: 'B' } },
    bg: {
      locations: [
        { id: 'loc-1', src: 'assets/bg/street.png', t0: 0, t1: 12.0, motion: { preset: 'scroll_left', amount: 0.6, speed_px_s: 400 } },
      ],
    },
    overlays: [],
    atoms: [0, 1, 2, 3, 4, 5].map((i) => ({
      id: `beat-0${i + 1}`,
      label: `Slow ${i + 1}`,
      kind: 'duo',
      duration_s: 2.0,
      plates_needed: 1,
      pose_mode: 'hero',
      motion: { family: 'fight', beat_class: 'clash' },
      hero: { layout_source: 'assets/full-plates/layout.json', plates: [`P0${i + 1}`] },
      camera: i === 0
        ? { preset: 'static_hold', params: { x: { type: 'const', v: 110 }, s: { type: 'const', v: 1.0 } } }
        : { preset: 'static_hold' },
      fx_hooks: i === 1 ? [{ type: 'shake', t_rel: 0.2, params: { amp: 12, dur: 0.2 } }] : [],
    })),
  };
  const badPath = path.join(tmpRepo, 'public/shows/bad.json');
  fs.writeFileSync(badPath, JSON.stringify(badShow, null, 2));

  const frameQa = path.join(REPO, 'skills/html-motion-composer/scripts/frame-qa.cjs');
  const badQa = path.join(tmpRepo, 'work/qa/bad');
  const badRun = spawnSync(process.execPath, [frameQa, 'lint', '--repo', tmpRepo, '--show', badPath, '--out', badQa], { encoding: 'utf8' });
  assert.equal(badRun.status, 0, badRun.stderr);
  const badLint = JSON.parse(fs.readFileSync(path.join(badQa, 'lint.json'), 'utf8'));
  assert.equal(badLint.error_count, 0);
  assert.equal(badLint.claim_blocked, false);

  const occlude = badLint.findings.find((f) => f.code === 'bg_occluded_by_full_plate');
  const density = badLint.findings.find((f) => f.code === 'low_action_density');
  const edge = badLint.findings.filter((f) => f.code === 'camera_edge_exposure');
  assert.ok(occlude && occlude.severity === 'warn' && occlude.blocksClaim === false);
  assert.ok(density && density.severity === 'warn' && density.blocksClaim === false);
  assert.equal(edge.length, 1, 'only beat-01 with unscaled pan should warn; beat-02 static_hold+shake is auto-scaled by renderer');
  assert.equal(edge[0].atom_id, 'beat-01');
  assert.equal(edge[0].severity, 'warn');
  assert.equal(edge[0].blocksClaim, false);

  // 2. Good multi-layer fight: 12s with transparent parts[] cutouts + 24 alternating 0.5s beats (= 2.0/s)
  const goodShow = {
    show_id: 'hm-ai-03-good-multilayer',
    title: 'Good multi-layer',
    duration_target_s: 12.0,
    floor_y: 684,
    chars: { L: { name: 'A' }, R: { name: 'B' } },
    bg: {
      locations: [
        { id: 'loc-1', src: 'assets/bg/street.png', t0: 0, t1: 12.0, motion: { preset: 'scroll_left', amount: 0.6, speed_px_s: 400 } },
      ],
    },
    overlays: [],
    atoms: Array.from({ length: 24 }, (_, i) => ({
      id: `beat-${String(i + 1).padStart(2, '0')}`,
      label: `Beat ${i + 1}`,
      kind: 'duo',
      duration_s: 0.5,
      plates_needed: 1,
      pose_mode: 'hero',
      motion: { family: 'fight', beat_class: 'clash' },
      hero: { layout_source: 'assets/cutouts/layout.json', plates: [i % 2 === 0 ? 'P01' : 'P02'] },
      camera: { preset: i % 2 === 0 ? 'eye_push' : 'low_rise' },
      fx_hooks: [],
    })),
  };
  const goodPath = path.join(tmpRepo, 'public/shows/good.json');
  fs.writeFileSync(goodPath, JSON.stringify(goodShow, null, 2));
  const goodQa = path.join(tmpRepo, 'work/qa/good');
  const goodRun = spawnSync(process.execPath, [frameQa, 'lint', '--repo', tmpRepo, '--show', goodPath, '--out', goodQa], { encoding: 'utf8' });
  assert.equal(goodRun.status, 0, goodRun.stderr);
  const goodLint = JSON.parse(fs.readFileSync(path.join(goodQa, 'lint.json'), 'utf8'));
  assert.equal(goodLint.error_count, 0);
  const craftCodes = new Set(['bg_occluded_by_full_plate', 'low_action_density', 'camera_edge_exposure']);
  assert.deepEqual(goodLint.findings.filter((f) => craftCodes.has(f.code)), []);
});

test('Golden demo invariant: daiyu-wang-five-seconds.json stays untouched (8 atoms, 5.00s)', () => {
  const demo = JSON.parse(fs.readFileSync(path.join(REPO, 'public/shows/daiyu-wang-five-seconds.json'), 'utf8'));
  assert.equal(demo.show_id, 'daiyu-wang-five-seconds');
  assert.equal(demo.atoms.length, 8);
  assert.equal(demo.atoms.reduce((s, a) => s + a.duration_s, 0), 5);
});
