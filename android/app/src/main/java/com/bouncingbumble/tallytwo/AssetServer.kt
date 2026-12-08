package com.bouncingbumble.tallytwo

import android.content.Context
import android.content.Intent
import android.content.res.AssetManager
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat

/** The bundled game (assets/game/, from `npm run build:android`), same-origin over https (docs/SHELL.md §7). */
const val GAME_URL = "https://${WebViewAssetLoader.DEFAULT_DOMAIN}/game/"

private val MIME = mapOf(
  "html" to "text/html",
  "js" to "text/javascript",
  "mjs" to "text/javascript",
  "css" to "text/css",
  "json" to "application/json",
  "webmanifest" to "application/manifest+json",
  "png" to "image/png",
  "jpg" to "image/jpeg",
  "svg" to "image/svg+xml",
  "woff" to "font/woff",
  "woff2" to "font/woff2",
  "m4a" to "audio/mp4",
  "mp3" to "audio/mpeg",
  "wav" to "audio/wav",
  "txt" to "text/plain",
)

/** Serves `/game/<path>` from assets/game/; "" and directories are their index.html. */
private class GamePaths(private val assets: AssetManager) : WebViewAssetLoader.PathHandler {
  override fun handle(path: String): WebResourceResponse? {
    if (path.contains("..")) return null
    val file = "game/" + if (path.isEmpty() || path.endsWith("/")) path + "index.html" else path
    val mime = MIME[file.substringAfterLast('.', "").lowercase()] ?: "application/octet-stream"
    return runCatching { WebResourceResponse(mime, if (mime.startsWith("text/")) "utf-8" else null, assets.open(file)) }.getOrNull()
  }
}

/** Loads the game from the APK; any other link (an email address, a website) opens outside the app. */
class AssetClient(context: Context) : WebViewClientCompat() {
  private val loader = WebViewAssetLoader.Builder().addPathHandler("/game/", GamePaths(context.assets)).build()

  override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
    loader.shouldInterceptRequest(request.url)

  override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
    val url: Uri = request.url
    if (url.host == WebViewAssetLoader.DEFAULT_DOMAIN) return false
    runCatching { view.context.startActivity(Intent(Intent.ACTION_VIEW, url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    return true
  }
}
