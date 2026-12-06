/**
 * Lunar New Year dressing (game/season.ts decides when): red lanterns, a garland of them, a gold 福
 * and the red-and-gold card back. Painters only; the scenes choose where.
 */
import { CSS } from "./theme";

const RED = "#c23a2c";
const RED_DARK = "#8c2219";
const CORD = "#3a2412";
const GOLD = "#e8b54a";
const FU_FONT = '"PingFang TC", "Heiti TC", "Noto Sans CJK TC", "Microsoft JhengHei", sans-serif';

/** The big lantern's box, at scale 1. */
export const LANTERN_W = 36;
export const LANTERN_H = 58;

/** A paper lantern, its top at (x, top), LANTERN_W x LANTERN_H times `s`. */
export function paintLantern(ctx: CanvasRenderingContext2D, x: number, top: number, s = 1): void {
  const r = (rx: number, ry: number, rw: number, rh: number) => ctx.fillRect(x + rx * s, top + ry * s, rw * s, rh * s);
  const w = LANTERN_W;
  ctx.fillStyle = CSS.amber; // the caps
  r(10, 0, w - 20, 5);
  r(10, 41, w - 20, 5);
  ctx.fillStyle = RED; // the paper, stepped round
  r(6, 5, w - 12, 36);
  r(2, 9, w - 4, 28);
  r(0, 14, w, 18);
  ctx.fillStyle = RED_DARK; // its ribs
  for (const rx of [9, w / 2 - 1, w - 11]) r(rx, 6, 2, 34);
  ctx.fillStyle = "rgba(255, 205, 120, 0.5)"; // lit from within
  r(12, 12, 6, 20);
  ctx.fillStyle = CSS.amber; // the tassel
  r(w / 2 - 1, 46, 2, 4);
  r(w / 2 - 4, 50, 8, 8);
}

/**
 * A garland across `w`: a cord swagging between pins `step` apart along y = `y`, a small lantern
 * (scale `s`) hanging from the bottom of each swag. `skip(x)` leaves a lantern out.
 */
export function paintGarland(ctx: CanvasRenderingContext2D, w: number, y: number, step: number, s: number, skip: (x: number) => boolean = () => false): void {
  const sag = step * 0.14;
  const n = Math.max(1, Math.round(w / step));
  const pitch = w / n;
  ctx.strokeStyle = CORD;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x0 = i * pitch;
    ctx.moveTo(x0, y);
    ctx.quadraticCurveTo(x0 + pitch / 2, y + 2 * sag, x0 + pitch, y);
  }
  ctx.stroke();
  for (let i = 0; i < n; i++) {
    const cx = (i + 0.5) * pitch;
    if (skip(cx)) continue;
    paintLantern(ctx, cx - (LANTERN_W * s) / 2, y + sag - 1, s);
  }
}

/**
 * A red diamond (a 斗方) with a gold edge and a gold 福, centred on (cx, cy), `size` across.
 * `print`: gold lines only, no red, as if printed on the felt.
 */
export function paintFu(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, print = false): void {
  const h = size / 2;
  const diamond = (d: number) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - d);
    ctx.lineTo(cx + d, cy);
    ctx.lineTo(cx, cy + d);
    ctx.lineTo(cx - d, cy);
    ctx.closePath();
  };
  if (print) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = Math.max(1.5, size * 0.03);
    diamond(h);
    ctx.stroke();
    diamond(h - size * 0.07);
    ctx.stroke();
  } else {
    diamond(h);
    ctx.fillStyle = GOLD;
    ctx.fill();
    diamond(h - Math.max(1.5, size * 0.05));
    ctx.fillStyle = RED;
    ctx.fill();
  }
  ctx.fillStyle = GOLD;
  ctx.font = `bold ${Math.round(size * 0.46)}px ${FU_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("福", cx, cy + size * 0.02);
}

/**
 * The festive card back: CELL_W x CELL_H art px (96 x 128), painted px by px and enlarged 3x like
 * the regular back's file. A red field in a cream border, a gold lattice and frame, 福 in the middle.
 */
export function festiveBack(): HTMLCanvasElement {
  const W = 96;
  const H = 128;
  const art = document.createElement("canvas");
  art.width = W;
  art.height = H;
  const c = art.getContext("2d")!;
  const px = (x: number, y: number, w = 1, h = 1) => c.fillRect(x, y, w, h);

  c.fillStyle = "#f6ecd2"; // the cream card, its corners stepped round
  px(0, 0, W, H);
  c.clearRect(0, 0, 3, 1);
  c.clearRect(0, 1, 1, 2);
  c.clearRect(1, 1, 1, 1);
  c.clearRect(W - 3, 0, 3, 1);
  c.clearRect(W - 1, 1, 1, 2);
  c.clearRect(W - 2, 1, 1, 1);
  c.clearRect(0, H - 1, 3, 1);
  c.clearRect(0, H - 3, 1, 2);
  c.clearRect(1, H - 2, 1, 1);
  c.clearRect(W - 3, H - 1, 3, 1);
  c.clearRect(W - 1, H - 3, 1, 2);
  c.clearRect(W - 2, H - 2, 1, 1);

  const m = 6; // the red field
  c.fillStyle = "#a8231b";
  px(m, m, W - 2 * m, H - 2 * m);
  // the lattice: darker red diagonals, gold studs where they cross
  for (let y = m + 4; y < H - m - 4; y++) {
    for (let x = m + 4; x < W - m - 4; x++) {
      const a = (x + y) % 10;
      const b = (x - y + 1000) % 10;
      if (a === 0 && b === 0) {
        c.fillStyle = GOLD;
        px(x, y);
      } else if (a === 0 || b === 0) {
        c.fillStyle = RED_DARK;
        px(x, y);
      }
    }
  }
  // two gold frames
  c.fillStyle = GOLD;
  const frame = (i: number) => {
    px(m + i, m + i, W - 2 * (m + i), 1);
    px(m + i, H - m - i - 1, W - 2 * (m + i), 1);
    px(m + i, m + i, 1, H - 2 * (m + i));
    px(W - m - i - 1, m + i, 1, H - 2 * (m + i));
  };
  frame(1);
  frame(3);
  // a gold coin in each corner of the inner frame
  for (const [x, y] of [
    [m + 6, m + 6],
    [W - m - 9, m + 6],
    [m + 6, H - m - 9],
    [W - m - 9, H - m - 9],
  ]) {
    px(x, y + 1, 3, 1);
    px(x + 1, y, 1, 3);
  }

  // the medallion: a gold-edged red diamond, then 福 drawn on its own and snapped to whole px
  const cx = W / 2;
  const cy = H / 2;
  const R = 24;
  for (let y = cy - R; y < cy + R; y++) {
    for (let x = cx - R; x < cx + R; x++) {
      const inset = R - (Math.abs(x + 0.5 - cx) + Math.abs(y + 0.5 - cy));
      if (inset < 0) continue;
      c.fillStyle = inset < 2 ? GOLD : inset < 4 ? RED_DARK : inset < 5 ? GOLD : RED;
      px(x, y);
    }
  }
  const glyph = document.createElement("canvas");
  glyph.width = W;
  glyph.height = H;
  const g = glyph.getContext("2d")!;
  g.fillStyle = "#000";
  g.font = `600 24px ${FU_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("福", cx, cy + 1);
  const data = g.getImageData(0, 0, W, H).data;
  c.fillStyle = GOLD;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] >= 140) px(x, y);

  const out = document.createElement("canvas");
  out.width = W * 3;
  out.height = H * 3;
  const o = out.getContext("2d")!;
  o.imageSmoothingEnabled = false;
  o.drawImage(art, 0, 0, W * 3, H * 3);
  return out;
}
