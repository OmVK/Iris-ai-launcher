package com.stitch.iris.launcher;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static volatile boolean isIrisHomeResumed = false;
    public static volatile long lastIrisHomePausedAtMs = 0L;
    private volatile boolean rendererDiedInBackground = false;
    private IrisDrawerPlugin drawerPlugin;
    private final android.os.Handler lifecycleHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable waiveRendererPriorityRunnable = () -> {
        if (!isIrisHomeResumed && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && bridge != null && bridge.getWebView() != null) {
            try {
                bridge.getWebView().setRendererPriorityPolicy(android.webkit.WebView.RENDERER_PRIORITY_IMPORTANT, true);
            } catch (Exception ignored) {}
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LauncherPlugin.class);
        registerPlugin(IrisKeystorePlugin.class);
        registerPlugin(IrisGenAIPlugin.class);
        registerPlugin(IrisWidgetsPlugin.class);
        registerPlugin(IrisUpdaterPlugin.class);
        registerPlugin(IrisBackupPlugin.class);
        registerPlugin(IrisDrawerPlugin.class);
        super.onCreate(savedInstanceState);
        
        // Start keep-alive foreground service to prevent process death
        try {
            Intent keepAlive = new Intent(this, IrisKeepAliveService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(keepAlive);
            } else {
                startService(keepAlive);
            }
        } catch (Exception e) {
            android.util.Log.w("IrisMain", "Keep-alive service could not start", e);
        }

        // Disable WebView user gesture requirement for audio playback & boost renderer priority
        if (bridge != null && bridge.getWebView() != null) {
            android.webkit.WebView webView = bridge.getWebView();
            try {
                boolean isDebuggable = (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
                android.webkit.WebView.setWebContentsDebuggingEnabled(isDebuggable && LauncherPlugin.isDeveloperDebugActive());
            } catch (Exception ignored) {}
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                webView.setRendererPriorityPolicy(android.webkit.WebView.RENDERER_PRIORITY_IMPORTANT, false);
            }
            webView.setWebChromeClient(new com.getcapacitor.BridgeWebChromeClient(bridge) {
                @Override
                public boolean onConsoleMessage(android.webkit.ConsoleMessage consoleMessage) {
                    if (LauncherPlugin.isDeveloperDebugActive()) {
                        return super.onConsoleMessage(consoleMessage);
                    }
                    if (consoleMessage != null && consoleMessage.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR) {
                        android.util.Log.e("IrisWebView", "JS Error at line " + consoleMessage.lineNumber() + " [REDACTED]");
                    }
                    return true;
                }
            });
            webView.setWebViewClient(new com.getcapacitor.BridgeWebViewClient(bridge) {
                @Override
                public android.webkit.WebResourceResponse shouldInterceptRequest(android.webkit.WebView view, android.webkit.WebResourceRequest request) {
                    if (request != null && request.getUrl() != null) {
                        android.webkit.WebResourceResponse widgetPicture = IrisWidgetsPlugin.respond(MainActivity.this, request.getUrl());
                        if (widgetPicture != null) return widgetPicture;
                        String path = request.getUrl().getPath();
                        if (path != null && path.startsWith("/__iris_icon__/")) {
                            String pkg = path.substring("/__iris_icon__/".length()).trim();
                            String tint = request.getUrl().getQueryParameter("tint");
                            byte[] themedBytes = tint == null ? null : ThemedIconRenderer.render(MainActivity.this, pkg, tint);
                            byte[] iconBytes = themedBytes != null ? themedBytes : LauncherPlugin.getOrCreateAppIconBytes(MainActivity.this, pkg);
                            if (iconBytes != null && iconBytes.length > 0) {
                                String mime = themedBytes == null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? "image/webp" : "image/png";
                                java.util.Map<String, String> headers = new java.util.HashMap<>();
                                headers.put("Cache-Control", tint == null ? "public, max-age=604800, immutable" : "public, max-age=3600");
                                return new android.webkit.WebResourceResponse(
                                    mime,
                                    null,
                                    200,
                                    "OK",
                                    headers,
                                    new java.io.ByteArrayInputStream(iconBytes)
                                );
                            }
                        } else if (path != null && path.startsWith("/__iris_system_wallpaper__")) {
                            java.io.InputStream systemWallpaper = LauncherPlugin.openSystemWallpaper(MainActivity.this);
                            if (systemWallpaper != null) {
                                java.util.Map<String, String> headers = new java.util.HashMap<>();
                                headers.put("Cache-Control", "public, max-age=3600");
                                return new android.webkit.WebResourceResponse("image/jpeg", null, 200, "OK", headers, systemWallpaper);
                            }
                        } else if (path != null && path.startsWith("/__iris_wallpaper__")) {
                            byte[] wpBytes = LauncherPlugin.getWallpaperBytes(MainActivity.this);
                            if (wpBytes != null && wpBytes.length > 0) {
                                java.util.Map<String, String> headers = new java.util.HashMap<>();
                                headers.put("Cache-Control", "public, max-age=3600");
                                return new android.webkit.WebResourceResponse(
                                    "image/jpeg",
                                    null,
                                    200,
                                    "OK",
                                    headers,
                                    new java.io.ByteArrayInputStream(wpBytes)
                                );
                            }
                        }
                    }
                    return super.shouldInterceptRequest(view, request);
                }

                @Override
                public boolean onRenderProcessGone(android.webkit.WebView view, android.webkit.RenderProcessGoneDetail detail) {
                    if (isIrisHomeResumed) {
                        runOnUiThread(() -> {
                            try { recreate(); } catch (Exception ignored) {}
                        });
                    } else {
                        rendererDiedInBackground = true;
                    }
                    return true;
                }
            });
        }
        
        // Enable display cutout mode to draw behind notch (API 30+: ALWAYS for Android 15/16 edge-to-edge)
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            getWindow().setAttributes(lp);
        } else if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
            
        // Request high refresh rate (120hz / 90hz)
        enforceHighRefreshRate();

        // Keep window stationary under keyboard on Home/Drawer/ArcSearch so dock & wallpaper never pan
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);

        // Capacitor's SystemBars already makes room for the keyboard on the decor view, so nothing is added here
        if (bridge != null && bridge.getWebView() != null && bridge.getWebView().getParent() instanceof View) {
            final View webViewParent = (View) bridge.getWebView().getParent();
            androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(webViewParent, (v, insets) -> {
                if (v.getPaddingBottom() != 0 || v.getPaddingTop() != 0 || v.getPaddingLeft() != 0 || v.getPaddingRight() != 0) {
                    v.setPadding(0, 0, 0, 0);
                }
                return new androidx.core.view.WindowInsetsCompat.Builder(insets)
                    .setInsets(
                        androidx.core.view.WindowInsetsCompat.Type.systemBars() | androidx.core.view.WindowInsetsCompat.Type.displayCutout(),
                        androidx.core.graphics.Insets.of(0, 0, 0, 0)
                    )
                    .setInsets(androidx.core.view.WindowInsetsCompat.Type.ime(), androidx.core.graphics.Insets.NONE)
                    .setVisible(androidx.core.view.WindowInsetsCompat.Type.ime(), false)
                    .build();
            });
        }

        // Enable Edge-to-Edge Immersive Fullscreen and hide system bars
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
            final android.view.WindowInsetsController insetsController = getWindow().getInsetsController();
            if (insetsController != null) {
                insetsController.hide(android.view.WindowInsets.Type.statusBars() | android.view.WindowInsets.Type.navigationBars());
                insetsController.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            );
        }
        


        
        // Allow Android system wallpaper to render behind the WebView
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WALLPAPER);

        handleAssistIntent(getIntent());
    }

    @Override
    public boolean dispatchTouchEvent(android.view.MotionEvent event) {
        if (drawerPlugin == null && bridge != null) {
            com.getcapacitor.PluginHandle handle = bridge.getPlugin("IrisDrawer");
            if (handle != null) drawerPlugin = (IrisDrawerPlugin) handle.getInstance();
        }
        if (drawerPlugin != null && drawerPlugin.takeTouch(event, super::dispatchTouchEvent)) return true;
        return super.dispatchTouchEvent(event);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (IrisWidgetsPlugin.handleActivityResult(requestCode, resultCode)) return;
        super.onActivityResult(requestCode, resultCode, data);
    }

    private void handleAssistIntent(Intent intent) {
        if (intent == null || IrisFloatingCopilot.isScreenLocked(this)) return;
        String action = intent.getAction();
        boolean isAssist = Intent.ACTION_ASSIST.equals(action)
                || "android.intent.action.VOICE_COMMAND".equals(action)
                || "android.intent.action.SEARCH_LONG_PRESS".equals(action)
                || intent.getBooleanExtra("iris_trigger_voice_assist", false);
        if (isAssist) {
            LauncherPlugin.onVoiceAssistTriggered();
        }
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_UI_HIDDEN) {
            LauncherPlugin.trimMemoryCaches();
            if (level >= TRIM_MEMORY_BACKGROUND && bridge != null && bridge.getWebView() != null) {
                runOnUiThread(() -> {
                    try {
                        if (bridge != null && bridge.getWebView() != null) {
                            bridge.getWebView().evaluateJavascript("window.dispatchEvent(new CustomEvent('iris-memory-trim'))", null);
                        }
                    } catch (Exception ignored) {}
                });
            }
        }
    }

    @Override
    public void onLowMemory() {
        super.onLowMemory();
        LauncherPlugin.trimMemoryCaches();
    }

    private void restartKeepAliveService() {
        // Android 14/15/16 (API 34+): never start FGS from background lifecycle callbacks
        if (Build.VERSION.SDK_INT >= 34 && !isIrisHomeResumed) {
            return;
        }
        try {
            Intent keepAlive = new Intent(this, IrisKeepAliveService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(keepAlive);
            } else {
                startService(keepAlive);
            }
        } catch (Exception e) {
            // Background start restrictions may apply on Android 12+
        }
    }

    private void enforceHighRefreshRate() {
        try {
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
            boolean batterySaver = pm != null && pm.isPowerSaveMode();
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M && !batterySaver) {
                WindowManager.LayoutParams lpRefresh = getWindow().getAttributes();
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                    android.view.Display display = getDisplay();
                    if (display != null) {
                        android.view.Display.Mode[] modes = display.getSupportedModes();
                        float bestRate = 0f;
                        int bestModeId = 0;
                        for (android.view.Display.Mode mode : modes) {
                            if (mode.getRefreshRate() > bestRate) {
                                bestRate = mode.getRefreshRate();
                                bestModeId = mode.getModeId();
                            }
                        }
                        if (bestModeId != 0 && lpRefresh.preferredDisplayModeId != bestModeId) {
                            lpRefresh.preferredDisplayModeId = bestModeId;
                            getWindow().setAttributes(lpRefresh);
                        }
                    }
                } else {
                    lpRefresh.preferredRefreshRate = 120.0f;
                    getWindow().setAttributes(lpRefresh);
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().setRendererPriorityPolicy(android.webkit.WebView.RENDERER_PRIORITY_IMPORTANT, false);
            }
        } catch (Exception ignored) {}
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && Intent.ACTION_MAIN.equals(intent.getAction())
                && intent.hasCategory(Intent.CATEGORY_HOME)) {
            LauncherPlugin.onHomeIntentReceived();
        }
        handleAssistIntent(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        isIrisHomeResumed = true;
        lifecycleHandler.removeCallbacks(waiveRendererPriorityRunnable);
        if (rendererDiedInBackground) {
            rendererDiedInBackground = false;
            try {
                recreate();
                return;
            } catch (Exception ignored) {}
        }
        enforceHighRefreshRate();
        IrisFloatingCopilot copilot = IrisFloatingCopilot.getInstance();
        if (copilot != null) {
            copilot.onIrisHomeResumed();
        }
    }

    @Override
    public void onPause() {
        isIrisHomeResumed = false;
        lastIrisHomePausedAtMs = System.currentTimeMillis();
        lifecycleHandler.removeCallbacks(waiveRendererPriorityRunnable);
        lifecycleHandler.postDelayed(waiveRendererPriorityRunnable, 20000L);
        restartKeepAliveService();
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enforceHighRefreshRate();
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                final android.view.WindowInsetsController insetsController = getWindow().getInsetsController();
                if (insetsController != null) {
                    insetsController.hide(android.view.WindowInsets.Type.statusBars() | android.view.WindowInsets.Type.navigationBars());
                    insetsController.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                }
            } else {
                getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                );
            }
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        if (LauncherPlugin.suppressNextStopVaultRevoke) {
            LauncherPlugin.suppressNextStopVaultRevoke = false;
        } else {
            LauncherPlugin.revokeVaultSessionStatic();
        }
    }
}
