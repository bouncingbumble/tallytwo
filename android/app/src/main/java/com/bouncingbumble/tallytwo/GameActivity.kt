package com.bouncingbumble.tallytwo

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.content.edit
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.play.core.review.ReviewManagerFactory
import com.google.android.play.core.ktx.launchReview
import com.google.android.play.core.ktx.requestReview
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * The game in a WebView: the bundled page (AssetServer.kt), the bridge (docs/SHELL.md §3–5), the
 * store, Play Games, sharing, the review prompt, haptics, deep links and the back button. The
 * Android counterpart of GameViewController.swift + SceneDelegate.swift.
 */
class GameActivity : ComponentActivity() {
  private lateinit var web: WebView
  private lateinit var billing: Billing
  private val prefs by lazy { getSharedPreferences("tallytwo", Context.MODE_PRIVATE) }

  /** The page has said `ready`; until then a deep link waits in `pendingOpen`. */
  private var pageReady = false
  private var pendingOpen: String? = null
  private var insets = WindowInsetsCompat.CONSUMED

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    billing = Billing(this, lifecycleScope)
    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
    web = WebView(this).apply {
      setBackgroundColor(getColor(R.color.wood))
      settings.javaScriptEnabled = true
      settings.domStorageEnabled = true
      settings.mediaPlaybackRequiresUserGesture = false
      // the game lays itself out; the phone's font size must not reflow it
      settings.textZoom = 100
      settings.setSupportZoom(false)
      settings.builtInZoomControls = false
      settings.displayZoomControls = false
      isVerticalScrollBarEnabled = false
      isHorizontalScrollBarEnabled = false
      overScrollMode = View.OVER_SCROLL_NEVER
      isHapticFeedbackEnabled = true
      addJavascriptInterface(PageBridge(), "TallyBridge")
      webViewClient = AssetClient(context)
    }
    setContentView(web)
    hideSystemBars()

    // the notch and any visible system bars, as CSS px (docs/SHELL.md `insets`)
    ViewCompat.setOnApplyWindowInsetsListener(web) { _, all ->
      insets = all
      sendInsets()
      all
    }

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        if (pageReady) send("back") else finish()
      }
    })

    takeDeepLink(intent)
    web.loadUrl(GAME_URL)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    takeDeepLink(intent)
  }

  override fun onResume() {
    super.onResume()
    web.onResume()
    hideSystemBars()
    send("resume")
  }

  override fun onPause() {
    send("pause")
    web.onPause()
    super.onPause()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideSystemBars()
  }

  /** Full screen like the iPhone app: the bars come back with a swipe from the edge, then hide again. */
  private fun hideSystemBars() {
    WindowCompat.getInsetsController(window, window.decorView).apply {
      systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      hide(WindowInsetsCompat.Type.systemBars())
    }
  }

  // ---------------------------------------------------------------- deep links

  /** tallytwo://daily sends `open` with path "daily" once the page is ready. */
  private fun takeDeepLink(intent: Intent?) {
    val uri = intent?.data ?: return
    if (uri.scheme != "tallytwo") return
    intent.data = null // handled; a rebuild of the activity must not open it again
    val path = (uri.host ?: "").lowercase()
    if (pageReady) send("open", JSONObject().put("path", path)) else pendingOpen = path
  }

  // ---------------------------------------------------------------- the bridge

  /** Everything goes to the page as window.tallyReceive(jsonString), on the UI thread. */
  private fun send(type: String, payload: JSONObject = JSONObject()) {
    if (!::web.isInitialized) return
    val envelope = JSONObject().put("tally", 1).put("type", type).put("payload", payload).toString()
    web.evaluateJavascript("window.tallyReceive && window.tallyReceive(${JSONObject.quote(envelope)})", null)
  }

  private fun reply(type: String, id: Int, payload: JSONObject) = send(type, payload.put("id", id))

  private fun sendInsets() {
    val i = insets.getInsets(WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.systemBars())
    val d = resources.displayMetrics.density
    send("insets", JSONObject().put("top", i.top / d).put("right", i.right / d).put("bottom", i.bottom / d).put("left", i.left / d))
  }

  /** window.TallyBridge.postMessage(string): called on a WebView thread, handled on the UI thread. */
  private inner class PageBridge {
    @JavascriptInterface
    fun postMessage(text: String) {
      runOnUiThread { receive(text) }
    }
  }

  private fun receive(text: String) {
    val msg = runCatching { JSONObject(text) }.getOrNull() ?: return
    if (msg.optInt("tally") != 1) return
    val payload = msg.optJSONObject("payload") ?: JSONObject()
    val id = msg.optInt("id")
    when (val type = msg.optString("type")) {
      "ready" -> ready()
      "settings:get", "settings:set" -> settings(type, id, payload)
      "haptic" -> haptic(payload.optString("kind"))
      "purchase:status", "purchase:product", "purchase:buy", "purchase:restore" -> purchase(type, id)
      "share" -> share(payload.optString("text"))
      "review" -> review()
      "leaderboard" -> PlayGames.submit(this, payload.optString("id"), payload.optLong("score"))
      "achievement" -> PlayGames.unlock(this, payload.optString("id"))
      "exit" -> finish()
      else -> Unit // score, matchOver
    }
  }

  private fun ready() {
    pageReady = true
    sendInsets()
    if (!lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)) send("pause")
    pendingOpen?.let {
      pendingOpen = null
      send("open", JSONObject().put("path", it))
    }
  }

  /** One string per key in SharedPreferences, like UserDefaults on the iPhone. */
  private fun settings(type: String, id: Int, payload: JSONObject) {
    val key = payload.optString("key").ifEmpty { "tallytwo.settings" }
    if (type == "settings:set") {
      val json = if (payload.isNull("json")) null else payload.optString("json")
      prefs.edit { putString(key, json) }
      reply("settings", id, JSONObject().put("json", json ?: JSONObject.NULL))
    } else {
      reply("settings", id, JSONObject().put("json", prefs.getString(key, null) ?: JSONObject.NULL))
    }
  }

  private fun purchase(type: String, id: Int) {
    lifecycleScope.launch {
      when (type) {
        // no answer when Play can't be asked: the game keeps what it remembered (purchase.ts owned())
        "purchase:status" -> billing.owned()?.let { reply("purchase", id, JSONObject().put("owned", it)) }
        "purchase:product" -> reply("purchase", id, JSONObject().put("owned", billing.owned() ?: false).put("price", billing.price() ?: JSONObject.NULL))
        "purchase:buy" -> {
          val (result, owned) = billing.buy(this@GameActivity)
          reply("purchase", id, JSONObject().put("owned", owned).put("result", result))
        }
        "purchase:restore" -> reply("purchase", id, JSONObject().put("owned", billing.owned() ?: false))
      }
    }
  }

  private fun haptic(kind: String) {
    val effect = when (kind) {
      "slap" -> HapticFeedbackConstants.KEYBOARD_TAP
      "win" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.LONG_PRESS
      "deal" -> HapticFeedbackConstants.CLOCK_TICK
      else -> return
    }
    web.performHapticFeedback(effect)
  }

  private fun share(text: String) {
    if (text.isEmpty()) return
    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
    runCatching { startActivity(Intent.createChooser(send, null)) }
  }

  /** After the poster's fanfare; Google decides whether the prompt actually shows. */
  private fun review() {
    lifecycleScope.launch {
      delay(2_000)
      runCatching {
        val manager = ReviewManagerFactory.create(this@GameActivity)
        manager.launchReview(this@GameActivity, manager.requestReview())
      }
    }
  }
}
