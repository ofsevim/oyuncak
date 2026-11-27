# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.

# Hata izleri için satır numaralarını koru
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# WebView JS arayüzleri
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
