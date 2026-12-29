plugins {
    id("com.android.application")
}

// Signing settings come from the environment so no secret lives in the repo; without them release builds are unsigned.
val keystorePath: String? = System.getenv("EMPI_KEYSTORE")

android {
    namespace = "us.ninosh.empi"
    compileSdk = 36
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "us.ninosh.empi"
        minSdk = 26
        targetSdk = 36
        versionCode = 164
        versionName = "1.36"
        versionCode = 165
        versionName = "1.37"
    }

    signingConfigs {
        if (keystorePath != null) {
            create("upload") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("EMPI_STORE_PASS")
                keyAlias = System.getenv("EMPI_KEY_ALIAS")
                keyPassword = System.getenv("EMPI_KEY_PASS")
            }
        }
    }

    buildTypes {
        release {
            if (keystorePath != null) signingConfig = signingConfigs.getByName("upload")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // Scans the pairing QR code in a Google Play services screen: no camera permission or camera code in this app.
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
    implementation("androidx.webkit:webkit:1.18.0") // WebViewCompat.addWebMessageListener: the page bridge answers only to the paired server's origin
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303") // the real org.json: the android.jar one is a stub that throws in unit tests
}
