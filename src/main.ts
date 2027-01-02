/**
 * The web shell. The platform objects — WebAudio, webStorage or bridgeStorage, bridgeShell, the
 * timer clock — are created here and handed to the stores, so nothing in game/ or settings/
 * imports them; ?seed= parsing lives here too (URLSearchParams is a DOM type). Then the Phaser
 * game boots and the director decides which scenes run.
 */
import { describe } from "./engine/combos";
import "@fontsource/rye";
import "./styles/shell.css";
import Phaser from "phaser";
import { directAudio } from "./audio/director";
import { WebAudio } from "./audio/WebAudio";
import { Value } from "./game/observable";
import { HUMAN, type Sheet, seatName } from "./game/selectors";
import { dailyMilestones, matchMilestones } from "./game/milestones";
import { LANG } from "./game/copy";
import { deviceTable } from "./game/locale";
import { DailyStore } from "./game/dailyStore";
import { keepMatch } from "./game/matchSave";
import { lunarNewYear } from "./game/season";
import { GameStore, type ShellPort } from "./game/store";
import { allowedDifficulty, allowedRules, allowedSpeed } from "./game/unlock";
import { UnlockStore } from "./game/unlockStore";
import { ShopStore } from "./game/shopStore";
import { DAILY_WIN_BONUS, matchWinnings } from "./game/shop";
import { bridge, bridgeShell, sendMilestones } from "./platform/bridge";
import { bridgeStorage } from "./platform/bridgeStorage";
import { frameClock } from "./platform/clock";
import { workerThink } from "./platform/think";
import { env, installEnv } from "./platform/env";
import { installRotateGate } from "./platform/rotateGate";
import { install, watchInstall } from "./platform/install";
import { hideSplash, removeSplash, splashLetters } from "./platform/splash";
import { registerOffline, updates } from "./platform/offline";
import { purchasePortFor } from "./platform/purchase";
import { webStorage } from "./platform/webStorage";
import { guardContext } from "./phaser/contextLoss";
import { direct } from "./phaser/director";
import { bindMotion, reducedMotion } from "./phaser/motion";
import { setCardTable } from "./phaser/cards";
import { markDirty, renderOnDemand } from "./phaser/onDemand";
import { installPerf, perfEnabled } from "./phaser/perf";
import { BootScene } from "./phaser/scenes/Boot";
import { CrashScene } from "./phaser/scenes/Crash";
import { ArchiveScene } from "./phaser/scenes/Archive";
import { DailyScene } from "./phaser/scenes/Daily";
import { UnlockScene } from "./phaser/scenes/Unlock";
import { ShopScene } from "./phaser/scenes/Shop";
import { HowToScene } from "./phaser/scenes/HowTo";
import { PosterScene } from "./phaser/scenes/Poster";
import { SettingsScene } from "./phaser/scenes/Settings";
import { TableScene } from "./phaser/scenes/Table";
import { TitleScene } from "./phaser/scenes/Title";
import { readTargets, readTexts } from "./phaser/probe";
import { provide } from "./phaser/services";
import { C } from "./phaser/theme";
import { installCrispVertices, sizeGame } from "./phaser/viewport";
import { SettingsStore } from "./settings/store";

// The one non-game path: /assets lists every asset (a plain DOM page, dev tooling).
const isAssetsPage = location.pathname.replace(/\/+$/, "") === import.meta.env.BASE_URL + "assets";

/** ?seed=N fixes the deal (gates and bug reports); ?seed=0 is a valid seed, garbage is ignored. */
function readSeed(): number | undefined {
  const raw = new URLSearchParams(location.search).get("seed");
  return raw !== null && raw.trim() !== "" && Number.isInteger(Number(raw)) ? Number(raw) >>> 0 : undefined;
}

function boot(): void {
  // start the Rye download now, alongside the image loads, not after them (BootScene waits for it)
  void document.fonts.load('26px "Rye"').then(splashLetters, () => {});
  installEnv();
  installRotateGate();
  const audio = new WebAudio();
  audio.preload(); // the card sounds' bytes, before the first tap makes a context (WebAudio.ts)
  // iOS 17+: Web Audio as "ambient" — the ring/silent switch mutes it and the player's own music
  // keeps playing under it, which is what a card game should do (and what iOS did by default)
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "ambient";
  const storage = bridge.host ? bridgeStorage : webStorage; // a shell owns durable storage (docs/SHELL.md)
  document.documentElement.lang = LANG;
  // a new player starts on their region's table rules (game/locale.ts)
  const settings = new SettingsStore(storage, deviceTable());
  // the full game unlock: the iPhone app's App Store, a test store in development (?purchases=test), or none
  const unlock = new UnlockStore(storage, purchasePortFor(bridge, import.meta.env.DEV, location.search));
  void unlock.hydrate();
  // Card sharp and Fast are part of the unlock: stored, they play as Regular and Normal until it is bought
  const pick = () => ({ gameSpeed: allowedSpeed(settings.opts.gameSpeed, unlock.unlocked), difficulty: allowedDifficulty(settings.opts.difficulty, unlock.unlocked) });
  // game timers fire at the start of a frame (platform/clock.ts), pumped from the Phaser loop below
  const clock = frameClock();
  // the General Store's purse (game/shop.ts): a match pays its points in, practice days nothing
  const shop = new ShopStore(storage);
  void shop.hydrate();
  // a regular match's end also goes to Game Center and may ask for a rating (game/milestones.ts)
  const shell: ShellPort = {
    ...bridgeShell,
    matchOver(winner, totals) {
      bridgeShell.matchOver(winner, totals);
      if (!game.state.practice) shop.earn(matchWinnings(totals[HUMAN]));
      if (!game.state.daily) sendMilestones(matchMilestones(winner === HUMAN, pick().difficulty));
    },
  };
  const game = new GameStore({ audio, clock, shell, opts: pick(), think: workerThink() });
  // the cards wear the match's suits, else the settings' (subscribed before any scene, so a new
  // match's cards are drawn with its suits)
  const syncTable = () => setCardTable(game.view.game?.rules.table ?? settings.rules.table);
  game.subscribe(syncTable);
  // settings flow into the game: rules apply to the game in progress (house rules only with the
  // unlock), opts to the turn loop
  const flow = () => {
    game.setRules(allowedRules(settings.rules, unlock.unlocked));
    game.setOpts(pick());
    syncTable();
  };
  settings.subscribe(flow);
  unlock.subscribe(flow);
  void settings.hydrate();
  // the daily challenge's results on this device, recorded as a daily is played
  const daily = new DailyStore(storage);
  daily.follow(game, (r) => {
    sendMilestones(dailyMilestones(r, daily.stats()));
    if (r.place === 1) shop.earn(DAILY_WIN_BONUS);
  });
  void daily.hydrate();
  // a match closed mid-game comes back at the next launch (game/matchSave.ts)
  void keepMatch(game, storage);
  bindMotion(() => settings.opts.motion); // Settings › Motion, read live by every tween (phaser/motion.ts)
  const sheet = new Value<Sheet>("none");
  const fault = new Value<Error | null>(null);
  const festive = lunarNewYear(daily.today) || new URLSearchParams(location.search).get("season") === "lny";
  provide({ game, settings, daily, unlock, shop, sheet, dailyRequest: new Value<{ day: string; practice: boolean } | null>(null), seed: readSeed(), festive, fault, update: updates, install });
  registerOffline(bridge.host); // a production build caches itself for offline play (platform/offline.ts)
  watchInstall(bridge.host); // the Title's "add to Home Screen" line
  // a deep link (an App Store In-App Event): tallytwo://daily opens the daily sheet from the title; anything else just opens the app
  bridge.on("open", ({ path }) => {
    if (path === "daily" && !game.game) sheet.set("daily");
  });
  directAudio(game, settings, sheet);

  // iOS interruptions (a call, Siri, the lock screen) leave the AudioContext not running; the
  // next tap anywhere is the gesture Safari wants.
  document.addEventListener("pointerdown", () => audio.resume());

  // A screen-reader line for what the canvas shows: who played what last.
  const live = document.createElement("div");
  live.setAttribute("aria-live", "polite");
  live.className = "sr-only";
  document.body.appendChild(live);
  game.subscribe(() => {
    const v = game.view;
    const g = v.game;
    const say = g?.lastPlay && g.lastBy !== null ? `${seatName(g.players[g.lastBy])} played ${describe(g.lastPlay, g.rules.table)}.` : "";
    if (live.textContent !== say) live.textContent = say;
  });

  installCrispVertices();
  const f = env.fit.get();
  const phaser = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: "root",
    backgroundColor: C.oakDeep,
    width: Math.round(f.vw * f.dpr),
    height: Math.round(f.vh * f.dpr),
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / f.dpr },
    // No MSAA (antialiasGL): everything drawn is a textured quad whose edges the texture filter
    // already smooths (the card sheet pads every face), and MSAA on a dpr-3 backbuffer costs fill
    // rate for nothing. Mipmaps apply to power-of-two textures only (WebGL 1): the card sheet.
    render: { antialias: true, antialiasGL: false, roundPixels: false, mipmapFilter: "LINEAR_MIPMAP_LINEAR" },
    input: { activePointers: 2 },
    banner: false,
    disableContextMenu: true,
    scene: [BootScene, TitleScene, TableScene, PosterScene, SettingsScene, HowToScene, DailyScene, ArchiveScene, UnlockScene, ShopScene, CrashScene],
  });
  // A throw inside a scene carries no CrashReport: show it on the error sheet instead of a frozen canvas.
  window.addEventListener("error", (e) => fault.set(e.error instanceof Error ? e.error : new Error(String(e.message))));
  phaser.events.on(Phaser.Core.Events.PRE_STEP, () => clock.pump(performance.now()));
  // the scenes start once the splash has had its moment, so no opponent plays behind it
  phaser.events.once("booted", () => hideSplash(reducedMotion(), () => {
    sizeGame(phaser);
    phaser.scene.stop("Boot");
    guardContext(phaser);
    direct(phaser);
    // ?draw=always turns render-on-demand off (a comparison switch for profiling)
    if (new URLSearchParams(location.search).get("draw") !== "always") renderOnDemand(phaser);
    if (perfEnabled()) installPerf(phaser, { store: game });
    for (const src of [game, settings, sheet, fault, env.fit, env.insets, env.upright]) src.subscribe(markDirty);
    bridge.send("ready", {});
  }));

  // the e2e hook (e2e/play.mjs), dev builds only
  if (import.meta.env.DEV) {
    window.__tally = {
      act: (a) => game.act(a),
      get game() {
        return game.game;
      },
      store: game,
      settings,
      unlock,
      daily,
      shop,
      sheet,
      phaser,
      probe: () => {
        const t = phaser.scene.getScene("Table") as TableScene | null;
        const fitNow = env.fit.get();
        return { k: fitNow.k, logicalWidth: fitNow.logicalWidth, dpr: fitNow.dpr, table: t && phaser.scene.isActive("Table") ? t.probe() : null, targets: readTargets(), texts: readTexts(phaser), scenes: phaser.scene.getScenes(true).map((s) => s.scene.key) };
      },
    };
  }
}

if (isAssetsPage) removeSplash();
if (isAssetsPage) void import("./assetsPage").then((m) => m.renderAssetsPage(document.getElementById("root")!));
else boot();
