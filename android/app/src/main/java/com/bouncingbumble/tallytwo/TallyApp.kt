package com.bouncingbumble.tallytwo

import android.app.Application

class TallyApp : Application() {
  override fun onCreate() {
    super.onCreate()
    PlayGames.init(this)
  }
}
