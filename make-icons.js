/* Generates the PWA icons with no dependencies: node make-icons.js */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BG = [246, 243, 237];
const INK = [28, 25, 21];
const CREAM = [251, 248, 242];

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let c = -1;
  for (let i = 0; i < buf.length; i += 1) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crc]);
}

function encodePNG(size, pixels) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function inRoundedRect(px, py, cx, cy, half, radius) {
  const dx = Math.abs(px - cx);
  const dy = Math.abs(py - cy);
  if (dx > half || dy > half) return false;
  if (dx <= half - radius || dy <= half - radius) return true;
  const ox = dx - (half - radius);
  const oy = dy - (half - radius);
  return ox * ox + oy * oy <= radius * radius;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const len = vx * vx + vy * vy || 1;
  let t = (wx * vx + wy * vy) / len;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return Math.hypot(px - cx, py - cy);
}

function drawIcon(size, maskable) {
  const pixels = Buffer.alloc(size * size * 4);
  const S = (v) => v * size;
  const aa = 3; // supersampling grid

  const squareHalf = maskable ? S(0.30) : S(0.335);
  const squareRadius = S(maskable ? 0.09 : 0.098);
  const stroke = S(0.047);
  const points = [S(0.345), S(0.515), S(0.455), S(0.632), S(0.675), S(0.372)];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < aa; sy += 1) {
        for (let sx = 0; sx < aa; sx += 1) {
          const px = x + (sx + 0.5) / aa;
          const py = y + (sy + 0.5) / aa;
          let color = maskable ? INK : BG;
          if (!maskable && inRoundedRect(px, py, S(0.5), S(0.5), squareHalf, squareRadius)) color = INK;
          if (maskable || color === INK) {
            const d1 = distToSegment(px, py, points[0], points[1], points[2], points[3]);
            const d2 = distToSegment(px, py, points[2], points[3], points[4], points[5]);
            if (Math.min(d1, d2) <= stroke) color = CREAM;
          }
          r += color[0];
          g += color[1];
          b += color[2];
        }
      }
      const n = aa * aa;
      const i = (y * size + x) * 4;
      pixels[i] = Math.round(r / n);
      pixels[i + 1] = Math.round(g / n);
      pixels[i + 2] = Math.round(b / n);
      pixels[i + 3] = 255;
    }
  }
  return encodePNG(size, pixels);
}

const outDir = path.join(__dirname, 'icons');
fs.mkdirSync(outDir, { recursive: true });

const jobs = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['apple-touch-icon.png', 180, false],
  ['icon-512-maskable.png', 512, true]
];

jobs.forEach(([name, size, maskable]) => {
  fs.writeFileSync(path.join(outDir, name), drawIcon(size, maskable));
  console.log('wrote icons/' + name + ' (' + size + 'x' + size + ')');
});
