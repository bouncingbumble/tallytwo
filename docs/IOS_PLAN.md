# iOS app plan

How to ship Tally Two on the App Store as a native iPhone app. The web side is done: host detection, the bridge, settings through the host, StoreKit purchases and the hidden "add to Home Screen" line all work in an `ios` host (`docs/SHELL.md`). What is left is a small Swift app (one view controller and a `WKWebView`) and App Store work. SHELL.md §7's Swift has never run against a real shell, so Phase 2 carries the most risk.

Minimum iOS: **17** (`navigator.audioSession`, StoreKit 2, `isInspectable`).

## Phase 0 — Prerequisites

1. Apple Developer Program ($99/yr). Register the bundle ID (e.g. `com.<you>.tallytwo`) and create the app record in App Store Connect.
2. The Xcode project lives in `ios/` in this repo, so it stays in step with `dist/`.
3. A 1024×1024 app icon: extend `scripts/make-icons.py` (only 192 and 512 exist).
4. Add `"build:ios": "BASE_PATH=/ npm run build"` to `package.json`. Run it before every device build or archive; an Xcode Run Script phase does not see the nvm `PATH`.

## Phase 1 — A shell that shows the game

5. New Xcode project (iOS App, UIKit, Swift), iPhone only. One view controller holding a `WKWebView` configured as in SHELL.md §6: inline media, no user-action requirement for audio, scrolling off, `contentInsetAdjustmentBehavior = .never`, the wood background `#241408`, landscape only, status bar and home indicator hidden.
6. Register the `tally` message handler through a small weak proxy object; `userContentController.add(self, …)` retains the view controller forever.
7. Debug builds set `webView.isInspectable = true` so Safari's Web Inspector can attach.
8. Info.plist: landscape orientations only, `CADisableMinimumFrameDurationOnPhone = YES` (120 Hz on ProMotion), `ITSAppUsesNonExemptEncryption = NO`, a plain launch screen in the wood colour.
9. Smoke test: load the dev server over the LAN (`http://<mac-ip>:5180`) on a real iPhone. If App Transport Security blocks it, add a Debug-only `NSAllowsLocalNetworking` exception; accept the local network prompt. Check the table draws, fills the screen sideways, and nothing scrolls or zooms.

## Phase 2 — Bundle the game for offline play (SHELL.md §7)

10. `npm run build:ios`, then add `dist/` to the app target as a **folder reference** (blue folder).
11. Add `BundleSchemeHandler` on `tally://app/` and load that URL. Never `loadFileURL`: WKWebView will not `fetch()` `file://`, so the game would be silent.
12. Verify in Airplane Mode on a device: boot, every SFX and music loop, the Rye font. JS (including `aiWorker`) must arrive as a JavaScript MIME type and `.m4a` as audio.
13. Check the console for "ai: no worker". The module Worker may not load from a custom scheme; the game falls back to the main thread (`src/platform/think.ts`), which works but costs frames. Fix the handler if it can be fixed.

## Phase 3 — The bridge (SHELL.md §3–5)

14. `send()` into `window.tallyReceive` with `evaluateJavaScript`, quoting the JSON string by JSON-encoding it again rather than hand-escaping. Not `callAsyncJavaScript`: built with Xcode 27 its Swift overlay links `libswiftWebKit.dylib`, which iOS 17 and 18 lack, so the app dies at launch.
15. `ready` → send `insets`, plus `pause` if the app is not active.
16. `viewSafeAreaInsetsDidChange` and rotation → resend `insets` (notch, Dynamic Island).
17. Scene resign active / become active → `pause` / `resume`.
18. `settings:get` / `settings:set` → `UserDefaults`, one entry per key (`tallytwo.settings`, `tallytwo.daily`, `tallytwo.unlock`).
19. `haptic`: `slap` → light impact, `win` → success notification, `deal` → selection tick.
20. Check: settings and the daily streak survive a kill and relaunch; backgrounding mid-turn pauses the AI and the audio.

## Phase 4 — The full game unlock (SHELL.md §5b)

21. Create the non-consumable `tallytwo.fullgame` at $1.99 in App Store Connect, and a local StoreKit configuration file in the Xcode scheme.
22. Handle `purchase:status`, `purchase:product`, `purchase:buy` and `purchase:restore` with StoreKit 2, as in §5b. (`Transaction.currentEntitlement(for:)` is deprecated from iOS 18.4 in favour of `currentEntitlements(for:)`; either works at iOS 17.)
23. Listen to `Transaction.updates` from launch and finish every transaction.
24. Test with the local file: buy, cancel, Ask to Buy (`pending`), refund (relocks), restore. Then sandbox testers in TestFlight.

## Phase 5 — Device QA

25. Sizes: an iPhone SE (the k = 0.75 floor) through a Pro Max.
26. Audio: the game sets `navigator.audioSession.type = "ambient"` (`src/main.ts`), so the silent switch mutes it and the player's own music keeps playing. Do **not** set a native `AVAudioSession` category over it; just confirm WKWebView behaves the same. Audio must come back after a call or Siri.
27. A long session: memory stays flat, and a lost GPU context recovers (`src/phaser/contextLoss.ts`).

## Phase 6 — Ship

28. `PrivacyInfo.xcprivacy`: declare the `UserDefaults` required-reason API (`CA92.1`); no data collected.
29. Store listing: 6.9" iPhone landscape screenshots, description, privacy label "Data Not Collected", age rating, the in-app purchase's review screenshot.
30. Review notes: say the game is fully bundled and plays offline, with native haptics and StoreKit, to head off guideline 4.2 (minimum functionality).
31. Archive, upload, internal TestFlight round, then submit the app and the in-app purchase together.

## Later

- Game Center leaderboard for the daily challenge, fed from `score` / `matchOver` (the shared leaderboard the README mentions).
- Load the GitHub Pages build when online and fall back to the bundle (SHELL.md §7, Updating). App Review frowns on substantial changes shipped outside review.
- An Android shell from the SHELL.md §6 and §7 recipes.
