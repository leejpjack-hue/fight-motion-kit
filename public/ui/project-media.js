/* SG01 transport only. No sampler or renderer consumes this descriptor. */
((root) => {
  const limits=Object.freeze({png:33554432,json:262144,pixels:32000000,cells:1024});
  const adapter='hm-sg01-body-strip';
  const ROOT_MOTION_KEYS=Object.freeze(['root_motion','rootmotion','engine_export','engineExport']);
  const ROOT_MOTION_REASON='root_motion / engine-export payloads are rejected as a product import (HM-PF-28). HTML Motion is not an engine runtime; use the strip PNG+JSON handoff.';
  const integer=(n,label)=>{if(!Number.isSafeInteger(n)||n<=0)throw Error(label+' must be a positive finite integer.');return n;};
  const positive=(n,label)=>{if(typeof n!=='number'||!Number.isFinite(n)||n<=0)throw Error(label+' must be a positive finite number.');return n;};
  const index=(n,label)=>{if(!Number.isSafeInteger(n)||n<0)throw Error(label+' must be a nonnegative integer.');};
  const localName=n=>typeof n==='string'&&n.length>0&&n.length<=255&&!/[\\/:\u0000-\u001f]/.test(n)&&n!=='.'&&n!=='..';
  const owns=(o,key)=>o!=null&&Object.prototype.hasOwnProperty.call(o,key);
  function isRootMotionPayload(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
    const hasKey=o=>o&&typeof o==='object'&&!Array.isArray(o)&&ROOT_MOTION_KEYS.some(k=>owns(o,k));
    if(hasKey(raw)||hasKey(raw.show))return true;
    const atoms=Array.isArray(raw.atoms)?raw.atoms:(raw.show&&Array.isArray(raw.show.atoms)?raw.show.atoms:null);
    return Array.isArray(atoms)&&atoms.some(hasKey);
  }
  function assertNotRootMotion(raw){
    if(isRootMotionPayload(raw))throw Error(ROOT_MOTION_REASON);
  }
  function isAsepriteJson(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw)||owns(raw,'frame_layout'))return false;
    const meta=raw.meta;
    if(meta&&typeof meta==='object'&&!Array.isArray(meta)&&(owns(meta,'frameTags')||owns(meta,'slices')||(typeof meta.app==='string'&&/aseprite/i.test(meta.app))))return true;
    const frames=raw.frames;
    if(Array.isArray(frames)&&frames.some(f=>f&&typeof f==='object'&&(owns(f,'spriteSourceSize')||owns(f,'sourceSize')||(f.frame&&typeof f.frame==='object'))))return true;
    if(frames&&typeof frames==='object'&&!Array.isArray(frames)&&Object.values(frames).some(f=>f&&typeof f==='object'&&(owns(f,'spriteSourceSize')||owns(f,'sourceSize')||(f.frame&&typeof f.frame==='object'))))return true;
    return false;
  }
  function isNativeAtlasManifest(raw){
    return Boolean(raw&&typeof raw==='object'&&!Array.isArray(raw)&&owns(raw,'frame_layout')&&owns(raw,'states'));
  }
  const keys=(o,allowed,label)=>{if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!allowed.includes(k))||allowed.some(k=>!owns(o,k)))throw Error('Invalid '+label+' fields.');};
  const pixel=(n,label,min=0,max=limits.pixels)=>{if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Invalid '+label+' pixel value.');};
  // FINAL writer diagnostics (pin 6a3f4c4 loop.py 3210-3289, held_fill.public).
  // Validate a bounded exact schema, then ignore. Never copy reports or resolve references.
  const finalFields='drawings cycle_drawings held_fill holds cell_record state steps clip_feet ghost_given_way ghost_kept wrap_blend'.split(' ');
  function finalDiagnostics(raw){
    if(!finalFields.some(k=>owns(raw,k)))return;
    const bad=()=>{throw Error('Invalid or unsafe FINAL strip diagnostics.');};
    const n=v=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>limits.pixels)bad();};
    const i=v=>{n(v);if(!Number.isSafeInteger(v))bad();};
    const pos=v=>{i(v);if(v===0)bad();};
    const bool=v=>{if(typeof v!=='boolean')bad();};
    const text=v=>{if(typeof v!=='string'||!v.length||v.length>500||/[\\/<>`$;&|\u0000-\u001f]|\.\.|%(?:2e|2f|5c|25)|(?:https?|file|data|javascript|vbscript):|\b(?:session|credentials?|password|token)\b/i.test(v))bad();};
    const one=(...values)=>v=>{if(!values.includes(v))bad();};
    const nullable=check=>v=>{if(v!==null)check(v);};
    const list=(check,max=limits.cells)=>v=>{if(!Array.isArray(v)||v.length>max)bad();v.forEach(check);};
    const shape=(required,optional={})=>v=>{
      if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(required).some(k=>!owns(v,k)))bad();
      for(const k of Object.keys(v)){const check=owns(required,k)?required[k]:owns(optional,k)?optional[k]:null;if(!check)bad();check(v[k]);}
    };
    const run=shape({start:i,length:pos}),holdKind=one('motion-hold','drawn','opening','closing');
    const beforeRun=shape({start:i,length:pos,filled:bool},{joined:pos,wrap:one(true),why:text,keep:holdKind,faults:list(text,32),made:list(i)});
    const contrast=shape({},{'2':nullable(n),'3':nullable(n)});
    const fill=depth=>shape({mode:one('auto','off'),cells:pos,poses:pos,held_runs:list(run),made:list(i),
      before:shape({cells:pos,poses:pos,held_runs:list(beforeRun)},{wrap_held:one(true),wrap:beforeRun})},
      {why:text,drawn:one(2,3),wrap_held:one(true),unmade:shape({cells:list(i)},{why:text}),
        // install is deliberately absent: operational commands are not provenance.
        out_fps:shape({asked:n,fps:n,applied:bool},{cells:pos,made:i,shown_again:i,why:text}),
        ...(depth?{again:fill(depth-1)}:{})});
    for(const k of ['drawings','cycle_drawings','held_fill','holds','cell_record','source_cut'])if(!owns(raw,k))bad();
    shape({hold:nullable(one(1,2,3)),drawings_per_second:nullable(n),contrast,frames:pos})(raw.drawings);
    shape({start:i,length:pos,steps:i,hold:nullable(one(1,2,3)),drawings_per_second:nullable(n),contrast},{why:text})(raw.cycle_drawings);
    fill(1)(raw.held_fill);
    list(shape({from:i,to:i,kind:holdKind,reason:text}))(raw.holds);
    raw.holds.forEach(h=>{if(h.from>h.to||h.to>=raw.frames)bad();});
    if(owns(raw,'state')&&(typeof raw.state!=='string'||!(/^[a-z][a-z0-9_-]{0,63}$/).test(raw.state)))bad();
    if(owns(raw,'steps'))pos(raw.steps);
    if(owns(raw,'clip_feet'))shape({length:pos,cuts:i},{why:text,same_foot:i,alternate:i,unread:i,seam_in_step:i,same_foot_at:list(i)})(raw.clip_feet);
    if(owns(raw,'ghost_kept'))list(shape({frame:i,ghost:n}))(raw.ghost_kept);
    if(owns(raw,'ghost_given_way'))list(shape({frame:i,ghost:n,taken:v=>{if(v!=='rife')shape({source:i})(v);}}))(raw.ghost_given_way);
    if(owns(raw,'wrap_blend'))shape({cells:list(i),K:pos})(raw.wrap_blend);
    const c=raw.cell_record;
    shape({strip_sha256:v=>{if(typeof v!=='string'||!(/^[a-f0-9]{64}$/).test(v))bad();},cells:list(shape({
      source_frame:i,anchor_move_px:v=>{if(!Array.isArray(v)||v.length!==2||v.some(x=>x!==0))bad();},
      scale:shape({size_hold:v=>{n(v);if(v===0)bad();},gait_fallback:v=>{n(v);if(v===0)bad();}}),as_filmed:bool}))})(c);
    if(!Array.isArray(raw.source_cut.samples)||c.cells.length!==raw.frames)bad();
    c.cells.forEach((cell,k)=>{if(cell.source_frame!==raw.source_cut.samples[k]||(cell.as_filmed&&Object.values(cell.scale).some(s=>s!==1)))bad();});
  }
  // Synchronous SHA256 keeps the same PNG integrity check at staging and sync reopen
  // validation. Integrity is byte binding only, never proof of producer authenticity.
  function pngDigest(bytes){
    const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],W=new Uint32Array(64);
    const r=(x,n)=>(x>>>n)|(x<<(32-n)),end=Math.ceil((bytes.length+9)/64)*64;
    for(let offset=0;offset<end;offset+=64){
      W.fill(0);for(let j=0;j<64;j++){const p=offset+j;const b=p<bytes.length?bytes[p]:p===bytes.length?128:0;W[j>>>2]|=b<<(24-(j%4)*8);}
      if(offset+64===end){W[14]=Math.floor(bytes.length/0x20000000);W[15]=(bytes.length*8)>>>0;}
      for(let j=16;j<64;j++){const a=W[j-15],b=W[j-2];W[j]=(W[j-16]+(r(a,7)^r(a,18)^(a>>>3))+W[j-7]+(r(b,17)^r(b,19)^(b>>>10)))>>>0;}
      let [a,b,c,d,e,f,g,h]=H;
      for(let j=0;j<64;j++){const t=(h+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+K[j]+W[j])>>>0,u=((r(a,2)^r(a,13)^r(a,22))+((a&b)^(a&c)^(b&c)))>>>0;h=g;g=f;f=e;e=(d+t)>>>0;d=c;c=b;b=a;a=(t+u)>>>0;}
      [a,b,c,d,e,f,g,h].forEach((v,j)=>{H[j]=(H[j]+v)>>>0;});
    }
    return H.map(v=>v.toString(16).padStart(8,'0')).join('');
  }
  function integrity(raw,bytes){if(raw.cell_record&&pngDigest(bytes)!==raw.cell_record.strip_sha256)throw Error('FINAL cell_record PNG SHA256 disagrees with original bytes.');}
  function sizes(png,json){
    if(!Number.isSafeInteger(png)||png<1||png>limits.png)throw Error('PNG limit is 33554432 bytes.');
    if(!Number.isSafeInteger(json)||json<1||json>limits.json)throw Error('JSON limit is 262144 bytes.');
  }
  function cadenceOf(raw,fallbackFps){
    if(raw&&raw.fps!==undefined){const fps=positive(raw.fps,'fps');return {secondsPerCell:1/fps,timingSource:'fps'};}
    if(raw&&raw.delay_ms!==undefined){
      const ms=positive(raw.delay_ms,'delay_ms'),rate=Math.round(1000/ms);
      const snap=!Number.isInteger(ms)&&Number.isSafeInteger(rate)&&rate>0&&Math.abs(ms-1000/rate)<=.01;
      return {secondsPerCell:snap?1/rate:ms/1000,timingSource:snap?'delay_ms-integer-rate-snap':'delay_ms-literal'};
    }
    if(fallbackFps!==undefined){const fps=positive(fallbackFps,'fps');return {secondsPerCell:1/fps,timingSource:'fps'};}
    throw Error('delay_ms or fps must be a positive finite number.');
  }
  function normalizeAtlas(raw){
    if(!isNativeAtlasManifest(raw))throw Error('Native atlas manifest requires frame_layout and states.');
    assertNotRootMotion(raw);
    const atlasAllowed=new Set(['frame_layout','states','sheet_w','sheet_h','w','h','body_h','body_src_h','body_ref','body_ref_frame','fps','delay_ms','source_fps','scale','warnings','cell_record','sheet_sha256','state']);
    for(const key of Object.keys(raw))if(!atlasAllowed.has(key)){
      if(ROOT_MOTION_KEYS.includes(key))throw Error('Unsupported strip field: '+key+' — '+ROOT_MOTION_REASON);
      throw Error('Unsupported atlas field: '+key);
    }
    if(raw.warnings!==undefined&&(!Array.isArray(raw.warnings)||raw.warnings.length>100||raw.warnings.some(s=>typeof s!=='string'||s.length>500||/https?:|[\\/]|\.\.|[\u0000-\u001f]/i.test(s))))throw Error('Warnings must be short local text, without references.');
    if(raw.sheet_w!==undefined)integer(raw.sheet_w,'sheet_w');
    if(raw.sheet_h!==undefined)integer(raw.sheet_h,'sheet_h');
    const sheetW=raw.sheet_w!==undefined?raw.sheet_w:null;
    const sheetH=raw.sheet_h!==undefined?raw.sheet_h:null;
    if(sheetW!==null&&sheetH!==null&&sheetW>Math.floor(limits.pixels/sheetH))throw Error('Atlas limit is 32000000 decoded pixels.');

    const rawLayout=raw.frame_layout;
    let layoutEntries=[];
    if(Array.isArray(rawLayout)){
      layoutEntries=rawLayout.map((row,idx)=>({fallbackId:'F'+String(idx+1).padStart(3,'0'),row}));
    }else if(rawLayout&&typeof rawLayout==='object'){
      layoutEntries=Object.entries(rawLayout).map(([k,row])=>({fallbackId:k,row}));
    }else{
      throw Error('Atlas frame_layout must be an array or map of explicit rectangles.');
    }
    if(!layoutEntries.length||layoutEntries.length>limits.cells)throw Error('Atlas limit is 1 to 1024 frame_layout rectangles.');

    const frameLayout=[];
    const idToIndex=new Map();
    const layoutAllowed=new Set(['id','state','x','y','w','h','rect','source_frame','anchor']);
    let maxRight=0,maxBottom=0;
    for(let i=0;i<layoutEntries.length;i++){
      const entry=layoutEntries[i],row=entry.row;
      if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Each frame_layout entry must be an object with explicit rectangle coordinates.');
      for(const rk of Object.keys(row)){
        if(ROOT_MOTION_KEYS.includes(rk))throw Error('Unsupported strip field: '+rk+' — '+ROOT_MOTION_REASON);
        if(!layoutAllowed.has(rk))throw Error('Unsupported frame_layout field: '+rk);
      }
      const coords=Array.isArray(row.rect)?row.rect:[row.x,row.y,row.w,row.h];
      if(!Array.isArray(coords)||coords.length!==4)throw Error('frame_layout entry requires explicit [x, y, w, h] coordinates.');
      const [rx,ry,rw,rh]=coords;
      index(rx,'frame_layout x');index(ry,'frame_layout y');
      integer(rw,'frame_layout w');integer(rh,'frame_layout h');
      if(rx+rw>limits.pixels||ry+rh>limits.pixels)throw Error('Atlas rectangle exceeds pixel limit.');
      if(sheetW!==null&&rx+rw>sheetW)throw Error('Atlas frame_layout rectangle exceeds sheet_w.');
      if(sheetH!==null&&ry+rh>sheetH)throw Error('Atlas frame_layout rectangle exceeds sheet_h.');
      const fid=typeof row.id==='string'&&row.id.trim()?row.id.trim():entry.fallbackId;
      if(fid.length>128||/[\\/:\u0000-\u001f]/.test(fid))throw Error('Invalid frame_layout id.');
      if(idToIndex.has(fid))throw Error('Duplicate frame_layout id: '+fid);
      idToIndex.set(fid,i);
      const normRect={id:fid,x:rx,y:ry,w:rw,h:rh};
      if(row.state!==undefined){
        if(typeof row.state!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(row.state))throw Error('Invalid frame_layout state.');
        normRect.state=row.state;
      }
      if(row.source_frame!==undefined){index(row.source_frame,'source_frame');normRect.source_frame=row.source_frame;}
      if(row.anchor!==undefined){
        if(!Array.isArray(row.anchor)||row.anchor.length!==2||!row.anchor.every(v=>typeof v==='number'&&Number.isFinite(v)))throw Error('Invalid frame_layout anchor.');
        normRect.anchor=[row.anchor[0],row.anchor[1]];
      }
      maxRight=Math.max(maxRight,rx+rw);
      maxBottom=Math.max(maxBottom,ry+rh);
      frameLayout.push(normRect);
    }
    const effSheetW=sheetW!==null?sheetW:maxRight;
    const effSheetH=sheetH!==null?sheetH:maxBottom;
    if(effSheetW>Math.floor(limits.pixels/effSheetH))throw Error('Atlas limit is 32000000 decoded pixels.');

    const rawStates=raw.states;
    let stateEntries=[];
    if(Array.isArray(rawStates)){
      stateEntries=rawStates.map((row,idx)=>({fallbackId:row&&typeof row==='object'&&(row.id||row.name||row.state)||('state_'+(idx+1)),row}));
    }else if(rawStates&&typeof rawStates==='object'){
      stateEntries=Object.entries(rawStates).map(([k,row])=>({fallbackId:k,row}));
    }else{
      throw Error('Atlas states must be an array or map of animation states.');
    }
    if(!stateEntries.length||stateEntries.length>64)throw Error('Atlas states must contain between 1 and 64 states.');

    const states=[];
    const seenStates=new Set();
    const stateAllowed=new Set(['id','name','state','frames','fps','delay_ms','kind','loop','returns','hold_last','end_frame','body_h']);
    for(const entry of stateEntries){
      const srow=entry.row;
      if(!srow||typeof srow!=='object'||Array.isArray(srow))throw Error('Each atlas state entry must be an object.');
      for(const sk of Object.keys(srow)){
        if(ROOT_MOTION_KEYS.includes(sk))throw Error('Unsupported strip field: '+sk+' — '+ROOT_MOTION_REASON);
        if(!stateAllowed.has(sk))throw Error('Unsupported atlas state field: '+sk);
      }
      const sid=String(srow.id||srow.name||srow.state||entry.fallbackId||'').trim();
      if(!/^[a-zA-Z0-9_-]{1,64}$/.test(sid))throw Error('Invalid atlas state id.');
      if(seenStates.has(sid))throw Error('Duplicate atlas state id: '+sid);
      seenStates.add(sid);
      if(!Array.isArray(srow.frames)||!srow.frames.length||srow.frames.length>limits.cells)throw Error('Atlas state '+sid+' needs a non-empty frames array.');
      const resolvedIndices=[];
      for(const ref of srow.frames){
        if(Number.isSafeInteger(ref)&&ref>=0&&ref<frameLayout.length){resolvedIndices.push(ref);}
        else if(typeof ref==='string'&&idToIndex.has(ref)){resolvedIndices.push(idToIndex.get(ref));}
        else{throw Error('Atlas state '+sid+' references unknown frame_layout entry.');}
      }
      const skind=srow.kind===undefined?(srow.loop===false?(srow.returns?'once-return':'once'):'repeat'):srow.kind;
      if(!['periodic','repeat','loop','once','once-return','one-shot'].includes(skind))throw Error('Unsupported atlas state kind: '+skind);
      const srepeat=['periodic','repeat','loop'].includes(skind),sreturns=skind==='once-return',shold=!srepeat&&!sreturns;
      if((srow.loop!==undefined&&srow.loop!==srepeat)||(srow.returns!==undefined&&sreturns!==srow.returns)||(srow.hold_last!==undefined&&srow.hold_last!==shold))throw Error('Conflicting end policy on atlas state '+sid+'.');
      const scad=(srow.fps!==undefined||srow.delay_ms!==undefined)?cadenceOf(srow):(raw.fps!==undefined||raw.delay_ms!==undefined)?cadenceOf(raw):{secondsPerCell:1/12,timingSource:'default-12fps'};
      states.push({
        id:sid,
        frames:resolvedIndices,
        frameIds:resolvedIndices.map(idx=>frameLayout[idx].id),
        cadence:scad,
        policy:{kind:sreturns?'once-return':srepeat?'repeat':'once',loop:srepeat,returns:sreturns,holdLast:shold,endFrame:resolvedIndices.length-1}
      });
    }

    const firstRect=frameLayout[0];
    const primW=raw.w!==undefined?integer(raw.w,'w'):firstRect.w;
    const primH=raw.h!==undefined?integer(raw.h,'h'):firstRect.h;
    const bodyH=raw.body_h!==undefined?integer(raw.body_h,'body_h'):Math.min(primH,Math.max(...frameLayout.map(r=>r.h)));
    if(raw.body_h!==undefined&&bodyH>Math.max(...frameLayout.map(r=>r.h)))throw Error('body_h exceeds exported atlas frame height.');
    if(raw.sheet_sha256!==undefined&&(typeof raw.sheet_sha256!=='string'||!/^[a-f0-9]{64}$/.test(raw.sheet_sha256)))throw Error('Invalid sheet_sha256.');

    const cadence=(raw.fps!==undefined||raw.delay_ms!==undefined)?cadenceOf(raw):states[0].cadence;
    positive(cadence.secondsPerCell,'cell duration');
    const primaryPolicy=states[0].policy;
    const metadata={layoutMode:'manifest-rects',sheetWidth:effSheetW,sheetHeight:effSheetH,stateCount:states.length};
    for(const key of ['source_fps','body_ref','body_ref_frame','body_src_h'])if(raw[key]!==undefined)metadata[key]=structuredClone(raw[key]);
    const warnings=[...(raw.warnings||[])];
    return {
      adapter,version:1,format:'native-atlas',status:'pending',
      geometry:{frames:frameLayout.length,w:primW,h:primH,body_h:bodyH,sheetWidth:effSheetW,sheetHeight:effSheetH,layoutMode:'manifest-rects'},
      cadence,policy:primaryPolicy,
      atlas:{format:'native-manifest',layoutMode:'manifest-rects',sheetWidth:effSheetW,sheetHeight:effSheetH,explicitSheetSize:sheetW!==null||sheetH!==null,frameLayout,states},
      metadata,warnings
    };
  }
  function normalize(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Choose an unversioned body-strip sidecar.');
    if(isAsepriteJson(raw))throw Error('Aseprite JSON is not the first path (HM-PF-27); import a native sprite-gen atlas manifest (frame_layout + states) or an SG-01 strip sidecar.');
    if(isNativeAtlasManifest(raw))return normalizeAtlas(raw);
    // Deliberately bounded subset of producer 6a3f4c4. No arbitrary reports/run files.
    const provenance='scale source_rect top_margin_px cell_height_cap body_height_target foot_anchor drift_px foot_sway_px foot_x anchor source_cut events'.split(' ');
    const fields=new Set(('frames w h body_h fps delay_ms cycle_frames cycle_seconds source_fps kind loop hold_last returns end_frame subsampled cell_cap sample_indices body_ref body_ref_frame body_src_h warnings smoothing stage_x stage_y').split(' ').concat(provenance,finalFields));
    for(const key of Object.keys(raw))if(!fields.has(key)){
      if(ROOT_MOTION_KEYS.includes(key))throw Error('Unsupported strip field: '+key+' — '+ROOT_MOTION_REASON);
      throw Error('Unsupported strip field: '+key);
    }
    const {frames,w,h,body_h}=raw;
    [frames,w,h,body_h].forEach((n,i)=>integer(n,['frames','w','h','body_h'][i]));
    if(frames>limits.cells)throw Error('Strip limit is 1024 exported cells.');
    if(w>Math.floor(Number.MAX_SAFE_INTEGER/frames)||frames*w>Math.floor(limits.pixels/h))throw Error('Strip limit is 32000000 decoded pixels.');
    if(body_h>h)throw Error('body_h must fit the cell; it is the standing-height reference.');
    for(const key of ['fps','delay_ms','cycle_seconds','source_fps','body_src_h'])if(raw[key]!==undefined)positive(raw[key],key);
    for(const key of ['cycle_frames','cell_cap'])if(raw[key]!==undefined)integer(raw[key],key);
    for(const key of ['loop','hold_last','returns','subsampled','smoothing'])if(raw[key]!==undefined&&typeof raw[key]!=='boolean')throw Error(key+' must be boolean.');
    if(raw.stage_x!==undefined&&(typeof raw.stage_x!=='number'||!Number.isFinite(raw.stage_x)||raw.stage_x<-2560||raw.stage_x>3840))throw Error('Invalid stage_x.');
    if(raw.stage_y!==undefined&&(typeof raw.stage_y!=='number'||!Number.isFinite(raw.stage_y)||raw.stage_y<-1440||raw.stage_y>2160))throw Error('Invalid stage_y.');
    for(const key of ['end_frame','body_ref_frame'])if(raw[key]!==undefined)index(raw[key],key);
    if(raw.end_frame!==undefined&&raw.end_frame!==frames-1)throw Error('end_frame must retain the actual final exported cell.');
    if(raw.cycle_frames!==undefined&&raw.cycle_frames<frames)throw Error('cycle_frames cannot be smaller than exported frames.');
    if(raw.cell_cap!==undefined&&raw.cell_cap<frames)throw Error('cell_cap cannot be smaller than exported frames.');
    if(raw.sample_indices!==undefined){
      if(!Array.isArray(raw.sample_indices)||raw.sample_indices.length!==frames)throw Error('sample_indices must describe each exported cell.');
      raw.sample_indices.forEach((n,i)=>{index(n,'sample_indices');if((i&&n<=raw.sample_indices[i-1])||(raw.cycle_frames!==undefined&&n>=raw.cycle_frames))throw Error('Invalid sample_indices.');});
    }
    if(raw.body_ref!==undefined&&!['grounded','standing','first','cut-first','first-frame','cut-first-frame','tallest-grounded'].includes(raw.body_ref))throw Error('Unsupported body_ref.');
    if(raw.warnings!==undefined&&(!Array.isArray(raw.warnings)||raw.warnings.length>100||raw.warnings.some(s=>typeof s!=='string'||s.length>500||/https?:|[\\/]|\.\.|[\u0000-\u001f]/i.test(s))))throw Error('Warnings must be short local text, without references.');
    const kind=raw.kind===undefined?(raw.loop===false?(raw.returns?'once-return':'once'):'repeat'):raw.kind;
    if(!['periodic','repeat','loop','once','once-return','one-shot'].includes(kind))throw Error('Unsupported body-strip kind. Lifetime/additive/root motion are not supported.');
    const repeat=['periodic','repeat','loop'].includes(kind),returns=kind==='once-return',holdLast=!repeat&&!returns;
    if((raw.loop!==undefined&&raw.loop!==repeat)||(raw.returns!==undefined&&raw.returns!==returns)||(raw.hold_last!==undefined&&raw.hold_last!==holdLast))throw Error('Conflicting strip end policy.');
    if(raw.cycle_frames!==undefined){
      if((raw.subsampled!==undefined&&raw.subsampled!==(raw.cycle_frames>frames))||(raw.cell_cap!==undefined&&frames!==Math.min(raw.cycle_frames,raw.cell_cap)))throw Error('Conflicting subsampling provenance.');
      if(raw.sample_indices!==undefined&&(raw.sample_indices[0]!==0||(['once','once-return'].includes(kind)&&raw.sample_indices[frames-1]!==raw.cycle_frames-1)))throw Error('Invalid exported endpoint samples.');
    }
    // Pinned loop.py build_strip L782-892: source crop can extend sideways past the canvas.
    // Rounded scale has 0.00005 uncertainty; it is provenance, never runtime geometry.
    if(raw.scale!==undefined&&(typeof raw.scale!=='number'||!Number.isFinite(raw.scale)||raw.scale<0||raw.scale>limits.pixels))throw Error('Invalid scale.');
    if(raw.body_src_h!==undefined)pixel(raw.body_src_h,'body_src_h',1);
    for(const key of ['top_margin_px','drift_px','foot_sway_px'])if(raw[key]!==undefined)pixel(raw[key],key);
    for(const key of ['cell_height_cap','body_height_target'])if(raw[key]!==undefined&&raw[key]!==null)pixel(raw[key],key,1);
    if(raw.cell_height_cap===null||raw.cell_height_cap<h)throw Error('cell_height_cap must fit the exported cell.');
    if(raw.body_height_target!==undefined&&raw.body_height_target!==null&&body_h>raw.body_height_target)throw Error('body_h exceeds body_height_target.');
    if(raw.source_rect!==undefined&&raw.source_rect!==null){
      const r=raw.source_rect;
      if(!Array.isArray(r)||r.length!==4)throw Error('Invalid source_rect.');
      r.forEach((n,i)=>pixel(n,'source_rect',i===0?-limits.pixels:0));
      if(r[2]<=r[0]||r[3]<=r[1]||(raw.top_margin_px!==undefined&&raw.top_margin_px!==r[1]))throw Error('Invalid source_rect crop.');
      if(raw.scale!==undefined&&[[w,r[2]-r[0]],[h,r[3]-r[1]]].some(([size,src])=>Math.abs(size-Math.max(1,src*raw.scale))>.500001+src*.00005))throw Error('source_rect/scale disagree with exported geometry.');
    }
    if(raw.body_src_h!==undefined&&raw.scale!==undefined&&Math.abs(body_h-raw.body_src_h*raw.scale)>.500001+raw.body_src_h*.00005)throw Error('body_src_h/scale disagree with body_h.');
    if(raw.foot_anchor!==undefined&&!['none','feet'].includes(raw.foot_anchor))throw Error('Unsupported foot_anchor.');
    if(raw.foot_x!==undefined&&raw.foot_x!==null)pixel(raw.foot_x,'foot_x',0,w);
    if(raw.foot_anchor==='none'&&(raw.source_rect===null||(raw.foot_x!==undefined&&raw.foot_x!==null)||raw.drift_px>0||raw.foot_sway_px>0||raw.anchor!==undefined))throw Error('Conflicting unanchored provenance.');
    if(raw.foot_anchor==='feet'&&(raw.source_rect!==null||raw.foot_x==null))throw Error('Feet provenance needs source_rect null and foot_x.');
    if(raw.anchor!==undefined){
      if(raw.foot_anchor!=='feet'||!Array.isArray(raw.anchor)||raw.anchor.length!==2||raw.anchor[0]!==raw.foot_x||raw.anchor[1]!==h)throw Error('Invalid feet anchor.');
    }
    // run_loop L3210-3212 + evidence.py L14-34: exact identity, NOT a URL/path or fetch target.
    // Only original-frame samples are supported here; retimed `times` diagnostics stay rejected.
    if(raw.source_cut!==undefined){
      const c=raw.source_cut;keys(c,['source','start','length','samples'],'source_cut');
      keys(c.source,['kind','sha256','frames','fps'],'source identity');
      const s=c.source;
      if(s.kind!=='keyed-frame-sequence'||typeof s.sha256!=='string'||!(/^[a-f0-9]{64}$/).test(s.sha256))throw Error('Invalid source identity.');
      integer(s.frames,'source frames');positive(s.fps,'source fps');index(c.start,'source_cut start');integer(c.length,'source_cut length');
      if(c.start>s.frames-c.length||(raw.cycle_frames!==undefined&&c.length!==raw.cycle_frames))throw Error('source_cut bounds disagree.');
      if(!Array.isArray(c.samples)||c.samples.length!==frames)throw Error('source_cut samples must describe exported cells.');
      c.samples.forEach((n,i)=>{index(n,'source_cut sample');if(n<c.start||n-c.start>=c.length||(i&&n<=c.samples[i-1])||(raw.sample_indices!==undefined&&n-c.start!==raw.sample_indices[i]))throw Error('Invalid source_cut samples.');});
      if(raw.body_ref_frame!==undefined&&raw.body_ref_frame>=s.frames)throw Error('body_ref_frame outside source clip.');
    }
    if(raw.events!==undefined){
      if(repeat||!Array.isArray(raw.events)||raw.events.length!==1)throw Error('Unsupported strip events.');
      for(const e of raw.events){keys(e,['frame','name'],'event');index(e.frame,'event frame');if(e.frame>=frames||e.name!=='motion_peak')throw Error('Invalid motion_peak event.');}
    }
    finalDiagnostics(raw);
    let secondsPerCell,timingSource;
    if(raw.fps!==undefined){secondsPerCell=1/raw.fps;timingSource='fps';}
    else {
      const ms=positive(raw.delay_ms,'delay_ms'),rate=Math.round(1000/ms);
      const snap=!Number.isInteger(ms)&&Number.isSafeInteger(rate)&&rate>0&&Math.abs(ms-1000/rate)<=.01;
      secondsPerCell=snap?1/rate:ms/1000;timingSource=snap?'delay_ms-integer-rate-snap':'delay_ms-literal';
    }
    positive(secondsPerCell,'cell duration');positive(secondsPerCell*frames,'strip duration');
    const metadata={};for(const key of ['cycle_frames','cycle_seconds','source_fps','cell_cap','sample_indices','subsampled','body_ref','body_ref_frame','body_src_h','smoothing','stage_x','stage_y',...provenance])if(raw[key]!==undefined)metadata[key]=structuredClone(raw[key]);
    const warnings=[...(raw.warnings||[])];
    if(raw.subsampled||raw.cycle_frames>frames)warnings.push('Subsampled export: retained cells only; missing source cells are not reconstructed.');
    return {adapter,version:1,status:'playable',geometry:{frames,w,h,body_h},cadence:{secondsPerCell,timingSource},policy:{kind:returns?'once-return':repeat?'repeat':'once',loop:repeat,returns,holdLast,endFrame:frames-1},metadata,warnings};
  }
  // HM-PF-30 QA panel model. Pure view-model over a NORMALIZED descriptor: it reports
  // cadence secondsPerCell and policy exactly as normalize computed them; it never
  // retimes or rewrites a strip. Malformed descriptors fail closed to {ok:false}.
  const rate=(n)=>Number(n.toFixed(3));
  function buildStripQaPanel(descriptor,raw){
    const fail=error=>({ok:false,error,fields:[],warnings:[],summary:'not staged'});
    if(!descriptor||typeof descriptor!=='object'||Array.isArray(descriptor))return fail('No staged strip descriptor.');
    const g=descriptor.geometry,c=descriptor.cadence,p=descriptor.policy,meta=descriptor.metadata||{};
    if(descriptor.adapter!==adapter||descriptor.version!==1||!g||!c||!p
      ||![g.frames,g.w,g.h,g.body_h].every(n=>Number.isSafeInteger(n)&&n>0)
      ||typeof c.secondsPerCell!=='number'||!Number.isFinite(c.secondsPerCell)||c.secondsPerCell<=0
      ||typeof c.timingSource!=='string'||!['repeat','once','once-return'].includes(p.kind)
      ||!Array.isArray(descriptor.warnings))
      return fail('Staged descriptor is not a valid normalized body strip.');
    if(raw===undefined&&typeof descriptor.originalJsonBase64==='string'){
      try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(originalBytes(descriptor.originalJsonBase64,limits.json)));}catch{raw=null;}
    }
    const near=(a,b)=>Math.abs(a-b)<.001*Math.max(a,b);
    const fields=[
      {key:'frames',label:'Frames',value:g.frames+' exported cells'},
      {key:'delayMs',label:'Cell delay',value:raw&&raw.delay_ms!==undefined
        ?raw.delay_ms+' ms (raw'+(raw.fps!==undefined?' · sidecar fps '+raw.fps+')':')')
        :'≈'+rate(1000*c.secondsPerCell)+' ms (derived from '+c.timingSource+')'},
      {key:'bodyH',label:'body_h',value:g.body_h+' px standing · cell h '+g.h+' px'},
      {key:'policy',label:'Loop policy',value:p.kind+' · loop '+p.loop+' · returns '+p.returns+' · hold-last '+p.holdLast+' · end frame '+p.endFrame},
      {key:'timingSource',label:'Timing source',value:c.timingSource},
      {key:'duration',label:'Strip duration',value:rate(c.secondsPerCell*g.frames)+' s ('+g.frames+' × '+rate(c.secondsPerCell)+' s/cell)'}
    ];
    if(descriptor.format==='native-atlas'&&descriptor.atlas){
      fields.push(
        {key:'atlasLayout',label:'Atlas layout',value:'native manifest rects ('+descriptor.atlas.frameLayout.length+' rects · no equal-grid inference)'},
        {key:'atlasStates',label:'Atlas states',value:descriptor.atlas.states.map(s=>s.id+' ('+s.frames.length+'f)').join(', ')}
      );
    }
    if(meta.source_fps!==undefined)fields.push({key:'sourceFps',label:'Source rate',value:'source_fps '+meta.source_fps+(raw&&raw.fps!==undefined?' · export fps '+raw.fps:'')});
    const warnings=(raw&&Array.isArray(raw.warnings)?raw.warnings:[]).map(text=>({source:'producer',text}));
    warnings.push(...descriptor.warnings.slice(warnings.length).map(text=>({source:'adapter',text})));
    if(raw&&raw.fps!==undefined&&meta.source_fps!==undefined&&!near(raw.fps,meta.source_fps))
      warnings.push({source:'qa',text:'Export fps '+raw.fps+' differs from source_fps '+meta.source_fps+'; cells do not play at the source clip rate. Playback uses '+c.timingSource+'.'});
    if(raw&&raw.fps!==undefined&&raw.delay_ms!==undefined&&!near(raw.fps,1000/raw.delay_ms))
      warnings.push({source:'qa',text:'delay_ms '+raw.delay_ms+' implies ≈'+rate(1000/raw.delay_ms)+' fps, disagreeing with fps '+raw.fps+'. Playback uses '+c.timingSource+'.'});
    const report=[['subsampled','subsampled'],['cycle_frames','cycle_frames'],['cell_cap','cell_cap'],['body_ref','body_ref']].filter(([k])=>meta[k]!==undefined)
      .map(([k])=>({source:'metadata',text:k+' '+meta[k]}));
    if(Array.isArray(meta.sample_indices))report.push({source:'metadata',text:'sample_indices: '+meta.sample_indices.length+' retained source samples'});
    const count=warnings.filter(w=>w.source!=='metadata').length;
    const notes=report.length?report.length+' source-report note'+(report.length>1?'s':''):'';
    return {ok:true,error:null,fields,warnings:[...warnings,...report],
      summary:count?count+' warning'+(count>1?'s':'')+(notes?' · '+notes:''):(notes||'no warnings')};
  }
  function pngHeader(bytes){
    if(bytes.length<33||![137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))throw Error('Missing or corrupt PNG signature.');
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(v.getUint32(8)!==13||String.fromCharCode(...bytes.subarray(12,16))!=='IHDR')throw Error('Missing PNG IHDR.');
    const width=integer(v.getUint32(16),'PNG width'),height=integer(v.getUint32(20),'PNG height');
    if(width>Math.floor(limits.pixels/height))throw Error('PNG limit is 32000000 decoded pixels.');
    return {width,height};
  }
  const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
  function pngChunks(bytes){
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let offset=8,data=false,ended=false;
    while(offset+12<=bytes.length){
      const size=v.getUint32(offset),end=offset+8+size;
      if(end+4>bytes.length)throw Error('Truncated PNG.');
      const type=String.fromCharCode(...bytes.subarray(offset+4,offset+8));
      if(['acTL','fcTL','fdAT'].includes(type))throw Error('Animated PNG is not supported.');
      let crc=0xffffffff;for(let i=offset+4;i<end;i++)crc=crcTable[(crc^bytes[i])&255]^(crc>>>8);
      if(((crc^0xffffffff)>>>0)!==v.getUint32(end))throw Error('Corrupt PNG checksum.');
      if(type==='IDAT')data=true;
      offset=end+4;
      if(type==='IEND'){if(size!==0||offset!==bytes.length)throw Error('Invalid PNG end.');ended=true;break;}
    }
    if(!data||!ended)throw Error('Incomplete PNG.');
  }
  function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s);}
  function originalBytes(value,limit){
    if(typeof value!=='string'||!value.length||value.length>4*Math.ceil(limit/3))throw Error('Missing or oversized original strip bytes.');
    const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0));
    if(bytes.length>limit||base64(bytes)!==value)throw Error('Invalid original strip bytes.');
    return bytes;
  }
  async function decodeImage(data){const image=new Image();image.src=data;await image.decode();return {width:image.naturalWidth,height:image.naturalHeight};}
  async function stage(files,{cancelled=()=>false,decode=decodeImage}={}){
    const list=Array.from(files||[]),png=list.filter(f=>/\.png$/i.test(f.name)),json=list.filter(f=>/\.json$/i.test(f.name));
    if(json.length===1&&localName(json[0].name)&&Number.isSafeInteger(json[0].size)&&json[0].size>=1&&json[0].size<=limits.json&&typeof json[0].arrayBuffer==='function'){
      let probe=null;
      try{probe=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(await json[0].arrayBuffer())));}catch{}
      if(isRootMotionPayload(probe))throw Error('Unsupported strip field: root_motion — '+ROOT_MOTION_REASON);
    }
    if(list.length!==2||png.length!==1||json.length!==1)throw Error('Choose exactly one local PNG and one JSON sidecar.');
    if(list.some(f=>!localName(f.name)))throw Error('Use local filenames without paths or references.');
    sizes(png[0].size,json[0].size);
    const [pb,jb]=await Promise.all([png[0].arrayBuffer(),json[0].arrayBuffer()]);
    const bytes=new Uint8Array(pb),jsonBytes=new Uint8Array(jb);sizes(bytes.length,jsonBytes.length);
    if(cancelled())throw Error('Strip import cancelled.');
    const header=pngHeader(bytes),raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(jsonBytes)),descriptor=normalize(raw),g=descriptor.geometry;
    if(descriptor.format==='native-atlas'&&descriptor.atlas){
      if(raw.sheet_w!==undefined&&header.width!==raw.sheet_w)throw Error('PNG sheet width disagrees with atlas sheet_w.');
      if(raw.sheet_h!==undefined&&header.height!==raw.sheet_h)throw Error('PNG sheet height disagrees with atlas sheet_h.');
      if(descriptor.atlas.frameLayout.some(r=>r.x+r.w>header.width||r.y+r.h>header.height))throw Error('Atlas frame_layout rectangle exceeds PNG sheet dimensions.');
      if(raw.sheet_sha256&&pngDigest(bytes)!==raw.sheet_sha256)throw Error('Atlas PNG SHA256 disagrees with manifest sheet_sha256.');
    }else if(header.width!==g.frames*g.w||header.height!==g.h)throw Error('PNG must be exactly frames × w by h.');
    pngChunks(bytes);integrity(raw,bytes);
    const data='data:image/png;base64,'+base64(bytes),decoded=await decode(data);
    if(cancelled())throw Error('Strip import cancelled.');
    if(decoded.width!==header.width||decoded.height!==header.height)throw Error('Decoded PNG dimensions disagree with IHDR.');
    descriptor.originalJsonBase64=base64(jsonBytes);
    return {name:png[0].name,src:data,pendingMotion:descriptor,strip:descriptor.status==='playable'?descriptor:null};
  }
  function append(p,staged){
    const d=staged.strip||staged.pendingMotion;
    const id=crypto.randomUUID(),folder='imports/'+id,src=folder+'/strip.png',layoutSource=folder+'/layout.json';
    p.assets||={};p.assets[src]=staged.src;
    if(d&&d.status==='playable'){
      const stripSpec={id,src:'strip.png',geometry:structuredClone(d.geometry),cadence:structuredClone(d.cadence),policy:structuredClone(d.policy),metadata:structuredClone(d.metadata||{})};
      p.layouts[layoutSource]={P01:{strip:stripSpec}};
      p.media.push({id,name:staged.name,src,layoutSource,plateId:'P01',strip:structuredClone(d)});
      if(p.show&&Array.isArray(p.show.atoms)&&!p.show.atoms.length){
        const dur=Math.max(0.1,Math.min(120,+(d.geometry.frames*d.cadence.secondsPerCell).toFixed(4)));
        p.show.atoms.push({id:'clip-'+crypto.randomUUID(),label:staged.name.replace(/\.[^.]+$/,''),kind:'duo',duration_s:dur,plates_needed:1,pose_mode:'hero',strip_offset_s:0,motion:{family:'fight',beat_class:'straight'},hero:{layout_source:layoutSource,plates:['P01']},camera:{preset:'static_hold'},fx_hooks:[]});
      }
      return;
    }
    p.layouts[layoutSource]={P01:{pendingMotion:id}};
    p.media.push({id,name:staged.name,src,layoutSource,plateId:'P01',pendingMotion:structuredClone(d)});
  }
  function verifyStripBytesAndDescriptor(p,m,d,expectedStatus){
    const allowedKeys=expectedStatus==='playable'?['id','name','src','layoutSource','plateId','strip']:['id','name','src','layoutSource','plateId','pendingMotion'];
    const label=expectedStatus==='playable'?'playable strip':'pending strip';
    const data=p.assets?.[m.src];
    if(!d||typeof d!=='object'||Array.isArray(d)||!localName(m.name)||typeof m.id!=='string'||!/^[a-zA-Z0-9-]+$/.test(m.id)||m.src!=='imports/'+m.id+'/strip.png'||m.layoutSource!=='imports/'+m.id+'/layout.json'||m.plateId!=='P01'||Object.keys(m).some(k=>!allowedKeys.includes(k)))throw Error('Invalid '+label+' media or local paths.');
    if(d.adapter!==adapter||d.version!==1||d.status!==expectedStatus)throw Error('Invalid '+label+' descriptor.');
    const bytes=originalBytes(d.originalJsonBase64,limits.json);
    const raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),expected=normalize(raw);
    expected.originalJsonBase64=d.originalJsonBase64;
    if(JSON.stringify(d)!==JSON.stringify(expected))throw Error((expectedStatus==='playable'?'Playable strip':'Pending')+' descriptor disagrees with original sidecar.');
    if(typeof data!=='string'||!data.startsWith('data:image/png;base64,')||data.length>22+4*Math.ceil(limits.png/3))throw Error('Missing or oversized '+label+' PNG.');
    const png=originalBytes(data.slice(22),limits.png),header=pngHeader(png),g=d.geometry;pngChunks(png);integrity(raw,png);
    if(d.format==='native-atlas'&&d.atlas){
      if(raw.sheet_w!==undefined&&header.width!==raw.sheet_w)throw Error('Pending atlas sheet width changed.');
      if(raw.sheet_h!==undefined&&header.height!==raw.sheet_h)throw Error('Pending atlas sheet height changed.');
      if(d.atlas.frameLayout.some(r=>r.x+r.w>header.width||r.y+r.h>header.height))throw Error('Pending atlas frame_layout exceeds PNG sheet dimensions.');
      if(raw.sheet_sha256&&pngDigest(png)!==raw.sheet_sha256)throw Error('Pending atlas PNG SHA256 disagrees.');
    }else if(header.width!==g.frames*g.w||header.height!==g.h)throw Error((expectedStatus==='playable'?'Playable':'Pending')+' strip geometry changed.');
    return data;
  }
  function validateProject(p){
    const pending=p.media.filter(m=>owns(m,'pendingMotion')),playable=p.media.filter(m=>owns(m,'strip'));
    const pendingRefs=new Set(),stripRawRefs=new Set(),ids=new Set();
    const recordUniqueId=m=>{if(ids.has(m.id)||p.media.filter(x=>x.id===m.id).length!==1)throw Error('Duplicate strip asset ID.');ids.add(m.id);};
    const localPath=(value,dir='')=>{try{return decodeURIComponent(new URL(value,'https://hm.local/'+dir).pathname).slice(1);}catch{return value;}};
    for(const m of pending){
      recordUniqueId(m);
      const entry=p.layouts[m.layoutSource]?.[m.plateId];
      if(!entry||entry.pendingMotion!==m.id||Object.keys(entry).length!==1)throw Error('Invalid pending strip descriptor.');
      const data=verifyStripBytesAndDescriptor(p,m,m.pendingMotion,'pending');
      pendingRefs.add(m.src);pendingRefs.add(m.layoutSource);pendingRefs.add(data);
      for(const [key,value] of Object.entries(p.assets||{}))if(value===data)pendingRefs.add(key);
    }
    for(const m of playable){
      recordUniqueId(m);
      const entry=p.layouts[m.layoutSource]?.[m.plateId];
      if(!entry||!entry.strip||entry.strip.id!==m.id||entry.strip.src!=='strip.png')throw Error('Invalid playable strip layout.');
      const data=verifyStripBytesAndDescriptor(p,m,m.strip,'playable');
      stripRawRefs.add(m.src);stripRawRefs.add(data);
      for(const [key,value] of Object.entries(p.assets||{}))if(value===data)stripRawRefs.add(key);
    }
    function rejectUse(value,dir,refs,reason){
      if(!refs.size)return;
      if(typeof value==='string'&&(refs.has(value)||refs.has(localPath(value))||refs.has(localPath(value,dir))))throw Error(reason);
      if(value&&typeof value==='object')Object.values(value).forEach(v=>rejectUse(v,dir,refs,reason));
    }
    rejectUse(p.show,'',pendingRefs,'Pending strip is NOT PLAYABLE until SG03; it cannot be used as an image.');
    rejectUse(p.show.bg,'',stripRawRefs,'Playable strip sheet cannot be used directly as a static background image.');
    rejectUse(p.show.fg,'',stripRawRefs,'Playable strip sheet cannot be used directly as a static foreground prop.');
    rejectUse(p.show.overlays,'',stripRawRefs,'Playable strip sheet cannot be used directly as an image overlay.');
    for(const [key,layout] of Object.entries(p.layouts))for(const [plate,entry] of Object.entries(layout)){
      if(owns(entry,'pendingMotion')){
        if(!pending.some(m=>m.id===entry.pendingMotion&&m.layoutSource===key&&m.plateId===plate))throw Error('Orphan pending layout.');
        if(p.show.atoms.some(a=>a.hero?.layout_source===key&&a.hero.plates?.includes(plate)))throw Error('Pending strip is NOT PLAYABLE until SG03.');
      }else if(owns(entry,'strip')){
        if(!playable.some(m=>m.id===entry.strip.id&&m.layoutSource===key&&m.plateId===plate))throw Error('Orphan playable strip layout.');
      }else{
        rejectUse(entry,key.slice(0,key.lastIndexOf('/')+1),pendingRefs,'Pending strip is NOT PLAYABLE until SG03; it cannot be used as an image.');
        rejectUse(entry,key.slice(0,key.lastIndexOf('/')+1),stripRawRefs,'Playable strip sheet cannot be used as a still plate.');
      }
    }
    p.media.filter(m=>!m.pendingMotion&&!m.strip).forEach(m=>{
      rejectUse(m.src,'',pendingRefs,'Pending strip is NOT PLAYABLE until SG03; it cannot be used as an image.');
      rejectUse(m.src,'',stripRawRefs,'Playable strip sheet cannot be used as a still plate.');
    });
  }
  async function decodeProject(p){
    for(const m of p.media.filter(m=>m.pendingMotion||m.strip)){
      const decoded=await decodeImage(p.assets[m.src]),d=m.pendingMotion||m.strip,g=d.geometry;
      if(d.format==='native-atlas'&&d.atlas){
        if(d.atlas.frameLayout.some(r=>r.x+r.w>decoded.width||r.y+r.h>decoded.height))throw Error('Decoded pending atlas PNG dimensions disagree with manifest frame_layout.');
      }else if(decoded.width!==g.frames*g.w||decoded.height!==g.h)throw Error('Decoded strip PNG dimensions disagree with the descriptor.');
    }
  }
  root.HMStripAdapter={limits,normalize,normalizeAtlas,isNativeAtlasManifest,isAsepriteJson,buildStripQaPanel,pngHeader,stage,append,validateProject,decodeProject,ROOT_MOTION_KEYS,ROOT_MOTION_REASON,isRootMotionPayload,assertNotRootMotion};
  if(typeof module!=='undefined')module.exports=root.HMStripAdapter;
})(globalThis);

/* Import selected images, with fresh asset/layout keys, without opening the source edit. */
if(typeof window!=='undefined') window.addEventListener('DOMContentLoaded',() => {
  const S=window.HMStudio,{$,on}=S;
  let source=null,sourceLabel='',excludedPending=[],items=[],chosen=new Set(),request=0,destination='',busy=false;
  const imageData=/^data:image\/(png|jpeg|webp|gif);base64,/;
  const notice=(text,error=false)=>{$('projectMediaStatus').textContent=text;$('projectMediaStatus').classList.toggle('error',error);};
  function update(){
    $('projectMediaCount').textContent=chosen.size+' / '+items.length+' selected';
    $('importSelectedProjectImages').disabled=busy||!chosen.size;
    $('selectAllProjectImages').disabled=busy||!items.length;$('clearProjectImages').disabled=busy||!chosen.size;
    $('projectMediaGrid').querySelectorAll('input').forEach(input=>{input.checked=chosen.has(Number(input.value));input.disabled=busy;});
  }
  function candidates(p,embedded){
    HMStripAdapter.assertNotRootMotion(p);
    if(!p?.show||!Array.isArray(p.media)||!p.layouts||p.media.length>1000)throw Error('Choose a saved HTML Motion .motion.json project.');
    HMStripAdapter.validateProject(p);
    const result=[],seen=new Set(),pendingList=(p.media||[]).filter(m=>m.pendingMotion),pending=new Set(pendingList.flatMap(m=>[m.src,p.assets?.[m.src]]));
    excludedPending=pendingList.map(m=>(m.name||m.src||'pending strip')+' (pending SG-01 strip excluded)');
    function add(src,name){
      if(!src||seen.has(src)||pending.has(src)||pending.has(p.assets?.[src]))return;
      if(typeof src!=='string')throw Error('Project contains an invalid image.');
      const data=p.assets?.[src]||src;
      if(embedded&&!imageData.test(data))throw Error('This project has missing embedded images. Save it with “Save project”, then try again.');
      if(!imageData.test(data)&&(!/^(?:\/?assets\/)[a-zA-Z0-9_./-]+$/.test(data)||data.includes('..')))throw Error('Project images must be embedded or shipped with this app.');
      seen.add(src);result.push({src,name:String(name||'Image '+(result.length+1)).slice(0,100),url:imageData.test(data)?data:'/'+data.replace(/^\//,'')});
    }
    p.media.forEach(m=>add(m.src,m.name));
    const showBg=p.show.bg||{};
    if(Object.prototype.hasOwnProperty.call(showBg,'locations')&&Array.isArray(showBg.locations))showBg.locations.forEach((row,i)=>add(row&&row.src,'Location '+(i+1)));
    else for(const key of ['base','swap'])add(showBg[key],key==='base'?'Project background':'Alternate background');
    (p.show.atoms||[]).forEach((a,i)=>add(a.background?.src,'Clip '+(i+1)+' background'));
    for(const key of Object.keys(p.assets||{}))add(key,key.split('/').pop());
    if(!result.length)throw Error('No images found in this project.');
    return result;
  }
  async function showSource(promise,embedded,label){
    const version=++request;busy=true;source=null;sourceLabel=label||'Project file';excludedPending=[];items=[];chosen.clear();$('projectMediaGrid').replaceChildren();notice('Opening project images…');update();
    try{
      const p=await promise,next=candidates(p,embedded);if(version!==request)return;
      source=p;sourceLabel=label||p.show?.title||p.show?.show_id||'Project file';items=next;
      items.forEach((m,i)=>{
        const label=document.createElement('label');label.className='project-media-card';
        const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.value=i;checkbox.setAttribute('aria-label','Import '+m.name);checkbox.onchange=()=>{checkbox.checked?chosen.add(i):chosen.delete(i);update();};
        const image=document.createElement('img');image.src=m.url;image.alt=m.name;const name=document.createElement('span');name.textContent=m.name;
        label.append(checkbox,image,name);$('projectMediaGrid').append(label);
      });
      notice((p.show.title||p.show.show_id)+' · '+items.length+' images. Select the ones you want.');
    }catch(e){
      if(version===request){
        notice(e.message,true);
        if(typeof HMImportReceipt!=='undefined'&&HMImportReceipt.record){
          HMImportReceipt.record({action:'Import from project',source:sourceLabel||'Project file',status:'error',filesLanded:[],clipsLoaded:0,imagesLoaded:0,missing:[e.message],warnings:['No images imported; active project unchanged.'],replaceProject:false,undoable:false});
        }
      }
    }
    finally{if(version===request){busy=false;update();}}
  }
  function dataUrl(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});}
  async function materialize(item){
    let data=source.assets?.[item.src]||item.src;
    if(!imageData.test(data)){
      const r=await fetch(item.url);if(!r.ok)throw Error('Could not load '+item.name);const blob=await r.blob();
      if(blob.size>20*1024*1024)throw Error(item.name+' is larger than 20 MB.');data=await dataUrl(blob);
    }
    if(!imageData.test(data)||data.length>28*1024*1024)throw Error('Unsupported or oversized project image: '+item.name);
    const im=new Image();im.src=data;await im.decode();return {name:item.name,data};
  }
  on('importProjectImages',()=>{
    request++;busy=false;source=null;items=[];chosen.clear();destination=S.destinationToken();
    $('projectMediaSource').value='';$('projectMediaGrid').replaceChildren();notice('Open a saved .motion.json file or choose a sample.');update();$('projectMediaDialog').showModal();
  });
  $('projectMediaDialog').addEventListener('close',()=>{request++;busy=false;});
  on('chooseMediaProject',()=>$('projectMediaInput').click());
  $('projectMediaInput').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    $('projectMediaSource').value='';
    await showSource((async()=>{if(f.size>100*1024*1024)throw Error('Project exceeds the 100 MB import limit.');return JSON.parse(await f.text());})(),true,f.name);e.target.value='';
  };
  $('projectMediaSource').onchange=()=>{const id=$('projectMediaSource').value;if(id)void showSource(S.builtIn(id),false,'Built-in sample: '+id);};
  on('selectAllProjectImages',()=>{chosen=new Set(items.map((_,i)=>i));update();});
  on('clearProjectImages',()=>{chosen.clear();update();});
  on('importSelectedProjectImages',async()=>{
    if(busy||!chosen.size)return;
    const version=request;busy=true;notice('Importing selected images…');update();
    try{
      const imported=[];let size=0;
      for(const index of chosen){const m=await materialize(items[index]);size+=m.data.length;if(size>140*1024*1024)throw Error('Import fewer images at once (100 MB limit).');imported.push(m);}
      if(version!==request)return;
      const current=S.destinationToken();
      if(current.revision!==destination.revision||current.request!==destination.request)throw Error('The destination project changed. Open the importer again.');
      const folder='imports/'+crypto.randomUUID(),layoutSource=folder+'/layout.json';
      S.editProject(p=>{
        const layout={};p.assets||={};
        imported.forEach((m,i)=>{
          const id='P'+String(i+1).padStart(3,'0'),ext=m.data.match(imageData)[1].replace('jpeg','jpg'),filename=id+'.'+ext,src=folder+'/'+filename;
          p.assets[src]=m.data;layout[id]={full:filename};p.media.push({id:crypto.randomUUID(),name:m.name,src,layoutSource,plateId:id});
        });p.layouts[layoutSource]=layout;
      });
      $('projectMediaDialog').close();S.status('Imported '+imported.length+' images into the library. Use + to add a clip or choose one as a background.');
      if(typeof HMImportReceipt!=='undefined'&&HMImportReceipt.record){
        HMImportReceipt.record({action:'Import from project',source:sourceLabel||'Project file',status:excludedPending.length?'partial':'ok',filesLanded:imported.map(m=>m.name),clipsLoaded:0,imagesLoaded:imported.length,missing:excludedPending,warnings:['Imported into media library without altering timeline clips.'],replaceProject:false,undoable:true});
      }
    }catch(e){
      notice(e.message,true);
      if(typeof HMImportReceipt!=='undefined'&&HMImportReceipt.record){
        HMImportReceipt.record({action:'Import from project',source:sourceLabel||'Project file',status:'error',filesLanded:[],clipsLoaded:0,imagesLoaded:0,missing:[e.message],warnings:['No images imported; active project unchanged.'],replaceProject:false,undoable:false});
      }
    }
    finally{if(version===request){busy=false;update();}}
  });
  // A separate pair picker stages without touching the destination or its history.
  let stripRequest=0,stagedStrip=null,stagedFiles=[],stripDestination=null,stripCommitting=false;
  const stripNotice=(message,error=false)=>{$('stripStatus').textContent=message;$('stripStatus').classList.toggle('error',error);};
  // Structured HM-PF-30 QA rows. Render-only: the model is HMStripAdapter.buildStripQaPanel.
  // Warning text is a span so existing dialog harnesses without createTextNode stay fail-closed.
  function renderStripQa(panel){
    const box=$('stripQaPanel');box.hidden=false;
    const fields=$('stripQaFields'),list=$('stripQaWarnings'),errorNote=$('stripQaError');
    fields.replaceChildren();list.replaceChildren();list.hidden=true;errorNote.hidden=true;errorNote.textContent='';
    if(!panel||!panel.ok){
      $('stripQaSummary').textContent='failed · commit disabled';
      errorNote.hidden=false;errorNote.textContent=(panel&&panel.error)||'Strip did not stage; nothing will be saved.';
      return;
    }
    $('stripQaSummary').textContent=panel.summary;
    for(const f of panel.fields){
      const row=document.createElement('div');row.className='strip-qa-row';
      const dt=document.createElement('dt');dt.textContent=f.label;
      const dd=document.createElement('dd');dd.textContent=f.value;
      row.append(dt,dd);fields.append(row);
    }
    list.hidden=!panel.warnings.length;
    for(const w of panel.warnings){
      const li=document.createElement('li');li.setAttribute('data-source',w.source);
      const badge=document.createElement('span');badge.className='strip-qa-source';badge.textContent=w.source==='metadata'?'SOURCE REPORT':w.source.toUpperCase();
      const note=document.createElement('span');note.className='strip-qa-text';note.textContent=w.text;
      li.append(badge,note);list.append(li);
    }
  }
  function hideStripQa(){
    $('stripQaPanel').hidden=true;$('stripQaFields').replaceChildren();$('stripQaWarnings').replaceChildren();
    $('stripQaWarnings').hidden=true;$('stripQaError').hidden=true;$('stripQaSummary').textContent='not staged';
  }
  on('importStrip',()=>{
    if(stripCommitting)return;
    stripRequest++;stagedStrip=null;stripDestination=S.destinationToken();
    $('stripInput').value='';$('commitStrip').disabled=true;hideStripQa();
    stripNotice('One PNG ≤33554432 bytes + JSON ≤262144 bytes; ≤32000000 pixels, ≤1024 cells. Body strips only. Unsupported metadata is rejected.');
    $('stripDialog').showModal();
  });
  $('stripDialog').addEventListener('cancel',e=>{if(stripCommitting)e.preventDefault();});
  $('stripDialog').addEventListener('close',()=>{stripRequest++;stagedStrip=null;stagedFiles=[];hideStripQa();});
  $('stripInput').onchange=async e=>{
    if(stripCommitting)return;
    const rawFiles=Array.from(e.target.files||[]).map(f=>f.name).filter(Boolean);
    const version=++stripRequest;stagedStrip=null;stagedFiles=[];$('commitStrip').disabled=true;hideStripQa();stripNotice('Validating local pair…');
    try{
      const next=await HMStripAdapter.stage(e.target.files,{cancelled:()=>version!==stripRequest});
      if(version!==stripRequest)return;
      stagedStrip=next;stagedFiles=rawFiles;const d=next.strip||next.pendingMotion,g=d.geometry,isPlayable=d.status==='playable';
      const panel=HMStripAdapter.buildStripQaPanel(d);renderStripQa(panel);
      const atlasNote=d.format==='native-atlas'&&d.atlas?(d.atlas.states.length+' states · '+d.atlas.frameLayout.length+' manifest rects · '):'';
      const statusCopy=isPlayable
        ? 'PLAYABLE on shared renderAt sampler. Original PNG + JSON bytes will be saved.'
        : 'PENDING, NOT PLAYABLE until SG03. Original PNG + JSON bytes will be saved; no motion quality or rights approval is implied.';
      stripNotice(next.name+' · '+atlasNote+g.frames+' exported cells · '+d.cadence.secondsPerCell+' s/cell ('+d.cadence.timingSource+') · '+d.policy.kind+' · body_h '+g.body_h+' (standing reference), cell h '+g.h+'. '+JSON.stringify(d.metadata)+' '+d.warnings.join(' ')+' '+statusCopy);
      if($('commitStrip').textContent!==undefined)$('commitStrip').textContent=isPlayable?'Import playable strip':'Save pending atlas';
      $('commitStrip').disabled=!panel.ok;
    }catch(e){
      if(version===stripRequest){
        stripNotice(e.message,true);renderStripQa({ok:false,error:e.message});
        if(rawFiles.length&&typeof HMImportReceipt!=='undefined'&&HMImportReceipt.record){
          HMImportReceipt.record({action:'Import motion strip',source:rawFiles.join(' + '),status:'error',filesLanded:[],clipsLoaded:0,imagesLoaded:0,missing:[e.message],warnings:['Strip was not staged; active project unchanged.'],replaceProject:false,undoable:false});
        }
      }
    }
  };
  on('commitStrip',async()=>{
    if(!stagedStrip||stripCommitting)return;
    const staged=stagedStrip,files=stagedFiles.slice(),d=staged.strip||staged.pendingMotion,isPlayable=d&&d.status==='playable';stripRequest++;
    stripCommitting=true;$('stripFields').disabled=true;stripNotice('Saving strip… Cancellation is disabled until the storage transaction finishes.');
    try{
      await S.commitCandidate(stripDestination,p=>HMStripAdapter.append(p,staged));
      $('stripDialog').close();
      S.status(isPlayable
        ? 'Playable motion strip imported. Use + in Media to add a clip or play on the timeline.'
        : 'Pending atlas saved with original bytes. NOT PLAYABLE until SG03.');
      if(typeof HMImportReceipt!=='undefined'&&HMImportReceipt.record){
        HMImportReceipt.record({action:isPlayable?'Import motion strip':'Import pending strip',source:staged.name,status:isPlayable?'ok':'pending',filesLanded:files.length?files:[staged.name],clipsLoaded:isPlayable&&!(S.project&&S.project.show&&S.project.show.atoms&&S.project.show.atoms.length)?1:0,imagesLoaded:1,missing:isPlayable?[]:['Playable atlas states unavailable until SG-03'],warnings:(isPlayable?['Playable one-state strip ready on shared renderAt sampler.']:['PENDING, NOT PLAYABLE until SG03; saved original PNG + JSON bytes only.']).concat((d&&d.warnings)||[]),replaceProject:false,undoable:true});
      }
    }catch(e){stripNotice('Strip was not imported: '+e.message,true);}
    finally{stripCommitting=false;$('stripFields').disabled=false;}
  });
},{once:true});
