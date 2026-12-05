// The Sunday Globe — one-page newspaper of Sunday 6 December 2026.
// Pure Node 22, no dependencies, no network. Renders a 1024x1024 PNG with a
// hand-rolled 5x7 bitmap font and a hand-rolled PNG encoder (node:zlib).
// Usage: node main.ts [/output/entry.png]

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// ---------------------------------------------------------------- PNG ----
// CRC-32 (IEEE) table.
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

// Encode an RGB buffer (width*height*3) as a PNG.
function encodePNG(width: number, height: number, rgb: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0; // filter: none
    Buffer.from(rgb.buffer, y * width * 3, width * 3).copy(raw, y * (1 + width * 3) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------- font ------
// 5x7 bitmap font on an 8-row grid (row 7 holds descenders for g, j, p, q, y).
type Glyph = string[];
const FONT: Record<string, Glyph> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001", "....."],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110", "....."],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110", "....."],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110", "....."],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111", "....."],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000", "....."],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111", "....."],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001", "....."],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110", "....."],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100", "....."],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001", "....."],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111", "....."],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001", "....."],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001", "....."],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110", "....."],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000", "....."],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101", "....."],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001", "....."],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110", "....."],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100", "....."],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110", "....."],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100", "....."],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001", "....."],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001", "....."],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100", "....."],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111", "....."],
  a: [".....", ".....", ".###.", "....#", ".####", "#...#", ".####", "....."],
  b: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####.", "....."],
  c: [".....", ".....", ".###.", "#...#", "#....", "#...#", ".###.", "....."],
  d: ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####", "....."],
  e: [".....", ".....", ".###.", "#...#", "#####", "#....", ".###.", "....."],
  f: ["..##.", ".#..#", ".#...", "####.", ".#...", ".#...", ".#...", "....."],
  g: [".....", ".....", ".####", "#...#", "#...#", ".####", "....#", ".###."],
  h: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "#...#", "....."],
  i: ["..#..", ".....", ".##..", "..#..", "..#..", "..#..", ".###.", "....."],
  j: ["...#.", ".....", "..##.", "...#.", "...#.", "...#.", "...#.", ".##.."],
  k: ["#....", "#....", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "....."],
  l: [".##..", "..#..", "..#..", "..#..", "..#..", "..#..", ".###.", "....."],
  m: [".....", ".....", "##.#.", "#.#.#", "#.#.#", "#.#.#", "#.#.#", "....."],
  n: [".....", ".....", "####.", "#...#", "#...#", "#...#", "#...#", "....."],
  o: [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###.", "....."],
  p: [".....", ".....", "####.", "#...#", "#...#", "####.", "#....", "#...."],
  q: [".....", ".....", ".####", "#...#", "#...#", ".####", "....#", "....#"],
  r: [".....", ".....", "#.##.", "##..#", "#....", "#....", "#....", "....."],
  s: [".....", ".....", ".####", "#....", ".###.", "....#", "####.", "....."],
  t: [".#...", ".#...", "####.", ".#...", ".#...", ".#...", "..##.", "....."],
  u: [".....", ".....", "#...#", "#...#", "#...#", "#..##", ".##.#", "....."],
  v: [".....", ".....", "#...#", "#...#", "#...#", ".#.#.", "..#..", "....."],
  w: [".....", ".....", "#...#", "#...#", "#.#.#", "#.#.#", ".#.#.", "....."],
  x: [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "....."],
  y: [".....", ".....", "#...#", "#...#", "#..##", ".##.#", "...#.", ".##.."],
  z: [".....", ".....", "#####", "...#.", "..#..", ".#...", "#####", "....."],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###.", "....."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###.", "....."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####", "....."],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####.", "....."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#.", "....."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###.", "....."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###.", "....."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#...", "....."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###.", "....."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###.", "....."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##..", "....."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#...", ".#..."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", ".....", "....."],
  "—": [".....", ".....", ".....", "#####", "#####", ".....", ".....", "....."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", ".....", "....."],
  ";": [".....", ".##..", ".##..", ".....", ".##..", ".##..", ".#...", ".#..."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#..", "....."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#..", "....."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", ".....", "....."],
  '"': [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", ".....", "....."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#.", "....."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#...", "....."],
  "/": ["....#", "...#.", "...#.", "..#..", ".#...", ".#...", "#....", "....."],
  "&": [".###.", "#...#", "#.#..", ".#...", "#.#.#", "#..#.", "#.#.#", ".###."],
  "%": ["##..#", "##.#.", "...#.", "..#..", ".#...", "#.#.#", "#..##", "....."],
  $: ["..#..", ".####", "#.#.#", ".#...", ".###.", "..#.#", "####.", "..#.."],
  "•": [".....", ".....", ".###.", ".###.", ".###.", ".....", ".....", "....."],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", ".....", "....."],
  "=": [".....", ".....", "#####", ".....", "#####", ".....", ".....", "....."],
};

// ------------------------------------------------------------ canvas -----
type RGB = [number, number, number];
const W = 1024;
const H = 1024;

class Canvas {
  buf = new Uint8Array(W * H * 3);
  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    this.buf[i] = c[0];
    this.buf[i + 1] = c[1];
    this.buf[i + 2] = c[2];
  }
  fill(c: RGB): void {
    for (let i = 0; i < this.buf.length; i += 3) {
      this.buf[i] = c[0];
      this.buf[i + 1] = c[1];
      this.buf[i + 2] = c[2];
    }
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }
  hline(x: number, y: number, w: number, c: RGB, t = 1): void {
    this.rect(x, y, w, t, c);
  }
  vline(x: number, y: number, h: number, c: RGB, t = 1): void {
    this.rect(x, y, t, h, c);
  }
  // Bresenham line.
  line(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 1): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      if (t === 1) this.set(x, y, c);
      else this.rect(x - Math.floor(t / 2), y - Math.floor(t / 2), t, t, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }
  circle(cx: number, cy: number, r: number, c: RGB): void {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (x * x + y * y <= r * r) this.set(cx + x, cy + y, c);
  }
  ring(cx: number, cy: number, r: number, c: RGB, t = 2): void {
    for (let a = 0; a < 360; a += 1) {
      const rad = (a * Math.PI) / 180;
      for (let k = 0; k < t; k++)
        this.set(Math.round(cx + (r - k) * Math.cos(rad)), Math.round(cy + (r - k) * Math.sin(rad)), c);
    }
  }
  triangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
    const minY = Math.min(y0, y1, y2);
    const maxY = Math.max(y0, y1, y2);
    for (let y = minY; y <= maxY; y++) {
      const xs: number[] = [];
      const edges: Array<[number, number, number, number]> = [
        [x0, y0, x1, y1],
        [x1, y1, x2, y2],
        [x2, y2, x0, y0],
      ];
      for (const [ax, ay, bx, by] of edges) {
        if ((ay <= y && by > y) || (by <= y && ay > y)) {
          xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
        }
      }
      if (xs.length >= 2) {
        const lo = Math.min(...xs);
        const hi = Math.max(...xs);
        for (let x = Math.ceil(lo); x <= hi; x++) this.set(x, y, c);
      }
    }
  }
  roundRect(x: number, y: number, w: number, h: number, r: number, c: RGB): void {
    this.rect(x + r, y, w - 2 * r, h, c);
    this.rect(x, y + r, w, h - 2 * r, c);
    this.circle(x + r, y + r, r, c);
    this.circle(x + w - r - 1, y + r, r, c);
    this.circle(x + r, y + h - r - 1, r, c);
    this.circle(x + w - r - 1, y + h - r - 1, r, c);
  }
  roundRectOutline(x: number, y: number, w: number, h: number, r: number, c: RGB, t = 1): void {
    // Outline via four bars + corner arcs approximated by rings.
    this.rect(x + r, y, w - 2 * r, t, c);
    this.rect(x + r, y + h - t, w - 2 * r, t, c);
    this.rect(x, y + r, t, h - 2 * r, c);
    this.rect(x + w - t, y + r, t, h - 2 * r, c);
    this.ring(x + r, y + r, r, c, t);
    this.ring(x + w - r - 1, y + r, r, c, t);
    this.ring(x + r, y + h - r - 1, r, c, t);
    this.ring(x + w - r - 1, y + h - r - 1, r, c, t);
  }
}

// -------------------------------------------------------------- text -----
function textWidth(text: string, scale: number): number {
  let w = 0;
  for (const ch of text) w += 6 * scale;
  return w - scale; // no trailing gap
}

function drawText(cv: Canvas, x: number, y: number, text: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of text) {
    const g = FONT[ch] ?? FONT["?"];
    for (let r = 0; r < 8; r++) {
      const row = g[r];
      for (let col = 0; col < 5; col++) {
        if (row[col] === "#" || row[col] === "1") {
          cv.rect(Math.round(cx + col * scale), Math.round(y + r * scale), Math.ceil(scale), Math.ceil(scale), c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function drawTextCentered(cv: Canvas, cx: number, y: number, text: string, scale: number, c: RGB): void {
  drawText(cv, Math.round(cx - textWidth(text, scale) / 2), y, text, scale, c);
}

function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const trial = cur ? cur + " " + word : word;
    if (textWidth(trial, scale) <= maxWidth || !cur) {
      cur = trial;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// Draw wrapped text; returns the y after the last line.
function drawBlock(
  cv: Canvas,
  x: number,
  y: number,
  text: string,
  maxWidth: number,
  scale: number,
  c: RGB,
  lineH: number,
  maxLines = 99,
): number {
  const lines = wrapText(text, maxWidth, scale).slice(0, maxLines);
  for (const line of lines) {
    drawText(cv, x, y, line, scale, c);
    y += lineH;
  }
  return y;
}

// ------------------------------------------------------------ colours ----
const PAPER: RGB = [246, 241, 227];
const INK: RGB = [28, 28, 28];
const RED: RGB = [158, 27, 27];
const NAVY: RGB = [31, 58, 95];
const GREEN: RGB = [46, 107, 52];
const MUTED: RGB = [96, 90, 78];
const CARD: RGB = [255, 253, 246];
const BORDER: RGB = [206, 196, 172];
const SKY: RGB = [207, 227, 238];
const SUN: RGB = [232, 178, 74];
const MT_FAR: RGB = [122, 138, 153];
const MT_NEAR: RGB = [91, 107, 122];
const GROUND: RGB = [201, 168, 106];
const TOWER: RGB = [52, 52, 52];

// ------------------------------------------------------------- data ------
interface Story {
  kicker: string;
  color: RGB;
  headline: string;
  body: string;
  source: string;
}

const LEAD_HEADLINE = "Pakistan ends siege at Reko Diq mine";
const LEAD_BODY =
  "Militants stormed the camp at the Reko Diq copper-gold mine in Balochistan before dawn on Saturday, killing five people and seizing about 30 hostages, including two Australians and two South Africans. Security forces rescued more than 950 workers and ended the operation on Saturday night. The Balochistan Liberation Front claimed the attack.";
const LEAD_SOURCE = "Source: BBC News — 6 December 2026";

const SMALL: Story[] = [
  {
    kicker: "AFRICA",
    color: NAVY,
    headline: "Gambia counts its marble votes",
    body: "Gambians voted on Saturday, dropping marbles into drums. President Barrow seeks a third term; results due tonight.",
    source: "Source: Reuters — 6 December 2026",
  },
  {
    kicker: "INDIA",
    color: RED,
    headline: "Modi closes police chiefs' meet",
    body: "PM Narendra Modi wraps up the police chiefs' conference in Tirupati, then travels to Madurai to visit a temple.",
    source: "Source: Press Information Bureau — 6 December 2026",
  },
  {
    kicker: "BUSINESS",
    color: GREEN,
    headline: "Bali forum unveils $194bn pipeline",
    body: "Indonesia's New Asia Forum closed with investor interest across a $194 billion pipeline and 30 deals signed.",
    source: "Source: Caixin — 6 December 2026",
  },
];

const WIDE: Story[] = [
  {
    kicker: "SPORT",
    color: NAVY,
    headline: "Belfast stages the Euro 2028 draw",
    body: "All 54 nations learn their groups tonight at 5pm in Belfast. England sit in pot one; the hosts all take part.",
    source: "Source: UEFA — 6 December 2026",
  },
  {
    kicker: "AMERICA",
    color: RED,
    headline: "Trump names Waltz press secretary",
    body: "President Donald Trump has named UN Ambassador Mike Waltz as White House press secretary from 1 January 2027.",
    source: "Source: BBC News — 6 December 2026",
  },
];

// ----------------------------------------------------- lead illustration -
function drawMineScene(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, SKY);
  cv.circle(x + w - 52, y + 46, 30, SUN);
  cv.circle(x + w - 52, y + 46, 22, [240, 196, 96]);
  // Far mountains.
  cv.triangle(x, y + h - 70, x + 90, y + 40, x + 190, y + h - 70, MT_FAR);
  cv.triangle(x + 130, y + h - 70, x + 250, y + 20, x + 360, y + h - 70, MT_FAR);
  // Near ridge.
  cv.triangle(x, y + h - 60, x + 170, y + 110, x + 330, y + h - 60, MT_NEAR);
  // Ground.
  cv.rect(x, y + h - 62, w, 62, GROUND);
  cv.hline(x, y + h - 62, w, [170, 138, 84], 2);
  // Mine headframe tower (A-frame with wheel).
  const tx = x + 52;
  const ty = y + 96;
  cv.line(tx, ty + 118, tx + 26, ty, TOWER, 4);
  cv.line(tx + 52, ty + 118, tx + 26, ty, TOWER, 4);
  cv.line(tx + 8, ty + 88, tx + 44, ty + 88, TOWER, 3);
  cv.line(tx + 14, ty + 58, tx + 38, ty + 58, TOWER, 3);
  cv.ring(tx + 26, ty - 6, 12, TOWER, 3);
  // Camp buildings.
  cv.rect(x + 150, y + h - 118, 74, 56, [240, 235, 218]);
  cv.rect(x + 150, y + h - 118, 74, 8, RED);
  cv.rect(x + 232, y + h - 104, 56, 42, [226, 220, 200]);
  cv.rect(x + 232, y + h - 104, 56, 7, NAVY);
  for (let i = 0; i < 3; i++) cv.rect(x + 160 + i * 20, y + h - 100, 10, 12, NAVY);
  for (let i = 0; i < 2; i++) cv.rect(x + 240 + i * 20, y + h - 88, 10, 12, NAVY);
  // Fence posts along the road.
  for (let i = 0; i < 7; i++) {
    const fx = x + 300 + i * 8;
    cv.vline(fx, y + h - 34, 14, TOWER, 2);
  }
  cv.hline(x + 298, y + h - 30, 58, TOWER, 2);
  // Frame.
  cv.roundRectOutline(x, y, w, h, 6, INK, 2);
}

// ------------------------------------------------------------ layout -----
function build(): Canvas {
  const cv = new Canvas();
  cv.fill(PAPER);

  // Masthead.
  drawTextCentered(cv, W / 2, 26, "THE WORLD IN ONE PAGE", 2, RED);
  drawTextCentered(cv, W / 2, 56, "THE SUNDAY GLOBE", 7, INK);
  cv.hline(30, 124, W - 60, INK, 4);
  cv.hline(30, 132, W - 60, INK, 1);
  drawText(cv, 30, 144, "SUNDAY, 6 DECEMBER 2026", 2, INK);
  drawText(cv, W - 30 - textWidth("LATE EDITION", 2), 144, "LATE EDITION", 2, INK);
  cv.hline(30, 168, W - 60, INK, 1);

  // ---- Lead story -------------------------------------------------------
  const lx = 30;
  const lw = 590;
  let y = 186;
  drawText(cv, lx, y, "LEAD  •  PAKISTAN", 2, RED);
  y += 30;
  y = drawBlock(cv, lx, y, LEAD_HEADLINE, lw, 4, INK, 36);
  y += 10;
  y = drawBlock(cv, lx, y, LEAD_BODY, lw, 2, INK, 17);
  y += 12;
  drawText(cv, lx, y, LEAD_SOURCE, 2, RED);

  // Lead illustration, right of the text.
  drawMineScene(cv, 640, 186, 354, 262);
  drawText(cv, 640, 462, "The Reko Diq mine camp.", 2, MUTED);

  // ---- Section divider --------------------------------------------------
  cv.hline(30, 508, W - 60, INK, 3);
  drawText(cv, 30, 522, "THE WORLD TODAY", 2, INK);
  drawText(cv, W - 30 - textWidth("SIX STORIES, ONE PAGE", 2), 522, "SIX STORIES, ONE PAGE", 2, MUTED);

  // ---- Row 1: three small cards ----------------------------------------
  const cardY = 548;
  const cardH = 232;
  const cardW = 308;
  const gap = 20;
  SMALL.forEach((s, i) => {
    const x = 30 + i * (cardW + gap);
    cv.roundRect(x, cardY, cardW, cardH, 8, CARD);
    cv.roundRectOutline(x, cardY, cardW, cardH, 8, BORDER, 1);
    cv.rect(x + 8, cardY, cardW - 16, 5, s.color);
    let cy = cardY + 20;
    drawText(cv, x + 14, cy, s.kicker, 2, s.color);
    cy += 28;
    cy = drawBlock(cv, x + 14, cy, s.headline, cardW - 28, 2, INK, 18, 2);
    cy += 8;
    cy = drawBlock(cv, x + 14, cy, s.body, cardW - 28, 2, INK, 17, 5);
    cy += 10;
    cy = drawBlock(cv, x + 14, cy, s.source, cardW - 28, 2, s.color, 17, 2);
  });

  // ---- Row 2: two wide cards --------------------------------------------
  const wideY = 796;
  const wideH = 172;
  const wideW = 472;
  WIDE.forEach((s, i) => {
    const x = 30 + i * (wideW + gap);
    cv.roundRect(x, wideY, wideW, wideH, 8, CARD);
    cv.roundRectOutline(x, wideY, wideW, wideH, 8, BORDER, 1);
    cv.rect(x + 8, wideY, wideW - 16, 5, s.color);
    let cy = wideY + 20;
    drawText(cv, x + 16, cy, s.kicker, 2, s.color);
    cy += 28;
    cy = drawBlock(cv, x + 16, cy, s.headline, wideW - 32, 2, INK, 18, 2);
    cy += 8;
    cy = drawBlock(cv, x + 16, cy, s.body, wideW - 32, 2, INK, 17, 3);
    cy += 10;
    drawText(cv, x + 16, cy, s.source, 2, s.color);
  });

  // ---- Footer ------------------------------------------------------------
  cv.hline(30, 984, W - 60, INK, 1);
  drawTextCentered(cv, W / 2, 996, "Every story names its source and the date: 6 December 2026.", 2, MUTED);
  return cv;
}

// -------------------------------------------------------------- main -----
function main(): void {
  const out = process.argv[2] ?? "/output/entry.png";
  const dir = path.dirname(out);
  fs.mkdirSync(dir, { recursive: true });
  const cv = build();
  const png = encodePNG(W, H, cv.buf);
  fs.writeFileSync(out, png);
  const st = fs.statSync(out);
  console.log(`wrote ${out} (${W}x${H}, ${st.size} bytes)`);
  if (W > 1024 || H > 1024) throw new Error("dimensions exceed 1024x1024");
  if (st.size > 1048576) throw new Error("file exceeds 1 MiB");
  console.log("gate OK: within 1024x1024 and 1 MiB");
}

main();
