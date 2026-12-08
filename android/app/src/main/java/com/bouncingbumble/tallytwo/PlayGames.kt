package com.bouncingbumble.tallytwo

import android.app.Activity
import android.app.Application
import android.content.Context
import com.google.android.gms.games.PlayGames as Pgs
import com.google.android.gms.games.PlayGamesSdk

/**
 * Play Games Services: the daily leaderboard and the achievements the page reports
 * (src/game/milestones.ts), like GameCenter.swift. v2 signs the player in by itself; without a
 * signed-in player, or before the ids are filled in (res/values/games-ids.xml), reports are dropped.
 */
object PlayGames {
  /** Achievements already unlocked, so a repeat (every match won) shows no second popup. */
  private const val REPORTED = "tallytwo.achievements"
  private var enabled = false

  private val IDS = mapOf(
    "tallytwo.daily" to R.string.pgs_tallytwo_daily,
    "tallytwo.match.won" to R.string.pgs_tallytwo_match_won,
    "tallytwo.match.cardsharp" to R.string.pgs_tallytwo_match_cardsharp,
    "tallytwo.daily.played" to R.string.pgs_tallytwo_daily_played,
    "tallytwo.daily.won" to R.string.pgs_tallytwo_daily_won,
    "tallytwo.daily.streak7" to R.string.pgs_tallytwo_daily_streak7,
  )

  fun init(app: Application) {
    if (app.getString(R.string.game_services_project_id).isBlank()) return
    PlayGamesSdk.initialize(app)
    enabled = true
  }

  private fun playId(context: Context, id: String): String? =
    IDS[id]?.let { context.getString(it) }?.takeIf { it.isNotBlank() }

  fun submit(activity: Activity, id: String, score: Long) {
    if (!enabled) return
    val board = playId(activity, id) ?: return
    Pgs.getGamesSignInClient(activity).isAuthenticated.addOnSuccessListener { r ->
      if (r.isAuthenticated) Pgs.getLeaderboardsClient(activity).submitScore(board, score)
    }
  }

  fun unlock(activity: Activity, id: String) {
    if (!enabled) return
    val achievement = playId(activity, id) ?: return
    val prefs = activity.getSharedPreferences("tallytwo", Context.MODE_PRIVATE)
    val reported = prefs.getStringSet(REPORTED, emptySet()) ?: emptySet()
    if (id in reported) return
    Pgs.getGamesSignInClient(activity).isAuthenticated.addOnSuccessListener { r ->
      if (!r.isAuthenticated) return@addOnSuccessListener
      Pgs.getAchievementsClient(activity).unlockImmediate(achievement).addOnSuccessListener {
        val now = prefs.getStringSet(REPORTED, emptySet()) ?: emptySet()
        prefs.edit().putStringSet(REPORTED, now + id).apply()
      }
    }
  }
}
