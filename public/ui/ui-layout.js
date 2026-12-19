/* Responsive workspace shell, progressive disclosure drawers, and mobile bottom-tab ergonomics. */
(() => {
  'use strict';
  const S = window.HMStudio;
  if (!S) return;
  const $ = id => document.getElementById(id);

  const MOBILE_MQ = window.matchMedia('(max-width: 900px)');
  const NARROW_MQ = window.matchMedia('(max-width: 768px)');
  const SUPPORTS_POPOVER = Object.hasOwn(HTMLElement.prototype, 'popover');
  let autoMobileFocus = false;
  let autoCollapsedAb = false;
  let userToggledAbOnMobile = false;

  const drawers = new Map();

  function isMobile() {
    return !!(MOBILE_MQ && MOBILE_MQ.matches);
  }

  function registerDrawer(id, container, toggleBtn, opts = {}) {
    if (!container || !toggleBtn) return;
    const entry = {
      id,
      container,
      toggleBtn,
      sectionName: opts.sectionName || '',
      mobileDefaultOpen: !!opts.mobileDefaultOpen,
      desktopDefaultOpen: opts.desktopDefaultOpen !== undefined ? !!opts.desktopDefaultOpen : true,
      userSetMobile: null,
      userSetDesktop: null,
      labels: opts.labels || { open: 'Collapse', closed: 'Expand' }
    };
    drawers.set(id, entry);
    toggleBtn.addEventListener('click', ev => {
      ev.stopPropagation();
      const currentlyCollapsed = container.dataset.uiCollapsed === 'true';
      const nextOpen = currentlyCollapsed;
      if (isMobile()) entry.userSetMobile = nextOpen;
      else entry.userSetDesktop = nextOpen;
      applyDrawerState(entry, nextOpen);
    });
  }

  function applyDrawerState(entry, open) {
    entry.container.dataset.uiCollapsed = open ? 'false' : 'true';
    entry.toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    const txt = open ? entry.labels.open : entry.labels.closed;
    entry.toggleBtn.textContent = txt;
    if (entry.sectionName && (txt === 'Collapse' || txt === 'Expand')) {
      entry.toggleBtn.setAttribute('aria-label', `${txt} ${entry.sectionName}`);
    }
  }

  function syncAllDrawersForViewport() {
    const mobile = isMobile();
    for (const entry of drawers.values()) {
      if (entry.id === 'exportBake' || entry.id === 'exportAdvanced') {
        const narrow = !!(NARROW_MQ && NARROW_MQ.matches);
        const open = narrow ? (entry.userSetMobile ?? false) : (entry.userSetDesktop ?? true);
        applyDrawerState(entry, open);
        continue;
      }
      const open = mobile
        ? (entry.userSetMobile ?? entry.mobileDefaultOpen)
        : (entry.userSetDesktop ?? entry.desktopDefaultOpen);
      applyDrawerState(entry, open);
    }
  }

  function makeToggleButton(id, controlsId) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.className = 'ui-drawer-toggle';
    if (controlsId) btn.setAttribute('aria-controls', controlsId);
    btn.setAttribute('aria-expanded', 'true');
    btn.textContent = 'Collapse';
    return btn;
  }

  function mountGroupDrawer(id, sectionEl, headSelector, opts = {}) {
    if (!sectionEl || drawers.has(id)) return;
    const head = headSelector ? sectionEl.querySelector(headSelector) : sectionEl.firstElementChild;
    if (!head) return;
    const rawName = (opts.sectionName || head.textContent || id).replace(/\s+/g, ' ').trim().slice(0, 48);
    const btn = makeToggleButton('drawerToggle_' + id, sectionEl.id || '');
    head.appendChild(btn);
    head.classList.add('ui-collapsible-head');
    head.addEventListener('click', ev => {
      if (ev.target.closest('button, input, select, a, label')) return;
      btn.click();
    });
    registerDrawer(id, sectionEl, btn, Object.assign({}, opts, { sectionName: rawName }));
  }

  function mountDynamicDrawers() {
    mountGroupDrawer('microFrames', $('microFramesGroup'), '.group-title', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });
    mountGroupDrawer('camActionPicker', $('camActionPicker'), '.dual-cam-head', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });
    mountGroupDrawer('fxStack', $('fxStackPanel'), '.dual-cam-head', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });
    mountGroupDrawer('impactStudio', $('impactStudioPanel'), '.dual-cam-head', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });
  }

  function mountDrawers() {
    // Move dynamically injected #cameraGrammar into #camAdvancedBody so it collapses with advanced camera tools
    const camGrammar = $('cameraGrammar');
    const camAdvBody = $('camAdvancedBody');
    if (camGrammar && camAdvBody && camGrammar.parentElement !== camAdvBody) {
      camAdvBody.appendChild(camGrammar);
    }

    // 1. Starter sample packs
    registerDrawer('starterSamples', $('starterSamplesDrawer'), $('starterSamplesToggle'), {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });

    // 2. Scene layers in Media
    mountGroupDrawer('backgroundScene', document.querySelector('.background-panel'), '.background-heading', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });
    mountGroupDrawer('foregroundProps', $('foregroundPanel'), '#fgStickyTop .background-heading', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });

    // 3. Clip inspector advanced drawers
    registerDrawer('camAdvanced', $('camAdvancedDrawer'), $('camAdvancedToggle'), {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });
    mountGroupDrawer('rhythmTiming', $('rhythmTimingGroup'), '.group-title', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });
    mountGroupDrawer('cutTransition', $('cutTransitionGroup'), '.group-title', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });
    mountGroupDrawer('beatBlocks', $('beatBlockGroup'), '.group-title', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });
    mountGroupDrawer('catalogSearch', $('catalogQuery'), '.group-title', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: true
    });

    // 4. Pipeline & QA secondary panels (Story gate, Cantonese board & Notify preview start compact on both viewports)
    mountGroupDrawer('pf09Gate', $('pf09GatePanel'), '.pf09-gate-heading', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: false
    });
    const openBoardHash = location.hash === '#hmBoardSurface';
    mountGroupDrawer('hmBoard', $('hmBoardSurface'), '.hm-board-heading', {
      mobileDefaultOpen: openBoardHash,
      desktopDefaultOpen: openBoardHash
    });
    mountGroupDrawer('pf53Notify', $('pf53NotifyPanel'), '.pf53-notify-heading', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: false
    });

    // 5. Export modal Bake & QA section (compact drawer on narrow phones; Bake QA dock collapsed by default until opened)
    mountGroupDrawer('bakeQaDock', $('bakeQaDock'), '.bake-qa-head', {
      mobileDefaultOpen: false,
      desktopDefaultOpen: false,
      labels: { open: 'Hide QA', closed: 'Show QA' }
    });
    const exportBake = document.querySelector('#exportDialog .export-bake');
    if (exportBake) {
      const head = document.createElement('div');
      head.className = 'export-bake-drawer-head';
      head.innerHTML = '<span class="eyebrow">BAKE SETTINGS &amp; QA</span>';
      const btn = makeToggleButton('exportBakeToggle', 'bakeQaDock');
      head.appendChild(btn);
      exportBake.insertBefore(head, exportBake.firstChild);
      registerDrawer('exportBake', exportBake, btn, {
        mobileDefaultOpen: false,
        desktopDefaultOpen: true,
        labels: { open: 'Hide QA ▴', closed: 'Preset · Matrix · QA ▾' }
      });
    }
    // 5b. Collapse CLI/power export options (Frame sequence + Timing pack) on narrow screens so primary exports stay uncluttered
    const exportOpts = document.querySelector('#exportDialog .export-options');
    const expFrames = $('exportFrames');
    const expTiming = $('exportTiming');
    if (exportOpts && expFrames && expTiming && !$('exportAdvancedWrap')) {
      const advWrap = document.createElement('div');
      advWrap.id = 'exportAdvancedWrap';
      advWrap.className = 'export-advanced-wrap';
      const advHead = document.createElement('div');
      advHead.className = 'export-advanced-head';
      advHead.innerHTML = '<span class="eyebrow">DEVELOPER EXPORTS</span>';
      const advBody = document.createElement('div');
      advBody.id = 'exportAdvancedBody';
      advBody.className = 'export-advanced-body';
      const advBtn = makeToggleButton('exportAdvancedToggle', 'exportAdvancedBody');
      advHead.appendChild(advBtn);
      advBody.append(expFrames, expTiming);
      advWrap.append(advHead, advBody);
      exportOpts.appendChild(advWrap);
      registerDrawer('exportAdvanced', advWrap, advBtn, {
        sectionName: 'Developer exports',
        mobileDefaultOpen: false,
        desktopDefaultOpen: true,
        labels: { open: 'Hide ▴', closed: 'Frames · Timing pack ▾' }
      });
    }
    mountDynamicDrawers();
  }

  function mountFilterBars() {
    // Clip Inspector Quick Filter Bar
    const inspector = document.querySelector('aside.inspector');
    const inspectorHeading = inspector?.querySelector('.panel-heading');
    if (inspector && inspectorHeading) {
      const bar = document.createElement('div');
      bar.id = 'inspectorFilterBar';
      bar.className = 'section-filter-bar';
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', 'Clip settings view');
      bar.innerHTML = [
        ['all', 'All'],
        ['core', 'Quick tweak'],
        ['advanced', 'Rhythm & cuts'],
        ['catalog', 'Catalog']
      ].map(([val, label], idx) =>
        `<button type="button" data-filter="${val}" aria-pressed="${idx === 0 ? 'true' : 'false'}">${label}</button>`
      ).join('');
      inspectorHeading.insertAdjacentElement('afterend', bar);
      inspector.dataset.sectionFilter = 'all';
      bar.addEventListener('click', ev => {
        const btn = ev.target.closest('button[data-filter]');
        if (!btn) return;
        const val = btn.dataset.filter;
        inspector.dataset.sectionFilter = val;
        bar.querySelectorAll('button[data-filter]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
        if (val === 'advanced') {
          ['rhythmTiming', 'cutTransition', 'beatBlocks'].forEach(k => {
            const d = drawers.get(k);
            if (d) applyDrawerState(d, true);
          });
        } else if (val === 'catalog') {
          const d = drawers.get('catalogSearch');
          if (d) applyDrawerState(d, true);
        }
      });
    }

    // Media Library Quick Filter Bar
    const library = document.querySelector('aside.library');
    const libraryHeading = library?.querySelector('.panel-heading');
    if (library && libraryHeading) {
      const bar = document.createElement('div');
      bar.id = 'libraryFilterBar';
      bar.className = 'section-filter-bar';
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', 'Media library view');
      bar.innerHTML = [
        ['all', 'All'],
        ['plates', 'Plates'],
        ['layers', 'BG / FG layers'],
        ['starters', 'Samples']
      ].map(([val, label], idx) =>
        `<button type="button" data-filter="${val}" aria-pressed="${idx === 0 ? 'true' : 'false'}">${label}</button>`
      ).join('');
      libraryHeading.insertAdjacentElement('afterend', bar);
      library.dataset.sectionFilter = 'all';
      bar.addEventListener('click', ev => {
        const btn = ev.target.closest('button[data-filter]');
        if (!btn) return;
        const val = btn.dataset.filter;
        library.dataset.sectionFilter = val;
        bar.querySelectorAll('button[data-filter]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
        if (val === 'layers') {
          ['backgroundScene', 'foregroundProps'].forEach(k => {
            const d = drawers.get(k);
            if (d) applyDrawerState(d, true);
          });
        } else if (val === 'starters') {
          const d = drawers.get('starterSamples');
          if (d) applyDrawerState(d, true);
        }
      });
    }

    // Desktop Timeline Sub-View Pill Bar
    const timelinePanel = document.querySelector('.timeline-panel');
    const timelineHeading = timelinePanel?.querySelector('.timeline-heading');
    if (timelinePanel && timelineHeading) {
      const editBeatBtn = document.createElement('button');
      editBeatBtn.type = 'button';
      editBeatBtn.id = 'mobileEditBeatBtn';
      editBeatBtn.className = 'mobile-edit-beat-btn';
      editBeatBtn.textContent = '✎ Edit beat';
      editBeatBtn.addEventListener('click', () => {
        if ($('shellFocusClip')) {
          $('shellFocusClip').checked = true;
          $('shellFocusClip').dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      timelinePanel.querySelector('.timeline-actions')?.prepend(editBeatBtn);

      const bar = document.createElement('div');
      bar.id = 'timelineFilterBar';
      bar.className = 'section-filter-bar timeline-filter-bar';
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', 'Timeline and QA view');
      bar.innerHTML = [
        ['all', 'All'],
        ['beats', 'Beats only'],
        ['peeks', 'Frame peeks'],
        ['gate', 'Story & gate'],
        ['json', 'Lint & JSON']
      ].map(([val, label], idx) =>
        `<button type="button" data-filter="${val}" aria-pressed="${idx === 0 ? 'true' : 'false'}">${label}</button>`
      ).join('');
      timelineHeading.insertAdjacentElement('afterend', bar);
      timelinePanel.dataset.sectionFilter = 'all';
      bar.addEventListener('click', ev => {
        const btn = ev.target.closest('button[data-filter]');
        if (!btn) return;
        const val = btn.dataset.filter;
        timelinePanel.dataset.sectionFilter = val;
        bar.querySelectorAll('button[data-filter]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
        if (val === 'json') {
          const jsonPanel = $('timelineJsonPanel');
          if (jsonPanel) {
            jsonPanel.open = true;
            S.renderTimelineJsonPanel?.();
          }
        }
      });
    }
  }

  function switchView(view) {
    const map = {
      deck: 'shellFocusDeck',
      media: 'shellFocusMedia',
      preview: 'shellFocusPreview',
      timeline: 'shellFocusTimeline',
      clip: 'shellFocusClip',
      qa: 'shellFocusQa'
    };
    const radio = $(map[view] || view);
    if (!radio) return false;
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function formatSec(val) {
    const n = Number(val);
    return (Number.isFinite(n) && n >= 0 ? n : 0).toFixed(2) + 's';
  }

  function mountMobileStageScrub() {
    const stageWell = document.querySelector('main.stage-well');
    const scrub = $('scrub');
    const transport = stageWell?.querySelector('.transport');
    if (!stageWell || !scrub || !transport) return;

    const row = document.createElement('div');
    row.id = 'studioStageScrubRow';
    row.className = 'mobile-stage-scrub-row studio-stage-scrub-row';

    const startOut = document.createElement('output');
    startOut.id = 'studioScrubStart';
    startOut.className = 'studio-scrub-bound';
    startOut.textContent = '0.00s';

    const mobileScrub = document.createElement('input');
    mobileScrub.type = 'range';
    mobileScrub.id = 'mobileStageScrub';
    mobileScrub.className = 'mobile-stage-scrub';
    mobileScrub.min = scrub.min || '0';
    mobileScrub.max = scrub.max || '5';
    mobileScrub.step = scrub.step || '0.0001';
    mobileScrub.value = scrub.value || '0';
    mobileScrub.setAttribute('aria-label', 'Scrub timeline from 0.00s to show end');

    const endOut = document.createElement('output');
    endOut.id = 'studioScrubEnd';
    endOut.className = 'studio-scrub-bound';
    endOut.textContent = formatSec(S.duration || scrub.max || 5);

    row.append(startOut, mobileScrub, endOut);
    transport.insertAdjacentElement('beforebegin', row);

    const syncFromMain = () => {
      const hasClips = Boolean(S.show && S.show.atoms && S.show.atoms.length);
      const dur = Number(S.duration);
      const maxVal = hasClips && Number.isFinite(dur) && dur > 0 ? dur : (hasClips ? (Number(scrub.max) || 0) : 0);
      mobileScrub.min = '0';
      mobileScrub.max = String(maxVal || 1);
      mobileScrub.disabled = !hasClips;
      endOut.textContent = formatSec(maxVal);
      if (document.activeElement !== mobileScrub) {
        mobileScrub.value = String(hasClips ? (S.time ?? scrub.value ?? 0) : 0);
      }
    };

    mobileScrub.addEventListener('input', () => {
      scrub.value = mobileScrub.value;
      scrub.dispatchEvent(new Event('input', { bubbles: true }));
    });
    scrub.addEventListener('input', syncFromMain);
    window.addEventListener('hm:projectchange', syncFromMain);
    const tc = $('timecode');
    if (tc && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncFromMain).observe(tc, { childList: true, subtree: true, characterData: true });
    }
    syncFromMain();
  }

  function mountStudioPreviewDeck() {
    const stageWell = document.querySelector('main.stage-well');
    if (!stageWell || $('studioPreviewDeck')) return;

    const deck = document.createElement('div');
    deck.id = 'studioPreviewDeck';
    deck.className = 'studio-preview-deck';

    // 1. Beats card
    const beatsCard = document.createElement('section');
    beatsCard.id = 'studioPreviewBeats';
    beatsCard.className = 'studio-deck-card studio-beats-card';
    beatsCard.setAttribute('aria-label', 'Preview beats');
    beatsCard.innerHTML = [
      '<div class="studio-card-head">',
      '  <div><span class="eyebrow">BEATS</span><span id="studioBeatsMeta" class="small-muted"></span></div>',
      '  <button type="button" id="studioJumpToTimeline" class="ui-drawer-toggle">Open Timeline →</button>',
      '</div>',
      '<div id="studioPreviewBeatList" class="studio-beat-list" role="group" aria-label="Timeline beats"></div>'
    ].join('');

    // 2. Selected clip card
    const clipCard = document.createElement('section');
    clipCard.id = 'studioPreviewSelectedClip';
    clipCard.className = 'studio-deck-card studio-selected-clip-card';
    clipCard.setAttribute('aria-label', 'Selected clip summary');
    clipCard.innerHTML = [
      '<div class="studio-card-head">',
      '  <div><span class="eyebrow">SELECTED CLIP</span><span id="studioClipIndexMeta" class="small-muted"></span></div>',
      '  <button type="button" id="studioJumpToClip" class="ui-drawer-toggle">Edit in Clip →</button>',
      '</div>',
      '<div id="studioSelectedClipBody" class="studio-selected-clip-body">',
      '  <img id="studioSelectedClipThumb" class="studio-selected-thumb" alt="">',
      '  <div class="studio-selected-info">',
      '    <strong id="studioSelectedClipName">—</strong>',
      '    <p id="studioSelectedClipStats" class="field-hint"></p>',
      '    <div class="studio-selected-actions">',
      '      <button type="button" id="studioQuickTrimMinus" title="Shorten clip by 0.1s">−0.1s</button>',
      '      <button type="button" id="studioQuickTrimPlus" title="Lengthen clip by 0.1s">+0.1s</button>',
      '      <button type="button" id="studioQuickReplacePlate">⇄ Replace plate</button>',
      '    </div>',
      '  </div>',
      '</div>',
      '<p id="studioSelectedClipEmpty" class="field-hint" hidden>No clips yet. Open an AI Motion HTML or load the 5s starter fight to inspect a beat.</p>'
    ].join('');

    // 3. Compare card (hosts real .ab-controls and #abCompareBar)
    const compareCard = document.createElement('section');
    compareCard.id = 'studioPreviewCompare';
    compareCard.className = 'studio-deck-card studio-compare-card';
    compareCard.setAttribute('aria-label', 'Compare A/B reference');
    compareCard.innerHTML = [
      '<div class="studio-card-head">',
      '  <div><span class="eyebrow">COMPARE</span><span class="small-muted">A/B scrub · diff overlay</span></div>',
      '</div>',
      '<div id="studioCompareSlot" class="studio-compare-slot"></div>'
    ].join('');

    const abControls = stageWell.querySelector('.preview-heading .ab-controls');
    const abCompareBar = $('abCompareBar');
    const compareSlot = compareCard.querySelector('#studioCompareSlot');
    if (abControls && compareSlot) compareSlot.appendChild(abControls);
    if (abCompareBar && compareSlot) compareSlot.appendChild(abCompareBar);

    const firstPath = $('firstPath');
    if (firstPath) beatsCard.appendChild(firstPath);

    const lowerGrid = document.createElement('div');
    lowerGrid.className = 'studio-deck-split';
    lowerGrid.append(clipCard, compareCard);

    deck.append(beatsCard, lowerGrid);
    stageWell.appendChild(deck);

    // Keep Compare A/B collapsed on mobile Preview until requested (noise reduction)
    mountGroupDrawer('previewCompare', compareCard, '.studio-card-head', {
      sectionName: 'Compare A/B reference',
      mobileDefaultOpen: false,
      desktopDefaultOpen: true,
      labels: { open: 'Hide', closed: 'Show A/B' }
    });

    $('studioJumpToTimeline')?.addEventListener('click', () => switchView('timeline'));
    $('studioJumpToClip')?.addEventListener('click', () => switchView('clip'));
    $('studioQuickTrimMinus')?.addEventListener('click', () => $('shorter')?.click());
    $('studioQuickTrimPlus')?.addEventListener('click', () => $('longer')?.click());
    $('studioQuickReplacePlate')?.addEventListener('click', () => $('replaceImage')?.click());

    const syncPreviewDeck = () => {
      const show = S.show;
      const atoms = (show && Array.isArray(show.atoms)) ? show.atoms : [];
      const sel = Number.isInteger(S.selectedIndex) ? S.selectedIndex : 0;
      const dur = Number(S.duration) || 0;
      const beatsMeta = $('studioBeatsMeta');
      if (beatsMeta) beatsMeta.textContent = atoms.length ? `${atoms.length} clips · ${dur.toFixed(2)}s` : '0 clips';

      const list = $('studioPreviewBeatList');
      if (list) {
        list.replaceChildren();
        if (!atoms.length) {
          const empty = document.createElement('p');
          empty.className = 'field-hint';
          empty.textContent = 'No beats on the timeline yet.';
          list.appendChild(empty);
        } else {
          const realClips = $('timelineClips')?.querySelectorAll('.timeline-clip') || [];
          atoms.forEach((a, i) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'studio-beat-chip' + (i === sel ? ' active' : '');
            btn.setAttribute('aria-pressed', String(i === sel));
            const realBtn = realClips[i];
            const thumbSrc = realBtn?.querySelector('img')?.getAttribute('src') || '';
            const isMissing = realBtn?.dataset?.missingAsset === 'true';
            if (isMissing) btn.dataset.missingAsset = 'true';
            btn.innerHTML = [
              isMissing
                ? '<span class="studio-beat-missing-thumb" aria-label="Missing image">Missing</span>'
                : (thumbSrc ? `<img src="${thumbSrc}" alt="">` : ''),
              `<span class="studio-beat-num">${String(i + 1).padStart(2, '0')}</span>`,
              `<span class="studio-beat-name"></span>`,
              `<span class="studio-beat-dur">${(Number(a.duration_s) || 0).toFixed(2)}s</span>`
            ].join('');
            const beatImg = btn.querySelector('img');
            if (beatImg) {
              beatImg.onerror = () => {
                btn.dataset.missingAsset = 'true';
                beatImg.replaceWith(Object.assign(document.createElement('span'), { className: 'studio-beat-missing-thumb', textContent: 'Missing' }));
              };
            }
            btn.querySelector('.studio-beat-name').textContent = a.label || a.id || ('Beat ' + (i + 1));
            btn.addEventListener('click', () => {
              const target = $('timelineClips')?.querySelector(`.timeline-clip[data-index="${i}"]`);
              target?.click();
            });
            list.appendChild(btn);
          });
        }
      }

      const clipBody = $('studioSelectedClipBody');
      const clipEmpty = $('studioSelectedClipEmpty');
      const cur = atoms[sel];
      if (clipBody && clipEmpty) {
        clipBody.hidden = !cur;
        clipEmpty.hidden = Boolean(cur);
      }
      if ($('studioClipIndexMeta')) {
        $('studioClipIndexMeta').textContent = cur ? `${String(sel + 1).padStart(2, '0')} / ${String(atoms.length).padStart(2, '0')}` : 'none';
      }
      if (cur) {
        const thumb = $('studioSelectedClipThumb');
        const realThumb = $('clipThumbnail');
        if (thumb && realThumb) {
          thumb.src = realThumb.src || '';
          thumb.hidden = !realThumb.src;
        }
        if ($('studioSelectedClipName')) $('studioSelectedClipName').textContent = cur.label || cur.id || 'Selected clip';
        const cam = cur.camera?.preset || 'static_hold';
        const fxCount = Array.isArray(cur.fx_hooks) ? cur.fx_hooks.length : 0;
        const caption = cur.caption ? ` · “${cur.caption}”` : '';
        if ($('studioSelectedClipStats')) {
          $('studioSelectedClipStats').textContent = `${(Number(cur.duration_s) || 0).toFixed(2)}s · Cam: ${cam} · FX: ${fxCount}${caption}`;
        }
      }
      if ($('studioQuickTrimMinus')) $('studioQuickTrimMinus').disabled = !cur;
      if ($('studioQuickTrimPlus')) $('studioQuickTrimPlus').disabled = !cur;
      if ($('studioQuickReplacePlate')) $('studioQuickReplacePlate').disabled = !cur;
    };

    window.addEventListener('hm:projectchange', syncPreviewDeck);
    const clipsHost = $('timelineClips');
    if (clipsHost && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncPreviewDeck).observe(clipsHost, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-missing-asset'] });
    }
    syncPreviewDeck();
  }

  function mountQaShortcutsCard() {
    const timelinePanel = document.querySelector('.timeline-panel');
    const helpDl = document.querySelector('#helpDialog .shortcuts');
    if (!timelinePanel || !helpDl || $('studioQaShortcuts')) return;

    const card = document.createElement('section');
    card.id = 'studioQaShortcuts';
    card.className = 'studio-qa-shortcuts';
    card.setAttribute('aria-label', 'Keyboard shortcuts reference');
    card.innerHTML = [
      '<div class="studio-card-head">',
      '  <div><span class="eyebrow">KEYBOARD SHORTCUTS</span><span class="small-muted">press ? anytime</span></div>',
      '  <button type="button" id="studioOpenShortcutsDialog" class="ui-drawer-toggle">Open dialog</button>',
      '</div>'
    ].join('');
    const dlClone = helpDl.cloneNode(true);
    dlClone.className = 'shortcuts studio-shortcuts-grid';
    card.appendChild(dlClone);
    timelinePanel.appendChild(card);
    $('studioOpenShortcutsDialog')?.addEventListener('click', () => $('helpOpen')?.click());
  }

  function syncLintAutoDisclosure() {
    const lintPanel = $('showLintPanel');
    if (!lintPanel) return;
    const apply = () => {
      const count = Number(lintPanel.dataset.count || 0);
      if (count > 0) lintPanel.open = true;
    };
    apply();
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(apply).observe(lintPanel, { attributes: true, attributeFilter: ['data-count'] });
    }
  }

  function wireCrossPanelShortcuts() {
    $('abToggle')?.addEventListener('click', () => {
      if (isMobile()) userToggledAbOnMobile = true;
    });

    // Replace Plate switches straight to Media view so plate picker is immediately visible on desktop & mobile
    $('replaceImage')?.addEventListener('click', () => {
      const inspector = document.querySelector('.inspector');
      if (inspector?.dataset.replacing === 'true') {
        switchView('media');
      }
    });

    // Opening Timeline JSON / Story / Frame Peek Strip switches to QA view so the panel is visible on desktop & mobile
    const switchToQa = () => {
      switchView('qa');
    };
    $('timelineJsonOpen')?.addEventListener('click', switchToQa);
    $('pf09OpenStory')?.addEventListener('click', switchToQa);
    $('bakeQaShowStrip')?.addEventListener('click', switchToQa);

    // Blank project switches to Preview so the dashed empty stage is immediately visible
    $('newProject')?.addEventListener('click', () => {
      setTimeout(() => {
        if (!(S.show && S.show.atoms && S.show.atoms.length)) switchView('preview');
      }, 0);
    });

    // Opening Export resets scrollTop so primary export actions stay in view
    const resetExportScroll = () => {
      const dlg = $('exportDialog');
      if (dlg) dlg.scrollTop = 0;
    };
    $('exportOpen')?.addEventListener('click', resetExportScroll);
    $('studioExportVideo')?.addEventListener('click', resetExportScroll);

    // Light-dismiss native <dialog> modals on backdrop pointer press+release (fallback for browsers without closedby="any"),
    // while never dismissing during an in-flight export, strip commit, or accidental slider drag past the edge.
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (ev, dlg) => {
        const r = dlg.getBoundingClientRect();
        return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      };
      document.querySelectorAll('dialog').forEach(dlg => {
        let pressedOutside = false;
        dlg.addEventListener('pointerdown', ev => {
          pressedOutside = dlg.open && ev.target === dlg && isOutside(ev, dlg);
        });
        dlg.addEventListener('pointerup', ev => {
          if (!pressedOutside || !dlg.open || !isOutside(ev, dlg)) {
            pressedOutside = false;
            return;
          }
          pressedOutside = false;
          if (S.pendingCommit || S.recording || document.querySelector('.workspace')?.inert) return;
          if (dlg.querySelector('fieldset:disabled')) return;
          const cancelEv = new Event('cancel', { cancelable: true });
          if (dlg.dispatchEvent(cancelEv)) dlg.close();
        });
      });
    }

    // Opening Bake QA explicitly expands the Bake QA drawer inside Export dialog
    $('openBakeQa')?.addEventListener('click', () => {
      const d = drawers.get('exportBake');
      if (d) {
        d.userSetMobile = true;
        applyDrawerState(d, true);
      }
      const qa = drawers.get('bakeQaDock');
      if (qa) {
        qa.userSetMobile = true;
        qa.userSetDesktop = true;
        applyDrawerState(qa, true);
      }
    });

    // Track manual focus radio changes & auto-scroll active clip when entering Timeline
    document.querySelectorAll('.shell-focus-input').forEach(input => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        autoMobileFocus = false;
        if (input.value === 'timeline') {
          requestAnimationFrame(() => {
            document.querySelector('.timeline-clip.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
          });
        }
      });
    });

    // Replace mouse-only reorder hint on coarse-pointer touch screens
    if (window.matchMedia?.('(pointer: coarse)').matches) {
      const hintSpan = document.querySelector('.timeline-footer > span');
      if (hintSpan) hintSpan.innerHTML = '<i></i> Use ← Move / Move → to reorder <span class="dot">·</span> Tap a clip to edit';
    }
  }

  function syncViewportMode() {
    const mobile = isMobile();
    document.body.dataset.viewport = mobile ? 'mobile' : 'desktop';

    if (mobile) {
      if ($('shellFocusDeck')?.checked) {
        const active = document.activeElement;
        const target = active?.closest?.('.inspector')
          ? $('shellFocusClip')
          : active?.closest?.('.library')
            ? $('shellFocusMedia')
            : $('shellFocusPreview');
        if (target) {
          target.checked = true;
          autoMobileFocus = true;
        }
      }
      if (!userToggledAbOnMobile && S.abEnabled) {
        S.toggleAb?.();
        autoCollapsedAb = true;
      }
    } else {
      if (autoMobileFocus && $('shellFocusPreview')) {
        $('shellFocusPreview').checked = true;
        autoMobileFocus = false;
      }
      autoCollapsedAb = false;
    }
    syncAllDrawersForViewport();
  }

  function mountMobileProjectMenu() {
    const actions = document.querySelector('.topbar .project-actions');
    if (!actions || $('mobileProjectMenuBtn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'mobileProjectMenuBtn';
    btn.className = 'mobile-project-menu-btn';
    btn.setAttribute('aria-label', 'Project menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'mobileProjectMenu');
    btn.title = 'Open, save, or start a project';
    btn.textContent = '⋯';

    const menu = document.createElement('div');
    menu.id = 'mobileProjectMenu';
    menu.className = 'mobile-project-menu';
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', 'Project actions');
    if (SUPPORTS_POPOVER) {
      menu.setAttribute('popover', 'auto');
      btn.setAttribute('popovertarget', 'mobileProjectMenu');
    } else {
      menu.hidden = true;
    }

    const items = [
      { id: 'mobileMenuOpen', label: 'Open AI HTML / Project…', fn: () => $('openProject')?.click() },
      { id: 'mobileMenuSave', label: '↓ Save project', fn: () => $('saveProject')?.click() },
      { id: 'mobileMenuImport', label: '+ Import images', fn: () => { switchView('media'); $('importImages')?.click(); } },
      { id: 'mobileMenuTemplates', label: 'Templates', fn: () => $('openTemplates')?.click() },
      { id: 'mobileMenuBlank', label: 'New blank project', fn: () => $('newProject')?.click() },
    ];

    const closeMenu = () => {
      if (SUPPORTS_POPOVER) {
        try { if (menu.matches(':popover-open')) menu.hidePopover(); } catch (_) {}
      } else {
        menu.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
      }
    };

    items.forEach(spec => {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = spec.id;
      b.textContent = spec.label;
      b.addEventListener('click', () => {
        closeMenu();
        spec.fn();
      });
      menu.appendChild(b);
    });

    if (SUPPORTS_POPOVER) {
      menu.addEventListener('toggle', ev => {
        btn.setAttribute('aria-expanded', String(ev.newState === 'open'));
      });
    } else {
      btn.addEventListener('click', () => {
        menu.hidden = !menu.hidden;
        btn.setAttribute('aria-expanded', String(!menu.hidden));
      });
      document.addEventListener('click', ev => {
        if (!menu.hidden && !ev.target.closest('#mobileProjectMenu, #mobileProjectMenuBtn')) closeMenu();
      });
    }

    actions.prepend(btn);
    document.body.appendChild(menu);
  }

  function mountScrollFadeHints() {
    if (typeof IntersectionObserver === 'undefined') return;
    if (typeof CSS !== 'undefined' && CSS.supports && CSS.supports('animation-timeline', 'scroll()')) return;
    const attach = (scroller) => {
      if (!scroller || scroller.dataset.scrollFadeWired === 'true') return;
      scroller.dataset.scrollFadeWired = 'true';
      const update = () => {
        const max = scroller.scrollWidth - scroller.clientWidth;
        scroller.classList.toggle('more-start', scroller.scrollLeft > 2);
        scroller.classList.toggle('more-end', max - scroller.scrollLeft > 2);
      };
      scroller.addEventListener('scroll', update, { passive: true });
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(scroller);
      update();
    };
    document.querySelectorAll('.section-filter-bar, #studioPreviewBeatList').forEach(attach);
  }

  function mountPreviewImportBanner() {
    const stageWell = document.querySelector('main.stage-well');
    if (!stageWell || $('studioImportBanner')) return;

    const banner = document.createElement('section');
    banner.id = 'studioImportBanner';
    banner.className = 'studio-import-banner';
    banner.setAttribute('aria-label', 'Import status');
    banner.hidden = true;
    const anchor = $('gesturePadHud') || $('abContainer');
    if (anchor && anchor.parentElement === stageWell) anchor.insertAdjacentElement('beforebegin', banner);
    else stageWell.prepend(banner);

    const renderBanner = (receipt) => {
      if (!receipt) {
        banner.hidden = true;
        banner.replaceChildren();
        return;
      }
      const hasError = receipt.status === 'error';
      const hasPartial = receipt.status === 'partial' || Boolean(receipt.relinkable && receipt.missing?.length);
      const hasAutoMatch = Boolean(receipt.suggestedMatches?.length);
      const hasNormalize = Boolean(receipt.canNormalizePacing);
      const hasAddable = Boolean(receipt.addableMediaIds?.length);
      if (!hasError && !hasPartial && !hasAutoMatch && !hasNormalize && !hasAddable) {
        banner.hidden = true;
        banner.replaceChildren();
        return;
      }

      banner.hidden = false;
      banner.dataset.status = receipt.status || 'ok';
      banner.setAttribute('role', hasError ? 'alert' : 'status');
      banner.setAttribute('aria-live', hasError ? 'assertive' : 'polite');
      banner.replaceChildren();

      const head = document.createElement('div');
      head.className = 'studio-import-banner-head';
      const textWrap = document.createElement('div');
      textWrap.className = 'studio-import-banner-text';
      const title = document.createElement('strong');
      const detail = document.createElement('span');
      if (hasError) {
        title.textContent = `${receipt.action || 'Import'} failed`;
        detail.textContent = (receipt.missing && receipt.missing[0]) || 'File could not be imported. Existing project preserved.';
      } else if (hasAutoMatch) {
        title.textContent = `${receipt.suggestedMatches.length} image match${receipt.suggestedMatches.length === 1 ? '' : 'es'} ready`;
        detail.textContent = `${receipt.missing?.length || 0} missing image${(receipt.missing?.length || 0) === 1 ? '' : 's'} remaining.`;
      } else if (hasPartial) {
        const missN = receipt.missing?.length || 0;
        title.textContent = `Opened with ${missN} missing image${missN === 1 ? '' : 's'}`;
        detail.textContent = hasNormalize
          ? 'Relink missing plates or normalize AI pacing.'
          : 'Relink missing plates before exporting video.';
      } else if (hasNormalize) {
        title.textContent = 'AI pacing can be normalized';
        detail.textContent = 'Standardize long or uneven clip durations in one tap.';
      } else if (hasAddable) {
        const n = receipt.addableMediaIds.length;
        title.textContent = `Imported ${n} image${n === 1 ? '' : 's'} to Media`;
        detail.textContent = 'Want to append them as beats on your timeline?';
      }
      textWrap.append(title, detail);

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.id = 'studioImportBannerDismiss';
      closeBtn.className = 'studio-import-banner-close';
      closeBtn.setAttribute('aria-label', 'Dismiss import banner');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', () => {
        banner.hidden = true;
      });
      head.append(textWrap, closeBtn);

      const actions = document.createElement('div');
      actions.className = 'studio-import-banner-actions';
      const addBtn = (id, label, kind, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = id;
        if (kind) b.className = kind;
        b.textContent = label;
        b.addEventListener('click', fn);
        actions.appendChild(b);
      };

      if (hasAddable) {
        const n = receipt.addableMediaIds.length;
        addBtn('studioBannerAddTimeline', `Add ${n} clip${n === 1 ? '' : 's'} to timeline`, 'primary', () => {
          document.dispatchEvent(new CustomEvent('hm:receipt-add-to-timeline', { detail: receipt.addableMediaIds }));
        });
      }
      if (hasAutoMatch) {
        const n = receipt.suggestedMatches.length;
        addBtn('studioBannerAutoMatch', `Auto-match ${n}`, 'primary', () => {
          document.dispatchEvent(new CustomEvent('hm:receipt-automatch', { detail: receipt.suggestedMatches }));
        });
      }
      if (hasPartial && receipt.relinkable) {
        addBtn('studioBannerRelink', 'Relink missing…', hasAutoMatch ? '' : 'primary', () => {
          $('relinkAssetsInput')?.click();
        });
      }
      if (hasNormalize) {
        addBtn('studioBannerNormalize', 'Normalize AI pacing', (!hasPartial && !hasAutoMatch) ? 'primary' : '', () => {
          document.dispatchEvent(new CustomEvent('hm:receipt-normalize-pacing'));
        });
      }
      if (hasError && receipt.formatHint) {
        addBtn('studioBannerCopyHint', 'Copy AI HTML format hint', 'primary', () => {
          const realHintBtn = $('importReceiptCopyHint');
          if (realHintBtn) {
            realHintBtn.click();
            S.status?.('Copied AI HTML format hint.');
          } else if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(receipt.formatHint).then(() => S.status?.('Copied AI HTML format hint.')).catch(() => {});
          }
        });
      }
      addBtn('studioBannerDetails', 'Details', '', () => {
        switchView('media');
        $('importReceipt')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });

      banner.append(head, actions);
    };

    document.addEventListener('hm:importreceipt', (ev) => renderBanner(ev.detail || null));
    if (window.HMImportReceipt?.current) renderBanner(window.HMImportReceipt.current());
  }

  function mountLiveToast() {
    if ($('studioToast')) return;
    const toast = document.createElement('div');
    toast.id = 'studioToast';
    toast.className = 'studio-toast';
    toast.hidden = true;
    const textEl = document.createElement('span');
    textEl.id = 'studioToastText';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'studioToastClose';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '×';
    toast.append(textEl, closeBtn);
    document.body.appendChild(toast);

    let timer = 0;
    const hide = () => {
      clearTimeout(timer);
      toast.hidden = true;
      toast.classList.remove('is-visible');
    };
    closeBtn.addEventListener('click', hide);
    toast.addEventListener('pointerenter', () => clearTimeout(timer));

    const SILENT_PREFIXES = /^(Ready\b|Opening\b|Loading\b|Blank project\b)/i;
    let lastBannerShownAt = 0;
    document.addEventListener('hm:importreceipt', (ev) => {
      const banner = $('studioImportBanner');
      if (ev?.detail && banner && !banner.hidden) {
        lastBannerShownAt = Date.now();
        hide();
      }
    });
    window.addEventListener('hm:status', (ev) => {
      const msg = String(ev?.detail?.text || '').trim();
      const bad = Boolean(ev?.detail?.bad);
      if (!msg) return;
      if (!bad && SILENT_PREFIXES.test(msg)) return;
      // Avoid duplicating an import error/relink notice already shown in #studioImportBanner on Preview
      const onPreview = Boolean($('shellFocusPreview')?.checked);
      const bannerEl = $('studioImportBanner');
      if (onPreview && bannerEl && !bannerEl.hidden && (Date.now() - lastBannerShownAt) < 1200) {
        return;
      }
      clearTimeout(timer);
      textEl.textContent = msg;
      toast.dataset.kind = bad ? 'error' : 'info';
      toast.setAttribute('role', bad ? 'alert' : 'status');
      toast.setAttribute('aria-live', bad ? 'assertive' : 'polite');
      toast.hidden = false;
      requestAnimationFrame(() => toast.classList.add('is-visible'));
      // Persist errors until dismissed (modern-web-guidance); auto-dismiss info notices
      if (!bad) {
        timer = setTimeout(hide, 3400);
      }
    });
  }

  mountDrawers();
  mountFilterBars();
  mountMobileProjectMenu();
  mountMobileStageScrub();
  mountStudioPreviewDeck();
  mountPreviewImportBanner();
  mountLiveToast();
  mountQaShortcutsCard();
  mountScrollFadeHints();
  syncLintAutoDisclosure();
  wireCrossPanelShortcuts();
  syncViewportMode();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      mountDynamicDrawers();
      syncAllDrawersForViewport();
    }, { once: true });
  }

  if (MOBILE_MQ?.addEventListener) {
    MOBILE_MQ.addEventListener('change', syncViewportMode);
    NARROW_MQ?.addEventListener('change', syncAllDrawersForViewport);
  }

  window.HMUiLayout = {
    isMobile,
    switchView,
    syncViewportMode,
    setDrawer(id, open) {
      const entry = drawers.get(id);
      if (!entry) return false;
      if (isMobile()) entry.userSetMobile = !!open;
      else entry.userSetDesktop = !!open;
      applyDrawerState(entry, !!open);
      return true;
    },
    getDrawerState(id) {
      const entry = drawers.get(id);
      return entry ? entry.container.dataset.uiCollapsed !== 'true' : null;
    }
  };
})();
