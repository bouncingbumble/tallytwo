import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else { return }
    let window = UIWindow(windowScene: windowScene)
    let game = GameViewController()
    window.rootViewController = game
    window.makeKeyAndVisible()
    self.window = window
    // launched by a deep link (tallytwo://daily, from an App Store In-App Event)
    if let url = connectionOptions.urlContexts.first?.url { game.open(url) }
  }

  /// A deep link while the app is already running.
  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    guard let url = URLContexts.first?.url else { return }
    (window?.rootViewController as? GameViewController)?.open(url)
  }
}
