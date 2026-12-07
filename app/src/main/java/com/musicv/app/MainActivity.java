package com.musicv.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.ContentObserver;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/** La pantalla de MusicV. No usa internet: la interfaz va dentro del APK. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int PICK = 1;
    private static final int ASK = 2;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView web;
    private Engine engine;
    private ValueCallback<Uri[]> pending;
    private boolean visible;
    private ContentObserver observer;

    private final Runnable push = () -> {
        if (web != null) web.evaluateJavascript("window.MV&&MV.mobile&&MV.mobile.event(" + engine.state() + ")", null);
    };
    private final Runnable clock = new Runnable() {
        @Override
        public void run() {
            if (!visible) return;
            if (engine.playing()) push.run();
            handler.postDelayed(this, 500);
        }
    };
    private final Runnable libraryChanged = () -> js("MV.mobile.libraryChanged()");

    private void js(String code) {
        if (web != null) web.evaluateJavascript("window.MV&&MV.mobile&&" + code, null);
    }

    private static String audioPermission() {
        return Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_AUDIO : Manifest.permission.READ_EXTERNAL_STORAGE;
    }

    private boolean allowed() {
        return checkSelfPermission(audioPermission()) == PackageManager.PERMISSION_GRANTED;
    }

    private void askPermission() {
        if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(new String[]{audioPermission(), Manifest.permission.POST_NOTIFICATIONS}, ASK);
        } else {
            requestPermissions(new String[]{audioPermission()}, ASK);
        }
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        engine = Engine.get(this);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        root.addView(web);
        if (Build.VERSION.SDK_INT >= 30) {
            // Deja libres la barra de estado, la cámara, la barra de gestos y el teclado
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets safe = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 28) {
            android.view.WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        immersive();
        setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return serve(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOST.equals(request.getUrl().getHost());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pending != null) pending.onReceiveValue(null);
                pending = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(String.join(",", params.getAcceptTypes()).startsWith("image") ? "image/*" : "*/*");
                try {
                    startActivityForResult(intent, PICK);
                } catch (Exception e) {
                    pending = null;
                    return false;
                }
                return true;
            }
        });

        engine.onScreen = () -> handler.post(push);
        observer = new ContentObserver(handler) {
            @Override
            public void onChange(boolean self) {
                // Una descarga provoca varios avisos seguidos: se espera a que terminen
                handler.removeCallbacks(libraryChanged);
                handler.postDelayed(libraryChanged, 2000);
            }
        };
        getContentResolver().registerContentObserver(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, true, observer);

        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** Sirve la interfaz, las carátulas y (solo para analizarlas) las canciones. */
    private WebResourceResponse serve(Uri uri) {
        if (!HOST.equals(uri.getHost()) || uri.getPath() == null) return null;
        String path = uri.getPath().substring(1);
        try {
            if (path.startsWith("art/")) {
                byte[] art = Library.art(this, Long.parseLong(path.substring(4)));
                if (art != null) return new WebResourceResponse("image/jpeg", null, new ByteArrayInputStream(art));
                return new WebResourceResponse("image/svg+xml", "UTF-8", getAssets().open("www/assets/nocover.svg"));
            }
            if (path.startsWith("audio/")) {
                InputStream in = getContentResolver().openInputStream(Library.uri(Long.parseLong(path.substring(6))));
                return new WebResourceResponse("application/octet-stream", null, in);
            }
            return new WebResourceResponse(mime(path), "UTF-8", getAssets().open("www/" + path));
        } catch (IOException | RuntimeException e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "No existe", null, new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".jpg")) return "image/jpeg";
        return "application/octet-stream";
    }

    /** Pantalla completa: sin hora, batería ni barra de gestos; salen un instante al deslizar desde el borde. */
    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            android.view.WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE | android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | android.view.View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | android.view.View.SYSTEM_UI_FLAG_FULLSCREEN | android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) immersive();
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        handler.post(clock);
        handler.post(push);
        js("MV.mobile.libraryChanged()");
    }

    @Override
    protected void onPause() {
        visible = false;
        handler.removeCallbacks(clock);
        super.onPause();
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        js("MV.mobile.libraryChanged()");
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != PICK || pending == null) return;
        pending.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null);
        pending = null;
    }

    /** Atrás cierra primero lo que esté abierto; en el inicio deja la música sonando. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("MV.mobile.back()", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        engine.onScreen = null;
        getContentResolver().unregisterContentObserver(observer);
        handler.removeCallbacksAndMessages(null);
        web.destroy();
        web = null;
        super.onDestroy();
    }

    private class Bridge {
        private volatile String snapshot;

        @JavascriptInterface
        public boolean allowed() {
            return MainActivity.this.allowed();
        }

        @JavascriptInterface
        public void askPermission() {
            runOnUiThread(() -> {
                if (shouldShowRequestPermissionRationale(audioPermission()) || !getPreferences(MODE_PRIVATE).getBoolean("asked", false)) {
                    getPreferences(MODE_PRIVATE).edit().putBoolean("asked", true).apply();
                    MainActivity.this.askPermission();
                } else {
                    // Android ya no vuelve a preguntar: se abre la ficha de la app para activarlo
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
                }
            });
        }

        @JavascriptInterface
        public String library() {
            return MainActivity.this.allowed() ? Library.scan(MainActivity.this) : "[]";
        }

        /** El motor vive en el hilo principal; se espera su respuesta. */
        @JavascriptInterface
        public String state() {
            java.util.concurrent.CountDownLatch done = new java.util.concurrent.CountDownLatch(1);
            handler.post(() -> {
                snapshot = engine.state();
                done.countDown();
            });
            try {
                done.await(1, java.util.concurrent.TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return snapshot == null ? "{}" : snapshot;
        }

        @JavascriptInterface
        public void command(String json) {
            handler.post(() -> {
                try {
                    engine.command(new JSONObject(json));
                } catch (JSONException | RuntimeException e) {
                    android.util.Log.w("MusicV", "orden inválida " + json, e);
                }
            });
        }

        @JavascriptInterface
        public void exit() {
            handler.post(() -> {
                engine.pause();
                stopService(new Intent(MainActivity.this, PlaybackService.class));
                finishAndRemoveTask();
            });
        }
    }
}
