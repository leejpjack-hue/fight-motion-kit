'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'public/ui/index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'public/ui/styles.css'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'public/ui/app.js'), 'utf8');
const uiLayout = fs.readFileSync(path.join(ROOT, 'public/ui/ui-layout.js'), 'utf8');

// Complete BEFORE control inventory captured at base tip main (81ebdbfe37aea9d372c228d741f898e27fde2bfb)
const BASELINE_INTERACTIVE_IDS = [
  // Project
  'projectTitle', 'openProject', 'saveProject', 'exportOpen', 'newProject', 'openTemplates',
  // Studio rail radios
  'shellFocusDeck', 'shellFocusMedia', 'shellFocusPreview', 'shellFocusTimeline', 'shellFocusClip', 'shellFocusQa',
  // Media: import, plates, samples, BG, FG
  'importImages', 'importProjectImages', 'importStrip', 'projectMediaInput', 'imageInput', 'projectInput', 'relinkAssetsInput',
  'mediaSearch', 'togglePlatePicker', 'loadDemo', 'starterSamplesToggle', 'fightCamPack', 'loadExtended', 'loadOriginal',
  'loadStreet', 'loadCostumeLock', 'loadPoseRefPack', 'loadGrammarSample', 'loadClassroomDense', 'loadFgCamProof',
  'loadVoidArray', 'openMarketSpritegenProof',
  'backgroundScope', 'backgroundTarget', 'backgroundLocation', 'insertBackgroundLocation', 'removeBackgroundLocation',
  'backgroundT0', 'backgroundT1', 'changeBackground', 'removeBackground', 'backgroundInput', 'backgroundLibrary',
  'inheritBackground', 'backgroundKeyWhite', 'backgroundCropX', 'backgroundCropY', 'backgroundCropW', 'backgroundCropH',
  'backgroundCropLock', 'resetBackgroundCrop', 'backgroundMotionDetails', 'backgroundMotionPack', 'applyBackgroundMotionPack',
  'backgroundMotion', 'backgroundMotionClock', 'backgroundSpanToggle', 'backgroundSpanT0', 'backgroundSpanT0Range',
  'backgroundSpanT1', 'backgroundSpanT1Range', 'resetBackgroundSpan', 'backgroundMotionAmount', 'bgRunSpeed',
  'bgRunTileMode', 'bgRunBobEnabled', 'bgRunBobAmp', 'bgRunBobFreq', 'bgRunBlur', 'resetBackgroundMotion',
  'fgAdd', 'fgRemove', 'fgInput', 'fgLibrary', 'fgJumpBreak', 'fgJumpCam', 'fgProp', 'fgSlot',
  'fgX', 'fgY', 'fgScale', 'fgZ', 'fgT0', 'fgT1', 'fgAddKf', 'fgClearKf', 'fgPassByBox', 'fgPassByEnabled',
  'fgPassByDir', 'fgPassByMatchBg', 'fgPassByMult', 'fgPassBySpeed', 'fgPassByPhase', 'fgPassBySpacing', 'fgPassByBlur',
  'fgEffect', 'fgEffectT', 'fgBrokenAdd', 'fgBrokenClear', 'fgBrokenInput', 'fgCamPreset', 'fgParallaxPreset',
  'fgCamAmount', 'fgNudgeX', 'fgNudgeY', 'fgNudgeS',
  // Preview: transport, compare, firstPath, empty stage
  'abToggle', 'abSource', 'abSnapshot', 'abImport', 'abInput', 'peekDiffToggle', 'peekDiffMode', 'exportPeekDiffPng',
  'firstPathImportHtml', 'firstPathOpen', 'firstPathWatch', 'firstPathEdit', 'firstPathVideo', 'firstPathExport', 'firstPathHtml',
  'emptyOpenHtml', 'emptyLoadDemo', 'emptyAdd', 'stageMissingRelink', 'seekPreviewWarnDismiss',
  'restart', 'previous', 'play', 'next', 'safeGuidesToggle', 'onionToggle', 'loop', 'fullscreen',
  // Timeline: edit, gate, board, notify, tracks, fit
  'undo', 'redo', 'trimMinus', 'trimPlus', 'splitClip', 'duplicate', 'delete', 'timelineJsonOpen',
  'pf09Approve', 'pf09Rework', 'pf09OpenStory', 'pf09GateNotes', 'pf09ResumeHint', 'pf09ResumeInstruction',
  'hmBoardOpen', 'hmBoardCopy', 'hmBoardText', 'hmBoardFile', 'pf53Step', 'pf53CopyNotify',
  'trackAddFg', 'trackMuteFg', 'trackSplitBg', 'trackMuteBg', 'scrub',
  'platePrev', 'plateNext', 'plateJumpSearch', 'fitThree', 'fitFive', 'fitEight', 'fitTen',
  // QA: peeks, lint, timeline JSON, history receipts, help
  'downloadPeekPng', 'downloadPeekZip', 'openBakeQa', 'downloadBeatSheets',
  'showLintPanel', 'timelineJsonPanel', 'timelineJsonCopy', 'timelineJsonRefresh', 'timelineJsonColdOpen', 'timelineJsonFallback',
  'historyReceiptsPanel', 'undoBatchReceipt', 'clearHistoryReceipts', 'helpOpen',
  // Clip: catalog, identity, timing, rhythm, cuts, beat blocks, camera, fx, caption
  'catalogQueryInput', 'catalogTheme', 'catalogApply',
  'clipName', 'replaceImage', 'shorter', 'duration', 'longer', 'stripOffset',
  'rhythmTarget', 'impactBudget', 'exportRhythmInput', 'importRhythmPlan', 'rhythmPlanInput',
  'timingPack', 'timingSoftCam', 'applyTimingPack',
  'cutPreset', 'cutDur', 'cutDir', 'cutPackMode', 'applyCutPack', 'applyBeatBlock',
  'camera', 'camMicroMove', 'camIntensity', 'camAdvancedToggle', 'zoom', 'panX', 'panY', 'roll',
  'dualCamToggle', 'segAPreset', 'segBPreset', 'segSplit', 'chainCams', 'unchainCams', 'camEase', 'camEaseChain',
  'copyCam', 'pasteCam', 'pasteCamAll', 'resetCamera',
  'impactPunch', 'fxProfileComic', 'fxProfileFull', 'fxResetLocSize', 'fxLocX', 'fxLocY', 'fxScale',
  'fxPathAdd', 'fxPathReset', 'caption', 'captionStyle',
  // Dialogs & export controls
  'exportDialog', 'exportPreset', 'exportFormat', 'snapFrameBoundary', 'bakeQaScrub', 'bakeQaPrev', 'bakeQaNext',
  'bakeQaShowStrip', 'runSpikeScan', 'clashSfxToggle', 'copyFfmpegMp4', 'copyFfmpegWebm',
  'exportVideo', 'exportFrames', 'exportHtml', 'exportFrame', 'exportTiming', 'exportReceiptCopyMp4', 'cancelExport',
  'stripDialog', 'stripInput', 'commitStrip',
  'projectMediaDialog', 'projectMediaSource', 'chooseMediaProject', 'selectAllProjectImages', 'clearProjectImages', 'importSelectedProjectImages',
  'templateDialog', 'marketSpritegenDialog', 'marketSpritegenLoadLocal', 'marketSpritegenHandoff', 'helpDialog',
];

const BASELINE_SHORTCUTS = [
  'Space', 'S', '[ / ]', ', / .', '← / →', 'Alt + ← / →', 'E', 'Home',
  '⌘ or Ctrl + Z / Shift Z', '⌘ or Ctrl + S', '⌘ or Ctrl + D', 'Delete', '?',
];

test('HM-STUDIO-01 (#302): every baseline interactive control and keyboard shortcut survives the studio redesign', () => {
  const missing = BASELINE_INTERACTIVE_IDS.filter(id => !html.includes(`id="${id}"`));
  assert.deepEqual(missing, [], 'Missing baseline controls after redesign: ' + missing.join(', '));

  const helpBlock = html.match(/<dl class="shortcuts">([\s\S]*?)<\/dl>/);
  assert.ok(helpBlock, 'helpDialog shortcuts list present');
  for (const key of BASELINE_SHORTCUTS) {
    assert.ok(helpBlock[1].includes(`<dd>${key}</dd>`), `Missing shortcut ${key}`);
  }
  // Confirm studio Export Video button wired on first screen
  assert.ok(html.includes('id="studioExportVideo"'), 'studioExportVideo button present');
  assert.match(app, /on\('studioExportVideo',\s*\(\)\s*=>\s*firstPathStep\('video'\)\)/);
});

test('HM-STUDIO-01 (#302): dark studio shell opens on Preview with single-subject fight frame and 5-item rail', () => {
  assert.match(css, /--shell-bg:#0A0E14/i);
  assert.match(css, /--shell-accent:#5EEAD4/i);

  // Preview is checked by default; Deck is not checked
  const rail = html.match(/<nav class="shell-rail"[\s\S]*?<\/nav>/)[0];
  assert.match(rail, /id="shellFocusPreview"[^>]*checked/);
  assert.doesNotMatch(rail, /id="shellFocusDeck"[^>]*checked/);

  // 5-item rail order on phone matches desktop: Media, Preview, Timeline, Clip, QA
  assert.match(css, /\.shell-rail-item:has\(#shellFocusDeck\)\{display:none\}/);
  assert.match(css, /\.shell-rail-item:has\(#shellFocusMedia\)\{order:1\}/);
  assert.match(css, /\.shell-rail-item:has\(#shellFocusPreview\)\{order:2\}/);
  assert.match(css, /\.shell-rail-item:has\(#shellFocusTimeline\)\{order:3\}/);
  assert.match(css, /\.shell-rail-item:has\(#shellFocusClip\)\{order:4\}/);
  assert.match(css, /\.shell-rail-item:has\(#shellFocusQa\)\{order:5\}/);

  // Single-subject stage on first open (Compare collapsed until toggled)
  assert.match(app, /let abEnabled = false/);
  assert.match(html, /id="abContainer" data-ab="false"/);
  assert.match(html, /id="abToggle"[^>]*aria-pressed="false"/);
});

test('HM-STUDIO-01 (#302): empty stage, below-the-fold Preview sections, QA shortcuts, and 5s demo stay intact', () => {
  // Empty stage copy & actions
  const emptyBlock = html.match(/<div id="emptyStage"[\s\S]*?<\/div><div id="stageMissingOverlay"/);
  assert.ok(emptyBlock, 'emptyStage block present');
  assert.match(emptyBlock[0], /No clips yet/);
  assert.match(emptyBlock[0], /No stand-in art is invented\./);
  assert.match(emptyBlock[0], /id="emptyOpenHtml"/);
  assert.match(emptyBlock[0], /id="emptyLoadDemo"/);
  assert.match(emptyBlock[0], /id="emptyAdd"/);

  // Studio preview deck (Beats, Selected clip, Compare) & QA shortcuts mounted in ui-layout.js
  for (const marker of ['mountStudioPreviewDeck', 'studioPreviewBeats', 'studioPreviewSelectedClip', 'studioPreviewCompare', 'mountQaShortcutsCard', 'studioQaShortcuts', 'switchView']) {
    assert.ok(uiLayout.includes(marker), `ui-layout.js missing ${marker}`);
  }

  // Strictly FE-only, zero backend calls, zero "stitch" in index.html
  assert.equal(/\/api\/compose|api\.teqcon\.uk|:8770|wrangler deploy/i.test(html + css + uiLayout), false);
  assert.equal(/\bstitch\b/i.test(html), false);

  // 5.00s eight-plate demo untouched
  const demo = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/shows/daiyu-wang-five-seconds.json'), 'utf8'));
  assert.equal(demo.show_id, 'daiyu-wang-five-seconds');
  assert.equal(demo.atoms.length, 8);
  assert.equal(demo.atoms.reduce((sum, a) => sum + a.duration_s, 0), 5);
});
