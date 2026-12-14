/* Generates the PWA icons with no dependencies: node make-icons.js
   Both the web icons and the native icons (scripts/make-native-icons.js)
   are drawn from the same vector code below. */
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

/* RGBA by default. Set opaque=true for RGB (no alpha), which iOS app icons need. */
function encodePNG(size, pixels, opaque) {
  const bpp = opaque ? 3 : 4;
  const raw = Buffer.alloc((size * bpp + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * bpp + 1);
    raw[rowStart] = 0;
    if (opaque) {
      for (let x = 0; x < size; x += 1) {
        const src = (y * size + x) * 4;
        const dst = rowStart + 1 + x * 3;
        raw[dst] = pixels[src];
        raw[dst + 1] = pixels[src + 1];
        raw[dst + 2] = pixels[src + 2];
      }
    } else {
      pixels.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;             // bit depth
  ihdr[9] = opaque ? 2 : 6; // RGB or RGBA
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

/* Shared check-mark geometry (relative to the icon size). */
function checkGeometry(S) {
  const stroke = S(0.047);
  const points = [S(0.345), S(0.515), S(0.455), S(0.632), S(0.675), S(0.372)];
  return { stroke, points };
}

/* mode: 'standard' (PWA icon), 'maskable' (full ink square), 'round' (legacy round),
   'foreground' (Android adaptive icon foreground: transparent, cream check only). */
function renderIconPixels(size, mode) {
  const pixels = Buffer.alloc(size * size * 4);
  const S = (v) => v * size;
  const aa = 3; // supersampling grid
  const { stroke, points } = checkGeometry(S);
  const maskable = mode === 'maskable';
  const foreground = mode === 'foreground';
  const round = mode === 'round';

  const squareHalf = maskable ? S(0.30) : S(0.335);
  const squareRadius = S(maskable ? 0.09 : 0.098);
  const circleR = S(0.5);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < aa; sy += 1) {
        for (let sx = 0; sx < aa; sx += 1) {
          const px = x + (sx + 0.5) / aa;
          const py = y + (sy + 0.5) / aa;
          const d1 = distToSegment(px, py, points[0], points[1], points[2], points[3]);
          const d2 = distToSegment(px, py, points[2], points[3], points[4], points[5]);
          const onCheck = Math.min(d1, d2) <= stroke;

          if (foreground) {
            if (onCheck) { r += CREAM[0]; g += CREAM[1]; b += CREAM[2]; a += 255; }
            continue;
          }

          let color = null;
          if (round) {
            if (Math.hypot(px - S(0.5), py - S(0.5)) <= circleR) {
              color = inRoundedRect(px, py, S(0.5), S(0.5), squareHalf, squareRadius) ? INK : BG;
              if (color === INK && onCheck) color = CREAM;
            }
          } else {
            color = maskable ? INK : BG;
            if (!maskable && inRoundedRect(px, py, S(0.5), S(0.5), squareHalf, squareRadius)) color = INK;
            if ((maskable || color === INK) && onCheck) color = CREAM;
          }
          if (color) { r += color[0]; g += color[1]; b += color[2]; a += 255; }
        }
      }
      const n = aa * aa;
      const i = (y * size + x) * 4;
      if (foreground) {
        const cover = a / (255 * n);
        pixels[i] = CREAM[0];
        pixels[i + 1] = CREAM[1];
        pixels[i + 2] = CREAM[2];
        pixels[i + 3] = Math.round(cover * 255);
      } else {
        pixels[i] = Math.round(r / n);
        pixels[i + 1] = Math.round(g / n);
        pixels[i + 2] = Math.round(b / n);
        pixels[i + 3] = Math.round(a / n);
      }
    }
  }
  return pixels;
}

function drawIcon(size, maskable, opaque) {
  return encodePNG(size, renderIconPixels(size, maskable ? 'maskable' : 'standard'), !!opaque);
}

function drawIconMode(size, mode, opaque) {
  return encodePNG(size, renderIconPixels(size, mode), !!opaque);
}

if (require.main === module) {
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
}

module.exports = { drawIcon, drawIconMode, encodePNG, renderIconPixels };
