package com.testimony.demo;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Offline WebView shell for the demo.
 *
 * The page is bundled under assets/www and served from an intercepted https origin.
 * Older Android System WebView versions are common, so the JS bundle is transpiled
 * for Chrome 51 and index.html carries an ES5 boot guard. This shell adds a native
 * loading / error / retry overlay, cache-busting, and WebView renderer-crash recovery
 * so a black screen is never the only feedback.
 */
public class MainActivity extends Activity {
    private static final String HOST = "app.local";
    private static final String APP_URL = "https://" + HOST + "/index.html?demo=1";
    private static final int BG = 0xff15100c;
    private static final int GOLD = 0xffb39258;
    private static final int PAPER = 0xffeadfc9;
    private static final String TAG = "TestimonyWeb";

    private WebView webView;
    private FrameLayout root;
    private LinearLayout bootOverlay;
    private TextView bootDetail;
    private Button retryButton;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable bootCheckRunnable = new Runnable() {
        @Override public void run() { checkBoot(); }
    };
    private int bootChecks = 0;
    private boolean destroyed = false;
    private String lastConsoleError = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER;
            getWindow().setAttributes(lp);
        }

        try {
            Log.i(TAG, "assets root=" + java.util.Arrays.toString(getAssets().list("")));
            Log.i(TAG, "assets www=" + java.util.Arrays.toString(getAssets().list("www")));
        } catch (Throwable t) {
            Log.w(TAG, "asset listing failed", t);
        }
        root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        buildBootOverlay();
        root.addView(bootOverlay, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        hideSystemUi();

        try {
            // This static call itself touches the WebView provider on some Android versions;
            // keep it inside the try block so a missing/disabled WebView shows a readable
            // message instead of killing the process before the overlay exists.
            WebView.setWebContentsDebuggingEnabled(true);
            webView = createWebView();
            root.addView(webView, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            loadApp();
        } catch (Throwable t) {
            Log.e(TAG, "WebView init failed", t);
            showBootError("系统 WebView 初始化失败。请更新或启用「Android System WebView」/ Chrome 后重新打开。\n" + t.getClass().getSimpleName() + ": " + t.getMessage());
        }
    }

    private WebView createWebView() {
        WebView wv = new WebView(this);
        wv.setBackgroundColor(BG);
        wv.setOverScrollMode(View.OVER_SCROLL_NEVER);
        wv.setVerticalScrollBarEnabled(false);
        wv.setHorizontalScrollBarEnabled(false);

        WebSettings s = wv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        // Everything is served from assets; never reuse a stale renderer/HTTP cache after an update.
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);

        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage cm) {
                if (cm == null) return false;
                String line = "[" + cm.messageLevel() + "] " + cm.message() + " (" + cm.lineNumber() + ")";
                Log.w(TAG, line);
                if (cm.messageLevel() == ConsoleMessage.MessageLevel.ERROR) lastConsoleError = line;
                return true;
            }
        });
        wv.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null || !HOST.equals(uri.getHost())) return null;
                String path = uri.getPath();
                if (path == null || path.equals("/")) path = "/index.html";
                if (path.contains("..")) return notFound();
                String name = "www" + path;
                String mime = mimeFor(path);
                boolean text = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json");
                Map<String, String> cacheHeaders = new HashMap<>();
                cacheHeaders.put("Cache-Control", "no-store, no-cache, must-revalidate");
                cacheHeaders.put("Pragma", "no-cache");
                try {
                    InputStream is = getAssets().open(name);
                    int total = is.available();
                    String range = request.getRequestHeaders() == null ? null : request.getRequestHeaders().get("Range");
                    if (range == null && request.getRequestHeaders() != null) range = request.getRequestHeaders().get("range");
                    if (range != null && range.startsWith("bytes=") && total > 0) {
                        String[] parts = range.substring(6).split("-", -1);
                        int start = 0;
                        int end = total - 1;
                        try {
                            if (!parts[0].isEmpty()) start = Integer.parseInt(parts[0]);
                            if (parts.length > 1 && !parts[1].isEmpty()) end = Math.min(end, Integer.parseInt(parts[1]));
                        } catch (NumberFormatException ignored) { }
                        if (start < 0) start = 0;
                        if (end < start) end = total - 1;
                        int skipped = 0;
                        while (skipped < start) {
                            long n = is.skip(start - skipped);
                            if (n <= 0) break;
                            skipped += (int) n;
                        }
                        Map<String, String> headers = new HashMap<>(cacheHeaders);
                        headers.put("Accept-Ranges", "bytes");
                        headers.put("Content-Range", "bytes " + start + "-" + end + "/" + total);
                        headers.put("Content-Length", String.valueOf(end - start + 1));
                        return new WebResourceResponse(mime, text ? "utf-8" : null, 206, "Partial Content", headers, is);
                    }
                    return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", cacheHeaders, is);
                } catch (IOException e) {
                    if (name.endsWith("favicon.ico")) return notFound();
                    Log.w(TAG, "asset missing: " + name + " (" + e.getClass().getSimpleName() + ": " + e.getMessage() + ")", e);
                    return notFound();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request == null ? null : request.getUrl();
                return u == null || !HOST.equals(u.getHost());
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                // Only show the loading cover if the app has not already painted its menu.
                view.evaluateJavascript("(window.__v2Booted === true) ? 'OK' : 'PENDING'", value -> {
                    if (value == null || !value.contains("OK")) showLoading();
                });
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                hideSystemUi();
                scheduleBootCheck(500);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request == null || request.isForMainFrame()) {
                    String desc = error == null ? "页面载入失败" : String.valueOf(error.getDescription());
                    Log.e(TAG, "main-frame error: " + desc);
                    showBootError("页面资源载入失败：" + desc);
                }
            }

            @Override
            @SuppressWarnings("deprecation")
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                Log.e(TAG, "legacy error " + errorCode + ": " + description + " @ " + failingUrl);
                showBootError("页面资源载入失败：" + (description == null ? ("错误 " + errorCode) : description));
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                if (request != null && request.isForMainFrame() && errorResponse != null && errorResponse.getStatusCode() >= 400) {
                    showBootError("页面返回 HTTP " + errorResponse.getStatusCode() + "。");
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, android.net.http.SslError error) {
                // The local host is intercepted; a real SSL error means interception failed.
                handler.cancel();
                showBootError("本地页面未能载入（SSL）。");
            }

            @Override
            @android.annotation.TargetApi(26)
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                Log.e(TAG, "WebView renderer gone; recreating");
                if (destroyed || isFinishing()) return true;
                recreateWebView();
                return true;
            }
        });
        return wv;
    }

    private void loadApp() {
        if (webView == null) return;
        showLoading();
        webView.loadUrl(APP_URL);
        scheduleBootCheck(900);
    }

    private void recreateWebView() {
        try {
            if (webView != null) {
                root.removeView(webView);
                webView.stopLoading();
                webView.destroy();
                webView = null;
            }
            webView = createWebView();
            root.addView(webView, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            loadApp();
        } catch (Throwable t) {
            Log.e(TAG, "recreate failed", t);
            showBootError("系统 WebView 发生异常：" + t.getClass().getSimpleName());
        }
    }

    private void retryLoad() {
        lastConsoleError = "";
        showLoading();
        try {
            if (webView == null) { recreateWebView(); return; }
            webView.stopLoading();
            webView.clearCache(true);
            webView.loadUrl(APP_URL);
            scheduleBootCheck(900);
        } catch (Throwable t) {
            showBootError("重新载入失败：" + t.getClass().getSimpleName());
        }
    }

    private void scheduleBootCheck(long delayMs) {
        handler.removeCallbacks(bootCheckRunnable);
        bootChecks = 0;
        handler.postDelayed(bootCheckRunnable, delayMs);
    }

    private void checkBoot() {
        final WebView wv = webView;
        if (wv == null || destroyed) return;
        try {
            wv.evaluateJavascript("(function(){try{return (window.__v2Booted===true)?'OK':(window.__v2LastError||'PENDING');}catch(e){return 'ERR '+e;}})()", value -> {
                if (destroyed || webView != wv) return;
                String v = value == null ? "" : value;
                if (v.contains("OK")) {
                    hideOverlay();
                    return;
                }
                bootChecks++;
                if (!v.contains("PENDING") && !v.isEmpty()) {
                    String msg = v.replace("\\n", "\n").replace("\\\"", "\"");
                    if (msg.length() > 2 && msg.startsWith("\"") && msg.endsWith("\"")) msg = msg.substring(1, msg.length() - 1);
                    showBootError("页面脚本没有启动：\n" + msg);
                    return;
                }
                if (bootChecks >= 16) {
                    String extra = lastConsoleError.isEmpty() ? "" : ("\n" + lastConsoleError);
                    showBootError("页面启动超时。系统 WebView 可能版本过旧或内存不足，请更新 Android System WebView / Chrome 后点“重新加载”。" + extra);
                    return;
                }
                handler.postDelayed(bootCheckRunnable, 800);
            });
        } catch (Throwable t) {
            bootChecks++;
            if (bootChecks >= 16) showBootError("无法与页面通信：" + t.getClass().getSimpleName());
            else handler.postDelayed(bootCheckRunnable, 800);
        }
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private void buildBootOverlay() {
        bootOverlay = new LinearLayout(this);
        bootOverlay.setOrientation(LinearLayout.VERTICAL);
        bootOverlay.setGravity(Gravity.CENTER);
        bootOverlay.setBackgroundColor(BG);
        bootOverlay.setClickable(true);
        bootOverlay.setPadding(dp(28), dp(28), dp(28), dp(28));

        TextView seal = new TextView(this);
        seal.setText("卷");
        seal.setTextColor(0xffc0493c);
        seal.setTextSize(TypedValue.COMPLEX_UNIT_SP, 30);
        seal.setTypeface(Typeface.create("serif", Typeface.NORMAL));
        seal.setGravity(Gravity.CENTER);
        GradientDrawable circle = new GradientDrawable();
        circle.setShape(GradientDrawable.OVAL);
        circle.setColor(Color.TRANSPARENT);
        circle.setStroke(dp(2), 0xffa3332a);
        seal.setBackground(circle);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(dp(66), dp(66));
        slp.bottomMargin = dp(16);
        bootOverlay.addView(seal, slp);

        TextView title = new TextView(this);
        title.setText("证词");
        title.setTextColor(PAPER);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 27);
        title.setTypeface(Typeface.create("serif", Typeface.NORMAL));
        title.setGravity(Gravity.CENTER);
        bootOverlay.addView(title);

        TextView sub = new TextView(this);
        sub.setText("一九七六 · 城关镇 · 人民法院");
        sub.setTextColor(0xff8e7d63);
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        sub.setGravity(Gravity.CENTER);
        sub.setPadding(0, dp(6), 0, dp(22));
        bootOverlay.addView(sub);

        bootDetail = new TextView(this);
        bootDetail.setText("正在展开卷宗…");
        bootDetail.setTextColor(0xffb8aa95);
        bootDetail.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        bootDetail.setLineSpacing(dp(4), 1f);
        bootDetail.setGravity(Gravity.CENTER);
        bootOverlay.addView(bootDetail);

        retryButton = new Button(this);
        retryButton.setText("重新加载");
        retryButton.setAllCaps(false);
        retryButton.setTextColor(0xfff6edda);
        retryButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        retryButton.setTypeface(Typeface.create("serif", Typeface.NORMAL));
        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(0xffa3332a);
        btnBg.setCornerRadius(dp(3));
        btnBg.setStroke(dp(1), GOLD);
        retryButton.setBackground(btnBg);
        retryButton.setPadding(dp(34), dp(10), dp(34), dp(10));
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(46));
        blp.topMargin = dp(22);
        retryButton.setVisibility(View.GONE);
        retryButton.setOnClickListener(v -> retryLoad());
        bootOverlay.addView(retryButton, blp);
    }

    private void showLoading() {
        if (bootOverlay == null || destroyed) return;
        bootDetail.setText("正在展开卷宗…");
        retryButton.setVisibility(View.GONE);
        bootOverlay.setVisibility(View.VISIBLE);
    }

    private void showBootError(String message) {
        if (bootOverlay == null || destroyed) return;
        String text = message == null ? "页面没有正常载入。" : message;
        bootDetail.setText(text.length() > 520 ? text.substring(0, 520) + "…" : text);
        retryButton.setVisibility(View.VISIBLE);
        bootOverlay.setVisibility(View.VISIBLE);
        bootOverlay.bringToFront();
    }

    private void hideOverlay() {
        if (bootOverlay != null) bootOverlay.setVisibility(View.GONE);
        handler.removeCallbacks(bootCheckRunnable);
    }

    private WebResourceResponse notFound() {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeFor(String path) {
        String p = path.toLowerCase(Locale.US);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".gltf")) return "model/gltf+json";
        if (p.endsWith(".bin")) return "application/octet-stream";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }

    private void hideSystemUi() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        hideSystemUi();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        js("window.__v2AppBackground && window.__v2AppBackground(false)");
        hideSystemUi();
    }

    @Override
    protected void onPause() {
        js("window.__v2AppBackground && window.__v2AppBackground(true); window.__v2SaveNow && window.__v2SaveNow();");
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onStop() {
        js("window.__v2SaveNow && window.__v2SaveNow()");
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        handler.removeCallbacksAndMessages(null);
        if (webView != null) {
            root.removeView(webView);
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (webView == null) { finish(); return; }
        // Edge-swipe / gesture back: first close the in-page modal or drawer via JS.
        webView.evaluateJavascript("(window.__v2HandleBack && window.__v2HandleBack()) ? 'true' : 'false'", value -> {
            if ("true".equals(value)) return;
            if (webView != null && webView.canGoBack()) { webView.goBack(); return; }
            showExitDialog();
        });
    }

    private void js(String script) {
        if (webView != null) webView.evaluateJavascript(script, null);
    }

    private void showExitDialog() {
        js("window.__v2SaveNow && window.__v2SaveNow()");
        new AlertDialog.Builder(this)
                .setTitle("退出试玩")
                .setMessage("要离开《证词》试玩版吗？进度已强制保存在本机。")
                .setPositiveButton("退出", (dialog, which) -> {
                    if (webView != null) {
                        webView.evaluateJavascript("window.__v2SaveNow && window.__v2SaveNow()", value -> finish());
                    } else finish();
                })
                .setNegativeButton("继续", null)
                .show();
    }
}
