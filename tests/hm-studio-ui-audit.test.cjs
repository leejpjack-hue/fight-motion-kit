'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const html = read('public/ui/index.html');
const css = read('public/ui/styles.css');
const uiLayout = read('public/ui/ui-layout.js');
const hf = read('public/ui/hf-09-12-14.js');
const fxStack = read('public/ui/fx-stack.js');
const microFrames = read('public/ui/micro-frames-ui.js');
const multiTrack = read('public/ui/multi-track-timeline.js');
const appJs = read('public/ui/app.js');
const cameraUi = read('public/ui/camera-ui.js');

test('HM-UI-AUDIT: native <dialog> elements satisfy modern-web-guidance accessibility and scroll containment', () => {
  const dialogIds = [
    ['exportDialog', 'exportDialogTitle'],
    ['stripDialog', 'stripDialogTitle'],
    ['projectMediaDialog', 'projectMediaDialogTitle'],
    ['templateDialog', 'templateDialogTitle'],
    ['marketSpritegenDialog', 'marketSpritegenDialogTitle'],
    ['helpDialog', 'helpDialogTitle'],
  ];

  for (const [dlgId, titleId] of dialogIds) {
    const dlgRe = new RegExp(`<dialog[^>]*id="${dlgId}"[^>]*>[\\s\\S]*?<\\/dialog>`);
    const match = html.match(dlgRe);
    assert.ok(match, `Missing <dialog id="${dlgId}">`);
    const tag = match[0].match(/<dialog[^>]*>/)[0];
    assert.match(tag, new RegExp(`aria-labelledby="${titleId}"`), `${dlgId} must have aria-labelledby="${titleId}"`);
    assert.match(tag, /closedby="any"/, `${dlgId} should declare closedby="any"`);
    assert.ok(match[0].includes(`id="${titleId}"`), `${dlgId} heading must carry id="${titleId}"`);
    assert.match(match[0], /class="dialog-close"/, `${dlgId} must include a .dialog-close button`);
  }

  // Strip fieldset has first-child <legend> and non-submit commit button
  assert.match(html, /<fieldset id="stripFields"><legend class="sr-only">[^<]+<\/legend>/);
  assert.match(html, /<button type="button" id="commitStrip" disabled>/);

  // Scroll-chaining containment on native modal dialogs & backdrops
  assert.match(css, /dialog:modal\{[^}]*overscroll-behavior:contain/);
  assert.match(css, /dialog::backdrop\{[^}]*overflow:hidden[^}]*overscroll-behavior:contain/);

  // Backdrop click light-dismiss fallback guards busy export/strip state
  assert.match(uiLayout, /document\.querySelectorAll\('dialog'\)\.forEach/);
  assert.match(uiLayout, /S\.pendingCommit \|\| S\.recording/);
});

test('HM-UI-AUDIT: eliminates tofu glyphs, labels icon-only controls, and fixes ARIA roles', () => {
  // No fullwidth plus (U+FF0B), eye emoji (U+1F441), or square corners (U+26F6) across audited UI files
  for (const [name, content] of [
    ['index.html', html],
    ['app.js', appJs],
    ['fx-stack.js', fxStack],
    ['micro-frames-ui.js', microFrames],
    ['multi-track-timeline.js', multiTrack],
    ['camera-ui.js', cameraUi],
  ]) {
    assert.equal(/[＋👁⛶]/.test(content), false, `${name} must not contain missing-font tofu glyphs (＋/👁/⛶)`);
  }

  // Accessible labels on timeline track icon buttons
  assert.match(html, /id="trackAddFg"[^>]*aria-label="Add foreground prop at playhead"/);
  assert.match(html, /id="trackMuteFg"[^>]*aria-label="Hide foreground track"/);
  assert.match(html, /id="trackMuteBg"[^>]*aria-label="Hide background track"/);
  assert.match(multiTrack, /fgBtn\.setAttribute\('aria-label', m\.fg \? 'Show foreground track' : 'Hide foreground track'\)/);
  assert.match(multiTrack, /bgBtn\.setAttribute\('aria-label', m\.bg \? 'Show background track' : 'Hide background track'\)/);

  // Accessible labels on FX stack reorder/remove buttons and micro-frame strength slider
  assert.match(fxStack, /aria-label="Move \$\{hk\.type\} layer up"/);
  assert.match(fxStack, /aria-label="Move \$\{hk\.type\} layer down"/);
  assert.match(fxStack, /aria-label="Remove \$\{hk\.type\} layer"/);
  assert.match(microFrames, /strInput\.setAttribute\('aria-label', 'Micro-frame strength'\)/);

  // Valid ARIA role on Preview beat chip group + backgroundPanel aria-controls target
  assert.match(uiLayout, /id="studioPreviewBeatList" class="studio-beat-list" role="group"/);
  assert.match(html, /<section id="backgroundPanel" class="background-panel"/);
});

test('HM-UI-AUDIT: mobile safe-area, focus clearance, non-truncating filter bar, and caption preservation', () => {
  assert.match(html, /<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">/);
  assert.match(css, /html\{scroll-padding-bottom:calc\(/);
  assert.match(css, /\.section-filter-bar button\{[^}]*flex:1 0 auto[^}]*min-width:max-content/);
  assert.match(css, /\.track-header-fg,\.track-header-bg\{[^}]*min-height:48px/);
  assert.match(css, /font-size:16px/);

  // Caption style selection preserves unsaved user-typed caption text instead of overwriting with sample
  assert.match(hf, /var typedCaption = liveCaptionInput/);
  assert.match(hf, /if \(typedCaption && !clip\.caption\)/);

  // 5.00s eight-plate starter demo stays intact
  const demo = JSON.parse(read('public/shows/daiyu-wang-five-seconds.json'));
  assert.equal(demo.show_id, 'daiyu-wang-five-seconds');
  assert.equal(demo.atoms.length, 8);
  const total = demo.atoms.reduce((s, a) => s + Number(a.duration_s || 0), 0);
  assert.ok(Math.abs(total - 5.0) < 0.001, `Expected 5.00s demo, got ${total}`);
});

test('HM-GESTURE-PAD: Mobile 05 Gesture Pad follows modern-web-guidance (popover, pan-y scroll safety, >=44px pads, reduced motion)', () => {
  const gp = read('public/ui/gesture-pad.js');
  assert.ok(html.includes('<script src="/ui/gesture-pad.js" defer></script>'), 'index.html loads gesture-pad.js');
  // Feature-detected native Popover API + cursor anchor + focus routing
  assert.match(gp, /Object\.hasOwn\(HTMLElement\.prototype,\s*'popover'\)/);
  assert.match(gp, /showPopover\(\{\s*source:\s*menuAnchor\s*\}\)/);
  // Strictly FE-only, zero photo overlays (dust/fire/pink_slash)
  assert.doesNotMatch(gp, /\/api\/compose|api\.teqcon\.uk|:8770|wrangler/i);
  assert.doesNotMatch(gp, /'dust'|'hit_pink'|'fire'/);
  // Touch scroll safety + opt-in reduced-motion + 44px mobile thumb targets
  assert.match(css, /#stage\{touch-action:pan-y\}/);
  assert.match(css, /\.stage-surround\[data-cam-draw="true"\] #stage\{touch-action:none/);
  assert.match(css, /@media\(prefers-reduced-motion:no-preference\)\{\.gesture-pad-toast\{transition:opacity/);
  assert.match(css, /\.gpad-btn\{[^}]*min-height:44px/);
  assert.match(css, /\.workspace:has\(#shellFocusPreview:checked\) #gesturePadDeck\{display:grid;order:4\}/);
});

test('HM-KINETIC-GALLERY: New Option 3 production layer follows modern-web-guidance & nano-banana-parallax', () => {
  const kg = read('public/ui/kinetic-gallery.js');
  assert.ok(html.includes('class="shell studio-gallery"'), 'index.html activates studio-gallery theme');
  assert.ok(html.includes('<script src="/ui/kinetic-gallery.js" defer></script>'), 'index.html loads kinetic-gallery.js');
  assert.ok(fs.existsSync(path.join(ROOT, 'public/ui/assets/gallery-stone-well.jpg')), 'gallery-stone-well.jpg exists in public/ui/assets');
  // Strictly FE-only & zero photo overlays (dust/fire/hit_pink)
  assert.doesNotMatch(kg, /\/api\/compose|api\.teqcon\.uk|:8770|wrangler/i);
  assert.doesNotMatch(kg, /'dust'|'hit_pink'|'fire'/);
  // Optical rack-focus resets filter to none & respects reduced-motion + coarse pointer
  assert.match(kg, /prefers-reduced-motion: reduce/);
  assert.match(kg, /pointer: coarse/);
  assert.match(kg, /classList\.toggle\('is-soft'/);
  assert.match(css, /\.gallery-lightwell-img\{[^}]*filter:none/);
  assert.match(css, /\.gallery-lightwell-img\.is-soft\{filter:blur\(6px\)\}/);
  assert.match(css, /body\.studio-gallery .studio-beat-list\{[^}]*scroll-snap-type:x proximity/);
  assert.match(css, /\.gallery-field input\[type="text"\]\{font-size:16px;min-height:44px\}/);
});

test('HM-MOBILE-USABILITY: single-row phone topbar, sticky Preview 2-mode switch, 1-to-1 FX sync, ARIA/popover & OS text-scale fixes', () => {
  const gp = read('public/ui/gesture-pad.js');
  const kg = read('public/ui/kinetic-gallery.js');
  assert.match(html, /<meta name="text-scale" content="scale">/);
  // Popover button-group semantics (no incomplete role="menu" without arrow-key nav) + aria-expanded sync
  assert.doesNotMatch(gp, /setAttribute\('role',\s*'menu'\)/);
  assert.doesNotMatch(gp, /setAttribute\('aria-haspopup',\s*'menu'\)/);
  assert.match(gp, /setAttribute\('aria-expanded'/);
  // No invalid aria-pressed on label-swapping Play exchange button
  assert.doesNotMatch(kg, /playBtn\.setAttribute\('aria-pressed'/);
  // Decorative light-well image deprioritized for LCP
  assert.match(kg, /img\.fetchPriority = 'low'/);
  // 1-to-1 canonical FX set shared between Gesture Pad and Quick Beat Sheet
  for (const fx of ['none', 'shake', 'hit_orange', 'hitstop_2f', 'fist_pressure', 'speed_lines']) {
    assert.ok(gp.includes(`fx: '${fx}'`), `gesture-pad.js includes canonical FX ${fx}`);
    assert.ok(kg.includes(`id: '${fx}'`), `kinetic-gallery.js includes canonical FX ${fx}`);
  }
  // Single-row mobile project menu + mobile Preview 2-mode switcher + collapsed developer exports
  assert.match(uiLayout, /mountMobileProjectMenu/);
  assert.match(uiLayout, /exportAdvancedWrap/);
  assert.match(uiLayout, /!\('closedBy' in HTMLDialogElement\.prototype\)/);
  assert.match(gp, /mobilePreviewModeBar/);
  assert.match(gp, /gestureHudUndo/);
  assert.match(css, /position-try-fallbacks:flip-block,flip-inline,flip-block flip-inline/);
});

test('HM-ISSUE-310: Start-from-scratch & Post-AI editing usability improvements (FE-only)', () => {
  const appJs = read('public/ui/app.js');
  const exportsJs = read('public/ui/exports.js');
  const receiptJs = read('public/ui/import-receipt.js');
  const htmlImportJs = read('public/ui/html-import.js');
  const gp = read('public/ui/gesture-pad.js');

  // Scenario 1: Blank project starts truly clean (no leaked demo plates, non-parity, Onion off),
  // touch beat reorder controls exist, replace-plate banner exists, and stage accepts dropped images
  assert.match(appJs, /compose_mode:'free',parity_mode:false[\s\S]{0,180}layouts:\{\},media:\[\],assets:\{\}/);
  assert.ok(html.includes('id="moveClipLeft"') && html.includes('id="moveClipRight"'), 'Timeline includes Move <- / -> touch buttons');
  assert.ok(html.includes('id="replacePlateBanner"') && html.includes('id="cancelReplacePlate"'), 'Media includes active Replace Plate banner + Cancel');
  assert.match(gp, /id: 'gesturePrevBeat'/);
  assert.match(gp, /id: 'gestureActMoveLeft'/);
  assert.match(exportsJs, /S\.importImages\(dropped\)/);
  assert.match(receiptJs, /importReceiptAddTimeline/);

  // Scenario 2: Preview Import Banner, honest format-error badge, raw HTML title/alt/relative-img extraction,
  // auto-snapshot Original AI import into B ref, and live mobile toast pill
  assert.match(uiLayout, /mountPreviewImportBanner/);
  assert.match(uiLayout, /mountLiveToast/);
  assert.match(uiLayout, /Open AI HTML \/ Project/);
  assert.match(receiptJs, /Import failed · check format/);
  assert.match(exportsJs, /Original AI import · /);
  assert.match(htmlImportJs, /function extractHtmlTitle/);
  assert.match(htmlImportJs, /function isSafeRelativeImageRef/);

  // Non-clipping empty stage & anchored mobile project menu CSS
  assert.match(css, /#paneA \.stage-surround:has\(#emptyStage:not\(\[hidden\]\)\)\{aspect-ratio:auto/);
  assert.match(css, /anchor-name:--mobile-project-menu-btn/);
  assert.match(css, /body\.studio-gallery \.workspace:has\(#shellFocusPreview:checked\) #studioPreviewDeck\{grid-column:1 \/ -1;grid-row:9/);

  // Direct unit check on raw AI HTML metadata + mixed relative <img> preservation
  const HMHtmlImport = require(path.join(ROOT, 'public/ui/html-import.js'));
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0ioAAAAASUVORK5CYII=';
  const parsed = HMHtmlImport.parseMotionHtml(
    `<!doctype html><html><head><title>AI Alley Duel</title></head><body><figure><img src="${tinyPng}" alt="Opening Guard"></figure><figure><img src="plates/P06.png" alt="Counter Kick"></figure></body></html>`,
    { fileName: 'alley.html' }
  );
  assert.equal(parsed.kind, 'raw-html-images');
  assert.equal(parsed.project.show.title, 'AI Alley Duel');
  assert.equal(parsed.project.show.atoms.length, 2);
  assert.equal(parsed.project.show.atoms[0].label, 'Opening Guard');
  assert.equal(parsed.project.show.atoms[1].label, 'Counter Kick');
  assert.equal(parsed.project.layouts['imported-html-layout.json'].P02.full, 'plates/P06.png');
});
