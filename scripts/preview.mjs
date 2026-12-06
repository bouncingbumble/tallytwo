// App Store preview video, one per language: the title, a deal, a round played with taps and
// flicks, the WANTED poster. 1920x886 at 30 fps (the iPhone landscape preview size), with the
// game's music. The page clock is stepped a frame at a time, so the capture is smooth however
// slow the renderer.
//
//   NODE_ENV=development node scripts/preview.mjs   -> store/<lang>/preview.mp4
import { chromium } from "playwright";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PORT = 5197;
const base = `http://localhost:${PORT}`;
const root = fileURLToPath(new URL("..", import.meta.url));
const LANGS = (process.argv[2] ?? "en,zh-Hant,zh-Hans").split(",");
const SEED = 16; // a deal the player wins, playing as below
const FPS = 30;
const MAX_S = 28; // the App Store allows 15-30 s

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const probe = (page) => page.evaluate(() => window.__tally?.probe() ?? { targets: {} }).catch(() => ({ targets: {} }));

async function record(browser, lang) {
  const dir = `${root}.shots/preview-${lang}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 443 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem("tallytwo.settings", JSON.stringify({ opts: { gameSpeed: "fast", hints: false, swipeHintSeen: true } })));
  await page.clock.install();
  await page.goto(`${base}/?lang=${lang}&seed=${SEED}`);
  for (let i = 0; i < 300 && !(await probe(page)).targets["title.deal"]?.visible; i++) await sleep(100);
  await sleep(1500);
  await page.clock.pauseAt(Date.now() + 1000);
  const k = 443 / 440;

  let n = 0; // frames captured
  let step = 0; // frames run
  let live = true; // false: the middle of the round runs on uncaptured (a jump cut)
  const frames = async (count) => {
    for (let i = 0; i < count && n < MAX_S * FPS; i++) {
      await page.clock.runFor(step++ % 3 === 2 ? 34 : 33);
      if (live) await page.screenshot({ path: `${dir}/${String(n++).padStart(4, "0")}.jpg`, type: "jpeg", quality: 92 });
    }
  };
  const click = async (x, y) => {
    await page.mouse.move(x * k, y * k);
    await page.mouse.down();
    await frames(2);
    await page.mouse.up();
  };
  const at = async (id) => {
    const t = (await probe(page)).targets[id];
    return t?.visible && t.enabled ? t : null;
  };

  await frames(60); // the title
  const deal = await at("title.deal");
  await click(deal.x + deal.w / 2, deal.y + deal.h / 2);
  await frames(15);
  for (let i = 0; i < 150 && (await probe(page)).table?.dealing !== false; i++) await frames(1);
  await frames(10);

  // the player's moves come from the regulars' own AI (Card sharp), played by hand
  const finish = async () => {
    for (let guard = 0; guard < 3000 && n < (MAX_S - 3) * FPS; guard++) {
      const s = await page.evaluate(() => {
        const g = window.__tally.store.game;
        return { phase: g?.phase, turn: g?.turn, fewest: Math.min(...(g?.players.map((p) => p.hand.length) ?? [0])) };
      });
      if (s.phase !== "playing") return true;
      // cut from the opening plays to the last few
      live = n < 16 * FPS || s.fewest <= 2;
      const ready = (await probe(page)).targets["table.play"]?.visible; // enabled only once cards are picked
      if (s.turn !== 0 || !ready) {
        await frames(1);
        continue;
      }
      const move = await page.evaluate(async () => {
        const [{ chooseMove }, { getPersonality }, { publicView }] = await Promise.all([import("/src/ai/choose.ts"), import("/src/ai/getPersonality.ts"), import("/src/engine/state.ts")]);
        const g = window.__tally.store.game;
        const m = chooseMove(publicView(g, 0), g.players[0].hand, getPersonality("marshal"), g.rules, () => 0.5, "hard");
        return m ? [...m.cards] : null;
      });
      if (!move) {
        const pass = await at("table.pass");
        await frames(8);
        await click(pass.x + pass.w / 2, pass.y + pass.h / 2);
        await frames(10);
        continue;
      }
      await frames(6);
      for (const card of move) {
        const c = (await probe(page)).table.hand.find((h) => h.value === card);
        await click(c.x + 14, c.y + 90);
        await frames(4);
      }
      await frames(6);
      // a flick: drag the first chosen card up onto the felt
      const c = (await probe(page)).table.hand.find((h) => h.value === move[0]);
      await page.mouse.move((c.x + 14) * k, (c.y + 80) * k);
      await page.mouse.down();
      for (const dy of [60, 30, -10, -60]) {
        await frames(1);
        await page.mouse.move((c.x + 14) * k, (c.y + dy) * k);
      }
      await page.mouse.up();
      await frames(4);
    }
    return false;
  };
  const done = await finish();
  if (!done) {
    // out of time: play the round out at once and show the poster
    await page.evaluate(() => {
      const s = window.__tally.store;
      for (let i = 0; i < 600 && s.game?.phase === "playing"; i++) {
        const g = s.game;
        if (g.turn !== 0) s.actAi(g.turn, "medium");
        else s.act(s.view.legal.length ? { type: "PLAY", player: 0, cards: s.view.legal[0].cards } : { type: "PASS", player: 0 });
      }
    });
  }
  live = true;
  for (let i = 0; i < 200 && !(await at("poster.next")); i++) await frames(1);
  await frames(MAX_S * FPS); // the poster, to the end
  await ctx.close();

  const secs = n / FPS;
  const out = `${root}store/${lang}/preview.mp4`;
  mkdirSync(`${root}store/${lang}`, { recursive: true });
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error",
    "-framerate", String(FPS), "-i", `${dir}/%04d.jpg`,
    "-i", `${root}src/assets/music/ost_1.m4a`,
    "-t", String(secs),
    "-c:v", "libx264", "-profile:v", "high", "-level", "4.0", "-pix_fmt", "yuv420p", "-b:v", "10M", "-r", String(FPS),
    "-af", `afade=t=in:d=0.5,afade=t=out:st=${secs - 2}:d=2`, "-c:a", "aac", "-b:a", "256k", "-ar", "44100", "-ac", "2",
    out,
  ]);
  console.log(`ok ${lang}: ${secs.toFixed(1)} s, ${done ? "a full round" : "the round cut short"} -> ${out}`);
}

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
for (const lang of LANGS) await record(browser, lang);
await browser.close();
process.exit(0);
