import StoreKit
import UIKit
import WebKit

/// The bundled dist/ (run `npm run build:ios` first). For live reload, use the dev server
/// at the Mac's LAN address instead, e.g. http://192.168.1.215:5180/ (`ipconfig getifaddr en0`).
private let gameURL = URL(string: "tally://app/")!

/// The wood, #241408.
let woodColor = UIColor(red: 0x24 / 255, green: 0x14 / 255, blue: 0x08 / 255, alpha: 1)

final class GameViewController: UIViewController, WKScriptMessageHandler {
  private var webView: WKWebView!
  private var signedIn = false
  /** The page has said `ready`; until then a deep link waits in `pendingOpen`. */
  private var pageReady = false
  private var pendingOpen: String?

  override func loadView() {
    let config = WKWebViewConfiguration()
    config.allowsInlineMediaPlayback = true
    config.mediaTypesRequiringUserActionForPlayback = []
    // window.webkit.messageHandlers.tally; the proxy stops the content controller retaining self
    config.userContentController.add(WeakScriptMessageHandler(self), name: "tally")
    config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: "tally")
    #if DEBUG
    // the page's console warnings and errors in the Xcode log, as "web: …"
    config.userContentController.add(WeakScriptMessageHandler(self), name: "log")
    config.userContentController.addUserScript(WKUserScript(source: """
      for (const level of ["log", "warn", "error"]) {
        const original = console[level];
        console[level] = (...args) => {
          window.webkit.messageHandlers.log.postMessage(level + ": " + args.map(String).join(" "));
          original.apply(console, args);
        };
      }
      addEventListener("error", (e) => console.error(e.message, e.filename + ":" + e.lineno));
      """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    #endif

    webView = WKWebView(frame: .zero, configuration: config)
    webView.scrollView.isScrollEnabled = false
    webView.scrollView.contentInsetAdjustmentBehavior = .never
    webView.isOpaque = false
    webView.backgroundColor = woodColor
    webView.scrollView.backgroundColor = woodColor
    #if DEBUG
    webView.isInspectable = true
    #endif
    view = webView
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    let center = NotificationCenter.default
    center.addObserver(self, selector: #selector(pause), name: UIApplication.willResignActiveNotification, object: nil)
    center.addObserver(self, selector: #selector(resume), name: UIApplication.didBecomeActiveNotification, object: nil)
    webView.load(URLRequest(url: gameURL))
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    // once, with a window to present Game Center's sign-in sheet from
    guard !signedIn else { return }
    signedIn = true
    GameCenter.authenticate(presenter: self)
  }

  override func viewSafeAreaInsetsDidChange() {
    super.viewSafeAreaInsetsDidChange()
    sendInsets()
  }

  /// A deep link: tallytwo://daily sends `open` with path "daily" (docs/SHELL.md), once the page is ready.
  func open(_ url: URL) {
    guard url.scheme == "tallytwo" else { return }
    let path = (url.host ?? "").lowercased()
    if pageReady { send("open", ["path": path]) } else { pendingOpen = path }
  }

  /// The page is ready: deliver a deep link that arrived before it.
  private func flushOpen() {
    pageReady = true
    guard let path = pendingOpen else { return }
    pendingOpen = nil
    send("open", ["path": path])
  }

  @objc private func pause() { send("pause") }
  @objc private func resume() { send("resume") }

  override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
  override var prefersStatusBarHidden: Bool { true }
  override var prefersHomeIndicatorAutoHidden: Bool { true }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    if message.name == "log" {
      NSLog("web: %@", String(describing: message.body))
      return
    }
    // the bridge, docs/SHELL.md §3–5
    guard message.name == "tally", let text = message.body as? String,
          let data = text.data(using: .utf8),
          let msg = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          msg["tally"] as? Int == 1, let type = msg["type"] as? String else { return }
    let payload = msg["payload"] as? [String: Any] ?? [:]
    let id = msg["id"] ?? 0
    switch type {
    case "ready":
      sendInsets()
      if UIApplication.shared.applicationState != .active { pause() }
      flushOpen()
    case "settings:get":
      let key = payload["key"] as? String ?? "tallytwo.settings"
      send("settings", ["id": id, "json": UserDefaults.standard.string(forKey: key) as Any])
    case "settings:set":
      let key = payload["key"] as? String ?? "tallytwo.settings"
      let json = payload["json"] as? String
      UserDefaults.standard.set(json, forKey: key)
      send("settings", ["id": id, "json": json as Any])
    case "haptic":
      haptic(payload["kind"] as? String)
    case "purchase:status":
      Task { send("purchase", ["id": id, "owned": await Store.owned()]) }
    case "purchase:product":
      Task {
        let price = await Store.product()?.displayPrice
        send("purchase", ["id": id, "owned": await Store.owned(), "price": price as Any])
      }
    case "purchase:buy":
      Task {
        let result = await Store.buy()
        // a verified purchase is owned now; the entitlement list can lag a moment behind it
        let owned = result == "purchased" ? true : await Store.owned()
        send("purchase", ["id": id, "owned": owned, "result": result])
      }
    case "purchase:restore":
      Task {
        await Store.restore()
        send("purchase", ["id": id, "owned": await Store.owned()])
      }
    case "share":
      guard let text = payload["text"] as? String else { break }
      let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
      sheet.popoverPresentationController?.sourceView = view  // an iPad, in iPhone compatibility mode
      present(sheet, animated: true)
    case "review":
      // after the poster's fanfare; Apple decides whether the prompt actually shows
      DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
        if let scene = self?.view.window?.windowScene { AppStore.requestReview(in: scene) }
      }
    case "leaderboard":
      if let id = payload["id"] as? String, let score = payload["score"] as? Int {
        GameCenter.submit(score: score, leaderboard: id)
      }
    case "achievement":
      if let id = payload["id"] as? String { GameCenter.complete(achievement: id) }
    default:
      break  // score, matchOver
    }
  }

  /// Everything goes to the page as window.tallyReceive(jsonString).
  private func send(_ type: String, _ payload: [String: Any] = [:]) {
    let envelope: [String: Any] = ["tally": 1, "type": type, "payload": payload]
    guard let data = try? JSONSerialization.data(withJSONObject: envelope),
          let json = String(data: data, encoding: .utf8),
          // the string as a JSON string literal, which is also a safe JS one
          let quoted = try? JSONSerialization.data(withJSONObject: json, options: .fragmentsAllowed),
          let literal = String(data: quoted, encoding: .utf8) else { return }
    // not callAsyncJavaScript: its Swift overlay needs libswiftWebKit, which iOS 17 and 18 lack
    webView.evaluateJavaScript("window.tallyReceive?.(\(literal))")
  }

  private func sendInsets() {
    let inset = view.safeAreaInsets
    send("insets", ["top": inset.top, "right": inset.right, "bottom": inset.bottom, "left": inset.left])
  }

  private func haptic(_ kind: String?) {
    switch kind {
    case "slap": UIImpactFeedbackGenerator(style: .light).impactOccurred()
    case "win": UINotificationFeedbackGenerator().notificationOccurred(.success)
    case "deal": UISelectionFeedbackGenerator().selectionChanged()
    default: break
    }
  }
}

/// Holds the real handler weakly; `WKUserContentController.add` retains whatever it is given.
final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
  private weak var target: WKScriptMessageHandler?

  init(_ target: WKScriptMessageHandler) {
    self.target = target
  }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    target?.userContentController(controller, didReceive: message)
  }
}
