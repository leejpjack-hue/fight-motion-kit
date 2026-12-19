/* No server mutations: editing, composing and persistence all run on this device. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const copy = x => {
    if (x && typeof x === 'object' && !Array.isArray(x) && x.assets && typeof x.assets === 'object' && !Array.isArray(x.assets) && Object.values(x.assets).every(v => typeof v === 'string')) {
      const shallow = { ...x };
      delete shallow.assets;
      const cloned = structuredClone(shallow);
      cloned.assets = { ...x.assets };
      return cloned;
    }
    return structuredClone(x);
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uid = () => 'clip-' + crypto.randomUUID();
  const DEMO = 'daiyu-wang-five-seconds';
  const ORIGINAL = 'daiyu-wang-codex-import';
  const CONTINUATION = 'daiyu-wang-ten-seconds';
  const STREET = 'street-old-city';
  const GRAMMAR = 'fight-cam-grammar-starter';
  const CLASSROOM = 'fight-daiyu-baochai-classroom-dense';
  const FG_CAM = 'class-dense-fg-cam';
  const GRAMMAR_ALIASES = ['fight-daiyu-wang-rooftop-camera-grammar-2026-11-01', 'rooftop-camera-grammar'];
  const CLASSROOM_ALIASES = ['fight-daiyu-baochai-classroom-dense-2026-10-24', 'classroom-dense', 'hm-class-dense-bg'];
  const FG_CAM_ALIASES = ['class-dense-fg', 'hm-class-dense-fg'];
  const VOID = 'baijia-elfmage-void-array';
  const VOID_ALIASES = ['fight-baijia-elfmage-void-array-2026-11-06'];
  const GOLD = [DEMO, ORIGINAL, CONTINUATION, GRAMMAR, VOID, CLASSROOM];
  const BUILTIN = [...GOLD, STREET];
  const resolveBuiltInId = id => GRAMMAR_ALIASES.includes(id) ? GRAMMAR : VOID_ALIASES.includes(id) ? VOID : CLASSROOM_ALIASES.includes(id) ? CLASSROOM : FG_CAM_ALIASES.includes(id) ? FG_CAM : id;
  const DEFAULT_FIGHT_PACK = ['low_rise','eye_orbit','eye_push','ecu_fist_lens','upward_inside','whip_A_to_B','dutch_snap','pull_aftermath'];
  const DEFAULT_CUT_PRESETS = {version:'hm-hf-08',presets:[
    {id:'freeze_hold',label:'Freeze hold',defaults:{dur_s:0.12,hold_s:0.12,dir:1}},
    {id:'white_flash',label:'White flash',defaults:{dur_s:0.08,hold_s:0,dir:1}},
    {id:'whip_cut',label:'Whip cut',defaults:{dur_s:0.10,hold_s:0,dir:1}}
  ]};
  const DEFAULT_TIMING_PACKS = {version:'p0',id:'street_timing',label:'Street timing',packs:[
    {id:'dialogue_film_slow',label:'Dialogue / film-slow hold',kind:'hold',duration_floor_s:1.5,soft_cam:{preset:'slow_push',intensity:0.45}},
    {id:'micro_cut_flurry',label:'Micro-cut flurry',kind:'micro_cut',short_hold_s:0.12,impact_hold_s:1.2,flurry_presets:['ecu_jitter','dutch_snap','whip_A_to_B'],impact_preset:'static_hold',impact_beat_classes:['clash','impact','hit'],impact_fx:['hit_orange','hit_pink','flash_orange','hitstop_2f']}
  ]};
  let project, presets, effects, fightPacks, timingPacks, cutPresets, renderer, result, selected = 0, time = 0, playing = false, looping = false, onion = true, copiedCam = null;
  const trackMute = { fg: false, bg: false };
  let abEnabled = false, projectB = null, resultB = null, rendererB = null, sourceKindB = 'gold', sourceValueB = DEMO, importedProjectB = null, snapshotBLabel = '';
  let history = [], historyIndex = -1, compileVersion = 0, renderedVersion = -1, compileVersionB = 0, saveVersion = 0, replacing = false, recording = false, preparing = false, playToken = 0;
  let clockStart = 0, timeStart = 0, dragIndex = -1, playbackFrame = 0, plateJumpSig = null, jumpingPlate = false, pathDrag = null;
  let loadRequest = 0, loading = false, loadRequestB = 0, loadingB = false, pickerOpen = false, rangeAnchor = 0, rangeEnd = 0;
  let saveQueue=Promise.resolve(), snapshotCommit=false, projectRevision=0;
  const destinationToken=()=>({revision:projectRevision,request:loadRequest});
  function requireEditable(){if(snapshotCommit)throw Error('Pending strip storage transaction is in progress. Try again after it finishes.');}
  function writeSnapshot(snapshot){
    const write=saveQueue.catch(()=>{}).then(()=>HMAssetStore.put('active',snapshot));
    saveQueue=write;return write;
  }
  let peekGroupCache = new Map(), lastPeekShowId = '', lastActivePeekSig = '';
  let beatRegistry = { blocks: [] }, beatBlockId = '';
  let seekPreviewWarns = [], lastSeekPreviewEntry = 'init', lastSeekPreviewTime = 0;
  let catalogIndex = null, catalogKind = '', catalogFocusId = '', catalogHitsView = [];
  function updateSeekPreviewWarnBanner() {
    const banner = $('seekPreviewWarnBanner'), text = $('seekPreviewWarnText');
    if (!banner) return;
    const latest = seekPreviewWarns.at(-1);
    banner.hidden = !latest;
    banner.dataset.warnState = latest ? 'warn' : 'clean';
    banner.dataset.warnCount = String(seekPreviewWarns.length);
    if (text) text.textContent = latest ? latest.message : '';
  }
  function recordSeekPreviewCall(t, opts = {}, stageId = 'stage') {
    const dur = stageId === 'stageB' ? durationB() : duration();
    const check = HMComposeClient.evaluateSeekPreviewCall({
      t,
      viaSoT: opts.viaSoT === true,
      source: opts.source || (opts.viaSoT ? 'renderStageAt' : `direct-${stageId}.render`),
      unconstrainedRaf: opts.unconstrainedRaf === true,
      wallClock: opts.wallClock === true,
    }, dur);
    lastSeekPreviewEntry = check.source;
    lastSeekPreviewTime = check.t;
    if (check.warn) {
      const entry = { ...check, stage: stageId, at: Date.now() };
      seekPreviewWarns.push(entry);
      if (seekPreviewWarns.length > 25) seekPreviewWarns.shift();
      updateSeekPreviewWarnBanner();
      console.warn('[HM-HF-02-SEEKABLE-PREVIEW]', check.message);
    }
    return check;
  }
  function clearSeekPreviewWarnings() {
    seekPreviewWarns = [];
    updateSeekPreviewWarnBanner();
  }
  const durationOf = p => Math.round((p?.show?.atoms?.reduce((s,a) => s + a.duration_s, 0) || 0) * 10000) / 10000;
  const duration = () => durationOf(project);
  const durationB = () => projectB ? durationOf(projectB) : Math.round((resultB?.timeline?.duration_s || 0) * 10000) / 10000;
  const maxScrubDuration = () => Math.max(duration(), abEnabled ? durationB() : 0);
  const atom = () => project?.show.atoms[selected];
  const startOf = index => project.show.atoms.slice(0,index).reduce((s,a) => s + a.duration_s, 0);
  const format = t => `${String(Math.floor(t/60)).padStart(2,'0')}:${(t%60).toFixed(2).padStart(5,'0')}`;
  const secondsLabel = n => {
    const text = (Math.round(n * 10000) / 10000).toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
    const parts = text.split('.');
    return parts[0] + '.' + (parts[1] || '').padEnd(2, '0') + 's';
  };
  function paintDurationLiteracy() {
    const row = $('durationLiteracy');
    if (!row) return;
    const showS = duration();
    const clip = project?.show?.atoms?.[selected];
    const clipS = clip && Number.isFinite(+clip.duration_s) ? +clip.duration_s : null;
    // HTML, frame sequence, and Record video bake this show clock. A path that cannot match it still errors.
    const exportS = showS;
    $('showClockTotal').textContent = 'Show clock ' + secondsLabel(showS);
    $('selectedClipLength').textContent = clipS == null ? 'Selected clip none' : 'Selected clip ' + secondsLabel(clipS);
    $('exportDuration').textContent = 'Export ' + secondsLabel(exportS);
  }
  function status(text, bad = false) {
    $('status').textContent = text;
    $('status').style.color = bad ? 'var(--danger)' : '';
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('hm:status', { detail: { text: String(text || ''), bad: Boolean(bad) } }));
    }
  }
  function safe(fn) { return async (...args) => { try { await fn(...args); } catch (e) { status(e.message, true); $('exportStatus').textContent=e.message; $('exportStatus').classList.add('error'); } }; }
  function on(id, fn) { $(id)?.addEventListener('click', safe(fn)); }
  async function json(url) { const r=await fetch(url); if(!r.ok) throw new Error(`Could not open ${url} (${r.status})`); return r.json(); }
  function pathsSafe(value) {
    if (typeof value === 'string' && /^(javascript:|https?:|\/\/|data:(?!image\/(png|jpeg|webp|gif);base64,))/i.test(value)) throw new Error('Project contains a nonlocal asset URL. Use embedded PNG, JPG or WebP images.');
    if (value && typeof value === 'object') Object.values(value).forEach(pathsSafe);
  }
  function syncSegmentsToDuration(cam, dur) {
    if (!cam?.segments?.length) return;
    const sum = cam.segments.reduce((s, x) => s + (+x.dur_s || 0), 0);
    if (sum <= 0) {
      const each = +(dur / cam.segments.length).toFixed(4);
      let rem = dur;
      cam.segments.forEach((s, i) => { s.dur_s = i === cam.segments.length - 1 ? +rem.toFixed(4) : each; rem -= s.dur_s; });
      return;
    }
    let acc = 0;
    cam.segments.forEach((s, i) => {
      if (i === cam.segments.length - 1) s.dur_s = +(dur - acc).toFixed(4);
      else { s.dur_s = +(s.dur_s / sum * dur).toFixed(4); acc += s.dur_s; }
    });
  }
  function validate(p) {
    if (!p?.show || !Array.isArray(p.show.atoms) || !p.layouts || !Array.isArray(p.media)) throw new Error('Choose an HTML Motion project JSON file.');
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(p.show.show_id || '')) throw new Error('Project ID must use lowercase letters, numbers, hyphens or underscores.');
    if (p.show.atoms.length > 300) throw new Error('A project can contain up to 300 clips.');
    const ids = new Set();
    for (const a of p.show.atoms) {
      if (ids.has(a.id)) throw new Error('Duplicate clip ID: ' + a.id); ids.add(a.id);
      if (!Number.isFinite(a.duration_s) || a.duration_s < .1 || !Number.isInteger(a.plates_needed) || a.plates_needed < 1) throw new Error('Each clip needs a duration of at least 0.1 seconds and at least one plate.');
      if (a.pose_mode !== 'hero' || !a.hero) throw new Error('This editor needs a plate layout for each clip. Library pose synthesis remains a kit-only tool.');
      if (!Array.isArray(a.hero.plates)) a.hero.plates = [];
      if (a.camera?.segments?.length && a.camera.segments.some(s => !Number.isFinite(+s?.dur_s) || +s.dur_s <= 0)) syncSegmentsToDuration(a.camera, a.duration_s);
      if(a.background)pathsSafe(a.background);
    }
    if (p.show.atoms.reduce((s,a)=>s+a.duration_s,0) > 120) throw new Error('Keep the sequence within 120 seconds.');
    if(p.assets)for(const value of Object.values(p.assets))if(typeof value!=='string'||!/^data:image\/(png|jpeg|webp|gif);base64,/.test(value))throw new Error('Embedded assets must be image data, not external URLs.');
    Object.values(p.layouts).forEach(pathsSafe); (p.media||[]).forEach(m=>pathsSafe(m.src)); backgroundImageRefs(p.show.bg).forEach(pathsSafe); (p.show.overlays||[]).forEach(o=>{if(o.src)pathsSafe(o.src);}); if(p.show.fg)pathsSafe(p.show.fg);
    if(window.HMImportSecurity&&typeof HMImportSecurity.sanitizeProjectBounds==='function')HMImportSecurity.sanitizeProjectBounds(p);
    HMStripAdapter.validateProject(p);
  }
  async function builtIn(id) {
    id = resolveBuiltInId(id);
    const show = await json('/shows/' + id + '.json'); const layouts = {};
    for (const key of new Set(show.atoms.map(a=>a.hero?.layout_source).filter(Boolean))) {
      const layout = await json('/'+key);
      if (id === ORIGINAL) for (const l of Object.values(layout)) {if(l.full)l.full=l.full.replace(/(plates\/[^/]+)\.png$/, '$1.jpg');for (const p of l.parts||[]) p.src=p.src.replace(/(cutout\/[^/]+)\.png$/, '$1.webp');}
      layouts[key] = layout;
    }
    const media = [];
    for (const [key,l] of Object.entries(layouts)) for (const [pid,entry] of Object.entries(l)) {
      const dir=key.slice(0,key.lastIndexOf('/')+1);
      const src=entry.full ? dir+entry.full : id===ORIGINAL && !pid.includes('_') ? `assets/${ORIGINAL}/plates/${pid}.jpg` : dir+entry.parts?.[0]?.src;
      if (src) media.push({id:uid(),name:pid,src,layoutSource:key,plateId:pid});
    }
    return {version:1, show, layouts, media};
  }
  async function load(p) {
    requireEditable();projectRevision++;
    const request=++loadRequest;loading=true;
    try {
    p=copy(p);validate(p);await HMStripAdapter.decodeProject(p);if(request!==loadRequest)return false;
    pause(); project=p; pickerOpen=false; selected=project.show.atoms.length?0:-1;rangeAnchor=Math.max(0,selected);rangeEnd=rangeAnchor;time=0;
    history=[copy(project)];historyIndex=0;result=null;
    update(); await compile();if(request!==loadRequest)return false;await persist();if(request!==loadRequest)return false;
    status(project.show.atoms.length?`Ready · ${duration().toFixed(2)}s · All processing stays in your browser`:'Blank project · Add a library image or import images to begin');
    const url=new URL(location.href);url.searchParams.set('show',project.show.show_id);historyReplace(url);
    if(location.hash==='#timelineJsonPanel')focusStoryboard();
    return true;
    } finally {if(request===loadRequest)loading=false;}
  }
  function isDisposableProject() {
    if (!project) return true;
    const atoms = project.show?.atoms || [];
    const media = project.media || [];
    if (!atoms.length && !media.length) return true;
    if (project.show?.show_id === DEMO && historyIndex === 0 && history.length <= 1) return true;
    return false;
  }
  function confirmReplaceOpenProject(action) {
    if(!project||typeof window.confirm!=='function')return true;
    if(window.confirm(`${action?`${action}? `:''}This will replace the currently open project and discard its session work. Use Save project first to keep your work.`))return true;
    status('Kept the open project.');return false;
  }
  async function openProject(source, opts = {}) {
    if(!opts?.skipConfirm && !confirmReplaceOpenProject('Open project'))return false;
    requireEditable();
    const request=++loadRequest;loading=true;pause();status('Opening project…');
    try {const next=await source;if(request===loadRequest)return await load(next);return false;}
    finally {if(request===loadRequest)loading=false;}
  }
  function historyReplace(url) { window.history.replaceState(null,'',url); }
  function writeShowDraft(){
    try{ if(window.HMMotionSot&&project&&project.show) HMMotionSot.writeDraft(localStorage,project,time); }catch(e){}
  }
  async function persist() {
    requireEditable();
    const v=++saveVersion; $('saveState').textContent='Saving…';
    writeShowDraft();
    try { await writeSnapshot(copy(project)); if(v===saveVersion)$('saveState').textContent='Saved on this device'; }
    catch(e){$('saveState').textContent='Not saved · download a project';status('Browser storage unavailable. Use Save project to keep your work.',true);}
  }
  function sameAssets(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    const ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (const k of ka) if (!Object.hasOwn(b, k) || a[k] !== b[k]) return false;
    return true;
  }
  function commit() {
    validate(project); pause();
    const prev=history[historyIndex];
    if(prev&&sameAssets(project.assets,prev.assets)&&JSON.stringify({...project,assets:undefined})===JSON.stringify({...prev,assets:undefined})){update();return;}
    projectRevision++;history=history.slice(0,historyIndex+1);history.push(copy(project)); if(history.length>60)history.shift();historyIndex=history.length-1;
    time=Math.min(time,duration());update();void compile().catch(e=>status(e.message,true));void persist();
  }
  function edit(fn) {
    requireEditable();
    const before=copy(project);
    try {fn();validate(project);commit();if(typeof window.__hmOnEdit==='function')window.__hmOnEdit(before.show,copy(project.show),historyIndex);} catch(e){project=before;update();throw e;}
  }
  function restore(delta) {requireEditable();const i=historyIndex+delta;if(i<0||i>=history.length)return;pause();projectRevision++;historyIndex=i;project=copy(history[i]);selected=Math.min(selected,project.show.atoms.length-1);rangeAnchor=Math.max(0,selected);rangeEnd=rangeAnchor;time=Math.min(time,duration());update();void compile().catch(e=>status(e.message,true));void persist();status(delta<0?'Undid last edit':'Redid last edit');}
  async function commitCandidate(token,mutate){
    requireEditable();
    if(loading||recording||preparing||document.querySelector('.workspace').inert)throw Error('Wait for the current project operation to finish.');
    if(!token||token.revision!==projectRevision||token.request!==loadRequest)throw Error('The destination changed. Open the strip importer again.');
    pause();
    snapshotCommit=true;
    const controls=[...document.querySelectorAll('button,input,select,textarea')].filter(el=>!el.closest('#stripDialog'));
    const disabled=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);
    const workspace=document.querySelector('.workspace');workspace.inert=true;
    try {
      const draft=copy(project);
      if(mutate(draft)?.then)throw Error('Candidate preparation must be synchronous.');
      const candidate=copy(draft);validate(candidate);
      const nextHistory=history.slice(0,historyIndex+1);nextHistory.push(copy(candidate));if(nextHistory.length>60)nextHistory.shift();
      // All earlier autosaves drain first. No optimistic live/history publication and
      // no compensating disk write: a failed IDB transaction leaves its old value.
      await saveQueue.catch(()=>{});
      await writeSnapshot(copy(candidate));
      // A crash here can reopen the durable candidate. Memory + IDB are not ACID.
      project=candidate;history=nextHistory;historyIndex=history.length-1;projectRevision++;
      if(project.show.atoms.length&&(selected<0||selected>=project.show.atoms.length)){selected=0;rangeAnchor=0;rangeEnd=0;time=0;}
    } finally {
      snapshotCommit=false;workspace.inert=false;controls.forEach((el,i)=>el.disabled=disabled[i]);
    }
    $('saveState').textContent='Saved on this device';update();
    void compile().catch(e=>status(e.message,true));
  }
  function captionOverlays(show) {
    show.overlays=(show.overlays||[]).filter(o=>!o.editor_caption);let t=0;
    show.atoms.forEach(a=>{if(a.caption){const styled=a.caption_style&&HMComposeClient.resolveCaptionStyle?HMComposeClient.resolveCaptionStyle(a.caption_style):null;const style=styled?{...styled}:{fontSize:38,fill:'#ffffff',stroke:'#17201d',strokeWidth:7};show.overlays.push({id:'caption-'+a.id,editor_caption:true,kind:'text',text:a.caption,...(a.caption_style?{caption_style:a.caption_style}:{}),t_start:t,t_end:t+a.duration_s,x:640,y:644,z:20,style});}t+=a.duration_s;});
  }
  async function compile() {
    validate(project);
    const v=++compileVersion;
    if(!project.show.atoms.length){result=null;renderer=null;$('stage').getContext('2d').clearRect(0,0,1280,720);updateTransport();renderPlateJump();renderFramePeekStrip();renderShowLintPanel();return null;}
    const snapshot=copy(project);captionOverlays(snapshot.show);
    const dirt=HMComposeClient.parityDirtyChecklist(snapshot);
    if(dirt.active&&dirt.blocks.length){
      result=null;renderer=null;renderedVersion=v;renderPlateJump();renderFramePeekStrip();renderShowLintPanel();
      const message='Compose blocked · '+dirt.blocks.map(row=>row.text).join(' · ');
      status(message,true);
      throw new Error(message);
    }
    try {
      const r=await HMComposeClient.composeShow(snapshot.show,{allowSoftLint:true,cameraPresets:presets,fxPresets:effects,cutPresets,loadJson:async p=>{if(snapshot.layouts[p])return snapshot.layouts[p];return json('/'+p);}});
      if(!r.ok)throw new Error(r.errors.join('; '));
      const next=HMMotion($('stage'),snapshot.assets||{});await next.load(r);
      next.onRenderHook=(t,opts)=>recordSeekPreviewCall(t,opts,'stage');
      if(v!==compileVersion)return null;
      result=r;renderer=next;renderedVersion=v;renderTimeline();renderFramePeekStrip();renderShowLintPanel();draw();renderPlateJump();window.dispatchEvent(new Event('hm:projectchange'));
      const warns=HMComposeClient.parityDirtyChecklist(snapshot);
      const missingCount=Array.isArray(next.missingAssets)?next.missingAssets.length:0;
      if(missingCount)status(`Loaded with ${missingCount} missing/broken asset${missingCount===1?'':'s'} — no stand-in art generated. Relink or export what is present.`,true);
      else if(warns.active&&warns.warns.length)status('Checklist · '+warns.warns.map(row=>row.text).join(' · '),true);
      else status(`Ready · ${r.duration_s.toFixed(2)}s · ${r.stats.plates} plates · All processing stays in your browser`);
      return r;
    }catch(e){if(v===compileVersion){result=null;renderer=null;renderPlateJump();renderFramePeekStrip();renderShowLintPanel();status('Preview unavailable: '+e.message,true);}throw e;}
  }
  function activeAtFor(p, t) {
    if (!p?.show?.atoms?.length) return 0;
    let s = 0;
    const idx = p.show.atoms.findIndex(a => { s += a.duration_s; return t < s - 1e-7; });
    return idx >= 0 ? idx : Math.max(0, p.show.atoms.length - 1);
  }
  function activeAt(t) { return activeAtFor(project, t); }
  async function normalizeReferenceInput(parsed) {
    if (!parsed || typeof parsed !== 'object') throw new Error('Choose an HTML Motion project JSON file.');
    let p = copy(parsed);
    if (!p.show && p.show_id && Array.isArray(p.atoms)) {
      const layouts = {};
      for (const key of new Set(p.atoms.map(a => a.hero?.layout_source).filter(Boolean))) {
        if (project?.layouts?.[key]) { layouts[key] = copy(project.layouts[key]); continue; }
        if (!/^assets\/[a-zA-Z0-9_./-]+\.json$/.test(key) || key.includes('..')) throw new Error('Open a portable .motion.json project to include local images.');
        const layout = await json('/' + key);
        if (p.show_id === ORIGINAL) {
          for (const l of Object.values(layout)) {
            if (l.full) l.full = l.full.replace(/(plates\/[^/]+)\.png$/, '$1.jpg');
            for (const part of l.parts || []) part.src = part.src.replace(/(cutout\/[^/]+)\.png$/, '$1.webp');
          }
        }
        layouts[key] = layout;
      }
      const media = [];
      for (const [key, l] of Object.entries(layouts)) {
        const dir = key.slice(0, key.lastIndexOf('/') + 1);
        for (const [id, e] of Object.entries(l)) {
          const src = e.full ? dir + e.full : e.parts?.[0]?.src ? dir + e.parts[0].src : null;
          if (src) media.push({ id: uid(), name: id, src, layoutSource: key, plateId: id });
        }
      }
      p = { version: 1, show: p, layouts, media, assets: copy(p.assets || {}) };
    }
    validate(p);
    return p;
  }
  function refreshAbSourceOptions() {
    const customGroup = $('abCustomGroup');
    if (!customGroup) return;
    customGroup.replaceChildren();
    const snapOpt = document.createElement('option');
    snapOpt.value = 'snapshot:current';
    snapOpt.textContent = snapshotBLabel || 'Snapshot · Current A draft';
    customGroup.append(snapOpt);
    if (importedProjectB?.show?.show_id) {
      const impOpt = document.createElement('option');
      impOpt.value = 'import:' + importedProjectB.show.show_id;
      impOpt.textContent = `Import · ${importedProjectB.show.title || importedProjectB.show.show_id} (${importedProjectB.show.show_id})`;
      customGroup.append(impOpt);
    }
    const locals = window.HMFeStore?.listLocalShows?.() || [];
    for (const entry of locals) {
      const sid = entry?.show?.show_id;
      if (!sid || (importedProjectB?.show?.show_id === sid && sourceValueB === 'import:' + sid)) continue;
      const opt = document.createElement('option');
      opt.value = 'local:' + sid;
      opt.textContent = `Local · ${entry.show.title || sid} (${sid})`;
      customGroup.append(opt);
    }
    const sel = $('abSource');
    if (sel && [...sel.options].some(o => o.value === sourceValueB)) sel.value = sourceValueB;
  }
  function updateAbUI() {
    if (!$('abContainer')) return;
    $('abToggle')?.setAttribute('aria-pressed', String(abEnabled));
    $('abContainer').dataset.ab = String(abEnabled);
    if ($('paneB')) $('paneB').hidden = !abEnabled;
    if ($('abCompareBar')) $('abCompareBar').hidden = !abEnabled;
    const dA = duration(), countA = project?.show?.atoms?.length || 0;
    if ($('paneALabel')) $('paneALabel').textContent = 'A · Current draft';
    if ($('paneAShowId')) $('paneAShowId').textContent = project?.show?.show_id || '—';
    if ($('paneAMeta')) $('paneAMeta').textContent = `${countA} clips · ${dA.toFixed(2)}s`;
    const dB = durationB(), countB = projectB?.show?.atoms?.length || 0;
    if ($('paneBLabel')) {
      $('paneBLabel').textContent = sourceKindB === 'import' ? 'B · Import reference' : sourceKindB === 'snapshot' ? 'B · Snapshot reference' : sourceKindB === 'sample' ? 'B · Street sample' : 'B · Gold reference';
    }
    if ($('paneBShowId')) $('paneBShowId').textContent = projectB?.show?.show_id || '—';
    if ($('paneBMeta')) $('paneBMeta').textContent = projectB ? `${countB} clips · ${dB.toFixed(2)}s` : 'No reference';
    if ($('emptyStageB')) $('emptyStageB').hidden = !!countB;
    if ($('stageLabelB')) $('stageLabelB').hidden = !countB;
    if ($('scrub')) $('scrub').max = maxScrubDuration() || 1;
  }
  async function compileB() {
    const v = ++compileVersionB;
    if (!projectB?.show?.atoms?.length) {
      resultB = null; rendererB = null;
      $('stageB')?.getContext('2d').clearRect(0, 0, 1280, 720);
      updateAbUI(); updateTransport();
      return null;
    }
    const snapshotB = copy(projectB); captionOverlays(snapshotB.show);
    try {
      const r = await HMComposeClient.composeShow(snapshotB.show, {
        allowSoftLint: true,
        cameraPresets: presets,
        fxPresets: effects,
        cutPresets,
        loadJson: async p => { if (snapshotB.layouts[p]) return snapshotB.layouts[p]; return json('/' + p); }
      });
      if (!r.ok) throw new Error(r.errors.join('; '));
      const nextB = HMMotion($('stageB'), snapshotB.assets || {});
      await nextB.load(r);
      nextB.onRenderHook = (t, opts) => recordSeekPreviewCall(t, opts, 'stageB');
      if (v !== compileVersionB) return null;
      resultB = r; rendererB = nextB;
      updateAbUI(); draw();
      return r;
    } catch (e) {
      if (v === compileVersionB) { resultB = null; rendererB = null; status('Reference B unavailable: ' + e.message, true); }
      throw e;
    }
  }
  async function loadB(nextProject, kind = 'gold', valueKey = '') {
    const request = ++loadRequestB; loadingB = true;
    try {
      const normalized = await normalizeReferenceInput(nextProject);
      if (request !== loadRequestB) return false;
      pause();
      projectB = copy(normalized);
      sourceKindB = kind;
      sourceValueB = valueKey || (kind === 'snapshot' ? 'snapshot:current' : kind === 'import' ? 'import:' + projectB.show.show_id : projectB.show.show_id);
      if (kind === 'import') {
        importedProjectB = copy(projectB);
        try { window.HMFeStore?.putLocalShow?.(copy(projectB.show)); } catch (_) {}
      }
      try { window.HMFeStore?.putRefB?.({ kind: sourceKindB, value: sourceValueB, show_id: projectB.show.show_id, title: projectB.show.title || projectB.show.show_id }); } catch (_) {}
      refreshAbSourceOptions();
      await compileB();
      if (request !== loadRequestB) return false;
      updateAbUI(); draw();
      return true;
    } finally {
      if (request === loadRequestB) loadingB = false;
    }
  }
  async function openReferenceB(source, kind = 'gold', valueKey = '') {
    const request = ++loadRequestB; loadingB = true; pause();
    try {
      const next = await source;
      if (request === loadRequestB) return await loadB(next, kind, valueKey);
      return false;
    } finally {
      if (request === loadRequestB) loadingB = false;
    }
  }
  async function snapshotAToB(opts = {}) {
    if (!project?.show?.atoms?.length) throw new Error('Add at least one clip to A before taking a snapshot.');
    if (opts.openAb !== false) abEnabled = true;
    const snap = copy(project);
    const key = opts.valueKey || 'snapshot:current';
    snapshotBLabel = opts.label || '';
    const ok = await loadB(snap, 'snapshot', key);
    if (ok && !opts.silent) status(`Snapshotted current A draft (${snap.show.show_id}) to B reference`);
    return ok;
  }
  async function selectBSource(rawValue) {
    const val = String(rawValue || '').trim();
    if (!val) return false;
    abEnabled = true;
    const cleanGold = resolveBuiltInId(val.replace(/^gold:/, ''));
    if (BUILTIN.includes(cleanGold)) {
      const kind = cleanGold === STREET ? 'sample' : 'gold';
      const ok = await openReferenceB(builtIn(cleanGold), kind, cleanGold);
      const label = kind === 'sample' ? 'Street sample' : 'Gold';
      if (ok) status(`Reference B set to ${label} · ${projectB.show.title || cleanGold} (${cleanGold}) · Draft A unchanged`);
      return ok;
    }
    if (val === 'snapshot:current') return await snapshotAToB();
    if (val.startsWith('import:') && importedProjectB) {
      const ok = await loadB(importedProjectB, 'import', val);
      if (ok) status(`Reference B set to Import · ${projectB.show.title || projectB.show.show_id} · Draft A unchanged`);
      return ok;
    }
    if (val.startsWith('local:')) {
      const sid = val.slice(6);
      const localShow = window.HMFeStore?.getLocalShow?.(sid);
      if (!localShow) throw new Error('Local show not found: ' + sid);
      const ok = await loadB(localShow, 'import', val);
      if (ok) status(`Reference B set to Local · ${projectB.show.title || sid} · Draft A unchanged`);
      return ok;
    }
    throw new Error('Unknown reference source: ' + val);
  }
  function toggleAb(force) {
    abEnabled = typeof force === 'boolean' ? force : !abEnabled;
    updateAbUI();
    draw();
  }
  const MISSING_THUMB_DATA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  function mediaFor(a) {return project.media.find(m=>m.layoutSource===a?.hero?.layout_source&&m.plateId===a.hero.plates[0]);}
  function assetSrc(path) {return project.assets?.[path] || (/^(data:|blob:|\/)/.test(path)?path:'/'+path);}
  const stripThumbCache = new Map();
  function stripThumbUrl(m) {
    const src = assetSrc(m.src);
    if (!m.strip || typeof document === 'undefined') return src;
    const g = m.strip.geometry || {};
    const key = m.src + ':' + (g.w || 0) + 'x' + (g.h || 0);
    if (stripThumbCache.has(key)) return stripThumbCache.get(key);
    if (typeof Image === 'function' && g.w > 0 && g.h > 0) {
      const im = new Image();
      im.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = g.w; c.height = g.h;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(im, 0, 0, g.w, g.h, 0, 0, g.w, g.h);
          stripThumbCache.set(key, c.toDataURL('image/png'));
          document.querySelectorAll(`img[data-strip-thumb="${m.id}"]`).forEach(el => { el.src = stripThumbCache.get(key); });
        } catch (e) {}
      };
      im.src = src;
    }
    return src;
  }
  function thumbnail(a) {
    const m = mediaFor(a);
    if (!m?.src) return MISSING_THUMB_DATA;
    const isUnresolvedLocal = !project.assets?.[m.src] && !/^(data:|blob:|\/?assets\/)/.test(m.src);
    if (isUnresolvedLocal || (renderer?.missingAssets || []).includes(m.src)) return MISSING_THUMB_DATA;
    return m.strip ? stripThumbUrl(m) : assetSrc(m.src);
  }
  function clipHasMissingAsset(atomIndex) {
    if (atomIndex < 0 || !project?.show?.atoms?.[atomIndex]) return false;
    if (window.HMUxHelpers && typeof HMUxHelpers.missingAssetsForActiveClip === 'function') {
      const failed = renderer && Array.isArray(renderer.missingAssets) ? renderer.missingAssets : [];
      const info = HMUxHelpers.missingAssetsForActiveClip(project, startOf(atomIndex) + 1e-4, { failedAssets: failed });
      if (info && Array.isArray(info.missingRefs) && info.missingRefs.length) return true;
    }
    const m = mediaFor(project.show.atoms[atomIndex]);
    return !m || !m.src;
  }
  function updateOnionGhost() {
    const prevEl = $('onionPrev'), nextEl = $('onionNext');
    if (!prevEl || !nextEl) return;
    if (!project?.show?.atoms?.length) { prevEl.hidden = true; nextEl.hidden = true; return; }
    const d = duration();
    const idx = activeAt(Math.min(time, Math.max(0, d - 1e-5)));
    const cur = project.show.atoms[idx] || project.show.atoms[0];
    const prev = idx > 0 && !clipHasMissingAsset(idx - 1) ? project.show.atoms[idx - 1] : null;
    const next = idx < project.show.atoms.length - 1 && !clipHasMissingAsset(idx + 1) ? project.show.atoms[idx + 1] : null;
    const showGhost = onion && !playing && !recording;
    prevEl.onerror = () => { prevEl.hidden = true; };
    nextEl.onerror = () => { nextEl.hidden = true; };
    if (showGhost && prev) {
      prevEl.src = thumbnail(prev);
      prevEl.hidden = false;
    } else {
      prevEl.hidden = true;
    }
    if (showGhost && next) {
      nextEl.src = thumbnail(next);
      nextEl.hidden = false;
    } else {
      nextEl.hidden = true;
    }
  }
  function syncReplaceBanner() {
    const banner = $('replacePlateBanner'), text = $('replacePlateText');
    const cur = atom();
    if (!cur && replacing) {
      replacing = false;
      const insp = document.querySelector('.inspector');
      if (insp) insp.dataset.replacing = 'false';
    }
    if (!banner) return;
    banner.hidden = !(replacing && cur);
    if (text && cur) {
      const num = String(selected + 1).padStart(2, '0');
      text.textContent = `Replacing Beat ${num} (${cur.label || cur.id || 'clip'}) · Tap any plate below`;
    }
  }
  function update() {
    productFlowGatePanel?.refresh();
    productFlowNotifyPanel?.refresh();
    const isEmpty = !project.show.atoms.length;
    if (document.body) document.body.dataset.emptyShow = String(isEmpty);
    const stageWell = document.querySelector('main.stage-well');
    if (stageWell) stageWell.dataset.empty = String(isEmpty);
    $('projectTitle').value=project.show.title||project.show.show_id;$('previewTitle').textContent=project.show.title||'Untitled exchange';
    $('mediaCount').textContent=project.media.length+' images';$('timelineCount').textContent=`${project.show.atoms.length} clips · ${duration().toFixed(2)}s`;
    $('emptyStage').hidden=!isEmpty;$('stageLabel').hidden=isEmpty;
    $('undo').disabled=historyIndex<=0;$('redo').disabled=historyIndex>=history.length-1;
    ['play','previous','next','restart','exportOpen','studioExportVideo','fitThree','fitFive','fitEight','fitTen','fightCamPack'].forEach(id=>{if($(id))$(id).disabled=isEmpty||recording;});
    ['abToggle','abSource','abImport'].forEach(id=>{if($(id))$(id).disabled=recording;});
    if($('abSnapshot'))$('abSnapshot').disabled=isEmpty||recording;
    ['splitClip','duplicate','delete','trimMinus','trimPlus','applyBeatBlock'].forEach(id=>{if($(id))$(id).disabled=!atom();});
    if($('moveClipLeft'))$('moveClipLeft').disabled=!atom()||selected<=0||recording;
    if($('moveClipRight'))$('moveClipRight').disabled=!atom()||selected>=project.show.atoms.length-1||recording;
    syncReplaceBanner();
    applyPickerChrome();renderMedia();renderTimeline();renderInspector();renderDirtyChecklist();renderShowLintPanel();renderCantoneseBoardSource();updateAbUI();updateTransport();renderPlateJump();syncFirstPath();window.dispatchEvent(new Event('hm:projectchange'));
  }
  function syncFirstPath() {
    const film = $('firstPathFilm');
    if (!film || !project?.show) return;
    const teaching = project.show.show_id === DEMO;
    const atoms = project.show.atoms || [];
    const beats = atoms.map(a => a.label).filter(Boolean);
    const eightPlate = atoms.length === 8 && Math.abs(duration() - 5) < 0.001;
    const beatLine = beats.join(' → ');
    if (!atoms.length) film.textContent = 'Empty timeline (0 clips). Open an AI Motion HTML, load the 5.00s starter fight, or import images to edit and export.';
    else if (teaching && eightPlate) film.textContent = '5.00s eight-plate teaching film. ' + beatLine;
    else if (teaching) film.textContent = 'Teaching film is open. ' + duration().toFixed(2) + 's. ' + beatLine;
    else film.textContent = 'Opened ' + (project.show.title || project.show.show_id) + '. Open demo returns to the 5.00s eight-plate teaching film.';
    const openBtn = $('firstPathOpen');
    if (openBtn) openBtn.setAttribute('aria-current', teaching ? 'step' : 'false');
    const importHtmlBtn = $('firstPathImportHtml');
    if (importHtmlBtn) importHtmlBtn.setAttribute('aria-current', !teaching ? 'step' : 'false');
    const blocked = !atoms.length || recording;
    ['firstPathWatch', 'firstPathEdit', 'firstPathVideo', 'firstPathExport', 'firstPathHtml'].forEach(id => {
      const el = $(id);
      if (el) el.disabled = blocked;
    });
  }
  function firstPathStep(step) {
    if (step === 'import-html') {
      $('openProject')?.click();
      return;
    }
    if (step === 'open') {
      if (project?.show?.show_id === DEMO) {
        time = 0;
        pause();
        status('5.00s eight-plate teaching film is open.');
        return;
      }
      return openProject(builtIn(DEMO), { skipConfirm: isDisposableProject() });
    }
    if (step === 'watch') {
      if (!playing) $('play').click();
      return;
    }
    if (step === 'edit') {
      if ($('shellFocusClip')) $('shellFocusClip').checked = true;
      const beat = atom();
      $('duration')?.focus();
      status(beat ? 'Edit one beat. ' + beat.label + '.' : 'Select a beat to edit.');
      return;
    }
    const dialog = $('exportDialog');
    if (!dialog) return;
    if (!dialog.open) $('exportOpen').click();
    if (step === 'video') {
      const button = $('exportVideo');
      button?.scrollIntoView({block: 'center'});
      button?.focus();
    } else if (step === 'html') {
      const button = $('exportHtml');
      button?.scrollIntoView({block: 'center'});
      button?.focus();
    }
  }
  function renderCantoneseBoardSource() {
    const el = $('cantoneseBoardSource');
    const pathEl = $('cantoneseBoardPath');
    if (!el) return;
    const board = project?.show?.board || {};
    const path = board.source_path || project?.show?.meta?.cantonese_board_source || '';
    el.hidden = !path;
    if (pathEl) pathEl.textContent = path;
  }
  function showHasSidedCutouts(p) {
    for (const clip of p?.show?.atoms || []) {
      const layout = p.layouts?.[clip.hero?.layout_source] || {};
      for (const pid of clip.hero?.plates || []) {
        if ((layout[pid]?.parts || []).some(part => part && (part.side === 'L' || part.side === 'R'))) return true;
      }
    }
    return false;
  }
  function applyPickerChrome() {
    const parity = !!(project && HMComposeClient.isPlatePackShow(project.show));
    const open = !parity || pickerOpen;
    const lib = document.querySelector('.library');
    if (lib) {
      lib.dataset.parity = parity ? 'true' : 'false';
      lib.dataset.picker = open ? 'open' : 'hidden';
    }
    const intro = document.querySelector('.library .intro');
    if (intro) {
      if (!intro.dataset.defaultHtml) intro.dataset.defaultHtml = intro.innerHTML;
      intro.innerHTML = parity ? 'Timeline plates are the edit.<br>Open the picker only to swap.' : intro.dataset.defaultHtml;
    }
    if ($('parityPickerNote')) $('parityPickerNote').hidden = !parity;
    if ($('parityPickerText')) {
      $('parityPickerText').textContent = open
        ? 'Plate picker open. Tap a plate to swap or use + to add.'
        : 'Plate picker hidden. This plate-pack edits timeline plates.';
    }
    if ($('libraryToolbar')) $('libraryToolbar').hidden = !open;
    if ($('mediaGrid')) $('mediaGrid').hidden = !open;
    const toggle = $('togglePlatePicker');
    if (toggle) {
      toggle.textContent = open ? 'Hide picker' : 'Show picker';
      toggle.setAttribute('aria-pressed', String(open));
    }
  }
  function renderCharHonesty() {
    const box = $('charHonesty');
    if (!box) return;
    const show = project?.show;
    const parity = !!(show && HMComposeClient.isPlatePackShow(show));
    box.hidden = !parity;
    if (!parity) return;
    const honesty = HMComposeClient.charHonesty(show);
    if ($('charNameL')) $('charNameL').textContent = honesty.L.name;
    if ($('charNameR')) $('charNameR').textContent = honesty.R.name;
    if ($('charHonestyNote')) {
      $('charHonestyNote').textContent = showHasSidedCutouts(project)
        ? 'Labels match show.chars. L is screen left and R is screen right on the cutouts.'
        : 'Labels match show.chars. This plate is unsided, so the names identify who is on screen left and screen right.';
    }
  }
  function renderDirtyChecklist() {
    const box = $('dirtyChecklist');
    if (!box) return;
    const list = project ? HMComposeClient.parityDirtyChecklist(project) : { active: false, blocks: [], warns: [], clean: true };
    const rows = [...(list.blocks || []), ...(list.warns || [])];
    box.hidden = !list.active || !rows.length;
    box.dataset.state = list.blocks?.length ? 'block' : (list.warns?.length ? 'warn' : 'clean');
    if ($('dirtyChecklistCount')) $('dirtyChecklistCount').textContent = rows.length ? String(rows.length) : '';
    const ul = $('dirtyChecklistItems');
    if (ul) {
      ul.replaceChildren();
      for (const row of rows) {
        const li = document.createElement('li');
        li.dataset.kind = row.kind;
        li.dataset.level = row.level || 'warn';
        li.textContent = row.text;
        ul.append(li);
      }
    }
    if ($('dirtyChecklistHint')) {
      $('dirtyChecklistHint').textContent = list.blocks?.length
        ? 'Export stays blocked until every missing plate, broken background, and unresolved asset is fixed.'
        : (list.warns?.length ? 'Export can continue. These warnings stay on the checklist.' : '');
    }
  }
  function currentShowLint() {
    if (!project || !project.show) {
      return {
        contract: HMComposeClient.SHOW_LINT_CONTRACT.id,
        show_id: '',
        count: 0,
        clean: true,
        blocksBake: false,
        median_duration_s: 0.5,
        total_duration_s: 0,
        by_code: {},
        findings: [],
      };
    }
    return HMComposeClient.lintShow(project, { cameraPresets: presets, fxPresets: effects });
  }
  function jumpToLintAtom(atomIdOrIndex) {
    if (recording || !project?.show?.atoms?.length) return false;
    const atoms = project.show.atoms;
    let idx = -1;
    if (typeof atomIdOrIndex === 'number' && Number.isInteger(atomIdOrIndex)) {
      idx = atomIdOrIndex;
    } else if (atomIdOrIndex != null) {
      const target = String(atomIdOrIndex).trim();
      idx = atoms.findIndex((a) => a && a.id === target);
    }
    if (idx < 0 || idx >= atoms.length) return false;
    pause();
    selected = idx;
    rangeAnchor = idx;
    rangeEnd = idx;
    const t0 = startOf(idx);
    renderAt(t0);
    renderTimeline();
    renderInspector();
    const clipBtn = document.querySelector(`#timelineClips [data-index="${idx}"]`);
    clipBtn?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    const a = atoms[idx];
    status(`Jumped to ${a.label || a.id} (${a.id}) at ${t0.toFixed(2)}s`);
    return true;
  }
  function renderShowLintPanel() {
    const panel = $('showLintPanel');
    if (!panel) return;
    const lint = currentShowLint();
    const count = lint.count || 0;
    panel.dataset.count = String(count);
    panel.dataset.state = count > 0 ? 'warn' : 'clean';
    const badge = $('showLintCount');
    if (badge) {
      badge.dataset.count = String(count);
      badge.textContent = count === 1 ? '1 warning' : `${count} warnings`;
    }
    const sub = $('showLintSub');
    if (sub) {
      sub.textContent = count > 0
        ? 'Soft warnings · Does not block bake'
        : 'All checks clean · Does not block bake';
    }
    const empty = $('showLintEmpty');
    const list = $('showLintList');
    if (empty) empty.hidden = count > 0;
    if (list) {
      list.hidden = count === 0;
      list.replaceChildren();
      const atoms = project?.show?.atoms || [];
      for (const f of lint.findings) {
        const li = document.createElement('li');
        li.className = 'show-lint-item';
        li.dataset.code = f.code;
        li.dataset.category = f.category || 'structural';
        if (f.atom_id) li.dataset.atomId = f.atom_id;
        const head = document.createElement('div');
        head.className = 'show-lint-item-head';
        const codeEl = document.createElement('code');
        codeEl.className = 'lint-code';
        codeEl.dataset.category = f.category || 'structural';
        codeEl.textContent = f.code;
        head.append(codeEl);
        if (f.atom_id) {
          const atomPill = document.createElement('span');
          atomPill.className = 'lint-atom-pill';
          atomPill.textContent = f.atom_id;
          head.append(atomPill);
          if (atoms.some((a) => a && a.id === f.atom_id)) {
            const jumpBtn = document.createElement('button');
            jumpBtn.type = 'button';
            jumpBtn.className = 'lint-jump';
            jumpBtn.dataset.jumpAtom = f.atom_id;
            jumpBtn.textContent = `Jump to ${f.atom_id} ↗`;
            jumpBtn.setAttribute('aria-label', `Jump to atom ${f.atom_id}`);
            jumpBtn.onclick = () => jumpToLintAtom(f.atom_id);
            head.append(jumpBtn);
          }
        }
        const msgEl = document.createElement('div');
        msgEl.className = 'lint-message';
        msgEl.textContent = f.message;
        const fixEl = document.createElement('div');
        fixEl.className = 'lint-fix';
        fixEl.textContent = f.fix;
        li.append(head, msgEl, fixEl);
        list.append(li);
      }
    }
  }
  function fmtAbs(t) { return (Number.isFinite(t) ? t : 0).toFixed(2) + 's'; }
  function timelineDump() {
    const atoms = project?.show?.atoms || [];
    return HMTimelineJson.dump(atoms, { show_id: project?.show?.show_id || '' });
  }
  function priorTimelineSave(showId) {
    let localShow = null;
    try {
      if (window.HMFeStore && typeof HMFeStore.getLocalShow === 'function') localShow = HMFeStore.getLocalShow(showId);
    } catch (e) { localShow = null; }
    try { return HMTimelineJson.readPrior(localStorage, showId, localShow); }
    catch (e) { return null; }
  }
  function renderTimelineJsonPanel() {
    const panel = $('timelineJsonPanel');
    if (!panel || !window.HMTimelineJson) return;
    const dump = timelineDump();
    panel.dataset.count = String(dump.atom_count);
    const count = $('timelineJsonCount');
    if (count) count.textContent = dump.atom_count === 1 ? '1 atom' : `${dump.atom_count} atoms`;
    const empty = $('timelineJsonEmpty');
    const list = $('timelineJsonList');
    if (empty) empty.hidden = dump.atom_count > 0;
    if (list) {
      list.hidden = dump.atom_count === 0;
      list.replaceChildren();
      for (const row of dump.atoms) {
        const li = document.createElement('li');
        li.className = 'tl-json-row';
        li.dataset.index = String(row.index);
        li.dataset.id = row.id;
        li.dataset.selected = row.index === selected ? 'true' : 'false';
        const head = document.createElement('div');
        head.className = 'tl-json-head';
        const idx = document.createElement('span');
        idx.className = 'tl-json-index';
        idx.textContent = String(row.index + 1).padStart(2, '0');
        const id = document.createElement('span');
        id.className = 'tl-json-id';
        id.textContent = row.id;
        const time = document.createElement('span');
        time.className = 'tl-json-time';
        time.textContent = `${fmtAbs(row.abs_start)} → ${fmtAbs(row.abs_end)}`;
        head.append(idx, id, time);
        const meta = document.createElement('div');
        meta.className = 'tl-json-meta';
        meta.textContent = `cam ${row.camera_preset || '—'} · fx ${row.fx_hooks.length ? row.fx_hooks.join(', ') : 'none'} · plates ${row.plate_keys.length ? row.plate_keys.join(', ') : 'none'}`;
        li.append(head, meta);
        list.append(li);
      }
    }
    const diffEl = $('timelineJsonDiff');
    if (diffEl) {
      const diff = HMTimelineJson.diff(project?.show?.atoms || [], priorTimelineSave(project?.show?.show_id));
      diffEl.dataset.diff = diff.status === 'no prior save' ? 'none' : diff.status;
      diffEl.textContent = HMTimelineJson.diffStatusText(diff);
    }
  }
  async function copyTimelineJson() {
    const dump = timelineDump();
    const text = HMTimelineJson.serialize(dump);
    const statusEl = $('timelineJsonStatus');
    const okText = dump.atom_count ? 'Copied timeline JSON' : 'Copied timeline JSON (empty show)';
    const box = $('timelineJsonFallback');
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') throw new Error('clipboard');
      await navigator.clipboard.writeText(text);
      if (box) box.hidden = true;
      if (statusEl) { statusEl.dataset.state = 'ok'; statusEl.textContent = okText; }
      return true;
    } catch (e) {
      let copied = false;
      if (box) {
        box.hidden = false;
        box.value = text;
        box.focus();
        box.select();
        try { copied = document.execCommand('copy'); } catch (err) { copied = false; }
      }
      if (statusEl) {
        statusEl.dataset.state = copied ? 'ok' : 'error';
        statusEl.textContent = copied ? okText : 'Clipboard blocked. JSON is in the box below. The show was not changed.';
      }
      return copied;
    }
  }
  function renderPlateJump() {
    const box=$('plateJumpChips'), list=$('plateJumpList');
    if(!box||!list) return;
    const catalog=HMComposeClient.plateCatalog(result);
    const sig=catalog.map(p=>p.slot_id+'@'+p.t0+':'+p.source_plate+':'+p.atom_index).join('|');
    if(sig!==plateJumpSig){
      plateJumpSig=sig;
      const chips=HMComposeClient.plateJumpChips(catalog);
      const names=chips.map(p=>p.source_plate);
      const dup=new Set(names.filter((name,i)=>names.indexOf(name)!==i));
      box.replaceChildren();
      for(const mark of chips){
        const b=document.createElement('button');
        b.type='button';
        b.className='plate-jump-chip';
        b.dataset.index=String(mark.index);
        b.textContent=dup.has(mark.source_plate)?HMComposeClient.plateJumpOption(mark):mark.source_plate;
        b.title=`Jump to ${mark.source_plate} at ${format(mark.t0)}`;
        b.setAttribute('aria-label', b.title);
        b.onclick=()=>jumpToPlate({index:mark.index});
        box.append(b);
      }
      list.replaceChildren();
      for(const mark of catalog){
        const o=document.createElement('option');
        o.value=HMComposeClient.plateJumpOption(mark);
        list.append(o);
      }
    }
    syncPlateJumpState();
  }
  function syncPlateJumpState() {
    const catalog=result?HMComposeClient.plateCatalog(result):[];
    const here=catalog.length?HMComposeClient.inspectAt(result,time):null;
    const idx=here?here.plate_index:-1;
    if($('platePrev')) $('platePrev').disabled=!catalog.length||idx<=0||recording;
    if($('plateNext')) $('plateNext').disabled=!catalog.length||idx<0||idx>=catalog.length-1||recording;
    if($('plateJumpSearch')) $('plateJumpSearch').disabled=!catalog.length||recording;
    let active=-1;
    document.querySelectorAll('.plate-jump-chip').forEach(b=>{const i=+b.dataset.index;if(i<=idx)active=i;});
    document.querySelectorAll('.plate-jump-chip').forEach(b=>{
      const on=+b.dataset.index===active;
      b.setAttribute('aria-pressed', String(on));
    });
  }
  function jumpToPlate(query) {
    if(recording||!result||jumpingPlate) return false;
    const catalog=HMComposeClient.plateCatalog(result);
    const here=HMComposeClient.inspectAt(result,time);
    const mark=HMComposeClient.resolvePlateJump(catalog, query, here?here.plate_index:-1);
    if(!mark){
      if(typeof query==='string'&&query.trim()) status('No plate matches "'+query.trim()+'".', true);
      return false;
    }
    jumpingPlate=true;
    try {
      pause();
      selected=Math.max(0, Math.min(mark.atom_index, Math.max(0, project.show.atoms.length-1)));
      time=mark.t0;
      renderTimeline();renderInspector();renderMedia();draw();
      const label=HMComposeClient.plateJumpOption(mark);
      if($('plateJumpSearch')&&$('plateJumpSearch').value!==label) $('plateJumpSearch').value=label;
      status(`Jumped to ${mark.source_plate} · ${format(mark.t0)}`);
      document.querySelector('.timeline-clip.active')?.scrollIntoView({block:'nearest', inline:'nearest'});
      return true;
    } finally { jumpingPlate=false; }
  }
  function renderMedia() {
    const query=$('mediaSearch').value.toLowerCase();$('mediaGrid').replaceChildren();
    const missingSet=new Set();
    if(typeof window!=='undefined'&&window.HMUxHelpers&&typeof HMUxHelpers.auditProjectMissingAssets==='function'){
      const failed=typeof renderer!=='undefined'&&renderer&&Array.isArray(renderer.missingAssets)?renderer.missingAssets:[];
      const audit=HMUxHelpers.auditProjectMissingAssets(project,{failedAssets:failed});
      (audit.missingRefs||[]).forEach(ref=>missingSet.add(ref));
    }
    project.media.filter(m=>m.name.toLowerCase().includes(query)).forEach(m=>{
      const card=document.createElement('div');card.className='media-card'+(mediaFor(atom())?.id===m.id?' selected':'');
      if(m.pendingMotion){
        const name=document.createElement('strong'),note=document.createElement('p');name.textContent=m.name;
        note.textContent='PENDING · NOT PLAYABLE until SG03. Original PNG + JSON saved; no plate, background or animation export.';
        card.dataset.pendingMotion='true';card.append(name,note);$('mediaGrid').append(card);return;
      }
      if(m.strip)card.dataset.playableStrip='true';
      const isMissing=Boolean(m.src&&missingSet.has(m.src));
      const badge=m.strip?`<span class="media-strip-badge">STRIP · ${m.strip.geometry?.frames||1}f · ${esc(m.strip.policy?.kind||'repeat')}</span>`:'';
      const missingTile=isMissing?`<span class="media-missing-placeholder" aria-label="Missing image ${esc(m.name)}"><strong>Missing</strong><small>Tap to relink</small></span>`:'';
      card.innerHTML=`<button type="button" class="media-image" title="${isMissing?'Relink missing image '+esc(m.name):'Use '+esc(m.name)+' in selected clip'}" aria-label="${isMissing?'Relink missing image '+esc(m.name):'Use '+esc(m.name)+' in selected clip'}"><img alt="${esc(m.name)}"${m.strip?` data-strip-thumb="${esc(m.id)}"`:''}${isMissing?' hidden':''}>${missingTile}${badge}</button><div class="media-meta"><span>${esc(m.name)}</span><button type="button" class="media-add" title="Add ${esc(m.name)} to timeline" aria-label="Add ${esc(m.name)} to timeline">+</button></div>`;
      const img=card.querySelector('img');
      if(isMissing){
        card.dataset.missingAsset='true';
      }else{
        img.onerror=()=>{
          card.dataset.missingAsset='true';
          img.hidden=true;
          if(!card.querySelector('.media-missing-placeholder')){
            const ph=document.createElement('span');
            ph.className='media-missing-placeholder';
            ph.innerHTML='<strong>Missing</strong><small>Tap to relink</small>';
            card.querySelector('.media-image')?.append(ph);
          }
        };
        img.src=m.strip?stripThumbUrl(m):assetSrc(m.src);
      }
      card.querySelector('.media-image').onclick=safe(()=>{
        if(card.dataset.missingAsset==='true'){$('relinkAssetsInput')?.click();return;}
        if(!atom())return addMedia(m);
        const wasReplacing=replacing;
        edit(()=>{atom().hero={layout_source:m.layoutSource,plates:[m.plateId]};atom().plates_needed=1;if(m.strip)atom().strip_offset_s=0;else delete atom().strip_offset_s;});
        replacing=false;document.querySelector('.inspector').dataset.replacing='false';if(typeof syncReplaceBanner==='function')syncReplaceBanner();
        status('Replaced selected plate with '+m.name);
        if(wasReplacing&&typeof window!=='undefined'&&window.innerWidth<=768&&window.HMUiLayout?.switchView){
          window.HMUiLayout.switchView('preview');
        }
      });
      card.querySelector('.media-add').onclick=safe(()=>addMedia(m));$('mediaGrid').append(card);
    });
  }
  function addMedia(m) {
    if(m.pendingMotion)throw Error('Pending atlas is NOT PLAYABLE until SG03.');
    const dur=m.strip?Math.max(0.1,Math.min(120,+(m.strip.geometry.frames*m.strip.cadence.secondsPerCell).toFixed(4))):0.5;
    edit(()=>{project.show.atoms.push({id:uid(),label:m.name,kind:'duo',duration_s:dur,plates_needed:1,pose_mode:'hero',...(m.strip?{strip_offset_s:0}:{}),motion:{family:'fight',beat_class:'straight'},hero:{layout_source:m.layoutSource,plates:[m.plateId]},camera:{preset:'static_hold'},fx_hooks:[]});selected=project.show.atoms.length-1;time=startOf(selected);});
  }
  function beatTickMarkup(raw) {
    const hk=typeof raw==='string'?{type:raw}:(raw&&typeof raw==='object'?raw:null);
    if(!hk||!hk.type)return '';
    const tRel=hk.t_rel!=null&&Number.isFinite(+hk.t_rel)?+hk.t_rel:0.08;
    const pct=Math.round(Math.max(0,Math.min(1,tRel))*10000)/100;
    return `<span class="beat-tick" data-type="${esc(hk.type)}" data-t-rel="${tRel}" style="left:${pct}%" title="FX: ${esc(hk.type)} @ ${pct.toFixed(0)}%"></span>`;
  }
  function renderTimeline() {
    const d=duration();$('timelineClips').replaceChildren();
    project.show.atoms.forEach((a,i)=>{
      const run=selectedRun();
      const b=document.createElement('button');b.className='timeline-clip'+(selected===i?' active':'')+(run.length>1&&run.includes(i)?' in-range':'')+(a.camera?.chain?' chained':'');b.style.flex=a.duration_s+' 0 0';b.draggable=true;b.dataset.index=i;
      if(a.camera?.chain)b.title=`Camera chain ${a.camera.chain.index+1} of ${a.camera.chain.count}`;
      b.setAttribute('aria-label',`${i+1}. ${a.label||a.id}, ${a.duration_s.toFixed(2)} seconds`);b.setAttribute('aria-pressed',String(i===selected));
      const ticks=(a.fx_hooks||[]).map(beatTickMarkup).join('')+(a.micro_frames||[]).map(mf=>{
        const pct=window.HMMicroFramesUi?HMMicroFramesUi.microFrameMarkerPct(mf,a.duration_s):(mf.at==='end'?94:mf.at==='mid'?42:6);
        return `<span class="micro-frame-tick" data-micro-frame="true" data-action="${esc(mf.action)}" style="left:${pct}%" title="Micro-action: ${esc(mf.action)} (${mf.frames||2}f)"></span>`;
      }).join('');
      const clipMissing=(project&&window.HMUxHelpers&&typeof HMUxHelpers.missingAssetsForActiveClip==='function')
        ?HMUxHelpers.missingAssetsForActiveClip(project,startOf(i)+1e-4,{failedAssets:renderer?.missingAssets})
        :{missingRefs:[]};
      if(clipMissing.missingRefs&&clipMissing.missingRefs.length){
        b.dataset.missingAsset='true';
        b.title='Missing/broken plate: '+clipMissing.missingRefs.join(', ')+' (no stand-in art)';
      }
      const missingBadge=(clipMissing.missingRefs&&clipMissing.missingRefs.length)?'<span class="clip-missing-badge" aria-label="Missing asset">Missing</span>':'';
      b.innerHTML=`${ticks}${missingBadge}<img alt=""><span class="clip-label">${esc(String(i+1).padStart(2,'0')+' '+(a.label||a.id))}</span><span class="clip-duration">${a.duration_s.toFixed(2)}s</span>`;
      b.querySelector('img').src=thumbnail(a);
      b.onclick=e=>{if(e.shiftKey)selectRange(i);else select(i);};b.ondragstart=e=>{dragIndex=i;e.dataTransfer.setData('text/plain',String(i));e.dataTransfer.effectAllowed='move';};b.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='move';};
      b.ondrop=safe(e=>{e.preventDefault();if(dragIndex<0||dragIndex===i)return;edit(()=>{const [moved]=project.show.atoms.splice(dragIndex,1);project.show.atoms.splice(i,0,moved);selected=i;rangeAnchor=i;rangeEnd=i;time=startOf(i);HMComposeClient.reflowAllCamChains(project.show.atoms);});dragIndex=-1;});
      b.ondragend=()=>{dragIndex=-1;};
      if(i===selected){
        const handle=document.createElement('span');
        handle.className='clip-trim-handle';
        handle.title='Drag right edge to trim duration (Shift for 0.05s precision)';
        handle.setAttribute('aria-hidden','true');
        b.append(handle);
        handle.addEventListener('pointerdown',e=>{
          if(e.button!==0||recording)return;
          e.preventDefault();e.stopPropagation();
          b.draggable=false;
          const startX=e.clientX,origDur=a.duration_s,trackW=$('timelineClips')?.getBoundingClientRect().width||600,totalD=duration()||5;
          let latest=origDur;
          const tip=document.createElement('div');tip.className='clip-trim-tooltip';
          const moveTip=(cx,label)=>{tip.textContent=label;tip.style.left=Math.round(cx+10)+'px';tip.style.top=Math.round(b.getBoundingClientRect().top-26)+'px';};
          tip.textContent=origDur.toFixed(2)+'s · +0.00s';document.body.append(tip);moveTip(e.clientX,tip.textContent);
          const onMove=ev=>{
            const res=window.HMUxHelpers?HMUxHelpers.computeTrimmedDuration({startDurationS:origDur,deltaPx:ev.clientX-startX,trackWidthPx:trackW,totalDurationS:totalD,shiftKey:ev.shiftKey}):{duration_s:origDur,label:''};
            latest=res.duration_s;
            const durSpan=b.querySelector('.clip-duration');if(durSpan)durSpan.textContent=latest.toFixed(2)+'s';
            b.style.flex=latest+' 0 0';
            moveTip(ev.clientX,res.label||latest.toFixed(2)+'s');
          };
          const finish=safe(ev=>{
            window.removeEventListener('pointermove',onMove);
            window.removeEventListener('pointerup',finish);
            window.removeEventListener('pointercancel',finish);
            tip.remove();b.draggable=true;
            if(ev?.type!=='pointercancel'&&Math.abs(latest-origDur)>=1e-4)setDuration(latest);
            else renderTimeline();
          });
          window.addEventListener('pointermove',onMove);
          window.addEventListener('pointerup',finish);
          window.addEventListener('pointercancel',finish);
        });
        handle.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();});
      }
      $('timelineClips').append(b);
    });
    $('ruler').replaceChildren();for(let i=0;i<=5;i++){const s=document.createElement('span');s.textContent=(d*i/5).toFixed(d<10?1:0)+'s';s.style.left=i*20+'%';$('ruler').append(s);}
    $('scrub').max=maxScrubDuration()||1;
    renderTimelineJsonPanel();
    window.HMMultiTrackTimeline?.render?.();
  }
  function syncFxProfileChips() {
    const profile=HMComposeClient.resolveFxProfile(project?.show);
    document.querySelectorAll('#fxProfileToggle button[data-fx-profile]').forEach(b=>{
      const on=b.dataset.fxProfile===profile;
      b.setAttribute('aria-pressed',String(on));
      b.classList.toggle('active',on);
    });
    const note=$('fxProfileNote');
    if(note){
      note.dataset.fxProfile=profile;
      note.textContent=HMComposeClient.fxProfileHonesty(profile);
    }
    const active=atom()?.fx_hooks?.[0]?.type||'none';
    document.querySelectorAll('#effectOptions [data-effect]').forEach(b=>{
      const photo=HMComposeClient.isPhotoFxChip(b.dataset.effect);
      b.dataset.fxFamily=b.dataset.effect==='none'?'clean':photo?'photo':'ink';
      if(b.dataset.fxTitle==null)b.dataset.fxTitle=b.title||'';
      const demoted=profile==='comic'&&photo&&b.dataset.effect===active;
      b.hidden=profile==='comic'&&photo&&!demoted;
      b.classList.toggle('fx-chip-demoted',demoted);
      b.title=demoted?'Demoted in Comic/ink. The chip stays on this show. Switch to Full chips to opt in.':b.dataset.fxTitle;
    });
  }
  function renderInspector() {
    renderCharHonesty();
    const a=atom();$('inspectorEmpty').hidden=!!a;$('inspectorContent').hidden=!a;$('clipIndex').textContent=a?`${String(selected+1).padStart(2,'0')} / ${String(project.show.atoms.length).padStart(2,'0')}`:'—';if(!a){syncFxProfileChips();syncCutInspector();return;}
    $('clipThumbnail').src=thumbnail(a);$('clipName').value=a.label||a.id;$('duration').value=+a.duration_s.toFixed(4);$('timingHint').textContent=`${startOf(selected).toFixed(2)}s → ${(startOf(selected)+a.duration_s).toFixed(2)}s`;
    const isStripClip=!!mediaFor(a)?.strip||a.strip_offset_s!=null;
    if($('stripOffsetRow'))$('stripOffsetRow').hidden=!isStripClip;
    if($('stripOffset'))$('stripOffset').value=+(a.strip_offset_s||0).toFixed(4);
    const cam=a.camera||{};
    $('camera').value=cam.preset||cam.segments?.[0]?.preset||'static_hold';
    const inten=cam.intensity!=null?+cam.intensity:1;
    $('camIntensity').value=inten;$('camIntensityValue').textContent=Math.round(inten*100)+'%';
    const n=cam.nudge||{};
    $('zoom').value=n.s||0;$('zoomValue').textContent=Math.round((n.s||0)*100)+'%';
    $('panX').value=n.x||0;$('panY').value=n.y||0;$('roll').value=n.r||0;
    const segs=cam.segments;
    const isDual=Array.isArray(segs)&&segs.length>=2;
    $('dualCamToggle').checked=isDual;
    $('dualCamStrip').hidden=!isDual;
    if(isDual){
      $('segAPreset').value=segs[0].preset||'static_hold';
      $('segBPreset').value=segs[1].preset||'static_hold';
      const ratio=a.duration_s>0?Math.max(0.1,Math.min(0.9,segs[0].dur_s/a.duration_s)):0.5;
      $('segSplit').value=+ratio.toFixed(2);
      $('segSplitValue').textContent=`${Math.round(ratio*100)} / ${Math.round((1-ratio)*100)}%`;
      $('dualCamDurs').textContent=`${(+segs[0].dur_s).toFixed(2)}s + ${(+segs[1].dur_s).toFixed(2)}s`;
    } else {
      $('dualCamDurs').textContent='';
    }
    $('pasteCam').disabled=!copiedCam;$('pasteCamAll').disabled=!copiedCam;
    const run=selectedRun();
    const multi=run.length>=2;
    if($('chainCams')){
      $('chainCams').textContent=multi?`Chain ${run.length} clips`:'Chain with next';
      $('chainCams').disabled=!multi&&selected>=project.show.atoms.length-1;
    }
    const chain=cam.chain;
    if($('camChainLabel'))$('camChainLabel').textContent=chain?`${chain.index+1} / ${chain.count}`:'';
    if($('unchainCams'))$('unchainCams').disabled=!chain;
    if($('camEaseChain'))$('camEaseChain').disabled=!chain;
    const ease=cam.ease||cam.segments?.find(s=>s.ease)?.ease||'';
    if($('camEase')&&document.activeElement!==$('camEase'))$('camEase').value=HMComposeClient.CAM_EASES.includes(ease)?ease:'';
    if($('camChainHint'))$('camChainHint').textContent=chain?'Chained move. The next clip starts at this clip\'s end. Snap zoom punches late along the chain instead of drifting on every cut.':'Shift-click a run of clips, then chain them. The next clip starts where this one ends. Snap zoom punches in late instead of a slow linear drift.';
    $('caption').value=a.caption||'';
    if($('captionStyleNote')){
      $('captionStyleNote').hidden=!a.caption_style;
      $('captionStyleNote').textContent=a.caption_style?('Style · '+a.caption_style):'';
    }
    if($('fxHookReadout')){
      const ids=(a.fx_hooks||[]).map(h=>typeof h==='string'?h:(h&&h.type)||'').filter(Boolean);
      $('fxHookReadout').textContent=ids.length?('fx_hooks: '+ids.join(', ')):'fx_hooks: none';
    }
    refreshTimingPackHint();
    const effect=a.fx_hooks?.[0]?.type||'none';
    document.querySelectorAll('[data-effect]').forEach(b=>{b.classList.toggle('active',b.dataset.effect===effect);b.setAttribute('aria-pressed',String(b.dataset.effect===effect));});
    syncFxProfileChips();
    const paramHk=(a.fx_hooks||[]).find(h=>['fist_pressure','leg_arc','tornado_spiral','exposure_warm_crush'].includes(h?.type||h));
    if($('fxLocSizeBox')){
      $('fxLocSizeBox').hidden=!paramHk;
      if(paramHk){
        const prm=(typeof paramHk==='object'&&paramHk.params)||{};
        if(document.activeElement!==$('fxLocX'))$('fxLocX').value=Number.isFinite(+prm.x)?+prm.x:0;
        if(document.activeElement!==$('fxLocY'))$('fxLocY').value=Number.isFinite(+prm.y)?+prm.y:0;
        if(document.activeElement!==$('fxScale'))$('fxScale').value=Number.isFinite(+prm.scale)&&+prm.scale>0?+prm.scale:1;
      }
    }
    renderPathEditor();
    updateFxHonestyUI();
    syncCutInspector();
    renderBeatBlockList();
  }
  function paintedFxHooks(hooks) {
    const list=hooks||[];
    if(HMComposeClient.resolveFxProfile(project?.show)!=='comic')return list;
    return list.filter(h=>!HMComposeClient.isPhotoFxChip(typeof h==='string'?h:h?.type));
  }
  function updateFxHonestyUI() {
    const badge=$('fxPreviewBadge'),banner=$('fxHonestyBanner'),note=$('fxHonestyNote');
    const hasAtoms=!!project?.show?.atoms?.length;
    const d=duration();
    const activeIdx=hasAtoms?activeAt(Math.min(time,Math.max(0,d-1e-5))):-1;
    const activeClip=activeIdx>=0?project.show.atoms[activeIdx]:null;
    const stageInfo=HMComposeClient.classifyFxHooks(paintedFxHooks(activeClip?.fx_hooks),effects);
    const selClip=atom();
    const selInfo=HMComposeClient.classifyFxHooks(paintedFxHooks(selClip?.fx_hooks),effects);
    const profile=HMComposeClient.resolveFxProfile(project?.show);
    const demoted=(selClip?.fx_hooks||[]).filter(h=>profile==='comic'&&HMComposeClient.isPhotoFxChip(typeof h==='string'?h:h?.type)).map(h=>typeof h==='string'?h:h.type);
    if(badge){
      if(!hasAtoms||!stageInfo.hasAny){
        badge.hidden=true;badge.dataset.fxMode='none';badge.textContent='';
      }else if(stageInfo.hasComposeOnly&&!stageInfo.hasLive){
        badge.hidden=false;badge.dataset.fxMode='compose-only';badge.textContent=`Compose-only · ${stageInfo.composeOnly.map(h=>h.type).join(' + ')}`;
      }else{
        badge.hidden=false;badge.dataset.fxMode='live-standin';badge.textContent=`⚡ FX · ${stageInfo.live.map(h=>h.type).join(' + ')}`;
      }
    }
    const pxMiss=renderer&&renderer.lastPixelfx&&Array.isArray(renderer.lastPixelfx.missed)?renderer.lastPixelfx.missed:[];
    if(banner){
      if(hasAtoms&&pxMiss.length){
        banner.hidden=false;banner.dataset.honesty='pixelfx-miss';
        banner.textContent=`Pixelfx did not draw: ${pxMiss.join(', ')}. Those hooks stay on the clip and did not paint.`;
      }else if(hasAtoms&&stageInfo.hasComposeOnly){
        banner.hidden=false;banner.dataset.honesty='compose-only';
        banner.textContent=`⚠ Compose-only FX (${stageInfo.composeOnly.map(h=>h.type).join(', ')}) — cannot preview live on canvas; full pass renders on Compose / export.`;
      }else{
        banner.hidden=true;banner.dataset.honesty=stageInfo.hasLive?'live-standin':'clean';banner.textContent='';
      }
    }
    if(note){
      const held=demoted.length?` Photographic ${demoted.join(', ')} stay on this clip and do not paint until Full chips.`:'';
      if(!selClip||(!selInfo.hasAny&&!demoted.length)){
        note.dataset.fxState='clean';note.textContent='An accent at the start of this clip.';
      }else if(!selInfo.hasAny&&demoted.length){
        note.dataset.fxState='demoted';note.textContent=held.trim();
      }else if(selInfo.hasComposeOnly){
        note.dataset.fxState='compose-only';note.textContent=`⚠ Compose-only (${selInfo.composeOnly.map(h=>h.type).join(', ')}) — no live canvas stand-in; full pass renders on Compose / export.${held}`;
      }else{
        const warm=paintedFxHooks(selClip.fx_hooks).some(h=>(h.type||h)==='exposure_warm_crush');
        note.dataset.fxState='live-standin';note.textContent=`⚡ Live FX stand-in (${selInfo.live.map(h=>h.type).join(', ')}) — previewing on canvas before Compose.${warm?' Warm crush duration is authorable (demo 0.10s / 3 frames) and does not gray the colored FX.':''}${held}`;
      }
    }
  }
  function selectedRun() {
    const n=project?.show?.atoms?.length||0;
    if(!n)return [];
    const a=Math.max(0,Math.min(rangeAnchor,rangeEnd));
    const b=Math.min(n-1,Math.max(rangeAnchor,rangeEnd));
    const out=[];
    for(let i=a;i<=b;i++)out.push(i);
    return out;
  }
  function select(i) {if(recording)return;pause();selected=Math.max(0,Math.min(i,project.show.atoms.length-1));rangeAnchor=selected;rangeEnd=selected;time=startOf(selected);renderTimeline();renderInspector();renderMedia();draw();if($('moveClipLeft'))$('moveClipLeft').disabled=!atom()||selected<=0||recording;if($('moveClipRight'))$('moveClipRight').disabled=!atom()||selected>=project.show.atoms.length-1||recording;syncReplaceBanner();const activeClipEl=document.querySelector('.timeline-clip.active');if(activeClipEl&&activeClipEl.offsetParent){activeClipEl.scrollIntoView({block:'nearest',inline:'center'});}window.dispatchEvent(new Event('hm:projectchange'));}
  function selectRange(i) {if(recording)return;pause();rangeEnd=Math.max(0,Math.min(i,project.show.atoms.length-1));selected=rangeEnd;time=startOf(selected);renderTimeline();renderInspector();renderMedia();draw();window.dispatchEvent(new Event('hm:projectchange'));}
  function updateTransport() {
    const d=duration(),maxD=maxScrubDuration();
    $('scrub').max=maxD||1;$('scrub').value=time;
    $('playhead').style.left=(d?Math.min(1,Math.max(0,time/d))*100:0)+'%';
    $('timecode').innerHTML=`${format(time)} <span>/ ${format(d)}</span>`;
    paintDurationLiteracy();
    $('play').textContent=preparing?'…':playing?'Ⅱ':'▶';
    $('play').setAttribute('aria-label',preparing?'Cancel playback preparation':playing?'Pause':'Play');
    const i=activeAt(Math.min(time,Math.max(0,d-.00001)));
    const a=project?.show?.atoms?.[i];
    const here=result?HMComposeClient.inspectAt(result,time):null;
    $('stageLabel').textContent=a?`${here?.source_plate||a.hero.plates[0]} · ${a.label||a.id}`:'';
    if(projectB?.show?.atoms?.length&&$('stageLabelB')){
      const dB=durationB(),iB=activeAtFor(projectB,Math.min(time,Math.max(0,dB-.00001))),aB=projectB.show.atoms[iB];
      const hereB=resultB?HMComposeClient.inspectAt(resultB,time):null;
      $('stageLabelB').textContent=aB?`${hereB?.source_plate||aB.hero.plates[0]} · ${aB.label||aB.id}`:'';
    }else if($('stageLabelB')){$('stageLabelB').textContent='';}
    if($('abLinkedTime'))$('abLinkedTime').textContent=`Linked t = ${format(time)}`;
    const cmp=HMComposeClient.compareAt(result,resultB,time);
    if(cmp.a&&cmp.b){
      if($('abDiffPlate')){$('abDiffPlate').dataset.diff=cmp.diff.plate?'changed':'same';$('abDiffPlate').textContent=cmp.diff.plate?`Plate: ${cmp.a.source_plate} vs ${cmp.b.source_plate}`:`Plate: ${cmp.a.source_plate} = ${cmp.b.source_plate}`;}
      if($('abDiffCam')){$('abDiffCam').dataset.diff=cmp.diff.cam?'changed':'same';$('abDiffCam').textContent=cmp.diff.cam?`Cam: ${cmp.a.cam_preset} vs ${cmp.b.cam_preset}`:`Cam: ${cmp.a.cam_preset} = ${cmp.b.cam_preset}`;}
      if($('abDiffTiming')){$('abDiffTiming').dataset.diff=cmp.diff.timing?'changed':'same';$('abDiffTiming').textContent=cmp.diff.timing?`Timing: ${cmp.a.atom_duration_s.toFixed(2)}s vs ${cmp.b.atom_duration_s.toFixed(2)}s (${cmp.a.duration_s.toFixed(2)}s vs ${cmp.b.duration_s.toFixed(2)}s)`:`Timing: ${cmp.a.atom_duration_s.toFixed(2)}s = ${cmp.b.atom_duration_s.toFixed(2)}s (${cmp.a.duration_s.toFixed(2)}s)`;}
    }
    updateOnionGhost();
    updateFxHonestyUI();
    syncPlateJumpState();
    syncFramePeekState();
    syncStageMissingOverlay();
    if($('playheadPill')){
      $('playheadPill').textContent=a?`${format(time)} · ${a.label||a.id}`:format(time);
    }
  }
  function syncStageMissingOverlay() {
    const box=$('stageMissingOverlay'),detail=$('stageMissingDetail');
    if(!box)return;
    const failed=renderer&&Array.isArray(renderer.missingAssets)?renderer.missingAssets:[];
    const info=(project&&window.HMUxHelpers&&typeof HMUxHelpers.missingAssetsForActiveClip==='function')
      ?HMUxHelpers.missingAssetsForActiveClip(project,time,{failedAssets:failed})
      :{atomIndex:-1,clipLabel:'',missingRefs:[]};
    const runtimeGap=renderer&&renderer.lastMissingAsset&&renderer.lastMissingAsset.missing?renderer.lastMissingAsset:null;
    const refs=info.missingRefs&&info.missingRefs.length?info.missingRefs:(runtimeGap&&Array.isArray(runtimeGap.refs)?runtimeGap.refs:[]);
    if(!refs.length){box.hidden=true;delete box.dataset.missingState;return;}
    box.hidden=false;
    box.dataset.missingState='missing';
    const clipLabel=info.clipLabel||atom()?.label||atom()?.id||'this clip';
    if($('stageMissingTitle'))$('stageMissingTitle').textContent=`Missing or broken plate on ${clipLabel}`;
    if(detail)detail.textContent=refs.join(', ')+' — no stand-in art generated. Drop image file(s) here or click Relink.';
  }
  function setTrackMute(track, muted) {
    if (track !== 'fg' && track !== 'bg') return;
    trackMute[track] = !!muted;
    drawStageA('trackMute');
    window.dispatchEvent(new CustomEvent('hm:trackmute', { detail: { track, muted: trackMute[track] } }));
    const label = track === 'fg' ? 'Foreground' : 'Background';
    status(trackMute[track] ? `${label} hidden in preview (exports unaffected).` : `${label} visible in preview.`);
  }
  // HM-HF-02-SEEKABLE-PREVIEW: Single Source of Truth (SoT) for time -> pixels across scrub, A/B panes, Frame Peek, and bake sampling.
  function renderStageAt(t, opts = {}) {
    if(!project?.show?.atoms?.length||!renderer){
      $('stage')?.getContext('2d').clearRect(0,0,1280,720);
      return;
    }
    const standIn=opts.standIn!==undefined?!!opts.standIn:(!playing&&!recording);
    const useOnion=opts.onion!==undefined?!!opts.onion:(onion&&standIn);
    const exportBake=recording||String(opts.source||'').startsWith('bake-');
    const d=duration(),clamped=Math.min(t,Math.max(0,d-1e-5)),i=activeAt(clamped),a=project.show.atoms[i],t0=startOf(i),t1=t0+(a?.duration_s||.5);
    renderer.render(t,{onion:useOnion,fxStandIn:standIn,liveHooks:a?.fx_hooks||[],atomWindow:[t0,t1],viaSoT:opts.viaSoT!==false,source:opts.source||'renderStageAt',muteBg:!exportBake&&trackMute.bg,muteFg:!exportBake&&trackMute.fg});
  }
  function renderStageBAt(t, opts = {}) {
    if(!abEnabled||!projectB?.show?.atoms?.length||!rendererB){
      if(!projectB?.show?.atoms?.length)$('stageB')?.getContext('2d').clearRect(0,0,1280,720);
      return;
    }
    const standIn=opts.standIn!==undefined?!!opts.standIn:(!playing&&!recording);
    const dB=durationB(),iB=activeAtFor(projectB,Math.min(t,Math.max(0,dB-1e-5))),aB=projectB.show.atoms[iB];
    const t0B=projectB.show.atoms.slice(0,iB).reduce((s,x)=>s+x.duration_s,0),t1B=t0B+(aB?.duration_s||.5);
    rendererB.render(t,{onion:false,fxStandIn:standIn,liveHooks:aB?.fx_hooks||[],atomWindow:[t0B,t1B],viaSoT:opts.viaSoT!==false,source:opts.source||'renderStageBAt'});
  }
  function sampleStageFrameAt(t, opts = {}) {
    const targetRenderer=opts.renderer||renderer;
    if(!targetRenderer)return;
    if(targetRenderer===renderer){
      renderStageAt(t,{standIn:opts.standIn!==undefined?!!opts.standIn:false,onion:opts.onion!==undefined?!!opts.onion:false,viaSoT:opts.viaSoT!==false,source:opts.source||'sampleStageFrameAt'});
      return;
    }
    const d=duration(),clamped=Math.min(t,Math.max(0,d-1e-5)),i=activeAt(clamped),a=project?.show?.atoms?.[i],t0=a?startOf(i):0,t1=t0+(a?.duration_s||.5);
    targetRenderer.render(t,{onion:!!opts.onion,fxStandIn:!!opts.standIn,liveHooks:a?.fx_hooks||[],atomWindow:[t0,t1],viaSoT:opts.viaSoT!==false,source:opts.source||'sampleStageFrameAt'});
  }
  function drawStageA(source = 'drawStageA') {
    renderStageAt(time,{source});
  }
  function renderFramePeekStrip() {
    const track=$('framePeekTrack'),strip=$('framePeekStrip');
    if(!track||!strip)return;
    if(!project?.show?.atoms?.length||!result||!renderer){
      peekGroupCache.clear();
      lastPeekShowId='';
      lastActivePeekSig='';
      track.replaceChildren();
      strip.dataset.empty='true';
      if($('framePeekSummary'))$('framePeekSummary').textContent='0 atoms · 0 peeks';
      if($('framePeekActive'))$('framePeekActive').textContent='No clips';
      syncFramePeekState();
      return;
    }
    const plan=HMComposeClient.framePeekPlan(project,result);
    strip.dataset.empty='false';
    if($('framePeekSummary'))$('framePeekSummary').textContent=`${plan.atom_count} atoms · ${plan.peek_count} peeks (mid +0.0s / +0.3s)`;
    if(lastPeekShowId!==plan.show_id){
      peekGroupCache.clear();
      track.replaceChildren();
      lastPeekShowId=plan.show_id;
    }
    for(const k of [...peekGroupCache.keys()]){
      if(k>=plan.atom_count){
        peekGroupCache.get(k)?.el?.remove();
        peekGroupCache.delete(k);
      }
    }
    const bg=project.show.bg||{};
    const nonCaptionOverlays=(project.show.overlays||[]).filter(o=>!o.editor_caption);
    const hasGlobalClockDep=!!(
      bg.swap||
      bg.swap_t!=null||
      Object.hasOwn(bg,'locations')||
      (bg.motion&&bg.motion.preset&&bg.motion.preset!=='follow_camera'&&bg.motion.preset!=='static'&&bg.motion.clock!=='per_atom'&&bg.motion.clock!=='legacy')||
      (project.show.fg?.props?.length)||
      nonCaptionOverlays.length
    );
    const baseEnvSig=JSON.stringify({
      show_id:plan.show_id,
      dur:hasGlobalClockDep?plan.duration_s:0,
      bg,
      fg:project.show.fg||null,
      fx_profile:HMComposeClient.resolveFxProfile(project.show),
      overlays:nonCaptionOverlays,
      onion:!!onion
    });
    let anyPainted=false;
    for(const ag of plan.atoms){
      const i=ag.atom_index;
      const a=project.show.atoms[i];
      const prevPlate=project.show.atoms[i-1]?.hero?.plates?.[0]||'';
      const nextPlate=project.show.atoms[i+1]?.hero?.plates?.[0]||'';
      const layoutEntry=project.layouts?.[a?.hero?.layout_source]?.[a?.hero?.plates?.[0]]||null;
      const renderSig=baseEnvSig+'|'+JSON.stringify({
        i,
        a,
        t0:hasGlobalClockDep?ag.t0:0,
        t1:hasGlobalClockDep?ag.t1:ag.duration_s,
        prevPlate,
        nextPlate,
        layoutEntry
      });
      let entry=peekGroupCache.get(i);
      if(!entry||entry.el.parentElement!==track){
        const groupEl=document.createElement('div');
        groupEl.className='peek-atom-group';
        groupEl.setAttribute('role','listitem');
        groupEl.dataset.atomIndex=String(i);
        const headEl=document.createElement('div');
        headEl.className='peek-atom-head';
        const titleEl=document.createElement('span');
        titleEl.className='peek-atom-title';
        const durEl=document.createElement('span');
        durEl.className='peek-atom-dur';
        headEl.append(titleEl,durEl);
        const pairEl=document.createElement('div');
        pairEl.className='peek-pair';
        const cards=[];
        for(let s=0;s<2;s++){
          const pIdx=i*2+s;
          const kind=s===0?'mid':'plus_03';
          const itemEl=document.createElement('div');
          itemEl.className='peek-item';
          itemEl.dataset.peekIndex=String(pIdx);
          itemEl.dataset.atomIndex=String(i);
          itemEl.dataset.sampleKind=kind;
          const cardBtn=document.createElement('button');
          cardBtn.type='button';
          cardBtn.className='peek-card';
          cardBtn.dataset.peekIndex=String(pIdx);
          cardBtn.dataset.atomIndex=String(i);
          cardBtn.dataset.sampleKind=kind;
          cardBtn.setAttribute('aria-pressed','false');
          const c=document.createElement('canvas');
          c.className='peek-canvas';
          c.width=160;
          c.height=90;
          const meta=document.createElement('span');
          meta.className='peek-meta';
          const badgeEl=document.createElement('span');
          badgeEl.className='peek-badge';
          badgeEl.dataset.kind=kind;
          const timeEl=document.createElement('span');
          timeEl.className='peek-time';
          meta.append(badgeEl,timeEl);
          cardBtn.append(c,meta);
          cardBtn.onclick=safe(()=>seekToPeek(pIdx));
          const dlBtn=document.createElement('button');
          dlBtn.type='button';
          dlBtn.className='peek-dl';
          dlBtn.dataset.downloadPeek=String(pIdx);
          dlBtn.textContent='↓ PNG';
          dlBtn.onclick=safe(e=>{e.stopPropagation();return downloadPeekPng(pIdx);});
          itemEl.append(cardBtn,dlBtn);
          pairEl.append(itemEl);
          cards.push({itemEl,cardBtn,canvas:c,badgeEl,timeEl,dlBtn});
        }
        groupEl.append(headEl,pairEl);
        track.append(groupEl);
        entry={renderSig:'',el:groupEl,titleEl,durEl,cards,peeks:ag.peeks};
        peekGroupCache.set(i,entry);
      }
      entry.peeks=ag.peeks;
      entry.el.dataset.atomId=ag.atom_id;
      entry.titleEl.textContent=`${String(i+1).padStart(2,'0')} · ${ag.source_plate} · ${ag.atom_label}`;
      entry.durEl.textContent=`${ag.duration_s.toFixed(2)}s`;
      for(let s=0;s<2;s++){
        const peek=ag.peeks[s];
        const card=entry.cards[s];
        const tagText=peek.sample_kind==='mid'?'mid +0.0s':(peek.clamped?'+0.3s ⇥end':'+0.3s');
        card.cardBtn.dataset.t=String(peek.t);
        card.cardBtn.dataset.tNominal=String(peek.t_nominal);
        card.cardBtn.dataset.clamped=String(peek.clamped);
        card.cardBtn.title=`Seek to ${peek.source_plate} (${tagText}) at ${peek.t_nominal.toFixed(2)}s`;
        card.cardBtn.setAttribute('aria-label',card.cardBtn.title);
        card.badgeEl.dataset.clamped=String(peek.clamped);
        card.badgeEl.textContent=tagText;
        card.timeEl.textContent=`${peek.t_nominal.toFixed(2)}s`;
        card.dlBtn.title=`Download ${peek.filename}`;
        card.dlBtn.setAttribute('aria-label',`Download ${peek.filename}`);
      }
      if(entry.renderSig!==renderSig){
        for(let s=0;s<2;s++){
          const peek=ag.peeks[s];
          renderStageAt(peek.t,{standIn:true,onion,source:'frame-peek-strip'});
          const g=entry.cards[s].canvas.getContext('2d');
          g.clearRect(0,0,160,90);
          g.drawImage($('stage'),0,0,160,90);
          anyPainted=true;
        }
        entry.renderSig=renderSig;
      }
    }
    if(anyPainted)drawStageA();
    lastActivePeekSig='';
    syncFramePeekState();
  }
  function syncFramePeekState() {
    const hasAtoms=!!(project?.show?.atoms?.length&&result&&renderer);
    if($('downloadPeekPng'))$('downloadPeekPng').disabled=!hasAtoms||recording;
    if($('downloadPeekZip'))$('downloadPeekZip').disabled=!hasAtoms||recording;
    if(!hasAtoms)return;
    const plan=HMComposeClient.framePeekPlan(project,result);
    const active=HMComposeClient.activeFramePeekAt(plan,time);
    const activeIdx=active?active.index:-1;
    const activeAtom=active?active.atom_index:-1;
    const sig=`${activeIdx}:${activeAtom}:${recording}:${active?.t_nominal??''}:${active?.source_plate??''}:${active?.clamped??''}`;
    if(sig===lastActivePeekSig)return;
    lastActivePeekSig=sig;
    for(const [i,entry] of peekGroupCache.entries()){
      const onAtom=i===activeAtom;
      entry.el.classList.toggle('active',onAtom);
      entry.el.dataset.active=String(onAtom);
      for(let s=0;s<2;s++){
        const pIdx=i*2+s;
        const onPeek=pIdx===activeIdx;
        const card=entry.cards[s];
        card.cardBtn.classList.toggle('active',onPeek);
        card.cardBtn.dataset.active=String(onPeek);
        card.cardBtn.setAttribute('aria-pressed',String(onPeek));
        card.cardBtn.disabled=recording;
        card.dlBtn.disabled=recording;
      }
    }
    if($('framePeekActive')&&active){
      const kindLabel=active.sample_kind==='mid'?'mid +0.0s':(active.clamped?'+0.3s ⇥end':'+0.3s');
      $('framePeekActive').textContent=`${String(active.atom_index+1).padStart(2,'0')} ${active.source_plate} · ${kindLabel} · ${active.t_nominal.toFixed(2)}s`;
      $('framePeekActive').dataset.peekIndex=String(active.index);
      $('framePeekActive').dataset.atomIndex=String(active.atom_index);
      $('framePeekActive').dataset.sampleKind=active.sample_kind;
    }
    const activeEntry=peekGroupCache.get(activeAtom),track=$('framePeekTrack');
    if(track&&activeEntry?.el){
      const el=activeEntry.el,left=el.offsetLeft-track.offsetLeft,right=left+el.offsetWidth;
      if(left<track.scrollLeft)track.scrollLeft=Math.max(0,left-8);
      else if(right>track.scrollLeft+track.clientWidth)track.scrollLeft=right-track.clientWidth+8;
    }
  }
  function seekToPeek(indexOrPeek) {
    if(recording||!project?.show?.atoms?.length)return null;
    const plan=HMComposeClient.framePeekPlan(project,result);
    const idx=typeof indexOrPeek==='number'?indexOrPeek:Number(indexOrPeek?.index);
    const peek=Number.isInteger(idx)?plan.peeks[idx]:null;
    if(!peek)return null;
    pause();
    selected=Math.max(0,Math.min(peek.atom_index,project.show.atoms.length-1));
    rangeAnchor=selected;
    rangeEnd=selected;
    renderTimeline();renderInspector();renderMedia();
    renderAt(peek.t,{source:'frame-peek-seek'});
    const tagText=peek.sample_kind==='mid'?'mid +0.0s':(peek.clamped?'+0.3s (atom end)':'+0.3s');
    status(`Peek · ${peek.source_plate} ${tagText} · ${format(peek.t_nominal)}`);
    return peek;
  }
  async function peekCanvasBlob(peek) {
    const stage=$('stage');
    renderStageAt(peek.t,{standIn:true,onion,source:'frame-peek-export'});
    const blob=await new Promise(resolve=>stage.toBlob(resolve,'image/png'));
    drawStageA('frame-peek-restore');
    if(!blob)throw new Error('Could not encode frame peek PNG.');
    return blob;
  }
  async function downloadPeekPng(indexOrPeek) {
    if(recording)return null;
    if(!project?.show?.atoms?.length)throw new Error('Add a clip before downloading a frame peek.');
    pause();
    if(!renderer||renderedVersion!==compileVersion)await compile();
    const plan=HMComposeClient.framePeekPlan(project,result);
    let peek=null;
    if(indexOrPeek==null)peek=HMComposeClient.activeFramePeekAt(plan,time)||plan.peeks[0];
    else{
      const idx=typeof indexOrPeek==='number'?indexOrPeek:Number(indexOrPeek?.index);
      peek=Number.isInteger(idx)?plan.peeks[idx]:null;
    }
    if(!peek)throw new Error('Frame peek not found.');
    const blob=await peekCanvasBlob(peek);
    download(peek.filename,blob);
    status(`Downloaded frame peek · ${peek.filename}`);
    return peek;
  }
  async function downloadAllPeeksZip() {
    if(recording)return null;
    if(!project?.show?.atoms?.length)throw new Error('Add a clip before downloading frame peeks.');
    pause();
    if(!renderer||renderedVersion!==compileVersion)await compile();
    const plan=HMComposeClient.framePeekPlan(project,result);
    const files=[];
    for(const peek of plan.peeks){
      const blob=await peekCanvasBlob(peek);
      files.push({name:'peeks/'+peek.filename,data:new Uint8Array(await blob.arrayBuffer())});
    }
    const manifest={kind:'hm-frame-peeks',version:1,...plan};
    files.unshift({name:'peeks.json',data:new TextEncoder().encode(JSON.stringify(manifest,null,2)+'\n')});
    const zip=HMXExport.zipStore(files);
    const zipName=`${plan.show_id}-frame-peeks.zip`;
    download(zipName,new Blob([zip],{type:'application/zip'}));
    status(`Downloaded ${plan.peeks.length} frame peeks · ${zipName}`);
    return zipName;
  }
  function paintFgLayerMatrix() {
    const el = $('fgLayerMatrix');
    if (!el) return;
    const row = renderer && renderer.lastLayerMatrix;
    el.dataset.state = row && layerCamsIndependent(row) ? 'independent' : 'idle';
    el.textContent = layerCamMatrixText(row);
  }
  function draw(source = 'draw') {
    const standIn=!playing&&!recording;
    renderStageAt(time,{standIn,source});
    renderStageBAt(time,{standIn,source});
    paintFgLayerMatrix();
    updateTransport();
    syncFxPathOverlay();
  }
  function renderAt(t, opts = {}) {
    if(opts.sampleOnly){
      renderStageAt(t,{...opts,source:opts.source||'renderAt-sample'});
      if(opts.includeB)renderStageBAt(t,{...opts,source:opts.source||'renderAt-sample'});
      return time;
    }
    if(!opts.keepPlaying)pause();
    time=Math.min(maxScrubDuration(),Math.max(0,Number(t)||0));
    draw(opts.source||'renderAt');
    return time;
  }
  function pause() {playing=false;preparing=false;playToken++;cancelAnimationFrame(playbackFrame);if(project){draw('pause');}}
  function tick(now) {if(!playing)return;let nextTime=timeStart+(now-clockStart)/1000;const d=duration();if(nextTime>=d){if(looping){nextTime%=d;timeStart=nextTime;clockStart=now;}else{nextTime=d;playing=false;}}renderAt(nextTime,{keepPlaying:true,source:'transport-play'});if(playing)playbackFrame=requestAnimationFrame(tick);}
  async function play() {if(!duration()||recording)return;if(playing||preparing){pause();return;}const token=++playToken;preparing=true;updateTransport();try{if(!renderer||renderedVersion!==compileVersion)await compile();if(token!==playToken||!renderer)return;if(time>=duration()-.001)time=0;timeStart=time;clockStart=performance.now();playing=true;playbackFrame=requestAnimationFrame(tick);}finally{if(token===playToken){preparing=false;updateTransport();}}}
  function setDuration(next) {if(!Number.isFinite(next)||next<.1)throw new Error('Use a clip duration of at least 0.1 seconds.');edit(()=>{const a=atom();a.duration_s=+next.toFixed(4);delete a.timing_hold;if(a.camera?.segments)syncSegmentsToDuration(a.camera,a.duration_s);if(a.camera?.chain?.id)HMComposeClient.reflowCamChain(project.show.atoms,a.camera.chain.id);time=startOf(selected);});}
  function rippleTrim(delta) {if(!atom())return;const next=Math.max(0.1,+(atom().duration_s+delta).toFixed(4));setDuration(next);status(`Ripple trimmed clip to ${next.toFixed(2)}s · Total ${duration().toFixed(2)}s`);}
  function fitToSeconds(targetS) {
    const d=duration();if(!d)return;
    const target=+targetS;
    const factor=target/d;
    if(project.show.atoms.some(a=>a.duration_s*factor<.1))throw new Error(`Too many short clips to fit in ${target} seconds. Remove clips first.`);
    edit(()=>{
      let total=0;
      project.show.atoms.forEach((a,i)=>{
        const next=i===project.show.atoms.length-1?target-total:+(a.duration_s*factor).toFixed(4);
        a.duration_s=next;
        delete a.timing_hold;
        if(a.camera?.segments)syncSegmentsToDuration(a.camera,next);
        total+=next;
      });
      HMComposeClient.reflowAllCamChains(project.show.atoms);
      time=0;
    });
    status(`Timeline fitted to exactly ${target.toFixed(2)} seconds`);
  }
  function beatBlockList() {
    if (Array.isArray(beatRegistry)) return beatRegistry;
    if (Array.isArray(beatRegistry?.blocks)) return beatRegistry.blocks;
    if (Array.isArray(beatRegistry?.beat_blocks)) return beatRegistry.beat_blocks;
    return [];
  }
  async function loadBeatBlocks() {
    let reg = null;
    try {
      const cat = await json('/catalog.json');
      const ref = cat.beat_blocks;
      if (Array.isArray(ref)) reg = { blocks: ref, path: null };
      else if (ref && Array.isArray(ref.blocks) && !ref.path) reg = ref;
      else {
        const path = typeof ref === 'string' ? ref : (ref && ref.path);
        if (path) reg = await json('/' + String(path).replace(/^\//, ''));
      }
    } catch (_) {}
    if (!reg || !(Array.isArray(reg.blocks) ? reg.blocks.length : Array.isArray(reg) && reg.length)) {
      try { reg = await json('/blocks/beat_blocks.json'); } catch (_) { reg = { blocks: [] }; }
    }
    beatRegistry = reg || { blocks: [] };
    const blocks = beatBlockList();
    if (!beatBlockId || !blocks.some(b => b.id === beatBlockId)) beatBlockId = blocks[0]?.id || '';
    renderBeatBlockList();
  }
  function renderBeatBlockList() {
    const box = $('beatBlockList');
    if (!box) return;
    const blocks = beatBlockList();
    const count = $('beatBlockCount');
    if (count) count.textContent = `${blocks.length} STREET`;
    box.replaceChildren();
    box.dataset.count = String(blocks.length);
    for (const b of blocks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'beat-block' + (b.id === beatBlockId ? ' active' : '');
      btn.dataset.blockId = b.id;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(b.id === beatBlockId));
      const role = b.motion?.role || b.motion?.beat_class || '';
      const fx = (b.fx_hooks || []).join(', ');
      const cam = b.camera?.preset || '';
      btn.innerHTML = `<strong>${esc(b.label || b.id)}</strong><small>${esc([b.theme, role, cam].filter(Boolean).join(' · '))}${fx ? ' · ' + esc(fx) : ''}</small><span>${esc(b.description || '')}</span>`;
      btn.onclick = () => { beatBlockId = b.id; renderBeatBlockList(); };
      box.append(btn);
    }
  }
  function applySelectedBeatBlock() {
    const block = beatBlockList().find(b => b.id === beatBlockId);
    if (!block) throw new Error('Choose a beat block.');
    const indices = selectedRun();
    if (!indices.length) throw new Error('Select a clip before applying a beat block.');
    const cameraIds = (presets?.presets || []).map(p => p.id);
    const fxIds = (effects?.hooks || []).map(h => h.id);
    edit(() => {
      const next = HMComposeClient.applyBeatBlock(project.show, indices, block, {
        cameraIds,
        fxIds,
        fxPresets: effects,
      });
      project.show.atoms = next.atoms;
      HMComposeClient.reflowAllCamChains(project.show.atoms);
    });
    const names = indices.map(i => project.show.atoms[i]?.label || project.show.atoms[i]?.id || String(i + 1));
    const fx = (atom()?.fx_hooks || []).map(h => h.type || h).join(', ') || 'none';
    status(`Applied ${block.label} · ${atom()?.camera?.preset || ''} · ${fx} · ${names.join(', ')}`);
  }
  function applyFightCamPack() {
    if(!project?.show?.atoms?.length)return;
    const packIds = fightPacks?.packs?.[0]?.presets || DEFAULT_FIGHT_PACK;
    edit(()=>{
      project.show.atoms.forEach((a,i)=>{
        const presetId = packIds[i % packIds.length];
        const prevNudge = a.camera?.nudge ? copy(a.camera.nudge) : undefined;
        const prevIntensity = a.camera?.intensity;
        a.camera = { preset: presetId };
        delete a.timing_hold;
        if (prevNudge && Object.keys(prevNudge).length) a.camera.nudge = prevNudge;
        if (prevIntensity != null && prevIntensity !== 1) a.camera.intensity = prevIntensity;
      });
    });
    status('Applied Fight-cam 8-pack across timeline');
  }
  function timingPackById(id) {
    const packs = timingPacks?.packs?.length ? timingPacks.packs : DEFAULT_TIMING_PACKS.packs;
    return packs.find(p => p.id === id) || null;
  }
  function cutPresetById(id) {
    const packs = cutPresets?.presets?.length ? cutPresets.presets : DEFAULT_CUT_PRESETS.presets;
    return packs.find(p => p.id === id) || null;
  }
  function populateCutPresets() {
    const sel = $('cutPreset');
    if (!sel) return;
    const packs = cutPresets?.presets?.length ? cutPresets.presets : DEFAULT_CUT_PRESETS.presets;
    sel.replaceChildren();
    const none = document.createElement('option');
    none.value = '';
    none.textContent = 'Hard cut';
    sel.append(none);
    for (const p of packs) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.label || p.id;
      sel.append(o);
    }
  }
  function populateCutPackModes() {
    const sel = $('cutPackMode');
    if (!sel) return;
    const packs = cutPresets?.presets?.length ? cutPresets.presets : DEFAULT_CUT_PRESETS.presets;
    sel.replaceChildren();
    const cycle = document.createElement('option');
    cycle.value = 'cycle';
    cycle.textContent = 'Cycle HF-08 pack';
    sel.append(cycle);
    for (const p of packs) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.label || p.id;
      sel.append(o);
    }
    refreshCutPackHint();
  }
  function refreshCutPackHint() {
    const sel = $('cutPackMode'), hint = $('cutPackHint');
    if (!sel || !hint) return;
    hint.textContent = sel.value === 'cycle'
      ? 'Cycles freeze hold → white flash → whip cut across the selected entering clips (i ≥ 1). Gold presets unchanged. Undo restores.'
      : `Stamps ${(cutPresetById(sel.value)?.label || sel.value)} on every selected entering clip (i ≥ 1). Gold presets unchanged. Undo restores.`;
  }
  function syncCutInspector() {
    const preset = $('cutPreset'), dur = $('cutDur'), dir = $('cutDir'), hint = $('cutHint');
    if (!preset || !dur || !dir || !hint) return;
    const a = atom();
    const incoming = !!a && selected > 0;
    const cut = incoming && a.cut && typeof a.cut === 'object' ? a.cut : null;
    const id = cut && cut.preset && cut.preset !== 'none' ? cut.preset : '';
    preset.disabled = !incoming;
    dur.disabled = !incoming || !id;
    dir.disabled = !incoming || id !== 'whip_cut';
    if (document.activeElement !== preset) preset.value = cutPresetById(id) ? id : '';
    if (document.activeElement !== dur) {
      const fallback = cutPresetById(id)?.defaults?.dur_s || 0.08;
      dur.value = cut && Number.isFinite(+cut.dur_s) ? +cut.dur_s : (id === 'freeze_hold' && cut && Number.isFinite(+cut.hold_s) ? +cut.hold_s : fallback);
    }
    if (document.activeElement !== dir) dir.value = cut && cut.dir < 0 ? '-1' : '1';
    const path = 'show.atoms[' + Math.max(0, selected) + '].cut';
    if (!incoming) hint.textContent = 'The first clip has no incoming cut. ' + path + ' is the clip the cut enters.';
    else if (!id) hint.textContent = 'Hard cut. A preset writes ' + path + ' and the preview draws it when you scrub the boundary.';
    else if (id === 'freeze_hold') hint.textContent = 'Freeze hold on ' + path + '. The outgoing plate stays up for this many seconds.';
    else if (id === 'white_flash') hint.textContent = 'White flash on ' + path + '. It peaks on the boundary.';
    else hint.textContent = 'Whip cut on ' + path + '. The streak crosses the boundary.';
  }
  function writeCutFromForm(usePresetDefault) {
    if (selected < 1 || !atom()) return;
    const id = $('cutPreset').value;
    if (!id) { edit(() => { delete atom().cut; }); return; }
    const pack = cutPresetById(id);
    const def = pack?.defaults || {};
    if (usePresetDefault && Number.isFinite(+def.dur_s)) $('cutDur').value = def.dur_s;
    const dur = Math.min(0.5, Math.max(0.02, +$('cutDur').value || +def.dur_s || 0.08));
    const dir = $('cutDir').value === '-1' ? -1 : 1;
    edit(() => {
      atom().cut = {
        preset: id,
        dur_s: +dur.toFixed(4),
        hold_s: id === 'freeze_hold' ? +dur.toFixed(4) : 0,
        dir,
      };
    });
  }
  function populateTimingPacks() {
    const sel = $('timingPack');
    if (!sel) return;
    const packs = timingPacks?.packs?.length ? timingPacks.packs : DEFAULT_TIMING_PACKS.packs;
    sel.replaceChildren();
    for (const p of packs) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.label || p.id;
      sel.append(o);
    }
    refreshTimingPackHint();
  }
  function refreshTimingPackHint() {
    const sel = $('timingPack');
    const hint = $('timingPackHint');
    const soft = $('timingSoftCam');
    if (!sel || !hint || !soft) return;
    const pack = timingPackById(sel.value);
    if (!pack) { hint.textContent = 'Timing packs are not loaded.'; return; }
    const hold = pack.kind === 'hold';
    soft.disabled = !hold;
    const a = project?.show?.atoms?.[selected];
    const applied = a?.timing_hold?.pack === pack.id ? ` On this clip: ${a.timing_hold.kind.replaceAll('_', ' ')}.` : '';
    hint.textContent = hold
      ? `Raises this clip to at least ${(+pack.duration_floor_s).toFixed(2)}s. Soft camera is optional. Other clips stay put.${applied}`
      : `Short ${(+pack.short_hold_s).toFixed(2)}s cuts, then a ${(+pack.impact_hold_s).toFixed(2)}s hold if this clip is an impact. Unselected impacts stay put.${applied}`;
  }
  function applySelectedTimingPack() {
    const pack = timingPackById($('timingPack')?.value);
    if (!pack) throw new Error('Choose a timing pack.');
    if (selected < 0 || !atom()) throw new Error('Select a clip before applying a timing pack.');
    const softCam = pack.kind === 'hold' && !!$('timingSoftCam')?.checked;
    edit(() => {
      const next = HMComposeClient.applyTimingPack(project.show, [selected], pack, { softCam });
      project.show.atoms = next.atoms;
      HMComposeClient.reflowAllCamChains(project.show.atoms);
      time = startOf(selected);
    });
    const a = atom();
    const hold = a.timing_hold || {};
    if (hold.kind === 'impact_hold') status(`Impact hold · ${a.duration_s.toFixed(2)}s on ${a.label || a.id}`);
    else if (hold.kind === 'micro_cut') status(`Micro-cut · ${a.duration_s.toFixed(2)}s ${hold.preset} on ${a.label || a.id}`);
    else status(`Film-slow hold · ${a.duration_s.toFixed(2)}s on ${a.label || a.id}${softCam ? ' · soft camera' : ''}`);
  }
  function applySelectedCutPack() {
    const mode = $('cutPackMode')?.value || 'cycle';
    const indices = selectedRun().length ? selectedRun() : [selected];
    edit(() => {
      const next = HMComposeClient.applyCutPack(project.show, indices, { preset: mode, cutPresets });
      project.show.atoms = next.atoms;
    });
    const stamped = indices.filter(i => i >= 1 && project.show.atoms[i]?.cut).map(i => project.show.atoms[i].cut.preset);
    status(`Cut pack · ${stamped.join(' → ')} on ${stamped.length} clip${stamped.length === 1 ? '' : 's'} · Undo restores`);
  }
  function splitSelectedClip() {
    const a=atom();
    if(!a)return;
    const clipStart=startOf(selected),clipEnd=clipStart+a.duration_s;
    const rel=time>clipStart+0.1-1e-6&&time<clipEnd-0.1+1e-6?+(time-clipStart).toFixed(4):+(a.duration_s/2).toFixed(4);
    const [left,right]=HMComposeClient.splitAtomAt(a,rel,uid());
    edit(()=>{
      project.show.atoms.splice(selected,1,left,right);
      selected++;
      rangeAnchor=selected;
      rangeEnd=selected;
      time=startOf(selected);
      HMComposeClient.reflowAllCamChains(project.show.atoms);
    });
    status(`Split clip into ${left.duration_s.toFixed(2)}s + ${right.duration_s.toFixed(2)}s`);
  }
  function duplicate() {if(!atom())return;edit(()=>{const a=HMComposeClient.assignCopiedBeatId(atom(),uid());a.label=(a.label||'Clip')+' copy';if(a.camera)HMComposeClient.detachCamChain(a.camera);project.show.atoms.splice(selected+1,0,a);selected++;rangeAnchor=selected;rangeEnd=selected;time=startOf(selected);HMComposeClient.reflowAllCamChains(project.show.atoms);});}
  function remove() {if(!atom())return;edit(()=>{project.show.atoms.splice(selected,1);selected=Math.min(selected,project.show.atoms.length-1);rangeAnchor=Math.max(0,selected);rangeEnd=rangeAnchor;time=selected<0?0:startOf(selected);HMComposeClient.reflowAllCamChains(project.show.atoms);});}
  function moveClip(delta) {
    if(!atom()||recording)return false;
    const target=selected+delta;
    if(target<0||target>=project.show.atoms.length)return false;
    edit(()=>{
      const [moved]=project.show.atoms.splice(selected,1);
      project.show.atoms.splice(target,0,moved);
      selected=target;rangeAnchor=target;rangeEnd=target;time=startOf(target);
      HMComposeClient.reflowAllCamChains(project.show.atoms);
    });
    const activeClipEl=document.querySelector('.timeline-clip.active');
    if(activeClipEl&&activeClipEl.offsetParent)activeClipEl.scrollIntoView({block:'nearest',inline:'center'});
    status(`Moved beat to #${target+1}`);
    return true;
  }
  async function importImages(files) {
    requireEditable();if(!files.length)return;
    const destination=destinationToken();
    let currentName='';
    try {
      const items=[],landedNames=[];
      for(const file of [...files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))) {
        currentName=file.name||'image';
        if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('Choose PNG, JPG or WebP images.');
        if(file.size>20*1024*1024)throw new Error(file.name+' is larger than 20 MB.');
        const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});
        if(window.HMImportSecurity&&typeof HMImportSecurity.inspectDataUrlDimensions==='function')HMImportSecurity.inspectDataUrlDimensions(data,currentName);
        const im=new Image();im.src=data;await im.decode();
        if(window.HMImportSecurity&&typeof HMImportSecurity.assertImageDimensions==='function'){
          HMImportSecurity.assertImageDimensions({width:im.naturalWidth||im.width,height:im.naturalHeight||im.height,pixels:(im.naturalWidth||im.width)*(im.naturalHeight||im.height)},currentName);
        }
        const id=uid();
        landedNames.push(currentName);
        items.push({id,name:file.name.replace(/\.[^.]+$/,''),src:data,layoutSource:'embedded/'+id+'/layout.json',plateId:'P01'});
      }
      if(window.HMImportSecurity&&HMImportSecurity.LIMITS&&((Object.keys(project.assets||{}).length+items.length)>HMImportSecurity.LIMITS.MAX_ASSET_COUNT)){
        throw new Error('Project exceeds maximum embedded asset count ('+HMImportSecurity.LIMITS.MAX_ASSET_COUNT+').');
      }
      if(destination.revision!==projectRevision||destination.request!==loadRequest)throw Error('The destination changed. Import images again.');
      let addedClips=0;
      edit(()=>{const wasEmpty=!project.show.atoms.length;for(const m of items){project.media.push(m);project.layouts[m.layoutSource]={[m.plateId]:{full:m.src}};}if(wasEmpty){addedClips=items.length;for(const m of items)project.show.atoms.push({id:uid(),label:m.name,kind:'duo',duration_s:.5,plates_needed:1,pose_mode:'hero',motion:{family:'fight',beat_class:'straight'},hero:{layout_source:m.layoutSource,plates:[m.plateId]},camera:{preset:'static_hold'},fx_hooks:[]});selected=0;time=0;}});
      status(`Imported ${items.length} image${items.length===1?'':'s'} · Saved with this project on your device`);
      if(typeof HMImportReceipt!=='undefined'&&HMImportReceipt.record){
        HMImportReceipt.record({action:'Import images',source:'Local image upload',status:'ok',filesLanded:landedNames,clipsLoaded:addedClips,imagesLoaded:items.length,missing:[],warnings:addedClips?['Created '+addedClips+' starter clips on blank project.']:['Added to media library without altering existing timeline clips.'],addableMediaIds:addedClips?[]:items.map(m=>m.id),replaceProject:false,undoable:true});
      }
    } catch(err) {
      if(typeof HMImportReceipt!=='undefined'&&HMImportReceipt.record){
        HMImportReceipt.record({action:'Import images',source:'Local image upload',status:'error',filesLanded:[],clipsLoaded:0,imagesLoaded:0,missing:[(currentName?currentName+': ':'')+err.message],warnings:['No images committed; open project unchanged.'],replaceProject:false,undoable:false});
      }
      throw err;
    } finally {$('imageInput').value='';}
  }
  function download(name,blob) {const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);}
  function populateCameraSelect(sel) {
    sel.replaceChildren();
    const list = Array.isArray(presets?.presets) ? presets.presets : [];
    for(const simple of [true,false]){
      const group=document.createElement('optgroup');group.label=simple?'Simple moves':'Original fight cameras';
      for(const p of list.filter(p=>!!p.label===simple)){
        const o=document.createElement('option');o.value=p.id;o.textContent=p.label||p.id.replaceAll('_',' ');group.append(o);
      }
      sel.append(group);
    }
  }
  function catalogHits() {
    if (!catalogIndex || !window.HMCatalogQuery) return [];
    const theme = $('catalogTheme') ? $('catalogTheme').value : '';
    const q = $('catalogQueryInput') ? $('catalogQueryInput').value : '';
    return HMCatalogQuery.query(catalogIndex, { q, kind: catalogKind, theme });
  }
  function renderCatalogQuery() {
    const list = $('catalogResults');
    if (!list || !window.HMCatalogQuery) return;
    const blockBtn = document.querySelector('#catalogKinds [data-catalog-kind="block"]');
    if (blockBtn) blockBtn.hidden = !(catalogIndex && catalogIndex.counts.block);
    if (catalogKind === 'block' && blockBtn && blockBtn.hidden) catalogKind = '';
    const templateBtn = document.querySelector('#catalogKinds [data-catalog-kind="template"]');
    if (templateBtn) templateBtn.hidden = !(catalogIndex && catalogIndex.counts.template);
    if (catalogKind === 'template' && templateBtn && templateBtn.hidden) catalogKind = '';
    const camQuery = catalogIndex && window.HMCatalogQuery.queryCamPresets
      ? HMCatalogQuery.queryCamPresets(catalogIndex, {
        q: $('catalogQueryInput') ? $('catalogQueryInput').value : '',
        theme: $('catalogTheme') ? $('catalogTheme').value : ''
      })
      : { ok: false, code: 'missing-catalog', message: 'Camera catalog is missing. No presets to apply.' };
    const catalogSection = $('catalogQuery');
    if (catalogSection) catalogSection.dataset.cameraCatalog = camQuery.ok ? 'ok' : camQuery.code;
    document.querySelectorAll('#catalogKinds [data-catalog-kind]').forEach(btn => {
      const on = (btn.dataset.catalogKind || '') === catalogKind;
      btn.setAttribute('aria-pressed', String(on));
    });
    const themeSel = $('catalogTheme');
    if (themeSel && catalogIndex) {
      const current = themeSel.value;
      const themes = catalogIndex.themes || [];
      themeSel.replaceChildren();
      const all = document.createElement('option');
      all.value = '';
      all.textContent = 'All themes';
      themeSel.append(all);
      for (const theme of themes) {
        const opt = document.createElement('option');
        opt.value = theme;
        opt.textContent = theme;
        themeSel.append(opt);
      }
      themeSel.value = themes.includes(current) ? current : '';
    }
    const hits = catalogHits();
    catalogHitsView = hits;
    list.replaceChildren();
    const shown = hits.slice(0, 60);
    const cameraHonest = !camQuery.ok && (catalogKind === '' || catalogKind === 'cam');
    if (cameraHonest) {
      const honest = document.createElement('li');
      honest.className = 'catalog-empty';
      honest.dataset.catalogState = camQuery.code;
      honest.textContent = camQuery.message;
      list.append(honest);
    }
    if (!shown.length && !cameraHonest) {
      const empty = document.createElement('li');
      empty.className = 'catalog-empty';
      empty.textContent = catalogKind === 'block'
        ? 'No blocks in this registry. Cam and FX still apply.'
        : catalogKind === 'cam'
          ? 'No camera presets match.'
          : catalogKind === 'template'
            ? 'No templates in the catalog.'
            : 'No matches.';
      list.append(empty);
    }
    if (catalogFocusId && !shown.some(hit => hit.kind + ':' + hit.id === catalogFocusId)) catalogFocusId = shown[0] ? shown[0].kind + ':' + shown[0].id : '';
    if (!catalogFocusId && shown[0]) catalogFocusId = shown[0].kind + ':' + shown[0].id;
    shown.forEach(hit => {
      const key = hit.kind + ':' + hit.id;
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'catalog-hit';
      btn.setAttribute('role', 'option');
      btn.dataset.catalogKey = key;
      btn.setAttribute('aria-selected', String(key === catalogFocusId));
      btn.title = hit.description || hit.label;
      const kind = document.createElement('span');
      kind.className = 'catalog-kind';
      kind.textContent = hit.kind;
      const idLine = document.createElement('span');
      idLine.className = 'catalog-hit-id';
      idLine.textContent = hit.kind === 'cam' || hit.kind === 'template'
        ? hit.label + ' · ' + hit.id
        : (hit.label && hit.label !== hit.id.replace(/_/g, ' ') ? hit.label + ' · ' + hit.id : hit.id);
      btn.dataset.catalogId = hit.id;
      btn.dataset.catalogLabel = hit.label || '';
      const meta = document.createElement('span');
      meta.className = 'catalog-hit-meta';
      meta.textContent = hit.meta || '';
      btn.append(kind, idLine, meta);
      btn.onclick = () => {
        catalogFocusId = key;
        document.querySelectorAll('#catalogResults [data-catalog-key]').forEach(el => {
          el.setAttribute('aria-selected', String(el.dataset.catalogKey === catalogFocusId));
        });
      };
      btn.ondblclick = safe(() => { catalogFocusId = key; applyCatalogSelection(); });
      li.append(btn);
      list.append(li);
    });
    const meta = $('catalogQueryMeta');
    if (meta && catalogIndex) {
      const counts = catalogIndex.counts;
      const camLabel = camQuery.ok ? counts.cam + ' cam' : (camQuery.code === 'missing-catalog' ? 'cam catalog missing' : 'cam catalog empty');
      meta.textContent = camLabel + ' · ' + counts.fx + ' fx' + (counts.block ? ' · ' + counts.block + ' block' : '') + (counts.template ? ' · ' + counts.template + ' template' : '');
    }
    if (hits.length > shown.length) {
      const more = document.createElement('li');
      more.className = 'catalog-empty';
      more.textContent = 'Showing ' + shown.length + ' of ' + hits.length + '. Type to narrow.';
      list.append(more);
    }
  }
  function applyCatalogSelection() {
    const hit = catalogHitsView.find(item => item.kind + ':' + item.id === catalogFocusId) || catalogHitsView[0];
    const note = $('catalogQueryStatus');
    if (!hit) {
      const failed = $('catalogQuery') && $('catalogQuery').dataset.cameraCatalog && $('catalogQuery').dataset.cameraCatalog !== 'ok';
      const message = failed && (catalogKind === '' || catalogKind === 'cam')
        ? ((catalogIndex && catalogIndex.cameraCatalogMessage) || 'Camera catalog is missing. No presets to apply.')
        : 'No catalog hit to apply.';
      if (note) { note.dataset.bad = 'true'; note.textContent = message; }
      status(message, true);
      return;
    }
    if (hit.kind === 'template') {
      const result = HMCatalogQuery.applyHit(null, hit);
      if (note) { note.dataset.bad = 'true'; note.textContent = result.message; }
      status(result.message, true);
      return;
    }
    const target = atom();
    if (!target) {
      const result = HMCatalogQuery.applyHit(null, hit);
      if (note) { note.dataset.bad = 'true'; note.textContent = result.message; }
      status(result.message, true);
      return;
    }
    if (hit.kind === 'block' && window.HMComposeClient && HMComposeClient.applyBeatBlock) {
      let message = '';
      edit(() => {
        const next = HMComposeClient.applyBeatBlock(project.show, [selected], hit.payload, {
          cameraIds: (presets?.presets || []).map(p => p.id),
          fxIds: (effects?.hooks || []).map(h => h.id),
          fxPresets: effects,
        });
        project.show.atoms = next.atoms;
        HMComposeClient.reflowAllCamChains(project.show.atoms);
        const fx = (atom().fx_hooks || []).map(h => h.type || h).join(', ') || 'none';
        message = 'Applied block ' + hit.id + ' · cam ' + (atom().camera?.preset || '') + ' · fx ' + fx + '.';
      });
      if (note) { note.dataset.bad = 'false'; note.textContent = message; }
      status(message, false);
      return;
    }
    let result;
    edit(() => { result = HMCatalogQuery.applyHit(atom(), hit); });
    if (note) { note.dataset.bad = result.ok ? 'false' : 'true'; note.textContent = result.message; }
    status(result.message, !result.ok);
  }
  async function boot() {
    let cameraFile = null, catalogDoc = null;
    [effects,fightPacks,timingPacks,cutPresets,cameraFile,catalogDoc]=await Promise.all([
      json('/presets/fx_presets.json'),
      json('/presets/fight_cam_packs.json').catch(()=>({packs:[{id:'fight_8pack',presets:DEFAULT_FIGHT_PACK}]})),
      json('/presets/timing_hold_packs.json').catch(()=>copy(DEFAULT_TIMING_PACKS)),
      json('/presets/cut_transitions.json').catch(()=>copy(DEFAULT_CUT_PRESETS)),
      json('/presets/camera_presets.json').catch(()=>null),
      json('/catalog.json').catch(()=>null)
    ]);
    let pixelfxWave1=[];
    try{
      const waveDoc=await json('/presets/pixelfx_wave1.json');
      pixelfxWave1=Array.isArray(waveDoc)?waveDoc:(waveDoc&&(waveDoc.hooks||waveDoc.effects))||[];
    }catch(_){pixelfxWave1=[];}
    populateTimingPacks();
    populateCutPresets();
    populateCutPackModes();
    await loadBeatBlocks();
    catalogIndex = HMCatalogQuery.buildIndex({
      cameras: cameraFile,
      catalog: catalogDoc,
      fx: effects,
      pixelfx: pixelfxWave1,
      beatBlocks: { blocks: beatBlockList() },
      captionStyles: HMCatalogQuery.CAPTION_STYLES
    });
    const camPayloads = catalogIndex.hits.filter(hit => hit.kind === 'cam').map(hit => hit.payload);
    presets = Object.assign({}, cameraFile && typeof cameraFile === 'object' && !Array.isArray(cameraFile) ? cameraFile : {}, { presets: camPayloads });
    ['camera','segAPreset','segBPreset'].forEach(id=>{if($(id))populateCameraSelect($(id));});
    renderCatalogQuery();
    let saved;try{saved=await HMAssetStore.get('active');}catch(_){}
    const sid=resolveBuiltInId(new URLSearchParams(location.search).get('show'));
    const goldDefault=GOLD.includes(sid)?sid:DEMO;
    const defaultGold=await builtIn(goldDefault);
    const missingBitmap=e=>/Image could not load|Missing plate/.test(String(e&&e.message));
    const bootShow=async task=>{try{return await task;}catch(e){if(!missingBitmap(e))throw e;status('Preview unavailable: '+e.message,true);return false;}};
    await bootShow(loadB(defaultGold,'gold',goldDefault));
    if(saved&&(!sid||sid===saved.show.show_id)){
      try{await load(saved);}
      catch(e){
        const quarantined=window.HMImportSecurity&&typeof HMImportSecurity.quarantineCorruptDraft==='function'
          ?HMImportSecurity.quarantineCorruptDraft(localStorage,saved,e.message)
          :null;
        try{if(HMAssetStore.del)await HMAssetStore.del('active');}catch(_){}
        status('Corrupted local draft quarantined · loaded 5s demo: '+e.message,true);
        await bootShow(load(copy(defaultGold)));
        if(window.HMImportReceipt&&HMImportReceipt.record){
          HMImportReceipt.record({
            action:'Recover corrupted draft',
            source:saved.show?.show_id||'browser-storage',
            status:'error',
            filesLanded:[],
            clipsLoaded:0,
            imagesLoaded:0,
            missing:[e.message],
            warnings:['Corrupt draft quarantined safely so the editor booted cleanly.'+(quarantined?' You can download it for inspection.':'')],
            quarantineDraft:Boolean(quarantined),
            replaceProject:false,
            undoable:false
          });
        }
      }
    }
    else if(sid===STREET){await bootShow(load(await builtIn(STREET)));}
    else if(sid===GRAMMAR){await bootShow(load(await builtIn(GRAMMAR)));}
    else if(sid===VOID){await bootShow(load(await builtIn(VOID)));}
    else if(sid===FG_CAM){await bootShow(load(await builtIn(FG_CAM)));}
    else if(sid&&!GOLD.includes(sid)){
      await bootShow(load(copy(defaultGold)));
      if(!(window.HMMarketSpritegenProof&&HMMarketSpritegenProof.matchesShow(sid)))status('Requested project is not stored here. Open its saved project JSON.',true);
    }
    else await bootShow(load(copy(defaultGold)));
    const requestedTime=Number(new URLSearchParams(location.search).get('t'));if(Number.isFinite(requestedTime)){time=Math.min(maxScrubDuration(),Math.max(0,requestedTime));draw();}
  }
  on('loadDemo',()=>openProject(builtIn(DEMO)));on('loadOriginal',()=>openProject(builtIn(ORIGINAL)));on('loadExtended',()=>openProject(builtIn(CONTINUATION)));on('loadStreet',()=>openProject(builtIn(STREET)));
  on('loadVoidArray',()=>openProject(builtIn(VOID)));
  on('loadClassroomDense',()=>openProject(builtIn(CLASSROOM)));
  on('loadFgCamProof',()=>openProject(builtIn(FG_CAM)));
  async function openTemplates(){
    const dlg=$('templateDialog'), list=$('templateList'), note=$('templateStatus');
    list.replaceChildren();
    note.textContent='Loading templates…';
    dlg.showModal();
    let tpls=[], missingCatalog=false;
    try{
      const cat=await json('/catalog.json');
      tpls=(cat.templates||[]).filter(t=>t&&(t.id||t.seed_show));
    }catch(e){
      missingCatalog=true;
      tpls=[];
    }
    if(missingCatalog){note.textContent='Catalog is missing. No templates to open.';return;}
    if(!tpls.length){note.textContent='No templates in the catalog.';return;}
    note.textContent='Pick a template to load its seed show. No server setup.';
    for(const t of tpls){
      const b=document.createElement('button');
      b.type='button';
      const seedId=String(t.seed_show||t.id||'').replace(/^shows\//,'').replace(/\.json$/,'');
      b.innerHTML=`<strong>${esc(t.label||t.id)} <span>↗</span></strong><small>${esc(t.description||t.seed_show||'')}</small>`;
      b.dataset.templateId=t.id||seedId;
      b.onclick=safe(async()=>{
        dlg.close();
        await openProject(builtIn(seedId));
      });
      list.append(b);
    }
  }
  on('openTemplates',()=>openTemplates());
  on('abToggle',()=>toggleAb());
  $('abSource')?.addEventListener('change',safe(e=>selectBSource(e.target.value)));
  on('abSnapshot',()=>snapshotAToB());
  on('abImport',()=>$('abInput').click());
  if($('abInput'))$('abInput').onchange=safe(async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      if(f.size>100*1024*1024)throw new Error('Project exceeds the 100 MB import limit.');
      let parsed;try{parsed=JSON.parse(await f.text());}catch(_){throw new Error('Choose an HTML Motion project JSON file.');}
      abEnabled=true;
      const opened=await openReferenceB(Promise.resolve(parsed),'import');
      if(opened)status(`Reference B loaded: ${projectB.show.title||projectB.show.show_id} (${projectB.show.show_id}) · Draft A unchanged`);
    }finally{e.target.value='';}
  });
  on('fightCamPack',applyFightCamPack);
  on('applyBeatBlock',applySelectedBeatBlock);
  on('applyTimingPack',applySelectedTimingPack);
  $('timingPack')?.addEventListener('change',()=>refreshTimingPackHint());
  $('cutPreset')?.addEventListener('change', safe(() => writeCutFromForm(true)));
  $('cutDur')?.addEventListener('change', safe(() => writeCutFromForm(false)));
  $('cutDir')?.addEventListener('change', safe(() => writeCutFromForm(false)));
  on('applyCutPack', applySelectedCutPack);
  $('cutPackMode')?.addEventListener('change', () => refreshCutPackHint());
  on('newProject',()=>{
    if(!isDisposableProject() && !confirmReplaceOpenProject('New project'))return false;
    onion=false;
    if($('onionToggle'))$('onionToggle').setAttribute('aria-pressed','false');
    return load({version:1,show:{show_id:'motion-'+Date.now(),title:'Untitled exchange',venue:'street',fx_profile:HMComposeClient.defaultFxProfileFor('street'),compose_mode:'free',parity_mode:false,chars:{L:{name:'Left'},R:{name:'Right'}},bg:{},atoms:[],overlays:[]},layouts:{},media:[],assets:{}});
  });
  document.addEventListener('hm:receipt-add-to-timeline',safe(e=>{
    const ids=Array.isArray(e?.detail)?e.detail:[];
    if(!ids.length||!project)return;
    const toAdd=ids.map(id=>project.media.find(m=>m.id===id)).filter(m=>m&&!m.pendingMotion);
    if(!toAdd.length)return;
    edit(()=>{
      const firstNew=project.show.atoms.length;
      for(const m of toAdd){
        const dur=m.strip?Math.max(0.1,Math.min(120,+(m.strip.geometry.frames*m.strip.cadence.secondsPerCell).toFixed(4))):0.5;
        project.show.atoms.push({id:uid(),label:m.name,kind:'duo',duration_s:dur,plates_needed:1,pose_mode:'hero',...(m.strip?{strip_offset_s:0}:{}),motion:{family:'fight',beat_class:'straight'},hero:{layout_source:m.layoutSource,plates:[m.plateId]},camera:{preset:'static_hold'},fx_hooks:[]});
      }
      selected=firstNew;rangeAnchor=firstNew;rangeEnd=firstNew;time=startOf(firstNew);
    });
    if(typeof HMImportReceipt!=='undefined'&&HMImportReceipt.dismiss)HMImportReceipt.dismiss();
    status(`Added ${toAdd.length} clip${toAdd.length===1?'':'s'} to timeline`);
    if(typeof window!=='undefined'&&window.HMUiLayout?.switchView)window.HMUiLayout.switchView('preview');
  }));
  on('importImages',()=>$('imageInput').click());on('emptyAdd',()=>$('imageInput').click());on('emptyOpenHtml',()=>firstPathStep('import-html'));on('emptyLoadDemo',()=>firstPathStep('open'));$('imageInput').onchange=safe(e=>importImages(e.target.files));
  $('mediaSearch').oninput=renderMedia;
  on('play',play);on('studioExportVideo',()=>firstPathStep('video'));on('restart',()=>{pause();time=0;draw();});on('previous',()=>select(Math.max(0,(activeAt(Math.min(time,duration()-.0001))) - 1)));on('next',()=>select(Math.min(project.show.atoms.length-1,activeAt(Math.min(time,duration()-.0001))+1)));
  on('platePrev',()=>jumpToPlate({step:-1}));on('plateNext',()=>jumpToPlate({step:1}));
  if($('plateJumpSearch')){
    $('plateJumpSearch').addEventListener('input', safe(()=>{
      const value=$('plateJumpSearch').value;
      const catalog=HMComposeClient.plateCatalog(result);
      if(catalog.some(mark=>HMComposeClient.plateJumpOption(mark)===value)) jumpToPlate(value);
    }));
    $('plateJumpSearch').addEventListener('keydown', e=>{
      if(e.key!=='Enter') return;
      e.preventDefault();
      jumpToPlate($('plateJumpSearch').value);
    });
  }
  on('loop',()=>{looping=!looping;$('loop').setAttribute('aria-pressed',String(looping));});
  on('onionToggle',()=>{onion=!onion;$('onionToggle').setAttribute('aria-pressed',String(onion));renderFramePeekStrip();draw('onion-toggle');});
  on('downloadPeekPng',()=>downloadPeekPng());
  on('downloadPeekZip',()=>downloadAllPeeksZip());
  on('seekPreviewWarnDismiss',()=>clearSeekPreviewWarnings());
  on('fullscreen',async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await $('stage').requestFullscreen();});
  $('scrub').oninput=()=>{if($('playheadPill'))$('playheadPill').hidden=false;renderAt(+$('scrub').value,{source:'scrub'});};
  $('scrub').addEventListener('change',()=>{if($('playheadPill'))$('playheadPill').hidden=true;});
  $('scrub').addEventListener('pointerup',()=>{if($('playheadPill'))$('playheadPill').hidden=true;});
  on('stageMissingRelink',()=>$('relinkAssetsInput')?.click());
  document.addEventListener('hm:receipt-download-quarantine',safe(()=>{
    const q=window.HMImportSecurity&&HMImportSecurity.readQuarantinedDraft?HMImportSecurity.readQuarantinedDraft(localStorage):null;
    if(!q){status('No quarantined draft stored.',true);return;}
    download('quarantined-draft.motion.json',new Blob([JSON.stringify(q,null,2)],{type:'application/json'}));
    status('Downloaded quarantined draft JSON.');
  }));
  $('ruler').onclick=e=>{renderAt(duration()*Math.max(0,Math.min(1,(e.clientX-$('ruler').getBoundingClientRect().left)/$('ruler').clientWidth)),{source:'ruler-scrub'});};
  on('undo',()=>restore(-1));on('redo',()=>restore(1));on('moveClipLeft',()=>moveClip(-1));on('moveClipRight',()=>moveClip(1));on('splitClip',splitSelectedClip);on('duplicate',duplicate);on('delete',remove);
  if($('stripOffset'))$('stripOffset').onchange=safe(()=>{const v=+$('stripOffset').value;if(!Number.isFinite(v)||v<0)throw new Error('Use a non-negative strip offset.');edit(()=>{atom().strip_offset_s=+v.toFixed(4);});});
  on('trimMinus',()=>rippleTrim(-0.1));on('trimPlus',()=>rippleTrim(0.1));
  document.querySelectorAll('[data-fit]').forEach(b=>b.onclick=safe(()=>fitToSeconds(+b.dataset.fit)));
  $('projectTitle').onchange=safe(()=>edit(()=>{project.show.title=$('projectTitle').value.trim()||'Untitled exchange';}));
  $('clipName').onchange=safe(()=>edit(()=>{atom().label=$('clipName').value;}));$('caption').onchange=safe(()=>edit(()=>{atom().caption=$('caption').value;}));
  $('duration').onchange=safe(()=>setDuration(+$('duration').value));on('shorter',()=>rippleTrim(-0.1));on('longer',()=>rippleTrim(0.1));
  $('camera').onchange=safe(()=>edit(()=>{
    const cur=atom().camera||{};
    const next={preset:$('camera').value,nudge:cur.nudge||{},...(cur.intensity!=null?{intensity:cur.intensity}:{})};
    if(cur.micro_move)next.micro_move=cur.micro_move;
    if(cur.ease)next.ease=cur.ease;
    if(cur.snap_zoom===true)next.snap_zoom=true;
    if(cur.chain)next.chain=copy(cur.chain);
    if(cur.u_range)next.u_range=copy(cur.u_range);
    if(cur.segments?.length){
      const segs=copy(cur.segments);
      segs[0].preset=$('camera').value;
      next.segments=segs;
      next.preset=segs[0].preset;
    }
    atom().camera=next;
    delete atom().timing_hold;
  }));
  $('camIntensity').oninput=()=>$('camIntensityValue').textContent=Math.round(+$('camIntensity').value*100)+'%';
  $('camIntensity').onchange=safe(()=>{
    const v=+$('camIntensity').value;
    if(!Number.isFinite(v)||v<0||v>2)throw new Error('Use camera intensity between 0 and 2.');
    edit(()=>{const a=atom();a.camera||={preset:'static_hold'};a.camera.intensity=v;if(a.camera.segments)a.camera.segments.forEach(s=>{s.intensity=v;});});
  });
  for(const [id,key] of [['zoom','s'],['panX','x'],['panY','y'],['roll','r']])$(id).onchange=safe(()=>{
    const v=+$(id).value;
    if(!Number.isFinite(v)||v<+$(id).min||v>+$(id).max)throw new Error(`Use ${id} between ${$(id).min} and ${$(id).max}.`);
    edit(()=>{const a=atom();a.camera||={preset:'static_hold'};a.camera.nudge||={};a.camera.nudge[key]=v;});
  });
  $('zoom').oninput=()=>$('zoomValue').textContent=Math.round(+$('zoom').value*100)+'%';
  $('dualCamToggle').onchange=safe(()=>edit(()=>{
    const a=atom();a.camera||={preset:'static_hold'};
    const chainId=a.camera.chain?.id;
    delete a.camera.chain;
    delete a.camera.u_range;
    if($('dualCamToggle').checked){
      const d=a.duration_s, d1=+(d*0.5).toFixed(4), d2=+(d-d1).toFixed(4);
      const p1=a.camera.preset||'static_hold';
      const p2=p1==='static_hold'?'slow_push':'static_hold';
      a.camera.segments=[
        {preset:p1,dur_s:d1,u_range:[0,1]},
        {preset:p2,dur_s:d2,u_range:[0,1]}
      ];
    } else {
      delete a.camera.segments;
    }
    delete a.timing_hold;
    if(chainId)HMComposeClient.reflowCamChain(project.show.atoms,chainId);
  }));
  function updateDualSegment() {
    const a=atom();if(!a?.camera?.segments?.length)return;
    const chainId=a.camera.chain?.id;
    const ratio=Math.max(0.1,Math.min(0.9,+$('segSplit').value||0.5));
    const d=a.duration_s, d1=+(d*ratio).toFixed(4), d2=+(d-d1).toFixed(4);
    delete a.camera.chain;
    delete a.camera.u_range;
    a.camera.preset=$('segAPreset').value;
    a.camera.segments=[
      {preset:$('segAPreset').value,dur_s:d1,u_range:[0,1]},
      {preset:$('segBPreset').value,dur_s:d2,u_range:[0,1]}
    ];
    if(chainId)HMComposeClient.reflowCamChain(project.show.atoms,chainId);
  }
  $('segAPreset').onchange=safe(()=>edit(updateDualSegment));
  $('segBPreset').onchange=safe(()=>edit(updateDualSegment));
  $('segSplit').oninput=()=>{const r=+$('segSplit').value;$('segSplitValue').textContent=`${Math.round(r*100)} / ${Math.round((1-r)*100)}%`;};
  $('segSplit').onchange=safe(()=>edit(updateDualSegment));
  on('copyCam',()=>{if(!atom())return;copiedCam=copy(atom().camera||{preset:'static_hold'});renderInspector();status('Copied camera settings');});
  on('pasteCam',()=>{
    if(!atom()||!copiedCam)return;
    edit(()=>{
      const next=copy(copiedCam);
      HMComposeClient.detachCamChain(next);
      if(next.segments?.length)syncSegmentsToDuration(next,atom().duration_s);
      atom().camera=next;
      delete atom().timing_hold;
    });
    status('Pasted camera settings to clip');
  });
  on('pasteCamAll',()=>{
    if(!copiedCam||!project?.show?.atoms?.length)return;
    edit(()=>{
      project.show.atoms.forEach(a=>{
        const next=copy(copiedCam);
        HMComposeClient.detachCamChain(next);
        if(next.segments?.length)syncSegmentsToDuration(next,a.duration_s);
        a.camera=next;
        delete a.timing_hold;
      });
    });
    status('Pasted camera settings to all clips');
  });
  on('resetCamera',()=>edit(()=>{
    const chainId=atom().camera?.chain?.id;
    atom().camera={preset:'static_hold'};
    delete atom().timing_hold;
    if(chainId)HMComposeClient.reflowCamChain(project.show.atoms,chainId);
  }));
  on('chainCams',()=>{
    const run=selectedRun();
    const indices=run.length>=2?run:[selected,selected+1];
    edit(()=>{
      const info=HMComposeClient.chainClipCameras(project.show.atoms,indices);
      status(`Chained ${info.count} clips on ${info.preset}. The next clip starts where the previous one ends.`);
    });
  });
  on('unchainCams',()=>{
    if(!atom()?.camera?.chain)return;
    edit(()=>{HMComposeClient.unchainClip(project.show.atoms,selected);});
    status('Removed this clip from the camera chain');
  });
  if($('camEase'))$('camEase').onchange=safe(()=>edit(()=>{
    const a=atom();if(!a)return;
    a.camera||={preset:'static_hold'};
    HMComposeClient.setCamEase(a.camera,$('camEase').value);
  }));
  on('camEaseChain',()=>{
    const id=atom()?.camera?.chain?.id;
    if(!id)return;
    const ease=$('camEase').value;
    edit(()=>{
      project.show.atoms.forEach(a=>{if(a.camera?.chain?.id===id)HMComposeClient.setCamEase(a.camera,ease);});
    });
    status(ease==='snap'?'Snap zoom on the whole chain':ease?'Easing applied to the chain':'Chain uses each preset curve');
  });
  if ($('catalogQueryInput')) {
    $('catalogQueryInput').addEventListener('input', () => renderCatalogQuery());
    $('catalogQueryInput').addEventListener('keydown', e => {
      const shown = [...document.querySelectorAll('#catalogResults [data-catalog-key]')];
      const keys = shown.map(btn => btn.dataset.catalogKey);
      const at = Math.max(0, keys.indexOf(catalogFocusId));
      if (e.key === 'ArrowDown' && keys.length) {
        e.preventDefault();
        catalogFocusId = keys[Math.min(keys.length - 1, at + 1)];
        renderCatalogQuery();
      } else if (e.key === 'ArrowUp' && keys.length) {
        e.preventDefault();
        catalogFocusId = keys[Math.max(0, at - 1)];
        renderCatalogQuery();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        applyCatalogSelection();
      }
    });
  }
  if ($('catalogTheme')) $('catalogTheme').onchange = () => renderCatalogQuery();
  document.querySelectorAll('#catalogKinds [data-catalog-kind]').forEach(btn => {
    btn.onclick = () => { catalogKind = btn.dataset.catalogKind || ''; renderCatalogQuery(); };
  });
  on('catalogApply', () => applyCatalogSelection());
  on('impactPunch',()=>{edit(()=>{
    const a=atom();if(!a)return;
    delete a.timing_hold;
    const chainId=a.camera?.chain?.id;
    a.camera={...(a.camera||{}),preset:'slow_push',impact_macro:true};
    delete a.camera.segments;
    delete a.camera.chain;
    delete a.camera.u_range;
    if(chainId)HMComposeClient.reflowCamChain(project.show.atoms,chainId);
    a.fx_hooks=[
      {type:'hit_orange',t_rel:0.08,params:{}},
      {type:'shake',t_rel:0.08,params:{amp:8,dur:0.2}}
    ];
    status('Applied Impact punch macro (push cam + hit/shake at 0.08)');
  });drawStageA();});
  function fxParamsFor(type) {
    if(type==='shake')return {amp:5,dur:.15};
    if(type==='dust')return {k:1};
    if(type==='smear_trail')return {dir:1};
    if(type==='speed_lines')return {mode:'up',k0:0,k1:1};
    if(type==='sparks')return {n:40};
    if(type==='fence_shake')return {k:1};
    if(type==='exposure_warm_crush')return {dur:0.10,x:0,y:0,scale:1};
    if(type==='fist_pressure')return {dur:0.36,path:[[430,390],[610,300],[760,250]],x:0,y:0,scale:1};
    if(type==='leg_arc')return {dur:0.28,path:[[800,560],[1020,340],[1160,150]],x:0,y:0,scale:1};
    if(type==='tornado_spiral')return {dur:0.50,path:[[640,480],[660,300]],x:0,y:0,scale:1};
    return {};
  }
  const PARAM_FX_TYPES=['fist_pressure','leg_arc','tornado_spiral','exposure_warm_crush'];
  function updateParamFxLocSize() {
    const a=atom();if(!a)return;
    const idx=(a.fx_hooks||[]).findIndex(h=>PARAM_FX_TYPES.includes(h?.type||h));
    if(idx<0)return;
    const x=+$('fxLocX').value, y=+$('fxLocY').value, scale=+$('fxScale').value;
    if(!Number.isFinite(x)||!Number.isFinite(y))throw new Error('Use numbers for FX location X and Y.');
    if(!Number.isFinite(scale)||scale<0.05||scale>8)throw new Error('Use FX scale between 0.05 and 8.');
    edit(()=>{
      const cur=atom();
      const hk=typeof cur.fx_hooks[idx]==='string'?{type:cur.fx_hooks[idx],t_rel:0.08,params:fxParamsFor(cur.fx_hooks[idx])}:cur.fx_hooks[idx];
      hk.params={...(hk.params||{}),x,y,scale};
      cur.fx_hooks[idx]=hk;
    });
    drawStageA();
  }
  ['fxLocX','fxLocY','fxScale'].forEach(id=>{if($(id))$(id).onchange=safe(updateParamFxLocSize);});
  const PATH_FX_TYPES=['fist_pressure','leg_arc','tornado_spiral'];
  const PATH_FX_MAX=12;
  function pathHookIndex(a){return (a?.fx_hooks||[]).findIndex(h=>PATH_FX_TYPES.includes(h?.type||h));}
  function pathHook(){
    const a=atom();if(!a)return null;
    const idx=pathHookIndex(a);if(idx<0)return null;
    const hk=a.fx_hooks[idx];
    return {idx,hk,type:hk?.type||hk,prm:(hk&&typeof hk==='object'&&hk.params)||{}};
  }
  function clampStage(n,max){const v=Math.round(+n);return Math.max(0,Math.min(max,Number.isFinite(v)?v:0));}
  function authoredPath(hit){
    if(pathDrag)return pathDrag.path.map(p=>[p[0],p[1]]);
    return HMComposeClient.resolveFxPath(hit.type,hit.prm.path)||[];
  }
  function screenPath(path,prm){return HMMotionFx.transformFxPath(path,{x:prm?.x,y:prm?.y,scale:prm?.scale});}
  function pathFromScreen(path,index,sx,sy,prm){
    const pts=path.map(p=>[p[0],p[1]]);
    const xf=HMMotionFx.fxPlacementOf(prm);
    const identity=Math.abs(xf.x)<1e-6&&Math.abs(xf.y)<1e-6&&Math.abs(xf.scale-1)<1e-6;
    if(identity){pts[index]=[sx,sy];return pts;}
    if(index===0){pts[0]=[clampStage(sx-xf.x,1280),clampStage(sy-xf.y,720)];return pts;}
    const ax=pts[0][0],ay=pts[0][1];
    pts[index]=[clampStage(ax+(sx-ax-xf.x)/xf.scale,1280),clampStage(ay+(sy-ay-xf.y)/xf.scale,720)];
    return pts;
  }
  function stagePoint(e){
    const r=$('stage').getBoundingClientRect();
    return [clampStage((e.clientX-r.left)/(r.width||1)*1280,1280),clampStage((e.clientY-r.top)/(r.height||1)*720,720)];
  }
  function writePath(nextPath){
    const hit=pathHook();if(!hit)return;
    const path=HMComposeClient.normalizeFxPath(nextPath);
    if(!path)throw new Error('A path needs at least two points.');
    edit(()=>{
      const cur=atom();
      const raw=cur.fx_hooks[hit.idx];
      const hk=typeof raw==='string'?{type:raw,t_rel:0.08,params:fxParamsFor(raw)}:raw;
      hk.params={...(hk.params||{}),path};
      cur.fx_hooks[hit.idx]=hk;
    });
    drawStageA();
  }
  function applyLivePath(path){
    const hit=pathHook();if(!hit||typeof hit.hk!=='object')return;
    hit.hk.params={...(hit.hk.params||{}),path:path.map(p=>[p[0],p[1]])};
    drawStageA();
  }
  function placeFxPathOverlay(){
    const stage=$('stage'),ov=$('fxPathOverlay');if(!stage||!ov)return;
    const box=stage.parentElement,sr=stage.getBoundingClientRect(),br=box.getBoundingClientRect();
    ov.style.left=(sr.left-br.left)+'px';ov.style.top=(sr.top-br.top)+'px';ov.style.width=sr.width+'px';ov.style.height=sr.height+'px';
  }
  function paintFxPathOverlay(info){
    const ov=$('fxPathOverlay');if(!ov)return;
    if(!info||playing||recording){ov.hidden=true;if(!pathDrag)ov.replaceChildren();return;}
    ov.hidden=false;placeFxPathOverlay();
    const screen=screenPath(info.path,info.prm);
    const color=info.type==='leg_arc'?'#d7ecff':info.type==='tornado_spiral'?'#e7f6ff':'#ff3b3b';
    let svg=ov.querySelector('svg');
    if(!svg){
      svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 1280 720');svg.setAttribute('preserveAspectRatio','none');
      ov.prepend(svg);
    }
    svg.replaceChildren();
    const poly=document.createElementNS('http://www.w3.org/2000/svg','polyline');
    poly.setAttribute('points',screen.map(p=>p[0]+','+p[1]).join(' '));
    poly.setAttribute('fill','none');poly.setAttribute('stroke',color);poly.setAttribute('stroke-width','4');
    poly.setAttribute('stroke-linejoin','round');poly.setAttribute('stroke-linecap','round');poly.setAttribute('vector-effect','non-scaling-stroke');
    svg.append(poly);
    let handles=[...ov.querySelectorAll('.fx-path-handle')];
    if(handles.length!==screen.length){
      handles.forEach(n=>n.remove());
      screen.forEach((pt,i)=>{
        const b=document.createElement('button');
        b.type='button';b.className='fx-path-handle';b.dataset.index=String(i);b.textContent=String(i+1);
        b.setAttribute('aria-label',`Move path point ${i+1}`);
        b.style.left=(pt[0]/1280*100)+'%';b.style.top=(pt[1]/720*100)+'%';
        ov.append(b);
      });
    }else{
      handles.forEach((b,i)=>{b.style.left=(screen[i][0]/1280*100)+'%';b.style.top=(screen[i][1]/720*100)+'%';});
    }
  }
  function syncFxPathOverlay(){
    const hit=pathHook();
    paintFxPathOverlay(hit?{type:hit.type,prm:pathDrag?pathDrag.prm:hit.prm,path:authoredPath(hit)}:null);
  }
  function renderPathEditor(){
    const box=$('fxPathBox');if(!box)return;
    const hit=pathHook();
    box.hidden=!hit;
    const list=$('fxPathPoints');
    if($('fxPathAdd'))$('fxPathAdd').disabled=!hit||(hit&&authoredPath(hit).length>=PATH_FX_MAX);
    if(!hit||!list){if(list)list.replaceChildren();syncFxPathOverlay();return;}
    const path=authoredPath(hit);
    const rows=[...list.querySelectorAll('li')];
    const sameShape=!pathDrag&&rows.length===path.length&&rows.every(li=>!!li.querySelector('[data-remove]')===(path.length>2));
    if(sameShape){
      rows.forEach((li,i)=>{
        for(const axis of ['x','y']){
          const input=li.querySelector(`[data-axis="${axis}"]`);
          if(input&&document.activeElement!==input)input.value=path[i][axis==='x'?0:1];
        }
      });
    }else if(!pathDrag){
      list.replaceChildren();
      path.forEach((pt,i)=>{
        const li=document.createElement('li');
        const n=document.createElement('span');n.className='fx-path-idx';n.textContent=String(i+1);
        const xLab=document.createElement('label');xLab.append('X');
        const xIn=document.createElement('input');
        xIn.type='number';xIn.step='1';xIn.min='0';xIn.max='1280';xIn.value=pt[0];
        xIn.dataset.point=String(i);xIn.dataset.axis='x';xIn.setAttribute('aria-label',`Path point ${i+1} X`);
        xLab.append(xIn);
        const yLab=document.createElement('label');yLab.append('Y');
        const yIn=document.createElement('input');
        yIn.type='number';yIn.step='1';yIn.min='0';yIn.max='720';yIn.value=pt[1];
        yIn.dataset.point=String(i);yIn.dataset.axis='y';yIn.setAttribute('aria-label',`Path point ${i+1} Y`);
        yLab.append(yIn);
        li.append(n,xLab,yLab);
        if(path.length>2){
          const rm=document.createElement('button');
          rm.type='button';rm.className='text-button';rm.textContent='−';rm.dataset.remove=String(i);
          rm.setAttribute('aria-label',`Remove path point ${i+1}`);
          li.append(rm);
        }
        list.append(li);
      });
    }
    syncFxPathOverlay();
  }
  function nudgePathPoint(index,axis,raw){
    const hit=pathHook();if(!hit)return;
    const path=HMComposeClient.resolveFxPath(hit.type,hit.prm.path).map(p=>[p[0],p[1]]);
    if(!path[index])return;
    const next=axis==='x'?clampStage(raw,1280):clampStage(raw,720);
    if(axis==='x')path[index][0]=next;else path[index][1]=next;
    writePath(path);
  }
  if($('fxPathPoints')){
    $('fxPathPoints').addEventListener('change',safe(e=>{
      const input=e.target.closest('input');if(!input||input.dataset.point==null)return;
      const axis=input.dataset.axis;
      const next=axis==='x'?clampStage(+input.value,1280):clampStage(+input.value,720);
      input.value=String(next);
      nudgePathPoint(+input.dataset.point,axis,next);
    }));
    $('fxPathPoints').addEventListener('click',safe(e=>{
      const btn=e.target.closest('[data-remove]');if(!btn)return;
      const hit=pathHook();if(!hit)return;
      const path=HMComposeClient.resolveFxPath(hit.type,hit.prm.path).map(p=>[p[0],p[1]]);
      if(path.length<=2)throw new Error('A path needs at least two points.');
      path.splice(+btn.dataset.remove,1);
      writePath(path);
    }));
  }
  on('fxPathAdd',()=>{
    const hit=pathHook();if(!hit)return;
    const path=HMComposeClient.resolveFxPath(hit.type,hit.prm.path).map(p=>[p[0],p[1]]);
    if(path.length>=PATH_FX_MAX)throw new Error('A path can have at most 12 points.');
    const last=path[path.length-1],prev=path[path.length-2]||last;
    const sx=Math.sign((last[0]-prev[0])||1),sy=Math.sign((last[1]-prev[1])||-1);
    let nx=clampStage(last[0]+sx*48,1280),ny=clampStage(last[1]+sy*36,720);
    if(nx===last[0]&&ny===last[1]){nx=clampStage(last[0]-48,1280);ny=clampStage(last[1]+36,720);}
    path.push([nx,ny]);
    writePath(path);
  });
  on('fxPathReset',()=>{
    const hit=pathHook();if(!hit)return;
    writePath(HMComposeClient.stockFxPath(hit.type));
  });
  const pathOv=$('fxPathOverlay');
  if(pathOv){
    pathOv.addEventListener('pointerdown',e=>{
      const handle=e.target.closest('.fx-path-handle');
      if(!handle||e.button!==0)return;
      const hit=pathHook();if(!hit)return;
      e.preventDefault();
      const origin=HMComposeClient.resolveFxPath(hit.type,hit.prm.path).map(p=>[p[0],p[1]]);
      pathDrag={index:+handle.dataset.index,origin,path:origin.map(p=>[p[0],p[1]]),prm:{...hit.prm},pointer:e.pointerId};
      pathOv.setPointerCapture?.(e.pointerId);
    });
    pathOv.addEventListener('pointermove',e=>{
      if(!pathDrag||e.pointerId!==pathDrag.pointer)return;
      const [sx,sy]=stagePoint(e);
      pathDrag.path=pathFromScreen(pathDrag.origin,pathDrag.index,sx,sy,pathDrag.prm);
      applyLivePath(pathDrag.path);
      paintFxPathOverlay({type:pathHook()?.type,prm:pathDrag.prm,path:pathDrag.path});
    });
    const endPathDrag=e=>{
      if(!pathDrag||(e&&pathDrag.pointer!==e.pointerId&&e.type!=='pointercancel'))return;
      const d=pathDrag;pathDrag=null;
      try{pathOv.releasePointerCapture?.(d.pointer);}catch(_){}
      const changed=JSON.stringify(d.path)!==JSON.stringify(d.origin);
      applyLivePath(d.origin);
      if(!changed){syncFxPathOverlay();return;}
      writePath(d.path);
    };
    pathOv.addEventListener('pointerup',safe(endPathDrag));
    pathOv.addEventListener('pointercancel',()=>{if(pathDrag)endPathDrag({pointerId:pathDrag.pointer,type:'pointercancel'});});
  }
  window.addEventListener('resize',()=>{if(!pathDrag)syncFxPathOverlay();});
  document.addEventListener('fullscreenchange',()=>syncFxPathOverlay());
  on('fxResetLocSize',()=>{
    const a=atom();if(!a)return;
    const idx=(a.fx_hooks||[]).findIndex(h=>PARAM_FX_TYPES.includes(h?.type||h));
    if(idx<0)return;
    edit(()=>{
      const cur=atom();
      const hk=typeof cur.fx_hooks[idx]==='string'?{type:cur.fx_hooks[idx],t_rel:0.08,params:fxParamsFor(cur.fx_hooks[idx])}:cur.fx_hooks[idx];
      hk.params={...(hk.params||{}),x:0,y:0,scale:1};
      cur.fx_hooks[idx]=hk;
    });
    drawStageA();
  });
  document.querySelectorAll('#fxProfileToggle button[data-fx-profile]').forEach(b=>b.onclick=safe(()=>{
    edit(()=>{project.show.fx_profile=b.dataset.fxProfile;});
    drawStageA();
  }));
  document.querySelectorAll('[data-effect]').forEach(b=>b.onclick=safe(()=>{edit(()=>{
    const type=b.dataset.effect;
    const a=atom();
    if(!a)return;
    const clipStart=startOf(selected),clipEnd=clipStart+a.duration_s;
    if(time<clipStart||time>=clipEnd)time=clipStart;
    if(type==='none'){
      a.fx_hooks=[];
      if(a.camera?.impact_macro||a.camera?.preset==='slow_push'){
        a.camera={...a.camera,preset:'static_hold'};
        delete a.camera.impact_macro;
      }
    } else {
      const hk={type,t_rel:.08,params:fxParamsFor(type)};
      if(type==='speed_lines'||type==='fence_shake')hk.t_rel_end=0.92;
      a.fx_hooks=[hk];
    }
  });drawStageA();}));
  on('togglePlatePicker',()=>{
    if(!project||!HMComposeClient.isPlatePackShow(project.show))return;
    pickerOpen=!pickerOpen;applyPickerChrome();
    status(pickerOpen?'Plate picker shown.':'Plate picker hidden for this plate-pack.');
  });
  on('replaceImage',()=>{replacing=!replacing;if(replacing&&project&&HMComposeClient.isPlatePackShow(project.show)){pickerOpen=true;applyPickerChrome();}document.querySelector('.inspector').dataset.replacing=String(replacing);syncReplaceBanner();document.querySelector('.library').scrollIntoView({behavior:'smooth',block:'nearest'});status(replacing?'Choose a library image to replace this plate.':'Plate replacement cancelled.');});
  on('cancelReplacePlate',()=>{if(!replacing)return;replacing=false;const insp=document.querySelector('.inspector');if(insp)insp.dataset.replacing='false';syncReplaceBanner();status('Plate replacement cancelled.');if(typeof window!=='undefined'&&window.innerWidth<=768&&window.HMUiLayout?.switchView)window.HMUiLayout.switchView('preview');});
  on('helpOpen',()=>$('helpDialog').showModal());
  $('firstPath')?.addEventListener('click', event => {
    const button = event.target.closest('[data-first-path]');
    if (!button || button.disabled) return;
    void firstPathStep(button.dataset.firstPath);
  });
  on('timelineJsonOpen',()=>{const panel=$('timelineJsonPanel');if(panel)panel.open=true;renderTimelineJsonPanel();panel?.scrollIntoView({block:'nearest'});});
  function focusStoryboard() {
    pause();
    if ($('shellFocusTimeline')) $('shellFocusTimeline').checked = true;
    const panel = $('timelineJsonPanel');
    panel.open = true;
    renderTimelineJsonPanel();
    const target = $('timelineClips').querySelector('button.active') || $('timelineClips').querySelector('button') || panel.querySelector('summary');
    target?.focus();
    target?.scrollIntoView({block:'nearest'});
  }
  const productFlowGatePanel = window.HMProductFlowGate.mountGatePanel($('pf09GatePanel'), {
    getProject: () => project,
    beforeDecision: () => { requireEditable(); if (loading) throw new Error('Wait for the show to finish opening.'); },
    focusStoryboard,
  });
  $('pf09OpenStory').addEventListener('click', safe(e => { e.preventDefault(); focusStoryboard(); }));
  on('timelineJsonCopy',()=>copyTimelineJson());
  on('timelineJsonColdOpen',()=>{ $('loadGrammarSample')?.click(); });
  const productFlowNotifyPanel = window.HMProductFlowNotify.mountNotifyPanel($('pf53NotifyPanel'), {
    getProject: () => project,
    getNotes: () => $('pf09GateNotes')?.value || '',
    getResumeHint: () => $('pf09ResumeHint')?.value || '',
    origin: '',
  });
  on('timelineJsonRefresh',()=>{renderTimelineJsonPanel();status('Timeline JSON refreshed');});
  const storyboardBoard = window.HMStoryboardBoard?.mount?.($('hmBoardSurface'), {
    gate: $('pf09GatePanel'),
    storage: localStorage,
  });
  if (location.hash === '#hmBoardSurface') storyboardBoard?.focus();
  document.addEventListener('keydown',safe(async e=>{
    const isFocusRail=e.target?.tagName==='INPUT'&&e.target.classList?.contains('shell-focus-input');
    if(recording||(!isFocusRail&&/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))||document.querySelector('dialog[open]'))return;
    const mod=e.metaKey||e.ctrlKey;
    if(e.code==='Space'){e.preventDefault();await play();}else if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();restore(e.shiftKey?1:-1);}else if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();$('saveProject').click();}else if(mod&&e.key.toLowerCase()==='d'){e.preventDefault();duplicate();}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove();}else if(e.altKey&&e.key==='ArrowLeft'){e.preventDefault();jumpToPlate({step:-1});}else if(e.altKey&&e.key==='ArrowRight'){e.preventDefault();jumpToPlate({step:1});}else if(e.key==='ArrowLeft'){e.preventDefault();$('previous').click();}else if(e.key==='ArrowRight'){e.preventDefault();$('next').click();}else if(e.key==='Home'){e.preventDefault();$('restart').click();}
    else if(window.HMUxHelpers&&typeof HMUxHelpers.resolveNleShortcut==='function'){
      const act=HMUxHelpers.resolveNleShortcut({key:e.key,code:e.code,ctrlKey:e.ctrlKey,metaKey:e.metaKey,altKey:e.altKey,shiftKey:e.shiftKey,targetTagName:isFocusRail?'DIV':e.target.tagName,isContentEditable:e.target.isContentEditable,modalOpen:Boolean(document.querySelector('dialog[open]')),recording});
      if(!act)return;
      e.preventDefault();
      if(act==='split'&&$('splitClip')&&!$('splitClip').disabled)splitSelectedClip();
      else if(act==='trim-minus'&&atom())rippleTrim(-0.1);
      else if(act==='trim-plus'&&atom())rippleTrim(0.1);
      else if(act==='step-back')renderAt(HMUxHelpers.stepFrameTime(time,duration(),-1,30),{source:'nle-step'});
      else if(act==='step-forward')renderAt(HMUxHelpers.stepFrameTime(time,duration(),1,30),{source:'nle-step'});
      else if(act==='export'&&$('exportOpen')&&!$('exportOpen').disabled)$('exportOpen').click();
      else if(act==='help')$('helpDialog').showModal();
    }else if(e.key==='?')$('helpDialog').showModal();
  }));
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!recording)pause();});
  window.HMStudio={get project(){return copy(project);},get show(){return project?copy(project.show):null;},get selectedIndex(){return selected;},get selectedIndices(){return selectedRun();},get cameraPresets(){return copy(presets);},get composed(){return copy(result);},get projectB(){return copy(projectB);},get composedB(){return copy(resultB);},get sourceKindB(){return sourceKindB;},get abEnabled(){return abEnabled;},get abComparison(){return HMComposeClient.compareAt(result,resultB,time);},get fxPreviewState(){return HMComposeClient.classifyFxHooks(atom()?.fx_hooks||[],effects);},get framePeekPlan(){return project?HMComposeClient.framePeekPlan(project,result):null;},get activeFramePeek(){return project?HMComposeClient.activeFramePeekAt(HMComposeClient.framePeekPlan(project,result),time):null;},get seekPreviewContract(){return {...HMComposeClient.SEEKABLE_PREVIEW_CONTRACT,lastEntry:lastSeekPreviewEntry,lastTime:lastSeekPreviewTime,warns:copy(seekPreviewWarns)};},get showLint(){return currentShowLint();},get timelineDump(){return timelineDump();},renderTimelineJsonPanel,copyTimelineJson,get catalogIndex(){return catalogIndex;},get catalogHits(){return catalogHitsView.slice();},applyCatalogSelection,lintShow(p,opts){return HMComposeClient.lintShow(p||project,{cameraPresets:presets,fxPresets:effects,...(opts||{})});},jumpToLintAtom,renderShowLintPanel,get time(){return time;},get playing(){return playing;},get onion(){return onion;},get loading(){return loading||loadingB;},get copiedCam(){return copy(copiedCam);},get parity(){return !!(project&&HMComposeClient.isPlatePackShow(project.show));},get pickerOpen(){return !!(project&&(!HMComposeClient.isPlatePackShow(project.show)||pickerOpen));},get charHonesty(){return project?HMComposeClient.charHonesty(project.show):null;},get dirtyChecklist(){return project?HMComposeClient.parityDirtyChecklist(project):null;},get historyIndex(){return historyIndex;},get historyLength(){return history.length;},restore(delta){return restore(delta);},editProject(fn){edit(()=>{const nextSel=fn(project);if(Number.isInteger(nextSel)&&nextSel>=0&&nextSel<project.show.atoms.length){selected=nextSel;rangeAnchor=selected;rangeEnd=selected;time=startOf(selected);}});},destinationToken,commitCandidate,get pendingCommit(){return snapshotCommit;},builtIn,status,compile,compileB,renderAt,renderStageAt,renderStageBAt,sampleStageFrameAt,recordSeekPreviewCall,clearSeekPreviewWarnings,seekToPeek,downloadPeekPng,downloadAllPeeksZip,renderFramePeekStrip,load,openProject,isDisposableProject,importImages,moveClip,loadB,openReferenceB,selectBSource,snapshotAToB,toggleAb,download,safe,on,$,copy,get renderer(){return renderer;},get rendererB(){return rendererB;},pause,get timingPacks(){return copy(timingPacks||DEFAULT_TIMING_PACKS);},get beatBlocks(){return copy(beatBlockList());},get beatBlockId(){return beatBlockId;},get duration(){return duration();},get durationB(){return durationB();},get trackMute(){return {...trackMute};},setTrackMute,get recording(){return recording;},set recording(v){recording=v;},update};
  window.ready=boot().catch(e=>{status('Could not open editor: '+e.message,true);throw e;});
})();
