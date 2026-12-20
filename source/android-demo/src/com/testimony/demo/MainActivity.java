package com.testimony.demo;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity {
    private static final String HOST = "app.local";
    private static final int BG = 0xff15100c;
    private WebView webView;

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

        WebView.setWebContentsDebuggingEnabled(false);
        webView = new WebView(this);
        webView.setBackgroundColor(BG);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings s = webView.getSettings();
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
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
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
                try {
                    InputStream is = getAssets().open(name);
                    int total = is.available();
                    String range = request.getRequestHeaders() == null ? null : request.getRequestHeaders().get("Range");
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
                        Map<String, String> headers = new HashMap<>();
                        headers.put("Accept-Ranges", "bytes");
                        headers.put("Content-Range", "bytes " + start + "-" + end + "/" + total);
                        headers.put("Content-Length", String.valueOf(end - start + 1));
                        return new WebResourceResponse(mime, text ? "utf-8" : null, 206, "Partial Content", headers, is);
                    }
                    return new WebResourceResponse(mime, text ? "utf-8" : null, is);
                } catch (IOException e) {
                    return notFound();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.getUrl() == null || !HOST.equals(request.getUrl().getHost());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                hideSystemUi();
            }
        });

        setContentView(webView);
        hideSystemUi();
        webView.loadUrl("https://" + HOST + "/index.html?demo=1");
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeFor(String path) {
        String p = path.toLowerCase(Locale.US);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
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
        if (webView != null) {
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
