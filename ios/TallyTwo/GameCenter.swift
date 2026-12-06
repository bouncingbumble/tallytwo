import GameKit

/// Game Center: sign in at launch, then the daily leaderboard and the achievements the page
/// reports (src/game/milestones.ts). Without a signed-in player every report is dropped.
enum GameCenter {
  /// Achievements already reported, so a repeat (every match won) shows no second banner.
  private static let reportedKey = "tallytwo.achievements"

  /// Shows Apple's sign-in sheet when needed; a player who declines just plays without Game Center.
  static func authenticate(presenter: UIViewController) {
    GKLocalPlayer.local.authenticateHandler = { [weak presenter] signIn, _ in
      if let signIn { presenter?.present(signIn, animated: true) }
    }
  }

  static func submit(score: Int, leaderboard id: String) {
    guard GKLocalPlayer.local.isAuthenticated else { return }
    GKLeaderboard.submitScore(score, context: 0, player: GKLocalPlayer.local, leaderboardIDs: [id]) { _ in }
  }

  static func complete(achievement id: String) {
    let reported = UserDefaults.standard.stringArray(forKey: reportedKey) ?? []
    guard GKLocalPlayer.local.isAuthenticated, !reported.contains(id) else { return }
    let achievement = GKAchievement(identifier: id)
    achievement.percentComplete = 100
    achievement.showsCompletionBanner = true
    GKAchievement.report([achievement]) { error in
      guard error == nil else { return }
      DispatchQueue.main.async {
        let now = UserDefaults.standard.stringArray(forKey: reportedKey) ?? []
        if !now.contains(id) { UserDefaults.standard.set(now + [id], forKey: reportedKey) }
      }
    }
  }
}
