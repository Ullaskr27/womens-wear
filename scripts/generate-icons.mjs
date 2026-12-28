import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(size, renderPixel) {
  const rowSize = size * 4 + 1;
  const raw = Buffer.alloc(rowSize * size);
  for (let y = 0; y < size; y++) {
    raw[y * rowSize] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = renderPixel(x, y, size);
      const offset = y * rowSize + 1 + x * 4;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      raw[offset + 3] = a;
    }
  }
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = ((px - x1) * dx + (py - y1) * dy) / (lenSq || 1);
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function renderBrandIcon(x, y, size, maskable = false) {
  const nx = x / size;
  const ny = y / size;

  // Burgundy background #722F37
  let r = 114, g = 47, b = 55, a = 255;

  // Rounded corner clipping for non-maskable icons
  if (!maskable) {
    const rad = 0.18;
    const cx = nx < rad ? rad : nx > 1 - rad ? 1 - rad : nx;
    const cy = ny < rad ? rad : ny > 1 - rad ? 1 - rad : ny;
    const d = Math.hypot(nx - cx, ny - cy);
    if (d > rad) return [0, 0, 0, 0];
  }

  // Champagne gold frame #C6A75E (inside safe zone)
  const pad = maskable ? 0.16 : 0.08;
  const strokeW = 0.012;
  const inOuterFrame = nx >= pad && nx <= 1 - pad && ny >= pad && ny <= 1 - pad;
  const inInnerFrame = nx >= pad + strokeW && nx <= 1 - pad - strokeW && ny >= pad + strokeW && ny <= 1 - pad - strokeW;
  if (inOuterFrame && !inInnerFrame) {
    r = 198; g = 167; b = 94;
  }

  // Crisp ivory W monogram
  const scale = maskable ? 0.72 : 1;
  const tx = (px) => 0.5 + (px - 0.5) * scale;
  const ty = (py) => 0.5 + (py - 0.5) * scale;
  const thick = 0.032 * scale;
  const segments = [
    [tx(0.24), ty(0.36), tx(0.34), ty(0.66)],
    [tx(0.34), ty(0.66), tx(0.42), ty(0.44)],
    [tx(0.42), ty(0.44), tx(0.50), ty(0.66)],
    [tx(0.50), ty(0.66), tx(0.58), ty(0.44)],
    [tx(0.58), ty(0.44), tx(0.66), ty(0.66)],
    [tx(0.66), ty(0.66), tx(0.76), ty(0.36)],
  ];
  for (const [x1, y1, x2, y2] of segments) {
    if (distToSegment(nx, ny, x1, y1, x2, y2) <= thick) {
      return [255, 253, 247, 255];
    }
  }

  // Top gold bindi dot
  if (Math.hypot(nx - 0.5, ny - ty(0.27)) <= 0.025 * scale) {
    return [198, 167, 94, 255];
  }

  // Bottom gold accent line
  if (distToSegment(nx, ny, tx(0.41), ty(0.74), tx(0.59), ty(0.74)) <= 0.01 * scale) {
    return [198, 167, 94, 255];
  }

  return [r, g, b, a];
}

const outDir = path.resolve('public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), encodePNG(192, (x, y, s) => renderBrandIcon(x, y, s, false)));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), encodePNG(512, (x, y, s) => renderBrandIcon(x, y, s, false)));
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), encodePNG(512, (x, y, s) => renderBrandIcon(x, y, s, true)));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), encodePNG(180, (x, y, s) => renderBrandIcon(x, y, s, true)));
console.log('Generated PWA PNG icons in /public');
