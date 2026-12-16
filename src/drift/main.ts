/**
 * Drift: Tally Two's portrait edition, at /drift/. The same game — the engine, the AI and the
 * GameStore's turn loop — dressed as a quiet mountain range: plain DOM cards over a painted sky,
 * swipe and flick to play, drag left to pass, haptics and a generated ambient song. Made for an
 * iPhone held upright in Safari. WEB bucket.
 */
import "./drift.css";
import { deviceTable } from "../game/locale";
import { GameStore } from "../game/store";
import { bridge, bridgeShell } from "../platform/bridge";
import { timerClock } from "../platform/clock";
import { registerOffline } from "../platform/offline";
import { workerThink } from "../platform/think";
import { DriftAudio } from "./audio";
import { loadPrefs } from "./prefs";
import { Sky } from "./sky";
import { Table } from "./table";

function boot(): void {
  const root = document.getElementById("drift")!;
  const prefs = loadPrefs();
  const audio = new DriftAudio();
  // iOS 17+: the ring/silent switch mutes the song, and the player's own music can play on under it
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "ambient";

  const gate = document.createElement("div");
  gate.className = "upright-gate";
  gate.textContent = "hold your phone upright";
  document.body.appendChild(gate);

  const sky = new Sky();
  root.appendChild(sky.el);
  sky.start();

  const store = new GameStore({ audio, clock: timerClock, shell: { ...bridgeShell, haptic: () => {} }, opts: { gameSpeed: prefs.speed, difficulty: prefs.difficulty }, think: workerThink() });
  const table = new Table({ root, store, audio, sky, prefs });
  table.setTableStyle(deviceTable());
  table.applyPrefs();

  // a hidden tab, a locked phone or a phone held sideways: the opponents wait (and a hidden page's song sleeps)
  const sideways = matchMedia("(orientation: landscape) and (max-height: 500px)");
  const onVisibility = () => {
    if (!document.hidden && sideways.matches) {
      store.setPaused(true);
      return;
    }
    if (document.hidden) {
      store.setPaused(true);
      audio.suspend();
      sky.stop();
    } else {
      if (!table.menuOpen) store.setPaused(false);
      audio.resume();
      sky.start();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  sideways.addEventListener("change", onVisibility);
  // iOS leaves the AudioContext interrupted after a call or Siri; the next tap wakes it
  document.addEventListener("pointerdown", () => audio.resume(), { passive: true });
  // the page is a game surface: no double-tap zoom, no rubber-banding
  document.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
  document.addEventListener("dblclick", (e) => e.preventDefault());

  registerOffline(bridge.host);

  if (import.meta.env.DEV) (window as unknown as { __drift: unknown }).__drift = { store, prefs, audio };
}

boot();
