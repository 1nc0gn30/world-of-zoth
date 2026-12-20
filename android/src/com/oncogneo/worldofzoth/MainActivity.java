package com.oncogneo.worldofzoth;

import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

// Offline hardware-accelerated WebView shell for World of Zoth v0.8.0.
public class MainActivity extends Activity {
  private WebView web;
  private long lastBackMs = 0L;
  private android.window.OnBackInvokedCallback backCallback;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    requestWindowFeature(Window.FEATURE_NO_TITLE);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) {
      getWindow().getAttributes().layoutInDisplayCutoutMode =
          WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    }

    web = new WebView(this);
    web.setBackgroundColor(0xff060504);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(true);
    s.setAllowContentAccess(false);
    s.setBlockNetworkLoads(true);
    s.setCacheMode(WebSettings.LOAD_DEFAULT);

    web.addJavascriptInterface(new ZothHapticBridge(), "ZothAndroid");
    web.setWebChromeClient(new WebChromeClient());
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        return r == null || r.getUrl() == null || !r.getUrl().toString().startsWith("file:///android_asset/");
      }
    });

    setContentView(web);
    hideBars();
    if (Build.VERSION.SDK_INT >= 33) {
      backCallback = this::handleBackNavigation;
      getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
          android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
    }
    if (b != null) web.restoreState(b);
    else web.loadUrl("file:///android_asset/index.html?android=1");
  }

  private final class ZothHapticBridge {
    @JavascriptInterface
    public void haptic(final String kind) {
      if (web == null) return;
      web.post(() -> {
        if (web == null) return;
        String k = kind == null ? "ui_tap" : kind;
        int flag = HapticFeedbackConstants.KEYBOARD_TAP;
        if ("crit".equals(k) || "levelup".equals(k) || "parry".equals(k)) {
          flag = Build.VERSION.SDK_INT >= 30
              ? HapticFeedbackConstants.CONFIRM
              : HapticFeedbackConstants.LONG_PRESS;
        } else if ("heal".equals(k) || "warp".equals(k) || "pickup".equals(k)) {
          flag = Build.VERSION.SDK_INT >= 27
              ? HapticFeedbackConstants.VIRTUAL_KEY_RELEASE
              : HapticFeedbackConstants.VIRTUAL_KEY;
        } else if ("ui_tap".equals(k) || "step".equals(k)) {
          flag = HapticFeedbackConstants.CLOCK_TICK;
        }
        try {
          web.performHapticFeedback(flag, HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING);
        } catch (Exception ignored) {
        }
      });
    }
  }

  private void hideBars() {
    if (Build.VERSION.SDK_INT >= 30) {
      WindowInsetsController ctrl = getWindow().getInsetsController();
      if (ctrl != null) {
        ctrl.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
        ctrl.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
      }
    } else {
      @SuppressWarnings("deprecation")
      int flags = View.SYSTEM_UI_FLAG_FULLSCREEN
          | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
          | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
          | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
          | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
          | View.SYSTEM_UI_FLAG_LAYOUT_STABLE;
      web.setSystemUiVisibility(flags);
    }
  }

  @Override public void onWindowFocusChanged(boolean f) {
    super.onWindowFocusChanged(f);
    if (f) hideBars();
  }

  @Override protected void onSaveInstanceState(Bundle o) {
    super.onSaveInstanceState(o);
    if (web != null) web.saveState(o);
  }

  @Override protected void onPause() {
    super.onPause();
    if (web != null) {
      web.evaluateJavascript("window.WOZ&&WOZ.onPause&&WOZ.onPause()", null);
      web.onPause();
      web.pauseTimers();
    }
  }

  @Override protected void onResume() {
    super.onResume();
    if (web != null) {
      web.resumeTimers();
      web.onResume();
    }
    hideBars();
  }

  private void handleBackNavigation() {
    if (web != null) {
      web.evaluateJavascript(
          "(window.__zothCloseTopMenu?window.__zothCloseTopMenu():(window.WOZ&&WOZ.back?WOZ.back():false))?1:0",
          value -> {
            if ("1".equals(value)) return;
            long now = System.currentTimeMillis();
            if (now - lastBackMs < 2000L) {
              finish();
            } else {
              lastBackMs = now;
              Toast.makeText(this, "Press back again to exit World of Zoth", Toast.LENGTH_SHORT).show();
            }
          });
    } else {
      finish();
    }
  }

  @Override @SuppressWarnings("deprecation") public void onBackPressed() {
    handleBackNavigation();
  }

  @Override protected void onDestroy() {
    if (Build.VERSION.SDK_INT >= 33 && backCallback != null) {
      try { getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback); } catch (Exception ignored) {}
      backCallback = null;
    }
    if (web != null) {
      web.destroy();
      web = null;
    }
    super.onDestroy();
  }
}
