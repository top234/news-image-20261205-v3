// News-image v3: "Saturday 5 December 2026 — The World in One Day".
// Original editorial vector newspaper, drawn from scratch with a hand-built
// rasterizer, bitmap font and PNG encoder. Node 22 stdlib only, no network,
// no fonts, no Date/random: fully deterministic output.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

const W = 1024;
const H = 1024;

// ---------- palette ----------
const NAVY = [22, 33, 61];
const NAVY2 = [30, 46, 84];
const GOLD = [201, 162, 39];
const GOLD_LT = [232, 205, 120];
const CREAM = [247, 241, 227];
const PAPER = [255, 252, 244];
const INK = [28, 28, 28];
const MUTED = [96, 96, 88];
const BRICK = [140, 47, 38];
const BRICK_LT = [244, 224, 218];
const GREEN = [46, 110, 64];
const GREEN_LT = [214, 235, 220];
const BLUE = [42, 92, 150];
const BLUE_LT = [216, 230, 244];
const SKY = [188, 214, 232];
const SAND = [217, 201, 163];
const LEAF = [110, 140, 90];
const WHITE = [255, 255, 255];
const LINE = [180, 168, 140];

type RGB = [number, number, number];

// ---------- framebuffer ----------
const fb = new Uint8Array(W * H * 3);
function px(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  fb[i] = c[0]; fb[i + 1] = c[1]; fb[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w)), y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) px(xx, yy, c);
}
function hline(x: number, y: number, w: number, c: RGB): void { rect(x, y, w, 1, c); }
function vline(x: number, y: number, h: number, c: RGB): void { rect(x, y, 1, h, c); }
function frame(x: number, y: number, w: number, h: number, c: RGB, t = 1): void {
  rect(x, y, w, t, c); rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c); rect(x + w - t, y, t, h, c);
}
function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  for (let n = 0; n < 4000; n++) {
    px(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}
function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (x * x + y * y <= r * r) px(cx + x, cy + y, c);
  }
}
function ring(cx: number, cy: number, r: number, c: RGB): void {
  for (let a = 0; a < 360; a += 2) {
    const t = (a * Math.PI) / 180;
    px(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), c);
  }
}
function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
    if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) px(cx + x, cy + y, c);
  }
}
function fillTri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2), maxY = Math.max(y0, y1, y2);
  const d = (ax: number, ay: number, bx: number, by: number, cx2: number, cy2: number): number =>
    (cx2 - bx) * (ay - by) - (ax - bx) * (cy2 - by);
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const d0 = d(x0, y0, x1, y1, x, y), d1 = d(x1, y1, x2, y2, x, y), d2 = d(x2, y2, x0, y0, x, y);
    const neg = d0 < 0 || d1 < 0 || d2 < 0, pos = d0 > 0 || d1 > 0 || d2 > 0;
    if (!(neg && pos)) px(x, y, c);
  }
}
function fillPoly(pts: [number, number][], c: RGB): void {
  const minY = Math.min(...pts.map((p) => p[1])), maxY = Math.max(...pts.map((p) => p[1]));
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(Math.round(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = xs[k]!; x <= xs[k + 1]!; x++) px(x, y, c);
  }
}

// ---------- 5x7 bitmap font (7 rows, 5 bits each, bit 4 = leftmost pixel) ----------
const FONT: Record<string, number[]> = {
  'A': [0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11], 'B': [0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E],
  'C': [0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E], 'D': [0x1E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1E],
  'E': [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F], 'F': [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10],
  'G': [0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F], 'H': [0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11],
  'I': [0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E], 'J': [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0C],
  'K': [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11], 'L': [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F],
  'M': [0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11], 'N': [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  'O': [0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E], 'P': [0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10],
  'Q': [0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D], 'R': [0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11],
  'S': [0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E], 'T': [0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  'U': [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E], 'V': [0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04],
  'W': [0x11, 0x11, 0x11, 0x15, 0x15, 0x1B, 0x11], 'X': [0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11],
  'Y': [0x11, 0x11, 0x0A, 0x04, 0x04, 0x04, 0x04], 'Z': [0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F],
  'a': [0, 0x0E, 0x01, 0x0F, 0x11, 0x11, 0x0F], 'b': [0x10, 0x10, 0x16, 0x19, 0x11, 0x11, 0x1E],
  'c': [0, 0x0E, 0x11, 0x10, 0x10, 0x11, 0x0E], 'd': [0x01, 0x01, 0x0D, 0x13, 0x11, 0x11, 0x0F],
  'e': [0, 0x0E, 0x11, 0x1F, 0x10, 0x11, 0x0E], 'f': [0x06, 0x08, 0x08, 0x1E, 0x08, 0x08, 0x08],
  'g': [0, 0x0F, 0x11, 0x11, 0x0F, 0x01, 0x0E], 'h': [0x10, 0x10, 0x16, 0x19, 0x11, 0x11, 0x11],
  'i': [0x04, 0, 0x0C, 0x04, 0x04, 0x04, 0x0E], 'j': [0x02, 0, 0x06, 0x02, 0x02, 0x12, 0x0C],
  'k': [0x10, 0x10, 0x12, 0x14, 0x18, 0x14, 0x12], 'l': [0x0C, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E],
  'm': [0, 0x1A, 0x15, 0x15, 0x15, 0x15, 0x15], 'n': [0, 0x16, 0x19, 0x11, 0x11, 0x11, 0x11],
  'o': [0, 0x0E, 0x11, 0x11, 0x11, 0x11, 0x0E], 'p': [0, 0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10],
  'q': [0, 0x0D, 0x13, 0x11, 0x0F, 0x01, 0x01], 'r': [0, 0x16, 0x19, 0x10, 0x10, 0x10, 0x10],
  's': [0, 0x0F, 0x10, 0x0E, 0x01, 0x01, 0x1E], 't': [0x04, 0x04, 0x1F, 0x04, 0x04, 0x05, 0x06],
  'u': [0, 0x11, 0x11, 0x11, 0x13, 0x15, 0x0D], 'v': [0, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04],
  'w': [0, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0A], 'x': [0, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11],
  'y': [0, 0x11, 0x11, 0x11, 0x0F, 0x01, 0x0E], 'z': [0, 0x1F, 0x02, 0x04, 0x08, 0x10, 0x1F],
  '0': [0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E], '1': [0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E],
  '2': [0x0E, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1F], '3': [0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E],
  '4': [0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02], '5': [0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E],
  '6': [0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E], '7': [0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E], '9': [0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C],
  ' ': [0, 0, 0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 0, 0x0C, 0x0C],
  ',': [0, 0, 0, 0, 0x0C, 0x04, 0x08], ':': [0, 0x0C, 0x0C, 0, 0x0C, 0x0C, 0],
  ';': [0, 0x0C, 0x0C, 0, 0x0C, 0x04, 0x08], '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  '?': [0x0E, 0x11, 0x01, 0x02, 0x04, 0, 0x04], "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  '"': [0x0A, 0x0A, 0x0A, 0, 0, 0, 0], '-': [0, 0, 0, 0x0E, 0, 0, 0],
  '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02], ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  '/': [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10], '%': [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  '$': [0x04, 0x0F, 0x14, 0x0E, 0x05, 0x1E, 0x04], '&': [0x0C, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0D],
  '+': [0, 0x04, 0x04, 0x1F, 0x04, 0x04, 0], '=': [0, 0, 0x1F, 0, 0x1F, 0, 0],
  '*': [0, 0x04, 0x15, 0x0E, 0x15, 0x04, 0], '#': [0x0A, 0x0A, 0x1F, 0x0A, 0x1F, 0x0A, 0x0A],
  '@': [0x0E, 0x11, 0x17, 0x15, 0x16, 0x10, 0x0E], '_': [0, 0, 0, 0, 0, 0, 0x1F],
  '[': [0x0E, 0x08, 0x08, 0x08, 0x08, 0x08, 0x0E], ']': [0x0E, 0x02, 0x02, 0x02, 0x02, 0x02, 0x0E],
  '<': [0x02, 0x04, 0x08, 0x10, 0x08, 0x04, 0x02], '>': [0x08, 0x04, 0x02, 0x01, 0x02, 0x04, 0x08],
  '\u00b7': [0, 0, 0x0C, 0x0C, 0, 0, 0], '\u2022': [0, 0, 0x0C, 0x0C, 0x0C, 0, 0],
  '\u00b0': [0x0E, 0x11, 0x11, 0x0E, 0, 0, 0], '\u00d7': [0, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0],
  '\u2192': [0, 0x04, 0x02, 0x1F, 0x02, 0x04, 0], '\u2713': [0, 0, 0x01, 0x03, 0x16, 0x0C, 0],
  '\u2717': [0, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0], '\u2191': [0x04, 0x0E, 0x15, 0x04, 0x04, 0x04, 0x04],
  '\u2193': [0x04, 0x04, 0x04, 0x04, 0x15, 0x0E, 0x04],
};
function norm(s: string): string {
  return s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2013|\u2014/g, '-').replace(/\u2026/g, '...').replace(/\u00a0/g, ' ');
}
function tw(s: string, sc: number): number {
  const t = norm(s);
  return t.length === 0 ? 0 : t.length * 6 * sc - sc;
}
function drawText(x: number, y: number, s: string, c: RGB, sc: number): void {
  const t = norm(s);
  let cx = x;
  for (const ch of t) {
    const g = FONT[ch] ?? FONT['?']!;
    for (let r = 0; r < 7; r++) {
      const row = g[r]!;
      for (let col = 0; col < 5; col++) {
        if ((row >> (4 - col)) & 1) rect(cx + col * sc, y + r * sc, sc, sc, c);
      }
    }
    cx += 6 * sc;
  }
}
function centerText(x: number, w: number, y: number, s: string, c: RGB, sc: number): void {
  drawText(x + Math.floor((w - tw(s, sc)) / 2), y, s, c, sc);
}
function wrap(s: string, maxW: number, sc: number): string[] {
  const words = norm(s).split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = cur === '' ? w : cur + ' ' + w;
    if (tw(cand, sc) <= maxW) { cur = cand; continue; }
    if (cur !== '') lines.push(cur);
    if (tw(w, sc) > maxW) {
      let part = '';
      for (const ch of w) {
        if (tw(part + ch, sc) > maxW) { lines.push(part); part = ch; } else part += ch;
      }
      cur = part;
    } else cur = w;
  }
  if (cur !== '') lines.push(cur);
  return lines.length === 0 ? [''] : lines;
}
function drawWrapped(x: number, y: number, s: string, maxW: number, c: RGB, sc: number, lh: number): number {
  const lines = wrap(s, maxW, sc);
  lines.forEach((ln, i) => drawText(x, y + i * lh, ln, c, sc));
  return lines.length;
}

// ---------- PNG encoder (CRC32 + zlib) ----------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
function encodePNG(): Uint8Array {
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(fb.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W); dv.setUint32(4, H);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', new Uint8Array(0))];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

// ---------- vector scenes (one per story) ----------
// Each scene draws inside (x, y, w, h) with its own sky and simple shapes.
function sceneSky(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
  for (let yy = 0; yy < h; yy++) {
    const t = yy / Math.max(1, h - 1);
    const c: RGB = [
      Math.round(top[0] + (bot[0] - top[0]) * t),
      Math.round(top[1] + (bot[1] - top[1]) * t),
      Math.round(top[2] + (bot[2] - top[2]) * t),
    ];
    hline(x, y + yy, w, c);
  }
}
function sun(x: number, y: number, r: number, c: RGB): void { fillCircle(x, y, r, c); ring(x, y, r + 2, c); }
function flagPole(x: number, y: number, h: number, stripes: RGB[]): void {
  vline(x, y, h, [90, 80, 60]);
  const sw = 26, sh = Math.floor(h * 0.55);
  stripes.forEach((c, i) => rect(x + 1, y + Math.floor((sh / stripes.length) * i), sw, Math.ceil(sh / stripes.length), c));
}
function person(x: number, y: number, sc: number, shirt: RGB, skin: RGB): void {
  fillCircle(x, y, 3 * sc, skin);
  rect(x - 3 * sc, y + 3 * sc, 6 * sc, 8 * sc, shirt);
  rect(x - 4 * sc, y + 11 * sc, 3 * sc, 8 * sc, [40, 40, 40]);
  rect(x + 1 * sc, y + 11 * sc, 3 * sc, 8 * sc, [40, 40, 40]);
}
function sceneGambia(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [250, 214, 140], [238, 180, 110]);
  sun(x + w - 26, y + 20, 12, [255, 236, 160]);
  rect(x, y + h - 26, w, 26, [196, 160, 100]); // ground
  // three candidate drums (green, red, blue) with slots
  const cols: RGB[] = [[46, 110, 64], [178, 52, 44], [42, 92, 150]];
  cols.forEach((c, i) => {
    const dx = x + 18 + i * Math.floor((w - 40) / 3);
    const dw = Math.floor((w - 40) / 3) - 8;
    rect(dx, y + h - 66, dw, 40, c);
    rect(dx, y + h - 66, dw, 5, [255, 255, 255]);
    rect(dx + Math.floor(dw / 2) - 6, y + h - 62, 12, 3, [20, 20, 20]);
  });
  // a glass marble dropping into the middle drum
  fillCircle(x + Math.floor(w / 2), y + 26, 7, [190, 225, 245]);
  ring(x + Math.floor(w / 2), y + 26, 7, [255, 255, 255]);
  fillCircle(x + Math.floor(w / 2) - 2, y + 24, 2, [255, 255, 255]);
  // ballot box at left
  rect(x + 8, y + h - 52, 22, 26, [120, 84, 48]);
  rect(x + 8, y + h - 52, 22, 5, [90, 60, 32]);
}
function sceneUkraine(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [16, 24, 48], [44, 62, 96]);
  fillCircle(x + w - 24, y + 18, 9, [240, 236, 210]); // moon
  // city blocks, mostly dark, one lit window
  const bw = Math.floor(w / 5);
  for (let i = 0; i < 5; i++) {
    const bh = 22 + ((i * 13) % 18);
    rect(x + 4 + i * bw, y + h - 24 - bh, bw - 6, bh, [24, 30, 52]);
    if (i === 2) rect(x + 4 + i * bw + 6, y + h - 24 - bh + 8, 6, 7, [255, 220, 110]);
    else rect(x + 4 + i * bw + 6, y + h - 24 - bh + 8, 6, 7, [52, 60, 92]);
  }
  rect(x, y + h - 24, w, 24, [14, 18, 34]);
  // pylon silhouette
  const px0 = x + Math.floor(w * 0.62), py0 = y + h - 24;
  line(px0, py0, px0 + 8, py0 - 62, [10, 12, 24]);
  line(px0 + 16, py0, px0 + 8, py0 - 62, [10, 12, 24]);
  line(px0 - 10, py0 - 48, px0 + 26, py0 - 48, [10, 12, 24]);
  line(px0 - 14, py0 - 56, px0 + 30, py0 - 56, [10, 12, 24]);
  // sagging power lines
  line(x, y + 34, px0 - 10, y + 30, [120, 120, 130]);
  line(px0 + 26, y + 30, x + w, y + 36, [120, 120, 130]);
  // lightning bolt
  fillPoly([[x + 30, y + 8], [x + 42, y + 8], [x + 34, y + 26], [x + 44, y + 26], [x + 26, y + 52], [x + 32, y + 30], [x + 24, y + 30]], [255, 214, 60]);
}
function sceneFortHood(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [206, 224, 238], [238, 232, 214]);
  sun(x + w - 24, y + 18, 11, [255, 226, 140]);
  // flag pole + US flag
  vline(x + 22, y + 8, h - 30, [80, 70, 55]);
  for (let s = 0; s < 7; s++) rect(x + 23, y + 8 + s * 5, 44, 5, s % 2 === 0 ? [178, 52, 44] : [255, 255, 255]);
  rect(x + 23, y + 8, 18, 18, [30, 46, 84]);
  for (let r = 0; r < 3; r++) for (let c2 = 0; c2 < 4; c2++) px(x + 26 + c2 * 4, y + 11 + r * 5, [255, 255, 255]);
  // base building + fence
  rect(x + Math.floor(w * 0.45), y + h - 52, Math.floor(w * 0.5), 30, [120, 110, 96]);
  rect(x + Math.floor(w * 0.45), y + h - 52, Math.floor(w * 0.5), 5, [90, 82, 70]);
  for (let i = 0; i < 5; i++) rect(x + Math.floor(w * 0.45) + 6 + i * 16, y + h - 44, 9, 12, [52, 62, 84]);
  rect(x, y + h - 22, w, 22, [150, 138, 112]);
  for (let i = 0; i < 12; i++) vline(x + 6 + i * 15, y + h - 40, 20, [90, 84, 70]);
  hline(x, y + h - 40, w, [90, 84, 70]);
}
function sceneRiyadh(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [12, 20, 44], [52, 66, 104]);
  fillCircle(x + 30, y + 16, 8, [240, 236, 210]);
  // Kingdom Centre tower with arch opening
  rect(x + Math.floor(w * 0.55), y + 22, 26, h - 46, [70, 84, 116]);
  rect(x + Math.floor(w * 0.55) + 8, y + 22, 10, 16, [12, 20, 44]);
  fillTri(x + Math.floor(w * 0.55), y + 22, x + Math.floor(w * 0.55) + 26, y + 22, x + Math.floor(w * 0.55) + 13, y + 8, [70, 84, 116]);
  // smaller towers
  rect(x + 12, y + 46, 20, h - 70, [56, 68, 96]);
  rect(x + Math.floor(w * 0.8), y + 40, 18, h - 64, [56, 68, 96]);
  for (let i = 0; i < 4; i++) rect(x + 16 + i * 4, y + 52, 2, 3, [255, 220, 110]);
  // interceptor arc + burst
  line(x + 14, y + h - 30, x + Math.floor(w * 0.6), y + 14, [255, 214, 60]);
  fillCircle(x + Math.floor(w * 0.6), y + 14, 6, [255, 190, 60]);
  for (let a = 0; a < 8; a++) {
    const t = (a * Math.PI) / 4;
    line(x + Math.floor(w * 0.6), y + 14, Math.round(x + w * 0.6 + 12 * Math.cos(t)), Math.round(y + 14 + 12 * Math.sin(t)), [255, 220, 120]);
  }
  // shield
  fillPoly([[x + Math.floor(w * 0.75), y + h - 44], [x + Math.floor(w * 0.75) + 22, y + h - 44], [x + Math.floor(w * 0.75) + 22, y + h - 30], [x + Math.floor(w * 0.75) + 11, y + h - 20], [x + Math.floor(w * 0.75), y + h - 30]], [42, 92, 150]);
  rect(x, y + h - 24, w, 24, [20, 26, 44]);
}
function sceneDoha(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [250, 200, 120], [214, 150, 96]);
  sun(x + Math.floor(w * 0.5), y + 22, 13, [255, 240, 180]);
  // West Bay towers
  const tw = Math.floor(w / 6);
  for (let i = 0; i < 6; i++) {
    const th = 30 + ((i * 17) % 26);
    rect(x + 4 + i * tw, y + h - 30 - th, tw - 5, th, [96, 110, 140]);
    for (let r = 0; r < Math.floor(th / 8); r++) rect(x + 7 + i * tw, y + h - 30 - th + 5 + r * 8, tw - 11, 3, [255, 220, 130]);
  }
  // dome hall
  fillEllipse(x + Math.floor(w * 0.5), y + h - 30, 34, 12, [140, 47, 38]);
  rect(x + Math.floor(w * 0.5) - 34, y + h - 30, 68, 8, [120, 40, 32]);
  rect(x, y + h - 22, w, 22, [64, 110, 140]); // sea
  hline(x, y + h - 22, w, [255, 255, 255]);
}
function sceneBitcoin(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [250, 244, 228], [236, 214, 180]);
  // falling chart
  const pts: [number, number][] = [];
  for (let i = 0; i <= 8; i++) pts.push([x + 8 + Math.floor((i * (w - 16)) / 8), y + 12 + Math.floor((i * i * (h - 40)) / 64) + i * 2]);
  for (let i = 0; i + 1 < pts.length; i++) line(pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1], [178, 52, 44]);
  for (let i = 0; i + 1 < pts.length; i++) line(pts[i]![0], pts[i]![1] + 1, pts[i + 1]![0], pts[i + 1]![1] + 1, [178, 52, 44]);
  // gold coin with B
  fillCircle(x + Math.floor(w * 0.72), y + Math.floor(h * 0.42), 22, [242, 169, 32]);
  ring(x + Math.floor(w * 0.72), y + Math.floor(h * 0.42), 22, [180, 120, 20]);
  ring(x + Math.floor(w * 0.72), y + Math.floor(h * 0.42), 17, [180, 120, 20]);
  drawText(x + Math.floor(w * 0.72) - 6, y + Math.floor(h * 0.42) - 7, 'B', [120, 70, 10], 2);
  // down arrow
  fillPoly([[x + 14, y + h - 34], [x + 30, y + h - 34], [x + 30, y + h - 20], [x + 38, y + h - 20], [x + 22, y + h - 6], [x + 6, y + h - 20], [x + 14, y + h - 20]], [178, 52, 44]);
}
function sceneSpiceJet(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [188, 214, 232], [232, 226, 208]);
  fillCircle(x + w - 22, y + 16, 10, [255, 236, 160]);
  // parked plane silhouette (red SpiceJet)
  const py = y + Math.floor(h * 0.55);
  fillEllipse(x + Math.floor(w * 0.5), py, Math.floor(w * 0.36), 9, [178, 52, 44]);
  fillTri(x + Math.floor(w * 0.78), py - 4, x + Math.floor(w * 0.86), py - 22, x + Math.floor(w * 0.86), py + 2, [178, 52, 44]);
  fillTri(x + Math.floor(w * 0.42), py + 4, x + Math.floor(w * 0.52), py + 16, x + Math.floor(w * 0.58), py + 4, [150, 44, 36]);
  fillTri(x + Math.floor(w * 0.62), py + 4, x + Math.floor(w * 0.72), py + 16, x + Math.floor(w * 0.78), py + 4, [150, 44, 36]);
  for (let i = 0; i < 5; i++) px(x + Math.floor(w * 0.2) + i * 8, py - 3, [255, 255, 255]);
  // tarmac + cones
  rect(x, y + h - 18, w, 18, [96, 96, 96]);
  hline(x, y + h - 18, w, [255, 220, 60]);
  fillTri(x + 14, y + h - 34, x + 20, y + h - 34, x + 17, y + h - 44, [255, 120, 40]);
  fillTri(x + w - 22, y + h - 34, x + w - 16, y + h - 34, x + w - 19, y + h - 44, [255, 120, 40]);
  // grounded X badge
  fillCircle(x + Math.floor(w * 0.5), y + 14, 9, [255, 255, 255]);
  drawText(x + Math.floor(w * 0.5) - 5, y + 7, 'x', [178, 52, 44], 2);
}
function sceneMeloni(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [238, 214, 170], [214, 178, 130]);
  // Roman columns
  for (let i = 0; i < 3; i++) {
    const cx = x + 16 + i * Math.floor((w - 32) / 2);
    rect(cx, y + 18, 12, h - 44, [232, 224, 200]);
    rect(cx - 3, y + 12, 18, 6, [210, 200, 172]);
    rect(cx - 3, y + h - 30, 18, 6, [210, 200, 172]);
  }
  // podium + speaker
  rect(x + Math.floor(w * 0.5) - 26, y + h - 52, 52, 28, [120, 84, 48]);
  rect(x + Math.floor(w * 0.5) - 26, y + h - 52, 52, 5, [90, 60, 32]);
  person(x + Math.floor(w * 0.5), y + h - 76, 1, [30, 46, 84], [232, 196, 160]);
  // Italian flags
  flagPole(x + 8, y + 30, 34, [[46, 110, 64], [255, 255, 255], [178, 52, 44]]);
  flagPole(x + w - 36, y + 30, 34, [[46, 110, 64], [255, 255, 255], [178, 52, 44]]);
  rect(x, y + h - 24, w, 24, [150, 128, 92]);
  // crowd dots
  for (let i = 0; i < 10; i++) fillCircle(x + 10 + i * Math.floor((w - 20) / 9), y + h - 12, 3, [60, 52, 44]);
}
function scenePapua(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [206, 228, 196], [168, 196, 150]);
  // mountains
  fillTri(x, y + h - 30, x + Math.floor(w * 0.35), y + 10, x + Math.floor(w * 0.7), y + h - 30, [96, 128, 96]);
  fillTri(x + Math.floor(w * 0.4), y + h - 30, x + Math.floor(w * 0.75), y + 20, x + w, y + h - 30, [120, 148, 112]);
  fillTri(x + Math.floor(w * 0.3), y + 16, x + Math.floor(w * 0.35), y + 10, x + Math.floor(w * 0.4), y + 16, [255, 255, 255]);
  // hills + houses
  fillEllipse(x + Math.floor(w * 0.3), y + h - 18, Math.floor(w * 0.4), 14, [110, 150, 90]);
  for (let i = 0; i < 3; i++) {
    const hx = x + 12 + i * Math.floor(w / 3.4);
    rect(hx, y + h - 46, 20, 14, [232, 220, 190]);
    fillTri(hx - 2, y + h - 46, hx + 10, y + h - 56, hx + 22, y + h - 46, [178, 52, 44]);
  }
  // palm
  vline(x + w - 18, y + h - 52, 24, [110, 90, 60]);
  line(x + w - 18, y + h - 52, x + w - 30, y + h - 60, [46, 110, 64]);
  line(x + w - 18, y + h - 52, x + w - 6, y + h - 60, [46, 110, 64]);
  line(x + w - 18, y + h - 52, x + w - 18, y + h - 62, [46, 110, 64]);
}
function sceneNvidia(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [24, 28, 36], [44, 52, 66]);
  // chip
  const cx = x + Math.floor(w * 0.5), cy = y + Math.floor(h * 0.5);
  rect(cx - 26, cy - 20, 52, 40, [76, 176, 80]);
  rect(cx - 18, cy - 12, 36, 24, [46, 110, 64]);
  for (let i = 0; i < 6; i++) {
    rect(cx - 32 + i * 11, cy - 26, 4, 6, [200, 200, 200]);
    rect(cx - 32 + i * 11, cy + 20, 4, 6, [200, 200, 200]);
    rect(cx - 32, cy - 16 + i * 7, 6, 4, [200, 200, 200]);
    rect(cx + 26, cy - 16 + i * 7, 6, 4, [200, 200, 200]);
  }
  // eye mark
  fillEllipse(cx, cy, 10, 6, [255, 255, 255]);
  fillCircle(cx, cy, 3, [24, 28, 36]);
  // falling red bars
  const bars = [34, 26, 18, 10];
  bars.forEach((bh, i) => rect(x + 8 + i * 10, y + h - 14 - bh, 6, bh, [220, 70, 60]));
  line(x + w - 40, y + 12, x + w - 10, y + 34, [220, 70, 60]);
  line(x + w - 10, y + 34, x + w - 16, y + 34, [220, 70, 60]);
  line(x + w - 10, y + 34, x + w - 10, y + 28, [220, 70, 60]);
}
function sceneVenezuela(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [250, 220, 150], [226, 178, 120]);
  sun(x + w - 24, y + 16, 11, [255, 240, 180]);
  // mountains
  fillTri(x, y + h - 26, x + Math.floor(w * 0.3), y + 26, x + Math.floor(w * 0.6), y + h - 26, [140, 160, 130]);
  // church with dome + tower
  rect(x + Math.floor(w * 0.5) - 34, y + h - 58, 68, 34, [244, 236, 214]);
  fillEllipse(x + Math.floor(w * 0.5), y + h - 58, 18, 10, [178, 120, 60]);
  rect(x + Math.floor(w * 0.5) - 2, y + h - 74, 4, 8, [178, 120, 60]);
  rect(x + Math.floor(w * 0.5) - 52, y + h - 66, 12, 42, [232, 222, 196]);
  fillTri(x + Math.floor(w * 0.5) - 52, y + h - 66, x + Math.floor(w * 0.5) - 40, y + h - 66, x + Math.floor(w * 0.5) - 46, y + h - 78, [178, 120, 60]);
  rect(x + Math.floor(w * 0.5) - 5, y + h - 44, 10, 20, [120, 84, 48]);
  // pilgrims
  person(x + Math.floor(w * 0.22), y + h - 44, 1, [178, 52, 44], [232, 196, 160]);
  person(x + Math.floor(w * 0.32), y + h - 40, 1, [42, 92, 150], [220, 184, 148]);
  person(x + Math.floor(w * 0.82), y + h - 44, 1, [46, 110, 64], [232, 196, 160]);
  rect(x, y + h - 24, w, 24, [150, 128, 92]);
}
function sceneGaza(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [120, 134, 150], [168, 178, 186]);
  // storm clouds
  fillEllipse(x + 34, y + 14, 26, 9, [90, 100, 112]);
  fillEllipse(x + Math.floor(w * 0.65), y + 10, 30, 10, [84, 94, 106]);
  fillEllipse(x + Math.floor(w * 0.85), y + 20, 20, 8, [96, 106, 118]);
  // rain
  for (let i = 0; i < 14; i++) line(x + 8 + i * 13, y + 30 + ((i * 7) % 12), x + 5 + i * 13, y + 40 + ((i * 7) % 12), [210, 222, 234]);
  // tents in water
  const cols: RGB[] = [[190, 170, 130], [150, 160, 170], [200, 180, 140]];
  cols.forEach((c, i) => {
    const tx = x + 16 + i * Math.floor((w - 30) / 3);
    fillTri(tx, y + h - 34, tx + 22, y + h - 62, tx + 44, y + h - 34, c);
    rect(tx + 18, y + h - 40, 8, 6, [60, 50, 40]);
  });
  // flood water
  fillEllipse(x + Math.floor(w * 0.5), y + h - 16, Math.floor(w * 0.48), 10, [90, 130, 170]);
  hline(x, y + h - 22, w, [140, 170, 205]);
}
function sceneUEFA(x: number, y: number, w: number, h: number): void {
  sceneSky(x, y, w, h, [120, 190, 120], [70, 150, 80]);
  // pitch stripes
  for (let i = 0; i < 4; i++) rect(x + i * Math.floor(w / 4), y, Math.floor(w / 8), h, [96, 170, 100]);
  hline(x, y + Math.floor(h / 2), w, [255, 255, 255]);
  fillCircle(x + Math.floor(w / 2), y + Math.floor(h / 2), 12, [255, 255, 255]);
  ring(x + Math.floor(w / 2), y + Math.floor(h / 2), 12, [255, 255, 255]);
  // goal
  rect(x + 12, y + 8, 4, 26, [255, 255, 255]);
  rect(x + 12, y + 8, 34, 4, [255, 255, 255]);
  rect(x + 42, y + 8, 4, 26, [255, 255, 255]);
  // ball
  fillCircle(x + Math.floor(w * 0.68), y + Math.floor(h * 0.62), 13, [255, 255, 255]);
  ring(x + Math.floor(w * 0.68), y + Math.floor(h * 0.62), 13, [40, 40, 40]);
  fillPoly([[x + Math.floor(w * 0.68) - 4, y + Math.floor(h * 0.62) - 6], [x + Math.floor(w * 0.68) + 4, y + Math.floor(h * 0.62) - 6], [x + Math.floor(w * 0.68) + 6, y + Math.floor(h * 0.62) + 2], [x + Math.floor(w * 0.68), y + Math.floor(h * 0.62) + 7], [x + Math.floor(w * 0.68) - 6, y + Math.floor(h * 0.62) + 2]], [40, 40, 40]);
  // players
  person(x + Math.floor(w * 0.3), y + Math.floor(h * 0.6), 1, [178, 52, 44], [232, 196, 160]);
  person(x + Math.floor(w * 0.86), y + Math.floor(h * 0.55), 1, [42, 92, 150], [220, 184, 148]);
}
const SCENES: Record<string, (x: number, y: number, w: number, h: number) => void> = {
  gambia: sceneGambia, ukraine: sceneUkraine, hood: sceneFortHood, riyadh: sceneRiyadh,
  doha: sceneDoha, bitcoin: sceneBitcoin, spicejet: sceneSpiceJet, meloni: sceneMeloni,
  papua: scenePapua, nvidia: sceneNvidia, venezuela: sceneVenezuela, gaza: sceneGaza, uefa: sceneUEFA,
};

// ---------- world map with numbered pins ----------
function drawMap(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  frame(x, y, w, h, NAVY, 1);
  const land: RGB = [190, 178, 138];
  const land2: RGB = [168, 158, 122];
  // North America
  fillPoly([[x + 8, y + 26], [x + 60, y + 10], [x + 118, y + 14], [x + 132, y + 30], [x + 118, y + 52], [x + 84, y + 58], [x + 52, y + 62], [x + 22, y + 48]], land);
  // Greenland
  fillPoly([[x + 138, y + 6], [x + 158, y + 4], [x + 162, y + 16], [x + 144, y + 20]], land2);
  // South America
  fillPoly([[x + 118, y + 66], [x + 150, y + 64], [x + 162, y + 82], [x + 148, y + 104], [x + 132, y + 112], [x + 122, y + 92]], land);
  // Europe
  fillPoly([[x + 228, y + 22], [x + 262, y + 12], [x + 292, y + 18], [x + 296, y + 34], [x + 272, y + 44], [x + 244, y + 42], [x + 228, y + 34]], land);
  // Africa
  fillPoly([[x + 228, y + 52], [x + 268, y + 46], [x + 296, y + 56], [x + 300, y + 78], [x + 282, y + 100], [x + 258, y + 104], [x + 240, y + 84], [x + 226, y + 66]], land);
  // Asia
  fillPoly([[x + 300, y + 12], [x + 380, y + 6], [x + 452, y + 14], [x + 470, y + 34], [x + 440, y + 52], [x + 400, y + 62], [x + 360, y + 66], [x + 330, y + 56], [x + 306, y + 40]], land);
  // SE Asia / Indonesia
  fillPoly([[x + 400, y + 70], [x + 440, y + 68], [x + 452, y + 80], [x + 420, y + 86], [x + 398, y + 80]], land2);
  // Australia
  fillPoly([[x + 420, y + 88], [x + 462, y + 86], [x + 472, y + 98], [x + 448, y + 108], [x + 422, y + 102]], land);
  // pins: [number, px, py]
  const pins: [number, number, number][] = [
    [1, 236, 62], [2, 282, 26], [3, 62, 46], [4, 318, 58], [5, 336, 66],
    [6, 96, 38], [7, 372, 62], [8, 258, 44], [9, 448, 80], [10, 34, 48],
    [11, 128, 78], [12, 302, 48], [13, 238, 24],
  ];
  for (const [n, px2, py2] of pins) {
    fillCircle(x + px2, y + py2, 8, BRICK);
    ring(x + px2, y + py2, 8, [255, 255, 255]);
    drawText(x + px2 - (n < 10 ? 3 : 6), y + py2 - 3, String(n), WHITE, 1);
  }
}

// ---------- content (all dated Saturday 5 December 2026, any time zone) ----------
interface Story {
  n: number; kicker: string; head: string; body: string; why?: string;
  src: string; tag: 'TODAY' | 'OFFICIAL' | 'CONFIRMED'; scene: string;
}
const HEROES: Story[] = [
  {
    n: 1, kicker: 'AFRICA \u00b7 ELECTION', head: 'Gambia votes: Barrow seeks third term',
    body: '1,146,474 voters choose among 7 candidates at 1,773 stations. Polls open 08:00-17:00 GMT. Each voter drops a glass marble into a candidate\u2019s metal drum \u2014 a system used since 1965. First past the post; results in 48 hours.',
    why: 'Barrow seeks a third term; Darboe, 78, in his last stand; Touray, first woman on the ballot.',
    src: 'IEC \u00b7 AP \u00b7 The Point', tag: 'TODAY', scene: 'gambia',
  },
  {
    n: 2, kicker: 'EUROPE \u00b7 WAR', head: 'Ukraine faces all-day power cuts',
    body: 'Ukrenergo orders scheduled blackouts across most regions after overnight strikes on the grid. Households face 2-12 hours without power. Zaporizhzhia loses external power for the 28th time since Feb 2022.',
    why: 'Russia offers a local ceasefire from today so the line can be fixed; Kyiv has not answered.',
    src: 'Ukrenergo \u00b7 IAEA \u00b7 ISW', tag: 'OFFICIAL', scene: 'ukraine',
  },
  {
    n: 3, kicker: 'USA \u00b7 JUSTICE', head: 'Fort Hood gunman executed by firing squad',
    body: 'Nidal Hasan is executed at 13:00 CT for killing 13 people in the 2009 attack. The first US military execution since 1961 \u2014 65 years \u2014 and the first military firing squad since World War II. About 70 witnesses attend.',
    why: 'The Supreme Court refused on Friday to halt it; the date moved from 3 Dec to today.',
    src: 'Reuters \u00b7 AP \u00b7 SCOTUS', tag: 'CONFIRMED', scene: 'hood',
  },
];
const PANELS: Story[] = [
  {
    n: 4, kicker: 'MIDDLE EAST \u00b7 DEFENCE', head: 'Riyadh downs Houthi missile',
    body: 'Coalition downs a ballistic missile over Riyadh at dawn, plus a drone later today.',
    src: 'Reuters \u00b7 coalition', tag: 'TODAY', scene: 'riyadh',
  },
  {
    n: 5, kicker: 'MIDDLE EAST \u00b7 DIPLOMACY', head: 'Doha Forum opens',
    body: '24th forum, 5-6 Dec: 6,750 people from 126 nations. Guterres, Clinton attend.',
    src: 'Gulf Times \u00b7 Doha Forum', tag: 'TODAY', scene: 'doha',
  },
  {
    n: 6, kicker: 'MARKETS \u00b7 CRYPTO', head: 'Bitcoin below $44,000',
    body: 'Bitcoin falls under $44,000 overnight, bottoming at $41,666 \u2014 down 25% in a week.',
    src: 'TheStreet', tag: 'CONFIRMED', scene: 'bitcoin',
  },
  {
    n: 7, kicker: 'INDIA \u00b7 AVIATION', head: 'SpiceJet grounds fleet',
    body: 'All scheduled flights stop 5-10 Dec in a cash crisis; only 6 planes fly.',
    src: 'Reuters \u00b7 PTI', tag: 'OFFICIAL', scene: 'spicejet',
  },
  {
    n: 8, kicker: 'EUROPE \u00b7 POLITICS', head: 'Meloni opens Atreju',
    body: 'Keynote at the Circus Maximus as the 4-13 Dec festival opens. Le Pen speaks Sunday.',
    src: 'Guardian \u00b7 Euronews', tag: 'TODAY', scene: 'meloni',
  },
  {
    n: 9, kicker: 'ASIA \u00b7 INDONESIA', head: 'Papua toll: 62 killed',
    body: 'Police: at least 62 killed, 69 hurt, 11,111 displaced. 39 died in Wamena.',
    src: 'AP \u00b7 police', tag: 'OFFICIAL', scene: 'papua',
  },
  {
    n: 10, kicker: 'MARKETS \u00b7 TECH', head: 'Nvidia misses filing',
    body: 'Misses Friday\u2019s 10-Q deadline, flagging \u201cmaterial weaknesses\u201d. Shares fall 7.8%.',
    src: 'SEC \u00b7 TechCrunch', tag: 'OFFICIAL', scene: 'nvidia',
  },
  {
    n: 11, kicker: 'LATIN AMERICA \u00b7 POLITICS', head: 'Pilgrimage of hope',
    body: 'Gonzalez, back from 2 years in exile, joins Machado at Coromoto in Guanare.',
    src: 'EFE \u00b7 AP', tag: 'TODAY', scene: 'venezuela',
  },
  {
    n: 12, kicker: 'MIDDLE EAST \u00b7 AID', head: 'Gaza camps flood again',
    body: 'A new storm brings 1,500 emergency calls in two hours; water 30-40 cm deep.',
    src: 'Civil Defence \u00b7 WHO', tag: 'CONFIRMED', scene: 'gaza',
  },
  {
    n: 13, kicker: 'SPORT \u00b7 FOOTBALL', head: 'Eight WWC deciders',
    body: 'Eight second legs decide Europe\u2019s Brazil 2027 places. England lead Ukraine 4-0.',
    src: 'UEFA', tag: 'TODAY', scene: 'uefa',
  },
];
const NUMBERS: [string, string][] = [
  ['1,146,474', 'Gambia voters today'],
  ['65 yrs', 'since last US military execution'],
  ['28th', 'Zaporizhzhia external power loss'],
  ['6 days', 'SpiceJet grounded, 5-10 Dec'],
  ['$41,666', 'Bitcoin low on Friday night'],
  ['62', 'killed in Papua unrest'],
];
const TIMELINE: [string, string][] = [
  ['00:00', 'Riyadh missile downed'],
  ['08:00', 'Gambia polls open'],
  ['12:30', 'Chelsea v Liverpool'],
  ['14:00', 'F1 qualifying, Abu Dhabi'],
  ['17:00', 'Gambia polls close'],
  ['19:00', 'Fort Hood execution'],
  ['19:48', 'SpaceX Falcon 9 launch'],
  ['dusk', 'Hanukkah 2nd candle'],
];
const ALSO: string[] = [
  '14 INDIA \u2014 Police chiefs, Tirupati',
  '15 UK \u2014 King sets out 10 AI principles',
  '16 UN \u2014 $2.8bn sought for Horn famine',
  '17 US \u2014 Falcon 9 NROL-132, 19:48 UTC',
  '18 UAE \u2014 Abu Dhabi F1 qualifying',
  '19 JAPAN \u2014 Tokyo Grand Slam judo opens',
  '20 CONCACAF \u2014 Jamaica v Canada final',
  '21 UK \u2014 Chelsea v Liverpool, 12:30',
  '22 AFRICA \u2014 Pirates v Berkane, CAF CL',
  '23 US \u2014 NBA Cup QFs: Grizzlies-Blazers',
  '24 US \u2014 Georgia-Texas; Indiana-UCLA',
  '25 CHESS \u2014 Sindarov leads Gukesh 5.5-3.5',
  '26 NZ \u2014 Fire risk as east hits 32C',
  '27 UN \u2014 World Soil Day on compaction',
  '28 UN \u2014 Volunteer Day closes UN year',
  '29 FAITH \u2014 Hanukkah begins at dusk',
  '30 THAILAND \u2014 National & Father\u2019s Day',
  '31 AUSTRALIA \u2014 Sydney cools, bans stay',
];
const DATECHECK_1 = 'Putin-Modi Delhi summit (4 Dec) \u00b7 F-16 down off Iran, pilot rescued (4 Dec) \u00b7 US payrolls -6,000 (4 Dec) \u00b7 Vance Iran message (3 Dec) \u00b7 Mauritania boat disaster (1 Dec)';
const DATECHECK_2 = 'Sarov nuclear-site blast, 5 dead (4 Dec) \u00b7 Bolton jailed 6 months (4 Dec) \u00b7 Cuba leaflet plane (4 Dec) \u00b7 Kim returns from China (4 Dec) \u00b7 RBI hikes repo to 6.00% (4 Dec)';

function tagColor(tag: string): RGB {
  if (tag === 'TODAY') return GREEN;
  if (tag === 'OFFICIAL') return BLUE;
  return [146, 108, 20];
}
function tagBg(tag: string): RGB {
  if (tag === 'TODAY') return GREEN_LT;
  if (tag === 'OFFICIAL') return BLUE_LT;
  return [244, 230, 190];
}
function drawTag(x: number, y: number, tag: string): number {
  const w = tw(tag, 1) + 10;
  rect(x, y, w, 12, tagBg(tag));
  frame(x, y, w, 12, tagColor(tag), 1);
  drawText(x + 5, y + 2, tag, tagColor(tag), 1);
  return w;
}
function drawBadge(x: number, y: number, n: number): void {
  fillCircle(x + 8, y + 8, 8, BRICK);
  ring(x + 8, y + 8, 8, GOLD_LT);
  drawText(x + 8 - (n < 10 ? 3 : 6), y + 5, String(n), WHITE, 1);
}

// ---------- layout ----------
const MX = 16;
const CW = W - 2 * MX; // 992

function build(): void {
  rect(0, 0, W, H, CREAM);
  for (let gy = 0; gy < H; gy++) for (let gx = 0; gx < W; gx++) {
    if ((gx * 7 + gy * 11) % 53 === 0) px(gx, gy, [240, 233, 216]);
  }

  // ---- masthead ----
  rect(0, 0, W, 88, NAVY);
  rect(0, 86, W, 2, GOLD);
  centerText(0, W, 10, 'MAKE.FUN \u00b7 NEWS-IMAGE \u00b7 SATURDAY EDITION', GOLD_LT, 1);
  centerText(0, W, 28, 'Saturday 5 December 2026', GOLD, 4);
  centerText(0, W, 66, 'THE WORLD IN ONE DAY \u2014 31 DATED STORIES FROM 6 CONTINENTS', WHITE, 1);

  // ---- ticker ----
  rect(0, 88, W, 22, BRICK);
  centerText(0, W, 95, 'GAMBIA VOTES \u00b7 FORT HOOD EXECUTION \u00b7 UKRAINE POWER CUTS \u00b7 BITCOIN BELOW $44,000 \u00b7 SPICEJET GROUNDS FLEET \u00b7 PAPUA TOLL 62 \u00b7 DOHA FORUM OPENS', WHITE, 1);

  // ---- timeline ----
  drawText(MX, 116, 'THE DAY IN UTC', NAVY, 1);
  hline(MX + 96, 119, CW - 96, NAVY);
  const tStep = (CW - 96) / 8;
  TIMELINE.forEach(([t, label], i) => {
    const cx = Math.round(MX + 96 + tStep * i + tStep / 2);
    fillCircle(cx, 119, 4, BRICK);
    centerText(cx - 40, 80, 126, t, BRICK, 1);
    const ls = wrap(label, 108, 1);
    ls.forEach((ln, j) => centerText(cx - 54, 108, 136 + j * 9, ln, INK, 1));
  });

  // ---- numbers strip (roomy: number on its own line, label below) ----
  drawText(MX, 156, 'THE DAY IN NUMBERS', NAVY, 1);
  const nbW = Math.floor((CW - 5 * 8) / 6);
  NUMBERS.forEach(([num, label], i) => {
    const bx = MX + i * (nbW + 8);
    rect(bx, 170, nbW, 44, PAPER);
    frame(bx, 170, nbW, 44, GOLD, 1);
    centerText(bx, nbW, 177, num, BRICK, 2);
    const ls = wrap(label, nbW - 16, 1);
    ls.forEach((ln, j) => centerText(bx, nbW, 195 + j * 9, ln, MUTED, 1));
  });

  // ---- heroes ----
  const heroY = 222, heroH = 256, heroW = Math.floor((CW - 2 * 12) / 3);
  HEROES.forEach((s, i) => {
    const hx = MX + i * (heroW + 12);
    rect(hx, heroY, heroW, heroH, PAPER);
    frame(hx, heroY, heroW, heroH, NAVY, 1);
    // header band
    rect(hx, heroY, heroW, 22, NAVY);
    drawBadge(hx + 4, heroY + 3, s.n);
    drawText(hx + 26, heroY + 7, s.kicker, GOLD_LT, 1);
    // scene
    SCENES[s.scene]!(hx + 1, heroY + 23, heroW - 2, 92);
    hline(hx, heroY + 115, heroW, LINE);
    // headline
    const hl = wrap(s.head, heroW - 20, 2);
    hl.forEach((ln, j) => drawText(hx + 10, heroY + 122 + j * 16, ln, NAVY, 2));
    const headH = hl.length * 16;
    // body
    const bodyY = heroY + 122 + headH + 4;
    const bl = wrap(s.body, heroW - 20, 1);
    bl.slice(0, 5).forEach((ln, j) => drawText(hx + 10, bodyY + j * 9, ln, INK, 1));
    // why-it-matters box
    const whyY = heroY + heroH - 52;
    rect(hx + 8, whyY, heroW - 16, 30, [250, 240, 210]);
    frame(hx + 8, whyY, heroW - 16, 30, GOLD, 1);
    drawText(hx + 14, whyY + 3, 'WHY IT MATTERS', BRICK, 1);
    const wl = wrap(s.why!, heroW - 28, 1);
    wl.slice(0, 2).forEach((ln, j) => drawText(hx + 14, whyY + 13 + j * 9, ln, INK, 1));
    // source + tag
    drawText(hx + 10, heroY + heroH - 14, s.src, MUTED, 1);
    drawTag(hx + heroW - tw(s.tag, 1) - 16, heroY + heroH - 16, s.tag);
  });

  // ---- 10 panels, 2 rows x 5 ----
  const panY0 = 490, panH = 136, panW = Math.floor((CW - 4 * 8) / 5);
  PANELS.forEach((s, i) => {
    const row = Math.floor(i / 5), col = i % 5;
    const px0 = MX + col * (panW + 8);
    const py0 = panY0 + row * (panH + 8);
    rect(px0, py0, panW, panH, PAPER);
    frame(px0, py0, panW, panH, LINE, 1);
    SCENES[s.scene]!(px0 + 1, py0 + 1, panW - 2, 50);
    drawBadge(px0 + 4, py0 + 4, s.n);
    drawText(px0 + 8, py0 + 56, s.kicker, BRICK, 1);
    const hl = wrap(s.head, panW - 16, 2);
    hl.slice(0, 2).forEach((ln, j) => drawText(px0 + 8, py0 + 67 + j * 15, ln, NAVY, 2));
    const bl = wrap(s.body, panW - 16, 1);
    bl.slice(0, 3).forEach((ln, j) => drawText(px0 + 8, py0 + 97 + j * 9, ln, INK, 1));
    drawText(px0 + 8, py0 + panH - 12, s.src, MUTED, 1);
    drawTag(px0 + panW - tw(s.tag, 1) - 14, py0 + panH - 15, s.tag);
  });

  // ---- map + ALSO ----
  const mapY = 786;
  drawText(MX, mapY - 14, 'WHERE IT HAPPENED \u2014 13 PLACES PINNED', NAVY, 1);
  drawText(MX + 520, mapY - 14, 'ALSO ON 5 DECEMBER \u2014 18 MORE', NAVY, 1);
  drawMap(MX, mapY, 500, 128);
  const alsoX = MX + 520, alsoW = CW - 520;
  const colW = Math.floor((alsoW - 8) / 2);
  ALSO.forEach((item, i) => {
    const col = Math.floor(i / 9), row = i % 9;
    drawText(alsoX + col * (colW + 8), mapY + 4 + row * 14, item, INK, 1);
  });

  // ---- date check strip ----
  const dcY = 920;
  rect(0, dcY, W, 52, NAVY);
  rect(0, dcY, W, 2, GOLD);
  drawText(MX, dcY + 7, 'DATE CHECK \u2014 NOT 5 DECEMBER, SO LEFT OUT', GOLD_LT, 1);
  drawText(MX, dcY + 21, DATECHECK_1, WHITE, 1);
  drawText(MX, dcY + 33, DATECHECK_2, WHITE, 1);

  // ---- footer ----
  drawText(MX, 984, 'LEGEND: CONFIRMED = reported by 2+ outlets \u00b7 OFFICIAL = court, agency or company data \u00b7 TODAY = set for 5 Dec 2026', NAVY, 1);
  drawText(MX, 997, 'All 31 items dated 5 Dec 2026 (any time zone) \u00b7 Original editorial vector art, not photos \u00b7 Sources: IEC, AP, Reuters, Ukrenergo, IAEA, SEC, UEFA, EFE, WHO', INK, 1);
  centerText(0, W, 1012, 'THE WORLD IN ONE DAY \u2014 SATURDAY 5 DECEMBER 2026', MUTED, 1);
}

// ---------- run ----------
build();
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
const png = encodePNG();
writeFileSync(join(outDir, 'entry.png'), png);
console.log(`wrote ${join(outDir, 'entry.png')} (${png.length} bytes, ${W}x${H})`);
