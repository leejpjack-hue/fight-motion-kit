#!/usr/bin/env node
/* HM-AI-03 — Pure-Node local PNG cutout slicer & white-backdrop alpha-keyer.
 * Zero network calls, zero external npm dependencies, zero Playwright binary requirement.
 * Slices 2x2 / 1xN white-backdrop sheets or isolated props -> edge-connected + optional
 * enclosed-hole #FFFFFF alpha keying -> tight auto-trimmed RGBA PNGs + manifest.json. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function decodePng(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Input is not a valid PNG file.');
  }
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  let palette = null, trns = null;
  const idatChunks = [];
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    offset += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (data[10] !== 0 || data[11] !== 0 || data[12] !== 0) {
        throw new Error('Interlaced or non-standard PNG compression is unsupported.');
      }
      if (bitDepth !== 8) throw new Error('Only 8-bit PNG inputs are supported (got ' + bitDepth + '-bit).');
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  if (!width || !height || !idatChunks.length) throw new Error('Incomplete PNG stream.');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error('Unsupported PNG colorType: ' + colorType);

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * channels;
  const recon = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowStart = y * (stride + 1) + 1;
    const outStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowStart + x];
      const a = x >= channels ? recon[outStart + x - channels] : 0;
      const b = y > 0 ? recon[outStart - stride + x] : 0;
      const c = (x >= channels && y > 0) ? recon[outStart - stride + x - channels] : 0;
      let px;
      if (filter === 0) px = val;
      else if (filter === 1) px = (val + a) & 0xff;
      else if (filter === 2) px = (val + b) & 0xff;
      else if (filter === 3) px = (val + ((a + b) >>> 1)) & 0xff;
      else if (filter === 4) px = (val + paeth(a, b, c)) & 0xff;
      else throw new Error('Unsupported PNG filter: ' + filter);
      recon[outStart + x] = px;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4;
      const src = y * stride + x * channels;
      if (colorType === 6) {
        rgba[dst] = recon[src]; rgba[dst + 1] = recon[src + 1]; rgba[dst + 2] = recon[src + 2]; rgba[dst + 3] = recon[src + 3];
      } else if (colorType === 2) {
        rgba[dst] = recon[src]; rgba[dst + 1] = recon[src + 1]; rgba[dst + 2] = recon[src + 2]; rgba[dst + 3] = 255;
      } else if (colorType === 0) {
        rgba[dst] = rgba[dst + 1] = rgba[dst + 2] = recon[src]; rgba[dst + 3] = 255;
      } else if (colorType === 4) {
        rgba[dst] = rgba[dst + 1] = rgba[dst + 2] = recon[src]; rgba[dst + 3] = recon[src + 1];
      } else if (colorType === 3) {
        if (!palette) throw new Error('Indexed PNG missing PLTE chunk.');
        const idx = recon[src];
        rgba[dst] = palette[idx * 3] || 0;
        rgba[dst + 1] = palette[idx * 3 + 1] || 0;
        rgba[dst + 2] = palette[idx * 3 + 2] || 0;
        rgba[dst + 3] = (trns && idx < trns.length) ? trns[idx] : 255;
      }
    }
  }
  return { width, height, rgba };
}

function encodePngRgba(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    const srcOff = y * stride;
    raw.set(rgba.subarray(srcOff, srcOff + stride), y * (stride + 1) + 1);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function cropRgba(img, x0, y0, w, h) {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const srcStart = ((y0 + y) * img.width + x0) * 4;
    out.set(img.rgba.subarray(srcStart, srcStart + w * 4), y * w * 4);
  }
  return { width: w, height: h, rgba: out };
}

function isNearWhite(rgba, idx, threshold, maxChroma) {
  const a = rgba[idx + 3];
  if (a === 0) return true;
  const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
  const minC = Math.min(r, g, b);
  const maxC = Math.max(r, g, b);
  return minC >= threshold && (maxC - minC) <= maxChroma;
}

function keyWhiteBackdrop(cell, opts) {
  const { width, height, rgba } = cell;
  const threshold = Number.isFinite(+opts.threshold) ? +opts.threshold : 240;
  const maxChroma = Number.isFinite(+opts.maxChroma) ? +opts.maxChroma : 22;
  const removeHoles = Boolean(opts.removeHoles);
  const minHolePx = Number.isFinite(+opts.minHolePx) ? +opts.minHolePx : 16;

  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0, tail = 0;

  const tryPush = (p) => {
    if (visited[p]) return;
    if (!isNearWhite(rgba, p * 4, threshold, maxChroma)) return;
    visited[p] = 1;
    queue[tail++] = p;
  };

  for (let x = 0; x < width; x++) {
    tryPush(x);
    tryPush((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    tryPush(y * width);
    tryPush(y * width + (width - 1));
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;
    rgba[p * 4 + 3] = 0;
    if (x > 0) tryPush(p - 1);
    if (x + 1 < width) tryPush(p + 1);
    if (y > 0) tryPush(p - width);
    if (y + 1 < height) tryPush(p + width);
  }

  if (removeHoles) {
    const seenHole = new Uint8Array(total);
    const comp = new Int32Array(total);
    for (let start = 0; start < total; start++) {
      if (visited[start] || seenHole[start]) continue;
      if (!isNearWhite(rgba, start * 4, threshold, maxChroma)) continue;
      let cHead = 0, cTail = 0;
      seenHole[start] = 1;
      comp[cTail++] = start;
      while (cHead < cTail) {
        const p = comp[cHead++];
        const x = p % width;
        const y = (p - x) / width;
        const neighbors = [];
        if (x > 0) neighbors.push(p - 1);
        if (x + 1 < width) neighbors.push(p + 1);
        if (y > 0) neighbors.push(p - width);
        if (y + 1 < height) neighbors.push(p + width);
        for (const nb of neighbors) {
          if (visited[nb] || seenHole[nb]) continue;
          if (!isNearWhite(rgba, nb * 4, threshold, maxChroma)) continue;
          seenHole[nb] = 1;
          comp[cTail++] = nb;
        }
      }
      if (cTail >= minHolePx) {
        for (let k = 0; k < cTail; k++) rgba[comp[k] * 4 + 3] = 0;
      }
    }
  }
  return cell;
}

function trimTransparent(cell, padPx) {
  const { width, height, rgba } = cell;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    throw new Error('Cutout became completely empty after alpha keying.');
  }
  const pad = Math.max(0, Math.floor(+padPx || 0));
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(width - 1, maxX + pad);
  const y1 = Math.min(height - 1, maxY + pad);
  const trimmed = cropRgba(cell, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  let minAlpha = 255, maxAlpha = 0;
  for (let i = 3; i < trimmed.rgba.length; i += 4) {
    const a = trimmed.rgba[i];
    if (a < minAlpha) minAlpha = a;
    if (a > maxAlpha) maxAlpha = a;
  }
  return { trimmed, trimBox: { x: x0, y: y0, w: trimmed.width, h: trimmed.height }, minAlpha, maxAlpha };
}

function processSpec(spec, outDir, baseDir) {
  const items = Array.isArray(spec && spec.sheets) ? spec.sheets : [];
  if (!items.length) throw new Error('Spec must contain a non-empty "sheets" array.');
  fs.mkdirSync(outDir, { recursive: true });
  const manifestEntries = [];

  for (const sheet of items) {
    const srcPath = path.isAbsolute(sheet.src) ? sheet.src : path.resolve(baseDir, sheet.src);
    const decoded = decodePng(fs.readFileSync(srcPath));
    const cols = Math.max(1, Math.floor(+sheet.cols || 1));
    const rows = Math.max(1, Math.floor(+sheet.rows || 1));
    const cellW = Math.floor(decoded.width / cols);
    const cellH = Math.floor(decoded.height / rows);
    if (!cellW || !cellH) throw new Error('Invalid grid dimensions for ' + sheet.src);

    const names = Array.isArray(sheet.names) ? sheet.names : [];
    const prefix = String(sheet.prefix || path.basename(srcPath, path.extname(srcPath)));
    const padPx = sheet.padPx != null ? Number(sheet.padPx) : 1;
    const stageFloorY = Number.isFinite(+sheet.floorY) ? +sheet.floorY : 684;
    const stageCenterX = Number.isFinite(+sheet.centerX) ? +sheet.centerX : 640;
    const targetH = Number.isFinite(+sheet.targetH) ? +sheet.targetH : 460;

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const id = names[idx] || (cols * rows === 1 ? prefix : `${prefix}_${String(idx + 1).padStart(2, '0')}`);
        idx++;
        const cell = cropRgba(decoded, c * cellW, r * cellH, cellW, cellH);
        keyWhiteBackdrop(cell, {
          threshold: sheet.threshold ?? spec.threshold ?? 240,
          maxChroma: sheet.maxChroma ?? spec.maxChroma ?? 22,
          removeHoles: sheet.removeHoles ?? spec.removeHoles ?? false,
          minHolePx: sheet.minHolePx ?? spec.minHolePx ?? 16,
        });
        const { trimmed, trimBox, minAlpha, maxAlpha } = trimTransparent(cell, padPx);
        if (minAlpha !== 0 || maxAlpha !== 255) {
          throw new Error(`Cutout "${id}" failed alpha verification (minAlpha=${minAlpha}, maxAlpha=${maxAlpha}). Ensure white backdrop and opaque subject.`);
        }
        const fileName = `${id}.png`;
        const outFile = path.join(outDir, fileName);
        fs.writeFileSync(outFile, encodePngRgba(trimmed.width, trimmed.height, trimmed.rgba));

        const scale = targetH / Math.max(1, trimmed.height);
        const drawW = Math.round(trimmed.width * scale);
        const drawH = Math.round(trimmed.height * scale);
        const drawX = Math.round(stageCenterX - drawW / 2);
        const drawY = Math.round(stageFloorY - drawH);

        manifestEntries.push({
          id,
          file: fileName,
          w: trimmed.width,
          h: trimmed.height,
          trimBox,
          minAlpha,
          maxAlpha,
          layoutPart: { src: fileName, x: drawX, y: drawY, w: drawW, h: drawH },
        });
      }
    }
  }

  const manifest = {
    version: 1,
    count: manifestEntries.length,
    cutouts: manifestEntries,
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '--remove-holes') { args.removeHoles = true; continue; }
    if (tok === '--help' || tok === '-h') { args.help = true; continue; }
    if (!tok.startsWith('--') || argv[i + 1] == null) throw new Error('Invalid argument: ' + tok);
    args[tok.slice(2)] = argv[++i];
  }
  return args;
}

function main(argv) {
  const args = parseArgs(argv);
  const outArg = args['out-dir'] || args.out;
  if (args.help || !outArg || (!args.spec && !args.in)) {
    process.stdout.write([
      'Usage:',
      '  node prep-cutouts.cjs --spec <spec.json> --out-dir <dir>',
      '  node prep-cutouts.cjs --in <sheet.png> --out-dir <dir> [--cols 2] [--rows 2] [--prefix name] [--pad 1] [--threshold 240] [--remove-holes] [--min-hole-px 16]',
    ].join('\n') + '\n');
    if (!args.help) process.exit(1);
    return null;
  }
  const outDir = path.resolve(outArg);
  let spec, baseDir;
  if (args.spec) {
    const specPath = path.resolve(args.spec);
    spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
    baseDir = path.dirname(specPath);
  } else {
    const inPath = path.resolve(args.in);
    baseDir = path.dirname(inPath);
    spec = {
      sheets: [{
        src: inPath,
        cols: Number(args.cols || 1),
        rows: Number(args.rows || 1),
        ...(args.prefix ? { prefix: args.prefix } : {}),
        ...(args.pad != null ? { padPx: Number(args.pad) } : {}),
        threshold: args.threshold != null ? Number(args.threshold) : 240,
        removeHoles: Boolean(args.removeHoles),
        ...(args['min-hole-px'] != null ? { minHolePx: Number(args['min-hole-px']) } : {}),
      }],
    };
  }
  const manifest = processSpec(spec, outDir, baseDir);
  process.stdout.write(JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    process.stderr.write('prep-cutouts: ' + (err && err.message ? err.message : String(err)) + '\n');
    process.exit(1);
  }
}

module.exports = { decodePng, encodePngRgba, keyWhiteBackdrop, trimTransparent, processSpec, main };
