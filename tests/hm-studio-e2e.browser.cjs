'use strict';

/**
 * Comprehensive Playwright end-to-end test for HTML Motion Composer:
 * verifies modern-web-guidance accessibility/dialog/form-factor invariants
 * AND exercises every core view & interactive flow on desktop (1440x900)
 * and mobile phone (390x844, 360x740).
 */

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const SHOT_DIR = process.env.HM_SCREENSHOT_DIR || '';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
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
  try {
    return await chromium.launch({ headless: true, args });
  } catch (err) {
    const cacheDir = path.join(process.env.HOME || '', '.cache', 'ms-playwright');
    if (fs.existsSync(cacheDir)) {
      const dirs = fs.readdirSync(cacheDir).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
      for (const d of dirs) {
        const bin = path.join(cacheDir, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
        if (fs.existsSync(bin)) return chromium.launch({ executablePath: bin, headless: true, args });
      }
    }
    throw err;
  }
}

async function snap(page, name) {
  if (!SHOT_DIR) return;
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SHOT_DIR, name) });
}

async function assertA11yInvariants(page, label, { isMobile = false } = {}) {
  const res = await page.evaluate(({ isMobile }) => {
    const vw = document.documentElement.clientWidth;
    const overflowX = document.documentElement.scrollWidth - vw;

    const idCounts = new Map();
    for (const el of document.querySelectorAll('[id]')) idCounts.set(el.id, (idCounts.get(el.id) || 0) + 1);
    const duplicateIds = [...idCounts.entries()].filter(([, n]) => n > 1).map(([id]) => id);

    const brokenRefs = [];
    for (const el of document.querySelectorAll('label[for]')) {
      if (el.getAttribute('for') && !document.getElementById(el.getAttribute('for'))) brokenRefs.push(`label[for=${el.getAttribute('for')}]`);
    }
    for (const el of document.querySelectorAll('[aria-controls]')) {
      const c = el.getAttribute('aria-controls');
      if (!c || !document.getElementById(c)) brokenRefs.push(`aria-controls=${c}`);
    }
    for (const el of document.querySelectorAll('[aria-labelledby]')) {
      for (const id of (el.getAttribute('aria-labelledby') || '').trim().split(/\s+/).filter(Boolean)) {
        if (!document.getElementById(id)) brokenRefs.push(`aria-labelledby=${id}`);
      }
    }

    const dialogIssues = [];
    for (const dlg of document.querySelectorAll('dialog')) {
      if (!dlg.getAttribute('aria-labelledby')) dialogIssues.push(`${dlg.id}:missing-labelledby`);
      if (!dlg.querySelector('.dialog-close')) dialogIssues.push(`${dlg.id}:missing-close`);
      if (dlg.getAttribute('closedby') !== 'any') dialogIssues.push(`${dlg.id}:missing-closedby`);
    }

    const invalidLists = [];
    for (const list of document.querySelectorAll('[role="list"]')) {
      const bad = [...list.children].filter((c) => !c.hidden && getComputedStyle(c).display !== 'none' && c.getAttribute('role') !== 'listitem' && c.tagName !== 'LI');
      if (bad.length) invalidLists.push(list.id || list.className);
    }

    const isVisible = (el) => {
      if (el.hidden || el.closest('[hidden]')) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    const brokenImgs = [];
    const altlessImgs = [];
    for (const img of document.querySelectorAll('img')) {
      if (!img.hasAttribute('alt')) altlessImgs.push(img.id || '(anon)');
      if (isVisible(img) && img.getAttribute('src') && (!img.complete || img.naturalWidth === 0)) brokenImgs.push(img.id || img.src.slice(0, 40));
    }

    const unnamedControls = [];
    const sub24Desktop = [];
    const truncatedFilterTabs = [];
    const smallMobileInputs = [];

    for (const el of document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, summary')) {
      if (!isVisible(el) || el.classList.contains('shell-focus-input')) continue;
      let name = (el.getAttribute('aria-label') || '').trim();
      if (!name && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) {
        if (el.id) name = document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent?.trim() || '';
        if (!name && el.closest('label')) name = el.closest('label').textContent.trim();
      }
      if (!name && (el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'SUMMARY')) {
        name = el.textContent.trim();
      }
      if (!name) unnamedControls.push(el.id || el.tagName);

      const r = el.getBoundingClientRect();
      if (!isMobile && el.tagName === 'BUTTON' && (r.width < 23.5 || r.height < 23.5)) {
        sub24Desktop.push(`${el.id || el.className}(${Math.round(r.width)}x${Math.round(r.height)})`);
      }
      if (isMobile && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) {
        if (!['checkbox', 'radio', 'range', 'file', 'button', 'submit'].includes(el.type)) {
          const fsPx = parseFloat(getComputedStyle(el).fontSize);
          if (fsPx < 15.5) smallMobileInputs.push(`${el.id || el.tagName}(${fsPx.toFixed(1)}px)`);
        }
      }
    }

    for (const btn of document.querySelectorAll('.section-filter-bar button')) {
      if (isVisible(btn) && btn.scrollWidth > btn.clientWidth + 2) {
        truncatedFilterTabs.push(`${btn.textContent.trim()}(${btn.scrollWidth}>${btn.clientWidth})`);
      }
    }

    return {
      overflowX,
      duplicateIds,
      brokenRefs,
      dialogIssues,
      invalidLists,
      brokenImgs,
      altlessImgs,
      unnamedControls,
      sub24Desktop,
      truncatedFilterTabs,
      smallMobileInputs,
    };
  }, { isMobile });

  assert.ok(res.overflowX <= 2, `${label}: horizontal overflow ${res.overflowX}px`);
  assert.deepEqual(res.duplicateIds, [], `${label}: duplicate IDs`);
  assert.deepEqual(res.brokenRefs, [], `${label}: broken label/ARIA refs`);
  assert.deepEqual(res.dialogIssues, [], `${label}: dialog accessibility issues`);
  assert.deepEqual(res.invalidLists, [], `${label}: invalid role="list" containers`);
  assert.deepEqual(res.brokenImgs, [], `${label}: broken images`);
  assert.deepEqual(res.altlessImgs, [], `${label}: images missing alt`);
  assert.deepEqual(res.unnamedControls, [], `${label}: unnamed interactive controls`);
  assert.deepEqual(res.sub24Desktop, [], `${label}: desktop buttons under WCAG 2.5.8 24px target`);
  assert.deepEqual(res.truncatedFilterTabs, [], `${label}: truncated filter bar labels`);
  assert.deepEqual(res.smallMobileInputs, [], `${label}: mobile form inputs <16px (iOS zoom risk)`);
}

(async () => {
  let srv = null;
  let url = process.env.HM_BASE_URL;
  if (!url) {
    srv = await startServer();
    url = `http://127.0.0.1:${srv.address().port}/ui/`;
  }
  const browser = await launchBrowser();
  const runtimeErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', (e) => runtimeErrors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') runtimeErrors.push('console.error: ' + m.text()); });
    page.on('dialog', (d) => d.accept());

    // 1. Open Composer & verify initial 5.00s eight-plate demo on Preview
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.HMStudio?.project?.show?.show_id === 'daiyu-wang-five-seconds' && window.HMStudio.project.show.atoms.length === 8);
    await page.waitForTimeout(250);

    const init = await page.evaluate(() => ({
      previewChecked: document.getElementById('shellFocusPreview').checked,
      railLabels: [...document.querySelectorAll('nav.shell-rail .shell-rail-item')]
        .filter((el) => getComputedStyle(el).display !== 'none')
        .map((el) => el.querySelector('label').textContent.trim()),
      abEnabled: window.HMStudio.abEnabled,
      duration: window.HMStudio.duration,
    }));
    assert.equal(init.previewChecked, true, 'Preview is opening studio view');
    assert.deepEqual(init.railLabels, ['Media', 'Preview', 'Timeline', 'Clip', 'QA']);
    assert.equal(init.abEnabled, false, 'Single fight frame subject by default');
    assert.ok(Math.abs(init.duration - 5.0) < 0.01, '5.00s starter demo intact');
    await assertA11yInvariants(page, 'Desktop:Preview');
    await snap(page, 'e2e-d-preview.png');

    // 2. Preview view end-to-end interactions
    await page.click('#play');
    await page.waitForTimeout(220);
    const playedTime = await page.evaluate(() => window.HMStudio.time);
    await page.click('#play');
    assert.ok(playedTime > 0.02, `Play advances clock (${playedTime})`);

    await page.evaluate(() => {
      const s = document.getElementById('mobileStageScrub');
      s.value = '2.5';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.ok(Math.abs(await page.evaluate(() => window.HMStudio.time) - 2.5) < 0.05, 'Stage scrubber seeks clock');

    await page.click('#studioPreviewBeatList .studio-beat-chip:nth-child(3)');
    assert.equal(await page.evaluate(() => window.HMStudio.selectedIndex), 2, 'Beats deck chip selects clip 3');

    const durBefore = await page.evaluate(() => window.HMStudio.duration);
    await page.click('#studioQuickTrimPlus');
    assert.ok(Math.abs(await page.evaluate(() => window.HMStudio.duration) - (durBefore + 0.1)) < 0.02, 'Quick trim +0.1s works');
    await page.click('#studioQuickTrimMinus');
    assert.ok(Math.abs(await page.evaluate(() => window.HMStudio.duration) - durBefore) < 0.02, 'Quick trim -0.1s restores duration');

    await page.click('#abToggle');
    assert.equal(await page.evaluate(() => window.HMStudio.abEnabled && !document.getElementById('paneB').hidden), true, 'A/B compare opens Pane B');
    await page.click('#peekDiffToggle');
    assert.equal(await page.getAttribute('#peekDiffToggle', 'aria-pressed'), 'true', 'Diff overlay activates');
    await page.click('#peekDiffToggle');
    await page.click('#abToggle');
    assert.equal(await page.evaluate(() => !window.HMStudio.abEnabled && document.getElementById('paneB').hidden), true, 'A/B compare closes Pane B');

    await page.click('#safeGuidesToggle');
    assert.equal(await page.evaluate(() => !document.getElementById('safeGuidesOverlay').hidden), true, 'Safe guides toggle on');
    await page.click('#safeGuidesToggle');
    await page.click('#loop');
    assert.equal(await page.getAttribute('#loop', 'aria-pressed'), 'true', 'Loop toggles on');
    await page.click('#loop');

    // 2b. Kinetic Gallery (New Option 3) live Quick Beat Sheet & optical rack-focus
    const kgInit = await page.evaluate(() => {
      const img = document.getElementById('galleryLightwellImg');
      return {
        hasGalleryClass: document.body.classList.contains('studio-gallery'),
        lightwellLoaded: Boolean(img && img.complete && img.naturalWidth > 0),
        softWhilePaused: Boolean(img && img.classList.contains('is-soft')),
      };
    });
    assert.equal(kgInit.hasGalleryClass, true, 'Kinetic Gallery active on body');
    assert.equal(kgInit.lightwellLoaded, true, 'Sunlit stone light-well image loaded');
    assert.equal(kgInit.softWhilePaused, true, 'Optical rack-focus softens light-well while paused');
    await page.uncheck('#galleryRackFocus');
    await page.waitForFunction(() => getComputedStyle(document.getElementById('galleryLightwellImg')).filter === 'none', { timeout: 3000 });
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('galleryLightwellImg')).filter), 'none', 'Unchecking rack-focus resets filter to none');
    await page.check('#galleryRackFocus');
    await page.selectOption('#gallerySheetCam', 'eye_push');
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms[window.HMStudio.selectedIndex]?.camera?.preset), 'eye_push', 'Gallery sheet camera framing syncs to HMStudio');
    await page.click('#gallerySheetFx label:has-text("Hitstop")');
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms[window.HMStudio.selectedIndex]?.fx_hooks?.[0]?.type), 'hitstop_2f', 'Gallery sheet strike accent syncs to HMStudio');
    await page.click('#gallerySheetFx label:has-text("Clean")');
    await page.selectOption('#gallerySheetCam', 'static_hold');
    await page.click('#studioPreviewBeatList .studio-beat-chip:nth-child(1)');
    await page.waitForTimeout(80);

    // 3. Media view end-to-end: plate search, BG running preset, FG prop + pass-by + parallax, modal dialogs
    await page.click('label[for="shellFocusMedia"]');
    await page.waitForTimeout(180);
    if (await page.locator('#togglePlatePicker').isVisible()) {
      await page.click('#togglePlatePicker');
      await page.waitForTimeout(100);
    }
    await assertA11yInvariants(page, 'Desktop:Media');
    await snap(page, 'e2e-d-media.png');

    await page.fill('#mediaSearch', 'P01');
    await page.waitForTimeout(80);
    const filteredCards = await page.evaluate(() => [...document.querySelectorAll('#mediaGrid .media-card')].filter((c) => !c.hidden && getComputedStyle(c).display !== 'none').length);
    await page.fill('#mediaSearch', '');
    await page.waitForTimeout(80);
    const allCards = await page.evaluate(() => [...document.querySelectorAll('#mediaGrid .media-card')].filter((c) => !c.hidden && getComputedStyle(c).display !== 'none').length);
    assert.ok(filteredCards >= 1 && filteredCards < allCards, `Plate search filters (${filteredCards}/${allCards})`);

    await page.evaluate(() => { document.getElementById('backgroundMotionDetails').open = true; });
    await page.click('[data-bg-run-preset="city_jog"]');
    assert.equal(await page.inputValue('#backgroundMotion'), 'scroll_left', 'City Jog sets running scroll_left');
    assert.equal(await page.evaluate(() => !document.getElementById('bgRunParams').hidden), true, 'Running BG params visible');
    await page.click('#resetBackgroundMotion');

    const fgOpts = await page.evaluate(() => [...document.getElementById('fgLibrary').options].map((o) => o.value).filter(Boolean));
    assert.ok(fgOpts.length > 0, 'FG library options available');
    await page.selectOption('#fgLibrary', fgOpts[0]);
    await page.waitForTimeout(100);
    assert.match(await page.textContent('#fgCount'), /1 prop/);
    await page.evaluate(() => { document.getElementById('fgPassByBox').open = true; });
    await page.check('#fgPassByEnabled');
    assert.equal(await page.evaluate(() => !document.getElementById('fgPassByFields').hidden), true, 'FG pass-by fields open');
    await page.click('[data-fg-parallax="1"]');
    assert.equal(Number(await page.inputValue('#fgCamAmount')), 1, 'FG parallax preset applies');
    await page.click('#fgRemove');
    await page.waitForTimeout(100);
    assert.match(await page.textContent('#fgCount'), /0 props/);

    // Verify all Media dialogs open, have overscroll containment, and dismiss via backdrop click & Escape
    for (const [btnId, dlgId] of [
      ['#openTemplates', '#templateDialog'],
      ['#importProjectImages', '#projectMediaDialog'],
      ['#importStrip', '#stripDialog'],
      ['#openMarketSpritegenProof', '#marketSpritegenDialog'],
    ]) {
      await page.click(btnId);
      await page.waitForSelector(`${dlgId}[open]`);
      const overscroll = await page.evaluate((id) => getComputedStyle(document.querySelector(id)).overscrollBehavior, dlgId);
      assert.equal(overscroll, 'contain', `${dlgId} enforces overscroll-behavior: contain`);
      await page.mouse.click(5, 5);
      await page.waitForTimeout(120);
      assert.equal(await page.evaluate((id) => document.querySelector(id).open, dlgId), false, `${dlgId} dismisses on backdrop click`);
    }

    // 4. Timeline view end-to-end: Split, Undo, Duplicate, Delete, Fit, Track Mutes, Plate Jump
    await page.click('label[for="shellFocusTimeline"]');
    await page.waitForTimeout(180);
    await assertA11yInvariants(page, 'Desktop:Timeline');
    await snap(page, 'e2e-d-timeline.png');

    await page.evaluate(() => {
      const s = document.getElementById('scrub');
      s.value = '0.25';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.click('#splitClip');
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms.length), 9, 'Split adds clip');
    await page.click('#undo');
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms.length), 8, 'Undo reverts split');
    await page.click('#duplicate');
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms.length), 9, 'Duplicate adds clip');
    await page.click('#delete');
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms.length), 8, 'Delete removes clip');

    await page.click('#fitThree');
    assert.ok(Math.abs(await page.evaluate(() => window.HMStudio.duration) - 3) < 0.05, 'Fit 3s scales show');
    await page.click('#fitFive');
    assert.ok(Math.abs(await page.evaluate(() => window.HMStudio.duration) - 5) < 0.05, 'Fit 5s restores show');

    await page.click('#trackMuteFg');
    assert.equal(await page.getAttribute('#trackMuteFg', 'aria-pressed'), 'true');
    assert.equal(await page.getAttribute('#trackMuteFg', 'aria-label'), 'Show foreground track');
    await page.click('#trackMuteFg');
    assert.equal(await page.getAttribute('#trackMuteFg', 'aria-label'), 'Hide foreground track');

    await page.click('#trackMuteBg');
    assert.equal(await page.getAttribute('#trackMuteBg', 'aria-pressed'), 'true');
    assert.equal(await page.getAttribute('#trackMuteBg', 'aria-label'), 'Show background track');
    await page.click('#trackMuteBg');

    await page.click('#plateNext');
    assert.equal(await page.evaluate(() => window.HMStudio.selectedIndex), 1, 'Next plate jumps from P01 to P02');
    await page.click('#platePrev');
    assert.equal(await page.evaluate(() => window.HMStudio.selectedIndex), 0, 'Prev plate jumps back to P01');

    // 5. Clip view end-to-end: Micro-frames, Camera, FX stack & path, Caption+Style bug regression, Catalog, Filter bar
    await page.click('label[for="shellFocusClip"]');
    await page.waitForTimeout(180);
    await assertA11yInvariants(page, 'Desktop:Clip');
    await snap(page, 'e2e-d-clip.png');

    // Micro-frames 1-click film density + undo
    await page.click('#filmDensityRow button[data-film-density="anime_2f"]');
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => Array.isArray(window.HMStudio.project.show.atoms[0].micro_frames) && window.HMStudio.project.show.atoms[0].micro_frames.length > 0), true, 'Anime 2f density writes micro_frames');
    await assertA11yInvariants(page, 'Desktop:ClipWithMicroFrames');
    await page.click('#filmDensityRow button[data-film-density="clear"]');
    await page.waitForTimeout(80);

    // Camera preset + copy + reset
    await page.selectOption('#camera', 'low_rise');
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms[0].camera?.preset), 'low_rise', 'Camera preset updates atom');
    await page.click('#copyCam');
    assert.equal(await page.evaluate(() => !document.getElementById('pasteCam').disabled), true, 'Copy cam enables Paste cam');
    await page.click('#resetCamera');

    // FX chip + loc/size + path + profile toggle
    await page.click('#effectOptions button[data-effect="fist_pressure"]');
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => !document.getElementById('fxLocSizeBox').hidden && !document.getElementById('fxPathBox').hidden), true, 'Fist pressure shows FX loc/size & path');
    await assertA11yInvariants(page, 'Desktop:ClipWithFxStack');
    await page.click('#fxProfileComic');
    assert.equal(await page.getAttribute('#fxProfileComic', 'aria-pressed'), 'true');
    await page.click('#fxProfileFull');
    await page.click('#effectOptions button[data-effect="none"]');

    // Caption + Caption Style preservation regression check (typing without blur then choosing style must NOT overwrite caption!)
    await page.fill('#caption', 'BOOM!');
    await page.selectOption('#captionStyle', 'slam');
    await page.waitForTimeout(80);
    const capState = await page.evaluate(() => {
      const a = window.HMStudio.project.show.atoms[0];
      return { caption: a.caption, style: a.caption_style, inputVal: document.getElementById('caption').value };
    });
    assert.deepEqual(capState, { caption: 'BOOM!', style: 'slam', inputVal: 'BOOM!' }, 'Picking captionStyle preserves user-typed caption');
    await page.fill('#caption', '');
    await page.dispatchEvent('#caption', 'change');
    await page.selectOption('#captionStyle', '');

    // Catalog search + apply
    await page.fill('#catalogQueryInput', 'whip');
    await page.waitForTimeout(100);
    assert.ok(await page.evaluate(() => document.querySelectorAll('#catalogResults [role="option"]').length > 0), 'Catalog search finds whip hits');
    await page.click('#catalogApply');
    await page.fill('#catalogQueryInput', '');

    // Clip name sync to Preview deck
    const origClipName = await page.inputValue('#clipName');
    await page.fill('#clipName', 'Sync Clash Beat');
    await page.dispatchEvent('#clipName', 'change');
    await page.click('label[for="shellFocusPreview"]');
    await page.waitForTimeout(150);
    assert.equal(await page.textContent('#studioSelectedClipName'), 'Sync Clash Beat', 'Clip edit syncs to Preview Selected Clip card');
    await page.click('label[for="shellFocusClip"]');
    await page.fill('#clipName', origClipName);
    await page.dispatchEvent('#clipName', 'change');

    // 6. QA view end-to-end
    await page.click('label[for="shellFocusQa"]');
    await page.waitForTimeout(180);
    await assertA11yInvariants(page, 'Desktop:QA');
    await snap(page, 'e2e-d-qa.png');

    const peekButtons = await page.locator('#framePeekTrack button.peek-card').count();
    assert.ok(peekButtons >= 16, `Frame peek strip rendered ${peekButtons} peeks`);
    await page.locator('#framePeekTrack button.peek-card').nth(4).click();
    assert.ok(await page.evaluate(() => window.HMStudio.time) > 0.4, 'Clicking frame peek seeks clock');

    await page.click('#timelineJsonPanel summary');
    await page.click('#timelineJsonRefresh');
    assert.match(await page.textContent('#timelineJsonCount'), /8 atoms/);

    // 7. Export dialog + live offline downloads (Playable HTML, Current Frame PNG, Timing Pack) + Spike Scan
    await page.click('label[for="shellFocusPreview"]');
    await page.waitForTimeout(150);
    await page.click('#studioExportVideo');
    await page.waitForSelector('#exportDialog[open]');
    await page.waitForTimeout(150);
    await assertA11yInvariants(page, 'Desktop:ExportDialog');
    await snap(page, 'e2e-d-export.png');

    await page.click('#drawerToggle_bakeQaDock');
    await page.waitForTimeout(100);
    await page.click('#runSpikeScan');
    await page.waitForTimeout(350);
    assert.match(await page.textContent('#spikeScanStatus'), /frames scanned/i);

    for (const [label, btnId, extRe] of [
      ['Playable HTML', '#exportHtml', /\.html$/i],
      ['Current Frame PNG', '#exportFrame', /\.png$/i],
      ['Timing Pack', '#exportTiming', /\.json$/i],
    ]) {
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click(btnId)]);
      assert.match(dl.suggestedFilename(), extRe, `${label} filename matches`);
      const p = await dl.path();
      assert.ok(p && fs.statSync(p).size > 200, `${label} download is non-empty`);
    }
    // Backdrop click dismisses Export dialog cleanly
    await page.mouse.click(5, 5);
    await page.waitForTimeout(120);
    assert.equal(await page.evaluate(() => document.getElementById('exportDialog').open), false, 'Export dialog dismisses on backdrop click');

    // 8. Keyboard shortcuts + Blank/Empty path + Reload 5s starter demo
    await page.keyboard.press('?');
    await page.waitForSelector('#helpDialog[open]');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    await page.keyboard.press('e');
    await page.waitForSelector('#exportDialog[open]');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);

    await page.click('label[for="shellFocusMedia"]');
    await page.waitForTimeout(100);
    await page.click('#newProject');
    await page.waitForFunction(() => window.HMStudio.duration === 0 && !document.getElementById('emptyStage').hidden);
    const emptyText = await page.locator('#emptyStage').innerText();
    assert.match(emptyText, /No clips yet/);
    assert.match(emptyText, /No stand-in art is invented\./);
    await page.click('#emptyLoadDemo');
    await page.waitForFunction(() => window.HMStudio.project.show.show_id === 'daiyu-wang-five-seconds' && window.HMStudio.project.show.atoms.length === 8);
    await page.waitForTimeout(200);

    // 9. Phone viewport (390x844) across all 5 views + narrow 360x740 + Export bottom-sheet
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('label[for="shellFocusPreview"]');
    await page.waitForTimeout(220);

    const mobileFocusPad = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0);
    assert.ok(mobileFocusPad >= 70, `Mobile html scroll-padding-bottom clears fixed rail (${mobileFocusPad}px)`);

    await assertA11yInvariants(page, 'Phone390:Preview', { isMobile: true });
    await snap(page, 'e2e-m-preview.png');

    // Verify 05 Mobile Gesture Pad: HUD + hairline beat edge + 12 >=44px thumb pads + live FX stamp + native Popover menu
    const gpadInfo = await page.evaluate(() => {
      const pads = [...document.querySelectorAll('#gesturePadDeck .gpad-btn')];
      const hudR = document.getElementById('gesturePadHud').getBoundingClientRect();
      const stageR = document.getElementById('stage').getBoundingClientRect();
      const deckR = document.getElementById('gesturePadDeck').getBoundingClientRect();
      const railR = document.querySelector('nav.shell-rail').getBoundingClientRect();
      const slots = [...document.querySelectorAll('#gesturePadDeck > *')];
      return {
        slotCount: slots.length,
        padCount: pads.length,
        minPadH: Math.min(...pads.map((p) => Math.round(p.getBoundingClientRect().height))),
        hudAboveStage: hudR.bottom <= stageR.top + 16,
        deckBelowStage: deckR.top >= stageR.bottom - 2,
        deckAboveFold: deckR.bottom <= railR.top + 8,
      };
    });
    assert.equal(gpadInfo.slotCount, 12, 'Mobile Gesture Pad has 12 symmetrical 3x4 grid slots');
    assert.equal(gpadInfo.padCount, 13, 'Mobile Gesture Pad includes split Prev/Next beat buttons (13 buttons across 12 slots)');
    assert.ok(gpadInfo.minPadH >= 44, `All mobile Gesture Pad buttons >=44px (min=${gpadInfo.minPadH})`);
    assert.equal(gpadInfo.hudAboveStage, true, 'Gesture HUD sits cleanly above stage');
    assert.equal(gpadInfo.deckBelowStage, true, 'Gesture Pad sits cleanly below stage');
    assert.equal(gpadInfo.deckAboveFold, true, 'Gesture Pad fits above mobile bottom rail');

    await page.click('#gestureFx_hitstop_2f');
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms[0].fx_hooks?.[0]?.type), 'hitstop_2f', 'Mobile Gesture Pad stamps hitstop_2f live');

    // Verify single-row phone topbar (<= 64px) + mobile Project Menu popover
    const topbarH = await page.evaluate(() => Math.round(document.querySelector('header.topbar').getBoundingClientRect().height));
    assert.ok(topbarH <= 64, `Phone topbar stays compact single-row (${topbarH}px)`);
    await page.click('#mobileProjectMenuBtn');
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => document.getElementById('mobileProjectMenu').matches(':popover-open') || !document.getElementById('mobileProjectMenu').hidden), true, 'Mobile project menu popover opens');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);

    // Verify Mobile Preview 2-mode switch (Quick Pad <-> Beat Details): no stacked duplicate editors, 1-to-1 FX sync, live caption sync
    await page.click('#mobileModeDetails');
    await page.waitForTimeout(100);
    const detailsCheck = await page.evaluate(() => {
      const sheetR = document.getElementById('galleryQuickSheet').getBoundingClientRect();
      const stageR = document.getElementById('stage').getBoundingClientRect();
      const padVisible = getComputedStyle(document.getElementById('gesturePadDeck')).display !== 'none';
      const checkedFx = document.querySelector('#gallerySheetFx input:checked')?.value;
      return { sheetVisible: sheetR.height > 80, stageVisible: stageR.height > 120, padVisible, checkedFx };
    });
    assert.equal(detailsCheck.sheetVisible, true, 'Beat Details mode reveals Quick Beat Sheet');
    assert.equal(detailsCheck.stageVisible, true, 'Stage stays visible alongside Beat Details');
    assert.equal(detailsCheck.padVisible, false, 'Quick Pad hides cleanly when Beat Details mode is active');
    assert.equal(detailsCheck.checkedFx, 'hitstop_2f', 'Quick Beat Sheet syncs 1-to-1 with Gesture Pad FX');
    await snap(page, 'e2e-m-preview-details.png');

    // Live caption edit syncs without requiring blur
    await page.fill('#gallerySheetCaption', 'CRACK!');
    await page.waitForTimeout(240);
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms[0].caption), 'CRACK!', 'Beat caption syncs live while typing');
    await page.fill('#gallerySheetCaption', '');
    await page.waitForTimeout(240);

    // Switch back to Quick Pad and verify 1-tap HUD Undo
    await page.click('#mobileModePad');
    await page.waitForTimeout(80);
    await page.click('#gestureFx_fist_pressure');
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms[0].fx_hooks?.[0]?.type), 'fist_pressure', 'Fist FX stamps live');
    await page.click('#gestureHudUndo');
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => window.HMStudio.project.show.atoms[0].fx_hooks?.[0]?.type), 'hitstop_2f', '1-tap HUD Undo reverts last FX stamp');

    await page.click('#gestureCamDrawBtn');
    assert.equal(await page.getAttribute('#gestureCamDrawBtn', 'aria-pressed'), 'true', 'Cam Draw toggle activates');
    assert.match(await page.textContent('#gestureHudSub'), /Whip/, 'Cam Draw shows stroke direction legend');
    await page.click('#gestureCamDrawBtn');
    await page.click('#gestureRadialBtn');
    await page.waitForTimeout(100);
    const menuGeom = await page.evaluate(() => {
      const m = document.getElementById('gestureRadialMenu');
      const r = m.getBoundingClientRect();
      return {
        open: m.matches(':popover-open') || !m.hidden,
        expanded: document.getElementById('gestureRadialBtn').getAttribute('aria-expanded'),
        left: Math.round(r.left),
        right: Math.round(r.right),
        vw: window.innerWidth,
      };
    });
    assert.equal(menuGeom.open, true, 'Gesture actions popover opens');
    assert.equal(menuGeom.expanded, 'true', 'Actions trigger syncs aria-expanded');
    assert.ok(menuGeom.left >= 0 && menuGeom.right <= menuGeom.vw + 1, `Actions popover stays within viewport (${menuGeom.left}..${menuGeom.right} / ${menuGeom.vw})`);
    await snap(page, 'e2e-m-gesture-menu.png');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    await page.click('#gestureFx_none');
    await page.waitForTimeout(80);

    for (const [label, radio, shot] of [
      ['Phone390:Media', 'shellFocusMedia', 'e2e-m-media.png'],
      ['Phone390:Timeline', 'shellFocusTimeline', 'e2e-m-timeline.png'],
      ['Phone390:Clip', 'shellFocusClip', 'e2e-m-clip.png'],
      ['Phone390:QA', 'shellFocusQa', 'e2e-m-qa.png'],
    ]) {
      await page.click(`label[for="${radio}"]`);
      await page.waitForTimeout(200);
      await assertA11yInvariants(page, label, { isMobile: true });
      await snap(page, shot);
    }

    await page.setViewportSize({ width: 360, height: 740 });
    await page.click('label[for="shellFocusPreview"]');
    await page.waitForTimeout(180);
    await assertA11yInvariants(page, 'Phone360:Preview', { isMobile: true });
    // Verify Actions popover stays 100% inside 360px phone viewport
    await page.click('#gestureRadialBtn');
    await page.waitForTimeout(80);
    const menu360 = await page.evaluate(() => {
      const r = document.getElementById('gestureRadialMenu').getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), vw: window.innerWidth };
    });
    assert.ok(menu360.left >= 0 && menu360.right <= menu360.vw + 1, `360px Actions popover fits without clipping (${menu360.left}..${menu360.right}/${menu360.vw})`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    await page.click('#studioExportVideo');
    await page.waitForSelector('#exportDialog[open]');
    await page.waitForTimeout(150);
    await assertA11yInvariants(page, 'Phone360:ExportDialog', { isMobile: true });
    assert.equal(await page.evaluate(() => window.HMUiLayout.getDrawerState('exportAdvanced')), false, 'Developer exports start collapsed on phone');
    await snap(page, 'e2e-m-export.png');
    await page.keyboard.press('Escape');

    // Issue #310 Scenario 1 + Scenario 2 phone checks at 360px
    // 1) Blank project has 0 leaked plates, non-parity picker, and zero clipping on #emptyStage at 360px
    await page.click('#mobileProjectMenuBtn');
    await page.waitForTimeout(100);
    assert.match(await page.textContent('#mobileMenuOpen'), /Open AI HTML/, 'Mobile project menu labels AI HTML clearly');
    await page.click('#mobileMenuBlank');
    await page.waitForFunction(() => window.HMStudio.show.atoms.length === 0 && window.HMStudio.project.media.length === 0);
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => window.HMStudio.parity), false, 'Blank project is non-parity so Media library stays open');
    const empty360 = await page.evaluate(() => {
      const sr = document.querySelector('#paneA .stage-surround').getBoundingClientRect();
      return [...document.querySelectorAll('#emptyStage button')].every((b) => {
        const r = b.getBoundingClientRect();
        return r.top >= sr.top - 2 && r.bottom <= sr.bottom + 2;
      });
    });
    assert.equal(empty360, true, '#emptyStage buttons fit cleanly inside stage without clipping on 360px phone');

    // 2) Unsupported AI HTML surfaces visible alert banner + format hint directly on Preview
    await page.setInputFiles('#projectInput', {
      name: 'unsupported-ai.html',
      mimeType: 'text/html',
      buffer: Buffer.from('<!doctype html><html><body><svg viewBox="0 0 100 100"></svg></body></html>'),
    });
    await page.waitForFunction(() => !document.getElementById('studioImportBanner').hidden);
    assert.equal(await page.getAttribute('#studioImportBanner', 'role'), 'alert', 'Import failure banner uses role=alert on Preview');
    assert.equal(await page.locator('#studioBannerCopyHint').isVisible(), true, 'Copy AI HTML format hint is directly reachable on Preview');
    await page.click('#studioImportBannerDismiss');

    // 3) Mixed raw AI HTML preserves title, beat labels, auto-snapshots B ref, hides broken onion ghost, and shows Preview relink banner
    assert.deepEqual(runtimeErrors, [], 'Zero console/page errors prior to intentional missing-asset probe: ' + runtimeErrors.join('; '));
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0ioAAAAASUVORK5CYII=';
    await page.setInputFiles('#projectInput', {
      name: 'ai-rooftop.html',
      mimeType: 'text/html',
      buffer: Buffer.from(`<!doctype html><html><head><title>AI Rooftop Exchange</title></head><body><figure><img src="${tinyPng}" alt="Opening Guard"></figure><figure><img src="plates/P06.png" alt="Counter Kick"></figure></body></html>`),
    });
    await page.waitForFunction(() => window.HMStudio.show.title === 'AI Rooftop Exchange');
    await page.waitForTimeout(250);
    const ai360 = await page.evaluate(() => ({
      labels: window.HMStudio.show.atoms.map((a) => a.label),
      bRef: document.getElementById('abSource')?.value,
      bOpt: document.querySelector('#abCustomGroup option[value="snapshot:current"]')?.textContent || '',
      bannerVisible: !document.getElementById('studioImportBanner').hidden,
      relinkVisible: !document.getElementById('studioBannerRelink')?.hidden,
      onionNextHidden: document.getElementById('onionNext').hidden,
      prevBeatVisible: Boolean(document.getElementById('gesturePrevBeat')),
    }));
    assert.deepEqual(ai360.labels, ['Opening Guard', 'Counter Kick']);
    assert.equal(ai360.bRef, 'snapshot:current', 'AI import auto-snapshots original AI draft into B ref');
    assert.match(ai360.bOpt, /Original AI import/, 'B ref option clearly labels Original AI import');
    assert.equal(ai360.bannerVisible && ai360.relinkVisible, true, 'Preview import banner exposes Relink missing action');
    assert.equal(ai360.onionNextHidden, true, 'Missing adjacent beat never leaks broken image icon into onion skin');
    assert.equal(ai360.prevBeatVisible, true, 'Quick Pad includes Prev Beat button alongside Next Beat');

    // 4) Touch beat reorder works via Timeline Move -> button
    await page.click('label[for="shellFocusTimeline"]');
    await page.waitForTimeout(200);
    await page.click('.timeline-clip[data-index="0"]');
    await page.waitForTimeout(100);
    await page.click('#moveClipRight');
    await page.waitForTimeout(150);
    assert.deepEqual(
      await page.evaluate(() => window.HMStudio.show.atoms.map((a) => a.label)),
      ['Counter Kick', 'Opening Guard'],
      'Timeline Move -> reorders beats on touch viewports'
    );

    const unexpectedErrors = runtimeErrors.filter((msg) => !/404 \(Not Found\)/.test(msg));
    assert.deepEqual(unexpectedErrors, [], 'Zero unexpected console/page errors: ' + unexpectedErrors.join('; '));
    console.log('PASS: HM Studio full desktop + mobile end-to-end & modern-web-guidance audit suite');
  } finally {
    await browser.close();
    if (srv) srv.close();
  }
})().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
