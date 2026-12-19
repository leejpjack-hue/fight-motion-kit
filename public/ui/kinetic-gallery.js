/* HM-KINETIC-GALLERY: Production Kinetic Gallery studio layer (New Option 3).
 * Adds sunlit architectural light-well with optical rack-focus & gentle fine-pointer parallax,
 * plus a bi-directionally synced architectural Quick Beat Sheet on Preview. Strictly FE-only. */
(function (root) {
  'use strict';

  const S = root.HMStudio;
  if (!S || typeof document === 'undefined') return;
  const $ = (id) => document.getElementById(id);

  // Canonical 6-option Strike Accent set matching Gesture Pad 1-to-1 (zero photo overlays)
  const GALLERY_FX = Object.freeze([
    { id: 'none', label: 'Clean' },
    { id: 'shake', label: 'Shake' },
    { id: 'hit_orange', label: 'Impact' },
    { id: 'hitstop_2f', label: 'Hitstop' },
    { id: 'fist_pressure', label: 'Fist' },
    { id: 'speed_lines', label: 'Speed' },
  ]);

  function activeIndexAt(atoms, t) {
    if (!Array.isArray(atoms) || !atoms.length) return 0;
    let acc = 0;
    for (let i = 0; i < atoms.length; i++) {
      acc += Number(atoms[i].duration_s) || 0;
      if (t < acc - 1e-6) return i;
    }
    return atoms.length - 1;
  }

  function primaryFxOf(atom) {
    const h = atom?.fx_hooks?.[0];
    if (!h) return 'none';
    return typeof h === 'string' ? h : (h.type || 'none');
  }

  function isStudioPlaying() {
    const playBtn = $('play');
    if (typeof S.playing === 'boolean') return S.playing;
    if (playBtn) {
      const txt = (playBtn.textContent || '').trim().toLowerCase();
      const lbl = (playBtn.getAttribute('aria-label') || '').toLowerCase();
      if (lbl.includes('pause') || txt.includes('pause') || txt === '❚❚' || txt === '⏸') return true;
    }
    return false;
  }

  function mount() {
    const stageWell = document.querySelector('main.stage-well');
    if (!stageWell || $('galleryQuickSheet')) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointer = window.matchMedia('(pointer: coarse)');

    // 1. Fixed sunlit architectural stone light-well behind the frosted studio
    let bgWrap = $('galleryLightwell');
    if (!bgWrap) {
      bgWrap = document.createElement('div');
      bgWrap.id = 'galleryLightwell';
      bgWrap.className = 'gallery-lightwell';
      bgWrap.setAttribute('aria-hidden', 'true');
      const img = document.createElement('img');
      img.id = 'galleryLightwellImg';
      img.className = 'gallery-lightwell-img is-soft';
      img.src = './assets/gallery-stone-well.jpg';
      img.alt = '';
      img.decoding = 'async';
      img.fetchPriority = 'low';
      bgWrap.appendChild(img);
      document.body.prepend(bgWrap);
    }
    const bgImg = $('galleryLightwellImg');

    // 2. Architectural frosted Quick Beat Sheet beside the frameless 16:9 aperture (and Beat Details mode on mobile)
    const sheet = document.createElement('aside');
    sheet.id = 'galleryQuickSheet';
    sheet.className = 'gallery-quick-sheet';
    sheet.setAttribute('aria-label', 'Active beat quick controls');
    sheet.innerHTML = [
      '<h2 class="gallery-sheet-title" id="gallerySheetTitle">Opening clash</h2>',
      '<p class="gallery-sheet-sub">Adjust hold timing, camera framing, strike accent, or caption for the active beat. Drag inside the aperture to scrub.</p>',
      '<div class="gallery-field">',
      '  <div class="gallery-field-head">',
      '    <label for="gallerySheetDur">Beat duration</label>',
      '    <output class="gallery-val" id="gallerySheetDurVal">0.50 s</output>',
      '  </div>',
      '  <input type="range" id="gallerySheetDur" min="0.2" max="2.5" step="0.05" value="0.5" aria-valuetext="0.50 seconds">',
      '</div>',
      '<div class="gallery-field">',
      '  <label for="gallerySheetCam">Camera framing</label>',
      '  <select id="gallerySheetCam"></select>',
      '</div>',
      '<div class="gallery-field">',
      '  <span class="gallery-field-title" id="galleryFxTitle">Strike accent</span>',
      '  <div class="gallery-seg" id="gallerySheetFx" role="radiogroup" aria-labelledby="galleryFxTitle"></div>',
      '</div>',
      '<div class="gallery-field">',
      '  <label for="gallerySheetCaption">Beat caption</label>',
      '  <input type="text" id="gallerySheetCaption" maxlength="80" enterkeyhint="done" placeholder="Optional sound word or title">',
      '</div>',
      '<div class="gallery-cta-row">',
      '  <button type="button" class="gallery-play-btn" id="gallerySheetPlay">Play exchange</button>',
      '  <label class="gallery-focus-opt" for="galleryRackFocus">',
      '    <input type="checkbox" id="galleryRackFocus" checked>',
      '    <span>Soften light-well while paused</span>',
      '  </label>',
      '</div>',
    ].join('');

    const gestureDeck = $('gesturePadDeck');
    if (gestureDeck && gestureDeck.parentElement === stageWell) {
      gestureDeck.insertAdjacentElement('afterend', sheet);
    } else {
      stageWell.appendChild(sheet);
    }

    const titleEl = $('gallerySheetTitle');
    const durInput = $('gallerySheetDur');
    const durVal = $('gallerySheetDurVal');
    const camSelect = $('gallerySheetCam');
    const fxSeg = $('gallerySheetFx');
    const capInput = $('gallerySheetCaption');
    const playBtn = $('gallerySheetPlay');
    const rackCheck = $('galleryRackFocus');

    // Build connected 6-option parametric Strike Accent radio segmented grid
    GALLERY_FX.forEach((item) => {
      const lbl = document.createElement('label');
      lbl.className = 'gallery-seg-opt';
      const inp = document.createElement('input');
      inp.type = 'radio';
      inp.name = 'gallerySheetFx';
      inp.value = item.id;
      inp.addEventListener('change', () => {
        if (!inp.checked) return;
        const realBtn = document.querySelector(`#effectOptions button[data-effect="${item.id}"]`);
        if (realBtn) realBtn.click();
      });
      const span = document.createElement('span');
      span.textContent = item.label;
      lbl.append(inp, span);
      fxSeg.appendChild(lbl);
    });

    function syncCameraOptions() {
      const realCam = $('camera');
      if (!realCam || !realCam.options.length) return;
      const sig = Array.from(realCam.options).map((o) => o.value).join('|');
      if (camSelect.dataset.sig === sig) return;
      camSelect.dataset.sig = sig;
      camSelect.replaceChildren();
      Array.from(realCam.options).forEach((opt) => {
        const clone = document.createElement('option');
        clone.value = opt.value;
        clone.textContent = opt.textContent;
        camSelect.appendChild(clone);
      });
    }

    function updateOpticalFocus() {
      if (!bgImg) return;
      const soften = Boolean(rackCheck.checked) && !isStudioPlaying() && !coarsePointer.matches;
      bgImg.classList.toggle('is-soft', soften);
    }

    function syncSheet() {
      syncCameraOptions();
      const atoms = Array.isArray(S.show?.atoms) ? S.show.atoms : [];
      const playing = isStudioPlaying();
      const idx = atoms.length
        ? (playing ? activeIndexAt(atoms, S.time || 0) : (Number.isInteger(S.selectedIndex) ? S.selectedIndex : 0))
        : 0;
      const cur = atoms[idx] || null;
      const hasClip = Boolean(cur);

      sheet.dataset.empty = hasClip ? 'false' : 'true';
      durInput.disabled = !hasClip;
      camSelect.disabled = !hasClip;
      capInput.disabled = !hasClip;
      playBtn.disabled = !hasClip;
      fxSeg.querySelectorAll('input').forEach((inp) => { inp.disabled = !hasClip; });

      const subEl = sheet.querySelector('.gallery-sheet-sub');
      if (cur) {
        const dur = Math.max(0.1, Number(cur.duration_s) || 0.5);
        titleEl.textContent = cur.label || cur.id || `Beat ${idx + 1}`;
        if (subEl) subEl.textContent = 'Adjust hold timing, camera framing, strike accent, or caption for the active beat. Drag inside the aperture to scrub.';
        durVal.textContent = `${dur.toFixed(2)} s`;
        durInput.setAttribute('aria-valuetext', `${dur.toFixed(2)} seconds`);
        if (document.activeElement !== durInput) {
          durInput.max = String(Math.max(2.5, Math.ceil(dur)));
          durInput.value = String(dur);
        }
        const cam = cur.camera?.preset || $('camera')?.value || 'static_hold';
        if (document.activeElement !== camSelect && camSelect.querySelector(`option[value="${cam}"]`)) {
          camSelect.value = cam;
        }
        const fx = primaryFxOf(cur);
        const fxInp = fxSeg.querySelector(`input[value="${fx}"]`);
        if (fxInp) fxInp.checked = true;
        else fxSeg.querySelectorAll('input').forEach((i) => { i.checked = false; });

        if (document.activeElement !== capInput) {
          capInput.value = cur.caption || '';
        }
      } else {
        titleEl.textContent = 'No beat selected';
        if (subEl) subEl.textContent = 'Import images or open an AI Motion HTML to start editing beats.';
        durVal.textContent = '0.00 s';
        durInput.value = '0.2';
        durInput.setAttribute('aria-valuetext', '0.00 seconds');
        fxSeg.querySelectorAll('input').forEach((i) => { i.checked = false; });
        if (document.activeElement !== capInput) capInput.value = '';
      }

      // Label swaps between Play/Pause; do not set aria-pressed (modern-web-guidance)
      playBtn.textContent = playing ? 'Pause exchange' : 'Play exchange';
      playBtn.classList.toggle('is-playing', playing);
      updateOpticalFocus();
    }

    // Wire bi-directional controls directly into the real studio inputs so Undo & compose stay canonical
    durInput.addEventListener('input', () => {
      const formatted = Number(durInput.value).toFixed(2);
      durVal.textContent = `${formatted} s`;
      durInput.setAttribute('aria-valuetext', `${formatted} seconds`);
    });
    durInput.addEventListener('change', () => {
      const realDur = $('duration');
      if (!realDur) return;
      realDur.value = Number(durInput.value).toFixed(2);
      realDur.dispatchEvent(new Event('change', { bubbles: true }));
    });

    camSelect.addEventListener('change', () => {
      const realCam = $('camera');
      if (!realCam) return;
      realCam.value = camSelect.value;
      realCam.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Live debounced caption sync (IME-safe) so edits appear immediately on the sticky stage without blur
    let capSyncTimer = 0;
    function commitCaption() {
      clearTimeout(capSyncTimer);
      const realCap = $('caption');
      if (!realCap) return;
      if (realCap.value === capInput.value) return;
      realCap.value = capInput.value;
      realCap.dispatchEvent(new Event('input', { bubbles: true }));
      realCap.dispatchEvent(new Event('change', { bubbles: true }));
    }
    capInput.addEventListener('input', (ev) => {
      if (ev.isComposing) return;
      clearTimeout(capSyncTimer);
      capSyncTimer = setTimeout(commitCaption, 180);
    });
    capInput.addEventListener('compositionend', () => {
      clearTimeout(capSyncTimer);
      capSyncTimer = setTimeout(commitCaption, 80);
    });
    capInput.addEventListener('change', commitCaption);

    playBtn.addEventListener('click', () => {
      $('play')?.click();
      setTimeout(syncSheet, 30);
    });

    rackCheck.addEventListener('change', updateOpticalFocus);

    // Subtle fine-pointer daylight parallax on the architectural concrete light-well
    // Disabled automatically on touch devices (pointer: coarse) and prefers-reduced-motion: reduce.
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    function tickParallax() {
      rafId = 0;
      if (reducedMotion.matches || coarsePointer.matches || !bgImg) return;
      curX += (targetX - curX) * 0.12;
      curY += (targetY - curY) * 0.12;
      bgImg.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0) scale(1.06)`;
      if (Math.abs(targetX - curX) > 0.15 || Math.abs(targetY - curY) > 0.15) {
        rafId = requestAnimationFrame(tickParallax);
      }
    }

    window.addEventListener('pointermove', (ev) => {
      if (reducedMotion.matches || coarsePointer.matches || !bgImg) return;
      const nx = ev.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = ev.clientY / Math.max(1, window.innerHeight) - 0.5;
      targetX = -nx * 16;
      targetY = -ny * 10;
      if (!rafId) rafId = requestAnimationFrame(tickParallax);
    }, { passive: true });

    const resetParallaxIfReduced = () => {
      if ((reducedMotion.matches || coarsePointer.matches) && bgImg) {
        targetX = 0;
        targetY = 0;
        curX = 0;
        curY = 0;
        bgImg.style.transform = 'scale(1.04)';
      }
      updateOpticalFocus();
    };
    if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', resetParallaxIfReduced);
    if (coarsePointer.addEventListener) coarsePointer.addEventListener('change', resetParallaxIfReduced);
    resetParallaxIfReduced();

    // Sync whenever project, clip, camera options, or play button state updates
    window.addEventListener('hm:projectchange', syncSheet);
    $('play')?.addEventListener('click', () => setTimeout(syncSheet, 40));
    $('camera')?.addEventListener('change', syncSheet);
    $('duration')?.addEventListener('change', syncSheet);
    $('caption')?.addEventListener('change', syncSheet);

    const realPlay = $('play');
    if (realPlay && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncSheet).observe(realPlay, { childList: true, characterData: true, attributes: true, subtree: true });
    }
    const tc = $('timecode');
    if (tc && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncSheet).observe(tc, { childList: true, subtree: true, characterData: true });
    }
    const realCamEl = $('camera');
    if (realCamEl && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncSheet).observe(realCamEl, { childList: true });
    }
    const clipsHost = $('timelineClips');
    if (clipsHost && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncSheet).observe(clipsHost, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }

    syncSheet();
    setTimeout(syncSheet, 250);

    root.HMKineticGallery = {
      sync: syncSheet,
      setRackFocus(on) {
        rackCheck.checked = Boolean(on);
        updateOpticalFocus();
      },
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})(typeof window !== 'undefined' ? window : globalThis);
