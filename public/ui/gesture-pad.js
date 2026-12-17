/* HM-GESTURE-PAD: Mobile-first direct-manipulation Gesture Pad on Preview stage.
 * Swipe-to-scrub, Shift+Drag / Cam-Draw chalk camera vectors, 3x4 thumb FX & timing deck,
 * hairline beat edge bar, and native Popover radial action menu. Strictly FE-only. */
(function (root) {
  'use strict';

  const S = root.HMStudio;
  if (!S || typeof document === 'undefined') return;
  const $ = (id) => document.getElementById(id);

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SUPPORTS_POPOVER = Object.hasOwn(HTMLElement.prototype, 'popover');

  const CAM_CYCLE = [
    'static_hold', 'eye_push', 'eye_orbit', 'whip_A_to_B',
    'ecu_jitter', 'low_dive_under', 'low_rise', 'dutch_snap',
  ];

  const COMBO_PADS = Object.freeze([
    { key: 'j', fx: 'hit_orange', label: 'Hit', title: 'Stamp orange impact burst (J)' },
    { key: 'k', fx: 'hitstop_2f', label: 'Stop 2f', title: 'Stamp 2-frame anime hitstop (K)' },
    { key: 'l', fx: 'fist_pressure', label: 'Fist', title: 'Stamp fist pressure (L)' },
    { key: 'u', fx: 'leg_arc', label: 'Leg Arc', title: 'Stamp leg arc whip (U)' },
    { key: 'i', fx: 'speed_lines', label: 'Speed', title: 'Stamp speed lines (I)' },
    { key: 'o', fx: 'none', label: 'Clean', title: 'Clear FX on current beat (O)' },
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

  function makeFxPayload(fxId) {
    if (!fxId || fxId === 'none') return [];
    if (fxId === 'speed_lines') return [{ type: 'speed_lines', t_rel: 0.08, t_rel_end: 0.92, params: { strength: 1.0 } }];
    if (fxId === 'hitstop_2f') return [{ type: 'hitstop_2f', t_rel: 0.08, params: { frames: 2 } }];
    return [{ type: fxId, t_rel: 0.08, params: { scale: 1.0 } }];
  }

  function classifyCamStroke(p0, p1) {
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const dist = Math.hypot(dx, dy);
    if (dist < 50) return 'static_hold';
    if (Math.abs(dx) > Math.abs(dy) * 1.35) return 'whip_A_to_B';
    if (dy < -40) return 'eye_push';
    if (dy > 40) return 'low_dive_under';
    return 'dutch_snap';
  }

  function mount() {
    const stageWell = document.querySelector('main.stage-well');
    const stageSurround = document.querySelector('#paneA .stage-surround');
    const stage = $('stage');
    const abContainer = $('abContainer');
    const transportRight = stageWell?.querySelector('.transport-right');
    if (!stageWell || !stageSurround || !stage || !abContainer || $('gesturePadDeck')) return;

    let camDrawMode = false;
    let desktopExpanded = false;
    let toastTimer = 0;
    let lastMenuTrigger = null;

    // 1. Live HUD bar above the fight frame on mobile Preview
    const hud = document.createElement('div');
    hud.id = 'gesturePadHud';
    hud.className = 'gesture-pad-hud';
    hud.setAttribute('aria-label', 'Live beat and gesture status');
    hud.innerHTML =
      '<div class="gesture-hud-top">' +
        '<strong id="gestureHudBeat">01 · Opening clash</strong>' +
        '<output id="gestureHudClock">00:00.00 / 00:05.00</output>' +
      '</div>' +
      '<div class="gesture-hud-sub" id="gestureHudSub">CAM static_hold · FX shake · Swipe frame to scrub</div>';

    // 2. Chalk vector SVG overlay + subtle non-seizure toast inside stage surround
    const chalk = document.createElementNS(SVG_NS, 'svg');
    chalk.id = 'gestureChalkOverlay';
    chalk.setAttribute('class', 'gesture-chalk-overlay');
    chalk.setAttribute('viewBox', '0 0 1280 720');
    chalk.setAttribute('aria-hidden', 'true');
    stageSurround.appendChild(chalk);

    const toast = document.createElement('div');
    toast.id = 'gesturePadToast';
    toast.className = 'gesture-pad-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    stageSurround.appendChild(toast);

    // 3. Hairline tappable beat edge bar directly under the fight frame
    const edgeBar = document.createElement('div');
    edgeBar.id = 'gestureBeatEdge';
    edgeBar.className = 'gesture-beat-edge';
    edgeBar.setAttribute('role', 'group');
    edgeBar.setAttribute('aria-label', 'Jump to fight beat');

    // 4. Symmetrical 3x4 handheld thumb deck
    const deck = document.createElement('section');
    deck.id = 'gesturePadDeck';
    deck.className = 'gesture-pad-deck';
    deck.setAttribute('aria-label', 'Mobile gesture combo pad');
    deck.dataset.desktopOpen = 'false';

    // 5. Native [popover="auto"] quick action / radial menu + cursor anchor (modern-web-guidance context-menu)
    const menuAnchor = document.createElement('span');
    menuAnchor.id = 'gestureMenuAnchor';
    menuAnchor.className = 'gesture-menu-anchor';
    menuAnchor.setAttribute('aria-hidden', 'true');

    const radialMenu = document.createElement('div');
    radialMenu.id = 'gestureRadialMenu';
    radialMenu.className = 'gesture-radial-menu';
    radialMenu.setAttribute('role', 'menu');
    radialMenu.setAttribute('aria-label', 'Beat quick actions');
    if (SUPPORTS_POPOVER) radialMenu.setAttribute('popover', 'auto');
    else radialMenu.hidden = true;

    const menuItems = [
      { id: 'gestureActSplit', label: 'Split beat', fn: () => { $('splitClip')?.click(); flash('Split beat'); } },
      { id: 'gestureActDup', label: 'Duplicate', fn: () => { $('duplicate')?.click(); flash('Duplicated'); } },
      { id: 'gestureActNextCam', label: 'Next cam', fn: () => cycleCamera() },
      { id: 'gestureActUndo', label: 'Undo', fn: () => { S.restore?.(-1); flash('Undid edit'); } },
      { id: 'gestureActDelete', label: 'Delete beat', fn: () => { $('delete')?.click(); flash('Beat removed'); } },
      { id: 'gestureActExport', label: 'Export Video', fn: () => $('studioExportVideo')?.click() },
    ];
    menuItems.forEach((spec) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = spec.id;
      b.setAttribute('role', 'menuitem');
      b.textContent = spec.label;
      b.addEventListener('click', () => {
        closeRadialMenu();
        spec.fn();
      });
      radialMenu.appendChild(b);
    });

    // Insert cleanly into Preview stage-well
    abContainer.insertAdjacentElement('beforebegin', hud);
    abContainer.insertAdjacentElement('afterend', edgeBar);
    edgeBar.insertAdjacentElement('afterend', deck);
    stageWell.append(menuAnchor, radialMenu);

    // Optional desktop toggle button in transport-right so desktop users can pop open the combo deck on demand
    let desktopToggle = null;
    if (transportRight && !$('gesturePadToggle')) {
      desktopToggle = document.createElement('button');
      desktopToggle.type = 'button';
      desktopToggle.id = 'gesturePadToggle';
      desktopToggle.className = 'gesture-desktop-toggle';
      desktopToggle.setAttribute('aria-pressed', 'false');
      desktopToggle.setAttribute('aria-controls', 'gesturePadDeck');
      desktopToggle.title = 'Toggle handheld Gesture Combo Pad';
      desktopToggle.textContent = 'Pad';
      desktopToggle.addEventListener('click', () => {
        desktopExpanded = !desktopExpanded;
        deck.dataset.desktopOpen = String(desktopExpanded);
        desktopToggle.setAttribute('aria-pressed', String(desktopExpanded));
      });
      transportRight.prepend(desktopToggle);
    }

    function flash(msg) {
      toast.textContent = msg;
      toast.classList.add('is-visible');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 750);
    }

    function isRadialOpen() {
      if (SUPPORTS_POPOVER) return radialMenu.matches(':popover-open');
      return !radialMenu.hidden;
    }

    function openRadialMenu(triggerEl, clientX, clientY) {
      lastMenuTrigger = triggerEl || $('gestureRadialBtn');
      if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
        menuAnchor.style.left = `${Math.max(12, Math.min(window.innerWidth - 12, clientX))}px`;
        menuAnchor.style.top = `${Math.max(12, Math.min(window.innerHeight - 12, clientY))}px`;
      } else if (lastMenuTrigger) {
        const r = lastMenuTrigger.getBoundingClientRect();
        menuAnchor.style.left = `${r.left + r.width / 2}px`;
        menuAnchor.style.top = `${r.top}px`;
      }
      if (SUPPORTS_POPOVER) {
        try {
          radialMenu.showPopover({ source: menuAnchor });
        } catch (_) {
          radialMenu.showPopover();
        }
      } else {
        radialMenu.hidden = false;
      }
      radialMenu.querySelector('button:not(:disabled)')?.focus();
    }

    function closeRadialMenu() {
      if (!isRadialOpen()) return;
      if (SUPPORTS_POPOVER) {
        try { radialMenu.hidePopover(); } catch (_) {}
      } else {
        radialMenu.hidden = true;
      }
      lastMenuTrigger?.focus();
    }

    if (SUPPORTS_POPOVER) {
      radialMenu.addEventListener('toggle', (ev) => {
        if (ev.newState === 'closed') lastMenuTrigger?.focus();
      });
    } else {
      document.addEventListener('click', (ev) => {
        if (!radialMenu.hidden && !ev.target.closest('#gestureRadialMenu, #gestureRadialBtn')) closeRadialMenu();
      });
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && !radialMenu.hidden) closeRadialMenu();
      });
    }

    function currentTargetIndex() {
      const atoms = S.show?.atoms || [];
      if (!atoms.length) return -1;
      return S.playing ? activeIndexAt(atoms, S.time || 0) : (Number.isInteger(S.selectedIndex) ? S.selectedIndex : 0);
    }

    function stampFx(fxId, label) {
      const idx = currentTargetIndex();
      if (idx < 0 || S.recording) return;
      S.editProject((proj) => {
        const a = proj.show.atoms[idx];
        if (!a) return idx;
        a.fx_hooks = makeFxPayload(fxId);
        return idx;
      });
      flash(fxId === 'none' ? 'FX Cleared' : label);
    }

    function setCamDraw(next) {
      camDrawMode = Boolean(next);
      stageSurround.dataset.camDraw = String(camDrawMode);
      const btn = $('gestureCamDrawBtn');
      if (btn) {
        btn.setAttribute('aria-pressed', String(camDrawMode));
        btn.querySelector('.gpad-main').textContent = camDrawMode ? 'Drawing Cam' : 'Cam Draw';
      }
      flash(camDrawMode ? 'Swipe fight to draw cam' : 'Swipe fight to scrub');
    }

    function applyCamPreset(preset, label) {
      const idx = currentTargetIndex();
      if (idx < 0 || S.recording) return;
      S.editProject((proj) => {
        const a = proj.show.atoms[idx];
        if (!a) return idx;
        const prev = a.camera && typeof a.camera === 'object' ? a.camera : {};
        a.camera = Object.assign({}, prev, { preset, intensity: preset === 'static_hold' ? 1 : 1.2 });
        return idx;
      });
      flash(label || `Cam · ${preset.replace(/_/g, ' ')}`);
    }

    function cycleCamera() {
      const idx = currentTargetIndex();
      if (idx < 0) return;
      const cur = S.show?.atoms?.[idx]?.camera?.preset || 'static_hold';
      const next = CAM_CYCLE[(CAM_CYCLE.indexOf(cur) + 1) % CAM_CYCLE.length];
      applyCamPreset(next, `Cam · ${next.replace(/_/g, ' ')}`);
    }

    // Build 12 symmetrical thumb pads (3 columns x 4 rows)
    function makePad({ id, main, hint, ariaLabel, kind, onClick }) {
      const b = document.createElement('button');
      b.type = 'button';
      if (id) b.id = id;
      b.className = 'gpad-btn' + (kind ? ` gpad-${kind}` : '');
      if (ariaLabel) b.setAttribute('aria-label', ariaLabel);
      b.innerHTML = `<span class="gpad-hint" aria-hidden="true">${hint}</span><span class="gpad-main">${main}</span>`;
      b.addEventListener('click', onClick);
      return b;
    }

    const playPad = makePad({
      id: 'gesturePlayPad',
      hint: 'SPACE',
      main: 'Play',
      ariaLabel: 'Play fight preview',
      kind: 'primary',
      onClick: () => $('play')?.click(),
    });
    const camDrawPad = makePad({
      id: 'gestureCamDrawBtn',
      hint: 'DRAW',
      main: 'Cam Draw',
      ariaLabel: 'Toggle drawing camera vectors directly across the fight frame',
      onClick: () => setCamDraw(!camDrawMode),
    });
    camDrawPad.setAttribute('aria-pressed', 'false');

    const radialPad = makePad({
      id: 'gestureRadialBtn',
      hint: 'MENU',
      main: 'Actions',
      ariaLabel: 'Open beat quick actions menu',
      onClick: () => {
        if (isRadialOpen()) closeRadialMenu();
        else openRadialMenu(radialPad);
      },
    });
    radialPad.setAttribute('aria-haspopup', 'menu');

    const trimMinusPad = makePad({
      id: 'gestureTrimMinus',
      hint: 'TIME',
      main: '−0.1s',
      ariaLabel: 'Shorten current clip by 0.1 seconds',
      onClick: () => { $('shorter')?.click(); flash('−0.10s'); },
    });
    const trimPlusPad = makePad({
      id: 'gestureTrimPlus',
      hint: 'TIME',
      main: '+0.1s',
      ariaLabel: 'Lengthen current clip by 0.1 seconds',
      onClick: () => { $('longer')?.click(); flash('+0.10s'); },
    });
    const nextBeatPad = makePad({
      id: 'gestureNextBeat',
      hint: 'JUMP',
      main: 'Next Beat',
      ariaLabel: 'Jump to next beat',
      onClick: () => {
        const atoms = S.show?.atoms || [];
        if (!atoms.length) return;
        const cur = currentTargetIndex();
        const nextIdx = (cur + 1) % atoms.length;
        const clipBtn = $('timelineClips')?.querySelector(`.timeline-clip[data-index="${nextIdx}"]`);
        if (clipBtn) clipBtn.click();
        else $('next')?.click();
      },
    });

    deck.append(playPad, camDrawPad, radialPad, trimMinusPad, trimPlusPad, nextBeatPad);

    COMBO_PADS.forEach((pad) => {
      const btn = makePad({
        id: `gestureFx_${pad.fx}`,
        hint: pad.key.toUpperCase(),
        main: pad.label,
        ariaLabel: pad.title,
        kind: 'fx',
        onClick: () => stampFx(pad.fx, pad.label),
      });
      btn.dataset.gestureFx = pad.fx;
      btn.setAttribute('aria-pressed', 'false');
      deck.appendChild(btn);
    });

    // Direct canvas interaction: horizontal swipe scrubs (respecting pan-y page scroll),
    // Shift+Drag or Cam Draw mode draws a glowing chalk vector to commit a camera move!
    let dragMode = null;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let strokePts = [];
    let activePointerId = null;

    function clientToSvg(ev) {
      const r = stage.getBoundingClientRect();
      return [
        Math.round(((ev.clientX - r.left) / Math.max(1, r.width)) * 1280),
        Math.round(((ev.clientY - r.top) / Math.max(1, r.height)) * 720),
      ];
    }

    stage.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || S.recording) return;
      if (!(S.show?.atoms?.length)) return;
      if (ev.target !== stage) return;
      startX = ev.clientX;
      startY = ev.clientY;
      startTime = S.time || 0;
      activePointerId = ev.pointerId;
      if (ev.shiftKey || camDrawMode) {
        dragMode = 'stroke';
        strokePts = [clientToSvg(ev)];
        stage.setPointerCapture(ev.pointerId);
      } else {
        dragMode = 'pending-scrub';
      }
    });

    stage.addEventListener('pointermove', (ev) => {
      if (activePointerId !== ev.pointerId || !dragMode) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (dragMode === 'pending-scrub') {
        if (Math.hypot(dx, dy) < 8) return;
        // Let vertical finger drags scroll the page naturally (modern-web-guidance)
        if (Math.abs(dy) > Math.abs(dx) * 1.1) {
          dragMode = null;
          activePointerId = null;
          return;
        }
        dragMode = 'scrub';
        S.pause?.();
        try { stage.setPointerCapture(ev.pointerId); } catch (_) {}
      }

      if (dragMode === 'scrub') {
        const dur = Math.max(0.1, Number(S.duration) || 5);
        const w = Math.max(180, stage.getBoundingClientRect().width);
        const nextT = Math.max(0, Math.min(dur - 0.001, startTime + (dx / w) * dur));
        S.renderAt?.(nextT, { source: 'scrub' });
      } else if (dragMode === 'stroke') {
        strokePts.push(clientToSvg(ev));
        chalk.replaceChildren();
        const pl = document.createElementNS(SVG_NS, 'polyline');
        pl.setAttribute('points', strokePts.map((p) => p.join(',')).join(' '));
        pl.setAttribute('fill', 'none');
        pl.setAttribute('stroke', '#5EEAD4');
        pl.setAttribute('stroke-width', '8');
        pl.setAttribute('stroke-linecap', 'round');
        pl.setAttribute('stroke-linejoin', 'round');
        chalk.appendChild(pl);
      }
    });

    function finishPointer() {
      if (dragMode === 'stroke' && strokePts.length >= 2) {
        const preset = classifyCamStroke(strokePts[0], strokePts[strokePts.length - 1]);
        applyCamPreset(preset, `Stroke → ${preset.replace(/_/g, ' ')}`);
        setTimeout(() => chalk.replaceChildren(), 360);
      }
      dragMode = null;
      activePointerId = null;
      strokePts = [];
    }
    stage.addEventListener('pointerup', finishPointer);
    stage.addEventListener('pointercancel', finishPointer);
    stage.addEventListener('lostpointercapture', finishPointer);

    // Right-click on stage opens native popover quick action menu at pointer
    stage.addEventListener('contextmenu', (ev) => {
      if (!(S.show?.atoms?.length)) return;
      ev.preventDefault();
      openRadialMenu(stage, ev.clientX, ev.clientY);
    });

    // Live keyboard combo stamps (J/K/L/U/I/O) when not typing in an input or open modal
    window.addEventListener('keydown', (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.target.closest('input, textarea, select, [contenteditable]')) return;
      if (document.querySelector('dialog[open]')) return;
      if (!$('shellFocusPreview')?.checked) return;
      const k = ev.key.toLowerCase();
      const pad = COMBO_PADS.find((p) => p.key === k);
      if (pad) {
        ev.preventDefault();
        stampFx(pad.fx, pad.label);
      }
    });

    function formatClock(sec) {
      const n = Math.max(0, Number(sec) || 0);
      const mins = Math.floor(n / 60);
      const rem = n - mins * 60;
      return `${String(mins).padStart(2, '0')}:${rem < 10 ? '0' : ''}${rem.toFixed(2)}`;
    }

    function syncHudAndPads() {
      const atoms = S.show?.atoms || [];
      const hasClips = atoms.length > 0;
      hud.hidden = !hasClips;
      edgeBar.hidden = !hasClips;
      deck.hidden = !hasClips;
      if (!hasClips) return;

      const idx = currentTargetIndex();
      const cur = atoms[idx] || atoms[0];
      const dur = Number(cur?.duration_s) || 0;
      const total = Number(S.duration) || 0;
      const cam = cur?.camera?.preset || 'static_hold';
      const fx = primaryFxOf(cur);

      const hudBeat = $('gestureHudBeat');
      const hudClock = $('gestureHudClock');
      const hudSub = $('gestureHudSub');
      if (hudBeat) hudBeat.textContent = `${String(idx + 1).padStart(2, '0')} · ${cur?.label || cur?.id || 'Beat'} (${dur.toFixed(2)}s)`;
      if (hudClock) hudClock.textContent = `${formatClock(S.time)} / ${formatClock(total)}`;
      if (hudSub) hudSub.textContent = `CAM ${cam} · FX ${fx} · ${camDrawMode ? 'Swipe fight to draw cam' : 'Swipe fight to scrub'}`;

      // Update Play/Pause pad text without aria-pressed (modern-web-guidance motion guide)
      const playing = Boolean(S.playing);
      playPad.querySelector('.gpad-main').textContent = playing ? 'Pause' : 'Play';
      playPad.setAttribute('aria-label', playing ? 'Pause fight preview' : 'Play fight preview');
      playPad.classList.toggle('is-playing', playing);

      deck.querySelectorAll('button[data-gesture-fx]').forEach((b) => {
        const active = b.dataset.gestureFx === fx;
        b.setAttribute('aria-pressed', String(active));
        b.classList.toggle('is-active', active);
      });

      // Sync hairline beat bars (rebuild only when count/durations change)
      const sig = atoms.map((a) => `${a.id}:${a.duration_s}:${a.label || ''}`).join('|');
      if (edgeBar.dataset.sig !== sig) {
        edgeBar.dataset.sig = sig;
        edgeBar.replaceChildren();
        atoms.forEach((a, i) => {
          const seg = document.createElement('button');
          seg.type = 'button';
          seg.className = 'gesture-beat-seg';
          seg.style.flex = `${Math.max(0.15, Number(a.duration_s) || 0.5)} 1 0`;
          seg.setAttribute('aria-label', `Jump to beat ${String(i + 1).padStart(2, '0')}: ${a.label || a.id || 'Beat'} (${(Number(a.duration_s) || 0).toFixed(2)}s)`);
          seg.addEventListener('click', () => {
            const clipBtn = $('timelineClips')?.querySelector(`.timeline-clip[data-index="${i}"]`);
            if (clipBtn) clipBtn.click();
          });
          edgeBar.appendChild(seg);
        });
      }
      edgeBar.querySelectorAll('.gesture-beat-seg').forEach((seg, i) => {
        seg.classList.toggle('is-active', i === idx);
        if (i === idx) seg.setAttribute('aria-current', 'step');
        else seg.removeAttribute('aria-current');
      });
    }

    window.addEventListener('hm:projectchange', syncHudAndPads);
    const tc = $('timecode');
    if (tc && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncHudAndPads).observe(tc, { childList: true, subtree: true, characterData: true });
    }
    const playBtn = $('play');
    if (playBtn && typeof MutationObserver !== 'undefined') {
      new MutationObserver(syncHudAndPads).observe(playBtn, { childList: true, characterData: true, attributes: true });
    }
    syncHudAndPads();

    root.HMGesturePad = {
      classifyCamStroke,
      stampFx,
      setCamDraw,
      openRadialMenu,
      closeRadialMenu,
      sync: syncHudAndPads,
      get camDrawMode() { return camDrawMode; },
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})(typeof window !== 'undefined' ? window : globalThis);
