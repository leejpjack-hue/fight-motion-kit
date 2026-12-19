'use strict';

/**
 * HM-AI-03 browser proof:
 * 1. Builds a self-contained synthetic multi-layer show (bg.locations[], transparent
 *    parts[], canonicalized playable entry.strip with smoothing + stage_x/stage_y,
 *    fg.props[] pass_by + break, Wave 1 + parametric FX, sakuga cut) via
 *    build-project.cjs --emit-html.
 * 2. Opens the standalone exported HTML in headless Chromium and verifies playback +
 *    canvas rendering across both beats with zero console/page errors.
 * 3. Reopens the exported HTML inside /ui/ via #projectInput and verifies zero
 *    console/page errors, zero missing-asset overlays, intact BG locations, FG props,
 *    canonical strip media, and live editing in the Composer.
 */

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const { encodePngRgba } = require(path.join(ROOT, 'skills/html-motion-composer/scripts/prep-cutouts.cjs'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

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

function buildSynthMultiLayerHtml() {
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'hm-ai-03-browser-'));
  fs.mkdirSync(path.join(tmpRepo, 'public', 'assets'), { recursive: true });
  fs.mkdirSync(path.join(tmpRepo, 'public', 'shows'), { recursive: true });
  fs.symlinkSync(path.join(ROOT, 'public', 'ui'), path.join(tmpRepo, 'public', 'ui'));
  fs.symlinkSync(path.join(ROOT, 'public', 'presets'), path.join(tmpRepo, 'public', 'presets'));

  const bgDir = path.join(tmpRepo, 'public/assets/bg');
  const charDir = path.join(tmpRepo, 'public/assets/char');
  const stripDir = path.join(tmpRepo, 'public/assets/strip');
  const fgDir = path.join(tmpRepo, 'public/assets/fg');
  for (const d of [bgDir, charDir, stripDir, fgDir]) fs.mkdirSync(d, { recursive: true });

  fs.writeFileSync(path.join(bgDir, 'street.png'), makeRgbaPng(32, 18, (x) => [28 + x * 3, 46, 88, 255]));
  fs.writeFileSync(path.join(bgDir, 'arena.png'), makeRgbaPng(32, 18, (x) => [96, 30 + x * 2, 42, 255]));

  fs.writeFileSync(path.join(charDir, 'cutout.png'), makeRgbaPng(32, 32, (x, y) => (
    x >= 8 && x <= 23 && y >= 4 && y <= 28 ? [230, 62, 74, 255] : [0, 0, 0, 0]
  )));
  fs.writeFileSync(path.join(charDir, 'layout.json'), JSON.stringify({
    P01: {
      kind: 'duo',
      floor: 684,
      parts: [{ src: 'cutout.png', x: 390, y: 180, w: 500, h: 504 }],
      shadows: [{ cx: 640, cy: 684, rx: 120, ry: 16 }],
    },
  }));

  fs.writeFileSync(path.join(stripDir, 'dash.png'), makeRgbaPng(128, 32, (x, y) => {
    const f = Math.floor(x / 32);
    const lx = x % 32;
    return lx >= 6 + f * 2 && lx <= 22 + f && y >= 4 && y <= 28 ? [50 + f * 40, 200, 240, 255] : [0, 0, 0, 0];
  }));
  fs.writeFileSync(path.join(stripDir, 'layout.json'), JSON.stringify({
    P01: {
      kind: 'duo',
      floor: 684,
      strip: {
        id: 'hero_dash_strip',
        src: 'dash.png',
        geometry: { frames: 4, w: 32, h: 32, body_h: 32 },
        cadence: { secondsPerCell: 1 / 12 },
        policy: { kind: 'repeat' },
        metadata: { smoothing: true, stage_x: 540, stage_y: 660 },
      },
    },
  }));

  fs.writeFileSync(path.join(fgDir, 'crate.png'), makeRgbaPng(24, 36, (x) => (
    x >= 4 && x <= 19 ? [70, 52, 40, 255] : [0, 0, 0, 0]
  )));

  const show = {
    show_id: 'hm-ai-03-browser-reopen',
    title: 'HM-AI-03 Multi-Layer Reopen Proof',
    duration_target_s: 1.0,
    floor_y: 684,
    grounded: true,
    chars: { L: { name: 'Red Blade' }, R: { name: 'Blue Guard' } },
    bg: {
      locations: [
        { id: 'loc-1', src: 'assets/bg/street.png', t0: 0, t1: 0.5, motion: { preset: 'scroll_left', amount: 0.6, speed_px_s: 360 } },
        { id: 'loc-2', src: 'assets/bg/arena.png', t0: 0.5, t1: 1.0, motion: { preset: 'push_in', amount: 0.45 } },
      ],
    },
    fg: {
      cam: { preset: 'parallax', amount: 0.55 },
      props: [
        {
          id: 'fg-passby',
          src: 'assets/fg/crate.png',
          t_start: 0,
          t_end: 1.0,
          x: 200,
          y: 540,
          scale: 1.1,
          z: 10,
          pass_by: { enabled: true, direction: 'left', speed_px_s: 520, parallax_mult: 1.8, spacing_px: 1400 },
        },
        {
          id: 'fg-breakable',
          src: 'assets/fg/crate.png',
          t_start: 0,
          t_end: 1.0,
          x: 980,
          y: 560,
          scale: 1.0,
          z: 12,
          effect: { type: 'break', t: 0.6 },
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
        hero: { layout_source: 'assets/char/layout.json', plates: ['P01'] },
        camera: { preset: 'eye_push', ease: 'punch_in' },
        fx_hooks: [
          { type: 'impacts/hit-spark', source: 'pixelfx', t_rel: 0.2 },
          { type: 'leg_arc', t_rel: 0.15 },
        ],
      },
      {
        id: 'beat-02',
        label: 'Strip dash counter',
        kind: 'duo',
        duration_s: 0.5,
        plates_needed: 1,
        pose_mode: 'hero',
        motion: { family: 'fight', beat_class: 'counter' },
        hero: { layout_source: 'assets/strip/layout.json', plates: ['P01'] },
        camera: { preset: 'static_hold' },
        cut: { preset: 'slash_wipe', dur_s: 0.14, dir: 1 },
        fx_hooks: [{ type: 'shake', t_rel: 0.12, params: { amp: 8, dur: 0.18 } }],
      },
    ],
  };

  const showPath = path.join(tmpRepo, 'public/shows/reopen.json');
  const outProj = path.join(tmpRepo, 'reopen.project.json');
  const outHtml = path.join(tmpRepo, 'reopen.motion.html');
  fs.writeFileSync(showPath, JSON.stringify(show, null, 2));

  const buildScript = path.join(ROOT, 'skills/html-motion-composer/scripts/build-project.cjs');
  const build = spawnSync(process.execPath, [
    buildScript, '--repo', tmpRepo, '--show', showPath, '--out', outProj, '--emit-html', outHtml,
  ], { encoding: 'utf8' });
  assert.equal(build.status, 0, 'build-project.cjs failed: ' + build.stderr);
  return { tmpRepo, outHtml };
}

function startServer(extraRoutes) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (extraRoutes && Object.prototype.hasOwnProperty.call(extraRoutes, urlPath)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(fs.readFileSync(extraRoutes[urlPath]));
        return;
      }
      let rel = urlPath === '/' ? 'ui/index.html' : urlPath.replace(/^\/+/, '');
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(PUB, rel);
      if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function launchBrowser() {
  const args = ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--disable-software-rasterizer'];
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, headless: true, args });
  }
  const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(macChrome)) {
    return chromium.launch({ executablePath: macChrome, headless: true, args });
  }
  return chromium.launch({ headless: true, args });
}

async function run() {
  const { outHtml } = buildSynthMultiLayerHtml();
  const srv = await startServer({ '/__hm_ai_03_standalone.html': outHtml });
  const browser = await launchBrowser();
  try {
    const port = srv.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Standalone HTML playback verification
    const standaloneCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const standalonePage = await standaloneCtx.newPage();
    const standaloneErrors = [];
    standalonePage.on('pageerror', (e) => standaloneErrors.push(`pageerror: ${e.message}`));
    standalonePage.on('console', (m) => { if (m.type() === 'error') standaloneErrors.push(`console.error: ${m.text()}`); });

    await standalonePage.goto(`${baseUrl}/__hm_ai_03_standalone.html`, { waitUntil: 'networkidle' });
    await standalonePage.waitForTimeout(300);
    const standaloneCheck = await standalonePage.evaluate(() => {
      const c = document.querySelector('canvas');
      if (!c) return { ok: false, reason: 'no canvas' };
      const ctx = c.getContext('2d');
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let nonWhite = 0;
      for (let i = 0; i < data.length; i += 64) {
        if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) nonWhite += 1;
      }
      return { ok: nonWhite > 50, nonWhite, width: c.width, height: c.height };
    });
    assert.equal(standaloneCheck.ok, true, 'standalone HTML must paint multi-layer canvas pixels: ' + JSON.stringify(standaloneCheck));
    assert.deepEqual(standaloneErrors, [], 'standalone HTML must have zero console/page errors');
    await standaloneCtx.close();

    // 2. Reopen in /ui/ Composer via #projectInput and verify full editability
    const uiCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await uiCtx.newPage();
    const uiErrors = [];
    page.on('pageerror', (e) => uiErrors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') uiErrors.push(`console.error: ${m.text()}`); });

    await page.goto(`${baseUrl}/ui/`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.HMStudio && window.HMStudio.project);

    await page.setInputFiles('#projectInput', outHtml);
    await page.waitForFunction(() => window.HMStudio?.project?.show?.show_id === 'hm-ai-03-browser-reopen', { timeout: 10000 });
    await page.waitForTimeout(250);

    const reopened = await page.evaluate(() => {
      const p = window.HMStudio.project;
      const missingHidden = document.getElementById('stageMissingOverlay')?.hidden;
      const stripMedia = (p.media || []).find((m) => m.strip);
      return {
        showId: p.show.show_id,
        atomCount: p.show.atoms.length,
        bgLocations: (p.show.bg && p.show.bg.locations) ? p.show.bg.locations.length : 0,
        fgProps: (p.show.fg && p.show.fg.props) ? p.show.fg.props.length : 0,
        hasCanonicalStrip: Boolean(stripMedia && /^imports\/[^/]+\/strip\.png$/.test(stripMedia.src)),
        stripMeta: stripMedia ? stripMedia.strip.metadata : null,
        missingHidden,
      };
    });
    assert.equal(reopened.showId, 'hm-ai-03-browser-reopen');
    assert.equal(reopened.atomCount, 2);
    assert.equal(reopened.bgLocations, 2);
    assert.equal(reopened.fgProps, 2);
    assert.equal(reopened.hasCanonicalStrip, true, 'canonical strip media must survive /ui/ reopen');
    assert.equal(reopened.stripMeta.smoothing, true);
    assert.equal(reopened.stripMeta.stage_x, 540);
    assert.equal(reopened.stripMeta.stage_y, 660);
    assert.equal(reopened.missingHidden, true, 'no missing-asset overlay should appear');

    // Scrub into beat-02 (playable strip + loc-2 BG + breakable FG prop) and verify non-white render + live edit
    await page.evaluate(() => {
      const scrub = document.getElementById('scrub');
      scrub.value = '0.72';
      scrub.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(200);
    const beat2Check = await page.evaluate(() => {
      const c = document.getElementById('stage');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let nonWhite = 0;
      for (let i = 0; i < d.length; i += 64) {
        if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) nonWhite += 1;
      }
      return { nonWhite, missingHidden: document.getElementById('stageMissingOverlay')?.hidden };
    });
    assert.ok(beat2Check.nonWhite > 50, 'beat-02 strip + loc-2 BG must render pixels');
    assert.equal(beat2Check.missingHidden, true);

    // Live edit check: switch to Clip tab and tweak duration/camera
    await page.click('label[for="shellFocusClip"]');
    await page.waitForTimeout(120);
    await page.selectOption('#camera', 'low_rise');
    await page.waitForTimeout(100);
    const editedCam = await page.evaluate(() => window.HMStudio.project.show.atoms[window.HMStudio.selectedIndex]?.camera?.preset);
    assert.equal(editedCam, 'low_rise');

    assert.deepEqual(uiErrors, [], '/ui/ reopen and edit must have zero console/page errors');
    await uiCtx.close();
    console.log('HM-AI-03 browser reopen proof: PASS');
  } finally {
    await browser.close();
    srv.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
