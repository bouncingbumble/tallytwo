# The shell contract

How a host — a native app's web view or a page that iframes the game — talks to Tally Two, and what the game does on its own. The code this describes is `src/platform/bridgeProtocol.ts` (the types and the pure encode/decode/validate, unit-tested with no DOM), `src/platform/bridge.ts` (host detection, delivery, requests, and the `ShellPort` the game store reports to), `src/platform/bridgeStorage.ts` (settings through the host) and `src/platform/env.ts` (the host's pause and insets as observables the scenes read). Nothing in `game/`, `engine/`, `ai/` or `audio/` knows a host exists: `src/main.ts` hands the `GameStore` a three-method `ShellPort`, the way it hands it `audio`.

## 1. Detection

Once, at module load, in this order:

| Host | Detected by | App → host delivery | Host → app delivery |
| --- | --- | --- | --- |
| `ios` | `window.webkit.messageHandlers.tally` exists | `postMessage(jsonString)` on that handler | `window.tallyReceive(jsonString)` via `evaluateJavaScript` |
| `android` | `window.TallyBridge.postMessage` is a function | `TallyBridge.postMessage(jsonString)` | `window.tallyReceive(jsonString)` via `evaluateJavascript` |
| `iframe` | `window.parent !== window` | `parent.postMessage(object, "*")` | `iframe.contentWindow.postMessage(object, "*")` — only messages whose `source` is the parent are read |
| none | — | every send is a no-op | nothing is installed |

`bridge.host` is that value (`"ios" | "android" | "iframe" | null`). With no host the app is exactly the plain web app: localStorage settings, `document.hidden` the only pause, no `window.tallyReceive`, no `message` listener.

## 2. The envelope

Every message, both ways, is

```json
{ "tally": 1, "type": "<type>", "payload": { ... }, "id": 7 }
```

`tally: 1` is the protocol version and the filter: anything without it is ignored. `id` appears only on a request (app → host) and the host echoes it inside the reply's payload. Native handlers receive the envelope as a JSON string; an iframe parent receives it as a structured object (and may send either form back — `decode()` accepts both, never `eval`s, and drops anything malformed: an unknown `type`, a `settings` reply with no id, `insets` that are not four finite numbers).

## 3. App → host

| Type | Payload | When |
| --- | --- | --- |
| `ready` | `{}` | once, when the Phaser game has booted. Send `insets` (and `pause`, if the app is already in the background) in response. |
| `score` | `{ round, totals }` | a round has been scored; `totals` is the running match tally, one number per seat (seat 0 is the player). |
| `matchOver` | `{ winner, totals }` | the eighth round has been scored; `winner` is a seat index. Sent in the same tick as that round's `score`. |
| `haptic` | `{ kind: "slap" \| "win" \| "deal" }` | `slap`: a play landed on the felt (any seat); `win`: that play emptied a hand; `deal`: a deal roll started. Map to `UIImpactFeedbackGenerator` light / `UINotificationFeedbackGenerator` success / a soft tick, or ignore. |
| `share` | `{ text }` | the player tapped Share score on a finished daily challenge: show the native share sheet with `text` (it ends with the `/get` link, which sends each phone to its store). Without a host the app uses `navigator.share`, else the clipboard. |
| `review` | `{}` | a happy moment (a match won, a daily won, the third daily finished): `AppStore.requestReview(in:)` on iOS, the Play In-App Review API on Android; both stores rate-limit it. Ignore in an iframe. |
| `leaderboard` | `{ id, score }` | submit `score` (an integer, can be negative) to the Game Center / Play Games leaderboard `id` (Android maps the id to Play's generated one) (`tallytwo.daily`, a finished daily challenge). |
| `exit` | `{}` | Android: `back` found nothing to close (the title screen). Finish the activity. |
| `achievement` | `{ id }` | report the Game Center / Play Games achievement `id` as 100% complete (ids in `src/game/milestones.ts`). May repeat; reporting a done achievement again is harmless. |
| `settings:get` | `{ key }` | **request** (carries `id`): the app is hydrating the blob named `key` (`tallytwo.settings`, `tallytwo.daily`, `tallytwo.unlock`; absent means `tallytwo.settings`). Reply with `settings`. |
| `settings:set` | `{ json, key }` | **request** (carries `id`): persist `json` (an opaque string) under `key` (absent: `tallytwo.settings`), one blob per key. Reply with `settings` to acknowledge. |
| `purchase:status` | `{ productId }` | **request**, at launch: is the full game unlock owned? Reply `purchase { id, owned }` from a **verified** entitlement (StoreKit 2 `Transaction.currentEntitlement(for:)`). The app waits 5 s, then keeps what it remembered. |
| `purchase:product` | `{ productId }` | **request**: reply `purchase { id, owned, price }` with the product's localized `displayPrice` ("$1.99"), or `price: null` when the store has no such product. |
| `purchase:buy` | `{ productId }` | **request**: show the purchase sheet; reply `purchase { id, owned, result }` when it closes. `result`: `purchased`, `cancelled`, `pending` (Ask to Buy, SCA) or `failed`. The app waits up to 10 minutes. |
| `purchase:restore` | `{ productId }` | **request**: `AppStore.sync()`, then reply `purchase { id, owned }`. Apple requires a Restore button; the app's unlock sheet has one. |

## 4. Host → app

| Type | Payload | Effect |
| --- | --- | --- |
| `pause` | `{}` (optional) | no AI timer fires and the audio context suspends until `resume`. Send it on `applicationWillResignActive` / `onPause`; the hidden-tab pause still works on its own. |
| `resume` | `{}` (optional) | the AI loop and the audio resume. |
| `settings` | `{ id, json }` | the reply to `settings:get` (`json`: the stored string, or `null` when nothing is stored yet) and to `settings:set` (echo the json). `id` must be the request's. |
| `purchase` | `{ id, owned, price?, result? }` | the reply to any `purchase:*` request. `owned` (a boolean) is required; a reply without it is dropped. |
| `insets` | `{ top, right, bottom, left }` | CSS px of the web view. They replace the browser's `env(safe-area-inset-*)`: the table divides them by k into logical px and clears the larger side's inset on both sides, so it stays centred. Resend on rotation. Negative values clamp to 0. |
| `back` | `{}` | Android's back button or gesture. The open sheet closes itself (Past challenges returns to the Daily challenge, Unlock to where it came from); with no sheet at a table, Settings opens (Quit is there); on the title the game answers `exit`. |
| `open` | `{ path }` | a deep link opened the app: `tallytwo://daily` gives `path: "daily"` (lowercase, up to 32 of `a-z0-9-`). `daily` opens the Daily challenge sheet when no match is on; any other path just leaves the app open. Hold it until `ready`. The App Store's In-App Events link here. |

Anything else is dropped silently.

## 5. Storage: the host owns durable storage

In a host the app's `StoragePort` is `bridgeStorage`: `get` sends `settings:get` and waits **1500 ms** for the `settings` reply; `set` sends `settings:set` and waits the same for its acknowledgement. The host's answer wins — a `null` json means "fresh install", not "read localStorage". If a request times out (a parent page that does not implement the protocol), the port falls back to `webStorage` (localStorage) for that call and for the rest of the page's life, so a host that is silent once costs one 1.5-s wait, not one per write.

Why: Safari partitions an iframe's localStorage by the top-level site and can clear it under storage pressure, and a WKWebView's website data goes with the app's cache. `UserDefaults` / `SharedPreferences` / the parent page's own storage is the only place the settings survive.

## 5b. Purchases: the full game unlock

One non-consumable in App Store Connect, product id **`tallytwo.fullgame`**, $1.99. It opens Card sharp opponents, the daily challenge's full history and its archive of past days (`src/game/unlock.ts`). The shell owns StoreKit; the app only asks (`src/platform/purchase.ts`). At launch the app asks `purchase:status`: `owned: true` unlocks, `owned: false` relocks an unlock that came from the store (a refund, another Apple ID), no answer keeps what the device remembers (`tallytwo.unlock`). Listen to `Transaction.updates` for the app's life and finish every transaction; a purchase approved later (Ask to Buy) is picked up by the next `purchase:status`.

```swift
import StoreKit
let productId = "tallytwo.fullgame"

func owned() async -> Bool {
  if case .verified(let t) = await Transaction.currentEntitlement(for: productId) { return t.revocationDate == nil }
  return false
}

// in userContentController(_:didReceive:), for the purchase:* types:
case "purchase:status":
  Task { reply("purchase", id: msg["id"], ["owned": await owned()]) }
case "purchase:product":
  Task {
    let product = try? await Product.products(for: [productId]).first
    reply("purchase", id: msg["id"], ["owned": await owned(), "price": product?.displayPrice as Any])
  }
case "purchase:buy":
  Task {
    var result = "failed"
    if let product = try? await Product.products(for: [productId]).first,
       let outcome = try? await product.purchase() {
      switch outcome {
      case .success(.verified(let t)): await t.finish(); result = "purchased"
      case .success(.unverified): result = "failed"
      case .userCancelled: result = "cancelled"
      case .pending: result = "pending"
      @unknown default: result = "failed"
      }
    }
    reply("purchase", id: msg["id"], ["owned": await owned(), "result": result])
  }
case "purchase:restore":
  Task { try? await AppStore.sync(); reply("purchase", id: msg["id"], ["owned": await owned()]) }

func reply(_ type: String, id: Any?, _ payload: [String: Any]) {
  var p = payload; p["id"] = id ?? 0; send(type, p)
}
```

Test with an Xcode StoreKit configuration file first (no App Store Connect needed), then with sandbox testers in TestFlight. In a browser the app uses a pretend store instead: in a dev build, or with `?purchases=test` on any build.

## 6. Embed recipes

### WKWebView (iOS)

```swift
let config = WKWebViewConfiguration()
config.allowsInlineMediaPlayback = true                 // the audio context plays inline, no fullscreen player
config.mediaTypesRequiringUserActionForPlayback = []    // a tap on "Deal me in" unlocks audio; let it
config.userContentController.add(self, name: "tally")   // window.webkit.messageHandlers.tally
let webView = WKWebView(frame: .zero, configuration: config)
webView.scrollView.isScrollEnabled = false
webView.scrollView.contentInsetAdjustmentBehavior = .never
webView.isOpaque = false; webView.backgroundColor = UIColor(red: 0.14, green: 0.08, blue: 0.03, alpha: 1)  // #241408, the wood

// Landscape only, status bar hidden: UIViewController
override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
override var prefersStatusBarHidden: Bool { true }
override var prefersHomeIndicatorAutoHidden: Bool { true }

// Receive
func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
  guard m.name == "tally", let text = m.body as? String,
        let data = text.data(using: .utf8),
        let msg = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        msg["tally"] as? Int == 1, let type = msg["type"] as? String else { return }
  switch type {
  case "ready": sendInsets(); if UIApplication.shared.applicationState != .active { send("pause") }
  case "settings:get":
    let key = (msg["payload"] as? [String: Any])?["key"] as? String ?? "tallytwo.settings"
    reply(id: msg["id"], json: UserDefaults.standard.string(forKey: key))
  case "settings:set":
    let payload = msg["payload"] as? [String: Any]
    let key = payload?["key"] as? String ?? "tallytwo.settings", json = payload?["json"] as? String
    UserDefaults.standard.set(json, forKey: key); reply(id: msg["id"], json: json)
  case "haptic": haptic((msg["payload"] as? [String: Any])?["kind"] as? String)
  case "score", "matchOver": break   // Game Center, analytics, whatever you like
  default: break
  }
}

// Send: everything goes through window.tallyReceive(jsonString)
func send(_ type: String, _ payload: [String: Any] = [:]) {
  let obj: [String: Any] = ["tally": 1, "type": type, "payload": payload]
  let s = String(data: try! JSONSerialization.data(withJSONObject: obj), encoding: .utf8)!
  let escaped = s.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "'", with: "\\'")
  webView.evaluateJavaScript("window.tallyReceive && window.tallyReceive('\(escaped)')")
}
func reply(id: Any?, json: String?) { send("settings", ["id": id ?? 0, "json": json as Any]) }
func sendInsets() {
  let i = view.safeAreaInsets
  send("insets", ["top": i.top, "right": i.right, "bottom": i.bottom, "left": i.left])
}
// viewSafeAreaInsetsDidChange() -> sendInsets();  sceneWillResignActive -> send("pause");  sceneDidBecomeActive -> send("resume")
```

**120 Hz.** The game's motion is tween- and delta-driven, so it runs at whatever rate the display gives it. On a ProMotion iPhone a WKWebView is held to 60 Hz unless the app's Info.plist sets `CADisableMinimumFrameDurationOnPhone` to `YES`; in Safari itself the 120-Hz cap is the user's (Settings › Apps › Safari › Advanced › Feature Flags › "Prefer Page Rendering Updates near 60fps" off). Render-on-demand means an idle table draws nothing either way.

`JSONSerialization` turns a Swift `nil` into JSON `null`, which is what the app expects for "nothing stored". Serve the web content over https, or bundle it for offline play (§7). Do **not** use `loadFileURL(_:allowingReadAccessTo:)`: WKWebView refuses `fetch()` of `file://` URLs, so every SFX and music file would fail and the game would be silent.

### Android WebView

```kotlin
webView.settings.javaScriptEnabled = true
webView.settings.domStorageEnabled = true
webView.settings.mediaPlaybackRequiresUserGesture = false
webView.addJavascriptInterface(TallyBridge(), "TallyBridge")       // window.TallyBridge.postMessage(string)
activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
WindowCompat.setDecorFitsSystemWindows(window, false)             // then forward the cutout as insets

inner class TallyBridge {
  @JavascriptInterface fun postMessage(text: String) {            // runs on a background thread
    val msg = JSONObject(text); if (msg.optInt("tally") != 1) return
    when (msg.optString("type")) {
      "ready" -> runOnUiThread { sendInsets() }
      "settings:get" -> reply(msg.optInt("id"), prefs.getString("tallytwo.settings", null))
      "settings:set" -> { val json = msg.getJSONObject("payload").optString("json"); prefs.edit().putString("tallytwo.settings", json).apply(); reply(msg.optInt("id"), json) }
      "haptic" -> runOnUiThread { vibrate(msg.getJSONObject("payload").optString("kind")) }
    }
  }
}
fun send(type: String, payload: JSONObject = JSONObject()) = runOnUiThread {
  val s = JSONObject().put("tally", 1).put("type", type).put("payload", payload).toString()
  webView.evaluateJavascript("window.tallyReceive && window.tallyReceive(${JSONObject.quote(s)})", null)
}
fun reply(id: Int, json: String?) = send("settings", JSONObject().put("id", id).put("json", json ?: JSONObject.NULL))
// onPause -> send("pause"); onResume -> send("resume"); insets from ViewCompat.getRootWindowInsets(...).getInsets(displayCutout() or systemBars()) in px / density
```

### iframe

```html
<iframe id="tally" src="https://…/tallytwo/" allow="autoplay" style="border:0; width:852px; height:393px"></iframe>
<script>
  const frame = document.getElementById("tally").contentWindow;
  const send = (type, payload = {}) => frame.postMessage({ tally: 1, type, payload }, "*");
  window.addEventListener("message", (e) => {
    const m = e.data;
    if (e.source !== frame || !m || m.tally !== 1) return;
    if (m.type === "ready") send("insets", { top: 0, right: 0, bottom: 0, left: 0 });
    if (m.type === "settings:get") send("settings", { id: m.id, json: localStorage.getItem("tallytwo.settings") });
    if (m.type === "settings:set") { localStorage.setItem("tallytwo.settings", m.payload.json); send("settings", { id: m.id, json: m.payload.json }); }
    if (m.type === "haptic" && navigator.vibrate) navigator.vibrate(m.payload.kind === "win" ? [30, 40, 30] : 10);
  });
  document.addEventListener("visibilitychange", () => send(document.hidden ? "pause" : "resume"));
</script>
```

`allow="autoplay"` lets the audio context start from the tap inside the frame; without it the game is silent but otherwise fine. The frame itself never checks the parent's origin (the game holds nothing worth stealing), but it reads only messages whose `source` is its parent. A parent that does not implement the protocol costs the game one 1.5-s wait on load, after which it runs on its own localStorage.

## 7. Offline in a shell: bundle dist/

On the web the game caches itself with a service worker (`src/platform/offline.ts`; `docs/ARCHITECTURE.md`, Offline). A WKWebView has no service workers outside App-Bound Domains, so in an `ios` or `android` host `registerOffline()` does nothing. The shell ships `dist/` inside the app instead and serves it from a same-origin URL that `fetch()` can read. These recipes have not been run against a real shell; the web side needs nothing more than the base path. `dist/sw.js` ships too, but it is never registered.

### iOS: a `WKURLSchemeHandler` on `tally://app/`

Build with `BASE_PATH=/ npm run build` and add `dist/` to the app target as a **folder reference** (blue folder), so its tree is kept.

```swift
import UniformTypeIdentifiers

final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
  private let root = Bundle.main.resourceURL!.appendingPathComponent("dist").standardizedFileURL

  func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
    guard let url = task.request.url else { return }
    var path = url.path.isEmpty ? "/" : url.path
    if path.hasSuffix("/") { path += "index.html" }               // "/", "/?seed=3" -> the page
    let file = root.appendingPathComponent(path).standardizedFileURL
    guard file.path.hasPrefix(root.path), let data = try? Data(contentsOf: file) else {
      task.didFailWithError(URLError(.fileDoesNotExist)); return
    }
    // module scripts need a JavaScript type; everything else only needs to arrive
    let mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
    let res = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                              headerFields: ["Content-Type": mime, "Content-Length": String(data.count)])!
    task.didReceive(res); task.didReceive(data); task.didFinish()
  }
  func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

// with the configuration from §6, before the WKWebView is created:
config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: "tally")
// then
webView.load(URLRequest(url: URL(string: "tally://app/")!))
```

Every URL the game builds is base-relative (`/assets/…` resolves to `tally://app/assets/…`), so the page, its module script, the Phaser image loads and the audio `fetch()`es all go through the handler, with no network at all.

### Android: `WebViewAssetLoader` on `https://appassets.androidplatform.net/game/`

Build with `BASE_PATH=/game/ npm run build` and copy `dist/` to `app/src/main/assets/game/` (a Gradle `Copy` task, or by hand). Then add `androidx.webkit:webkit`:

```kotlin
val loader = WebViewAssetLoader.Builder()
  .addPathHandler("/game/") { path ->                              // path is after the prefix: "", "assets/x.js"
    val file = "game/" + path.ifEmpty { "index.html" }
    runCatching {
      val mime = URLConnection.guessContentTypeFromName(file)
        ?: if (file.endsWith(".js")) "text/javascript" else "application/octet-stream"
      WebResourceResponse(mime, null, assets.open(file))
    }.getOrNull()
  }
  .build()
webView.webViewClient = object : WebViewClient() {
  override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = loader.shouldInterceptRequest(request.url)
}
webView.loadUrl("https://appassets.androidplatform.net/game/")
```

The origin is https and same-origin, so `fetch()` and `localStorage` behave as on the web, and the settings still go through the bridge (§5).

### Updating

A bundled `dist/` changes only with an app update. A shell that also wants web deploys between releases can load the https URL when it is online and fall back to the bundled copy when the load fails (`webView(_:didFailProvisionalNavigation:withError:)` / `onReceivedError` on the main frame).

## 8. Without a host

No host means no bridge: `bridge.host === null`, `bridge.send` does nothing, `bridge.request` rejects at once (and `main.ts` never builds `bridgeStorage` in that case — settings go to localStorage), the host pause is always false, the insets are the browser's `env(safe-area-inset-*)`, and `window.tallyReceive` does not exist. The webview hygiene (`src/styles/shell.css`: `overscroll-behavior: none`, no touch callout; the viewport meta's `maximum-scale=1, user-scalable=no`) applies everywhere, host or not — a game page never wants rubber-banding, pull-to-refresh or pinch-zoom.

## 9. Testing it

`src/platform/bridgeProtocol.test.ts` pins the envelope and the validator; `bridge.test.ts` drives `createBridge()` over fake windows (detection order, the three delivery forms, request/reply by id, timeouts, the parent-only rule); `bridgeStorage.test.ts` runs the port against a fake bridge (reply wins, timeout falls back and stays fallen back, set writes through). All run under vitest's node environment. There is no automated end-to-end check with a real host: to try one by hand, load a page that iframes the dev server and answers the messages in §3 and §4 (the iframe recipe in §6).
