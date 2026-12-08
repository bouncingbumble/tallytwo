// App Store screenshots, raw: six screens per language at the two iPhone sizes App Store Connect
// asks for, landscape. scripts/captions.py then frames the first three with a caption.
//
//   npm i --no-save playwright      (once)
//   NODE_ENV=development node scripts/screenshots.mjs
//                                   -> .shots/<lang>/<size>/<n>-<screen>.png
//
// Runs its own dev server (the screens are reached through the dev-only window.__tally hook).
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PORT = 5198;
const base = `http://localhost:${PORT}`;
const OUT = fileURLToPath(new URL("../.shots", import.meta.url)); // gitignored
const LANGS = ["en", "zh-Hant", "zh-Hans"];
// logical points x scale: 6.9" is 2868x1320, 6.3" is 2622x1206 (App Store); play is 1920x1080
// (Google Play takes nothing wider than 2:1). `node scripts/screenshots.mjs play` shoots one size.
const ALL_SIZES = { "6.9": { width: 956, height: 440, scale: 3 }, "6.3": { width: 874, height: 402, scale: 3 }, play: { width: 960, height: 540, scale: 2 } };
const SIZES = process.argv[2] ? { [process.argv[2]]: ALL_SIZES[process.argv[2]] } : ALL_SIZES;
const SEED = 3;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// before the hook exists (Vite reloads the page once while it optimises dependencies) there is nothing to read
const probe = (page) => page.evaluate(() => window.__tally?.probe() ?? { targets: {} }).catch(() => ({ targets: {} }));

async function waitTarget(page, id, timeout = 20000) {
  const t0 = Date.now();
  for (;;) {
    const t = (await probe(page)).targets[id];
    if (t?.visible && t.enabled) return t;
    if (Date.now() - t0 > timeout) throw new Error(`control ${id} never became live`);
    await sleep(50);
  }
}

async function tap(page, id, k) {
  await waitTarget(page, id);
  await sleep(150);
  const t = await waitTarget(page, id);
  await page.mouse.click((t.x + t.w / 2) * k, (t.y + t.h / 2) * k);
}

/** A week of daily results ending yesterday, so the daily sheet shows a record and a streak. */
function dailyBook() {
  const results = {};
  const totals = [12, -4, 23, 7, 31, -9];
  const places = [2, 3, 1, 2, 1, 4];
  totals.forEach((total, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (totals.length - i));
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    results[day] = { rounds: 3, total, place: places[i], done: true, scores: [] };
  });
  return JSON.stringify({ results, practice: {} });
}

async function shoot(browser, lang, size, viewport) {
  const ctx = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: viewport.scale, isMobile: true, hasTouch: true, locale: lang === "en" ? "en-US" : lang });
  const page = await ctx.newPage();
  const book = dailyBook();
  await page.addInitScript((b) => {
    localStorage.setItem("tallytwo.settings", JSON.stringify({ opts: { gameSpeed: "normal", hints: true, swipeHintSeen: true } }));
    localStorage.setItem("tallytwo.daily", b);
  }, book);
  const dir = `${OUT}/${lang}/${size}`;
  mkdirSync(dir, { recursive: true });
  const snap = async (name) => {
    await sleep(700);
    await page.screenshot({ path: `${dir}/${name}.png` });
  };
  const k = viewport.height / 440;
  await page.goto(`${base}/?lang=${lang}&seed=${SEED}`);
  await waitTarget(page, "title.deal", 30000);
  await sleep(800);
  await snap("1-title");
  if (size === "6.9") {
    // the Lunar New Year title, for the In-App Event art (scripts/captions.py)
    await page.goto(`${base}/?lang=${lang}&seed=${SEED}&season=lny`);
    await waitTarget(page, "title.deal", 30000);
    await sleep(1500);
    mkdirSync(`${OUT}/events`, { recursive: true });
    await page.screenshot({ path: `${OUT}/events/${lang}-lny.png` });
  }

  for (const [n, s] of [["3-daily", "daily"], ["5-settings", "settings"], ["6-howto", "howto"]]) {
    await page.evaluate((x) => window.__tally.sheet.set(x), s);
    await sleep(600);
    await snap(n);
    await page.evaluate(() => window.__tally.sheet.set("none"));
    await sleep(400);
  }

  // the table, mid-trick on the player's turn, once any speech bubble has gone
  await tap(page, "title.deal", k);
  for (let i = 0; i < 100 && !(await probe(page)).table?.dealing; i++) await sleep(20);
  const f = (await probe(page)).table.felt;
  await page.mouse.click((f.x + f.w / 2) * k, (f.y + f.h / 2) * k);
  for (let i = 0; i < 100 && (await probe(page)).table?.dealing !== false; i++) await sleep(50);
  await sleep(500);
  await page.evaluate(() => {
    const s = window.__tally.store;
    for (let i = 0; i < 9 && s.game?.phase === "playing"; i++) {
      const g = s.game;
      if (g.turn !== 0) s.actAi(g.turn, "medium");
      else {
        const legal = s.view.legal;
        s.act(legal.length ? { type: "PLAY", player: 0, cards: legal[0].cards } : { type: "PASS", player: 0 });
      }
    }
    // stop on the player's turn
    for (let i = 0; i < 4 && s.game.turn !== 0; i++) s.actAi(s.game.turn, "medium");
  });
  for (let i = 0; i < 60 && (await page.evaluate(() => window.__tally.store.view.barks.length)); i++) await sleep(100);
  await sleep(1200);
  await snap("2-table");

  // the WANTED poster at the end of the round
  await page.evaluate(() => {
    const s = window.__tally.store;
    for (let i = 0; i < 600 && s.game?.phase === "playing"; i++) {
      const g = s.game;
      if (g.turn !== 0) s.actAi(g.turn, "medium");
      else {
        const legal = s.view.legal;
        s.act(legal.length ? { type: "PLAY", player: 0, cards: legal[legal.length - 1].cards } : { type: "PASS", player: 0 });
      }
    }
  });
  await waitTarget(page, "poster.next", 20000);
  await sleep(2500);
  await snap("4-poster");
  await ctx.close();
}

const root = fileURLToPath(new URL("..", import.meta.url));
const server = spawn("npx", ["vite", "--port", String(PORT), "--strictPort"], { cwd: root, stdio: "ignore", detached: true });
process.on("exit", () => {
  try {
    process.kill(-server.pid);
  } catch {}
});
let ok = false;
for (let i = 0; i < 150 && !ok; i++) {
  ok = await fetch(base).then((r) => r.ok, () => false);
  if (!ok) await sleep(100);
}
if (!ok) throw new Error(`the dev server did not come up on ${base}`);

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const lang of LANGS) for (const [size, viewport] of Object.entries(SIZES)) {
  await shoot(browser, lang, size, viewport);
  console.log(`ok ${lang} ${size}`);
}
await browser.close();
process.exit(0);
