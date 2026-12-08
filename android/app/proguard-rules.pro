# The page calls window.TallyBridge.postMessage(string): keep the bridge method's name.
-keepclassmembers class * {
  @android.webkit.JavascriptInterface <methods>;
}

# review-ktx 2.0.2 references an annotation newer Play services no longer ship (annotation only)
-dontwarn com.google.android.gms.common.annotation.NoNullnessRewrite
