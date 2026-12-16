package eu.mullerwager.findmyfiets

import android.content.ClipData
import android.content.Intent
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File

// The Android WebView has no Web Share API, so the page calls this instead: window.AndroidShare.share(text, jpegBase64).
// It writes the photo to the app cache (shared through the FileProvider in the manifest) and opens the system share sheet.
class ShareBridge(private val activity: MainActivity) {
  @JavascriptInterface
  fun share(text: String, jpegBase64: String?) {
    val intent = Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_TEXT, text)
    if (!jpegBase64.isNullOrEmpty()) {
      val dir = File(activity.cacheDir, "share").apply { mkdirs() }
      val file = File(dir, "bike-spot.jpg")
      file.writeBytes(Base64.decode(jpegBase64, Base64.DEFAULT))
      val uri = FileProvider.getUriForFile(activity, activity.packageName + ".fileprovider", file)
      // ClipData plus the grant flag on both intents: the share sheet itself (for the preview) and the app picked from it can read the file
      intent.setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      intent.clipData = ClipData.newRawUri("", uri)
    } else intent.setType("text/plain")
    val chooser = Intent.createChooser(intent, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    activity.runOnUiThread { activity.startActivity(chooser) }
  }
}

class MainActivity : TauriActivity() {
  override fun onWebViewCreate(webView: WebView) {
    webView.addJavascriptInterface(ShareBridge(this), "AndroidShare")
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // The WebView does not reliably report env(safe-area-inset-*), so keep web content clear of the status bar,
    // cutout and gesture bar here instead of in CSS.
    ViewCompat.setOnApplyWindowInsetsListener(findViewById(android.R.id.content)) { v, insets ->
      val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      v.setPadding(b.left, b.top, b.right, b.bottom)
      insets
    }
  }
}
