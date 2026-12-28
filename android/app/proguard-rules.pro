# Capacitor bridge & third-party plugins
-keep class com.getcapacitor.** { *; }
-keep class com.capgo.** { *; }
-keep class ee.forgr.** { *; }
-keep class com.stitch.iris.launcher.** { *; }
-keep class com.stitch.iris.launcher.MainActivity { *; }
-keep class com.stitch.iris.launcher.LauncherPlugin { *; }

# Keep plugin method annotations for Capacitor reflection
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keepclassmembers class * {
    @com.getcapacitor.annotation.PluginMethod <methods>;
}
-keepclassmembers class * {
    @com.getcapacitor.annotation.CapacitorPlugin <methods>;
}
-keepclassmembers class * {
    @com.getcapacitor.annotation.CapacitorCallback <methods>;
}
-keepclassmembers class * {
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}
-keepclassmembers class * {
    @com.getcapacitor.annotation.PermissionCallback <methods>;
}

# AndroidX (rely on library consumer rules; keep biometric explicitly)
-keep class androidx.biometric.** { *; }

# Cordova/Capacitor plugins
-keep class org.apache.cordova.** { *; }

# WebView JS interface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Prevent stripping of service classes
-keep class * extends android.app.Service { *; }
-keep class * extends android.content.BroadcastReceiver { *; }

# ML Kit GenAI / Firebase AI on-device inference
-keep class com.google.mlkit.genai.** { *; }
-keep class com.google.firebase.ai.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_common.** { *; }
-dontwarn com.google.mlkit.**
-dontwarn com.google.firebase.**
-dontwarn com.google.errorprone.annotations.**

# Preserve runtime annotations and line numbers for reflection + crash reports
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
