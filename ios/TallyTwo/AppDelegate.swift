import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
  private var transactionListener: Task<Void, Never>?

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    transactionListener = Store.listenForTransactions()
    return true
  }
}
