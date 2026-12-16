/**
 * The landscape behind the table: a gradient sky, a sun or a moon, four ridges of mountains and a
 * little drifting snow. The time of day moves on with every round of a match, from first light
 * to night. Painted on canvas once per change (the ridges are still), with only the snow
 * animated. WEB bucket.
 */

export interface Palette {
  name: string;
  skyTop: string;
  skyBottom: string;
  sun: string;
  sunGlow: string;
  /** Height of the sun's centre, as a fraction of the screen. */
  sunY: number;
  /** Far to near. */
  ridges: [string, string, string, string];
  snow: string;
  stars: number;
  /** Text and lines drawn over the sky (top half). */
  ink: string;
  inkSoft: string;
  /** Theme colour for the browser chrome. */
  chrome: string;
}

export const PALETTES: Palette[] = [
  {
    name: "first light",
    skyTop: "#3d4a6b",
    skyBottom: "#e9b3a0",
    sun: "#ffe2c8",
    sunGlow: "rgba(255,200,170,0.45)",
    sunY: 0.43,
    ridges: ["#9c8aa0", "#6f6585", "#4b4766", "#2c2c45"],
    snow: "rgba(255,240,235,0.8)",
    stars: 0.25,
    ink: "#fdf3ee",
    inkSoft: "rgba(253,243,238,0.62)",
    chrome: "#3d4a6b",
  },
  {
    name: "morning",
    skyTop: "#8fc1d9",
    skyBottom: "#f2e6cf",
    sun: "#fff8e6",
    sunGlow: "rgba(255,246,220,0.6)",
    sunY: 0.32,
    ridges: ["#b9cbd0", "#8aa6b0", "#5f7f8c", "#3a5462"],
    snow: "rgba(255,255,255,0.9)",
    stars: 0,
    ink: "#23323b",
    inkSoft: "rgba(35,50,59,0.55)",
    chrome: "#8fc1d9",
  },
  {
    name: "midday",
    skyTop: "#5fa7d6",
    skyBottom: "#d5ecf2",
    sun: "#ffffff",
    sunGlow: "rgba(255,255,255,0.55)",
    sunY: 0.26,
    ridges: ["#a7c7d3", "#7aa3b6", "#4f7891", "#2d4d63"],
    snow: "rgba(255,255,255,0.95)",
    stars: 0,
    ink: "#18303f",
    inkSoft: "rgba(24,48,63,0.55)",
    chrome: "#5fa7d6",
  },
  {
    name: "afternoon",
    skyTop: "#6a9bc4",
    skyBottom: "#f4d9a8",
    sun: "#fff1c9",
    sunGlow: "rgba(255,226,160,0.55)",
    sunY: 0.3,
    ridges: ["#c4b7a0", "#9b8f80", "#6c6a6a", "#3f4250"],
    snow: "rgba(255,250,240,0.9)",
    stars: 0,
    ink: "#2a2a33",
    inkSoft: "rgba(42,42,51,0.55)",
    chrome: "#6a9bc4",
  },
  {
    name: "golden hour",
    skyTop: "#5b6fa0",
    skyBottom: "#f6b27a",
    sun: "#ffd9a0",
    sunGlow: "rgba(255,170,100,0.55)",
    sunY: 0.4,
    ridges: ["#d0937b", "#a06a6a", "#6d4b5e", "#3a2c43"],
    snow: "rgba(255,230,210,0.85)",
    stars: 0,
    ink: "#fff4e8",
    inkSoft: "rgba(255,244,232,0.66)",
    chrome: "#5b6fa0",
  },
  {
    name: "dusk",
    skyTop: "#2b2f5a",
    skyBottom: "#c97a86",
    sun: "#ffc4b0",
    sunGlow: "rgba(240,140,140,0.45)",
    sunY: 0.47,
    ridges: ["#8a5f7d", "#5f4569", "#3e3150", "#221d33"],
    snow: "rgba(255,225,230,0.8)",
    stars: 0.35,
    ink: "#fbeef2",
    inkSoft: "rgba(251,238,242,0.62)",
    chrome: "#2b2f5a",
  },
  {
    name: "twilight",
    skyTop: "#151a36",
    skyBottom: "#4d5888",
    sun: "#e8ecff",
    sunGlow: "rgba(190,200,255,0.3)",
    sunY: 0.27,
    ridges: ["#3d4775", "#2d3560", "#20274a", "#121731"],
    snow: "rgba(220,228,255,0.75)",
    stars: 0.8,
    ink: "#e9edff",
    inkSoft: "rgba(233,237,255,0.6)",
    chrome: "#151a36",
  },
  {
    name: "night",
    skyTop: "#070a1a",
    skyBottom: "#1c2b4a",
    sun: "#f4f1e6",
    sunGlow: "rgba(200,220,255,0.22)",
    sunY: 0.25,
    ridges: ["#22304f", "#19243f", "#111a30", "#0a0f1f"],
    snow: "rgba(220,230,255,0.7)",
    stars: 1,
    ink: "#e6ecfa",
    inkSoft: "rgba(230,236,250,0.58)",
    chrome: "#070a1a",
  },
];

/** The palette for a round of a match (1-based); a longer match comes back round to dawn. */
export const paletteFor = (round: number, rounds: number): Palette => {
  const n = PALETTES.length;
  const i = rounds <= 1 ? 0 : Math.round(((round - 1) / Math.max(1, rounds - 1)) * (n - 1));
  return PALETTES[Math.max(0, Math.min(n - 1, i)) % n];
};

/** A seeded random, so the mountains are the same range every visit. */
function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A ridge line: midpoint displacement, `n` = 2^k + 1 points, values in about [-1, 1]. */
function ridge(seed: number, roughness: number): number[] {
  const r = rng(seed);
  const n = 129;
  const h: number[] = Array.from({ length: n }, () => 0);
  h[0] = r() * 2 - 1;
  h[n - 1] = r() * 2 - 1;
  let step = n - 1;
  let amp = 1;
  while (step > 1) {
    const half = step / 2;
    for (let i = half; i < n; i += step) h[i] = (h[i - half] + h[i + half]) / 2 + (r() * 2 - 1) * amp;
    amp *= roughness;
    step = half;
  }
  return h;
}

const RIDGES = [
  { seed: 11, rough: 0.55, base: 0.5, amp: 0.09 },
  { seed: 23, rough: 0.52, base: 0.58, amp: 0.075 },
  { seed: 37, rough: 0.5, base: 0.67, amp: 0.06 },
  { seed: 51, rough: 0.48, base: 0.76, amp: 0.045 },
].map((l) => ({ ...l, line: ridge(l.seed, l.rough) }));

function paint(c: HTMLCanvasElement, p: Palette, w: number, h: number, dpr: number): void {
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const g = c.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = g.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, p.skyTop);
  sky.addColorStop(1, p.skyBottom);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  if (p.stars > 0) {
    const r = rng(99);
    const count = Math.round(110 * p.stars);
    for (let i = 0; i < count; i++) {
      const x = r() * w;
      const y = Math.pow(r(), 1.6) * h * 0.55;
      const a = (0.25 + r() * 0.6) * p.stars * (1 - y / (h * 0.6));
      g.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      const s = r() < 0.1 ? 1.4 : 0.8;
      g.fillRect(x, y, s, s);
    }
  }

  // sun or moon, with a soft glow
  const sx = w * 0.64;
  const sy = h * p.sunY;
  const sr = Math.min(w, h) * 0.07;
  const glow = g.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 6);
  glow.addColorStop(0, p.sunGlow);
  glow.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  g.fillStyle = p.sun;
  g.beginPath();
  g.arc(sx, sy, sr, 0, Math.PI * 2);
  g.fill();

  // the ridges, far to near, each with a faint haze at its foot
  RIDGES.forEach((l, i) => {
    const col = p.ridges[i];
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, h);
    const n = l.line.length;
    for (let k = 0; k < n; k++) {
      const x = (k / (n - 1)) * w;
      const y = h * (l.base - l.line[k] * l.amp - (i === 0 ? Math.sin((k / (n - 1)) * Math.PI) * 0.05 : 0));
      g.lineTo(x, y);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    if (i < 3) {
      const haze = g.createLinearGradient(0, h * (l.base + 0.02), 0, h * (l.base + 0.12));
      haze.addColorStop(0, "rgba(255,255,255,0)");
      haze.addColorStop(1, "rgba(255,255,255,0.06)");
      g.fillStyle = haze;
      g.fillRect(0, h * (l.base - 0.1), w, h * 0.3);
    }
  });
}

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  phase: number;
}

export class Sky {
  readonly el: HTMLDivElement;
  #a: HTMLCanvasElement;
  #b: HTMLCanvasElement;
  #snow: HTMLCanvasElement;
  #front: "a" | "b" = "a";
  #palette: Palette | null = null;
  #flakes: Flake[] = [];
  #raf = 0;
  #last = 0;
  #reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor() {
    this.el = document.createElement("div");
    this.el.className = "sky";
    this.#a = document.createElement("canvas");
    this.#b = document.createElement("canvas");
    this.#snow = document.createElement("canvas");
    this.#a.className = "sky-layer";
    this.#b.className = "sky-layer";
    this.#snow.className = "sky-layer snow";
    this.#b.style.opacity = "0";
    this.el.append(this.#a, this.#b, this.#snow);
    const r = rng(7);
    for (let i = 0; i < 46; i++) this.#flakes.push({ x: r(), y: r(), r: 0.6 + r() * 1.6, vy: 0.012 + r() * 0.025, phase: r() * Math.PI * 2 });
    window.addEventListener("resize", () => this.#repaint());
  }

  get palette(): Palette {
    return this.#palette ?? PALETTES[0];
  }

  set(p: Palette): void {
    if (p === this.#palette) return;
    this.#palette = p;
    const next = this.#front === "a" ? this.#b : this.#a;
    const prev = this.#front === "a" ? this.#a : this.#b;
    paint(next, p, innerWidth, innerHeight, Math.min(2, devicePixelRatio || 1));
    next.style.opacity = "1";
    prev.style.opacity = "0";
    this.#front = this.#front === "a" ? "b" : "a";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", p.chrome);
    document.documentElement.style.setProperty("--ink", p.ink);
    document.documentElement.style.setProperty("--ink-soft", p.inkSoft);
  }

  #repaint(): void {
    const front = this.#front === "a" ? this.#a : this.#b;
    paint(front, this.palette, innerWidth, innerHeight, Math.min(2, devicePixelRatio || 1));
  }

  start(): void {
    if (this.#raf || this.#reduced) return;
    const loop = (now: number) => {
      this.#raf = requestAnimationFrame(loop);
      // ~30 fps is plenty for snow and saves battery
      if (now - this.#last < 32) return;
      const dt = Math.min(0.1, (now - this.#last) / 1000);
      this.#last = now;
      this.#drawSnow(dt, now / 1000);
    };
    this.#raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.#raf);
    this.#raf = 0;
  }

  #drawSnow(dt: number, t: number): void {
    const c = this.#snow;
    const w = innerWidth;
    const h = innerHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.fillStyle = this.palette.snow;
    for (const f of this.#flakes) {
      f.y += f.vy * dt * 2.2;
      if (f.y > 1.02) {
        f.y = -0.02;
        f.x = Math.random();
      }
      const x = (f.x + Math.sin(t * 0.4 + f.phase) * 0.015) * w;
      g.globalAlpha = 0.35 + 0.4 * (f.r / 2.2);
      g.beginPath();
      g.arc(x, f.y * h, f.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
}
