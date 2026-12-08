import java.util.Properties

plugins {
  id("com.android.application")
}

// The upload key lives outside the repo (~/.tallytwo/upload.properties: storeFile, storePassword,
// keyAlias, keyPassword). Without it a release build is simply unsigned.
val uploadProps = Properties().apply {
  val f = File(System.getProperty("user.home"), ".tallytwo/upload.properties")
  if (f.exists()) f.inputStream().use { load(it) }
}

android {
  namespace = "com.bouncingbumble.tallytwo"
  // the AndroidX libraries need 37 to compile against; targetSdk is what Play requires for new apps
  compileSdk = 37

  defaultConfig {
    applicationId = "com.bouncingbumble.tallytwo"
    minSdk = 26
    targetSdk = 36
    // one version name with the iPhone app; the code only has to go up with every upload
    versionCode = 1
    versionName = "1.1"
  }

  signingConfigs {
    if (uploadProps.isNotEmpty()) {
      create("upload") {
        storeFile = File(uploadProps.getProperty("storeFile"))
        storePassword = uploadProps.getProperty("storePassword")
        keyAlias = uploadProps.getProperty("keyAlias")
        keyPassword = uploadProps.getProperty("keyPassword")
      }
    }
  }

  buildTypes {
    release {
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      signingConfigs.findByName("upload")?.let { signingConfig = it }
    }
  }

  buildFeatures {
    buildConfig = true
  }

  // the bundled game (npm run build:android) is already compressed where it matters
  androidResources {
    noCompress += listOf("m4a", "png", "woff2")
  }
}

dependencies {
  implementation("androidx.core:core-ktx:1.19.1")
  implementation("androidx.activity:activity-ktx:1.13.0")
  implementation("androidx.webkit:webkit:1.18.0")
  implementation("com.android.billingclient:billing-ktx:9.1.0")
  implementation("com.google.android.gms:play-services-games-v2:22.1.0")
  implementation("com.google.android.play:review-ktx:2.0.2")
}
