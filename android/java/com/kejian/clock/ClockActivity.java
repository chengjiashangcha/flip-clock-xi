package com.kejian.clock;

import android.Manifest;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.ResultReceiver;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.Rational;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class ClockActivity extends Activity {
    private static final String HOST = "clock.local";
    private static final String URL = "https://" + HOST + "/index.html";
    private static final int PICK_PHOTO = 3;
    private static final int OVERLAY_PERMISSION = 4;
    private static final Pattern RANGE = Pattern.compile("bytes=(\\d*)-(\\d*)");
    private WebView web;
    private ClockAudio audio;
    private ValueCallback<Uri[]> fileResult;
    private boolean askedForNotifications;
    private boolean pageReady;
    private boolean minimizeAfterPermission;
    private boolean pipRequested;
    private ClockOverlayService.Appearance overlayAppearance = new ClockOverlayService.Appearance("ink", false, true);
    private boolean openReminder;
    private final BroadcastReceiver routeReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            audio.stopPlayback();
            web.evaluateJavascript("window.audioRouteLost && window.audioRouteLost()", null);
        }
    };

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(0xff080908);
        getWindow().setNavigationBarColor(0xff080908);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        audio = new ClockAudio(getAssets());
        openReminder = getIntent().getBooleanExtra("openFocus", false);
        web = new WebView(this);
        web.setBackgroundColor(0xff080908);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(true);
        web.addJavascriptInterface(new Bridge(), "NativeClock");
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                if (URL.equals(url)) {
                    pageReady = true;
                    showReminder();
                }
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !URL.equals(request.getUrl().toString());
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri address = request.getUrl();
                String resource = address.getPath();
                String mime = "https".equals(address.getScheme()) && HOST.equals(address.getHost()) ? assetType(resource) : null;
                if (mime == null) return new WebResourceResponse("text/plain", "UTF-8", null);
                try {
                    if (mime.startsWith("audio/")) return audioAsset(resource.substring(1), mime, request.getRequestHeaders());
                    return new WebResourceResponse(mime, mime.startsWith("text/") || "application/javascript".equals(mime) ? "UTF-8" : null,
                        getAssets().open(resource.substring(1)));
                }
                catch (IOException error) { return new WebResourceResponse("text/plain", "UTF-8", null); }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams parameters) {
                if (fileResult != null) fileResult.onReceiveValue(null);
                fileResult = callback;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), PICK_PHOTO);
                } catch (ActivityNotFoundException error) {
                    fileResult.onReceiveValue(null);
                    fileResult = null;
                }
                return true;
            }
        });
        setContentView(web);
        IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(routeReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(routeReceiver, filter);
        web.loadUrl(URL);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openReminder = intent.getBooleanExtra("openFocus", false);
        showReminder();
    }

    private void showReminder() {
        if (!pageReady || !openReminder) return;
        openReminder = false;
        web.evaluateJavascript("window.openFocusFromReminder && window.openFocusFromReminder()", null);
    }

    private static String assetType(String path) {
        if (path == null) return null;
        if (path.matches("/media/ref_[a-z_]+\\.jpg")) return "image/jpeg";
        switch (path) {
            case "/index.html": return "text/html";
            case "/engine.js":
            case "/app.js": return "application/javascript";
            case "/styles.css":
            case "/reference.css": return "text/css";
            case "/media/anton.ttf": return "font/ttf";
            case "/media/tide.png":
            case "/media/night.png": return "image/png";
            case "/media/flip_recorded.wav": return "audio/wav";
            case "/media/ref_rain_loop.ogg":
            case "/media/ref_forest_loop.ogg":
            case "/media/ref_ocean_loop.ogg":
            case "/media/ref_mojito_loop.ogg":
            case "/media/noise_white.ogg":
            case "/media/noise_pink.ogg":
            case "/media/noise_brown.ogg":
            case "/media/stream_brook.ogg": return "audio/ogg";
            default: return null;
        }
    }

    private WebResourceResponse audioAsset(String path, String mime, Map<String, String> requestHeaders) throws IOException {
        byte[] data;
        try (InputStream input = getAssets().open(path); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            for (int bytes; (bytes = input.read(buffer)) != -1;) output.write(buffer, 0, bytes);
            data = output.toByteArray();
        }
        String range = null;
        for (Map.Entry<String, String> header : requestHeaders.entrySet()) {
            if ("range".equalsIgnoreCase(header.getKey())) range = header.getValue();
        }
        Map<String, String> headers = new HashMap<>();
        headers.put("Accept-Ranges", "bytes");
        int first = 0;
        int last = data.length - 1;
        if (range != null) {
            Matcher match = RANGE.matcher(range);
            if (!match.matches() || (match.group(1).isEmpty() && match.group(2).isEmpty())) {
                return invalidRange(headers, data.length, mime);
            }
            try {
                if (match.group(1).isEmpty()) first = (int) Math.max(0, data.length - Long.parseLong(match.group(2)));
                else {
                    long from = Long.parseLong(match.group(1));
                    if (from > last) return invalidRange(headers, data.length, mime);
                    first = (int) from;
                    if (!match.group(2).isEmpty()) last = (int) Math.min(last, Long.parseLong(match.group(2)));
                }
            } catch (NumberFormatException error) {
                return invalidRange(headers, data.length, mime);
            }
            if (first > last) return invalidRange(headers, data.length, mime);
            headers.put("Content-Range", "bytes " + first + "-" + last + "/" + data.length);
        }
        int length = last - first + 1;
        headers.put("Content-Length", String.valueOf(length));
        return new WebResourceResponse(mime, null, range == null ? 200 : 206,
            range == null ? "OK" : "Partial Content", headers, new ByteArrayInputStream(data, first, length));
    }

    private static WebResourceResponse invalidRange(Map<String, String> headers, int length, String mime) {
        headers.put("Content-Range", "bytes */" + length);
        return new WebResourceResponse(mime, null, 416, "Range Not Satisfiable", headers,
            new ByteArrayInputStream(new byte[0]));
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_PHOTO && fileResult != null) {
            fileResult.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileResult = null;
        }
        if (request == OVERLAY_PERMISSION) {
            boolean minimize = minimizeAfterPermission;
            minimizeAfterPermission = false;
            if (Settings.canDrawOverlays(this)) startFloatingClock(minimize);
            else if (minimize) overlayUnavailable();
        }
    }

    @Override public void onPictureInPictureModeChanged(boolean enabled, Configuration config) {
        super.onPictureInPictureModeChanged(enabled, config);
        pipRequested = false;
        if (web != null) showPictureInPictureClock(enabled, null);
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.clockReturn ? window.clockReturn() : false", handled -> {
            if ("false".equals(handled)) finish();
        });
    }

    @Override protected void onDestroy() {
        unregisterReceiver(routeReceiver);
        audio.release();
        if (fileResult != null) fileResult.onReceiveValue(null);
        ((android.view.ViewGroup)web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }

    public final class Bridge {
        @JavascriptInterface public String platform() { return "android"; }

        @JavascriptInterface public void playAmbient(String clip, float volume, int request) {
            runOnUiThread(() -> {
                if (!isDestroyed()) audio.playAmbient(clip, clampVolume(volume), () ->
                    web.evaluateJavascript("window.nativeAudioResult(" + request + ",false)", null));
            });
        }

        @JavascriptInterface public void stopAmbient() {
            runOnUiThread(audio::stopAmbient);
        }

        @JavascriptInterface public void setAmbientVolume(float volume) {
            runOnUiThread(() -> audio.setAmbientVolume(clampVolume(volume)));
        }

        @JavascriptInterface public void playCue(String clip, float volume) {
            runOnUiThread(() -> {
                if (!isDestroyed()) audio.playCue(clip, clampVolume(volume), () ->
                    web.evaluateJavascript("window.nativeCueFailed(" + org.json.JSONObject.quote(clip) + ")", null));
            });
        }

        private float clampVolume(float volume) {
            return Float.isNaN(volume) ? 0 : Math.max(0, Math.min(1, volume));
        }

        @JavascriptInterface public void setOrientation(String orientation) {
            int requested = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
            if ("landscape".equals(orientation)) requested = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
            if ("portrait".equals(orientation)) requested = ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT;
            final int selected = requested;
            runOnUiThread(() -> {
                if (getRequestedOrientation() != selected) setRequestedOrientation(selected);
            });
        }

        @JavascriptInterface public void setAwake(boolean enabled) {
            runOnUiThread(() -> {
                if (enabled) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface public void setImmersive(boolean enabled) {
            runOnUiThread(() -> getWindow().getDecorView().setSystemUiVisibility(enabled
                ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION : 0));
        }

        @JavascriptInterface public void requestNotifications() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !askedForNotifications &&
                        checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    askedForNotifications = true;
                    requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 9);
                }
            });
        }

        @JavascriptInterface public void scheduleReminder(double at, String label) {
            long wait = Math.round(at) - System.currentTimeMillis();
            if (wait > 0 && wait <= 86_400_000L) {
                ReminderReceiver.schedule(ClockActivity.this, SystemClock.elapsedRealtime() + wait, label);
            }
        }

        @JavascriptInterface public void cancelReminder() { ReminderReceiver.cancel(ClockActivity.this); }

        @JavascriptInterface public void pulse() {
            Vibrator vibrator = getSystemService(Vibrator.class);
            if (vibrator != null && vibrator.hasVibrator()) {
                vibrator.vibrate(VibrationEffect.createOneShot(130, VibrationEffect.DEFAULT_AMPLITUDE));
            }
        }

        @JavascriptInterface public void pinWidget(String style) {
            runOnUiThread(() -> {
                AppWidgetManager widgets = getSystemService(AppWidgetManager.class);
                if (!widgets.isRequestPinAppWidgetSupported() ||
                    !widgets.requestPinAppWidget(new ComponentName(ClockActivity.this, ClockWidget.provider(style)), null, null)) {
                    android.widget.Toast.makeText(ClockActivity.this, "请长按桌面，从小组件列表添加翻页时钟.Xi", android.widget.Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface public boolean floatingClockVisible() { return ClockOverlayService.isVisible(); }

        @JavascriptInterface public void styleFloatingClock(String wallpaper, boolean seconds, boolean use24) {
            runOnUiThread(() -> {
                overlayAppearance = new ClockOverlayService.Appearance(wallpaper, seconds, use24);
                ClockOverlayService.updateAppearance(overlayAppearance);
            });
        }

        @JavascriptInterface public void showFloatingClock() {
            runOnUiThread(() -> {
                if (Settings.canDrawOverlays(ClockActivity.this)) startFloatingClock(false);
                else askForOverlay(false);
            });
        }

        @JavascriptInterface public void minimizeClock() {
            runOnUiThread(() -> {
                if (ClockOverlayService.isVisible()) moveTaskToBack(true);
                else if (Settings.canDrawOverlays(ClockActivity.this)) startFloatingClock(true);
                else tryPictureInPicture(() -> askForOverlay(true));
            });
        }

        @JavascriptInterface public void hideFloatingClock() {
            runOnUiThread(() -> stopService(new Intent(ClockActivity.this, ClockOverlayService.class)));
        }
    }

    private void askForOverlay(boolean minimize) {
        minimizeAfterPermission = minimize;
        try {
            Intent permission = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getPackageName()));
            startActivityForResult(permission, OVERLAY_PERMISSION);
        } catch (ActivityNotFoundException | SecurityException error) {
            minimizeAfterPermission = false;
            overlayUnavailable();
        }
    }

    private void startFloatingClock(boolean minimize) {
        ResultReceiver result = new ResultReceiver(new Handler(Looper.getMainLooper())) {
            @Override protected void onReceiveResult(int status, Bundle data) {
                if (isFinishing() || isDestroyed()) return;
                if (status == 1) {
                    if (minimize) moveTaskToBack(true);
                } else if (minimize) tryPictureInPicture(ClockActivity.this::overlayUnavailable);
                else overlayUnavailable();
            }
        };
        Intent intent = new Intent(this, ClockOverlayService.class)
            .putExtra("wallpaper", overlayAppearance.wallpaper)
            .putExtra("seconds", overlayAppearance.seconds)
            .putExtra("use24", overlayAppearance.use24)
            .putExtra("overlayResult", result);
        try {
            startForegroundService(intent);
        } catch (IllegalStateException | SecurityException error) {
            if (minimize) tryPictureInPicture(this::overlayUnavailable);
            else overlayUnavailable();
        }
    }

    private void showPictureInPictureClock(boolean enabled, ValueCallback<String> callback) {
        web.evaluateJavascript("window.clockPictureInPicture && window.clockPictureInPicture(" + enabled + ")", callback);
    }

    private void tryPictureInPicture(Runnable fallback) {
        if (isInPictureInPictureMode() || pipRequested) return;
        if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE) || !pageReady) {
            fallback.run();
            return;
        }
        pipRequested = true;
        showPictureInPictureClock(true, ignored -> {
            if (isFinishing() || isDestroyed()) return;
            try {
                PictureInPictureParams params = new PictureInPictureParams.Builder().setAspectRatio(new Rational(1, 2)).build();
                if (enterPictureInPictureMode(params)) return;
            } catch (IllegalStateException | IllegalArgumentException | SecurityException ignoredError) {}
            pipRequested = false;
            showPictureInPictureClock(false, null);
            fallback.run();
        });
    }

    private void overlayUnavailable() {
        android.widget.Toast.makeText(this, "无法打开小窗，请检查此应用的悬浮或画中画权限", android.widget.Toast.LENGTH_SHORT).show();
    }
}
