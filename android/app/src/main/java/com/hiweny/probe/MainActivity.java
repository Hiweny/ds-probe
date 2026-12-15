package com.hiweny.probe;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.graphics.drawable.GradientDrawable;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Probe Kit —— 通用网页探测壳。
 *
 * 结构：两个 WebView 叠放
 *   - uiWeb ：本地 assets/ui/index.html（任务列表 / 日志 / 结果 / 导出）
 *   - dsWeb ：目标站点（默认 https://chat.deepseek.com），document 结束后注入
 *             assets/probe/runner.js + assets/probe/tasks/*.js
 * 通信：
 *   UI 侧  window.ProbeNative.*（UiBridge）
 *   页面侧 window.ProbePage.*（PageBridge）→ MainActivity → uiWeb 的 window.__probeEvent(type, json)
 */
public class MainActivity extends Activity {
    private static final String TAG = "DSProbe";
    private static final String START_URL = "https://chat.deepseek.com/";
    private static final String DESKTOP_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    private static final int REQ_EXPORT = 1001;

    private FrameLayout root;
    private TextView consoleBtn;
    private TextView verifyReturnBtn;
    private boolean verifyPending = false;
    private WebView dsWeb;
    private WebView uiWeb;
    private boolean showingDs = false;
    private boolean dsReady = false;
    private boolean running = false;
    private String lastResultJson = "";
    private String pendingExport = null;
    private String dsStateJson = "{}";
    private final Handler ui = new Handler(Looper.getMainLooper());

    /* ================= 生命周期 ================= */

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0B1020);
        setContentView(root);
        createDsWeb();
        createUiWeb();
        createConsoleButton();
        createVerifyButton();
        try {
            if (Build.VERSION.SDK_INT >= 33
                    && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1003);
            }
        } catch (Throwable ignored) {}
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    /** 在 DeepSeek 页面上方悬浮一个「控制台」按钮，一键回到前面的控制台。 */
    private void createConsoleButton() {
        consoleBtn = new TextView(this);
        consoleBtn.setText("⌂ 控制台");
        consoleBtn.setTextSize(12f);
        consoleBtn.setTextColor(0xFFFFFFFF);
        consoleBtn.setPadding(dp(10), dp(6), dp(10), dp(6));
        GradientDrawable g = new GradientDrawable();
        g.setColor(0xCC111827);
        g.setCornerRadius(dp(18));
        g.setStroke(dp(1), 0x66FFFFFF);
        consoleBtn.setBackground(g);
        if (Build.VERSION.SDK_INT >= 21) consoleBtn.setElevation(dp(6));
        consoleBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { setDsView(false); }
        });
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.gravity = android.view.Gravity.TOP | android.view.Gravity.END;
        lp.setMargins(0, dp(44), dp(10), 0);
        consoleBtn.setVisibility(View.GONE);
        root.addView(consoleBtn, lp);
    }

    /** 人机验证时，在 DeepSeek 页面悬浮一个「已完成验证，返回控制台」按钮。 */
    private void createVerifyButton() {
        verifyReturnBtn = new TextView(this);
        verifyReturnBtn.setText("✓ 已完成验证 · 返回控制台");
        verifyReturnBtn.setTextSize(13f);
        verifyReturnBtn.setTextColor(0xFFFFFFFF);
        verifyReturnBtn.setPadding(dp(14), dp(9), dp(14), dp(9));
        GradientDrawable g = new GradientDrawable();
        g.setColor(0xDDe11d48);
        g.setCornerRadius(dp(20));
        g.setStroke(dp(1), 0x88FFFFFF);
        verifyReturnBtn.setBackground(g);
        if (Build.VERSION.SDK_INT >= 21) verifyReturnBtn.setElevation(dp(8));
        verifyReturnBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { completeVerifyAndReturn(); }
        });
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.gravity = android.view.Gravity.BOTTOM | android.view.Gravity.CENTER_HORIZONTAL;
        lp.setMargins(0, 0, 0, dp(72));
        verifyReturnBtn.setVisibility(View.GONE);
        root.addView(verifyReturnBtn, lp);
    }

    private void completeVerifyAndReturn() {
        verifyPending = false;
        if (verifyReturnBtn != null) verifyReturnBtn.setVisibility(View.GONE);
        if (dsWeb != null) {
            try {
                dsWeb.evaluateJavascript("(function(){try{return window.ProbeKit && window.ProbeKit.resumeAfterVerify ? window.ProbeKit.resumeAfterVerify() : false;}catch(e){return false;}})()", null);
            } catch (Throwable ignored) {}
        }
        setDsView(false);
        notifyUi("verify-done", "");
        toast("已确认验证，返回控制台并继续任务");
    }

    @Override
    protected void onPause() {
        super.onPause();
        try { CookieManager.getInstance().flush(); } catch (Throwable ignored) {}
    }

    @Override
    protected void onDestroy() {
        try { CookieManager.getInstance().flush(); } catch (Throwable ignored) {}
        try { ProbeService.stop(this); } catch (Throwable ignored) {}
        if (dsWeb != null) { try { dsWeb.destroy(); } catch (Throwable ignored) {} }
        if (uiWeb != null) { try { uiWeb.destroy(); } catch (Throwable ignored) {} }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (showingDs) {
            setDsView(false);
            return;
        }
        super.onBackPressed();
    }

    /* ================= WebView 构建 ================= */

    private void createDsWeb() {
        dsWeb = new WebView(this);
        WebSettings s = dsWeb.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUserAgentString(DESKTOP_UA);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);
        try { CookieManager cm = CookieManager.getInstance(); cm.setAcceptCookie(true); cm.setAcceptThirdPartyCookies(dsWeb, true); } catch (Throwable ignored) {}

        dsWeb.addJavascriptInterface(new PageBridge(), "ProbePage");
        dsWeb.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                injectRunner();
                pushState();
            }
        });
        dsWeb.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                if (m != null && m.message() != null) {
                    String msg = m.message();
                    if (msg.startsWith("[PROBE]")) Log.i(TAG, msg);
                    else if (msg.contains("PROBE")) Log.i(TAG, "JS: " + msg);
                }
                return true;
            }
        });
        root.addView(dsWeb, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        dsWeb.loadUrl(START_URL);
    }

    private void createUiWeb() {
        uiWeb = new WebView(this);
        WebSettings s = uiWeb.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        uiWeb.setBackgroundColor(0xFF0B1020);
        uiWeb.addJavascriptInterface(new UiBridge(), "ProbeNative");
        uiWeb.setWebViewClient(new WebViewClient());
        uiWeb.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                if (m != null) Log.i(TAG, "[ui] " + m.message());
                return true;
            }
        });
        root.addView(uiWeb, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        uiWeb.loadUrl("file:///android_asset/ui/index.html");
    }

    /* ================= 注入 runner + tasks ================= */

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            StringBuilder sb = new StringBuilder();
            BufferedReader br = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
            String line;
            while ((line = br.readLine()) != null) { sb.append(line).append('\n'); }
            return sb.toString();
        } catch (Throwable t) {
            Log.w(TAG, "readAsset fail " + name + ": " + t);
            return "";
        }
    }

    private void injectRunner() {
        try {
            StringBuilder sb = new StringBuilder();
            sb.append("(function(){\n");
            sb.append("try{ delete window.ProbeKit; }catch(e){}\n");
            sb.append(readAsset("probe/runner.js"));
            sb.append("\n");
            List<String> files = new ArrayList<>();
            try {
                String[] list = getAssets().list("probe/tasks");
                if (list != null) {
                    Arrays.sort(list);
                    for (String f : list) if (f.endsWith(".js")) files.add(f);
                }
            } catch (Throwable ignored) {}
            for (String f : files) {
                sb.append("\n/* ---- ").append(f).append(" ---- */\n");
                sb.append(readAsset("probe/tasks/" + f));
                sb.append("\n");
            }
            sb.append("\nwindow.ProbeKit && window.ProbeKit.boot && window.ProbeKit.boot();\n");
            sb.append("})();");
            final String js = sb.toString();
            dsWeb.evaluateJavascript(js, new ValueCallback<String>() {
                @Override public void onReceiveValue(String v) {
                    Log.i(TAG, "injected runner+tasks (" + js.length() + " chars) files=" + getTaskFilesDebug());
                    pushState();
                }
            });
        } catch (Throwable t) {
            Log.e(TAG, "injectRunner fail: " + t);
        }
    }

    private String getTaskFilesDebug() {
        try {
            String[] list = getAssets().list("probe/tasks");
            return list == null ? "null" : Arrays.toString(list);
        } catch (Throwable t) { return "err"; }
    }

    /* ================= 状态同步 ================= */

    private static String unquote(String v) {
        if (v == null) return "{}";
        String s = v.trim();
        if (s.startsWith("\"") && s.endsWith("\"")) {
            try { return String.valueOf(new JSONTokener(s).nextValue()); } catch (Throwable t) { return "{}"; }
        }
        return "null".equals(s) ? "{}" : s;
    }

    private void pushState() {
        if (dsWeb == null) return;
        dsWeb.evaluateJavascript("(function(){try{return JSON.stringify(window.ProbeKit && window.ProbeKit.state ? window.ProbeKit.state() : {});}catch(e){return '{}';}})()",
                new ValueCallback<String>() {
                    @Override public void onReceiveValue(final String v) {
                        ui.post(new Runnable() {
                            @Override public void run() {
                                dsStateJson = unquote(v);
                                notifyUi("state", dsStateJson);
                                if (!"{}".equals(dsStateJson)) dsReady = true;
                            }
                        });
                    }
                });
    }

    private void setDsView(boolean toDs) {
        showingDs = toDs;
        if (uiWeb != null) uiWeb.setVisibility(toDs ? View.INVISIBLE : View.VISIBLE);
        if (consoleBtn != null) {
            consoleBtn.setVisibility(toDs ? View.VISIBLE : View.GONE);
            if (toDs) try { consoleBtn.bringToFront(); } catch (Throwable ignored) {}
        }
        if (verifyReturnBtn != null) {
            boolean showVerifyBtn = toDs && verifyPending;
            verifyReturnBtn.setVisibility(showVerifyBtn ? View.VISIBLE : View.GONE);
            if (showVerifyBtn) try { verifyReturnBtn.bringToFront(); } catch (Throwable ignored) {}
        }
        if (toDs) pushState();
        notifyUi("view", toDs ? "ds" : "ui");
    }

    private void notifyUi(String type, String payloadJson) {
        try {
            if (uiWeb == null) return;
            String js = "window.__probeEvent && window.__probeEvent(" + JSONObject.quote(type) + "," + JSONObject.quote(payloadJson == null ? "" : payloadJson) + ");";
            uiWeb.evaluateJavascript(js, null);
        } catch (Throwable ignored) {}
    }

    private void toast(final String s) {
        ui.post(new Runnable() { @Override public void run() { try { Toast.makeText(MainActivity.this, s, Toast.LENGTH_SHORT).show(); } catch (Throwable ignored) {} } });
    }

    /* ================= 页面侧桥 ================= */

    private class PageBridge {
        @JavascriptInterface public void log(String s) { Log.i(TAG, "[page] " + s); }

        @JavascriptInterface public void onEvent(final String json) {
            ui.post(new Runnable() {
                @Override public void run() {
                    try {
                        JSONObject o = new JSONObject(json == null ? "{}" : json);
                        String type = o.optString("type", "");
                        if ("all-done".equals(type)) {
                            running = false;
                            verifyPending = false;
                            lastResultJson = o.optString("resultJson", "");
                            setDsView(false);
                            try { ProbeService.finish(MainActivity.this); } catch (Throwable ignored) {}
                        } else if ("need-verify".equals(type)) {
                            verifyPending = true;
                            if (showingDs && verifyReturnBtn != null) {
                                verifyReturnBtn.setVisibility(View.VISIBLE);
                                try { verifyReturnBtn.bringToFront(); } catch (Throwable ignored) {}
                            }
                            toast("检测到人机验证，请前往验证页面完成验证");
                            notifyUi("need-verify", json == null ? "{}" : json);
                        } else if ("run-start".equals(type)) {
                            running = true;
                            try { ProbeService.start(MainActivity.this); } catch (Throwable ignored) {}
                        } else if ("state".equals(type)) {
                            dsStateJson = o.optString("stateJson", "{}");
                        }
                    } catch (Throwable ignored) {}
                    notifyUi("page", json == null ? "{}" : json);
                }
            });
        }
    }

    /* ================= UI 侧桥 ================= */

    private class UiBridge {
        @JavascriptInterface public String getManifest() { return readAsset("probe/tasks.json"); }

        @JavascriptInterface public String getState() {
            try {
                JSONObject o = new JSONObject();
                o.put("running", running);
                o.put("view", showingDs ? "ds" : "ui");
                o.put("dsReady", dsReady);
                o.put("dsState", new JSONObject(dsStateJson));
                o.put("hasResult", lastResultJson != null && !lastResultJson.isEmpty());
                o.put("device", Build.MANUFACTURER + " " + Build.MODEL);
                o.put("android", Build.VERSION.RELEASE);
                o.put("appVersion", "1.2.0");
                return o.toString();
            } catch (Throwable t) {
                return "{}";
            }
        }

        @JavascriptInterface public void setView(final String which) {
            ui.post(new Runnable() { @Override public void run() { setDsView("ds".equals(which)); } });
        }

        @JavascriptInterface public void runTasks(final String idsJson) {
            ui.post(new Runnable() {
                @Override public void run() {
                    if (dsWeb == null) return;
                    if (!dsReady) { toast("DeepSeek 页面还没加载好，稍等几秒"); return; }
                    if (running) { toast("任务正在运行中…"); return; }
                    running = true;
                    dsWeb.evaluateJavascript("window.ProbeKit && window.ProbeKit.run(" + idsJson + ")", null);
                    notifyUi("run-start", idsJson);
                }
            });
        }

        @JavascriptInterface public void reloadDs() {
            ui.post(new Runnable() {
                @Override public void run() {
                    dsReady = false;
                    if (dsWeb != null) dsWeb.loadUrl(START_URL);
                    toast("已重新加载 DeepSeek 页面");
                }
            });
        }

        @JavascriptInterface public String getLastResult() { return lastResultJson == null ? "" : lastResultJson; }

        @JavascriptInterface public void clearResult() { lastResultJson = ""; }

        @JavascriptInterface public void saveFile(String name, String content) {
            try {
                java.io.File dir = new java.io.File(getExternalFilesDir(null), "probe");
                if (!dir.exists()) dir.mkdirs();
                java.io.File f = new java.io.File(dir, name == null || name.isEmpty() ? "probe-result.json" : name);
                try (OutputStream os = new java.io.FileOutputStream(f)) {
                    os.write((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
                }
                Log.i(TAG, "saved " + f.getAbsolutePath());
                toast("已保存到 " + f.getAbsolutePath());
            } catch (Throwable t) { toast("保存失败：" + t.getMessage()); }
        }

        @JavascriptInterface public void exportFile(final String name, final String content) {
            ui.post(new Runnable() {
                @Override public void run() {
                    try {
                        pendingExport = content == null ? "" : content;
                        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("application/json");
                        i.putExtra(Intent.EXTRA_TITLE, (name == null || name.isEmpty()) ? "probe-result.json" : name);
                        startActivityForResult(i, REQ_EXPORT);
                    } catch (Throwable t) { toast("导出失败：" + t.getMessage()); }
                }
            });
        }

        @JavascriptInterface public void copyText(final String text) {
            ui.post(new Runnable() {
                @Override public void run() {
                    try {
                        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                        cm.setPrimaryClip(ClipData.newPlainText("probe", text == null ? "" : text));
                        toast("已复制");
                    } catch (Throwable t) { toast("复制失败"); }
                }
            });
        }

        @JavascriptInterface public void toast(final String s) { MainActivity.this.toast(s); }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_EXPORT) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && pendingExport != null) {
                try (OutputStream os = getContentResolver().openOutputStream(data.getData())) {
                    os.write(pendingExport.getBytes(StandardCharsets.UTF_8));
                    toast("已导出文件");
                    notifyUi("export-ok", "");
                } catch (Throwable t) {
                    toast("导出失败：" + t.getMessage());
                }
            }
            pendingExport = null;
        }
    }
}
