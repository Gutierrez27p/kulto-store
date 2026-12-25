// Genera los iconos PNG estacionales (apple-touch + manifest) en public/
// durante el build, sin dependencias: rasterizador mínimo + codificador PNG
// con zlib de Node. Los PNG no se versionan (ver .gitignore); la fuente es
// este script y los favicon SVG de public/. Se ejecuta en `npm run build`.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SEASONAL_LOGO_ASSETS } from "./seasonal-logo-assets.mjs";

const BG = [21, 19, 26, 255];
const K = [244, 196, 48, 255];
const RED = [232, 69, 44, 255];
const DARKRED = [143, 29, 34, 255];
const WHITE = [255, 255, 255, 255];
const GOLD = [244, 206, 83, 255];
const DARKGOLD = [217, 164, 32, 255];
const PURPLE = [91, 72, 180, 255];
const ICE = [190, 225, 255, 255];

// --- rasterizador por scanlines sobre lienzo 512x512 (se escala al final)
function makeCanvas(size) {
  return { size, data: new Uint8Array(size * size * 4) };
}
function setPx(c, x, y, color) {
  if (x < 0 || y < 0 || x >= c.size || y >= c.size) return;
  const i = (y * c.size + x) * 4;
  c.data[i] = color[0]; c.data[i + 1] = color[1]; c.data[i + 2] = color[2]; c.data[i + 3] = color[3];
}
function fillPolygon(c, pts, color) {
  const ys = pts.map((p) => p[1]);
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(c.size - 1, Math.ceil(Math.max(...ys)));
  for (let y = y0; y <= y1; y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, yy1] = pts[i];
      const [x2, yy2] = pts[(i + 1) % pts.length];
      if (yy1 === yy2) continue;
      if (y >= Math.min(yy1, yy2) && y < Math.max(yy1, yy2)) {
        xs.push(x1 + ((y - yy1) / (yy2 - yy1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      for (let x = Math.ceil(xs[i]); x <= Math.floor(xs[i + 1]); x++) setPx(c, x, y, color);
    }
  }
}
function fillRect(c, x, y, w, h, color) {
  fillPolygon(c, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color);
}
function fillRoundedRect(c, x, y, w, h, r, color) {
  fillRect(c, x + r, y, w - 2 * r, h, color);
  fillRect(c, x, y + r, w, h - 2 * r, color);
  for (const [cx, cy] of [[x + r, y + r], [x + w - r, y + r], [x + r, y + h - r], [x + w - r, y + h - r]]) {
    fillCircle(c, cx, cy, r, color);
  }
}
function fillCircle(c, cx, cy, r, color) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) {
    const dx = Math.sqrt(Math.max(0, r * r - (y - cy) * (y - cy)));
    for (let x = Math.ceil(cx - dx); x <= cx + dx; x++) setPx(c, x, y, color);
  }
}
function thickLine(c, x1, y1, x2, y2, width, color) {
  const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1));
  for (let i = 0; i <= steps; i++) {
    fillCircle(c, x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps, width / 2, color);
  }
}
function star(c, cx, cy, r, color) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    pts.push([cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)]);
  }
  fillPolygon(c, pts, color);
}
function sparkle(c, cx, cy, r, color) {
  fillPolygon(c, [
    [cx, cy - r], [cx + r * 0.22, cy - r * 0.22], [cx + r, cy], [cx + r * 0.22, cy + r * 0.22],
    [cx, cy + r], [cx - r * 0.22, cy + r * 0.22], [cx - r, cy], [cx - r * 0.22, cy - r * 0.22],
  ], color);
}

function drawIcon(theme, { maskable = false, full = false } = {}) {
  const S = 1024; // supersampling 2x sobre el diseño 512
  const c = makeCanvas(S);
  const u = S / 512;
  const P = (pts) => pts.map(([x, y]) => [x * u, y * u]);
  if (maskable || full) fillRect(c, 0, 0, S, S, BG);
  else fillRoundedRect(c, 0, 0, S, S, 102 * u, BG);
  // La K de KULTO
  fillPolygon(c, P([[150, 190], [236, 190], [236, 292], [356, 190], [446, 190], [304, 322], [446, 404], [340, 404], [236, 332], [236, 404], [150, 404]]), K);
  if (theme === "navidad") {
    fillPolygon(c, P([[262, 150], [398, 52], [458, 88], [424, 178], [306, 178]]), RED);
    fillPolygon(c, P([[398, 52], [458, 88], [440, 140], [384, 112]]), DARKRED);
    fillRoundedRect(c, 250 * u, 150 * u, 190 * u, 50 * u, 24 * u, WHITE);
    fillCircle(c, 458 * u, 100 * u, 34 * u, WHITE);
    for (const [x, y, r] of [[96, 110, 13], [120, 420, 11], [452, 300, 12], [84, 262, 9]]) {
      fillCircle(c, x * u, y * u, r * u, ICE);
      sparkle(c, x * u, y * u, r * 1.7 * u, WHITE);
    }
  } else if (theme === "ano-nuevo") {
    for (const [cx, cy, col] of [[112, 108, GOLD], [408, 96, RED], [462, 330, WHITE]]) {
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        thickLine(c, cx * u, cy * u, (cx + 52 * Math.cos(ang)) * u, (cy + 52 * Math.sin(ang)) * u, 11 * u, col);
        fillCircle(c, (cx + 66 * Math.cos(ang)) * u, (cy + 66 * Math.sin(ang)) * u, 10 * u, col);
      }
      fillCircle(c, cx * u, cy * u, 13 * u, WHITE);
    }
    sparkle(c, 300 * u, 92 * u, 34 * u, GOLD);
    sparkle(c, 92 * u, 330 * u, 26 * u, WHITE);
    sparkle(c, 452 * u, 392 * u, 28 * u, GOLD);
  } else if (theme === "reyes") {
    fillPolygon(c, P([[206, 158], [206, 78], [262, 128], [316, 54], [370, 128], [426, 78], [426, 158]]), GOLD);
    fillRoundedRect(c, 198 * u, 148 * u, 236 * u, 34 * u, 14 * u, DARKGOLD);
    for (const [x, col] of [[238, RED], [316, PURPLE], [394, ICE]]) {
      fillCircle(c, x * u, 132 * u, 14 * u, col);
    }
    star(c, 104 * u, 104 * u, 44 * u, WHITE);
    sparkle(c, 452 * u, 286 * u, 30 * u, GOLD);
    sparkle(c, 84 * u, 330 * u, 24 * u, GOLD);
  }
  return c;
}

function downscale(c, size) {
  const out = makeCanvas(size);
  const ratio = c.size / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0, 0];
      let n = 0;
      for (let dy = 0; dy < ratio; dy++) {
        for (let dx = 0; dx < ratio; dx++) {
          const sx = Math.floor(x * ratio + dx);
          const sy = Math.floor(y * ratio + dy);
          const i = (sy * c.size + sx) * 4;
          // premultiplicado para que los bordes transparentes no ensucien
          const a = c.data[i + 3] / 255;
          acc[0] += c.data[i] * a; acc[1] += c.data[i + 1] * a; acc[2] += c.data[i + 2] * a; acc[3] += c.data[i + 3];
          n++;
        }
      }
      const alpha = acc[3] / n;
      const o = (y * size + x) * 4;
      out.data[o + 3] = Math.round(alpha);
      for (let k = 0; k < 3; k++) {
        out.data[o + k] = alpha > 0 ? Math.round((acc[k] / n) / (alpha / 255)) : 0;
      }
    }
  }
  return out;
}

// --- codificador PNG mínimo (RGBA, filtro 0 por fila)
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
export function encodePng(canvas) {
  const { size, data } = canvas;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(data.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export function seasonalIconFiles() {
  const files = [];
  // Logos de Pablo y favicons derivados (base64 en seasonal-logo-assets.mjs)
  for (const [name, b64] of Object.entries(SEASONAL_LOGO_ASSETS)) {
    files.push([name, Buffer.from(b64, "base64")]);
  }
  for (const theme of ["navidad", "ano-nuevo", "reyes"]) {
    const base = drawIcon(theme);
    files.push([`icon-${theme}-192.png`, encodePng(downscale(base, 192))]);
    files.push([`icon-${theme}-512.png`, encodePng(downscale(base, 512))]);
    files.push([`icon-maskable-${theme}-512.png`, encodePng(downscale(drawIcon(theme, { maskable: true }), 512))]);
    files.push([`apple-touch-${theme}.png`, encodePng(downscale(drawIcon(theme, { full: true }), 180))]);
  }
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
  mkdirSync(outDir, { recursive: true });
  for (const [name, buf] of seasonalIconFiles()) writeFileSync(join(outDir, name), buf);
  console.log("Iconos estacionales generados en public/");
}
