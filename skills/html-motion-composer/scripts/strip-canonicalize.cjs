'use strict';

const fs = require('node:fs');
const path = require('node:path');

function buildSidecarFromStrip(strip, header) {
  if (strip && typeof strip.originalJsonBase64 === 'string' && strip.originalJsonBase64.length) {
    return Buffer.from(strip.originalJsonBase64, 'base64');
  }
  const g = (strip && strip.geometry) || strip || {};
  const frames = (Number.isInteger(g.frames) && g.frames > 0)
    ? g.frames
    : ((Number.isInteger(g.frame_count) && g.frame_count > 0) ? g.frame_count : 1);
  const w = (Number.isInteger(g.w) && g.w > 0)
    ? g.w
    : ((Number.isInteger(g.frame_width) && g.frame_width > 0) ? g.frame_width : Math.floor(header.width / frames));
  const h = (Number.isInteger(g.h) && g.h > 0)
    ? g.h
    : ((Number.isInteger(g.frame_height) && g.frame_height > 0) ? g.frame_height : header.height);
  const body_h = Number.isInteger(g.body_h) && g.body_h > 0 ? Math.min(g.body_h, h) : h;
  const spc = strip && strip.cadence && Number(strip.cadence.secondsPerCell);
  const cadFps = strip && strip.cadence && Number(strip.cadence.fps);
  const rawFps = spc > 0 ? +(1 / spc).toFixed(6)
    : (cadFps > 0 ? cadFps : (Number(strip && strip.fps) > 0 ? Number(strip.fps) : 12));
  const pol = (strip && strip.policy) || {};
  const rawKind = pol.kind || (strip && strip.kind) || (pol.returns ? 'once-return' : (pol.loop === false ? 'once' : 'repeat'));
  const kind = ['periodic', 'repeat', 'loop', 'once', 'once-return', 'one-shot'].includes(rawKind) ? rawKind : 'repeat';
  const sidecar = { frames, w, h, body_h, fps: rawFps, kind };
  const meta = (strip && strip.metadata) || {};
  if (typeof meta.smoothing === 'boolean') sidecar.smoothing = meta.smoothing;
  if (Number.isFinite(meta.stage_x)) sidecar.stage_x = meta.stage_x;
  if (Number.isFinite(meta.stage_y)) sidecar.stage_y = meta.stage_y;
  if (meta.body_ref !== undefined) sidecar.body_ref = meta.body_ref;
  if (meta.source_fps !== undefined) sidecar.source_fps = meta.source_fps;
  if (meta.foot_anchor !== undefined) sidecar.foot_anchor = meta.foot_anchor;
  if (meta.foot_x !== undefined) sidecar.foot_x = meta.foot_x;
  return Buffer.from(JSON.stringify(sidecar), 'utf8');
}

function bytesFromDataUri(uri) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/i.exec(String(uri || '').trim());
  if (!m) throw new Error('Playable strip data URI must be a base64 PNG.');
  return Buffer.from(m[1], 'base64');
}

function makeVirtualFile(name, buf) {
  const arr = Uint8Array.from(buf);
  return {
    name,
    size: arr.byteLength,
    arrayBuffer: async () => arr.buffer.slice(arr.byteOffset, arr.byteOffset + arr.byteLength),
  };
}

/**
 * Canonicalize any layout entries bearing `entry.strip` through HMStripAdapter
 * (`imports/<id>/strip.png` + `imports/<id>/layout.json` + signed `media[].strip`)
 * so portable .motion.json and standalone HTML reopen cleanly in /ui/.
 */
async function canonicalizeStripLayouts({ repo, show, layouts, media, assets, resolveDiskPath }) {
  const entries = [];
  for (const [layoutKey, layout] of Object.entries(layouts || {})) {
    if (!layout || typeof layout !== 'object') continue;
    for (const [plateId, entry] of Object.entries(layout)) {
      if (entry && entry.strip && typeof entry.strip === 'object') {
        entries.push({ layoutKey, plateId, entry });
      }
    }
  }
  if (!entries.length) return { converted: 0 };

  const HMStripAdapter = require(path.join(repo, 'public/ui/project-media.js'));
  let converted = 0;

  for (const { layoutKey, plateId, entry } of entries) {
    const strip = entry.strip;
    const isAlreadyCanonical =
      /^imports\/[a-zA-Z0-9-]+\/layout\.json$/.test(layoutKey) &&
      plateId === 'P01' &&
      strip.src === 'strip.png' &&
      media.some((m) => m && m.id === strip.id && m.strip && m.layoutSource === layoutKey && m.plateId === 'P01');
    if (isAlreadyCanonical) continue;

    const dir = path.posix.dirname(layoutKey);
    const rawSrc = strip.src;
    if (!rawSrc || typeof rawSrc !== 'string') {
      throw new Error('Playable strip layout ' + layoutKey + '#' + plateId + ' is missing strip.src.');
    }

    let pngBytes;
    if (/^data:image\//i.test(rawSrc)) {
      pngBytes = bytesFromDataUri(rawSrc);
    } else {
      const joined = rawSrc.startsWith('assets/') || rawSrc.startsWith('imports/') || rawSrc.startsWith('/')
        ? rawSrc.replace(/^\/+/, '')
        : path.posix.join(dir, rawSrc);
      const existingData = (assets && (assets[joined] || assets[rawSrc])) || '';
      if (existingData) {
        pngBytes = bytesFromDataUri(existingData);
      } else {
        const disk = resolveDiskPath(joined) || resolveDiskPath(rawSrc);
        if (!disk || !fs.existsSync(disk)) {
          throw new Error('Missing playable strip PNG: ' + joined);
        }
        pngBytes = fs.readFileSync(disk);
      }
    }

    const header = HMStripAdapter.pngHeader(new Uint8Array(pngBytes));
    const jsonBytes = buildSidecarFromStrip(strip, header);
    const baseName = String(plateId || 'strip').replace(/[^a-zA-Z0-9._-]+/g, '-') + '.png';
    const staged = await HMStripAdapter.stage(
      [makeVirtualFile(baseName, pngBytes), makeVirtualFile('sidecar.json', jsonBytes)],
      { decode: async () => header }
    );

    const tempProject = { show: { atoms: [{}] }, layouts, media, assets };
    HMStripAdapter.append(tempProject, staged);
    const canonMedia = media[media.length - 1];
    if (!canonMedia || !canonMedia.layoutSource) {
      throw new Error('Failed to stage canonical playable strip for ' + plateId);
    }

    // Rewrite atoms referencing the non-canonical strip entry to the canonical imports/<id>/layout.json#P01
    for (const atom of (show && show.atoms) || []) {
      if (!atom || !atom.hero) continue;
      if (atom.hero.layout_source === layoutKey && Array.isArray(atom.hero.plates) && atom.hero.plates.includes(plateId)) {
        atom.hero.layout_source = canonMedia.layoutSource;
        atom.hero.plates = atom.hero.plates.map((p) => (p === plateId ? 'P01' : p));
      }
    }

    // Remove stale non-canonical layout & media entries so validateProject sees zero orphan strip layouts
    delete layouts[layoutKey][plateId];
    if (!Object.keys(layouts[layoutKey]).length) delete layouts[layoutKey];
    for (let i = media.length - 2; i >= 0; i--) {
      if (media[i] && media[i].layoutSource === layoutKey && media[i].plateId === plateId && !media[i].strip) {
        media.splice(i, 1);
      }
    }
    converted++;
  }

  HMStripAdapter.validateProject({ show, layouts, media, assets });
  return { converted };
}

module.exports = { canonicalizeStripLayouts, buildSidecarFromStrip };
