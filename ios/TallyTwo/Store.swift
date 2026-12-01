import StoreKit

/// The full game unlock, a non-consumable (docs/SHELL.md §5b).
enum Store {
  static let productId = "tallytwo.fullgame"

  /// Finishes transactions that arrive outside a purchase sheet: Ask to Buy approvals, refunds,
  /// purchases on another device. Started once at launch and kept for the app's life.
  static func listenForTransactions() -> Task<Void, Never> {
    Task.detached {
      for await update in Transaction.updates {
        if case .verified(let transaction) = update { await transaction.finish() }
      }
    }
  }

  /// Owned only from a verified, unrevoked entitlement.
  static func owned() async -> Bool {
    guard let result = await Transaction.currentEntitlement(for: productId),
          case .verified(let transaction) = result else { return false }
    return transaction.revocationDate == nil
  }

  static func product() async -> Product? {
    try? await Product.products(for: [productId]).first
  }

  /// "purchased", "cancelled", "pending" (Ask to Buy, SCA) or "failed".
  static func buy() async -> String {
    guard let product = await product(), let outcome = try? await product.purchase() else { return "failed" }
    switch outcome {
    case .success(.verified(let transaction)):
      await transaction.finish()
      return "purchased"
    case .success(.unverified):
      return "failed"
    case .userCancelled:
      return "cancelled"
    case .pending:
      return "pending"
    @unknown default:
      return "failed"
    }
  }

  static func restore() async {
    try? await AppStore.sync()
  }
}
